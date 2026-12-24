// Starforge Defense — Smart AI Brain for PvP Opponent & Co-op Partner
import { AI_DIFFICULTIES } from "./data.js?v=0.5.12";

export class AIController {
  constructor(engine, { difficulty = "normal", role = "pvp", label = "AI" } = {}) {
    this.engine = engine;
    this.role = role; // 'pvp' | 'support' | 'carry'
    this.label = label;
    const diffDef = AI_DIFFICULTIES.find((d) => d.id === difficulty) || AI_DIFFICULTIES[1];
    this.difficulty = diffDef.id;
    this.interval = role === "pvp" ? diffDef.interval : 0.62;
    this.usesCommander = role === "pvp" ? diffDef.usesCommander : true;
    this.smartCounts = role === "pvp" ? diffDef.smartCounts : true;
    this.acc = 0.35;
  }

  update(dt, matchController = null) {
    if (this.engine.status !== "playing") return;
    this.acc -= dt;
    if (this.acc > 0) return;
    this.acc = this.interval * (0.85 + Math.random() * 0.3);
    this.takeAction(matchController);
  }

  takeAction(matchController) {
    const eng = this.engine;
    const occupied = [];
    for (let i = 0; i < eng.grid.length; i++) if (eng.grid[i]) occupied.push(i);

    // 1. Use Commander skill if ready and useful
    if (this.usesCommander && eng.commanderCd <= 0) {
      const cmd = eng.commanderDef;
      if (!cmd.needsTile) {
        const enemiesCount = matchController ? matchController.getVisibleEnemies(eng).length : eng.enemies.length;
        if (cmd.id === "alchemist" || cmd.id === "broker" || (enemiesCount >= 4 && (cmd.id === "tidebreaker" || cmd.id === "overcharger"))) {
          if (matchController) matchController.useCommanderFor(eng);
          else eng.useCommander();
          return;
        }
      } else if (cmd.id === "downgrader") {
        const stuck = occupied.find((i) => eng.grid[i].star === 7 && eng.grid[i].id === 'aurelia-verdant');
        if (stuck !== undefined) {
          eng.useCommander(stuck);
          return;
        }
      }
    }

    // 2. Early board fill: summon until at least 5 units on board
    if (occupied.length < 5 && eng.sp >= eng.getSummonCost()) {
      if (eng.summon()) return;
    }

    // 3. Mimelle Jinx wildcard copy (Normal/Hard/Co-op)
    if (this.difficulty !== "easy") {
      const mimIdx = occupied.find((i) => eng.grid[i].id === 'mimelle-jinx');
      if (mimIdx !== undefined) {
        const mim = eng.grid[mimIdx];
        const priority = this.role === 'support'
          ? ['nyxara-blade', 'aurelia-verdant', 'mintara-coil', 'brinelle-frost']
          : ['solenne-pyra', 'kaelis-gearhart', 'ravelle-nocturne', 'aurelia-verdant', 'lunessa-moon', 'cassia-combo'];
        let bestTarget = -1;
        let bestRank = 99;
        for (const j of occupied) {
          if (j === mimIdx) continue;
          const u = eng.grid[j];
          if (u.star !== mim.star || u.id === 'mimelle-jinx') continue;
          const rank = priority.indexOf(u.id);
          const effRank = rank === -1 ? 50 : rank;
          // Respect Solenne/Lunessa active counts in smart mode
          if (this.smartCounts && u.id === 'solenne-pyra' && eng.synergy.solenneActive && occupied.length < 13) continue;
          if (this.smartCounts && u.id === 'lunessa-moon' && eng.synergy.lunessaActive && occupied.length < 13) continue;
          if (effRank < bestRank) {
            bestRank = effRank;
            bestTarget = j;
          }
        }
        if (bestTarget >= 0 && eng.canMerge(mimIdx, bestTarget)) {
          eng.merge(mimIdx, bestTarget);
          return;
        }
      }
    }

    // 4. Support Partner / PvP Assassin priority: merge Nyxara Blade pairs immediately!
    const nyxPair = this.findMergePair(eng, occupied, (u) => u.id === 'nyxara-blade');
    if (nyxPair) {
      eng.merge(nyxPair[0], nyxPair[1]);
      return;
    }

    // 5. Upgrade SP Lv.1-Lv.5 when board is reasonably populated
    if (this.difficulty !== "easy" && occupied.length >= 6) {
      const upgOrder = this.role === 'support'
        ? ['mintara-coil', 'brinelle-frost', 'nyxara-blade', 'aurelia-verdant', 'mimelle-jinx']
        : eng.deck;
      for (const id of upgOrder) {
        const cost = eng.getUpgradeCost(id);
        if (cost && eng.sp >= cost + (occupied.length < 10 ? eng.getSummonCost() : 0)) {
          if (eng.upgradeChampion(id)) return;
        }
      }
    }

    // 6. Summon more units if space available and affordable
    if (occupied.length < 13 && eng.sp >= eng.getSummonCost()) {
      if (eng.summon()) return;
    }

    // 7. Standard smart merge when board has >= 8 units or full
    if (occupied.length >= 8 || eng.sp < eng.getSummonCost()) {
      const pair = this.findMergePair(eng, occupied, (u) => {
        if ((u.id === 'aurelia-verdant' || u.id === 't-aurelia-verdant') && occupied.length < 14) return false;
        if (this.smartCounts && (u.id === 'solenne-pyra' || u.id === 't-solenne-pyra') && eng.synergy.solenneActive && occupied.length < 14) return false;
        if (this.smartCounts && u.id === 'lunessa-moon' && eng.synergy.lunessaActive && occupied.length < 14) return false;
        return true;
      });
      if (pair) {
        eng.merge(pair[0], pair[1]);
        return;
      }
      // Emergency merge if board is completely full (15/15)
      if (occupied.length === 15) {
        const anyPair = this.findMergePair(eng, occupied, () => true);
        if (anyPair) eng.merge(anyPair[0], anyPair[1]);
      }
    }
  }

  findMergePair(eng, occupied, filterFn) {
    // Prefer merging lower stars first so we build cleanly
    const sorted = [...occupied].sort((a, b) => eng.grid[a].star - eng.grid[b].star);
    for (let i = 0; i < sorted.length; i++) {
      const aIdx = sorted[i];
      const a = eng.grid[aIdx];
      if (!a || a.star >= 7 || !filterFn(a)) continue;
      for (let j = i + 1; j < sorted.length; j++) {
        const bIdx = sorted[j];
        if (eng.canMerge(aIdx, bIdx)) return [aIdx, bIdx];
      }
    }
    return null;
  }
}