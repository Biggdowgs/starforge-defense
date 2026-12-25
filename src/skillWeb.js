import { FACTIONS, FACTION_MAP, CHAMPIONS, CHAMPION_MAP, STARTER_DECK_IDS, GAME_VERSION } from "./data.js?v=0.6.12";

export const WEB_SIZE = 2400;
export const WEB_CX = WEB_SIZE / 2;
export const WEB_CY = WEB_SIZE / 2;
const ASSET_V = "?v=0.6.12";

// 5 Faction spokes at 72° intervals
export const FACTION_SPOKES = [
  { id: "engineer", angleDeg: -90, color: "#38bdf8", glow: "rgba(56, 189, 248, 0.55)", champs: ["kaelis-gearhart", "spark-link", "mintara-coil", "orbitra-vale"] },
  { id: "magic",    angleDeg: -18, color: "#c084fc", glow: "rgba(192, 132, 252, 0.55)", champs: ["ember-scout", "mimelle-jinx", "cassia-combo", "solenne-pyra"] },
  { id: "nature",   angleDeg:  54, color: "#4ade80", glow: "rgba(74, 222, 128, 0.55)", champs: ["brinelle-frost", "frostling", "petalia-lume", "sylvara-thorn"] },
  { id: "order",    angleDeg: 126, color: "#facc15", glow: "rgba(250, 204, 21, 0.55)", champs: ["coin-sprite", "yinelle-harmony", "lunessa-moon", "aurelia-verdant"] },
  { id: "chaos",    angleDeg: 198, color: "#fb7185", glow: "rgba(251, 113, 133, 0.55)", champs: ["iron-striker", "isolde-solace", "nyxara-blade", "ravelle-nocturne"] },
];

export const RING_RADII = [235, 465, 695, 925];

const CHAMP_UNLOCK_COSTS = {
  // Ring 1 starters are 0g (unlocked by default)
  "kaelis-gearhart": 0, "ember-scout": 0, "brinelle-frost": 0, "coin-sprite": 0, "iron-striker": 0,
  // Ring 2
  "spark-link": 250, "mimelle-jinx": 300, "frostling": 250, "yinelle-harmony": 320, "isolde-solace": 280,
  // Ring 3
  "mintara-coil": 420, "cassia-combo": 500, "petalia-lume": 420, "lunessa-moon": 520, "nyxara-blade": 480,
  // Ring 4
  "orbitra-vale": 650, "solenne-pyra": 750, "sylvara-thorn": 680, "aurelia-verdant": 750, "ravelle-nocturne": 750,
};

const CHAMP_PERKS = {
  "kaelis-gearhart": { name: "Gear Chain Amp",    icon: "⚙️", desc: "+10% Gear Link chain damage bonus per rank",            effect: { perk: 1 } },
  "spark-link":      { name: "Phase Surge",       icon: "⚡", desc: "-0.5s Position Swap cooldown & +8% crit DMG per rank",  effect: { perk: 1, cdReduce: 0.5, critDmg: 0.08 } },
  "mintara-coil":    { name: "SP Dynamo",         icon: "🔋", desc: "+15% SP generated per tick per rank",                   effect: { perk: 1 } },
  "orbitra-vale":    { name: "Orbital Shred",     icon: "🪐", desc: "+14% Boss & Mini-Boss damage per rank",                 effect: { perk: 1, bossDmg: 0.14 } },
  "ember-scout":     { name: "Wildfire Merge",    icon: "🔥", desc: "+12 bonus SP on merge & +8% Crit DMG per rank",         effect: { perk: 1, critDmg: 0.08 } },
  "mimelle-jinx":    { name: "Jinx Echo",         icon: "🎭", desc: "-0.6s Copy cooldown & +10% Crit DMG per rank",          effect: { perk: 1, cdReduce: 0.6, critDmg: 0.10 } },
  "cassia-combo":    { name: "Combo Crescendo",   icon: "💫", desc: "+12% Combo stack scaling & +8% Boss DMG per rank",      effect: { perk: 1, bossDmg: 0.08 } },
  "solenne-pyra":    { name: "Solar Flare",       icon: "☀️", desc: "+14% Heat Overdrive & Splash damage per rank",          effect: { perk: 1, critDmg: 0.10 } },
  "brinelle-frost":  { name: "Permafrost",        icon: "❄️", desc: "+12% Blizzard slow/freeze potency & +8% Crit DMG/rank", effect: { perk: 1, critDmg: 0.08 } },
  "frostling":       { name: "Frost Bank",        icon: "🧊", desc: "+6 bonus banked ATK per merge per rank",                effect: { perk: 1 } },
  "petalia-lume":    { name: "Bloom Aura",        icon: "🌸", desc: "+12% Board speed & ATK aura potency per rank",          effect: { perk: 1 } },
  "sylvara-thorn":   { name: "Venom Amp",         icon: "☣️", desc: "+10% Corruption damage amp per rank",                   effect: { perk: 1 } },
  "coin-sprite":     { name: "Lucky Mint",        icon: "🪙", desc: "-1.2s Safe +1★ cooldown & +10% Crit DMG per rank",      effect: { perk: 1, cdReduce: 1.2, critDmg: 0.10 } },
  "yinelle-harmony": { name: "Harmony Grid",      icon: "☯️", desc: "+12% Row/Column Harmony bonus & +8% Boss DMG/rank",     effect: { perk: 1, bossDmg: 0.08 } },
  "lunessa-moon":    { name: "Lunar Tide",        icon: "🌙", desc: "+12% Adjacency aura potency per rank",                  effect: { perk: 1 } },
  "aurelia-verdant": { name: "Rapid Bloom",       icon: "🌱", desc: "-0.8s Auto-Growth evolution timer per rank",            effect: { perk: 1 } },
  "iron-striker":    { name: "Kinetic Swap",      icon: "⚔️", desc: "-1.0s Star Swap cooldown & +10% Boss DMG per rank",     effect: { perk: 1, cdReduce: 1.0, bossDmg: 0.10 } },
  "isolde-solace":   { name: "Overcharge Surge",  icon: "⚡", desc: "+15% Overcharge stack scaling per rank",                effect: { perk: 1 } },
  "nyxara-blade":    { name: "Phantom Strike",    icon: "🗡️", desc: "+14% Boss DMG & +10% Crit DMG per rank",                effect: { perk: 1, bossDmg: 0.14, critDmg: 0.10 } },
  "ravelle-nocturne":{ name: "Soul Harvest",      icon: "💀", desc: "+20% permanent Kill-stack scaling per rank",            effect: { perk: 1 } },
};

const CROSS_WEB_DEFS = [
  // Ring 1 (between spoke i and spoke (i+1)%5)
  [
    { name: "Starforge Spark",    icon: "⚡", desc: "+15 Starting SP in every battle per rank",                   effect: { startSp: 15 },             cost: 120 },
    { name: "Arcane Crit Web",    icon: "💥", desc: "+6% Global Crit DMG for all Champions per rank",             effect: { critDmg: 0.06 },           cost: 120 },
    { name: "Golden Harvest",     icon: "🪙", desc: "+8% Gold earned from battles per rank",                      effect: { goldGain: 0.08 },          cost: 120 },
    { name: "Vanguard Might",     icon: "⚔️", desc: "+4% Global ATK for all Champions per rank",                  effect: { atk: 0.04 },               cost: 120 },
    { name: "Titan Hunter",       icon: "👑", desc: "+8% Boss & Mini-Boss DMG for all Champions per rank",        effect: { bossDmg: 0.08 },           cost: 120 },
  ],
  // Ring 2
  [
    { name: "Overclocked Crit",   icon: "🎯", desc: "+2% Global Crit Chance & +8% Crit DMG per rank",             effect: { crit: 0.02, critDmg: 0.08 }, cost: 240 },
    { name: "Prismatic Reserves", icon: "🔋", desc: "+25 Starting SP in every battle per rank",                   effect: { startSp: 25 },               cost: 240 },
    { name: "Radiant Treasury",   icon: "💰", desc: "+10% Gold earned from battles per rank",                     effect: { goldGain: 0.10 },            cost: 240 },
    { name: "Cosmic Power",       icon: "🌟", desc: "+5% Global ATK for all Champions per rank",                  effect: { atk: 0.05 },                 cost: 240 },
    { name: "Boss Breaker",       icon: "🛡️", desc: "+10% Boss & Mini-Boss DMG for all Champions per rank",       effect: { bossDmg: 0.10 },             cost: 240 },
  ],
  // Ring 3
  [
    { name: "Astral Precision",   icon: "💫", desc: "+3% Global Crit Chance & +12% Crit DMG per rank",            effect: { crit: 0.03, critDmg: 0.12 }, cost: 420 },
    { name: "Nexus Surge",        icon: "🌀", desc: "+35 Starting SP & +3% Global Attack Speed per rank",         effect: { startSp: 35, speed: 0.03 },  cost: 420 },
    { name: "Vault of Stars",     icon: "💎", desc: "+14% Gold earned from battles per rank",                     effect: { goldGain: 0.14 },            cost: 420 },
    { name: "Starforge Mastery",  icon: "🔥", desc: "+7% Global ATK for all Champions per rank",                  effect: { atk: 0.07 },                 cost: 420 },
    { name: "Apex Slayer",        icon: "🐉", desc: "+14% Boss & Mini-Boss DMG for all Champions per rank",       effect: { bossDmg: 0.14 },             cost: 420 },
  ],
];

function polar(r, deg, ox = WEB_CX, oy = WEB_CY) {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.round(ox + r * Math.cos(rad)), y: Math.round(oy + r * Math.sin(rad)) };
}

function buildWebGraph() {
  const nodes = [];
  const edges = [];

  // 1. Center Starforge Core Hub
  nodes.push({
    id: "core-hub",
    kind: "core",
    name: "Starforge Core",
    icon: "✦",
    factionId: null,
    color: "#38bdf8",
    x: WEB_CX,
    y: WEB_CY,
    r: 44,
    maxRank: 5,
    baseCost: 100,
    costStep: 80,
    desc: "Heart of the Skill Web. +4% Global Crit DMG & +5% Gold Gain per rank. Unlocks all 5 Faction Spokes.",
    effect: { critDmg: 0.04, goldGain: 0.05 },
    parents: [],
  });

  // 2. Five Faction Spokes + 20 Base Champions + 60 Per-Champion Upgrade Nodes + 5 Transcendent Keystones
  for (let sIdx = 0; sIdx < FACTION_SPOKES.length; sIdx++) {
    const spoke = FACTION_SPOKES[sIdx];
    const fDef = FACTION_MAP[spoke.id];

    for (let ring = 0; ring < spoke.champs.length; ring++) {
      const champId = spoke.champs[ring];
      const champ = CHAMPION_MAP[champId];
      if (!champ) continue;
      const radius = RING_RADII[ring];
      const pos = polar(radius, spoke.angleDeg);
      const nodeId = "champ:" + champId;
      const parentId = ring === 0 ? "core-hub" : "champ:" + spoke.champs[ring - 1];
      const isStarter = STARTER_DECK_IDS.includes(champId);

      nodes.push({
        id: nodeId,
        kind: "champion",
        champId,
        name: champ.name,
        role: champ.role,
        factionId: spoke.id,
        color: spoke.color,
        ring: ring + 1,
        isStarter,
        portrait: "assets/champions/" + champId + "_s7.jpg" + ASSET_V,
        x: pos.x,
        y: pos.y,
        r: 34,
        maxRank: 1,
        baseCost: CHAMP_UNLOCK_COSTS[champId] ?? 300,
        costStep: 0,
        desc: isStarter
          ? "Starter Champion — unlocked from the beginning! Upgrade her 3 branch nodes to supercharge her in battle."
          : "Unlock " + champ.name + " (" + champ.role + ") for your Deck Collection and open her 3 personal upgrade nodes.",
        parents: [parentId],
      });

      edges.push({ from: parentId, to: nodeId, kind: "spoke", color: spoke.color, factionId: spoke.id });

      // 3 Per-Champion Upgrade Nodes fanning directly off this Champion node
      const upBaseCost = 100 + ring * 60;
      const perkDef = CHAMP_PERKS[champId] || { name: "Signature Mastery", icon: "✨", desc: "+10% Signature power per rank", effect: { perk: 1 } };

      let offsets;
      if (ring === 3) {
        // Outer Ring 4: clean crown fanning outward toward the outer edge (and Transcendent keystone if present)
        offsets = [
          { key: "atk",   pos: polar(84, spoke.angleDeg - 38, pos.x, pos.y) },
          { key: "perk",  pos: polar(86, spoke.angleDeg,      pos.x, pos.y) },
          { key: "tempo", pos: polar(84, spoke.angleDeg + 38, pos.x, pos.y) },
        ];
      } else if (ring === 0) {
        // Ring 1: left/right flanks + inward-right wing (leaving clean space for Kaelis's Transcendent wing if applicable)
        offsets = [
          { key: "atk",   pos: polar(66, spoke.angleDeg - 92,  pos.x, pos.y) },
          { key: "tempo", pos: polar(66, spoke.angleDeg + 92,  pos.x, pos.y) },
          { key: "perk",  pos: polar(72, spoke.angleDeg + 142, pos.x, pos.y) },
        ];
      } else {
        // Rings 2 & 3: left/right flanks + left-forward wing
        offsets = [
          { key: "atk",   pos: polar(66, spoke.angleDeg - 94, pos.x, pos.y) },
          { key: "tempo", pos: polar(66, spoke.angleDeg + 94, pos.x, pos.y) },
          { key: "perk",  pos: polar(88, spoke.angleDeg - 48, pos.x, pos.y) },
        ];
      }

      const branchDefs = {
        atk: {
          id: "up:" + champId + ":atk",
          kind: "upgrade",
          subKind: "atk",
          champId,
          factionId: spoke.id,
          color: spoke.color,
          icon: "⚔️",
          name: champ.name.split(" ")[0] + " Power",
          maxRank: 3,
          baseCost: upBaseCost,
          costStep: Math.round(upBaseCost * 0.5),
          desc: "+8% ATK for " + champ.name + " per rank" + (champ.transcendentId ? " (also boosts Transcendent form)" : "") + ".",
          effect: { atk: 0.08 },
          parents: [nodeId],
        },
        tempo: {
          id: "up:" + champId + ":tempo",
          kind: "upgrade",
          subKind: "tempo",
          champId,
          factionId: spoke.id,
          color: spoke.color,
          icon: "⚡",
          name: champ.name.split(" ")[0] + " Tempo",
          maxRank: 3,
          baseCost: upBaseCost,
          costStep: Math.round(upBaseCost * 0.5),
          desc: "+6% Attack Speed & +3% Crit Chance for " + champ.name + " per rank" + (champ.transcendentId ? " (also boosts Transcendent form)" : "") + ".",
          effect: { speed: 0.06, crit: 0.03 },
          parents: [nodeId],
        },
        perk: {
          id: "up:" + champId + ":perk",
          kind: "upgrade",
          subKind: "perk",
          champId,
          factionId: spoke.id,
          color: spoke.color,
          icon: perkDef.icon,
          name: perkDef.name,
          maxRank: 3,
          baseCost: upBaseCost + 40,
          costStep: Math.round((upBaseCost + 40) * 0.5),
          desc: perkDef.desc + ".",
          effect: perkDef.effect,
          parents: [nodeId],
        },
      };

      for (const o of offsets) {
        const def = branchDefs[o.key];
        nodes.push({ ...def, x: o.pos.x, y: o.pos.y, r: 17 });
        edges.push({ from: nodeId, to: def.id, kind: "branch", color: spoke.color, factionId: spoke.id });
      }

      // 3. Transcendent Outer Keystone for the 5 Champions with Transcendent forms
      if (champ.transcendentId) {
        const tChamp = CHAMPION_MAP[champ.transcendentId];
        const tNodeId = "trans:" + champId;
        let tPos;
        if (ring === 3) {
          tPos = polar(176, spoke.angleDeg, pos.x, pos.y);
        } else {
          // Kaelis Gearhart on Ring 1: place her Transcendent Keystone cleanly in the open wedge off her right wing
          tPos = polar(355, spoke.angleDeg + 23, WEB_CX, WEB_CY);
        }
        const reqNodes = ["up:" + champId + ":atk", "up:" + champId + ":tempo", "up:" + champId + ":perk"];
        nodes.push({
          id: tNodeId,
          kind: "transcendent",
          champId: champ.transcendentId,
          baseChampId: champId,
          name: tChamp ? tChamp.name : "Transcendent " + champ.name,
          role: tChamp ? tChamp.role : "Transcendent Keystone",
          factionId: spoke.id,
          color: "#fbbf24",
          portrait: "assets/champions/" + champId + "_sT.jpg" + ASSET_V,
          x: tPos.x,
          y: tPos.y,
          r: 36,
          maxRank: 1,
          baseCost: 900,
          costStep: 0,
          desc: "Awaken " + (tChamp ? tChamp.name : "Transcendent form") + " for your Deck Collection (+15% Transcendent ATK & Speed)! Requires maxing all 3 of " + champ.name + "'s upgrade nodes.",
          effect: { transAtk: 0.15, transSpeed: 0.15 },
          parents: reqNodes,
          requireAllParentsMaxed: true,
        });
        if (ring === 3) {
          for (const reqId of reqNodes) {
            edges.push({ from: reqId, to: tNodeId, kind: "transcendent", color: "#fbbf24", factionId: spoke.id });
          }
        } else {
          edges.push({ from: "up:" + champId + ":tempo", to: tNodeId, kind: "transcendent", color: "#fbbf24", factionId: spoke.id });
        }
      }
    }
  }

  // 4. Concentric Cross-Web Global Nodes (Rings 1, 2, 3) linking neighboring faction spokes
  for (let ringIdx = 0; ringIdx < 3; ringIdx++) {
    const r = RING_RADII[ringIdx];
    const ringDefs = CROSS_WEB_DEFS[ringIdx];
    for (let sIdx = 0; sIdx < FACTION_SPOKES.length; sIdx++) {
      const spA = FACTION_SPOKES[sIdx];
      const spB = FACTION_SPOKES[(sIdx + 1) % FACTION_SPOKES.length];
      const midDeg = spA.angleDeg + 36;
      const pos = polar(r, midDeg);
      const def = ringDefs[sIdx];
      const nodeId = "web:r" + (ringIdx + 1) + ":" + sIdx;
      const parentA = "champ:" + spA.champs[ringIdx];
      const parentB = "champ:" + spB.champs[ringIdx];

      nodes.push({
        id: nodeId,
        kind: "global",
        ring: ringIdx + 1,
        name: def.name,
        icon: def.icon,
        factionId: null,
        color: "#67e8f9",
        x: pos.x,
        y: pos.y,
        r: 22,
        maxRank: 3,
        baseCost: def.cost,
        costStep: Math.round(def.cost * 0.5),
        desc: def.desc + ".",
        effect: def.effect,
        parents: [parentA, parentB],
        requireAnyParent: true,
      });

      edges.push({ from: parentA, to: nodeId, kind: "web", curved: true, color: "#67e8f9" });
      edges.push({ from: parentB, to: nodeId, kind: "web", curved: true, color: "#67e8f9" });
    }
  }

  return { nodes, edges };
}

const GRAPH = buildWebGraph();
export const SKILL_WEB_NODES = GRAPH.nodes;
export const SKILL_WEB_EDGES = GRAPH.edges;
export const SKILL_WEB_NODE_MAP = Object.fromEntries(SKILL_WEB_NODES.map((n) => [n.id, n]));

export function ensureDefaultWebRanks(webRanks = {}, unlockedIds = []) {
  if (!webRanks["core-hub"] || webRanks["core-hub"] < 1) webRanks["core-hub"] = 1;
  for (const id of STARTER_DECK_IDS) {
    if (!webRanks["champ:" + id] || webRanks["champ:" + id] < 1) webRanks["champ:" + id] = 1;
  }
  for (const id of unlockedIds || []) {
    const key = "champ:" + id;
    if (SKILL_WEB_NODE_MAP[key] && !webRanks[key]) webRanks[key] = 1;
  }
  return webRanks;
}

export function getWebNodeRank(node, webRanks = {}) {
  const raw = Number(webRanks[node.id] || 0);
  if (node.id === "core-hub") return Math.max(1, Math.min(node.maxRank, raw || 1));
  if (node.isStarter) return 1;
  return Math.max(0, Math.min(node.maxRank, raw));
}

export function isWebNodeAvailable(node, webRanks = {}, sandbox = false) {
  if (sandbox) return true;
  if (node.id === "core-hub" || node.isStarter) return true;
  if (!node.parents || node.parents.length === 0) return true;
  if (node.requireAllParentsMaxed) {
    return node.parents.every((pid) => {
      const p = SKILL_WEB_NODE_MAP[pid];
      return p && getWebNodeRank(p, webRanks) >= p.maxRank;
    });
  }
  if (node.requireAnyParent) {
    return node.parents.some((pid) => {
      const p = SKILL_WEB_NODE_MAP[pid];
      return p && getWebNodeRank(p, webRanks) >= 1;
    });
  }
  return node.parents.every((pid) => {
    const p = SKILL_WEB_NODE_MAP[pid];
    return p && getWebNodeRank(p, webRanks) >= 1;
  });
}

export function getWebNodeCost(node, currentRank, sandbox = false) {
  if (sandbox) return 0;
  if (currentRank >= node.maxRank) return 0;
  const effRank = node.id === "core-hub" ? Math.max(0, currentRank - 1) : currentRank;
  return Math.round((node.baseCost || 0) + effRank * (node.costStep || 0));
}

export function computeWebBonuses(webRanks = {}) {
  const global = { atk: 0, speed: 0, crit: 0, critDmg: 0, startSp: 0, bossDmg: 0, goldGain: 0 };
  const byChamp = {};
  const unlockedChamps = new Set(STARTER_DECK_IDS);
  let totalRanks = 0;
  let maxRanks = 0;

  const ensureChamp = (id) => {
    if (!byChamp[id]) byChamp[id] = { atk: 0, speed: 0, crit: 0, critDmg: 0, bossDmg: 0, perkRank: 0, cdReduce: 0, transMastery: 0 };
    return byChamp[id];
  };

  for (const node of SKILL_WEB_NODES) {
    const rank = getWebNodeRank(node, webRanks);
    // Count investable ranks (excluding free base unlocks so progress starts cleanly)
    if (node.id === "core-hub") {
      totalRanks += Math.max(0, rank - 1);
      maxRanks += node.maxRank - 1;
    } else if (!node.isStarter) {
      totalRanks += rank;
      maxRanks += node.maxRank;
    }
    if (!rank) continue;

    if (node.kind === "core" || node.kind === "global") {
      const e = node.effect || {};
      const effRank = node.id === "core-hub" ? rank : rank;
      if (e.atk) global.atk += e.atk * effRank;
      if (e.speed) global.speed += e.speed * effRank;
      if (e.crit) global.crit += e.crit * effRank;
      if (e.critDmg) global.critDmg += e.critDmg * effRank;
      if (e.startSp) global.startSp += e.startSp * effRank;
      if (e.bossDmg) global.bossDmg += e.bossDmg * effRank;
      if (e.goldGain) global.goldGain += e.goldGain * effRank;
    } else if (node.kind === "champion") {
      unlockedChamps.add(node.champId);
    } else if (node.kind === "upgrade") {
      const e = node.effect || {};
      const c = ensureChamp(node.champId);
      if (e.atk) c.atk += e.atk * rank;
      if (e.speed) c.speed += e.speed * rank;
      if (e.crit) c.crit += e.crit * rank;
      if (e.critDmg) c.critDmg += e.critDmg * rank;
      if (e.bossDmg) c.bossDmg += e.bossDmg * rank;
      if (e.perk) c.perkRank += e.perk * rank;
      if (e.cdReduce) c.cdReduce += e.cdReduce * rank;
    } else if (node.kind === "transcendent") {
      unlockedChamps.add(node.champId);
      const tc = ensureChamp(node.champId);
      tc.transMastery += 0.15;
    }
  }

  // Propagate base Champion upgrades to their Transcendent counterpart too
  for (const c of CHAMPIONS) {
    if (c.isTranscendentCard && c.baseId && byChamp[c.baseId]) {
      const baseB = byChamp[c.baseId];
      const tc = ensureChamp(c.id);
      tc.atk += baseB.atk + tc.transMastery;
      tc.speed += baseB.speed + tc.transMastery;
      tc.crit += baseB.crit;
      tc.critDmg += baseB.critDmg;
      tc.bossDmg += baseB.bossDmg;
      tc.perkRank += baseB.perkRank;
      tc.cdReduce += baseB.cdReduce;
    }
  }

  return { global, byChamp, unlockedChamps, totalRanks, maxRanks };
}

// ==================== INTERACTIVE PAN & ZOOM SPIDER-WEB CONTROLLER ====================
export function createSkillWebView(rootEl, api) {
  const viewport = rootEl.querySelector("#skill-web-viewport");
  const stage = rootEl.querySelector("#skill-web-stage");
  const svgEl = rootEl.querySelector("#skill-web-svg");
  const nodesLayer = rootEl.querySelector("#skill-web-nodes");
  const drawerEl = rootEl.querySelector("#skill-web-drawer");
  const summaryEl = rootEl.querySelector("#skill-web-summary");
  const globalStripEl = rootEl.querySelector("#skill-web-global-strip");
  const btnUnlockAll = rootEl.querySelector("#btn-skill-max-all");
  const btnReset = rootEl.querySelector("#btn-skill-reset");
  const btnZoomIn = rootEl.querySelector("#btn-web-zoom-in");
  const btnZoomOut = rootEl.querySelector("#btn-web-zoom-out");
  const btnCenter = rootEl.querySelector("#btn-web-center");
  const factionBtns = [...rootEl.querySelectorAll(".web-faction-pill")];

  const state = {
    x: 0,
    y: 0,
    scale: 0.56,
    minScale: 0.28,
    maxScale: 1.35,
    selectedId: null,
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    pointers: new Map(),
    pinchStartDist: 0,
    pinchStartScale: 0.56,
    initialized: false,
  };

  function clampTransform() {
    state.scale = Math.max(state.minScale, Math.min(state.maxScale, state.scale));
    const vw = viewport.clientWidth || 390;
    const vh = viewport.clientHeight || 540;
    const pad = 160;
    const minX = vw - WEB_SIZE * state.scale - pad;
    const maxX = pad;
    const minY = vh - WEB_SIZE * state.scale - pad;
    const maxY = pad;
    state.x = Math.max(minX, Math.min(maxX, state.x));
    state.y = Math.max(minY, Math.min(maxY, state.y));
  }

  function applyTransform(animate = false) {
    clampTransform();
    stage.style.transition = animate ? "transform 280ms cubic-bezier(.22,.8,.28,1)" : "none";
    stage.style.transform = "translate3d(" + state.x.toFixed(1) + "px, " + state.y.toFixed(1) + "px, 0) scale(" + state.scale.toFixed(3) + ")";
  }

  function panToPoint(wx, wy, targetScale = null, animate = true) {
    const vw = viewport.clientWidth || 390;
    const vh = viewport.clientHeight || 540;
    if (targetScale != null) state.scale = Math.max(state.minScale, Math.min(state.maxScale, targetScale));
    // Leave room at bottom when drawer is open
    const yOffset = state.selectedId ? -70 : 0;
    state.x = vw / 2 - wx * state.scale;
    state.y = vh / 2 + yOffset - wy * state.scale;
    applyTransform(animate);
  }

  function zoomBy(factor, cx = null, cy = null) {
    const vw = viewport.clientWidth || 390;
    const vh = viewport.clientHeight || 540;
    const px = cx == null ? vw / 2 : cx;
    const py = cy == null ? vh / 2 : cy;
    const oldScale = state.scale;
    const newScale = Math.max(state.minScale, Math.min(state.maxScale, oldScale * factor));
    const wx = (px - state.x) / oldScale;
    const wy = (py - state.y) / oldScale;
    state.scale = newScale;
    state.x = px - wx * newScale;
    state.y = py - wy * newScale;
    applyTransform(false);
  }

  // Pointer & pinch-zoom controls
  viewport.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".web-ctrl-btn") || e.target.closest(".web-drawer")) return;
    viewport.setPointerCapture(e.pointerId);
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (state.pointers.size === 1) {
      state.dragging = true;
      state.moved = false;
      state.startX = e.clientX;
      state.startY = e.clientY;
      state.origX = state.x;
      state.origY = state.y;
    } else if (state.pointers.size === 2) {
      const pts = [...state.pointers.values()];
      state.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      state.pinchStartScale = state.scale;
    }
  });

  viewport.addEventListener("pointermove", (e) => {
    if (!state.pointers.has(e.pointerId)) return;
    state.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (state.pointers.size === 2) {
      const pts = [...state.pointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (state.pinchStartDist > 10) {
        const rect = viewport.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const desired = state.pinchStartScale * (dist / state.pinchStartDist);
        zoomBy(desired / state.scale, midX, midY);
      }
      state.moved = true;
      return;
    }
    if (!state.dragging) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) state.moved = true;
    state.x = state.origX + dx;
    state.y = state.origY + dy;
    applyTransform(false);
  });

  const endPointer = (e) => {
    state.pointers.delete(e.pointerId);
    if (state.pointers.size === 0) state.dragging = false;
  };
  viewport.addEventListener("pointerup", endPointer);
  viewport.addEventListener("pointercancel", endPointer);

  viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomBy(factor, e.clientX - rect.left, e.clientY - rect.top);
  }, { passive: false });

  // Tap empty space closes drawer
  viewport.addEventListener("click", (e) => {
    if (state.moved) return;
    if (!e.target.closest(".web-node") && !e.target.closest(".web-drawer") && !e.target.closest(".web-ctrl-btn")) {
      if (state.selectedId) {
        state.selectedId = null;
        render();
      }
    }
  });

  if (btnZoomIn) btnZoomIn.addEventListener("click", () => zoomBy(1.22));
  if (btnZoomOut) btnZoomOut.addEventListener("click", () => zoomBy(0.82));
  if (btnCenter) btnCenter.addEventListener("click", () => panToPoint(WEB_CX, WEB_CY, 0.52, true));

  factionBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const fid = btn.dataset.faction;
      focusFaction(fid);
    });
  });

  function focusFaction(fid) {
    const spoke = FACTION_SPOKES.find((s) => s.id === fid);
    if (!spoke) return;
    factionBtns.forEach((b) => b.classList.toggle("active", b.dataset.faction === fid));
    const p = polar(540, spoke.angleDeg);
    panToPoint(p.x, p.y, 0.62, true);
  }

  function focusNode(nodeId) {
    const node = SKILL_WEB_NODE_MAP[nodeId];
    if (!node) return;
    state.selectedId = nodeId;
    render();
    panToPoint(node.x, node.y, Math.max(0.72, state.scale), true);
  }

  // Build static SVG rings & dynamic edges
  function renderSvg(webRanks, sandbox) {
    const parts = [];
    // Background concentric spider-web guide rings
    for (const r of RING_RADII) {
      parts.push('<circle cx="' + WEB_CX + '" cy="' + WEB_CY + '" r="' + r + '" class="web-guide-ring" />');
    }
    // Faction wedge guide rays & labels
    for (const spoke of FACTION_SPOKES) {
      const pEnd = polar(1050, spoke.angleDeg);
      parts.push('<line x1="' + WEB_CX + '" y1="' + WEB_CY + '" x2="' + pEnd.x + '" y2="' + pEnd.y + '" stroke="' + spoke.color + '" stroke-opacity="0.16" stroke-width="3" stroke-dasharray="10 10" />');
      const fDef = FACTION_MAP[spoke.id];
      const lbl = polar(1148, spoke.angleDeg);
      parts.push('<text x="' + lbl.x + '" y="' + lbl.y + '" class="web-spoke-label" fill="' + spoke.color + '" text-anchor="middle" dominant-baseline="middle">' + (fDef ? fDef.icon + " " + fDef.name.toUpperCase() : spoke.id) + "</text>");
    }

    // Actual node-to-node strands
    for (const edge of SKILL_WEB_EDGES) {
      const a = SKILL_WEB_NODE_MAP[edge.from];
      const b = SKILL_WEB_NODE_MAP[edge.to];
      if (!a || !b) continue;
      const rA = getWebNodeRank(a, webRanks);
      const rB = getWebNodeRank(b, webRanks);
      const bothLit = rA >= 1 && rB >= 1;
      const avail = !bothLit && (rA >= 1 || rB >= 1) && (isWebNodeAvailable(b, webRanks, sandbox) || isWebNodeAvailable(a, webRanks, sandbox));
      const isSelectedEdge = state.selectedId && (edge.from === state.selectedId || edge.to === state.selectedId);
      const cls =
        "web-edge " +
        ("edge-" + edge.kind) +
        (bothLit ? " is-active" : avail ? " is-avail" : " is-locked") +
        (isSelectedEdge ? " is-selected" : "");

      if (edge.curved) {
        // Pull quadratic control point slightly toward the center for authentic spider-web sag
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const cx = mx + (WEB_CX - mx) * 0.14;
        const cy = my + (WEB_CY - my) * 0.14;
        parts.push('<path d="M ' + a.x + " " + a.y + " Q " + cx.toFixed(1) + " " + cy.toFixed(1) + " " + b.x + " " + b.y + '" class="' + cls + '" style="--edge-col:' + edge.color + ';" />');
      } else {
        parts.push('<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" class="' + cls + '" style="--edge-col:' + edge.color + ';" />');
      }
    }
    svgEl.innerHTML = parts.join("");
  }

  function renderNodes(webRanks, sandbox, gold) {
    nodesLayer.innerHTML = "";
    for (const node of SKILL_WEB_NODES) {
      const rank = getWebNodeRank(node, webRanks);
      const maxed = rank >= node.maxRank;
      const avail = isWebNodeAvailable(node, webRanks, sandbox);
      const cost = getWebNodeCost(node, rank, sandbox);
      const canAfford = sandbox || gold >= cost;
      const isSelected = state.selectedId === node.id;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.nodeId = node.id;
      btn.className =
        "web-node web-kind-" + node.kind +
        (rank >= 1 ? " is-unlocked" : "") +
        (maxed ? " is-maxed" : "") +
        (!maxed && avail ? " is-available" : "") +
        (!maxed && avail && canAfford ? " is-affordable" : "") +
        (!avail && rank === 0 ? " is-locked" : "") +
        (isSelected ? " is-selected" : "");
      btn.style.left = node.x + "px";
      btn.style.top = node.y + "px";
      btn.style.width = node.r * 2 + "px";
      btn.style.height = node.r * 2 + "px";
      btn.style.setProperty("--node-col", node.color || "#38bdf8");

      if (node.kind === "champion" || node.kind === "transcendent") {
        btn.innerHTML =
          '<img class="web-node-img" src="' + node.portrait + '" alt="' + node.name + '" loading="lazy" />' +
          (rank === 0 && !avail ? '<span class="web-lock-pill">🔒</span>' : "") +
          (rank === 0 && avail ? '<span class="web-unlock-pill">' + (sandbox ? "✨" : "🪙" + cost) + "</span>" : "") +
          (rank >= 1 && node.kind === "transcendent" ? '<span class="web-trans-star">✦</span>' : "") +
          '<span class="web-champ-tag">' + node.name.split(" ")[0] + "</span>";
      } else if (node.kind === "core") {
        btn.innerHTML =
          '<span class="web-core-ico">✦</span>' +
          '<span class="web-rank-badge">' + rank + "/" + node.maxRank + "</span>";
      } else {
        btn.innerHTML =
          '<span class="web-ico">' + node.icon + "</span>" +
          '<span class="web-rank-badge">' + rank + "/" + node.maxRank + "</span>";
      }

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (state.moved) return;
        state.selectedId = node.id;
        render();
        panToPoint(node.x, node.y, Math.max(0.68, state.scale), true);
      });
      nodesLayer.appendChild(btn);
    }
  }

  function renderDrawer(webRanks, sandbox, gold) {
    if (!state.selectedId) {
      drawerEl.classList.add("hidden");
      return;
    }
    const node = SKILL_WEB_NODE_MAP[state.selectedId];
    if (!node) {
      drawerEl.classList.add("hidden");
      return;
    }

    const rank = getWebNodeRank(node, webRanks);
    const maxed = rank >= node.maxRank;
    const avail = isWebNodeAvailable(node, webRanks, sandbox);
    const cost = getWebNodeCost(node, rank, sandbox);
    const canAfford = sandbox || gold >= cost;
    const fDef = node.factionId ? FACTION_MAP[node.factionId] : null;

    let prereqHtml = "";
    if (!avail && !maxed) {
      if (node.requireAllParentsMaxed) {
        prereqHtml = '<div class="web-drawer-req">🔒 Max all 3 upgrade nodes on ' + (CHAMPION_MAP[node.baseChampId]?.name || "base Champion") + " first</div>";
      } else if (node.requireAnyParent) {
        const names = node.parents.map((p) => SKILL_WEB_NODE_MAP[p]?.name || p).join(" or ");
        prereqHtml = '<div class="web-drawer-req">🔒 Unlock ' + names + " first</div>";
      } else {
        const names = node.parents.map((p) => SKILL_WEB_NODE_MAP[p]?.name || p).join(", ");
        prereqHtml = '<div class="web-drawer-req">🔒 Unlock ' + names + " first</div>";
      }
    }

    const artHtml = node.portrait
      ? '<img class="web-drawer-portrait" src="' + node.portrait + '" alt="' + node.name + '" />'
      : '<div class="web-drawer-icon" style="border-color:' + node.color + ';">' + node.icon + "</div>";

    const kindLabel =
      node.kind === "core" ? "✦ Core Hub"
      : node.kind === "champion" ? "🦸 Champion Unlock"
      : node.kind === "transcendent" ? "👑 Transcendent Keystone"
      : node.kind === "global" ? "🕸️ Cross-Web Global"
      : "⬆️ Champion Upgrade";

    let actionBtnHtml = "";
    if (maxed) {
      if (node.kind === "champion" || node.kind === "transcendent") {
        actionBtnHtml = '<button type="button" class="btn-secondary web-drawer-btn" id="btn-web-open-deck">🃏 View in Deck</button>';
      } else {
        actionBtnHtml = '<button type="button" class="btn-secondary web-drawer-btn" disabled>✦ MAXED</button>';
      }
    } else if (!avail) {
      actionBtnHtml = '<button type="button" class="btn-secondary web-drawer-btn" disabled>🔒 Locked</button>';
    } else {
      const verb = (node.kind === "champion" || node.kind === "transcendent") ? "UNLOCK" : "UPGRADE";
      const priceLabel = sandbox ? "Free (Sandbox)" : "🪙 " + cost.toLocaleString();
      actionBtnHtml =
        '<button type="button" class="btn-primary web-drawer-btn' + (!canAfford ? " is-poor" : "") + '" id="btn-web-buy"' + (!canAfford ? " disabled" : "") + ">" +
        (canAfford ? "⚡ " + verb + " (" + priceLabel + ")" : "Need 🪙 " + cost.toLocaleString()) +
        "</button>";
    }

    drawerEl.innerHTML =
      '<button type="button" class="web-drawer-close" id="btn-web-drawer-close" aria-label="Close">×</button>' +
      '<div class="web-drawer-head">' +
      artHtml +
      '<div class="web-drawer-meta">' +
      '<div class="web-drawer-pills">' +
      '<span class="web-drawer-pill" style="border-color:' + node.color + ';color:' + node.color + ';">' + kindLabel + "</span>" +
      (fDef ? '<span class="web-drawer-pill">' + fDef.icon + " " + fDef.name + "</span>" : "") +
      '<span class="web-drawer-rank">Rank ' + rank + "/" + node.maxRank + "</span>" +
      "</div>" +
      '<h3 class="web-drawer-title">' + node.name + "</h3>" +
      '<p class="web-drawer-desc">' + node.desc + "</p>" +
      prereqHtml +
      "</div>" +
      "</div>" +
      '<div class="web-drawer-actions">' + actionBtnHtml + "</div>";

    drawerEl.classList.remove("hidden");

    const closeBtn = drawerEl.querySelector("#btn-web-drawer-close");
    if (closeBtn) closeBtn.addEventListener("click", () => { state.selectedId = null; render(); });

    const buyBtn = drawerEl.querySelector("#btn-web-buy");
    if (buyBtn) {
      buyBtn.addEventListener("click", () => {
        if (api.onUpgradeNode(node)) {
          render();
        }
      });
    }

    const deckBtn = drawerEl.querySelector("#btn-web-open-deck");
    if (deckBtn) {
      deckBtn.addEventListener("click", () => {
        api.onViewInDeck(node.champId);
      });
    }
  }

  function render() {
    const { webRanks, sandbox, gold } = api.getState();
    const bonuses = computeWebBonuses(webRanks);
    if (summaryEl) {
      summaryEl.textContent = bonuses.totalRanks + " / " + bonuses.maxRanks + " Ranks • " + bonuses.unlockedChamps.size + "/25 Champions";
    }
    if (globalStripEl) {
      const g = bonuses.global;
      const pills = [
        "⚔️ +" + Math.round(g.atk * 100) + "% ATK",
        "💥 +" + Math.round(g.critDmg * 100) + "% Crit DMG",
        "⚡ +" + Math.round(g.startSp) + " Start SP",
        "👑 +" + Math.round(g.bossDmg * 100) + "% Boss",
        "🪙 +" + Math.round(g.goldGain * 100) + "% Gold",
      ];
      globalStripEl.innerHTML = pills.map((p) => '<span class="web-global-chip">' + p + "</span>").join("");
    }
    if (btnUnlockAll) {
      btnUnlockAll.style.display = sandbox ? "" : "none";
    }

    renderSvg(webRanks, sandbox);
    renderNodes(webRanks, sandbox, gold);
    renderDrawer(webRanks, sandbox, gold);

    if (!state.initialized) {
      state.initialized = true;
      requestAnimationFrame(() => panToPoint(WEB_CX, WEB_CY, 0.52, false));
    }
  }

  if (btnUnlockAll) {
    btnUnlockAll.addEventListener("click", () => {
      api.onUnlockAllSandbox();
      render();
    });
  }
  if (btnReset) {
    btnReset.addEventListener("click", () => {
      api.onResetWeb();
      render();
    });
  }

  return {
    render,
    focusNode,
    focusFaction,
    center: () => panToPoint(WEB_CX, WEB_CY, 0.52, true),
  };
}
