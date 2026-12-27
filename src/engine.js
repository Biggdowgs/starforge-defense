import {
  CHAMPION_MAP,
  TRANSCENDENT_MODES,
  ARENA_BOARDS,
  COMMANDERS,
  MODES,
  SP_UPGRADE_COSTS,
  BOSS_TYPES,
  getBossForWave,
  BOSS_WAVE_INTERVAL,
  isBossWaveNumber,
  getNextBossWaveNumber,
  getWaveHpScale,
  COOP_PARTNERS,
  PVP_AI_DECKS,
  getActiveDeckSynergies,
  computeSkillBonuses,
  getKaelisVisualStage,
  computeGlobalCritPct,
  UTILITY_COOLDOWNS,
  championProgMult,
  roleStarAtkMult,
  roleBattleLevelAtkMult,
  supportSkillMult,
  bestStarOnBoard,
  scaledUtilityCooldown,
} from "./data.js?v=0.7.3";
import { AIController } from "./ai.js?v=0.7.3";
import { computeWebBonuses } from "./skillWeb.js?v=0.7.3";

export const ROWS = 3;
export const COLS = 5;

// v0.7.3: Isotropic arena coordinates. The renderer maps these through ONE square viewport
// (side = canvas width, centered vertically), so 1 unit of x == 1 unit of y in pixels and every
// 5x3 platform tile is a perfect 1:1 square. Values outside 0..1 are still on-canvas above/below
// the square (portrait phones) and values < 0 / > 1 horizontally sit off-screen.
const ARENA_TILE = 290 / 390 / 5;            // ~58px tile on a 390px-wide phone
const ARENA_BOARD_W = ARENA_TILE * COLS;
const ARENA_BOARD_H = ARENA_TILE * ROWS;
const ARENA_BOARD_L = (1 - ARENA_BOARD_W) / 2;
const LANE_L = 24 / 390;                     // left monster lane centerline
const LANE_R = 1 - 24 / 390;                 // right monster lane centerline
const OFF_TOP = -0.62;                       // off-screen above the canvas
const OFF_BOT = 1.64;                        // off-screen below the canvas

function arenaBoard(top) {
  return { left: ARENA_BOARD_L, top, width: ARENA_BOARD_W, height: ARENA_BOARD_H };
}

// SOLO: centered raised 5x3 platform, 3-sided U track (open at the bottom).
export const SOLO_BOARD_BOUNDS = arenaBoard(0.2538);
export const TRACK_POINTS = [
  { x: LANE_L, y: OFF_BOT },                 // enters off-screen bottom-left
  { x: LANE_L, y: 0.1718 },                  // up the left side
  { x: LANE_R, y: 0.1718 },                  // across the top
  { x: LANE_R, y: 0.6692 },                  // down the right side into the Home Base gate
];

// PvP split-screen bounds (kept for legacy references; v0.7.3 uses one shared square viewport)
export const PVP_AI_VIEWPORT = { top: 0.0, height: 0.36 };
export const PVP_PLAYER_VIEWPORT = { top: 0.38, height: 0.62 };

// PVP: rival platform on top, player platform on bottom. Each has its own mirrored 3-sided track
// whose cross-run faces the opponent across the center divider ("from my pedestals to the enemy").
export const PVP_AI_BOARD = arenaBoard(-0.3154);
export const PVP_PLAYER_BOARD = arenaBoard(0.6333);
export const PVP_PLAYER_TRACK = [
  { x: LANE_L, y: OFF_BOT },                 // off-screen bottom-left
  { x: LANE_L, y: 0.5564 },                  // up the left side
  { x: LANE_R, y: 0.5564 },                  // across the top, facing the rival
  { x: LANE_R, y: 1.02 },                    // down the right side to the Home Base gate
];
export const PVP_AI_TRACK = [
  { x: LANE_L, y: OFF_TOP },                 // off-screen top-left
  { x: LANE_L, y: 0.2077 },                  // down the left side
  { x: LANE_R, y: 0.2077 },                  // across the bottom, facing the player
  { x: LANE_R, y: -0.2564 },                 // up the right side to the rival Home Base gate
];

// CO-OP: ally platform on top, player platform on bottom, sideways T track between them.
export const COOP_TOP_BOARD = arenaBoard(-0.2846);
export const COOP_BOT_BOARD = arenaBoard(0.5718);
const COOP_MID_Y = 0.3667;
export const COOP_TOP_TRACK = [
  { x: LANE_L, y: OFF_TOP },                 // enters off-screen top-left
  { x: LANE_L, y: COOP_MID_Y },              // down the left side of the ally platform to the T-junction
  { x: LANE_R, y: COOP_MID_Y },              // shared middle corridor to the right Home Base gate
];
export const COOP_BOT_TRACK = [
  { x: LANE_L, y: OFF_BOT },                 // enters off-screen bottom-left
  { x: LANE_L, y: COOP_MID_Y },              // up the left side of the player platform to the T-junction
  { x: LANE_R, y: COOP_MID_Y },              // shared middle corridor to the right Home Base gate
];
// Fraction of each co-op lane's length at which it reaches the center-left T-junction.
export const COOP_MERGE_T_TOP = (COOP_MID_Y - OFF_TOP) / ((COOP_MID_Y - OFF_TOP) + (LANE_R - LANE_L));
export const COOP_MERGE_T_BOT = (OFF_BOT - COOP_MID_Y) / ((OFF_BOT - COOP_MID_Y) + (LANE_R - LANE_L));
export const COOP_MERGE_T = COOP_MERGE_T_BOT;
export const COOP_LANE_X = LANE_L;
export const COOP_LANE_R = LANE_R;
export const COOP_LANE_MID_Y = COOP_MID_Y;

export function getPolylinePosition(points, t) {
  const clamped = Math.max(0, Math.min(1, t));
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segs.push(len);
    total += len;
  }
  let dist = clamped * total;
  for (let i = 0; i < segs.length; i++) {
    if (dist <= segs[i] || i === segs.length - 1) {
      const ratio = segs[i] > 0 ? dist / segs[i] : 0;
      const a = points[i];
      const b = points[i + 1];
      return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
    }
    dist -= segs[i];
  }
  return { ...points[points.length - 1] };
}

export function getTrackPosition(t, trackPoints = TRACK_POINTS) {
  return getPolylinePosition(trackPoints, t);
}

export function getBoardBounds() {
  return SOLO_BOARD_BOUNDS;
}

export function getTileCenter(idx, bounds = SOLO_BOARD_BOUNDS) {
  const r = Math.floor(idx / COLS);
  const c = idx % COLS;
  const cw = bounds.width / COLS;
  const ch = bounds.height / ROWS;
  return {
    x: bounds.left + (c + 0.5) * cw,
    y: bounds.top + (r + 0.5) * ch,
  };
}

let nextEntityId = 1;

export class GameEngine {
  constructor({ deck, boardId, commanderId, modeId, side = 'solo', boardBounds = SOLO_BOARD_BOUNDS, trackPoints = TRACK_POINTS, hooks = {}, cardLevels = {}, skillRanks = {}, webRanks = {}, season = null, bossOrder = null }) {
    this.deck = [...deck];
    this.boardId = boardId;
    this.commanderId = commanderId;
    this.modeId = modeId;
    this.side = side;
    this.boardBounds = boardBounds;
    this.trackPoints = trackPoints;
    this.hooks = hooks;
    this.cardLevels = cardLevels || {};
    this.skillRanks = skillRanks || {};
    this.skillBonuses = computeSkillBonuses(this.skillRanks);
    this.webRanks = webRanks || {};
    this.webBonuses = computeWebBonuses(this.webRanks);
    this.globalCritPct = computeGlobalCritPct(this.cardLevels) + Math.round(((this.webBonuses.global && this.webBonuses.global.critDmg) || 0) * 100);
    this.globalCritMult = this.globalCritPct / 100;
    this.season = season || null;
    this.blessedSet = new Set(season && season.champions ? season.champions : []);
    // v0.6.11: utility cooldowns live on each individual board unit (unit.abilityCd), not a shared per-Champion map.
    this.frostlingBankedAtk = 0;
    this.isoldeOvercharge = 0;
    this.peakKaelisChain = 0;
    this.activeDeckSynergyDefs = getActiveDeckSynergies(this.deck);
    this.activeDeckSynergies = new Set(this.activeDeckSynergyDefs.map((s) => s.id));
    this.synergyTriggers = {};
    this.mergeCount = 0;
    this.berserkerKills = 0;
    this.acidPools = [];

    this.boardDef = ARENA_BOARDS.find((b) => b.id === boardId) || ARENA_BOARDS[0];
    this.commanderDef = COMMANDERS.find((c) => c.id === commanderId) || COMMANDERS[0];
    this.modeDef = MODES.find((m) => m.id === modeId) || MODES[0];

    this.grid = new Array(ROWS * COLS).fill(null);
    // v0.6.5: Dedicated Boss Rounds, shuffled 4-boss rotation, tile debuffs & cast telegraphs
    this.bossOrder = Array.isArray(bossOrder) && bossOrder.length > 0 ? bossOrder : GameEngine.createShuffledBossOrder();
    this.tileFreeze = new Float32Array(ROWS * COLS);
    this.tileScorch = new Float32Array(ROWS * COLS);
    this.bossTelegraphs = [];
    this.bossBanner = null;
    this.bossesDefeated = 0;
    this.bossBountyGold = 0;
    this.bossBountyGems = 0;
    this.levels = Object.fromEntries(this.deck.map((id) => [id, 1]));
    this.damageByChamp = Object.fromEntries(this.deck.map((id) => [id, 0]));

    this.sp = 100 + Math.round((this.webBonuses.global && this.webBonuses.global.startSp) || 0);
    this.summonCount = 0;
    this.brokerDiscountCharges = 0;
    this.lives = 3;
    this.wave = 1;
    this.waveSpawned = 0;
    this.waveTotal = 0;
    this.spawnInterval = 1.0;
    this.spawnAcc = 0;
    this.waveBreakTimer = 1.2;
    this.inWave = false;

    this.enemies = [];
    this.projectiles = [];
    this.effects = [];

    this.cassiaCombo = 0;
    this.ravelleBonusDmg = 0;
    this.peakStar = 1;
    this.transcendentCount = 0;
    this.kills = 0;
    this.killCounterForPressure = 0;

    this.commanderCd = 0;
    this.boardSkillCd = 0;
    this.alchemistBuffTimer = 0;
    this.overchargerBuffTimer = 0;
    this.mintaraHasteTimer = 0;

    this.synergy = {
      solenneActive: false,
      solenneCount: 0,
      lunessaActive: false,
      lunessaCount: 0,
      kaelisLinks: [],
      kaelisLinkMeta: [],
      auraLinks: [],
      unitStats: new Array(ROWS * COLS).fill(null),
    };

    this.status = "playing";
    this.bannerText = "";
    this.bannerTimer = 0;
    this.time = 0;
    this.recomputeSynergies();
  }

  tileCenter(idx) {
    return getTileCenter(idx, this.boardBounds);
  }

  enemyPos(e) {
    return getTrackPosition(e.t, e.trackPoints || this.trackPoints);
  }

  static createShuffledBossOrder() {
    const arr = [...BOSS_TYPES];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  isTileFrozen(idx) {
    return idx >= 0 && idx < this.tileFreeze.length && this.tileFreeze[idx] > 0;
  }

  getBossDefForWave(w = this.wave) {
    return getBossForWave(w, this.bossOrder);
  }

  getActiveBoss() {
    for (const e of this.enemies) {
      if (!e.dead && e.isBoss && e.bossDef) return e;
    }
    return null;
  }

  getNextBossInfo() {
    const isBossWave = isBossWaveNumber(this.wave);
    const nextBossWave = getNextBossWaveNumber(this.wave);
    const wavesUntil = isBossWave ? 0 : nextBossWave - this.wave;
    const activeBoss = this.getActiveBoss();
    const bossDef = activeBoss ? activeBoss.bossDef : this.getBossDefForWave(nextBossWave);
    return { nextBossWave, wavesUntil, bossDef, isBossWave, activeBoss };
  }

  champPerkRank(id) {
    const cWeb = this.webBonuses && this.webBonuses.byChamp && this.webBonuses.byChamp[id];
    return cWeb ? (cWeb.perkRank || 0) : 0;
  }

  cardLv(id) {
    return Math.max(1, Math.min(10, Number((this.cardLevels && this.cardLevels[id]) || 1)));
  }

  getSummonCost() {
    const base = 10 + this.summonCount * 10;
    return this.brokerDiscountCharges > 0 ? Math.max(5, Math.floor(base / 2)) : base;
  }

  getUpgradeCost(champId) {
    const lv = this.levels[champId] || 1;
    if (lv >= 5) return null;
    return SP_UPGRADE_COSTS[lv - 1];
  }

  rollRandomDeckChampion(excludeId = null) {
    const pool = this.deck.filter((id) => id !== excludeId);
    if (pool.length === 0) return this.deck[0];
    if (this.boardId === "weighted-deck" && pool.includes(this.deck[0])) {
      const weights = pool.map((id) => (id === this.deck[0] ? 1.75 : 1.0));
      const sum = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * sum;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
      }
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  recordSynergy(id) {
    this.synergyTriggers[id] = (this.synergyTriggers[id] || 0) + 1;
  }

  createUnit(id, star = 1) {
    const modes = TRANSCENDENT_MODES[id];
    const rolledMode = modes ? modes[Math.floor(Math.random() * modes.length)].id : null;
    const unit = {
      uid: nextEntityId++,
      id,
      star: Math.max(1, Math.min(7, star)),
      tMode: rolledMode,
      cd: 0.25 + Math.random() * 0.25,
      timer: 0,
      shots: 0,
      heatTarget: null,
      heatStacks: 0,
      speedBuffTimer: 0,
      orbitAngle: Math.random() * Math.PI * 2,
      attackAnim: 0,
      attackAngle: -Math.PI / 2,
      // v0.6.11: directional throw aim (unit vector toward the last target) & facing
      aimDx: 0,
      aimDy: -1,
      aimAngle: -Math.PI / 2,
      facing: 1,
      throwDur: 0.3,
      jiggleTimer: 0,
      spawnAnim: 1.0,
      idlePhase: Math.random() * Math.PI * 2,
      orbitPulseCd: 0.4,
      // v0.6.11: per-unit utility ability cooldown (fresh / merged / copied units always start Ready)
      abilityCd: 0,
      abilityCdMax: 0,
      abilityReadyPop: 0,
    };
    if (unit.star > this.peakStar) this.peakStar = unit.star;
    const def = CHAMPION_MAP[id];
    if (def && def.isTranscendentCard) {
      this.transcendentCount++;
      if (unit.star >= 5) {
        const mInfo = modes.find((m) => m.id === rolledMode);
        this.showBanner("✦ " + def.name + " (" + (mInfo ? mInfo.name : "") + ") " + unit.star + "★!", 2.4);
      }
    }
    return unit;
  }

  summon() {
    if (this.status !== "playing") return false;
    const emptyIndices = [];
    for (let i = 0; i < this.grid.length; i++) if (!this.grid[i]) emptyIndices.push(i);
    if (emptyIndices.length === 0) return false;
    const cost = this.getSummonCost();
    if (this.sp < cost) return false;

    this.sp -= cost;
    this.summonCount++;
    if (this.deck.includes("isolde-solace")) {
      const chaosSpec = (this.skillBonuses.chaos && this.skillBonuses.chaos.specialty) || 0;
      const isoPerk = this.champPerkRank("isolde-solace");
      this.isoldeOvercharge += 1 + chaosSpec * 0.3 + isoPerk * 0.15;
    }
    if (this.brokerDiscountCharges > 0) this.brokerDiscountCharges--;

    const idx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
    const champId = this.rollRandomDeckChampion();
    this.grid[idx] = this.createUnit(champId, 1);

    const pos = this.tileCenter(idx);
    this.addRing(pos.x, pos.y, 0.055, CHAMPION_MAP[champId].color, 0.35);
    this.recomputeSynergies();
    return true;
  }


  // v0.6.2: Utility ability cooldowns -------------------------------------------------
  // v0.6.9: Support skill potency of a board unit (stars × in-match level × Champion level).
  supportPotency(u) {
    if (!u) return 1;
    return supportSkillMult(u.id, u.star || 1, this.levels[u.id] || 1, this.cardLv(u.id));
  }

  // v0.6.11: remaining cooldown of ONE specific board unit (0 = Ready).
  getUnitUtilityCd(u) {
    return u && UTILITY_COOLDOWNS[u.id] ? (u.abilityCd || 0) : 0;
  }

  getUtilityCdAt(idx) {
    return this.getUnitUtilityCd(this.grid[idx]);
  }

  // Returns the cooldown key for a utility action, or null for normal merges.
  utilityKeyForAction(action) {
    if (action === "safe-up") return "coin-sprite";
    if (action === "swap-star") return "iron-striker";
    if (action === "copy") return "mimelle-jinx";
    if (action === "switch") return "spark-link";
    return null;
  }

  utilityCooldownFor(fromIdx, toIdx) {
    const key = this.utilityKeyForAction(this.getMergeActionType(fromIdx, toIdx));
    if (!key) return null;
    const def = UTILITY_COOLDOWNS[key];
    // v0.6.11: only the dragged (source) unit's own cooldown matters
    return { key, label: def.label, cd: def.cd, remaining: this.getUtilityCdAt(fromIdx) };
  }

  // v0.6.11: put ONLY this specific unit on cooldown (other copies of the same Champion stay Ready).
  // Uses the v0.6.8 scaling from the in-match level and THIS unit's own star, minus its Skill Web reduction.
  startUtilityCooldown(key, unit, starOverride) {
    const def = UTILITY_COOLDOWNS[key];
    if (!def || !unit) return 0;
    const cWeb = (this.webBonuses && this.webBonuses.byChamp && this.webBonuses.byChamp[key]) || null;
    const cdRed = cWeb ? (cWeb.cdReduce || 0) : 0;
    const star = starOverride || unit.star || 1;
    const scaledCd = scaledUtilityCooldown(key, this.levels[key] || 1, star);
    const cd = Math.max(2, scaledCd - cdRed);
    unit.abilityCd = cd;
    unit.abilityCdMax = cd;
    unit.abilityReadyPop = 0;
    return cd;
  }

  // Called when a player tries a utility action that is still cooling down. Nothing is consumed or swapped.
  notifyUtilityBlocked(fromIdx, toIdx) {
    const info = this.utilityCooldownFor(fromIdx, toIdx);
    if (!info || info.remaining <= 0) return false;
    const secs = Math.max(1, Math.ceil(info.remaining));
    const pos = this.tileCenter(fromIdx);
    this.addText(pos.x, pos.y - 0.035, "\u23f3 " + info.label + " ready in " + secs + "s", "#fde68a", 1.25);
    const a = this.grid[fromIdx];
    if (a) a.cdShake = 0.32;
    return true;
  }

  // v0.6.11: tick every board unit's own cooldown; the ready sparkle pops only on THAT unit's tile.
  tickUtilityCooldowns(dt) {
    for (let i = 0; i < this.grid.length; i++) {
      const u = this.grid[i];
      if (!u) continue;
      if (u.cdShake > 0) u.cdShake = Math.max(0, u.cdShake - dt);
      if (u.abilityReadyPop > 0) u.abilityReadyPop = Math.max(0, u.abilityReadyPop - dt);
      if ((u.abilityCd || 0) > 0) {
        const next = Math.max(0, u.abilityCd - dt);
        u.abilityCd = next;
        if (next === 0) {
          u.abilityReadyPop = 0.7;
          const p = this.tileCenter(i);
          this.addRing(p.x, p.y, 0.06, "#86efac", 0.5);
        }
      }
    }
  }

  getMergeActionType(fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return null;
    const a = this.grid[fromIdx];
    const b = this.grid[toIdx];
    if (!a || !b) return null;
    // Iron Striker: swaps Star levels with ANY ally of a different star rank
    if (a.id === "iron-striker" && b.id !== "iron-striker" && a.star !== b.star) return "swap-star";
    if (a.star !== b.star) return null;
    // Mimelle Jinx: copies any same-★ ally
    if (a.id === "mimelle-jinx" && b.id !== "mimelle-jinx") return "copy";
    // Spark Link: swaps tile positions with any same-★ ally + haste burst
    if (a.id === "spark-link" && b.id !== "spark-link") return "switch";
    // Coin Sprite: safely adds +1★ to same-★ ally (<7★) without randomizing it
    if (a.id === "coin-sprite" && b.id !== "coin-sprite" && b.star < 7) return "safe-up";
    if (a.star >= 7) return null;
    if (a.id === b.id) return "merge";
    return null;
  }

  canMerge(fromIdx, toIdx) {
    if (this.isTileFrozen(fromIdx) || this.isTileFrozen(toIdx)) return false;
    const action = this.getMergeActionType(fromIdx, toIdx);
    if (!action) return false;
    // v0.6.11: a utility action is blocked only when the specific dragged unit is on cooldown (AI respects this too)
    const key = this.utilityKeyForAction(action);
    if (key && this.getUtilityCdAt(fromIdx) > 0) return false;
    return true;
  }

  merge(fromIdx, toIdx) {
    if (this.isTileFrozen(fromIdx) || this.isTileFrozen(toIdx)) return false;
    const action = this.getMergeActionType(fromIdx, toIdx);
    if (!action) return false;
    const utilKey = this.utilityKeyForAction(action);
    if (utilKey && this.getUtilityCdAt(fromIdx) > 0) return false;
    const a = this.grid[fromIdx];
    const b = this.grid[toIdx];
    const pos = this.tileCenter(toIdx);
    const fromPos = this.tileCenter(fromIdx);

    // 1. Iron Striker — Star Swapper
    if (action === "swap-star") {
      const lv = this.levels["iron-striker"] || 1;
      const strikerStar = a.star; // v0.6.11: cooldown scales from this Iron Striker's star before the swap
      const tmpStar = a.star;
      a.star = b.star;
      b.star = tmpStar;
      if (b.star > this.peakStar) this.peakStar = b.star;
      if (a.star > this.peakStar) this.peakStar = a.star;
      const isCardLv = this.cardLv("iron-striker");
      if (lv >= 2 || isCardLv >= 3) {
        const dur = (isCardLv >= 3 ? 4.0 : 3.0) * this.supportPotency(a);
        b.speedBuffTimer = Math.max(b.speedBuffTimer, dur);
        if (isCardLv >= 3) a.speedBuffTimer = Math.max(a.speedBuffTimer, dur);
      }
      if (isCardLv >= 6) this.sp += 25;
      this.addRing(pos.x, pos.y, 0.08, "#e07a5f", 0.45);
      this.addRing(fromPos.x, fromPos.y, 0.065, "#c084fc", 0.4);
      this.addText(pos.x, pos.y - 0.02, "⇄ STAR SWAP!", "#f472b6", 0.9);
      this.startUtilityCooldown("iron-striker", a, strikerStar); // a stays on the board
      this.recomputeSynergies();
      return true;
    }

    // 2. Spark Link — Position Swapper
    if (action === "switch") {
      const lv = this.levels["spark-link"] || 1;
      const dur = (lv >= 2 ? 4.5 : 3.0) * this.supportPotency(a);
      this.grid[fromIdx] = b;
      this.grid[toIdx] = a;
      a.speedBuffTimer = Math.max(a.speedBuffTimer, dur);
      b.speedBuffTimer = Math.max(b.speedBuffTimer, dur);
      this.addRing(pos.x, pos.y, 0.075, "#22d3ee", 0.42);
      this.addRing(fromPos.x, fromPos.y, 0.075, "#ffd166", 0.42);
      this.addText(pos.x, pos.y - 0.02, "⇄ SWITCH +35% SPD!", "#22d3ee", 0.85);
      this.startUtilityCooldown("spark-link", a); // a moved to toIdx — its cooldown travels with it
      this.recomputeSynergies();
      return true;
    }

    // 3. Coin Sprite — Safe +1★ Upgrader
    if (action === "safe-up") {
      const lv = this.levels["coin-sprite"] || 1;
      b.star = Math.min(7, b.star + 1);
      if (b.star > this.peakStar) this.peakStar = b.star;
      const csCardLv = this.cardLv("coin-sprite");
      let spGain = Math.round((30 + a.star * 10 + (lv >= 2 ? 20 : 0) + (csCardLv >= 3 ? 25 : 0)) * this.supportPotency(a));
      if (lv >= 5 && Math.random() < 0.2) spGain *= 2;
      this.sp += spGain;
      if (lv >= 4) b.speedBuffTimer = Math.max(b.speedBuffTimer, 5.0 * this.supportPotency(a));
      this.grid[fromIdx] = null;
      this.addRing(pos.x, pos.y, 0.085, "#f5b942", 0.5);
      this.addText(pos.x, pos.y - 0.02, "⬆ +1★ SAFE UP! +" + spGain + " SP", "#fde047", 0.95);
      // v0.6.11: the Coin Sprite is consumed (grid[fromIdx] = null), so no cooldown is applied anywhere —
      // other Coin Sprites on the board stay Ready.
      this.recomputeSynergies();
      return true;
    }

    // 4. Mimelle Jinx — Wildcard Copier
    if (action === "copy") {
      const lv = this.levels["mimelle-jinx"] || 1;
      const copy = this.createUnit(b.id, a.star);
      const mjCardLv = this.cardLv("mimelle-jinx");
      if (a.star >= 5 || lv >= 2) {
        const baseDur = lv >= 4 || a.star >= 5 ? 6.0 : 4.0;
        copy.speedBuffTimer = (mjCardLv >= 6 ? baseDur * 1.25 : baseDur) * this.supportPotency(a);
      }
      this.grid[fromIdx] = copy;
      const mjRefund = Math.round(((lv >= 3 ? (lv >= 5 ? 45 : 20) : 0) + (mjCardLv >= 3 ? 20 : 0)) * this.supportPotency(a));
      if (mjRefund > 0) {
        this.sp += mjRefund;
        this.addText(pos.x, pos.y - 0.03, "+" + mjRefund + " SP", "#f5b942");
      }
      this.addRing(pos.x, pos.y, 0.075, "#f472b6", 0.45);
      this.addText(pos.x, pos.y, "COPIED!", "#f472b6");
      // v0.6.11: Mimelle Jinx transforms into the copied Champion, so no cooldown is applied anywhere —
      // other Mimelle Jinx copies on the board stay Ready.
      this.recomputeSynergies();
      return true;
    }

    // 5. Standard same-Champion merge
    const newStar = Math.min(7, a.star + 1);
    const mergedId = a.id;
    const mergedDef = CHAMPION_MAP[mergedId];

    if (mergedId === "cassia-combo") {
      this.cassiaCombo++;
      if (this.cardLv("cassia-combo") >= 6 && this.cassiaCombo % 5 === 0) this.sp += 25;
      this.addText(pos.x, pos.y - 0.03, "COMBO x" + this.cassiaCombo, "#fb7185");
    }

    if (mergedId === "mintara-coil") {
      const lv = this.levels["mintara-coil"] || 1;
      const engSpec = ((this.skillBonuses.engineer && this.skillBonuses.engineer.specialty) || 0) + this.champPerkRank("mintara-coil");
      const mcCardLv = this.cardLv("mintara-coil");
      const spBurst = Math.round(((40 + a.star * 15) * (lv >= 2 ? 1.3 : 1) * (1 + engSpec * 0.15) + (mcCardLv >= 6 ? 35 : 0)) * this.supportPotency(a));
      this.sp += spBurst;
      if (lv >= 3) this.mintaraHasteTimer = Math.max(this.mintaraHasteTimer, 4.0);
      this.addText(pos.x, pos.y - 0.04, "+" + spBurst + " SP!", "#2dd4bf", 0.85);
    }

    if (mergedId === "frostling") {
      this.bankFrostlingAtk(a.star, "MERGE");
    }

    if (mergedId === "nyxara-blade") {
      if (this.hooks.onNyxaraMerge) {
        this.hooks.onNyxaraMerge(this, a.star, toIdx);
      } else {
        this.triggerNyxaraMergeSolo(a.star, toIdx);
      }
    }

    this.mergeCount++;
    if (this.boardId === "tactical-forge") {
      const refund = Math.max(5, Math.floor(this.getSummonCost() * 0.25));
      this.sp += refund;
      this.addText(pos.x, pos.y + 0.03, "+" + refund + " SP", "#f5b942");
    }

    // Seasonal Blessing merge SP bonus
    if (this.season && this.blessedSet.has(mergedId) && this.season.mergeSpBonus) {
      this.sp += this.season.mergeSpBonus;
      this.addText(pos.x, pos.y + 0.045, "🌸 +" + this.season.mergeSpBonus + " SP", "#f472b6", 0.8);
    }

    // Magic Skill Tree Tier 3: Merge Resonance
    if (mergedDef && mergedDef.factionId === "magic") {
      const magicSpec = ((this.skillBonuses.magic && this.skillBonuses.magic.specialty) || 0) + (mergedId === "ember-scout" ? this.champPerkRank("ember-scout") : 0);
      if (magicSpec > 0) {
        const bonusSp = magicSpec * 15;
        this.sp += bonusSp;
      }
    }

    if (this.activeDeckSynergies.has("merge-cascade")) {
      this.sp += 20;
      this.recordSynergy("merge-cascade");
      this.addText(pos.x, pos.y - 0.055, "MERGE CASCADE +20 SP", "#34d399", 0.95);
      for (const cell of this.grid) {
        if (cell && cell.id === "mintara-coil") cell.timer += 1.8;
      }
      if (this.mergeCount % 3 === 0 && this.deck.includes("cassia-combo")) {
        this.cassiaCombo++;
        this.addText(pos.x, pos.y + 0.05, "CASCADE COMBO x" + this.cassiaCombo, "#fb7185", 0.85);
      }
    }

    const nextChampId = this.rollRandomDeckChampion();
    this.grid[fromIdx] = null;
    this.grid[toIdx] = this.createUnit(nextChampId, newStar);

    // Ember Scout: merging spawns a FREE random 1★ Champion on an empty tile + refunds +35 SP!
    if (mergedId === "ember-scout") {
      const lv = this.levels["ember-scout"] || 1;
      const esCardLv = this.cardLv("ember-scout");
      const spRefund = Math.round(((lv >= 2 ? 50 : 35) + (esCardLv >= 3 ? 20 : 0)) * supportSkillMult("ember-scout", a.star, lv, esCardLv));
      this.sp += spRefund;
      const empty = [];
      for (let i = 0; i < this.grid.length; i++) if (!this.grid[i]) empty.push(i);
      if (empty.length > 0) {
        const spawnIdx = empty[Math.floor(Math.random() * empty.length)];
        const spawnId = this.rollRandomDeckChampion();
        const spawnStar = (lv >= 4 || esCardLv >= 6) && Math.random() < 0.25 ? 2 : 1;
        this.grid[spawnIdx] = this.createUnit(spawnId, spawnStar);
        const spPos = this.tileCenter(spawnIdx);
        this.addRing(spPos.x, spPos.y, 0.065, "#ff6b35", 0.45);
        this.addText(spPos.x, spPos.y - 0.02, "🔥 FREE " + spawnStar + "★!", "#fb923c", 0.9);
      }
      this.addText(pos.x, pos.y - 0.04, "SUMMON +" + spRefund + " SP!", "#ff6b35", 0.9);
    }

    if ((nextChampId === "aurelia-verdant" || nextChampId === "t-aurelia-verdant") && newStar === 7) {
      this.sp += 180;
      this.addText(pos.x, pos.y - 0.04, "+180 SP", "#34d399");
    }

    this.addRing(pos.x, pos.y, 0.08, "#fde047", 0.45);
    this.recomputeSynergies();
    return true;
  }

  bankFrostlingAtk(star = 1, reason = "WAVE") {
    const lv = this.levels["frostling"] || 1;
    const natSpec = ((this.skillBonuses.nature && this.skillBonuses.nature.specialty) || 0) + this.champPerkRank("frostling");
    const frCardLv = this.cardLv("frostling");
    let frMilestoneMult = 1;
    if (reason === "MERGE" && frCardLv >= 6) frMilestoneMult *= 1.40;
    else if (frCardLv >= 3) frMilestoneMult *= 1.25;
    const baseGain = ((8 + star * 4 + (lv - 1) * 3) * (lv >= 2 ? 1.4 : 1) + natSpec * 8) * frMilestoneMult;
    // v0.6.9: Frostling is a Support — banked ATK scales with her Support skill potency (star × in-match Lv × Champion Lv).
    let bestStarOfFrost = 1;
    for (const cell of this.grid) if (cell && cell.id === "frostling" && cell.star > bestStarOfFrost) bestStarOfFrost = cell.star;
    const gain = Math.round(baseGain * supportSkillMult("frostling", Math.max(star || 1, bestStarOfFrost), lv, frCardLv));
    this.frostlingBankedAtk += gain;
    // Show callout on highest-★ ally
    let bestIdx = -1;
    let bestStar = 0;
    for (let i = 0; i < this.grid.length; i++) {
      const u = this.grid[i];
      if (u && u.star > bestStar) {
        bestStar = u.star;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const p = this.tileCenter(bestIdx);
      this.addRing(p.x, p.y, 0.065, "#56ccf2", 0.45);
      this.addText(p.x, p.y - 0.03, "❄️ +" + gain + " ATK BANKED!", "#7dd3fc", 0.9);
    }
  }

  onWaveCleared() {
    for (const u of this.grid) {
      if (u && u.id === "frostling") {
        const lv = this.levels["frostling"] || 1;
        this.bankFrostlingAtk(u.star, "WAVE");
        if (lv >= 4 && u.star >= 3) this.bankFrostlingAtk(u.star, "WAVE_BONUS");
      }
    }
  }

  triggerNyxaraMergeSolo(mergeStar, excludeIdx) {
    const lv = this.levels["nyxara-blade"] || 1;
    const pct = lv >= 2 ? 0.20 : 0.15;
    for (const e of this.enemies) {
      const dmg = Math.max(10, e.hp * (e.isBoss ? pct * 0.45 : pct));
      this.damageEnemy(e, dmg, "nyxara-blade");
      if (lv >= 2) e.slowTimer = Math.max(e.slowTimer, 2.5);
    }
    const boostCount = mergeStar >= 5 || (lv >= 4 && Math.random() < 0.35) ? 2 : 1;
    this.boostRandomAllies(boostCount, excludeIdx);
    if (lv >= 5) this.sp += 60;
  }

  boostRandomAllies(count, excludeIdx = -1) {
    const candidates = [];
    for (let i = 0; i < this.grid.length; i++) {
      if (i !== excludeIdx && this.grid[i] && this.grid[i].star < 7) candidates.push(i);
    }
    const boostedIndices = [];
    for (let k = 0; k < count && candidates.length > 0; k++) {
      const pickPos = Math.floor(Math.random() * candidates.length);
      const idx = candidates.splice(pickPos, 1)[0];
      const u = this.grid[idx];
      u.star = Math.min(7, u.star + 1);
      if (u.star > this.peakStar) this.peakStar = u.star;
      const def = CHAMPION_MAP[u.id];
      if (u.star === 7 && def && def.transcendent) {
        this.transcendentCount++;
        this.showBanner("✨ TRANSCENDENT AWAKENED: " + def.name + "!", 3.0);
      }
      const p = this.tileCenter(idx);
      this.addRing(p.x, p.y, 0.075, "#4ade80", 0.55);
      this.addText(p.x, p.y - 0.02, "+1★!", "#4ade80");
      boostedIndices.push(idx);
    }
    if (boostedIndices.length > 0) this.recomputeSynergies();
    return boostedIndices;
  }

  receiveAssassinStrike(count = 1) {
    const candidates = [];
    for (let i = 0; i < this.grid.length; i++) if (this.grid[i]) candidates.push(i);
    const hitIndices = [];
    for (let k = 0; k < count && candidates.length > 0; k++) {
      const pickPos = Math.floor(Math.random() * candidates.length);
      const idx = candidates.splice(pickPos, 1)[0];
      const u = this.grid[idx];
      const p = this.tileCenter(idx);
      if (u.star <= 1) {
        this.grid[idx] = null;
        this.addText(p.x, p.y, "DESTROYED!", "#f43f5e");
      } else {
        u.star--;
        this.addText(p.x, p.y, "-1★!", "#c084fc");
      }
      this.addRing(p.x, p.y, 0.08, "#a855f7", 0.55);
      hitIndices.push(idx);
    }
    if (hitIndices.length > 0) this.recomputeSynergies();
    return hitIndices;
  }

  upgradeChampion(champId) {
    if (this.status !== "playing") return false;
    const cost = this.getUpgradeCost(champId);
    if (!cost || this.sp < cost) return false;
    this.sp -= cost;
    this.levels[champId] = (this.levels[champId] || 1) + 1;
    if (this.deck.includes("isolde-solace")) {
      const chaosSpec = (this.skillBonuses.chaos && this.skillBonuses.chaos.specialty) || 0;
      this.isoldeOvercharge += 3 + chaosSpec * 1.0;
    }
    this.recomputeSynergies();
    this.showBanner("⬆ " + CHAMPION_MAP[champId].name + " Lv." + this.levels[champId] + "!", 1.8);
    return true;
  }

  useCommander(targetIdx = null, extraEnemies = []) {
    if (this.status !== "playing" || this.commanderCd > 0) return false;
    const cmd = this.commanderDef;

    if (cmd.id === "downgrader") {
      if (targetIdx === null || !this.grid[targetIdx] || this.grid[targetIdx].star <= 1) return false;
      this.grid[targetIdx].star--;
      this.sp += 150;
      const p = this.tileCenter(targetIdx);
      this.addRing(p.x, p.y, 0.07, "#38bdf8", 0.5);
      this.addText(p.x, p.y, "-1★ +150 SP", "#38bdf8");
    } else if (cmd.id === "shatter") {
      if (targetIdx === null || !this.grid[targetIdx]) return false;
      const old = this.grid[targetIdx];
      const newId = this.rollRandomDeckChampion(old.id);
      this.grid[targetIdx] = this.createUnit(newId, old.star);
      const p = this.tileCenter(targetIdx);
      this.addRing(p.x, p.y, 0.07, "#f472b6", 0.5);
      this.addText(p.x, p.y, "REROLLED!", "#f472b6");
    } else if (cmd.id === "alchemist") {
      this.sp += 200;
      this.alchemistBuffTimer = 10.0;
      this.showBanner("🧪 Alchemist: +200 SP & 2× Kill SP for 10s!", 2.5);
    } else if (cmd.id === "tidebreaker") {
      const allTargets = [...this.enemies, ...extraEnemies];
      for (const e of allTargets) {
        if (e.dead) continue;
        e.freezeTimer = Math.max(e.freezeTimer, 4.0);
        const dmg = e.maxHp * (e.isBoss ? 0.08 : 0.15);
        this.damageEnemy(e, dmg, this.deck[0]);
      }
      this.showBanner("❄️ Tidebreaker: Enemies frozen for 4s!", 2.2);
    } else if (cmd.id === "broker") {
      this.brokerDiscountCharges += 3;
      this.showBanner("💎 Broker: Next 3 summons cost 50% SP!", 2.2);
    } else if (cmd.id === "overcharger") {
      this.overchargerBuffTimer = 8.0;
      this.showBanner("🚀 Overcharger: +60% Board Attack Speed for 8s!", 2.2);
    }

    this.commanderCd = cmd.cooldown;
    this.recomputeSynergies();
    return true;
  }

  swapTiles(idxA, idxB) {
    if (this.boardId !== "quantum-core" || this.boardSkillCd > 0) return false;
    if (idxA === idxB || idxA < 0 || idxB < 0) return false;
    if (this.isTileFrozen(idxA) || this.isTileFrozen(idxB)) {
      this.showBanner("❄️ Frozen tiles cannot be swapped!", 1.4);
      return false;
    }
    const tmp = this.grid[idxA];
    this.grid[idxA] = this.grid[idxB];
    this.grid[idxB] = tmp;
    this.boardSkillCd = 20;
    const pA = this.tileCenter(idxA);
    const pB = this.tileCenter(idxB);
    this.addRing(pA.x, pA.y, 0.06, "#22d3ee", 0.45);
    this.addRing(pB.x, pB.y, 0.06, "#22d3ee", 0.45);
    this.recomputeSynergies();
    return true;
  }

  recomputeSynergies() {
    let solenneCount = 0;
    let lunessaCount = 0;
    for (const u of this.grid) {
      if (!u) continue;
      if (u.id === "solenne-pyra" || u.id === "t-solenne-pyra") solenneCount++;
      if (u.id === "lunessa-moon") lunessaCount++;
    }
    const solenneActive = solenneCount === 1 || solenneCount === 4 || solenneCount === 7 || solenneCount === 9;
    const lunessaActive = lunessaCount === 3 || lunessaCount === 5 || lunessaCount === 7;
    const hasAuraOverdrive = this.activeDeckSynergies.has("aura-overdrive");
    const hasAlignmentEngine = this.activeDeckSynergies.has("alignment-engine");

    const isKaelis = (u) => u && (u.id === "kaelis-gearhart" || u.id === "t-kaelis-gearhart");
    const kaelisCompSize = new Array(ROWS * COLS).fill(0);
    const kaelisHasTranscendent = new Array(ROWS * COLS).fill(false);
    const kaelisSpeedCores = new Array(ROWS * COLS).fill(0);
    const kaelisPowerCores = new Array(ROWS * COLS).fill(0);
    const kaelisLinks = [];
    const kaelisLinkMeta = [];
    const visited = new Set();

    for (let i = 0; i < ROWS * COLS; i++) {
      if (visited.has(i) || !isKaelis(this.grid[i])) continue;
      const queue = [i];
      const comp = [];
      visited.add(i);
      let hasT = false;
      let spdCores = 0;
      let pwrCores = 0;
      while (queue.length > 0) {
        const cur = queue.shift();
        comp.push(cur);
        const cu = this.grid[cur];
        if (cu.star >= 7 || cu.id === "t-kaelis-gearhart") hasT = true;
        if (cu.id === "t-kaelis-gearhart") {
          if (cu.tMode === "speed") spdCores++;
          else if (cu.tMode === "power") pwrCores++;
        }
        const r = Math.floor(cur / COLS);
        const c = cur % COLS;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
          const ni = nr * COLS + nc;
          if (isKaelis(this.grid[ni])) {
            if (cur < ni) {
              kaelisLinks.push([cur, ni]);
              const isTLink = cu.id === "t-kaelis-gearhart" || this.grid[ni].id === "t-kaelis-gearhart";
              const linkColor = isTLink
                ? (cu.tMode === "power" || this.grid[ni].tMode === "power" ? "#facc15" : "#22d3ee")
                : "#38bdf8";
              kaelisLinkMeta.push({ a: cur, b: ni, color: linkColor, isTrans: isTLink, chainSize: 2 });
            }
            if (!visited.has(ni)) {
              visited.add(ni);
              queue.push(ni);
            }
          }
        }
      }
      for (const idx of comp) {
        kaelisCompSize[idx] = comp.length;
        kaelisHasTranscendent[idx] = hasT;
        kaelisSpeedCores[idx] = spdCores;
        kaelisPowerCores[idx] = pwrCores;
      }
      if (comp.length >= 7 && comp.length > this.peakKaelisChain) {
        this.showBanner("⚡ KAELIS CHAIN OVERDRIVE ×" + comp.length + "!", 2.8);
      }
      if (comp.length > this.peakKaelisChain) this.peakKaelisChain = comp.length;
    }

    const fullYinRows = new Array(ROWS).fill(false);
    const fullYinCols = new Array(COLS).fill(false);
    for (let r = 0; r < ROWS; r++) {
      let ok = true;
      for (let c = 0; c < COLS; c++) {
        const cell = this.grid[r * COLS + c];
        if (!cell || cell.id !== "yinelle-harmony") { ok = false; break; }
      }
      fullYinRows[r] = ok;
    }
    for (let c = 0; c < COLS; c++) {
      let ok = true;
      for (let r = 0; r < ROWS; r++) {
        const cell = this.grid[r * COLS + c];
        if (!cell || cell.id !== "yinelle-harmony") { ok = false; break; }
      }
      fullYinCols[c] = ok;
    }

    for (const m of kaelisLinkMeta) m.chainSize = kaelisCompSize[m.a] || 2;

    // Petalia Lume: board-wide attack speed aura without strict adjacency!
    let petaliaGlobalSpeed = 0;
    let petaliaGlobalAtk = 0;
    for (const cell of this.grid) {
      if (cell && cell.id === "petalia-lume") {
        const pLv = this.levels["petalia-lume"] || 1;
        const pPot = this.supportPotency(cell);
        petaliaGlobalSpeed += (0.10 + cell.star * 0.04 + (pLv >= 2 ? 0.05 : 0) + (pLv >= 4 ? 0.08 : 0)) * pPot;
        if (pLv >= 5) petaliaGlobalAtk += 0.12 * pPot;
      }
    }
    petaliaGlobalSpeed = Math.min(1.15, petaliaGlobalSpeed);
    petaliaGlobalAtk = Math.min(0.48, petaliaGlobalAtk);

    const auraLinks = [];
    const unitStats = new Array(ROWS * COLS).fill(null);

    for (let i = 0; i < ROWS * COLS; i++) {
      const u = this.grid[i];
      if (!u) continue;
      const r = Math.floor(i / COLS);
      const c = i % COLS;
      const uDef = CHAMPION_MAP[u.id];
      const fBonus = (uDef && uDef.factionId && this.skillBonuses[uDef.factionId]) || { atk: 0, speed: 0, crit: 0, critDmg: 0, specialty: 0, trans: 0 };
      const gWeb = (this.webBonuses && this.webBonuses.global) || { atk: 0, speed: 0, crit: 0, critDmg: 0, bossDmg: 0 };
      const cWeb = (this.webBonuses && this.webBonuses.byChamp && this.webBonuses.byChamp[u.id]) || { atk: 0, speed: 0, crit: 0, critDmg: 0, bossDmg: 0, perkRank: 0 };
      const isBlessed = this.blessedSet.has(u.id);
      let speedMult = 1.0 + fBonus.speed + (gWeb.speed || 0) + (cWeb.speed || 0) + petaliaGlobalSpeed + (isBlessed && this.season ? (this.season.speedBonus || 0) : 0);
      let dmgMult = 1.0 + fBonus.atk + (gWeb.atk || 0) + (cWeb.atk || 0) + petaliaGlobalAtk + (isBlessed && this.season ? (this.season.atkBonus || 0) : 0) + (uDef && uDef.isTranscendentCard ? fBonus.trans : 0);
      let critChance = 0.08 + fBonus.crit + (gWeb.crit || 0) + (cWeb.crit || 0);
      let emptyNeighbors = 0;

      if (this.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) dmgMult += 0.35;
      if (this.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) speedMult += 0.20;

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const isOrth = Math.abs(dr) + Math.abs(dc) === 1;
          const nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
          const ni = nr * COLS + nc;
          const nb = this.grid[ni];
          if (!nb) {
            if (isOrth) emptyNeighbors++;
            continue;
          }
          const auraAmp = hasAuraOverdrive ? 1.15 : 1.0;
          if (nb.id === "petalia-lume" && (isOrth || nb.star >= 7)) {
            const pLv = this.levels["petalia-lume"] || 1;
            const pCardLv = this.cardLv("petalia-lume");
            const pMile = pCardLv >= 3 ? 1.12 : 1.0;
            speedMult += (((0.14 + nb.star * 0.05 + (pLv >= 2 ? 0.06 : 0) + (pLv >= 4 ? 0.10 : 0)) * pMile + (pCardLv >= 6 ? 0.10 : 0)) * auraAmp) * this.supportPotency(nb);
            if (pLv >= 3) dmgMult += 0.10 * pMile * auraAmp * this.supportPotency(nb);
            if (nb.star >= 5 || pLv >= 5) critChance += 0.12 * auraAmp;
            if (pCardLv >= 9) critChance += 0.12 * auraAmp;
            auraLinks.push({ from: ni, to: i, color: "#a3e635", overdrive: hasAuraOverdrive });
          }
          if (nb.id === "lunessa-moon" && isOrth) {
            const lLv = this.levels["lunessa-moon"] || 1;
            const lCardLv = this.cardLv("lunessa-moon");
            let spd = 0.16 + nb.star * 0.08 + (lLv >= 2 ? 0.08 : 0) + (lLv >= 4 ? 0.15 : 0);
            let cr = 0.08 + nb.star * 0.03 + (lLv >= 2 ? 0.05 : 0) + (lLv >= 4 ? 0.10 : 0);
            if (lunessaActive) {
              spd += (0.45 + nb.star * 0.06) * (lCardLv >= 3 ? 1.12 : 1.0);
              cr += 0.20 + (lCardLv >= 9 ? 0.12 : 0);
              if (lLv >= 3) dmgMult += 0.20 * auraAmp;
              if (lCardLv >= 6) dmgMult += 0.15 * auraAmp;
            }
            const orderSpec = (this.skillBonuses.order && this.skillBonuses.order.specialty) || 0;
            const orderAmp = 1 + orderSpec * 0.12;
            const lPot = this.supportPotency(nb);
            speedMult += spd * auraAmp * orderAmp * lPot;
            critChance += cr * auraAmp * orderAmp * lPot;
            auraLinks.push({ from: ni, to: i, color: lunessaActive ? "#c084fc" : "#818cf8", overdrive: hasAuraOverdrive });
          }
          if (nb.id === "aurelia-verdant" && isOrth && nb.star >= 5 && this.cardLv("aurelia-verdant") >= 9) {
            dmgMult += 0.15 * auraAmp;
          }
          if (nb.id === "t-aurelia-verdant" && isOrth && this.cardLv("t-aurelia-verdant") >= 9) {
            critChance += 0.15 * auraAmp;
          }
          if (nb.id === "mintara-coil" && isOrth && this.cardLv("mintara-coil") >= 9) {
            speedMult += 0.12 * auraAmp;
          }
          if (nb.id === "coin-sprite" && isOrth && this.cardLv("coin-sprite") >= 9) {
            critChance += 0.10 * auraAmp;
          }
        }
      }

      const lv = this.levels[u.id] || 1;
      const cLv = this.cardLv(u.id);
      if (u.id === "kaelis-gearhart") {
        const linked = Math.max(0, kaelisCompSize[i] - 1);
        const engSpec = (this.skillBonuses.engineer && this.skillBonuses.engineer.specialty) || 0;
        const perLink = (lv >= 4 ? 0.48 : lv >= 2 ? 0.38 : 0.30) * (1 + engSpec * 0.12) + (cLv >= 3 ? 0.15 : 0);
        dmgMult += linked * perLink;
        if (cLv >= 6 && linked > 0) speedMult += linked * 0.10;
        if (kaelisCompSize[i] >= 3 && lv >= 3) speedMult += 0.15;
        if (kaelisCompSize[i] >= 7) {
          speedMult += 0.35;
          dmgMult += 0.35;
        }
        if (lv >= 5 && linked > 0) critChance += 0.22;
      } else if (u.id === "t-kaelis-gearhart") {
        const linked = Math.max(0, kaelisCompSize[i] - 1);
        const engSpec = (this.skillBonuses.engineer && this.skillBonuses.engineer.specialty) || 0;
        const perLink = (lv >= 4 ? 0.64 : lv >= 2 ? 0.50 : 0.40) * (1 + engSpec * 0.12);
        const coreAmp = (lv >= 2 ? 1.15 : 1.0) * (cLv >= 3 ? 1.20 : 1.0);
        dmgMult += linked * perLink + kaelisPowerCores[i] * 0.55 * coreAmp;
        speedMult += kaelisSpeedCores[i] * 0.28 * coreAmp + (cLv >= 6 ? linked * 0.12 : 0);
        if (kaelisCompSize[i] >= 3 && lv >= 3) speedMult += 0.22;
        if (kaelisCompSize[i] >= 7) speedMult += 0.25;
        if (lv >= 5 && linked > 0) critChance += 0.25;
      } else if (u.id === "solenne-pyra" && solenneActive) {
        speedMult *= cLv >= 6 ? 2.25 : 2.1;
      } else if (u.id === "t-solenne-pyra" && solenneActive) {
        speedMult *= cLv >= 6 ? 2.45 : 2.3;
      } else if (u.id === "t-ravelle-nocturne" && u.tMode === "berserker") {
        const brkRate = lv >= 2 ? 0.04 : 0.03;
        speedMult += Math.min(1.8, this.berserkerKills * brkRate);
        critChance += Math.min(0.45, this.berserkerKills * 0.012);
      } else if (u.id === "yinelle-harmony") {
        const hasRow = fullYinRows[r];
        const hasCol = fullYinCols[c];
        const lvBoost = lv >= 4 ? 1.45 : lv >= 2 ? 1.2 : 1.0;
        const yCardLv = this.cardLv("yinelle-harmony");
        if (hasRow) dmgMult += 1.8 * lvBoost * (yCardLv >= 3 ? 1.20 : 1.0);
        if (hasCol) speedMult += 1.5 * lvBoost;
        if (hasRow && hasCol) {
          dmgMult *= 1.65;
          speedMult *= 1.4;
          if (lv >= 3) critChance += 0.15;
          if (yCardLv >= 9) critChance += 0.15;
        }
        if (hasAlignmentEngine && (hasRow || hasCol)) {
          dmgMult *= 1.20;
        }
      } else if (u.id === "isolde-solace") {
        // Overcharge multiplier: scales total ATK (incl. banked Frostling ATK) & SP Overcharge!
        const statMult = 1 + 0.22 * lv + 0.16 * (u.star - 1) + (lv >= 4 ? 0.25 * (u.star - 1) : 0);
        dmgMult *= statMult;
        if (lv >= 3) {
          speedMult += 0.18;
          critChance += 0.10;
        }
        if (cLv >= 6 && emptyNeighbors === 4) critChance += 0.15;
      }

      const kChain = kaelisCompSize[i] || (isKaelis(u) ? 1 : 0);
      unitStats[i] = {
        speedMult,
        dmgMult,
        critChance: Math.min(0.88, critChance),
        critDmgBonus: (fBonus.critDmg || 0) + (cWeb.critDmg || 0),
        bossDmgBonus: (gWeb.bossDmg || 0) + (cWeb.bossDmg || 0),
        perkRank: cWeb.perkRank || 0,
        emptyNeighbors,
        kaelisLinked: kChain,
        kaelisChainSize: kChain,
        kaelisVisualStage: isKaelis(u) ? getKaelisVisualStage(kChain) : 0,
        yinelleHarmony: u.id === "yinelle-harmony" && fullYinRows[r] && fullYinCols[c],
      };
    }

    this.synergy = {
      solenneActive,
      solenneCount,
      lunessaActive,
      lunessaCount,
      kaelisLinks,
      kaelisLinkMeta,
      auraLinks,
      unitStats,
    };
  }

  startWave(forcedWave = null) {
    if (forcedWave !== null) this.wave = forcedWave;
    this.inWave = true;
    this.waveSpawned = 0;
    this.spawnAcc = 0;
    const isBossWave = isBossWaveNumber(this.wave);
    // v0.6.9: Dedicated Boss Round every 3 waves — Boss marches out immediately with a light 3-mob escort
    this.waveTotal = isBossWave ? 4 : 12 + Math.min(24, this.wave * 2);
    this.spawnInterval = isBossWave ? 0.85 : Math.max(0.32, 0.92 - this.wave * 0.025);

    if (isBossWave) {
      const bossType = this.getBossDefForWave(this.wave);
      this.bossBanner = { bossDef: bossType, wave: this.wave, t: 0, dur: 2.7 };
      this.spawnAcc = this.spawnInterval; // spawn Boss immediately on next tick
      this.bannerText = "";
      this.bannerTimer = 0;
    } else {
      this.bossBanner = null;
      this.showBanner("⚔️ Wave " + this.wave + " • Monster HP ×" + getWaveHpScale(this.wave).toFixed(1) + " incoming!", 1.8);
    }
  }

  spawnEnemy(forceBoss = false, isPressure = false) {
    const w = this.wave;
    // v0.6.9: Every wave clearly raises monster HP (shared getWaveHpScale curve).
    // Waves 1-2 stay approachable for Lv.1 1★ starters; Wave 3 first Boss is a real test;
    // Waves 4+ ramp steeply so merging, upgrading & Skill Web boosts really matter.
    const hpScale = getWaveHpScale(w);

    const isBoss = forceBoss && !isPressure;
    const isMini = !isBoss && !isPressure && this.waveSpawned > 0 && this.waveSpawned % 6 === 0;
    const isRunner = !isBoss && !isMini && (isPressure ? Math.random() < 0.45 : Math.random() < (w >= 5 ? 0.28 : 0.22));
    const isTank = !isBoss && !isMini && !isRunner && Math.random() < (w >= 5 ? 0.25 : 0.18);

    let maxHp = Math.round(82 * hpScale * (isPressure ? 0.85 : 1));
    let speed = (0.066 + Math.min(0.034, w * 0.0014)) * (isPressure ? 1.08 : 1);
    let radius = isPressure ? 0.017 : 0.019;
    let spReward = Math.round((10 + w * 1.6) * (isPressure ? 0.65 : 1));
    let color = isPressure ? "#e879f9" : "#ef4444";
    let bossDef = null;
    let initShield = 0;

    if (isRunner) {
      maxHp = Math.round(maxHp * 0.65);
      speed *= 1.40;
      radius = 0.015;
      if (!isPressure) color = "#fb923c";
    } else if (isTank) {
      maxHp = Math.round(maxHp * 1.9);
      speed *= 0.72;
      radius = 0.023;
      spReward = Math.round(spReward * 1.45);
      if (!isPressure) color = "#64748b";
    } else if (isMini) {
      maxHp = Math.round(maxHp * 3.0);
      speed *= 0.78;
      radius = 0.026;
      spReward = Math.round(spReward * 2.5);
      color = "#eab308";
    } else if (isBoss) {
      bossDef = this.getBossDefForWave(w);
      maxHp = Math.round(maxHp * (11.0 + w * 0.58));
      speed *= 0.46;
      radius = 0.036;
      spReward = Math.round(130 + w * 16);
      color = bossDef.color;
      if (w >= 15) initShield = Math.round(maxHp * 0.12);
    }

    this.enemies.push({
      uid: nextEntityId++,
      t: 0,
      trackPoints: this.trackPoints,
      hp: maxHp,
      maxHp,
      shield: initShield,
      corruptTimer: 0,
      corruptAmp: 0,
      speed,
      radius,
      spReward,
      color,
      isBoss,
      isMini,
      isPressure,
      isRunner,
      isTank,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      bossDef,
      bossTimer: bossDef ? (bossDef.firstCastDelay || 3.5) : 0,
      bossCastMax: bossDef ? (bossDef.firstCastDelay || 3.5) : 1,
      bossShieldTimer: 0,
      bossShieldAmount: 0,
      pendingTelegraph: null,
      isMiniSlime: false,
      slowTimer: 0,
      slowFactor: 0,
      freezeTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      venomStacks: 0,
      venomTimer: 0,
      venomDps: 0,
      venomTranscendent: false,
      crackTimer: 0,
      crackMult: 0,
      bleedTimer: 0,
      bleedDps: 0,
      acidTimer: 0,
      neuroTimer: 0,
      blightCd: 0,
      thermalCd: 0,
      shatterCd: 0,
      bossMeltCd: 0,
      executedByReaper: false,
      dead: false,
    });
  }

  getTargetableEnemies() {
    const own = this.enemies.filter((e) => !e.dead);
    if (this.hooks.getExternalEnemies) {
      const ext = this.hooks.getExternalEnemies(this);
      if (ext && ext.length > 0) return own.concat(ext);
    }
    return own;
  }

  update(dt, { externalWaveControl = false } = {}) {
    if (this.status !== "playing") return;
    this.time += dt;

    if (this.commanderCd > 0) this.commanderCd = Math.max(0, this.commanderCd - dt);
    if (this.boardSkillCd > 0) this.boardSkillCd = Math.max(0, this.boardSkillCd - dt);
    if (this.alchemistBuffTimer > 0) this.alchemistBuffTimer = Math.max(0, this.alchemistBuffTimer - dt);
    if (this.overchargerBuffTimer > 0) this.overchargerBuffTimer = Math.max(0, this.overchargerBuffTimer - dt);
    if (this.mintaraHasteTimer > 0) this.mintaraHasteTimer = Math.max(0, this.mintaraHasteTimer - dt);
    this.tickUtilityCooldowns(dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = "";
    }
    if (this.bossBanner) {
      this.bossBanner.t += dt;
      if (this.bossBanner.t >= this.bossBanner.dur) this.bossBanner = null;
    }
    for (let ti = 0; ti < this.tileFreeze.length; ti++) {
      if (this.tileFreeze[ti] > 0) this.tileFreeze[ti] = Math.max(0, this.tileFreeze[ti] - dt);
      if (this.tileScorch[ti] > 0) this.tileScorch[ti] = Math.max(0, this.tileScorch[ti] - dt);
    }

    // Wave spawning
    if (!externalWaveControl) {
      if (!this.inWave) {
        this.waveBreakTimer -= dt;
        if (this.waveBreakTimer <= 0) this.startWave();
      } else if (this.waveSpawned < this.waveTotal) {
        this.spawnAcc += dt;
        if (this.spawnAcc >= this.spawnInterval) {
          this.spawnAcc -= this.spawnInterval;
          this.waveSpawned++;
          const isBossSpawn = isBossWaveNumber(this.wave) && this.waveSpawned === 1;
          this.spawnEnemy(isBossSpawn);
        }
      } else if (this.enemies.length === 0) {
        this.inWave = false;
        this.sp += 40 + this.wave * 6;
        this.onWaveCleared();
        if (this.wave >= this.modeDef.maxWaves) {
          this.status = "victory";
          return;
        }
        this.wave++;
        this.waveBreakTimer = 2.4;
      }
    } else if (this.inWave && this.waveSpawned < this.waveTotal) {
      this.spawnAcc += dt;
      if (this.spawnAcc >= this.spawnInterval) {
        this.spawnAcc -= this.spawnInterval;
        this.waveSpawned++;
        const isBossSpawn = isBossWaveNumber(this.wave) && this.waveSpawned === 1;
        this.spawnEnemy(isBossSpawn);
      }
    }

    // Update own enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this.damageEnemy(e, e.burnDps * dt, "ember-scout", true);
      }
      if (e.venomTimer > 0 && e.venomStacks > 0) {
        e.venomTimer -= dt;
        this.damageEnemy(e, e.venomDps * e.venomStacks * dt, "sylvara-thorn", true);
        if (e.venomTimer <= 0) e.venomStacks = 0;
      }
      if (e.bleedTimer > 0) {
        e.bleedTimer -= dt;
        this.damageEnemy(e, e.bleedDps * dt, "nyxara-blade", true);
      }
      if (e.dead) continue;

      if (e.crackTimer > 0) e.crackTimer -= dt;
      if (e.corruptTimer > 0) { e.corruptTimer -= dt; if (e.corruptTimer <= 0) e.corruptAmp = 0; }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.acidTimer > 0) e.acidTimer -= dt;
      if (e.neuroTimer > 0) e.neuroTimer -= dt;
      if (e.blightCd > 0) e.blightCd -= dt;
      if (e.thermalCd > 0) e.thermalCd -= dt;
      if (e.shatterCd > 0) e.shatterCd -= dt;
      if (e.bossMeltCd > 0) e.bossMeltCd -= dt;

      if (e.freezeTimer > 0) {
        e.freezeTimer -= dt;
      } else {
        const slow = e.slowTimer > 0 ? e.slowFactor : 0;
        e.t += e.speed * (1 - slow) * dt;
      }

      if (e.bossShieldTimer > 0) {
        e.bossShieldTimer = Math.max(0, e.bossShieldTimer - dt);
        if (e.bossShieldTimer === 0 && e.bossShieldAmount > 0) {
          e.shield = Math.max(0, e.shield - e.bossShieldAmount);
          e.bossShieldAmount = 0;
        }
      }

      if (e.isBoss && e.bossDef && e.freezeTimer <= 0) {
        if (e.pendingTelegraph) {
          e.pendingTelegraph.t += dt;
          if (e.pendingTelegraph.t >= e.pendingTelegraph.dur) {
            const tele = e.pendingTelegraph;
            e.pendingTelegraph = null;
            this.bossTelegraphs = this.bossTelegraphs.filter((x) => x !== tele);
            this.executeBossAbility(e, tele);
            e.bossTimer = e.bossDef.abilityInterval;
            e.bossCastMax = e.bossDef.abilityInterval;
          }
        } else {
          e.bossTimer -= dt;
          if (e.bossTimer <= 0) {
            e.bossTimer = 0;
            this.beginBossTelegraph(e);
          }
        }
      }

      if (e.t >= 1) {
        e.dead = true;
        if (e.pendingTelegraph) {
          this.bossTelegraphs = this.bossTelegraphs.filter((x) => x !== e.pendingTelegraph);
          e.pendingTelegraph = null;
        }
        const loss = e.isBoss ? Math.min(Math.max(1, this.lives), 2) : 1;
        if (this.hooks.onLeak) {
          this.hooks.onLeak(this, loss);
        } else {
          this.lives -= loss;
          this.showBanner("💥 Enemy breached! " + Math.max(0, this.lives) + " hearts left", 2.0);
          if (this.lives <= 0) {
            this.lives = 0;
            this.status = "gameover";
            return;
          }
        }
      }
    }

    const visibleEnemies = this.getTargetableEnemies();
    const globalHaste = (this.overchargerBuffTimer > 0 ? 1.6 : 1.0) * (this.mintaraHasteTimer > 0 ? 1.15 : 1.0);

    for (let i = 0; i < this.grid.length; i++) {
      const u = this.grid[i];
      if (!u) continue;
      if (this.tileFreeze[i] > 0) continue; // v0.6.5: Frozen Champions cannot attack or tick abilities
      const def = CHAMPION_MAP[u.id];
      const lv = this.levels[u.id] || 1;
      const stats = this.synergy.unitStats[i] || { speedMult: 1, dmgMult: 1, critChance: 0.08 };

      if (u.speedBuffTimer > 0) u.speedBuffTimer = Math.max(0, u.speedBuffTimer - dt);
      if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt / (u.throwDur || 0.3)); // v0.6.11: ~0.30s 3-phase throw
      if (u.jiggleTimer > 0) u.jiggleTimer = Math.max(0, u.jiggleTimer - dt / 0.42);
      if (u.spawnAnim > 0) u.spawnAnim = Math.max(0, u.spawnAnim - dt / 0.48);

      if (u.id === "coin-sprite") {
        const interval = (7.5 - (u.star >= 7 ? 1.5 : u.star >= 5 ? 1.0 : u.star >= 3 ? 0.5 : 0)) * (lv >= 3 ? 0.9 : 1);
        u.timer += dt;
        if (u.timer >= interval) {
          u.timer -= interval;
          const lvMult = 1 + (lv >= 2 ? 0.3 : 0) + (lv >= 4 ? 0.55 : 0);
          let gain = Math.round(12 * u.star * lvMult * this.supportPotency(u));
          if (lv >= 5 && Math.random() < 0.2) gain *= 2;
          this.sp += gain;
          const p = this.tileCenter(i);
          this.addText(p.x, p.y - 0.02, "+" + gain + " SP", "#f5b942");
        }
      } else if (u.id === "mintara-coil") {
        const interval = 9.0 * (lv >= 3 ? 0.88 : 1);
        u.timer += dt;
        if (u.timer >= interval) {
          u.timer -= interval;
          const lvMult = 1 + (lv >= 2 ? 0.3 : 0);
          const gain = Math.round(22 * u.star * lvMult * this.supportPotency(u));
          this.sp += gain;
          const p = this.tileCenter(i);
          this.addText(p.x, p.y - 0.02, "+" + gain + " SP", "#2dd4bf");
          this.addRing(p.x, p.y, 0.06, "#2dd4bf", 0.35);
          if (lv >= 5) this.mintaraHasteTimer = Math.max(this.mintaraHasteTimer, 2.0);
          if (u.star >= 5 && visibleEnemies.length > 0) {
            const targets = this.getLeadEnemies(lv >= 4 ? 3 : 1, visibleEnemies);
            const zapDmg = (70 + u.star * 35) * (lv >= 4 ? 2 : 1);
            for (const t of targets) {
              const ep = this.enemyPos(t);
              this.addBeam(p.x, p.y, ep.x, ep.y, "#2dd4bf", 0.22);
              this.damageEnemy(t, zapDmg, "mintara-coil");
            }
          }
        }
      } else if (u.id === "t-aurelia-verdant") {
        if (u.star < 7) {
          const orderSpec = (this.skillBonuses.order && this.skillBonuses.order.specialty) || 0;
          const interval = Math.max(4.0, 11.5 - 0.65 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.0 : 0) - orderSpec * 1.0) / this.supportPotency(u);
          u.timer += dt;
          if (u.timer >= interval) {
            const p = this.tileCenter(i);
            let jump = 1;
            if (u.tMode === "doubleJump") {
              const chance = lv >= 4 ? 0.70 : 0.55;
              if (Math.random() < chance) jump = 2;
            } else if (u.tMode === "siphon") {
              const spBurst = Math.round((50 + 25 * u.star) * (lv >= 2 ? 1.25 : 1) * this.supportPotency(u));
              this.sp += spBurst;
              this.addText(p.x, p.y - 0.045, "SIPHON +" + spBurst + " SP", "#10b981", 0.9);
            }
            const nextStar = Math.min(7, u.star + jump);
            const nextId = this.rollRandomDeckChampion();
            this.grid[i] = this.createUnit(nextId, nextStar);
            if (lv >= 5) {
              const allies = [];
              for (let k = 0; k < this.grid.length; k++) if (k !== i && this.grid[k]) allies.push(this.grid[k]);
              if (allies.length > 0) allies[Math.floor(Math.random() * allies.length)].speedBuffTimer = 4.0;
            }
            this.addRing(p.x, p.y, 0.08, jump === 2 ? "#facc15" : "#10b981", 0.45);
            this.addText(p.x, p.y, jump === 2 ? "DOUBLE-JUMP +" + jump + "★!" : "EVOLVED ★" + nextStar, jump === 2 ? "#facc15" : "#34d399", 0.85);
            this.recomputeSynergies();
          }
        } else {
          u.timer += dt;
          if (u.timer >= 6.0) {
            u.timer -= 6.0;
            const gain = Math.round(45 * (lv >= 3 ? 1.35 : 1) * this.supportPotency(u));
            this.sp += gain;
            const p = this.tileCenter(i);
            this.addRing(p.x, p.y, 0.06, "#10b981", 0.35);
            this.addText(p.x, p.y - 0.02, "+" + gain + " SP ✦", "#34d399", 0.85);
          }
        }
      } else if (u.id === "aurelia-verdant" && u.star < 7) {
        const interval = Math.max(6.5, 15.0 - 0.7 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.2 : 0)) / this.supportPotency(u);
        u.timer += dt;
        if (u.timer >= interval) {
          const p = this.tileCenter(i);
          const doubleJump = (lv >= 5 || u.star <= 3) && Math.random() < (lv >= 5 ? 0.30 : 0.14);
          const nextStar = Math.min(7, u.star + (doubleJump ? 2 : 1));
          const nextId = this.rollRandomDeckChampion();
          this.grid[i] = this.createUnit(nextId, nextStar);
          if (lv >= 4) {
            this.sp += 25;
            this.addText(p.x, p.y + 0.02, "+25 SP", "#34d399");
          }
          if (nextId === "aurelia-verdant" && nextStar === 7) {
            this.sp += 180;
            this.addText(p.x, p.y - 0.04, "+180 SP", "#34d399");
          }
          this.addRing(p.x, p.y, 0.08, "#34d399", 0.45);
          this.addText(p.x, p.y - 0.02, doubleJump ? "+2★!" : "+1★", "#34d399");
          this.recomputeSynergies();
          continue;
        }
      }

      if (u.id === "orbitra-vale") {
        u.orbitAngle += dt * (2.2 + u.star * 0.25 + (lv >= 2 ? 0.5 : 0));
        u.orbitPulseCd -= dt;
        if (u.orbitPulseCd <= 0 && visibleEnemies.length > 0) {
          u.orbitPulseCd = Math.max(0.28, 0.75 - u.star * 0.06);
          const p = this.tileCenter(i);
          const reach = lv >= 3 ? 0.38 : 0.30;
          const pct = lv >= 4 ? 0.045 : lv >= 2 ? 0.034 : 0.025;
          let hits = 0;
          for (const e of visibleEnemies) {
            if (e.dead) continue;
            const ep = this.enemyPos(e);
            if (Math.hypot(ep.x - p.x, ep.y - p.y) <= reach) {
              const dmg = Math.max(12, e.hp * (e.isBoss ? Math.min(0.015, pct * 0.4) : pct));
              this.damageEnemy(e, dmg, "orbitra-vale");
              if (lv >= 5) {
                e.slowTimer = Math.max(e.slowTimer, 1.0);
                e.slowFactor = Math.max(e.slowFactor, 0.25);
              }
              hits++;
              if (hits >= u.star) break;
            }
          }
        }
      }

      const scorchMult = this.tileScorch[i] > 0 ? 0.65 : 1.0;
      const unitHaste = globalHaste * stats.speedMult * (u.speedBuffTimer > 0 ? 1.45 : 1.0) * scorchMult;
      const starRateBoost = 1 + (u.star - 1) * 0.48;
      u.cd -= dt * def.fireRate * starRateBoost * unitHaste;
      if (u.cd <= 0 && visibleEnemies.length > 0) {
        u.cd = 1.0;
        this.fireUnit(i, u, stats, visibleEnemies);
      }
    }

    for (const proj of this.projectiles) {
      if (proj.done) continue;
      if (!proj.target || proj.target.dead) {
        proj.done = true;
        continue;
      }
      const tp = this.enemyPos(proj.target);
      const dx = tp.x - proj.x;
      const dy = tp.y - proj.y;
      const dist = Math.hypot(dx, dy);
      proj.age = (proj.age || 0) + dt;
      if (dist > 1e-6) proj.angle = Math.atan2(dy, dx);
      const step = proj.speed * dt;
      if (dist <= step + 0.015) {
        proj.done = true;
        // v0.6.11: cartoon hit-pop ring + directional impact sparks where the throw lands
        this.effects.push({ type: "hitpop", x: tp.x, y: tp.y, color: proj.color || "#fde047", angle: proj.angle || 0, sparks: 5, t: 0, dur: 0.26 });
        proj.onHit(proj.target, tp);
      } else {
        if (!proj.trail) proj.trail = [];
        proj.trail.push({ x: proj.x, y: proj.y });
        if (proj.trail.length > 9) proj.trail.shift();
      proj.spin = (proj.spin || 0) + dt * 17 * (proj.spinDir || 1);
        proj.x += (dx / dist) * step;
        proj.y += (dy / dist) * step;
      }
    }
    if (this.acidPools.length > 0) {
      for (const pool of this.acidPools) {
        pool.dur -= dt;
        for (const e of visibleEnemies) {
          if (e.dead) continue;
          const ep = this.enemyPos(e);
          if (Math.hypot(ep.x - pool.x, ep.y - pool.y) <= pool.radius) {
            this.damageEnemy(e, pool.dps * dt, "t-sylvara-thorn", true);
            e.acidTimer = Math.max(e.acidTimer, 2.5);
            if (e.venomStacks < 8) {
              e.venomStacks = Math.min(8, e.venomStacks + dt * 1.2);
              e.venomTimer = Math.max(e.venomTimer, 3.0);
              e.venomDps = Math.max(e.venomDps, 12);
            }
          }
        }
      }
      this.acidPools = this.acidPools.filter((p) => p.dur > 0);
    }
    this.projectiles = this.projectiles.filter((p) => !p.done);
    this.enemies = this.enemies.filter((e) => !e.dead);
    for (const fx of this.effects) fx.t += dt;
    this.effects = this.effects.filter((fx) => fx.t < fx.dur);
  }

  getLeadEnemies(count = 1, list = null) {
    const src = list || this.getTargetableEnemies();
    const alive = src.filter((e) => !e.dead);
    alive.sort((a, b) => b.t - a.t);
    return alive.slice(0, count);
  }

  fireUnit(tileIdx, u, stats, visibleEnemies) {
    const def = CHAMPION_MAP[u.id];
    const lv = this.levels[u.id] || 1;
    const p = this.tileCenter(tileIdx);
    const target = this.getLeadEnemies(1, visibleEnemies)[0];
    if (!target) return;

    const tp0 = this.enemyPos(target);
    // v0.6.11: directional throwing — normalized aim vector from the Champion's tile to the target monster.
    const adx = tp0.x - p.x;
    const ady = tp0.y - p.y;
    const alen = Math.hypot(adx, ady) || 1;
    u.aimDx = adx / alen;
    u.aimDy = ady / alen;
    u.aimAngle = Math.atan2(u.aimDy, u.aimDx);
    u.facing = u.aimDx < -0.08 ? -1 : (u.aimDx > 0.08 ? 1 : (u.facing || 1));
    u.attackAngle = u.aimAngle;
    // Fast attackers: keep the throw punchy but never restart mid wind-up/snap (prevents jitter).
    const throwProgress = 1 - (u.attackAnim || 0);
    if (!(u.attackAnim > 0 && throwProgress < 0.5)) {
      u.attackAnim = 1.0;
      u.throwDur = 0.3;
    }
    u.shots++;
    const progLv = this.cardLv(u.id);
    // v0.6.9: role-driven Carry vs Support ATK scaling (shared with UI previews)
    const progMult = championProgMult(def, progLv);
    let maxBoardStar = 1;
    if (this.frostlingBankedAtk > 0) {
      for (const cell of this.grid) if (cell && cell.star > maxBoardStar) maxBoardStar = cell.star;
    }
    let flatBonus = 0;
    if (this.frostlingBankedAtk > 0 && (u.star >= maxBoardStar || u.id === "isolde-solace")) {
      const statExplode = u.id === "isolde-solace" && this.activeDeckSynergies.has("stat-explosion") ? 1.35 : 1.0;
      flatBonus += this.frostlingBankedAtk * statExplode;
      if (statExplode > 1) this.recordSynergy("stat-explosion");
    }
    if (u.id === "isolde-solace" && this.isoldeOvercharge > 0) {
      const ocRate = ((lv >= 2 ? 6.5 : 4.8) + (lv - 1) * 1.8) * (progLv >= 3 ? 1.25 : 1.0);
      flatBonus += this.isoldeOvercharge * ocRate;
    }
    let dmg = (def.baseDamage * progMult * roleStarAtkMult(def, u.star) * roleBattleLevelAtkMult(def, lv) + flatBonus) * stats.dmgMult;

    if (u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") {
      dmg += this.ravelleBonusDmg;
    } else if (u.id === "cassia-combo") {
      const comboScale = (lv >= 4 ? 0.27 : lv >= 2 ? 0.22 : 0.18) * (1 + (u.star - 1) * 0.25) * (progLv >= 3 ? 1.20 : 1.0);
      dmg *= 1 + this.cassiaCombo * comboScale;
    } else if (u.id === "solenne-pyra" || u.id === "t-solenne-pyra") {
      const isT = u.id === "t-solenne-pyra";
      if (u.heatTarget === target.uid) {
        const cap = isT ? (lv >= 2 ? 16 : 13) : (u.star >= 7 ? 14 : 10);
        const step = isT ? (lv >= 2 ? 1.55 : 1.2) * (u.tMode === "lance" ? 1.35 : 1) : (lv >= 2 ? 1.35 : 1);
        u.heatStacks = Math.min(cap, u.heatStacks + step);
      } else {
        u.heatTarget = target.uid;
        u.heatStacks = 1;
      }
      const maxHeatBonus = isT ? (lv >= 4 ? 3.1 : 2.2) : (lv >= 4 ? 2.4 : 1.7);
      dmg *= 1 + (u.heatStacks / 10) * maxHeatBonus;
    }

    let critChance = stats.critChance;
    if (progLv >= 10 && !def.transcendentId) critChance += 0.10;
    if (u.id === "spark-link" && (u.star >= 5 || lv >= 5)) critChance += 0.22;
    if (u.id === "spark-link" && progLv >= 9) critChance += 0.15;
    if (u.id === "mimelle-jinx" && progLv >= 9) critChance += 0.15;
    if (u.id === "iron-striker" && progLv >= 9) critChance += 0.15;
    if (u.id === "nyxara-blade" && progLv >= 9) critChance += 0.15;
    if (u.id === "ravelle-nocturne" && progLv >= 6) critChance += 0.15;
    if (u.id === "t-ravelle-nocturne" && progLv >= 9) critChance += 0.15;
    if ((u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") && lv >= 4) critChance += (u.id === "t-ravelle-nocturne" ? 0.20 : 0.15);
    if (u.id === "cassia-combo" && lv >= 5 && this.cassiaCombo >= 15) critChance += 0.15;
    if (u.id === "cassia-combo" && progLv >= 9) critChance += Math.min(0.20, this.cassiaCombo * 0.01);

    const isCrit = Math.random() < Math.min(0.95, critChance);
    // Global Crit Damage % (base 150% + 6% per Champion level across roster) + Skill Tree + Champion Crit bonuses
    let critMult = this.globalCritMult + (stats.critDmgBonus || 0);
    if (u.id === "isolde-solace" && lv >= 5 && stats.emptyNeighbors === 4) critMult += 0.65;
    if (u.id === "isolde-solace" && progLv >= 9) critMult += 0.35;
    if (u.id === "ravelle-nocturne" && u.star >= 7) critMult += 0.45;
    if (u.id === "t-ravelle-nocturne" && (u.star >= 5 || lv >= 5)) critMult += 0.55;
    if (isCrit) dmg *= critMult;

    if (target.isBoss || target.isMini) {
      if (stats.bossDmgBonus > 0) dmg *= 1 + stats.bossDmgBonus;
      if (u.id === "orbitra-vale" && progLv >= 9 || u.id === "nyxara-blade" && progLv >= 6) dmg *= 1.25;
    }

    if (u.id === "spark-link") {
      const bounces = u.star + 1 + (lv >= 4 ? 1 : 0) + (progLv >= 3 ? 1 : 0);
      const targets = this.getLeadEnemies(bounces, visibleEnemies);
      let prev = p;
      let curDmg = dmg;
      const retain = Math.min(0.98, (lv >= 2 ? 0.88 : 0.78) + (progLv >= 6 ? 0.10 : 0));
      for (const e of targets) {
        const ep = this.enemyPos(e);
        this.addBeam(prev.x, prev.y, ep.x, ep.y, "#ffd166", 0.18);
        this.damageEnemy(e, curDmg, u.id, false, isCrit);
        curDmg *= retain;
        prev = ep;
      }
      return;
    }

    if ((u.id === "kaelis-gearhart" && (u.star >= 7 || (progLv >= 9 && (stats.kaelisChainSize || 1) >= 5))) || (u.id === "t-kaelis-gearhart" && u.star >= 5)) {
      const isT = u.id === "t-kaelis-gearhart";
      const beamCount = (isT && lv >= 5 ? 5 : 4) + (isT && progLv >= 9 ? 1 : 0);
      const beamColor = isT ? (u.tMode === "power" ? "#facc15" : "#22d3ee") : "#38bdf8";
      const targets = this.getLeadEnemies(beamCount, visibleEnemies);
      for (const e of targets) {
        const ep = this.enemyPos(e);
        this.addBeam(p.x, p.y, ep.x, ep.y, beamColor, 0.22);
        this.damageEnemy(e, dmg * (isT ? 1.22 : 1.15), u.id, false, isCrit);
      }
      return;
    }

    if (u.id === "t-solenne-pyra" && this.synergy.solenneActive && u.tMode === "lance") {
      const bossTarget = visibleEnemies.find((e) => !e.dead && (e.isBoss || e.isMini)) || target;
      const ep = this.enemyPos(bossTarget);
      const bossBonus = (bossTarget.isBoss || bossTarget.isMini) ? (lv >= 3 ? 2.1 : 1.85) : 1.35;
      this.addBeam(p.x, p.y, ep.x, ep.y, "#fef08a", 0.22);
      this.damageEnemy(bossTarget, dmg * bossBonus, u.id, false, isCrit);
      return;
    }

    if (u.id === "yinelle-harmony" && stats.yinelleHarmony) {
      const ep = this.enemyPos(target);
      this.addBeam(p.x, p.y, ep.x, ep.y, "#f8fafc", 0.18);
      this.damageEnemy(target, dmg, u.id, false, isCrit);
      if (lv >= 3) {
        for (const s of this.getEnemiesNear(ep, 0.08, target.uid)) this.damageEnemy(s, dmg * 0.5, u.id);
      }
      return;
    }

    // v0.6.11: hurl from the Champion's forward throwing hand (offset ~14px along the aim, slightly lifted)
    const bb = this.boardBounds;
    const handOff = 0.042 * (bb.width / 0.70);
    const hx = p.x + u.aimDx * handOff;
    const hy = p.y + u.aimDy * handOff * 0.8 - 0.022 * (bb.height / 0.66);
    this.projectiles.push({
      sx: hx,
      sy: hy,
      x: hx,
      y: hy,
      spin: Math.random() * Math.PI * 2,
      spinDir: u.facing || 1,
      speed: 1.65,
      color: def.color,
      faction: (def.faction || "magic").toLowerCase(),
      champId: u.id,
      isTrans: Boolean(def.isTranscendentCard),
      angle: u.attackAngle,
      age: 0,
      trail: [{ x: hx, y: hy }],
      size: u.star >= 5 ? 5.8 : 4.4,
      target,
      done: false,
      onHit: (e, ep) => {
        if (e.dead) return;
        let finalDmg = dmg;

        if (u.id === "iron-striker") {
          const bossMult = (lv >= 3 ? 2.5 : 2.0) + (u.star - 1) * 0.25;
          if (e.isBoss || e.isMini) finalDmg *= bossMult;
          if (u.star >= 5) {
            e.crackTimer = 4.0;
            e.crackMult = lv >= 5 ? 0.35 : 0.25;
          }
          if (lv >= 4) {
            for (const near of this.getEnemiesNear(ep, 0.085, e.uid)) this.damageEnemy(near, finalDmg * 0.2, u.id);
          }
        }

        if (u.id === "brinelle-frost") {
          const shatterMult = lv >= 3 ? 1.55 : 1.35;
          if (e.freezeTimer > 0) finalDmg *= shatterMult;
          const freezeChance = Math.min(0.9, (0.18 + u.star * 0.04 + (lv >= 2 ? 0.08 : 0)) * this.supportPotency(u));
          if (Math.random() < freezeChance && !e.isBoss) {
            e.freezeTimer = Math.max(e.freezeTimer, (1.1 + (lv >= 2 ? 0.3 : 0)) * Math.min(2.2, this.supportPotency(u)));
            this.addRing(ep.x, ep.y, 0.04, "#7dd3fc", 0.3);
          }
          if (u.star >= 5) {
            for (const near of this.getEnemiesNear(ep, 0.075, e.uid)) this.damageEnemy(near, finalDmg * 0.55, u.id);
          }
        }

        if (u.id === "frostling") {
          const slowStrength = Math.min(0.75, (0.22 + u.star * 0.04 + (lv >= 2 ? 0.06 : 0) + (lv >= 5 ? 0.1 : 0)) * this.supportPotency(u));
          const slowDur = 2.2 + (lv >= 2 ? 0.8 : 0);
          e.slowTimer = Math.max(e.slowTimer, slowDur);
          e.slowFactor = Math.max(e.slowFactor, slowStrength);
          if (u.star >= 5 || (lv >= 4 && u.star >= 3)) {
            for (const near of this.getEnemiesNear(ep, 0.085, e.uid)) {
              near.slowTimer = Math.max(near.slowTimer, slowDur * 0.8);
              near.slowFactor = Math.max(near.slowFactor, slowStrength * 0.85);
            }
          }
          if (u.star >= 7 && u.shots % 4 === 0 && !e.isBoss) e.freezeTimer = Math.max(e.freezeTimer, 1.2);
        }

        if (u.id === "ember-scout") {
          const burnDps = (8 + u.star * 5) * (lv >= 2 ? 1.25 : 1);
          const burnDur = lv >= 4 ? 4.0 : 2.5;
          e.burnTimer = Math.max(e.burnTimer, burnDur);
          e.burnDps = Math.max(e.burnDps, burnDps);
          const isSolarFlare = lv >= 5 && u.shots % 5 === 0;
          if (isSolarFlare) finalDmg *= 2.2;
          if (u.star >= 3 || isSolarFlare) {
            const rad = (u.star >= 7 ? 0.11 : 0.075) * (lv >= 3 ? 1.25 : 1);
            this.addRing(ep.x, ep.y, rad, "#ff6b35", 0.25);
            for (const near of this.getEnemiesNear(ep, rad, e.uid)) {
              this.damageEnemy(near, finalDmg * 0.45, u.id);
              if (u.star >= 5) {
                near.burnTimer = Math.max(near.burnTimer, burnDur);
                near.burnDps = Math.max(near.burnDps, burnDps);
              }
            }
          }
        }

        if (u.id === "sylvara-thorn") {
          const natSpec = (this.skillBonuses.nature && this.skillBonuses.nature.specialty) || 0;
          const corruptVal = 0.18 + u.star * 0.10 + (lv >= 2 ? 0.05 : 0) + (lv >= 4 ? 0.10 : 0) + natSpec * 0.10;
          e.corruptAmp = Math.max(e.corruptAmp || 0, corruptVal);
          e.corruptTimer = Math.max(e.corruptTimer || 0, 5.0);
          if (lv >= 3 && u.star >= 3) {
            for (const near of this.getEnemiesNear(ep, 0.085, e.uid).slice(0, 2)) {
              near.corruptAmp = Math.max(near.corruptAmp || 0, corruptVal * 0.85);
              near.corruptTimer = Math.max(near.corruptTimer || 0, 4.0);
            }
          }
          const maxStacks = 4 + u.star + (lv >= 3 ? 3 : 0);
          e.venomStacks = Math.min(maxStacks, e.venomStacks + (u.star >= 5 ? 2 : 1));
          e.venomTimer = 4.5;
          e.venomDps = (7 + u.star * 4) * (lv >= 2 ? 1.3 : 1);
          if (u.star >= 7) e.venomTranscendent = true;
          if (u.star >= 7 && e.venomStacks >= 5 && u.shots % 3 === 0) {
            this.addRing(ep.x, ep.y, 0.09, "#4ade80", 0.35);
            for (const near of this.getEnemiesNear(ep, 0.09)) this.damageEnemy(near, finalDmg * 0.65, u.id);
          }
          if (lv >= 5 && e.venomStacks >= 5) finalDmg += e.maxHp * (e.isBoss ? 0.008 : 0.025);
        }

        if (u.id === "t-sylvara-thorn") {
          const natSpec = (this.skillBonuses.nature && this.skillBonuses.nature.specialty) || 0;
          const corruptVal = 0.24 + u.star * 0.12 + (lv >= 4 ? 0.12 : 0) + natSpec * 0.12;
          e.corruptAmp = Math.max(e.corruptAmp || 0, corruptVal);
          e.corruptTimer = Math.max(e.corruptTimer || 0, 5.5);
          const maxStacks = 6 + u.star + (lv >= 3 ? 4 : 0);
          e.venomStacks = Math.min(maxStacks, e.venomStacks + (u.star >= 4 ? 2 : 1));
          e.venomTimer = 5.5;
          e.venomDps = (11 + u.star * 5.5) * (lv >= 2 ? 1.35 : 1);
          e.venomTranscendent = true;
          if (u.tMode === "acid") {
            e.acidTimer = 5.5;
          } else {
            e.neuroTimer = 5.5;
            e.slowTimer = Math.max(e.slowTimer, 2.5);
            e.slowFactor = Math.max(e.slowFactor, 0.25);
          }
          if (e.acidTimer > 0 && e.neuroTimer > 0 && e.blightCd <= 0) {
            e.blightCd = 1.5;
            const detDmg = (finalDmg * 1.6 + e.maxHp * (e.isBoss ? 0.018 : 0.07)) * (lv >= 2 ? 1.3 : 1);
            this.addRing(ep.x, ep.y, 0.115, "#a3e635", 0.4);
            this.addText(ep.x, ep.y - 0.04, "BLIGHT DETONATION!", "#a3e635", 0.95);
            this.recordSynergy("blight-detonation");
            this.damageEnemy(e, detDmg, u.id);
            for (const near of this.getEnemiesNear(ep, 0.11, e.uid)) {
              this.damageEnemy(near, detDmg * 0.6, u.id);
            }
          }
        }

        if ((u.id === "solenne-pyra" || u.id === "t-solenne-pyra") && this.synergy.solenneActive) {
          const isT = u.id === "t-solenne-pyra";
          const rad = (isT ? 0.12 + u.star * 0.01 : 0.09 + u.star * 0.008) * (lv >= 3 ? 1.35 : 1);
          this.addRing(ep.x, ep.y, rad, isT ? "#fb923c" : (u.star >= 7 ? "#fde047" : "#fb923c"), 0.32);
          for (const near of this.getEnemiesNear(ep, rad, e.uid)) {
            this.damageEnemy(near, finalDmg * (isT ? 0.75 : 0.6), u.id);
            if (isT && lv >= 5) {
              near.burnTimer = Math.max(near.burnTimer, 3.0);
              near.burnDps = Math.max(near.burnDps, 18 + u.star * 6);
            }
          }
        }

        if (u.id === "cassia-combo" && lv >= 3 && this.cassiaCombo >= 10) {
          this.addRing(ep.x, ep.y, 0.075, "#fb7185", 0.25);
          for (const near of this.getEnemiesNear(ep, 0.075, e.uid)) this.damageEnemy(near, finalDmg * 0.4, u.id);
        }

        if (u.id === "isolde-solace" && u.star >= 5) {
          for (const near of this.getEnemiesNear(ep, 0.09, e.uid)) this.damageEnemy(near, finalDmg * 0.5, u.id);
        }

        if (u.id === "nyxara-blade" && lv >= 3) {
          e.bleedTimer = 3.0;
          e.bleedDps = Math.max(e.bleedDps, 12 + u.star * 6);
        }

        if ((u.id === "ravelle-nocturne" || u.id === "t-ravelle-nocturne") && !e.isBoss) {
          const hasBlightExec = this.activeDeckSynergies.has("blight-execution") && e.venomStacks >= 3;
          let thresh = 0;
          if (u.id === "t-ravelle-nocturne") {
            if (u.tMode === "reaper") thresh = 0.18 + (hasBlightExec ? 0.05 : 0);
            else if (hasBlightExec) thresh = 0.12;
          } else {
            if (u.star >= 7) thresh = 0.15 + (hasBlightExec ? 0.05 : 0);
            else if (hasBlightExec) thresh = 0.10;
          }
          if (thresh > 0 && e.hp / e.maxHp < thresh) {
            finalDmg = e.hp + 999;
            e.executedByReaper = u.id === "t-ravelle-nocturne" && u.tMode === "reaper";
            if (hasBlightExec) {
              this.recordSynergy("blight-execution");
              this.addText(ep.x, ep.y - 0.035, "BLIGHT EXECUTE!", "#f43f5e", 0.85);
            } else if (e.executedByReaper) {
              this.addText(ep.x, ep.y - 0.035, "REAPER EXECUTE!", "#f43f5e", 0.8);
            }
          }
        }

        this.damageEnemy(e, finalDmg, u.id, false, isCrit);
      },
    });
  }

  getEnemiesNear(pos, radius, excludeUid = null) {
    const out = [];
    for (const e of this.getTargetableEnemies()) {
      if (e.dead || e.uid === excludeUid) continue;
      const ep = this.enemyPos(e);
      if (Math.hypot(ep.x - pos.x, ep.y - pos.y) <= radius) out.push(e);
    }
    return out;
  }

  damageEnemy(e, amount, sourceChampId, isDot = false, isCrit = false) {
    if (e.dead || amount <= 0) return;
    let mult = 1.0;
    if (e.crackTimer > 0) mult += e.crackMult;
    if (e.corruptTimer > 0 && e.corruptAmp > 0) {
      const sExtra = (this.cardLv("sylvara-thorn") >= 3 ? 0.10 : 0) + (this.cardLv("t-sylvara-thorn") >= 6 ? 0.12 : 0);
      mult += e.corruptAmp + sExtra;
    }
    if (e.venomStacks > 0) {
      const hasTSylv = this.deck.includes("t-sylvara-thorn");
      const sLv = this.levels[hasTSylv ? "t-sylvara-thorn" : "sylvara-thorn"] || 1;
      let perStack = hasTSylv ? (sLv >= 4 ? 0.08 : 0.06) : (sLv >= 4 ? 0.06 : 0.04);
      if (this.activeDeckSynergies.has("toxic-shatter") && (e.freezeTimer > 0 || e.slowTimer > 0)) {
        perStack *= 1.4;
      }
      mult += e.venomStacks * perStack;
    }
    if (e.slowTimer > 0 && (this.levels["frostling"] || 1) >= 3) mult += 0.08;
    if (e.slowTimer > 0 && this.cardLv("frostling") >= 9) mult += 0.12;
    if (e.freezeTimer > 0 && this.cardLv("brinelle-frost") >= 6) mult += 0.15;
    if (isCrit && e.neuroTimer > 0) mult *= 1.35;

    if (!isDot && sourceChampId) {
      if (
        this.activeDeckSynergies.has("thermal-shock") &&
        (sourceChampId === "ember-scout" || sourceChampId === "solenne-pyra" || sourceChampId === "t-solenne-pyra") &&
        (e.slowTimer > 0 || e.freezeTimer > 0)
      ) {
        mult *= 1.35;
        if (e.thermalCd <= 0) {
          e.thermalCd = 1.2;
          const ep = this.enemyPos(e);
          this.addRing(ep.x, ep.y, 0.06, "#fb923c", 0.28);
          this.addText(ep.x, ep.y - 0.04, "THERMAL SHOCK!", "#fb923c", 0.85);
          this.recordSynergy("thermal-shock");
        }
      }
      if (
        this.activeDeckSynergies.has("toxic-shatter") &&
        e.venomStacks > 0 &&
        e.freezeTimer > 0 &&
        (sourceChampId === "brinelle-frost" || sourceChampId === "frostling" || sourceChampId === "sylvara-thorn" || sourceChampId === "t-sylvara-thorn")
      ) {
        mult *= 1.25;
        if (e.shatterCd <= 0) {
          e.shatterCd = 1.2;
          const ep = this.enemyPos(e);
          this.addRing(ep.x, ep.y, 0.065, "#4ade80", 0.28);
          this.addText(ep.x, ep.y - 0.04, "TOXIC SHATTER!", "#4ade80", 0.85);
          this.recordSynergy("toxic-shatter");
        }
      }
      if (
        this.activeDeckSynergies.has("boss-melt") &&
        e.crackTimer > 0 &&
        (e.isBoss || e.isMini) &&
        (sourceChampId === "kaelis-gearhart" || sourceChampId === "t-kaelis-gearhart" || sourceChampId === "orbitra-vale")
      ) {
        mult *= 1.30;
        if (e.bossMeltCd <= 0) {
          e.bossMeltCd = 1.2;
          const ep = this.enemyPos(e);
          this.addText(ep.x, ep.y - 0.045, "BOSS MELT!", "#f59e0b", 0.85);
          this.recordSynergy("boss-melt");
        }
      }
    }

    let dmg = amount * mult;
    if (e.shield > 0) {
      const absorbed = Math.min(e.shield, dmg);
      e.shield -= absorbed;
      dmg -= absorbed;
    }

    e.hp -= dmg;
    if (!isDot) e.hitFlash = 0.13;
    if (sourceChampId && this.damageByChamp[sourceChampId] !== undefined) {
      this.damageByChamp[sourceChampId] += dmg;
    }

    if (!isDot && (isCrit || dmg >= 60)) {
      const ep = this.enemyPos(e);
      this.addText(
        ep.x + (Math.random() - 0.5) * 0.03,
        ep.y - 0.02,
        isCrit ? Math.round(dmg) + "!" : String(Math.round(dmg)),
        isCrit ? "#fde047" : "#f8fafc"
      );
    }

    if (e.hp <= 0) {
      e.dead = true;
      this.kills++;
      const ep = this.enemyPos(e);
      const spGain = e.spReward * (this.alchemistBuffTimer > 0 ? 2 : 1);
      this.sp += spGain;

      if (e.isBoss) {
        if (e.pendingTelegraph) {
          this.bossTelegraphs = this.bossTelegraphs.filter((x) => x !== e.pendingTelegraph);
          e.pendingTelegraph = null;
        }
        this.bossesDefeated++;
        const goldBounty = 75 + this.wave * 10;
        const gemBounty = Math.max(1, Math.floor(this.wave / 5));
        this.bossBountyGold += goldBounty;
        this.bossBountyGems += gemBounty;
        this.addRing(ep.x, ep.y, 0.16, "#fde047", 0.65);
        this.addRing(ep.x, ep.y, 0.11, e.color || "#f97316", 0.5);
        this.addText(ep.x, ep.y - 0.04, "👑 BOSS SLAIN! +" + spGain + " SP", "#fde047", 1.35);
      }

      if (this.hooks.onKill) this.hooks.onKill(this, e);

      if (sourceChampId === "ravelle-nocturne" || sourceChampId === "t-ravelle-nocturne") {
        const isT = sourceChampId === "t-ravelle-nocturne";
        const rLv = this.levels[sourceChampId] || 1;
        const chaosSpec = (this.skillBonuses.chaos && this.skillBonuses.chaos.specialty) || 0;
        const rCardLv = this.cardLv(sourceChampId);
        const rMile = rCardLv >= 3 ? (isT ? 1.40 : 1.35) : 1.0;
        let gain = Math.round((isT ? (rLv >= 4 ? 18 : rLv >= 2 ? 12 : 8) : (rLv >= 4 ? 12 : rLv >= 2 ? 8 : 5)) * (1 + chaosSpec * 0.30) * rMile);
        if (rCardLv >= 9 && (e.isBoss || e.isMini)) gain *= 5;
        if (isT && e.executedByReaper) {
          gain *= 2;
          if (rLv >= 3) this.sp += 15;
          if (rCardLv >= 6) this.sp += 25;
        }
        this.ravelleBonusDmg += gain;
        if (isT) {
          this.berserkerKills++;
          this.recomputeSynergies();
        }
        if (rLv >= 5) {
          this.addRing(ep.x, ep.y, isT ? 0.095 : 0.08, "#c084fc", 0.3);
          for (const near of this.getEnemiesNear(ep, isT ? 0.095 : 0.08, e.uid)) {
            this.damageEnemy(near, (isT ? 65 : 40) + this.ravelleBonusDmg * 0.55, sourceChampId);
          }
        }
      }

      if (e.acidTimer > 0) {
        const tLv = this.levels["t-sylvara-thorn"] || 1;
        this.acidPools.push({
          x: ep.x,
          y: ep.y,
          radius: 0.09,
          dur: tLv >= 3 ? 4.5 : 3.2,
          dps: 28 + this.wave * 6,
        });
        this.addRing(ep.x, ep.y, 0.09, "#a3e635", 0.45);
      }

      if (e.corruptTimer > 0 && this.cardLv("sylvara-thorn") >= 6) {
        for (const near of this.getEnemiesNear(ep, 0.10, e.uid)) {
          near.corruptTimer = Math.max(near.corruptTimer || 0, 4.0);
          near.corruptAmp = Math.max(near.corruptAmp || 0, e.corruptAmp || 0.20);
        }
      }

      if (e.venomTranscendent && e.venomStacks > 0) {
        for (const near of this.getEnemiesNear(ep, 0.11, e.uid)) {
          near.venomStacks = Math.min(12, near.venomStacks + Math.ceil(e.venomStacks / 2));
          near.venomTimer = 4.0;
          near.venomDps = Math.max(near.venomDps, e.venomDps);
          near.venomTranscendent = true;
        }
      }

      if (e.freezeTimer > 0 && (this.levels["brinelle-frost"] || 1) >= 4) {
        this.addRing(ep.x, ep.y, 0.09, "#7dd3fc", 0.3);
        for (const near of this.getEnemiesNear(ep, 0.09, e.uid)) {
          this.damageEnemy(near, e.maxHp * 0.15, "brinelle-frost");
        }
      }
    }
  }

  pickRandomOccupiedTiles(count, filterFn = null) {
    const pool = [];
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] && (!filterFn || filterFn(this.grid[i], i))) pool.push(i);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, count);
  }

  beginBossTelegraph(boss) {
    const def = boss.bossDef;
    const id = def.id;
    let targets = [];
    let mode = id;

    if (id === "king-chomper") {
      const highStars = this.pickRandomOccupiedTiles(1, (u) => u.star > 1);
      if (highStars.length > 0) {
        targets = highStars;
        mode = "meteor-downgrade";
      } else {
        targets = this.pickRandomOccupiedTiles(2);
        mode = "meteor-scorch";
      }
    } else if (id === "glacier-golem") {
      const freezeCount = this.wave >= 15 ? 3 : 2;
      targets = this.pickRandomOccupiedTiles(freezeCount, (_u, idx) => this.tileFreeze[idx] <= 0);
      if (targets.length < freezeCount) {
        const extra = this.pickRandomOccupiedTiles(freezeCount, (_u, idx) => !targets.includes(idx));
        targets = targets.concat(extra).slice(0, freezeCount);
      }
    } else if (id === "hexweaver") {
      targets = this.pickRandomOccupiedTiles(2, (_u, idx) => this.tileFreeze[idx] <= 0);
      if (targets.length === 0) targets = this.pickRandomOccupiedTiles(2);
    } else if (id === "slime-monarch") {
      targets = [];
    }

    const tele = {
      bossUid: boss.uid,
      boss,
      bossId: id,
      type: def.telegraphType || id,
      mode,
      targets,
      t: 0,
      dur: def.telegraphDur || 0.9,
      color: def.color,
      accent: def.accent || def.color,
    };
    boss.pendingTelegraph = tele;
    this.bossTelegraphs.push(tele);
    const ep = this.enemyPos(boss);
    this.addRing(ep.x, ep.y, 0.10, def.accent || def.color, 0.45);
  }

  spawnMiniSlime(boss, offsetIndex) {
    const startT = Math.min(0.92, boss.t + 0.022 + offsetIndex * 0.02);
    const maxHp = Math.max(45, Math.round(boss.maxHp * 0.065));
    this.enemies.push({
      uid: nextEntityId++,
      t: startT,
      trackPoints: boss.trackPoints || this.trackPoints,
      hp: maxHp,
      maxHp,
      shield: 0,
      corruptTimer: 0,
      corruptAmp: 0,
      speed: boss.speed * 1.95,
      radius: 0.015,
      spReward: 12,
      color: "#4ade80",
      isBoss: false,
      isMini: false,
      isMiniSlime: true,
      isPressure: false,
      isRunner: false,
      isTank: false,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      bossDef: null,
      bossTimer: 0,
      bossCastMax: 1,
      bossShieldTimer: 0,
      bossShieldAmount: 0,
      pendingTelegraph: null,
      slowTimer: 0,
      slowFactor: 0,
      freezeTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      venomStacks: 0,
      venomTimer: 0,
      venomDps: 0,
      venomTranscendent: false,
      crackTimer: 0,
      crackMult: 0,
      bleedTimer: 0,
      bleedDps: 0,
      acidTimer: 0,
      neuroTimer: 0,
      blightCd: 0,
      thermalCd: 0,
      shatterCd: 0,
      bossMeltCd: 0,
      executedByReaper: false,
      dead: false,
    });
  }

  executeBossAbility(boss, tele) {
    const id = boss.bossDef.id;
    const ep = this.enemyPos(boss);
    this.addRing(ep.x, ep.y, 0.13, boss.color, 0.55);

    if (id === "king-chomper") {
      if (tele.mode === "meteor-downgrade") {
        let hit = false;
        for (const idx of tele.targets) {
          const u = this.grid[idx];
          if (u && u.star > 1) {
            u.star = Math.max(1, u.star - 1);
            const p = this.tileCenter(idx);
            this.addRing(p.x, p.y, 0.09, "#f97316", 0.55);
            this.addText(p.x, p.y - 0.02, "☄️ -1★!", "#fb923c", 1.0);
            hit = true;
          }
        }
        if (hit) {
          this.recomputeSynergies();
          this.showBanner("🌋 King Chomper's Meteor Stomp downgraded a Champion (-1★)!", 2.2);
        }
      } else {
        let scorched = 0;
        for (const idx of tele.targets) {
          if (this.grid[idx]) {
            this.tileScorch[idx] = Math.max(this.tileScorch[idx], 3.5);
            const p = this.tileCenter(idx);
            this.addRing(p.x, p.y, 0.08, "#f97316", 0.5);
            this.addText(p.x, p.y - 0.02, "🔥 SCORCHED!", "#fbbf24", 0.95);
            scorched++;
          }
        }
        if (scorched > 0) this.showBanner("🌋 King Chomper scorched " + scorched + " tiles (-35% SPD for 3.5s)!", 2.2);
      }
    } else if (id === "glacier-golem") {
      let frozenCount = 0;
      for (const idx of tele.targets) {
        if (this.grid[idx]) {
          this.tileFreeze[idx] = 4.0;
          const p = this.tileCenter(idx);
          this.addRing(p.x, p.y, 0.085, "#38bdf8", 0.55);
          this.addText(p.x, p.y - 0.02, "❄️ FROZEN!", "#7dd3fc", 1.0);
          frozenCount++;
        }
      }
      if (frozenCount > 0) this.showBanner("❄️ Glacier Golem froze " + frozenCount + " tiles for 4s!", 2.2);
    } else if (id === "hexweaver") {
      let scrambled = 0;
      for (const idx of tele.targets) {
        const u = this.grid[idx];
        if (!u) continue;
        const nextId = this.rollRandomDeckChampion(u.id);
        const keepStar = u.star;
        const replacement = this.createUnit(nextId, keepStar);
        replacement.spawnAnim = 1.0;
        this.grid[idx] = replacement;
        const p = this.tileCenter(idx);
        this.addRing(p.x, p.y, 0.09, "#a855f7", 0.55);
        this.addText(p.x, p.y - 0.02, "SCRAMBLED!", "#e879f9", 1.0);
        scrambled++;
      }
      if (scrambled > 0) {
        this.recomputeSynergies();
        this.showBanner("🕷️ Hexweaver scrambled " + scrambled + " Champions!", 2.2);
      }
    } else if (id === "slime-monarch") {
      const shieldAmt = Math.round(boss.maxHp * 0.25);
      // Refresh bubble shield cleanly without stacking unboundedly
      if (boss.bossShieldAmount > 0) {
        boss.shield = Math.max(0, boss.shield - boss.bossShieldAmount);
      }
      boss.shield += shieldAmt;
      boss.bossShieldAmount = shieldAmt;
      boss.bossShieldTimer = 3.0;
      for (let k = 0; k < 3; k++) this.spawnMiniSlime(boss, k);
      this.addRing(ep.x, ep.y, 0.12, "#2dd4bf", 0.55);
      this.addText(ep.x, ep.y - 0.04, "👑 ROYAL SPLIT!", "#4ade80", 1.05);
      this.showBanner("👑 Slime Monarch raised a Bubble Shield & split 3 Mini-Slimes!", 2.2);
    }
  }

  triggerBossAbility(boss) {
    this.beginBossTelegraph(boss);
  }

  showBanner(text, dur = 2.0) {
    this.bannerText = text;
    this.bannerTimer = dur;
  }

  addBeam(x1, y1, x2, y2, color, dur = 0.2) {
    this.effects.push({ type: "beam", x1, y1, x2, y2, color, t: 0, dur });
  }

  addRing(x, y, maxR, color, dur = 0.35) {
    this.effects.push({ type: "ring", x, y, maxR, color, t: 0, dur });
  }

  addText(x, y, text, color = "#fff", dur = 0.7) {
    if (this.effects.length > 90) return;
    this.effects.push({ type: "text", x, y, text, color, t: 0, dur });
  }
}

// ==================== MATCH CONTROLLER (SOLO / PVP / CO-OP) ====================
export class MatchController {
  constructor({ deck, boardId, commanderId, modeId, aiDifficulty = "normal", coopPartnerId = "support", cardLevels = {}, skillRanks = {}, webRanks = {}, season = null }) {
    this.modeId = modeId;
    this.aiDifficulty = aiDifficulty;
    this.coopPartnerId = coopPartnerId;
    this.crossEffects = []; // full-canvas beams between AI & Player boards
    this.wave = 1;
    this.waveBreakTimer = 1.2;
    this.inWave = false;
    this.coopLives = 3;
    this.status = "playing"; // playing | victory | gameover
    this.pressureSentByPlayer = 0;
    this.pressureSentByAi = 0;
    this.nyxaraStrikes = 0;
    this.nyxaraCoopBoosts = 0;
    this.bossOrder = GameEngine.createShuffledBossOrder();

    if (modeId === "pvp") {
      const aiDeckDef = PVP_AI_DECKS[Math.floor(Math.random() * PVP_AI_DECKS.length)];
      this.aiLabel = aiDeckDef.name + ' (' + aiDifficulty.toUpperCase() + ')';
      this.player = new GameEngine({
        deck,
        boardId,
        commanderId,
        modeId,
        side: "pvp-player",
        boardBounds: PVP_PLAYER_BOARD,
        trackPoints: PVP_PLAYER_TRACK,
        bossOrder: this.bossOrder,
        cardLevels,
        skillRanks,
        webRanks,
        webRanks,
        season,
        hooks: {
          onKill: (eng, e) => this.handlePvpKill(eng, e),
          onNyxaraMerge: (eng, star, idx) => this.handlePvpNyxara(eng, star, idx),
          onLeak: (eng, loss) => this.handlePvpLeak(eng, loss),
        },
      });
      this.ai = new GameEngine({
        deck: aiDeckDef.champions,
        boardId: aiDeckDef.board,
        commanderId: aiDeckDef.commander,
        modeId,
        side: "pvp-ai",
        boardBounds: PVP_AI_BOARD,
        trackPoints: PVP_AI_TRACK,
        bossOrder: this.bossOrder,
        hooks: {
          onKill: (eng, e) => this.handlePvpKill(eng, e),
          onNyxaraMerge: (eng, star, idx) => this.handlePvpNyxara(eng, star, idx),
          onLeak: (eng, loss) => this.handlePvpLeak(eng, loss),
        },
      });
      this.aiBrain = new AIController(this.ai, { difficulty: aiDifficulty, role: "pvp", label: this.aiLabel });
    } else if (modeId === "coop") {
      const partnerDef = COOP_PARTNERS.find((p) => p.id === coopPartnerId) || COOP_PARTNERS[0];
      this.aiLabel = partnerDef.name;
      this.player = new GameEngine({
        deck,
        boardId,
        commanderId,
        modeId,
        side: "coop-player",
        bossOrder: this.bossOrder,
        cardLevels,
        skillRanks,
        season,
        boardBounds: COOP_BOT_BOARD,
        trackPoints: COOP_BOT_TRACK,
        hooks: {
          getExternalEnemies: () => this.ai.enemies.filter((e) => !e.dead && e.t >= COOP_MERGE_T_TOP),
          onNyxaraMerge: (eng, star, idx) => this.handleCoopNyxara(eng, star, idx),
          onLeak: (_eng, loss) => this.handleCoopLeak(loss),
        },
      });
      this.ai = new GameEngine({
        deck: partnerDef.champions,
        boardId: partnerDef.board,
        commanderId: partnerDef.commander,
        modeId,
        side: "coop-ai",
        bossOrder: this.bossOrder,
        boardBounds: COOP_TOP_BOARD,
        trackPoints: COOP_TOP_TRACK,
        hooks: {
          getExternalEnemies: () => this.player.enemies.filter((e) => !e.dead && e.t >= COOP_MERGE_T_BOT),
          onNyxaraMerge: (eng, star, idx) => this.handleCoopNyxara(eng, star, idx),
          onLeak: (_eng, loss) => this.handleCoopLeak(loss),
        },
      });
      this.aiBrain = new AIController(this.ai, { difficulty: 'hard', role: partnerDef.id, label: this.aiLabel });
    } else {
      this.player = new GameEngine({ deck, boardId, commanderId, modeId, side: 'solo', cardLevels, skillRanks, webRanks, season, bossOrder: this.bossOrder });
      this.ai = null;
      this.aiBrain = null;
      this.aiLabel = "";
    }
  }

  getVisibleEnemies(eng) {
    return eng.getTargetableEnemies();
  }

  useCommanderFor(eng, targetIdx = null) {
    if (this.modeId === "coop" && eng.commanderDef.id === "tidebreaker") {
      const other = eng === this.player ? this.ai : this.player;
      return eng.useCommander(targetIdx, other ? other.enemies : []);
    }
    return eng.useCommander(targetIdx);
  }

  handlePvpKill(eng, enemy) {
    const opp = eng === this.player ? this.ai : this.player;
    if (!opp || enemy.isPressure) return;
    eng.killCounterForPressure++;
    const send = enemy.isBoss || enemy.isMini || eng.killCounterForPressure % 2 === 0;
    if (send) {
      opp.spawnEnemy(false, true);
      // v0.7.3: pressure-mob energy arc crossing the center divider between the two sides
      const fromPt = eng.tileCenter(7);
      const toPt = opp.tileCenter(7);
      this.crossEffects.push({ x1: fromPt.x, y1: fromPt.y, x2: toPt.x, y2: toPt.y, color: "#e879f9", label: "pressure", t: 0, dur: 0.8, arc: true });
      if (eng === this.player) this.pressureSentByPlayer++;
      else this.pressureSentByAi++;
    }
  }

  handlePvpNyxara(eng, mergeStar, fromIdx) {
    const opp = eng === this.player ? this.ai : this.player;
    if (!opp) return;
    const lv = eng.levels["nyxara-blade"] || 1;
    const hits = mergeStar >= 5 || (lv >= 4 && Math.random() < 0.35) ? 2 : 1;
    const hitIndices = opp.receiveAssassinStrike(hits);
    this.nyxaraStrikes += hitIndices.length;
    const fromPt = this.toFullCanvasPt(eng, eng.tileCenter(fromIdx));
    for (const ti of hitIndices) {
      const toPt = this.toFullCanvasPt(opp, opp.tileCenter(ti));
      this.crossEffects.push({ x1: fromPt.x, y1: fromPt.y, x2: toPt.x, y2: toPt.y, color: "#c084fc", label: "-1★", t: 0, dur: 0.65 });
    }
    if (lv >= 5) eng.sp += 60;
    if (eng === this.player) {
      this.player.showBanner("🗡️ Nyxara struck AI opponent (-1★)!", 1.8);
    } else {
      this.player.showBanner("⚠️ AI Nyxara struck your board (-1★)!", 2.0);
    }
  }

  handlePvpLeak(eng, loss) {
    eng.lives = Math.max(0, eng.lives - loss);
    if (eng === this.player) {
      this.player.showBanner("💥 Breached! " + eng.lives + " hearts left", 2.0);
    }
    if (eng.lives <= 0) {
      this.status = eng === this.ai ? "victory" : "gameover";
      this.player.status = this.status;
      this.ai.status = this.status;
    }
  }

  handleCoopNyxara(eng, mergeStar, fromIdx) {
    const ally = eng === this.player ? this.ai : this.player;
    if (!ally) return;
    const lv = eng.levels["nyxara-blade"] || 1;
    const boosts = mergeStar >= 5 || (lv >= 4 && Math.random() < 0.35) ? 2 : 1;
    const boosted = ally.boostRandomAllies(boosts);
    this.nyxaraCoopBoosts += boosted.length;
    const fromPt = eng.tileCenter(fromIdx);
    for (const ti of boosted) {
      const toPt = ally.tileCenter(ti);
      this.crossEffects.push({ x1: fromPt.x, y1: fromPt.y, x2: toPt.x, y2: toPt.y, color: "#4ade80", label: "+1★", t: 0, dur: 0.7 });
    }
    if (lv >= 5) eng.sp += 60;
    if (eng === this.ai && boosted.length > 0) {
      this.player.showBanner("✨ Partner Nyxara boosted your Champion +" + boosted.length + "★!", 2.0);
    }
  }

  handleCoopLeak(loss) {
    this.coopLives = Math.max(0, this.coopLives - loss);
    this.player.lives = this.coopLives;
    this.ai.lives = this.coopLives;
    this.player.showBanner("💥 Shared Lane breached! " + this.coopLives + " hearts left", 2.0);
    if (this.coopLives <= 0) {
      this.status = "gameover";
      this.player.status = "gameover";
      this.ai.status = "gameover";
    }
  }

  toFullCanvasPt(eng, pt) {
    // v0.7.3: every mode shares one isotropic square viewport; renderer maps these coords.
    return pt;
  }

  update(dt) {
    if (this.status !== "playing") return;

    if (this.modeId !== "pvp" && this.modeId !== "coop") {
      this.player.update(dt);
      this.wave = this.player.wave;
      this.status = this.player.status;
      return;
    }

    // Synchronized wave controller for PvP and Co-op
    if (!this.inWave) {
      this.waveBreakTimer -= dt;
      if (this.waveBreakTimer <= 0) {
        this.inWave = true;
        this.player.startWave(this.wave);
        this.ai.startWave(this.wave);
      }
    } else {
      const pDone = this.player.waveSpawned >= this.player.waveTotal && this.player.enemies.length === 0;
      const aDone = this.ai.waveSpawned >= this.ai.waveTotal && this.ai.enemies.length === 0;
      if (pDone && aDone) {
        this.inWave = false;
        const bonus = 40 + this.wave * 6;
        this.player.sp += bonus;
        this.ai.sp += bonus;
        this.player.onWaveCleared();
        this.ai.onWaveCleared();
        this.wave++;
        this.player.wave = this.wave;
        this.ai.wave = this.wave;
        this.waveBreakTimer = 2.2;
      }
    }

    this.player.update(dt, { externalWaveControl: true });
    if (this.status !== 'playing') return;
    this.ai.update(dt, { externalWaveControl: true });
    if (this.status !== 'playing') return;
    this.aiBrain.update(dt, this);

    for (const fx of this.crossEffects) fx.t += dt;
    this.crossEffects = this.crossEffects.filter((fx) => fx.t < fx.dur);
  }
}
