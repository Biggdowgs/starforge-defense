export const GAME_VERSION = "v0.6.13";

// v0.6.11: Base cooldowns for board-utility abilities. Each board unit tracks its OWN cooldown
// (unit.abilityCd / unit.abilityCdMax), so using one copy never puts other copies of the same Champion on cooldown.
export const UTILITY_COOLDOWNS = {
  "coin-sprite": { cd: 18, label: "Coin Sprite", action: "safe-up" },
  "iron-striker": { cd: 12, label: "Star Swap", action: "swap-star" },
  "mimelle-jinx": { cd: 8, label: "Mimic Copy", action: "copy" },
  "spark-link": { cd: 6, label: "Switch", action: "switch" },
};

// Starforge Defense — Core Game Data
// 5 Factions (Magic, Nature, Engineer, Order, Chaos) × (4 Base + 1 Transcendent) = 25 Champions
// 5-Branch Skill Tree, Seasonal Blessings, Deck Synergies, Boards, Commanders, Modes

export const FACTIONS = [
  {
    id: "magic",
    name: "Magic",
    icon: "✨",
    color: "#c084fc",
    tagline: "Spell Scaling, Wildcards & Merge Loops",
  },
  {
    id: "nature",
    name: "Nature",
    icon: "🌿",
    color: "#4ade80",
    tagline: "Corruption Shred, Resonance Auras & Stat Feeding",
  },
  {
    id: "engineer",
    name: "Engineer",
    icon: "⚙️",
    color: "#38bdf8",
    tagline: "Linked Chains, Position Control & Economy",
  },
  {
    id: "order",
    name: "Order",
    icon: "☀️",
    color: "#facc15",
    tagline: "Star Climbing, Safe Upgrades & Adjacency Overdrive",
  },
  {
    id: "chaos",
    name: "Chaos",
    icon: "🔥",
    color: "#fb7185",
    tagline: "Kill Snowballing, Star Swapping & Overcharge",
  },
];

export const FACTION_MAP = Object.fromEntries(FACTIONS.map((f) => [f.id, f]));

export const STARTER_DECK_IDS = [
  "kaelis-gearhart",
  "ember-scout",
  "brinelle-frost",
  "coin-sprite",
  "iron-striker",
];

export const TRANSCENDENT_MODES = {
  "t-kaelis-gearhart": [
    { id: "speed", name: "Speed Core", short: "SPD", icon: "⚡", color: "#22d3ee", desc: "Boosts attack speed of the entire linked Kaelis chain (+28% per Speed Core)." },
    { id: "power", name: "Power Core", short: "PWR", icon: "💥", color: "#facc15", desc: "Multiplies damage of the entire linked Kaelis chain (+55% per Power Core)." },
  ],
  "t-solenne-pyra": [
    { id: "flare", name: "Flare", short: "FLR", icon: "☀", color: "#fb923c", desc: "Massive AoE solar splash & burning solar rings when active (1/4/7 copies)." },
    { id: "lance", name: "Lance", short: "LNC", icon: "⚡", color: "#fef08a", desc: "Extreme single-target boss shred beam (+85% Boss DMG & hyper Heat ramp)." },
  ],
  "t-sylvara-thorn": [
    { id: "acid", name: "Acid Strain", short: "ACD", icon: "☣", color: "#a3e635", desc: "Spawns toxic Corruption pools on enemy death that amplify ALL team damage." },
    { id: "neuro", name: "Neurotoxin", short: "NRX", icon: "🧬", color: "#c084fc", desc: "Slows targets & amplifies crit damage taken by +35%. Combos with Acid for Blight Detonation!" },
  ],
  "t-aurelia-verdant": [
    { id: "doubleJump", name: "Double-Jump", short: "+2★", icon: "⬆", color: "#facc15", desc: "55% chance to jump +2★ at once on auto-evolution!" },
    { id: "siphon", name: "Siphon", short: "SP", icon: "💎", color: "#10b981", desc: "+1★ evolution plus an instant SP burst (+50 + 25×star SP)." },
  ],
  "t-ravelle-nocturne": [
    { id: "reaper", name: "Reaper", short: "RPR", icon: "💀", color: "#f43f5e", desc: "Executes non-bosses under 18% HP for double permanent kill stacks!" },
    { id: "berserker", name: "Berserker", short: "BRK", icon: "🔥", color: "#a855f7", desc: "Gains stacking attack speed & crit chance on every kill." },
  ],
};

export const CHAMPIONS = [
  // ==================== MAGIC (4 BASE + 1 TRANSCENDENT) ====================
  {
    id: "solenne-pyra",
    name: "Solenne Pyra",
    rarity: "legendary",
    faction: "Magic",
    factionId: "magic",
    role: "Splash Overdrive Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 350,
    transcendent: false,
    transcendentId: "t-solenne-pyra",
    color: "#fb923c",
    baseDamage: 36,
    fireRate: 1.15,
    summary: "Solar carry: enters Solar Overdrive at 1, 4, or 7 copies with massive AoE splash & ramping Heat damage!",
    starNotes: "Overdrive at 1, 4, or 7 Solennes • Faster Heat ramp per star • 7★ unleashes scorching solar rings.",
    perks: [
      "Lv.1: Solar Overdrive active at 1, 4, or 7 copies (+110% speed & splash)",
      "Lv.2: Heat ramps 35% faster on single targets",
      "Lv.3: Solar splash radius +30%",
      "Lv.4: Max Heat bonus scales up to +240% damage",
      "Lv.5: Supernova — active Solennes ignite enemies for heavy Burn DoT",
    ],
  },
  {
    id: "mimelle-jinx",
    name: "Mimelle Jinx",
    rarity: "legendary",
    faction: "Magic",
    factionId: "magic",
    role: "Wildcard Copier (Joker)",
    roleGroup: "support",
    roleTag: "Board Utility",
    unlockCost: 300,
    transcendent: false,
    color: "#f472b6",
    baseDamage: 14,
    fireRate: 1.0,
    summary: "Wildcard shapeshifter: drag Mimelle onto ANY same-★ Champion to transform into an exact copy! (8s CD)",
    starNotes: "Copies any same-★ ally (except Mimelle) • 5★+ copies start with a 6s haste burst.",
    perks: [
      "Lv.1: Drag onto any same-★ ally to copy it with zero RNG",
      "Lv.2: Copied unit gains a 4s +30% speed burst",
      "Lv.3: Copying refunds +20 SP",
      "Lv.4: Speed burst extends to 6s (+35% speed)",
      "Lv.5: Jinx Jackpot — copying refunds +45 SP",
    ],
  },
  {
    id: "cassia-combo",
    name: "Cassia Combo",
    rarity: "legendary",
    faction: "Magic",
    factionId: "magic",
    role: "Global Merge Scaler",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 320,
    transcendent: false,
    color: "#fb7185",
    baseDamage: 30,
    fireRate: 1.25,
    summary: "Every Cassia merge permanently increases your global Combo counter, multiplying ALL Cassia shots endlessly!",
    starNotes: "Higher Combo scaling per star • Pairs explosively with Ember Scout & Mimelle merge loops.",
    perks: [
      "Lv.1: Each Cassia merge grants +1 permanent global Combo stack",
      "Lv.2: +22% Combo scaling multiplier",
      "Lv.3: 3★+ Cassia hits splash to nearby enemies",
      "Lv.4: +27% Combo scaling multiplier",
      "Lv.5: Endless Cascade — 15+ Combo grants +15% crit chance",
    ],
  },
  {
    id: "ember-scout",
    name: "Ember Scout",
    rarity: "common",
    faction: "Magic",
    factionId: "magic",
    role: "Merge Spawner (Summon)",
    roleGroup: "support",
    roleTag: "Board Utility",
    starter: true,
    unlockCost: 0,
    transcendent: false,
    color: "#ff6b35",
    baseDamage: 16,
    fireRate: 1.4,
    summary: "Starter Magic summoner: merging Ember Scout spawns a FREE random 1★ Champion on an empty tile + refunds +35 SP!",
    starNotes: "Fires rapid Burn bolts • Merging spawns a free 1★ unit + SP refund to fuel endless board growth!",
    perks: [
      "Lv.1: Merging spawns a free 1★ Champion on an empty tile + 35 SP",
      "Lv.2: Merge SP refund rises to +50 SP & +15% bolt damage",
      "Lv.3: 3★+ shots splash Burn to nearby enemies",
      "Lv.4: 25% chance the spawned free Champion arrives at 2★!",
      "Lv.5: Ember Surge — every 5th shot bursts for 2.2× AoE damage",
    ],
  },
  {
    id: "t-solenne-pyra",
    name: "Transcendent Solenne",
    rarity: "transcendent",
    faction: "Magic",
    factionId: "magic",
    role: "Dual-Mode Solar Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "solenne-pyra",
    color: "#f97316",
    baseDamage: 42,
    fireRate: 1.32,
    summary: "Transcendent Magic carry (requires Solenne Lv.10). Rolls Flare (massive AoE splash) or Lance (boss-shredding beam) on summon!",
    starNotes: "Overdrive at 1, 4, or 7 copies • Flare (AoE rings) vs Lance (+85% Boss beam).",
    perks: [
      "Lv.1: Overdrive at 1/4/7 copies + rolls Flare or Lance mode",
      "Lv.2: Heat ramps 55% faster & Lance shreds bosses harder",
      "Lv.3: Flare splash +35% & Lance boss bonus rises to 2.1×",
      "Lv.4: Max Heat bonus scales up to +310% damage",
      "Lv.5: Eclipse Nova — Flare leaves solar rings & Lance crits pierce armor",
    ],
  },

  // ==================== NATURE (4 BASE + 1 TRANSCENDENT) ====================
  {
    id: "sylvara-thorn",
    name: "Sylvara Thorn",
    rarity: "rare",
    faction: "Nature",
    factionId: "nature",
    role: "Corruption Damage Amp",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 260,
    transcendent: false,
    transcendentId: "t-sylvara-thorn",
    color: "#4ade80",
    baseDamage: 30,
    fireRate: 1.3,
    summary: "Venom amplifier: marks enemies to take +18% (+10%/★) increased damage from ALL Champions, plus stacking Venom!",
    starNotes: "Corruption debuff multiplies EVERY ally's hits • Max to Lv.10 to unlock Transcendent Sylvara!",
    perks: [
      "Lv.1: Applies Corruption (+18% + 10%/★ damage taken from ALL allies) + Venom",
      "Lv.2: +5% Corruption amp & +25% Venom DPS",
      "Lv.3: Corruption spreads to 2 nearby enemies on 3★+ hits",
      "Lv.4: +10% Corruption amp & Venom armor shred scales harder",
      "Lv.5: Plague Sovereign — enemies dying with Corruption explode for AoE damage",
    ],
  },
  {
    id: "petalia-lume",
    name: "Petalia Lume",
    rarity: "rare",
    faction: "Nature",
    factionId: "nature",
    role: "Board Speed Aura (Resonance)",
    roleGroup: "support",
    roleTag: "Aura Support",
    unlockCost: 240,
    transcendent: false,
    color: "#34d399",
    baseDamage: 14,
    fireRate: 1.05,
    summary: "Harmony aura: boosts attack speed across your ENTIRE board without requiring strict tile adjacency (extra bonus to adjacent allies)!",
    starNotes: "Global +10% + 4%/★ speed aura across all tiles • Adjacent allies also gain +12% crit chance.",
    perks: [
      "Lv.1: Global Resonance aura (+10% + 4%/★ attack speed to whole board)",
      "Lv.2: Global speed aura +5% stronger",
      "Lv.3: Adjacent allies gain +12% crit chance",
      "Lv.4: Global speed aura +8% stronger",
      "Lv.5: Verdant Crescendo — Resonance aura also grants +12% team ATK",
    ],
  },
  {
    id: "brinelle-frost",
    name: "Brinelle Frost",
    rarity: "legendary",
    faction: "Nature",
    factionId: "nature",
    role: "Lane Freeze (Blizzard)",
    roleGroup: "support",
    roleTag: "Crowd Control",
    starter: true,
    unlockCost: 0,
    transcendent: false,
    color: "#38bdf8",
    baseDamage: 16,
    fireRate: 1.0,
    summary: "Starter Nature controller: unleashes board-wide blizzards that freeze and clump waves for AoE carries!",
    starNotes: "Longer freezes & faster blizzard cooldown per star • Clumps fast runners and buys critical DPS time.",
    perks: [
      "Lv.1: Periodic Blizzard freezes all enemies and chills the lane",
      "Lv.2: Freeze duration +0.5s & blizzard hits harder",
      "Lv.3: Frozen enemies take +15% bonus damage",
      "Lv.4: Blizzard cooldown 1.5s faster",
      "Lv.5: Absolute Zero — Blizzard deals 8% current HP shatter damage",
    ],
  },
  {
    id: "frostling",
    name: "Frostling",
    rarity: "common",
    faction: "Nature",
    factionId: "nature",
    role: "Stat Feeder (Astrologer)",
    roleGroup: "support",
    roleTag: "Crowd Control",
    unlockCost: 200,
    transcendent: false,
    color: "#56ccf2",
    baseDamage: 14,
    fireRate: 1.05,
    summary: "Starlight Frost engine: every wave clear & Frostling merge permanently banks flat bonus ATK onto your highest-★ Champion!",
    starNotes: "Banks +8 + 4×★ flat ATK per wave & merge • Pairs quadratically with Isolde Solace & Lunessa!",
    perks: [
      "Lv.1: Banks permanent flat ATK onto your highest-★ ally each wave & merge",
      "Lv.2: +40% more banked ATK per trigger & stronger chill",
      "Lv.3: Chilled foes take +10% extra damage",
      "Lv.4: Banks ATK twice as fast when 3★+ Frostling is on board",
      "Lv.5: Astral Frost — banked ATK also boosts attack speed by +10%",
    ],
  },
  {
    id: "t-sylvara-thorn",
    name: "Transcendent Sylvara",
    rarity: "transcendent",
    faction: "Nature",
    factionId: "nature",
    role: "Dual-Strain Corruption Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "sylvara-thorn",
    color: "#4ade80",
    baseDamage: 38,
    fireRate: 1.45,
    summary: "Transcendent Nature carry (requires Sylvara Lv.10). Applies massive Corruption + rolls Acid Strain (death pools) or Neurotoxin (crit amp)!",
    starNotes: "Massive Corruption damage amp • Acid + Neurotoxin triggers Blight Detonation bursts!",
    perks: [
      "Lv.1: Massive Corruption (+24% + 12%/★) + rolls Acid or Neurotoxin",
      "Lv.2: +35% Venom DPS & Blight Detonation +30% stronger",
      "Lv.3: Max Venom stacks +4 & death pools last longer",
      "Lv.4: Corruption amp & armor shred scale even higher",
      "Lv.5: Sovereign Plague — Blight Detonations deal % max HP AoE burst",
    ],
  },

  // ==================== ENGINEER (4 BASE + 1 TRANSCENDENT) ====================
  {
    id: "kaelis-gearhart",
    name: "Kaelis Gearhart",
    rarity: "rare",
    faction: "Engineer",
    factionId: "engineer",
    role: "Linked Gear Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    starter: true,
    unlockCost: 0,
    transcendent: false,
    transcendentId: "t-kaelis-gearhart",
    color: "#38bdf8",
    baseDamage: 34,
    fireRate: 1.24,
    summary: "Starter Engineer carry: powers up with extra spinning gears & radiant core aura purely by connected Gear count (1→1★, 2→3★, 3–4→5★, 5+→7★; 7+ triggers Chain Overdrive)!",
    starNotes: "Powered up purely by connected Gears: 1→Base, 2→Turbo, 3–4→Supercharged, 5+→Mega Gear (+ Chain Overdrive beams at 7+! Mythic evolution unlocks with Transcendent Kaelis).",
    perks: [
      "Lv.1: +30% damage per orthogonally linked Kaelis (bigger chains supercharge spinning gears!)",
      "Lv.2: Link damage rises to +38% per connected Kaelis",
      "Lv.3: 3+ linked Kaelis gain +15% attack speed",
      "Lv.4: Link damage rises to +48% per connected Kaelis",
      "Lv.5: Overdrive Gear — linked Kaelis gain +22% crit chance",
    ],
  },
  {
    id: "spark-link",
    name: "Spark Link",
    rarity: "common",
    faction: "Engineer",
    factionId: "engineer",
    role: "Position Swapper (Switch)",
    roleGroup: "support",
    roleTag: "Board Utility",
    unlockCost: 220,
    transcendent: false,
    color: "#ffd166",
    baseDamage: 15,
    fireRate: 1.15,
    summary: "Position tactician: drag Spark Link onto ANY same-★ ally to swap tile positions + grant both a 3s +35% attack-speed burst! (6s CD)",
    starNotes: "Snap Kaelis chains, Yinelle rows, or Lunessa adjacency into place • Also fires chain lightning!",
    perks: [
      "Lv.1: Drag onto same-★ ally to swap tiles + 3s +35% speed burst",
      "Lv.2: Swap speed burst lasts 4.5s & lightning falloff reduced",
      "Lv.3: +18% lightning damage & +10% swap haste",
      "Lv.4: +1 bonus lightning bounce on every shot",
      "Lv.5: Overvolt Switch — swapped units gain +25% crit during burst",
    ],
  },
  {
    id: "mintara-coil",
    name: "Mintara Coil",
    rarity: "rare",
    faction: "Engineer",
    factionId: "engineer",
    role: "SP Generator (Mine)",
    roleGroup: "support",
    roleTag: "SP Economy",
    unlockCost: 240,
    transcendent: false,
    color: "#2dd4bf",
    baseDamage: 13,
    fireRate: 0.95,
    summary: "SP economy engine: ticks passive SP on a timer AND bursts bonus SP + team haste whenever merged!",
    starNotes: "Higher passive SP ticks per star • Merging triggers an instant SP burst + board haste.",
    perks: [
      "Lv.1: Generates passive SP every 6.5s & bursts +40 SP on merge",
      "Lv.2: +30% passive & merge SP payout",
      "Lv.3: Merging Mintara grants 4s +20% board attack speed",
      "Lv.4: Passive SP timer 15% faster",
      "Lv.5: Dynamo Surge — 25% chance for double SP jackpot on every tick",
    ],
  },
  {
    id: "orbitra-vale",
    name: "Orbitra Vale",
    rarity: "legendary",
    faction: "Engineer",
    factionId: "engineer",
    role: "% HP Boss Shredder (Atomic)",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 340,
    transcendent: false,
    color: "#60a5fa",
    baseDamage: 30,
    fireRate: 1.05,
    summary: "Orbital boss shredder: orbiting energy spheres slice % of enemies' current HP — melts massive late-wave Endless & Co-op bosses!",
    starNotes: "1 orbiting sphere per star • Deals % current HP on contact regardless of how huge enemy HP climbs.",
    perks: [
      "Lv.1: Orbiting orbs deal 4.5% current HP to nearby enemies",
      "Lv.2: Orb speed +25% & +1.2% current HP damage",
      "Lv.3: Orbit radius wider to reach outer lanes",
      "Lv.4: +2.0% current HP damage (boss shred)",
      "Lv.5: Singularity — orbs pulse an AoE shockwave every 3s",
    ],
  },
  {
    id: "t-kaelis-gearhart",
    name: "Transcendent Kaelis",
    rarity: "transcendent",
    faction: "Engineer",
    factionId: "engineer",
    role: "Dual-Core Linked Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "kaelis-gearhart",
    color: "#22d3ee",
    baseDamage: 40,
    fireRate: 1.38,
    summary: "Transcendent Engineer carry (requires Kaelis Lv.10). Rolls Speed Core (+28% chain speed) or Power Core (+55% chain DMG) — links into prismatic Overdrive!",
    starNotes: "5★+ fires piercing Dual-Core rail beams • Links with other T-Kaelis for exponential chain scaling!",
    perks: [
      "Lv.1: +40% DMG/link + rolls Speed Core (+28% SPD) or Power Core (+55% DMG)",
      "Lv.2: Link DMG rises to +50% & Core buffs +15% stronger",
      "Lv.3: 3+ linked T-Kaelis gain +22% attack speed",
      "Lv.4: Link DMG rises to +64% per connected T-Kaelis",
      "Lv.5: Prismatic Gear — 5-target rail beams & +25% crit chance",
    ],
  },

  // ==================== ORDER (4 BASE + 1 TRANSCENDENT) ====================
  {
    id: "aurelia-verdant",
    name: "Aurelia Verdant",
    rarity: "legendary",
    faction: "Order",
    factionId: "order",
    role: "Auto Star-Climber (Growth)",
    roleGroup: "support",
    roleTag: "Board Utility",
    unlockCost: 350,
    transcendent: false,
    transcendentId: "t-aurelia-verdant",
    color: "#34d399",
    baseDamage: 15,
    fireRate: 0.9,
    summary: "Evolution engine: automatically evolves +1★ into a random deck Champion over time — builds 6★ & 7★ boards fast!",
    starNotes: "Auto-evolves every ~14s (faster at higher ★) • Max to Lv.10 to unlock Transcendent Aurelia!",
    perks: [
      "Lv.1: Auto-evolves +1★ after 15s (faster at higher star ranks)",
      "Lv.2: Growth timer 1.2s faster",
      "Lv.3: Growth timer 2.4s faster",
      "Lv.4: +35 SP bonus every time Aurelia finishes evolving",
      "Lv.5: Radiant Bloom — 20% chance to jump +2★ at once!",
    ],
  },
  {
    id: "lunessa-moon",
    name: "Lunessa Moon",
    rarity: "legendary",
    faction: "Order",
    factionId: "order",
    role: "Adjacency Hyper-Buffer (Lunar)",
    roleGroup: "support",
    roleTag: "Aura Support",
    unlockCost: 360,
    transcendent: false,
    color: "#a78bfa",
    baseDamage: 15,
    fireRate: 1.0,
    summary: "Moonlight overdrive: massively boosts adjacent allies' attack speed & crit, entering Lunar Overdrive at exactly 3, 5, or 7 copies!",
    starNotes: "Active overdrive at 3, 5, or 7 Lunessas • Park 7★ carries beside her with Spark Link or Iron Striker!",
    perks: [
      "Lv.1: Boosts adjacent allies' speed & crit (Overdrive at 3/5/7 copies)",
      "Lv.2: Adjacent speed aura +12% stronger",
      "Lv.3: Adjacent crit chance +8% stronger",
      "Lv.4: Overdrive multiplier +20% stronger",
      "Lv.5: Eclipse Halo — Overdrive also adds +18% flat damage to neighbors",
    ],
  },
  {
    id: "yinelle-harmony",
    name: "Yinelle Harmony",
    rarity: "legendary",
    faction: "Order",
    factionId: "order",
    role: "Row/Col Grid Carry (YinYang)",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 340,
    transcendent: false,
    color: "#e2e8f0",
    baseDamage: 32,
    fireRate: 1.15,
    summary: "Grid-harmony carry: full horizontal row grants huge DMG, full vertical column grants huge Speed — BOTH trigger Harmony Overdrive!",
    starNotes: "Complete rows & columns with Spark Link / Coin Sprite • Harmony beams melt entire waves.",
    perks: [
      "Lv.1: Full row = +180% DMG, full col = +150% SPD, both = Harmony!",
      "Lv.2: Row/Col bonuses +20% stronger",
      "Lv.3: Harmony beams splash to 2 nearby foes & +15% crit",
      "Lv.4: Row/Col bonuses +45% stronger",
      "Lv.5: Perfect Balance — Harmony shots ignore enemy shields",
    ],
  },
  {
    id: "coin-sprite",
    name: "Coin Sprite",
    rarity: "common",
    faction: "Order",
    factionId: "order",
    role: "Safe Upgrader (Supplement)",
    roleGroup: "support",
    roleTag: "SP Economy",
    starter: true,
    unlockCost: 0,
    transcendent: false,
    color: "#f5b942",
    baseDamage: 12,
    fireRate: 0.85,
    summary: "Starter Order upgrader: drag onto ANY same-★ ally to add +1★ WITHOUT randomizing what Champion it is, plus +30 SP! Also ticks SP. (18s CD)",
    starNotes: "Eliminates merge RNG on Kaelis, Solenne, or Lunessa • Passive SP tick while waiting on board.",
    perks: [
      "Lv.1: Drag onto same-★ ally for safe +1★ (no RNG!) + 30 SP; passive SP tick",
      "Lv.2: Safe-upgrade SP bonus +20 & passive SP +30%",
      "Lv.3: Passive SP timer 15% faster",
      "Lv.4: Safe-upgraded ally gains a 5s +30% speed burst!",
      "Lv.5: Golden Ascension — 20% chance for a 2× SP jackpot on safe-upgrade",
    ],
  },
  {
    id: "t-aurelia-verdant",
    name: "Transcendent Aurelia",
    rarity: "transcendent",
    faction: "Order",
    factionId: "order",
    role: "Dual-Mode Growth Engine",
    roleGroup: "support",
    roleTag: "Board Utility",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "aurelia-verdant",
    color: "#34d399",
    baseDamage: 18,
    fireRate: 1.0,
    summary: "Transcendent Order engine (requires Aurelia Lv.10). Faster auto star-jump rolling Double-Jump (+2★) or Siphon (+SP). Even 7★ radiates SP!",
    starNotes: "Double-Jump (55% +2★) vs Siphon (instant SP burst) • 7★ radiates +45 SP every 6s!",
    perks: [
      "Lv.1: Auto-evolves every 11.5s, rolling Double-Jump or Siphon mode",
      "Lv.2: Growth timer 1.2s faster & Siphon SP +25%",
      "Lv.3: Growth timer 2.2s faster & 7★ passive SP +35%",
      "Lv.4: Double-Jump chance rises to 70% at 1★–5★",
      "Lv.5: Astral Overflow — every evolution boosts a random ally's speed!",
    ],
  },

  // ==================== CHAOS (4 BASE + 1 TRANSCENDENT) ====================
  {
    id: "ravelle-nocturne",
    name: "Ravelle Nocturne",
    rarity: "legendary",
    faction: "Chaos",
    factionId: "chaos",
    role: "Kill Scaler (Devour)",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 350,
    transcendent: false,
    transcendentId: "t-ravelle-nocturne",
    color: "#c084fc",
    baseDamage: 34,
    fireRate: 1.3,
    summary: "Infinite-scaling carry: permanently stacks bonus ATK every time she eliminates an enemy — snowballs infinitely!",
    starNotes: "Permanent global kill stacks shared across all Ravelles • Max to Lv.10 to unlock Transcendent Ravelle!",
    perks: [
      "Lv.1: Permanently gains +5 flat ATK on every Ravelle kill",
      "Lv.2: Kill ATK gain rises to +8 per kill",
      "Lv.3: +18% attack speed across all Ravelles",
      "Lv.4: Kill ATK gain rises to +12 & +15% crit chance",
      "Lv.5: Abyssal Burst — kills trigger a shadow nova hitting nearby foes",
    ],
  },
  {
    id: "iron-striker",
    name: "Iron Striker",
    rarity: "common",
    faction: "Chaos",
    factionId: "chaos",
    role: "Star Swapper (Reverse)",
    roleGroup: "support",
    roleTag: "Board Utility",
    starter: true,
    unlockCost: 0,
    transcendent: false,
    color: "#e07a5f",
    baseDamage: 16,
    fireRate: 0.68,
    summary: "Starter Chaos tactician: drag onto ANY ally — even different Star ranks — to SWAP their Star counts! Also fires heavy anti-Boss shells. (12s CD)",
    starNotes: "Transfer a 6★/7★ off a support straight onto Kaelis or Solenne • Deals 2× damage to Bosses + cracks armor!",
    perks: [
      "Lv.1: Drag onto ANY ally to swap Star levels! Also 2.0× Boss shell damage",
      "Lv.2: +22% shell damage & swapped ally gains 3s +25% speed",
      "Lv.3: Boss multiplier rises to 2.5×",
      "Lv.4: Heavy shells deal 20% splash shockwave",
      "Lv.5: Siege Breaker — Cracked Boss armor boosts all team damage by +30%",
    ],
  },
  {
    id: "isolde-solace",
    name: "Isolde Solace",
    rarity: "rare",
    faction: "Chaos",
    factionId: "chaos",
    role: "Stat Multiplier (Overcharge)",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 280,
    transcendent: false,
    color: "#f43f5e",
    baseDamage: 31,
    fireRate: 1.15,
    summary: "Overcharge carry: multiplies her total ATK (including Frostling banked ATK!) AND gains Overcharge stacks whenever you spend SP!",
    starNotes: "Quadratic scaling with Frostling + Lunessa + SP spending • Gets stronger every summon & upgrade!",
    perks: [
      "Lv.1: Multiplies total ATK (incl. banked Frostling ATK) & scales with SP spent",
      "Lv.2: Overcharge per SP spend +35% stronger",
      "Lv.3: +18% attack speed & +10% crit chance",
      "Lv.4: ATK multiplier scales +25% higher per star",
      "Lv.5: Sovereign Surge — crits deal 2.4× damage and splash to 2 foes",
    ],
  },
  {
    id: "nyxara-blade",
    name: "Nyxara Blade",
    rarity: "legendary",
    faction: "Chaos",
    factionId: "chaos",
    role: "Disruptor / Co-op Booster",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    unlockCost: 330,
    transcendent: false,
    color: "#a855f7",
    baseDamage: 32,
    fireRate: 1.25,
    summary: "Strike specialist: merging strikes -1★ on PvP foes, grants +1★ to your Co-op partner, or executes Boss HP + boosts your board in Solo!",
    starNotes: "Mode-adaptive merge power: PvP Disruption, Co-op +1★ Partner Support, or Solo Boss Execute.",
    perks: [
      "Lv.1: Merge triggers Assassin strike (PvP -1★ / Co-op +1★ / Solo 15% HP slice)",
      "Lv.2: Solo HP slice rises to 20% & slows all enemies",
      "Lv.3: +20% attack speed & +15% base damage",
      "Lv.4: 35% chance to strike/boost 2 targets on merge",
      "Lv.5: Shadow Windfall — every Nyxara merge grants +60 SP",
    ],
  },
  {
    id: "t-ravelle-nocturne",
    name: "Transcendent Ravelle",
    rarity: "transcendent",
    faction: "Chaos",
    factionId: "chaos",
    role: "Dual-Mode Devour Carry",
    roleGroup: "carry",
    roleTag: "Damage Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "ravelle-nocturne",
    color: "#c084fc",
    baseDamage: 42,
    fireRate: 1.42,
    summary: "Transcendent Chaos carry (requires Ravelle Lv.10). Rolls Reaper (executes <18% HP for 2× stacks) or Berserker (stacking speed + crit per kill)!",
    starNotes: "Higher kill scaling across 1★–7★ • Reaper (18% execute + 2× stacks) vs Berserker (+speed & +crit per kill)!",
    perks: [
      "Lv.1: +8 permanent DMG/kill + rolls Reaper or Berserker mode",
      "Lv.2: Kill DMG gain rises to +12 & Berserker stacks faster",
      "Lv.3: +20% attack speed & Reaper execute grants +15 SP",
      "Lv.4: Kill DMG gain rises to +18 & +20% crit chance",
      "Lv.5: Abyssal Eclipse — kills trigger massive shadow novas (2.4× crit)",
    ],
  },
];

export const CHAMPION_MAP = Object.fromEntries(CHAMPIONS.map((c) => [c.id, c]));

// ==================== v0.6.9: ROLE-DRIVEN CARRY vs SUPPORT SCALING ====================
// Damage Carries start with higher ATK and scale steeply with stars, in-match levels, Champion
// levels and the Skill Web. Supports / Control / Utility / Economy Champions keep low, flat ATK
// and instead scale their SUPPORT SKILL (auras, slows/freezes, SP, utility cooldowns, growth).
export const ROLE_SCALING = {
  carry: {
    cardLevelAtk: 0.045, // Champion (account) level ATK per level
    starAtk: 0.70, // ATK per star above 1★ → 3★ ×2.4, 5★ ×3.8, 7★ ×5.2
    battleLevelAtk: 0.26, // in-match SP upgrade ATK per level → Lv.5 ×2.04
    skillPerStar: 0,
    skillPerBattleLevel: 0,
    skillPerCardLevel: 0,
  },
  support: {
    cardLevelAtk: 0.012,
    starAtk: 0.07, // 7★ ×1.42 ATK
    battleLevelAtk: 0.05, // Lv.5 ×1.20 ATK
    skillPerStar: 0.08, // support skill potency per star above 1★
    skillPerBattleLevel: 0.14, // support skill potency per in-match level
    skillPerCardLevel: 0.025, // support skill potency per Champion level
  },
};

export const SUPPORT_CD_REDUCTION = { perBattleLevel: 0.8, perStar: 0.4, minFraction: 0.4 };

export function getRoleGroup(defOrId) {
  const def = typeof defOrId === "string" ? CHAMPION_MAP[defOrId] : defOrId;
  return def && def.roleGroup === "support" ? "support" : "carry";
}

export function isSupportChampion(defOrId) {
  return getRoleGroup(defOrId) === "support";
}

export const ROLE_PILL = {
  "Damage Carry": { icon: "⚔️", cls: "carry" },
  "Aura Support": { icon: "🛡️", cls: "support" },
  "Crowd Control": { icon: "❄️", cls: "control" },
  "Board Utility": { icon: "✨", cls: "utility" },
  "SP Economy": { icon: "💰", cls: "econ" },
};

export function rolePillInfo(defOrId) {
  const def = typeof defOrId === "string" ? CHAMPION_MAP[defOrId] : defOrId;
  const tag = (def && def.roleTag) || (getRoleGroup(def) === "support" ? "Aura Support" : "Damage Carry");
  const p = ROLE_PILL[tag] || ROLE_PILL["Damage Carry"];
  return { tag, icon: p.icon, cls: p.cls, group: getRoleGroup(def) };
}

// Champion-level (account progression) ATK multiplier, role aware. Includes legacy Lv milestones.
export function championProgMult(defOrId, cardLv = 1, opts = {}) {
  const def = typeof defOrId === "string" ? CHAMPION_MAP[defOrId] : defOrId;
  if (!def) return 1;
  const lv = Math.max(1, Number(cardLv) || 1);
  const carry = getRoleGroup(def) === "carry";
  let progMult = 1 + Math.max(0, lv - 1) * (carry ? ROLE_SCALING.carry.cardLevelAtk : ROLE_SCALING.support.cardLevelAtk);
  if (lv >= 10) progMult *= def.transcendentId ? 1.2 : 1.25;
  if (!opts.skipMilestones) {
    if (def.id === "coin-sprite" && lv >= 6) progMult *= 1.2;
    if (def.id === "iron-striker" && lv >= 9) progMult *= 1.25;
    if (def.id === "nyxara-blade" && lv >= 3) progMult *= 1.25;
  }
  return progMult;
}

export function roleStarAtkMult(defOrId, star = 1) {
  const s = ROLE_SCALING[getRoleGroup(defOrId)];
  return 1 + Math.max(0, star - 1) * s.starAtk;
}

export function roleBattleLevelAtkMult(defOrId, battleLv = 1) {
  const s = ROLE_SCALING[getRoleGroup(defOrId)];
  return 1 + Math.max(0, battleLv - 1) * s.battleLevelAtk;
}

// Core ATK before battlefield buffs / links / stacks: base × Champion Lv × star × in-match Lv.
export function championCoreAtk(defOrId, { star = 1, battleLv = 1, cardLv = 1, skipMilestones = false } = {}) {
  const def = typeof defOrId === "string" ? CHAMPION_MAP[defOrId] : defOrId;
  if (!def) return 0;
  return def.baseDamage * championProgMult(def, cardLv, { skipMilestones }) * roleStarAtkMult(def, star) * roleBattleLevelAtkMult(def, battleLv);
}

// Support skill potency multiplier (1.0 for a 1★ Lv.1 Champion-Lv.1 Support; always 1.0 for Carries).
export function supportSkillMult(defOrId, star = 1, battleLv = 1, cardLv = 1) {
  if (!isSupportChampion(defOrId)) return 1;
  const s = ROLE_SCALING.support;
  return (
    (1 + Math.max(0, star - 1) * s.skillPerStar) *
    (1 + Math.max(0, battleLv - 1) * s.skillPerBattleLevel) *
    (1 + Math.max(0, (cardLv || 1) - 1) * s.skillPerCardLevel)
  );
}

// Highest star among this Champion's copies on the board (1 if none).
export function bestStarOnBoard(grid, id) {
  let best = 1;
  if (Array.isArray(grid)) for (const u of grid) if (u && u.id === id && u.star > best) best = u.star;
  return best;
}

// Utility ability cooldown (Coin Sprite, Iron Striker, Mimelle, Spark Link) shrinks with in-match level & star.
export function scaledUtilityCooldown(id, battleLv = 1, star = 1) {
  const def = UTILITY_COOLDOWNS[id];
  if (!def) return 0;
  const cut = Math.max(0, battleLv - 1) * SUPPORT_CD_REDUCTION.perBattleLevel + Math.max(0, star - 1) * SUPPORT_CD_REDUCTION.perStar;
  return Math.max(2, def.cd * SUPPORT_CD_REDUCTION.minFraction, def.cd - cut);
}

const pctI = (x) => Math.round(x * 100) + "%";

// Headline Support Skill value for a Support Champion at a given star / in-match level / Champion level.
export function supportSkillInfo(defOrId, star = 1, battleLv = 1, cardLv = 1, grid = null) {
  const def = typeof defOrId === "string" ? CHAMPION_MAP[defOrId] : defOrId;
  if (!def || !isSupportChampion(def)) return null;
  const id = def.id;
  const lv = battleLv;
  const p = supportSkillMult(def, star, lv, cardLv);
  const utilStar = grid ? Math.max(star, bestStarOnBoard(grid, id)) : star;
  switch (id) {
    case "petalia-lume": {
      const v = (0.1 + star * 0.04 + (lv >= 2 ? 0.05 : 0) + (lv >= 4 ? 0.08 : 0)) * p;
      return { label: "Board Speed Aura", value: "+" + pctI(v), raw: v, kind: "pct" };
    }
    case "lunessa-moon": {
      const v = (0.16 + star * 0.08 + (lv >= 2 ? 0.08 : 0) + (lv >= 4 ? 0.15 : 0)) * p;
      return { label: "Adjacent Speed Aura", value: "+" + pctI(v), raw: v, kind: "pct" };
    }
    case "brinelle-frost": {
      const v = Math.min(0.9, (0.18 + star * 0.04 + (lv >= 2 ? 0.08 : 0)) * p);
      return { label: "Freeze Chance", value: pctI(v), raw: v, kind: "pct" };
    }
    case "frostling": {
      const v = Math.round((8 + star * 4 + (lv - 1) * 3) * (lv >= 2 ? 1.4 : 1) * p);
      return { label: "ATK Banked / Wave", value: "+" + v + " ATK", raw: v, kind: "flat" };
    }
    case "mintara-coil": {
      const v = Math.round(22 * star * (1 + (lv >= 2 ? 0.3 : 0)) * p);
      return { label: "SP per Tick", value: "+" + v + " SP", raw: v, kind: "flat" };
    }
    case "coin-sprite": {
      const sp = Math.round((30 + star * 10 + (lv >= 2 ? 20 : 0) + (cardLv >= 3 ? 25 : 0)) * p);
      const cd = scaledUtilityCooldown(id, lv, utilStar);
      return { label: "Safe Up SP • Cooldown", value: "+" + sp + " SP • " + cd.toFixed(1) + "s", raw: sp, cd, kind: "flat" };
    }
    case "iron-striker": {
      const cd = scaledUtilityCooldown(id, lv, utilStar);
      return { label: "Star Swap Cooldown", value: cd.toFixed(1) + "s", raw: -cd, cd, kind: "cd" };
    }
    case "mimelle-jinx": {
      const cd = scaledUtilityCooldown(id, lv, utilStar);
      return { label: "Copy Cooldown", value: cd.toFixed(1) + "s", raw: -cd, cd, kind: "cd" };
    }
    case "spark-link": {
      const cd = scaledUtilityCooldown(id, lv, utilStar);
      const dur = (lv >= 2 ? 4.5 : 3.0) * p;
      return { label: "Switch Cooldown • Haste", value: cd.toFixed(1) + "s • " + dur.toFixed(1) + "s", raw: -cd, cd, kind: "cd" };
    }
    case "ember-scout": {
      const v = Math.round(((lv >= 2 ? 50 : 35) + (cardLv >= 3 ? 20 : 0)) * p);
      return { label: "Merge SP Refund", value: "+" + v + " SP", raw: v, kind: "flat" };
    }
    case "aurelia-verdant": {
      const v = Math.max(6.5, 15.0 - 0.7 * (star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.2 : 0)) / p;
      return { label: "Auto-Evolve Every", value: v.toFixed(1) + "s", raw: -v, kind: "cd" };
    }
    case "t-aurelia-verdant": {
      const v = Math.max(4.0, 11.5 - 0.65 * (star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.0 : 0)) / p;
      return { label: "Auto-Evolve Every", value: v.toFixed(1) + "s", raw: -v, kind: "cd" };
    }
    default:
      return { label: "Support Skill", value: "×" + p.toFixed(2), raw: p, kind: "mult" };
  }
}

export const BASE_GLOBAL_CRIT_PCT = 150;
export const GLOBAL_CRIT_PER_LEVEL = 6;

export function computeGlobalCritPct(cardLevels = {}) {
  let extraLevels = 0;
  for (const id of Object.keys(cardLevels || {})) {
    const lv = Math.max(1, Math.min(10, Number(cardLevels[id] || 1)));
    extraLevels += Math.max(0, lv - 1);
  }
  return BASE_GLOBAL_CRIT_PCT + extraLevels * GLOBAL_CRIT_PER_LEVEL;
}

export const CHAMPION_MILESTONES = {
  // MAGIC
  "solenne-pyra": {
    lv3: "+20% wider solar splash & +15% faster Heat ramp",
    lv6: "+15% Solar Overdrive Attack Speed",
    lv9: "Overdrive shots ignite +35% stronger Solar Burn",
    lv10: "Unlocks Transcendent Solenne + Max Stat Surge (+20% ATK)",
  },
  "mimelle-jinx": {
    lv3: "+20 bonus SP when copying an ally",
    lv6: "Copied ally gains +25% longer haste burst",
    lv9: "Mimelle gains +15% Crit Chance & empowers copies",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "cassia-combo": {
    lv3: "+20% stronger Combo stack scaling",
    lv6: "Every 5th Combo grants +25 bonus SP",
    lv9: "Combo stacks grant +1% Crit Chance each (up to +20%)",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "ember-scout": {
    lv3: "+20 bonus SP on merge",
    lv6: "25% chance spawned free unit starts at 2★",
    lv9: "Ember fireballs deal +45% splash damage",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "t-solenne-pyra": {
    lv3: "+20% Solar Lance Boss damage & wider Supernova",
    lv6: "Heat stacks cap +4 higher & ramp 25% faster",
    lv9: "Solar Crits deal +30% extra Boss & AoE damage",
    lv10: "Transcendent Mastery (+25% Base ATK & +10% Crit)",
  },

  // NATURE
  "sylvara-thorn": {
    lv3: "+10% deeper Corruption damage amp",
    lv6: "Corruption spreads to nearby enemies on death",
    lv9: "Venom stacks deal +35% bonus shred per stack",
    lv10: "Unlocks Transcendent Sylvara + Max Stat Surge (+20% ATK)",
  },
  "petalia-lume": {
    lv3: "+12% stronger board-wide Resonance aura",
    lv6: "Adjacent allies gain +10% extra Attack Speed",
    lv9: "Adjacent allies gain +12% Crit Chance",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "brinelle-frost": {
    lv3: "+0.4s longer lane freeze duration",
    lv6: "Frozen enemies take +15% bonus shatter damage",
    lv9: "Frost hits deal +25% bonus damage to chilled foes",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "frostling": {
    lv3: "+25% more banked ATK per wave",
    lv6: "+40% more banked ATK when merged",
    lv9: "Slowed enemies take +12% extra damage from all allies",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "t-sylvara-thorn": {
    lv3: "Acid pools last +1.5s longer & deal +30% DPS",
    lv6: "Corruption amp +12% deeper & wider death spread",
    lv9: "Venom stacks deal +40% bonus shred per stack",
    lv10: "Transcendent Mastery (+25% Base ATK & +10% Crit)",
  },

  // ENGINEER
  "kaelis-gearhart": {
    lv3: "+15% extra ATK per linked Gear",
    lv6: "+10% Attack Speed per linked Gear",
    lv9: "5+ Chain fires piercing overdrive bolts",
    lv10: "Unlocks Transcendent Kaelis + Max Stat Surge (+20% ATK)",
  },
  "spark-link": {
    lv3: "+1 extra chain lightning bounce",
    lv6: "Lightning retains +10% more damage per bounce",
    lv9: "Chain lightning gains +15% Crit Chance",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "mintara-coil": {
    lv3: "+20 bonus SP generated per pulse",
    lv6: "Merge grants +35 extra SP windfall",
    lv9: "Adjacent allies gain +12% Attack Speed",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "orbitra-vale": {
    lv3: "+15% deeper Armor Crack shred",
    lv6: "Orbital strikes deal +20% wider splash",
    lv9: "+25% bonus Boss & Mini-Boss damage",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "t-kaelis-gearhart": {
    lv3: "+20% stronger Speed & Power Core aura",
    lv6: "+12% Attack Speed per linked Gear",
    lv9: "Linked Overdrive fires +1 extra prismatic beam",
    lv10: "Transcendent Mastery (+25% Base ATK & +10% Crit)",
  },

  // ORDER
  "aurelia-verdant": {
    lv3: "+15% faster Star Growth timer",
    lv6: "Growing a Star grants +30 bonus SP",
    lv9: "5★+ Aurelias grant +15% ATK to adjacent allies",
    lv10: "Unlocks Transcendent Aurelia + Max Stat Surge (+20% ATK)",
  },
  "lunessa-moon": {
    lv3: "+12% stronger Lunar Overdrive Speed aura",
    lv6: "Overdrive grants +15% ATK to adjacent allies",
    lv9: "Overdrive adds +12% Crit Chance to adjacent allies",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "yinelle-harmony": {
    lv3: "+20% Row & Column Harmony ATK multiplier",
    lv6: "Full Harmony beams splash +25% harder",
    lv9: "Full Harmony grants +15% Crit Chance",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "coin-sprite": {
    lv3: "+25 bonus SP on Safe Upgrade",
    lv6: "Safe Upgrade grants +20% bonus ATK to Sprite",
    lv9: "Adjacent allies gain +10% Crit Chance",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "t-aurelia-verdant": {
    lv3: "+18% faster Celestial Star Growth",
    lv6: "Star climbs grant +45 bonus SP",
    lv9: "Radiates +15% Crit Chance to adjacent allies",
    lv10: "Transcendent Mastery (+25% Base ATK & +10% Crit)",
  },

  // CHAOS
  "ravelle-nocturne": {
    lv3: "+35% more Devour ATK gained per kill",
    lv6: "Devour attacks gain +15% Crit Chance",
    lv9: "Boss kills grant +5× Devour stacks",
    lv10: "Unlocks Transcendent Ravelle + Max Stat Surge (+20% ATK)",
  },
  "iron-striker": {
    lv3: "Swapped allies gain +20% Speed for 4s",
    lv6: "Star Swap grants +25 bonus SP",
    lv9: "Iron Striker gains +15% Crit Chance & +25% ATK",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "isolde-solace": {
    lv3: "+25% stronger SP Overcharge ATK scaling",
    lv6: "Isolated Isolde gains +15% Crit Chance",
    lv9: "Overcharge grants +35% bonus Crit Damage",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "nyxara-blade": {
    lv3: "+25% bonus combat & disruptor damage",
    lv6: "Boss & Mini-Boss hits deal +25% extra damage",
    lv9: "Nyxara gains +15% Crit Chance",
    lv10: "Mastery Surge (+25% Base ATK & +10% Crit)",
  },
  "t-ravelle-nocturne": {
    lv3: "+40% more Devour & Berserker kill scaling",
    lv6: "Reaper executes refund +25 SP",
    lv9: "Boss kills grant +5× Devour & +15% Crit",
    lv10: "Transcendent Mastery (+25% Base ATK & +10% Crit)",
  },
};

for (const c of CHAMPIONS) {
  if (!c.milestones && CHAMPION_MILESTONES[c.id]) {
    c.milestones = CHAMPION_MILESTONES[c.id];
  }
}


export function getChampionSprite(id, star = 1) {
  const champ = CHAMPION_MAP[id];
  if (!champ) return "";
  if (champ.isTranscendentCard) return `assets/champions/${champ.baseId}_sT.jpg?v=0.6.13`;
  if (star >= 6) return `assets/champions/${id}_s7.jpg?v=0.6.13`;
  if (star >= 4) return `assets/champions/${id}_s5.jpg?v=0.6.13`;
  if (star >= 2) return `assets/champions/${id}_s3.jpg?v=0.6.13`;
  return `assets/champions/${id}_s1.jpg?v=0.6.13`;
}

export function getChampionBattleSprite(id) {
  const champ = CHAMPION_MAP[id];
  if (!champ) return getChampionSprite(id, 1);
  return `assets/chibis/${id}.png?v=0.6.13`;
}

export function getKaelisVisualStage(chainSize = 1) {
  if (chainSize >= 5) return 7; // s7 Mega Gear pinnacle (sT is exclusive to T-Kaelis!)
  if (chainSize >= 3) return 5; // s5 Supercharged Gear aura
  if (chainSize >= 2) return 3; // s3 Turbo Gear aura
  return 1; // s1 covered tactical
}

export function getCounterpartId(id) {
  const c = CHAMPION_MAP[id];
  if (!c) return null;
  if (c.isTranscendentCard) return c.baseId;
  if (c.transcendentId) return c.transcendentId;
  return null;
}

// ==================== SEASONAL BLESSINGS ====================
export const SEASONAL_BLESSINGS = [
  {
    id: "season-forge",
    name: "Season of the Overclocked Forge",
    icon: "⚙️🔥",
    champions: ["kaelis-gearhart", "ember-scout"],
    perkText: "+30% ATK & +15 bonus SP on merge for blessed Champions!",
    atkBonus: 0.30,
    speedBonus: 0.10,
    mergeSpBonus: 15,
  },
  {
    id: "season-blossom",
    name: "Season of Verdant Corruption",
    icon: "🌿❄️",
    champions: ["sylvara-thorn", "brinelle-frost"],
    perkText: "+25% ATK, +18% Attack Speed & deeper Corruption/Freeze!",
    atkBonus: 0.25,
    speedBonus: 0.18,
    mergeSpBonus: 10,
  },
  {
    id: "season-eclipse",
    name: "Season of the Lunar Eclipse",
    icon: "☀️✨",
    champions: ["solenne-pyra", "lunessa-moon"],
    perkText: "+30% ATK, +15% Attack Speed & +12% Crit for blessed Champions!",
    atkBonus: 0.30,
    speedBonus: 0.15,
    mergeSpBonus: 12,
  },
  {
    id: "season-abyss",
    name: "Season of Chaos Overcharge",
    icon: "💀🔥",
    champions: ["ravelle-nocturne", "isolde-solace"],
    perkText: "+35% ATK & +20 bonus SP on merge for blessed Champions!",
    atkBonus: 0.35,
    speedBonus: 0.12,
    mergeSpBonus: 20,
  },
];

// ==================== 5-BRANCH EXPANDING SKILL TREE ====================
export const SKILL_TREE = {
  magic: [
    { id: "magic-1", tier: 1, name: "Arcane Conduit", icon: "✨", maxRank: 5, cost: 1, desc: "+8% Magic Champion ATK per rank", effect: { atk: 0.08 } },
    { id: "magic-2", tier: 2, name: "Quickened Casting", icon: "⚡", maxRank: 5, cost: 1, desc: "+6% Magic Attack Speed per rank", effect: { speed: 0.06 } },
    { id: "magic-3", tier: 3, name: "Merge Resonance", icon: "🔄", maxRank: 3, cost: 2, desc: "+15 bonus SP on Magic merges & +18% Magic splash/combo per rank", effect: { specialty: 1 } },
    { id: "magic-4", tier: 4, name: "Spell Crit Mastery", icon: "💥", maxRank: 3, cost: 2, desc: "+5% Crit Chance & +15% Crit DMG for Magic per rank", effect: { crit: 0.05, critDmg: 0.15 } },
    { id: "magic-5", tier: 5, name: "Solar Transcendence", icon: "☀️", maxRank: 3, cost: 3, desc: "Capstone: +15% Magic DMG, +10% Speed & +20% Transcendent power per rank", effect: { atk: 0.15, speed: 0.10, trans: 0.20 } },
  ],
  nature: [
    { id: "nature-1", tier: 1, name: "Wild Growth", icon: "🌿", maxRank: 5, cost: 1, desc: "+8% Nature Champion ATK per rank", effect: { atk: 0.08 } },
    { id: "nature-2", tier: 2, name: "Gale Tempo", icon: "🍃", maxRank: 5, cost: 1, desc: "+6% Nature Attack Speed per rank", effect: { speed: 0.06 } },
    { id: "nature-3", tier: 3, name: "Deep Corruption", icon: "☣️", maxRank: 3, cost: 2, desc: "+10% Corruption damage amp & +8 Frostling banked ATK per rank", effect: { specialty: 1 } },
    { id: "nature-4", tier: 4, name: "Thorn Precision", icon: "🎯", maxRank: 3, cost: 2, desc: "+5% Crit Chance & +15% Crit DMG for Nature per rank", effect: { crit: 0.05, critDmg: 0.15 } },
    { id: "nature-5", tier: 5, name: "Sovereign Bloom", icon: "🌸", maxRank: 3, cost: 3, desc: "Capstone: +15% Nature DMG, +10% Speed & +20% Transcendent power per rank", effect: { atk: 0.15, speed: 0.10, trans: 0.20 } },
  ],
  engineer: [
    { id: "engineer-1", tier: 1, name: "Precision Forging", icon: "⚙️", maxRank: 5, cost: 1, desc: "+8% Engineer Champion ATK per rank", effect: { atk: 0.08 } },
    { id: "engineer-2", tier: 2, name: "Overclocked Servos", icon: "🔧", maxRank: 5, cost: 1, desc: "+6% Engineer Attack Speed per rank", effect: { speed: 0.06 } },
    { id: "engineer-3", tier: 3, name: "Chain Amplifier", icon: "🔗", maxRank: 3, cost: 2, desc: "+12% Kaelis chain bonus & +15% Mintara SP ticks per rank", effect: { specialty: 1 } },
    { id: "engineer-4", tier: 4, name: "Railgun Targeting", icon: "⚡", maxRank: 3, cost: 2, desc: "+5% Crit Chance & +15% Crit DMG for Engineer per rank", effect: { crit: 0.05, critDmg: 0.15 } },
    { id: "engineer-5", tier: 5, name: "Prismatic Core", icon: "💎", maxRank: 3, cost: 3, desc: "Capstone: +15% Engineer DMG, +10% Speed & +20% Transcendent power per rank", effect: { atk: 0.15, speed: 0.10, trans: 0.20 } },
  ],
  order: [
    { id: "order-1", tier: 1, name: "Radiant Edge", icon: "☀️", maxRank: 5, cost: 1, desc: "+8% Order Champion ATK per rank", effect: { atk: 0.08 } },
    { id: "order-2", tier: 2, name: "Celestial Cadence", icon: "🌙", maxRank: 5, cost: 1, desc: "+6% Order Attack Speed per rank", effect: { speed: 0.06 } },
    { id: "order-3", tier: 3, name: "Accelerated Ascension", icon: "⬆️", maxRank: 3, cost: 2, desc: "-1.0s Aurelia Growth timer & +12% Lunessa aura potency per rank", effect: { specialty: 1 } },
    { id: "order-4", tier: 4, name: "Harmony Focus", icon: "☯️", maxRank: 3, cost: 2, desc: "+5% Crit Chance & +15% Crit DMG for Order per rank", effect: { crit: 0.05, critDmg: 0.15 } },
    { id: "order-5", tier: 5, name: "Astral Dominion", icon: "👑", maxRank: 3, cost: 3, desc: "Capstone: +15% Order DMG, +10% Speed & +20% Transcendent power per rank", effect: { atk: 0.15, speed: 0.10, trans: 0.20 } },
  ],
  chaos: [
    { id: "chaos-1", tier: 1, name: "Abyssal Might", icon: "🔥", maxRank: 5, cost: 1, desc: "+8% Chaos Champion ATK per rank", effect: { atk: 0.08 } },
    { id: "chaos-2", tier: 2, name: "Bloodlust Haste", icon: "⚔️", maxRank: 5, cost: 1, desc: "+6% Chaos Attack Speed per rank", effect: { speed: 0.06 } },
    { id: "chaos-3", tier: 3, name: "Devouring Surge", icon: "💀", maxRank: 3, cost: 2, desc: "+30% Ravelle/Isolde stack scaling & +18% Boss DMG per rank", effect: { specialty: 1 } },
    { id: "chaos-4", tier: 4, name: "Ruinous Crits", icon: "🩸", maxRank: 3, cost: 2, desc: "+5% Crit Chance & +15% Crit DMG for Chaos per rank", effect: { crit: 0.05, critDmg: 0.15 } },
    { id: "chaos-5", tier: 5, name: "Cataclysmic Awakening", icon: "🌑", maxRank: 3, cost: 3, desc: "Capstone: +15% Chaos DMG, +10% Speed & +20% Transcendent power per rank", effect: { atk: 0.15, speed: 0.10, trans: 0.20 } },
  ],
};

export function computeSkillBonuses(skillRanks = {}) {
  const result = {};
  for (const faction of FACTIONS) {
    const b = { atk: 0, speed: 0, crit: 0, critDmg: 0, specialty: 0, trans: 0 };
    const nodes = SKILL_TREE[faction.id] || [];
    for (const node of nodes) {
      const rank = Math.max(0, Math.min(node.maxRank, skillRanks[node.id] || 0));
      if (!rank) continue;
      if (node.effect.atk) b.atk += node.effect.atk * rank;
      if (node.effect.speed) b.speed += node.effect.speed * rank;
      if (node.effect.crit) b.crit += node.effect.crit * rank;
      if (node.effect.critDmg) b.critDmg += node.effect.critDmg * rank;
      if (node.effect.specialty) b.specialty += node.effect.specialty * rank;
      if (node.effect.trans) b.trans += node.effect.trans * rank;
    }
    result[faction.id] = b;
  }
  return result;
}

// ==================== CROSS-CHAMPION DECK SYNERGIES ====================
const FIRE_IDS = ["ember-scout", "solenne-pyra", "t-solenne-pyra"];
const ICE_IDS = ["frostling", "brinelle-frost"];
const VENOM_IDS = ["sylvara-thorn", "t-sylvara-thorn"];
const KAELIS_ORBITRA_IDS = ["kaelis-gearhart", "t-kaelis-gearhart", "orbitra-vale"];
const AURA_IDS = ["lunessa-moon", "petalia-lume"];
const CARRY_IDS = [
  "kaelis-gearhart", "t-kaelis-gearhart", "sylvara-thorn", "t-sylvara-thorn",
  "solenne-pyra", "t-solenne-pyra", "ravelle-nocturne", "t-ravelle-nocturne",
  "cassia-combo", "yinelle-harmony", "isolde-solace", "orbitra-vale",
];
const GROWTH_IDS = ["aurelia-verdant", "t-aurelia-verdant"];
const RAVELLE_IDS = ["ravelle-nocturne", "t-ravelle-nocturne"];

export const DECK_SYNERGIES = [
  {
    id: "thermal-shock",
    name: "Thermal Shock",
    icon: "🔥❄️",
    color: "#fb923c",
    shortDesc: "Fire hits on chilled/frozen foes deal +35% burst!",
    desc: "Fire (Ember Scout / Solenne) + Ice (Frostling / Brinelle): Fire hits on chilled or frozen enemies trigger a +35% Thermal Shock burst!",
    groups: [FIRE_IDS, ICE_IDS],
  },
  {
    id: "toxic-shatter",
    name: "Toxic Shatter",
    icon: "☣️❄️",
    color: "#4ade80",
    shortDesc: "Corruption + Freeze = +40% shred & shatter burst!",
    desc: "Corruption (Sylvara / T-Sylvara) + Ice (Brinelle / Frostling): Venom/Corruption + Freeze amplify armor shred by +40% and deal bonus shatter damage!",
    groups: [VENOM_IDS, ICE_IDS],
  },
  {
    id: "boss-melt",
    name: "Boss Melt",
    icon: "🎯⚡",
    color: "#f59e0b",
    shortDesc: "Cracked Bosses take +30% Kaelis/Orbitra DMG!",
    desc: "Iron Striker + Kaelis / T-Kaelis / Orbitra: Armor-cracked Bosses & Mini-Bosses take +30% bonus chain/orb damage!",
    groups: [["iron-striker"], KAELIS_ORBITRA_IDS],
  },
  {
    id: "aura-overdrive",
    name: "Aura Overdrive",
    icon: "✨🌙",
    color: "#c084fc",
    shortDesc: "Aura tethers +15% stronger & glow brighter!",
    desc: "Aura Support (Lunessa / Petalia) + any Carry: Aura tethers gain +15% extra speed & crit amplification and pulse brighter on the board!",
    groups: [AURA_IDS, CARRY_IDS],
  },
  {
    id: "merge-cascade",
    name: "Merge Cascade",
    icon: "🔄💎",
    color: "#34d399",
    shortDesc: "Merges grant +20 SP & charge Cassia/Mintara!",
    desc: "Aurelia / Ember Scout + Mimelle + Cassia or Mintara: Every merge grants +20 bonus SP and accelerates Cassia Combo / Mintara Coil bursts!",
    groups: [[...GROWTH_IDS, "ember-scout"], ["mimelle-jinx"], ["cassia-combo", "mintara-coil"]],
  },
  {
    id: "stat-explosion",
    name: "Astrologer Multiplier",
    icon: "❄️🔥",
    color: "#f43f5e",
    shortDesc: "Frostling banked ATK × Isolde Overcharge = +35% burst!",
    desc: "Frostling (Stat Feeder) + Isolde Solace (Stat Multiplier): Frostling's banked flat ATK gets amplified by +35% extra when multiplied by Isolde!",
    groups: [["frostling"], ["isolde-solace"]],
  },
  {
    id: "alignment-engine",
    name: "Alignment Engine",
    icon: "☯️✨",
    color: "#e2e8f0",
    shortDesc: "Yinelle aligned rows/cols deal +20% DMG!",
    desc: "Yinelle Harmony + Spark Link / Mimelle / Aurelia: +20% Harmony damage bonus whenever Yinelle's row or column aligns!",
    groups: [["yinelle-harmony"], ["spark-link", "mimelle-jinx", ...GROWTH_IDS]],
  },
  {
    id: "blight-execution",
    name: "Blight Execution",
    icon: "💀☣️",
    color: "#f43f5e",
    shortDesc: "Corrupted foes boost Ravelle execute +5%!",
    desc: "Sylvara / T-Sylvara + Ravelle / T-Ravelle: Enemies with Corruption/Venom trigger Ravelle's execute threshold +5% earlier!",
    groups: [VENOM_IDS, RAVELLE_IDS],
  },
];

export function getActiveDeckSynergies(deckIds) {
  const set = new Set(deckIds);
  return DECK_SYNERGIES.filter((syn) =>
    syn.groups.every((grp) => grp.some((id) => set.has(id)))
  );
}

export function getChampionSynergyPartners(champId) {
  const partners = new Map();
  for (const syn of DECK_SYNERGIES) {
    const myGroupIdx = syn.groups.findIndex((g) => g.includes(champId));
    if (myGroupIdx < 0) continue;
    for (let gi = 0; gi < syn.groups.length; gi++) {
      if (gi === myGroupIdx) continue;
      for (const pid of syn.groups[gi]) {
        if (pid === champId) continue;
        if (getCounterpartId(champId) === pid) continue;
        if (!partners.has(pid)) {
          partners.set(pid, { id: pid, synergies: [] });
        }
        partners.get(pid).synergies.push(syn);
      }
    }
  }
  return Array.from(partners.values()).slice(0, 6);
}

export const PRESET_DECKS = [
  {
    id: "starter-5",
    name: "⭐ Starter 5 (Core Squad)",
    desc: "1 Champion from each Faction: Kaelis Linked Carry, Ember Summon, Brinelle Freeze, Coin Safe-Up & Iron Star-Swap!",
    champions: [...STARTER_DECK_IDS],
    board: "weighted-deck",
    commander: "alchemist",
  },
  {
    id: "kaelis-9-chain",
    name: "⚙️ Kaelis 9-Chain Overdrive",
    desc: "Snap T-Kaelis chains with Spark Link Switch + Coin Sprite Safe-Up + Petalia Resonance + Ember Summon!",
    champions: ["t-kaelis-gearhart", "spark-link", "coin-sprite", "petalia-lume", "ember-scout"],
    board: "weighted-deck",
    commander: "overcharger",
  },
  {
    id: "solar-reverse",
    name: "☀️ T-Solenne Lunar Reverse",
    desc: "T-Solenne + Lunessa 3/5/7 Overdrive + T-Aurelia + Mimelle + Iron Striker Star-Swap!",
    champions: ["t-solenne-pyra", "lunessa-moon", "t-aurelia-verdant", "mimelle-jinx", "iron-striker"],
    board: "apex-furnace",
    commander: "downgrader",
  },
  {
    id: "corruption-devour",
    name: "🌿 Corruption Devour Swarm",
    desc: "T-Sylvara Corruption Amp + T-Ravelle Infinite Devour + Petalia Resonance + Ember Summon + Brinelle Freeze!",
    champions: ["t-ravelle-nocturne", "t-sylvara-thorn", "petalia-lume", "ember-scout", "brinelle-frost"],
    board: "overclock-grid",
    commander: "overcharger",
  },
  {
    id: "astrologer-sage",
    name: "❄️ Frostling × Isolde Multiplier",
    desc: "Quadratic scaling combo: Frostling banks flat ATK → Nyxara multiplies it × Vesper Venom + Lunara!",
    champions: ["isolde-solace", "frostling", "sylvara-thorn", "lunessa-moon", "coin-sprite"],
    board: "apex-furnace",
    commander: "alchemist",
  },
];

export const ARENA_BOARDS = [
  {
    id: "weighted-deck",
    name: "Weighted Deck",
    icon: "🎯",
    desc: "+25% chance summons & merges roll your Slot-1 Carry.",
  },
  {
    id: "apex-furnace",
    name: "Apex Furnace",
    icon: "🔥",
    desc: "+35% damage on the 3 center tiles.",
  },
  {
    id: "overclock-grid",
    name: "Overclock Grid",
    icon: "⚡",
    desc: "+20% attack speed on the 4 corner tiles.",
  },
  {
    id: "quantum-core",
    name: "Quantum Core",
    icon: "🔄",
    desc: "Active button (20s CD): swap any two board tiles.",
  },
  {
    id: "tactical-forge",
    name: "Tactical Forge",
    icon: "⚒️",
    desc: "Merges refund 25% of your current summon SP cost.",
  },
];

export const COMMANDERS = [
  {
    id: "alchemist",
    name: "Alchemist",
    icon: "🧪",
    cooldown: 32,
    needsTile: false,
    desc: "Instant +200 SP burst + 10s of double SP from enemy kills.",
  },
  {
    id: "overcharger",
    name: "Overcharger",
    icon: "🚀",
    cooldown: 26,
    needsTile: false,
    desc: "+60% attack speed across your entire board for 8s.",
  },
  {
    id: "tidebreaker",
    name: "Tidebreaker",
    icon: "❄️",
    cooldown: 28,
    needsTile: false,
    desc: "Freeze all enemies for 4s + deal 15% max HP shatter damage.",
  },
  {
    id: "downgrader",
    name: "Downgrader",
    icon: "⬇️",
    cooldown: 24,
    needsTile: true,
    desc: "Drop a selected unit by 1★ (unbrick 7★!) + refund 150 SP.",
  },
  {
    id: "shatter",
    name: "Shatter",
    icon: "🎲",
    cooldown: 18,
    needsTile: true,
    desc: "Reroll any selected unit into another random deck Champion at the same star rank.",
  },
  {
    id: "broker",
    name: "Broker",
    icon: "💎",
    cooldown: 28,
    needsTile: false,
    desc: "Halve the SP cost of your next 3 summons.",
  },
];

export const MODES = [
  {
    id: "blitz",
    name: "Quick Blitz",
    subtitle: "Solo 10 Waves • Bosses at 3, 6 & 9",
    maxWaves: 10,
  },
  {
    id: "endless",
    name: "Endless Marathon",
    subtitle: "Solo Infinite • Boss every 3 Waves",
    maxWaves: Infinity,
  },
  {
    id: "pvp",
    name: "PvP vs AI",
    subtitle: "1v1 Split-Screen • Outlast the AI",
    maxWaves: Infinity,
  },
  {
    id: "coop",
    name: "Co-op w/ AI",
    subtitle: "2 Boards + Shared Center Boss Lane",
    maxWaves: Infinity,
  },
];

export const AI_DIFFICULTIES = [
  {
    id: "easy",
    name: "Easy AI",
    icon: "🌱",
    desc: "Relaxed pace, slower merges, great for testing decks.",
    thinkInterval: 2.3,
    usesCommander: false,
    smartCounts: false,
  },
  {
    id: "normal",
    name: "Normal AI",
    icon: "⚔️",
    desc: "Balanced opponent that merges smartly & uses skills.",
    thinkInterval: 1.25,
    usesCommander: true,
    smartCounts: true,
  },
  {
    id: "hard",
    name: "Hard AI",
    icon: "🔥",
    desc: "Fast, aggressive opponent that protects Solenne/Lunessa counts.",
    thinkInterval: 0.65,
    usesCommander: true,
    smartCounts: true,
  },
];

export const COOP_PARTNERS = [
  {
    id: "support",
    name: "Support Partner",
    icon: "🛡️",
    desc: "Nyxara + Brinelle + Sylvara + Petalia + Coin Sprite. Feeds you +1★ boosts, Corruption & freezes!",
    champions: ["nyxara-blade", "brinelle-frost", "sylvara-thorn", "petalia-lume", "coin-sprite"],
    board: "tactical-forge",
    commander: "tidebreaker",
  },
  {
    id: "carry",
    name: "Carry Partner",
    icon: "🔥",
    desc: "T-Solenne + Lunessa + T-Aurelia + Mimelle + Mintara. Heavy Transcendent DPS partner for deep Co-op waves!",
    champions: ["t-solenne-pyra", "lunessa-moon", "t-aurelia-verdant", "mimelle-jinx", "mintara-coil"],
    board: "apex-furnace",
    commander: "overcharger",
  },
];

export const PVP_AI_DECKS = [
  {
    name: "Solar Reverse AI",
    champions: ["solenne-pyra", "nyxara-blade", "aurelia-verdant", "mimelle-jinx", "iron-striker"],
    board: "tactical-forge",
    commander: "overcharger",
  },
  {
    name: "Kaelis Switch AI",
    champions: ["kaelis-gearhart", "spark-link", "brinelle-frost", "coin-sprite", "ember-scout"],
    board: "overclock-grid",
    commander: "tidebreaker",
  },
  {
    name: "Chaos Corruption AI",
    champions: ["ravelle-nocturne", "sylvara-thorn", "petalia-lume", "nyxara-blade", "ember-scout"],
    board: "apex-furnace",
    commander: "alchemist",
  },
];

export const SP_UPGRADE_COSTS = [100, 200, 400, 700];

export const BOSS_TYPES = [
  {
    id: "king-chomper",
    name: "King Chomper",
    title: "Lava Dragon",
    icon: "🌋",
    sprite: "assets/enemies/mob-boss.png?v=0.6.13",
    color: "#f97316",
    accent: "#fbbf24",
    abilityName: "Meteor Stomp",
    abilityDesc: "Drops a fiery meteor that downgrades 1 Champion by -1★ (or scorches 2 tiles -35% SPD)!",
    abilityInterval: 6.5,
    firstCastDelay: 3.5,
    telegraphDur: 1.0,
    telegraphType: "meteor",
  },
  {
    id: "glacier-golem",
    name: "Glacier Golem",
    title: "Frost Colossus",
    icon: "❄️",
    sprite: "assets/enemies/boss-glacier.png?v=0.6.13",
    color: "#38bdf8",
    accent: "#bae6fd",
    abilityName: "Permafrost Lock",
    abilityDesc: "Freezes 2 random tiles for 4s — frozen Champions cannot attack or merge!",
    abilityInterval: 6.0,
    firstCastDelay: 3.5,
    telegraphDur: 0.9,
    telegraphType: "frost",
  },
  {
    id: "hexweaver",
    name: "Hexweaver",
    title: "Arcane Trickster",
    icon: "🕷️",
    sprite: "assets/enemies/boss-hexweaver.png?v=0.6.13",
    color: "#a855f7",
    accent: "#e879f9",
    abilityName: "Chaos Scramble",
    abilityDesc: "Transforms 2 random Champions into different deck Champions (keeping ★)!",
    abilityInterval: 6.5,
    firstCastDelay: 3.5,
    telegraphDur: 0.9,
    telegraphType: "hex",
  },
  {
    id: "slime-monarch",
    name: "Slime Monarch",
    title: "Royal Ooze",
    icon: "👑",
    sprite: "assets/enemies/boss-slime.png?v=0.6.13",
    color: "#22c55e",
    accent: "#2dd4bf",
    abilityName: "Royal Split",
    abilityDesc: "Raises a 25% bubble shield for 3s & splits off 3 speedy Mini-Slimes!",
    abilityInterval: 6.0,
    firstCastDelay: 3.2,
    telegraphDur: 0.7,
    telegraphType: "slime",
  },
];

export const BOSS_ROSTER = BOSS_TYPES;

// v0.6.9: Boss Rounds every 3 waves (Waves 3, 6, 9, 12, 15...)
export const BOSS_WAVE_INTERVAL = 3;

export function isBossWaveNumber(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return w % BOSS_WAVE_INTERVAL === 0;
}

export function getNextBossWaveNumber(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return isBossWaveNumber(w) ? w : Math.ceil(w / BOSS_WAVE_INTERVAL) * BOSS_WAVE_INTERVAL;
}

// v0.6.9: Per-wave monster HP curve — smooth linear + compound growth so EVERY wave is noticeably tougher.
// Wave 1 = 1.00x, Wave 2 = 1.23x, Wave 3 = 1.56x, Wave 6 = 3.51x, Wave 9 = 8.67x, Wave 12 = 21.9x
export function getWaveHpScale(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  const k = w - 1;
  return Math.pow(1.22, k) * (1 + 0.012 * k * k);
}

export function getBossForWave(wave, bossOrder = null) {
  const list = Array.isArray(bossOrder) && bossOrder.length > 0 ? bossOrder : BOSS_TYPES;
  const bossRoundIdx = Math.max(0, Math.floor(getNextBossWaveNumber(wave) / BOSS_WAVE_INTERVAL) - 1);
  return list[bossRoundIdx % list.length];
}

// ==================== STAR / MERGE TIER PROGRESSION ====================
// Per-Champion tier perks grounded in the engine's real star mechanics.
// "statStar" = the in-match star rank used to compute ATK / Fire Rate for that tier.
// Kaelis Gearhart's tiers are connected-Gear counts (spinning gears, aura & power scale with linked Gears).
export const TIER_KEYS = [1, 2, 3, 5, 7];
export const KAELIS_GEAR_TIERS = [
  { key: "g1", label: "1 Gear", statStar: 1, gears: 1, art: 1 },
  { key: "g2", label: "2 Gears", statStar: 3, gears: 2, art: 3 },
  { key: "g34", label: "3–4 Gears", statStar: 5, gears: 4, art: 5 },
  { key: "g5", label: "5+ Gears", statStar: 7, gears: 5, art: 7 },
];

export const STAR_TIER_PERKS = {
  "solenne-pyra": {
    1: { trait: "Solar Overdrive at 1/4/7 copies", text: "Solar bolts. At 1, 4 or 7 Solennes on board she enters Solar Overdrive (+110% speed & AoE splash)." },
    2: { trait: "Heat builds on one target", text: "Repeated hits on the same enemy build Heat, ramping her damage higher the longer she focuses." },
    3: { trait: "Burn splash to nearby foes", text: "Overdrive splash ignites nearby enemies, and her splash radius widens with every star." },
    5: { trait: "Bigger solar splash", text: "Projectiles grow larger and her Overdrive splash hits 60% of her damage to every enemy in range." },
    7: { trait: "Scorching solar rings", text: "Heat cap rises to 14 stacks and Overdrive bursts become golden scorching solar rings." },
  },
  "mimelle-jinx": {
    1: { trait: "Copies any same-★ ally", text: "Drag Mimelle onto ANY same-★ Champion (except Mimelle) to transform into an exact copy — zero RNG." },
    2: { trait: "Copies a 2★ ally", text: "Can copy any 2★ ally, letting you duplicate a key carry one merge earlier." },
    3: { trait: "Copies a 3★ ally", text: "Copies 3★ allies exactly, keeping their star rank and abilities." },
    5: { trait: "Copies start with 6s haste", text: "Copies made from 5★+ Mimelle start with a 6s +30% attack speed burst." },
    7: { trait: "Instant 7★ copy", text: "Turns into any 7★ ally on the board — the fastest way to double your top carry." },
  },
  "cassia-combo": {
    1: { trait: "+1 global Combo per merge", text: "Every Cassia merge adds +1 permanent global Combo stack that multiplies ALL Cassia shots." },
    2: { trait: "Combo scaling ×1.25", text: "Each Combo stack scales +25% harder per star, so her damage climbs faster as merges pile up." },
    3: { trait: "Combo scaling ×1.50", text: "Combo stacks scale +50% harder; with the Lv.3 upgrade her hits also splash at 10+ Combo." },
    5: { trait: "Combo scaling ×2.00", text: "Combo stacks scale twice as hard as at 1★, turning long merge chains into huge hits." },
    7: { trait: "Combo scaling ×2.50", text: "Maximum Combo scaling (+150%), so every permanent Combo stack counts for far more." },
  },
  "ember-scout": {
    1: { trait: "Merge spawns free 1★ + SP", text: "Rapid Burn bolts. Merging Ember Scout spawns a FREE random 1★ Champion on an empty tile + refunds SP." },
    2: { trait: "Stronger Burn bolts", text: "Burn DoT rises to 18 DPS (8 + 5 per ★) while her merge engine keeps feeding the board." },
    3: { trait: "Shots splash Burn", text: "Shots splash 45% damage to nearby enemies." },
    5: { trait: "Splash spreads Burn", text: "Splash victims are also set on fire with her full Burn DoT." },
    7: { trait: "Wide Burn splash", text: "Splash radius grows to 0.11 and Burn reaches 43 DPS before upgrades." },
  },
  "t-solenne-pyra": {
    1: { trait: "Flare / Lance mode roll", text: "Transcendent Solenne rolls Flare (massive AoE solar rings) or Lance (boss-shredding beam) on summon." },
    2: { trait: "Wider Overdrive splash", text: "Overdrive splash radius grows with each star and hits for 75% splash damage." },
    3: { trait: "Overdrive splash expands", text: "Splash radius keeps expanding; Lance mode shreds bosses with bonus boss damage." },
    5: { trait: "Larger solar projectiles", text: "Projectiles grow larger and Overdrive splash covers a wide area around each hit." },
    7: { trait: "Maximum solar radius", text: "Largest Overdrive splash radius — Flare rings blanket the lane and Lance pierces boss armor." },
  },
  "sylvara-thorn": {
    1: { trait: "Corruption +28% dmg taken", text: "Marks enemies with Corruption (ALL allies deal +28% damage) and stacks Venom." },
    2: { trait: "Corruption +38% dmg taken", text: "Corruption rises to +38% damage taken from all allies; Venom DPS increases." },
    3: { trait: "Corruption +48% dmg taken", text: "Corruption reaches +48%; with Lv.3 it spreads to 2 nearby enemies." },
    5: { trait: "Venom +2 stacks per hit", text: "Each hit adds 2 Venom stacks and Corruption reaches +68% damage taken." },
    7: { trait: "Venom bursts every 3rd shot", text: "Corruption hits +88%; 5+ Venom stacks trigger an AoE burst every 3rd shot." },
  },
  "petalia-lume": {
    1: { trait: "Board-wide +14% speed aura", text: "Resonance aura: +10% + 4% per ★ attack speed to the whole board." },
    2: { trait: "Board-wide +18% speed aura", text: "Global speed aura rises to +18%." },
    3: { trait: "Board-wide +22% speed aura", text: "Global speed aura rises to +22%." },
    5: { trait: "+12% crit to neighbors", text: "Global aura +30%, and adjacent allies also gain +12% crit chance." },
    7: { trait: "Aura reaches past neighbors", text: "Global aura +38%, and her crit aura extends beyond adjacent tiles." },
  },
  "brinelle-frost": {
    1: { trait: "22% freeze chance", text: "Periodic Blizzard freezes the lane; each hit has an 18% + 4% per ★ chance to freeze." },
    2: { trait: "26% freeze chance", text: "Freeze chance rises to 26% and frozen enemies take +35% shatter damage." },
    3: { trait: "30% freeze chance", text: "Freeze chance rises to 30%, clumping runners for your carries." },
    5: { trait: "Frost splash 55%", text: "Hits splash 55% frost damage to nearby enemies; freeze chance 38%." },
    7: { trait: "46% freeze chance", text: "Freeze chance peaks at 46% with frost splash on every hit." },
  },
  "frostling": {
    1: { trait: "Banks +12 ATK per trigger", text: "Banks permanent flat ATK (+8 + 4 per ★) onto your highest-★ ally each wave & merge. Chills enemies." },
    2: { trait: "Banks +16 ATK per trigger", text: "Banked ATK rises to +16 per trigger; chill slows enemies by 30%." },
    3: { trait: "Banks +20 ATK per trigger", text: "Banked ATK rises to +20; chill slows by 34%." },
    5: { trait: "Chill spreads to neighbors", text: "Banks +28 ATK per trigger and her chill splashes to nearby enemies." },
    7: { trait: "Every 4th shot freezes", text: "Banks +36 ATK per trigger and every 4th shot freezes non-boss enemies for 1.2s." },
  },
  "t-sylvara-thorn": {
    1: { trait: "Corruption +36% dmg taken", text: "Massive Corruption (+24% + 12% per ★). Rolls Acid (toxic pools) or Neurotoxin (slow + crit amp)." },
    2: { trait: "Corruption +48%", text: "Corruption rises to +48%; Acid + Neurotoxin together trigger Blight Detonation." },
    3: { trait: "Corruption +60%", text: "Corruption reaches +60% and Venom DPS climbs." },
    5: { trait: "Venom +2 stacks per hit", text: "Each hit adds 2 Venom stacks from 4★ up; Corruption reaches +84%." },
    7: { trait: "Corruption +108%", text: "Corruption peaks at +108% damage taken from all allies." },
  },
  "kaelis-gearhart": {
    g1: { trait: "Solo Gear — base power", text: "Fires on her own. Link her orthogonally to other Kaelis to start a Gear chain." },
    g2: { trait: "+30% DMG from 1 link", text: "Each orthogonally linked Kaelis adds +30% damage; 2 connected Gears supercharge her Turbo Gear aura." },
    g34: { trait: "+60–90% DMG from links", text: "3–4 connected Gears: +30% damage per link, and 3+ linked Kaelis gain +15% attack speed (in-match Lv.3)." },
    g5: { trait: "+120% DMG from 4 links", text: "5+ connected Gears: +120% damage or more. At 7+ linked Gears she enters Chain Overdrive (+35% speed & damage)." },
  },
  "spark-link": {
    1: { trait: "Swap tiles + 3s haste", text: "Drag onto a same-★ ally to swap tiles and give a 3s +35% speed burst — snap Kaelis chains into place. Chain lightning." },
    2: { trait: "Repositions 2★ allies", text: "Swaps 2★ allies to fix formations without losing star rank." },
    3: { trait: "Repositions 3★ allies", text: "Swaps 3★ allies; chain lightning keeps bouncing between enemies." },
    5: { trait: "+22% crit chance", text: "Gains +22% crit chance at 5★+, and can reposition 5★ carries." },
    7: { trait: "Repositions 7★ carries", text: "+22% crit chance and swaps 7★ carries beside Lunessa or into Kaelis chains." },
  },
  "mintara-coil": {
    1: { trait: "+22 SP per passive tick", text: "Generates passive SP every ~9s (+22 × ★) and bursts SP on merge." },
    2: { trait: "+44 SP per passive tick", text: "Passive SP payout doubles to +44 per tick." },
    3: { trait: "+66 SP per passive tick", text: "Passive SP payout rises to +66 per tick." },
    5: { trait: "Ticks zap lead enemy", text: "+110 SP per tick, and every SP tick zaps the lead enemy with coil lightning." },
    7: { trait: "+154 SP per passive tick", text: "Massive +154 SP per tick plus stronger coil zaps on the lead enemy." },
  },
  "orbitra-vale": {
    1: { trait: "1 orbiting sphere", text: "1 orbiting sphere per ★ deals % current HP on contact, no matter how huge enemy HP climbs." },
    2: { trait: "2 orbiting spheres", text: "2 spheres orbit faster and hit up to 2 enemies per pulse." },
    3: { trait: "3 orbiting spheres", text: "3 spheres and faster orbit pulses (every ~0.57s)." },
    5: { trait: "5 orbiting spheres", text: "5 spheres hitting up to 5 enemies per pulse — strong boss shred." },
    7: { trait: "7 orbiting spheres", text: "7 spheres with the fastest pulses (every ~0.33s)." },
  },
  "t-kaelis-gearhart": {
    1: { trait: "Speed / Power Core roll", text: "Rolls Speed Core (+28% chain speed) or Power Core (+55% chain damage). +40% DMG per linked T-Kaelis." },
    2: { trait: "Core chain grows", text: "Links with other T-Kaelis for exponential chain scaling." },
    3: { trait: "3+ links: +22% speed", text: "3+ linked T-Kaelis gain +22% attack speed (in-match Lv.3)." },
    5: { trait: "Piercing Dual-Core beams", text: "5★+ T-Kaelis fire piercing Dual-Core rail beams through enemy lines." },
    7: { trait: "Max Dual-Core rail beams", text: "Rail beams at full star power; 5-target Prismatic beams with the Lv.5 upgrade." },
  },
  "aurelia-verdant": {
    1: { trait: "Auto-evolves +1★ in ~15s", text: "Auto-evolves +1★ into a random deck Champion after ~15s (faster at higher ★)." },
    2: { trait: "Evolves in ~14.3s, 14% +2★", text: "Growth timer shortens by 0.7s per star, and at 1★–3★ she has a 14% chance to jump +2★ at once." },
    3: { trait: "Evolves in ~13.6s, 14% +2★", text: "Faster growth with a 14% chance to jump +2★ at once." },
    5: { trait: "Evolves in ~12.2s", text: "Faster growth; at 5★+ adjacent allies evolve faster with her Lv.9 milestone." },
    7: { trait: "Fully evolved 7★", text: "Reaches her final 7★ form — maximum stats from auto-evolution." },
  },
  "lunessa-moon": {
    1: { trait: "Adjacent +24% speed, +11% crit", text: "Boosts adjacent allies' speed (+16% + 8% per ★) and crit (+8% + 3% per ★). Overdrive at 3/5/7 Lunessas." },
    2: { trait: "Adjacent +32% speed, +14% crit", text: "Adjacent aura grows to +32% speed and +14% crit." },
    3: { trait: "Adjacent +40% speed, +17% crit", text: "Adjacent aura grows to +40% speed and +17% crit." },
    5: { trait: "Adjacent +56% speed, +23% crit", text: "Adjacent aura grows to +56% speed and +23% crit." },
    7: { trait: "Adjacent +72% speed, +29% crit", text: "Maximum aura: +72% speed and +29% crit for neighbors — park 7★ carries beside her." },
  },
  "yinelle-harmony": {
    1: { trait: "Row +180% DMG / Col +150% SPD", text: "Completing a full row grants +180% DMG, a full column +150% SPD; both = Harmony beams." },
    2: { trait: "Harmony lines scale", text: "Stronger shots while working toward full rows and columns with Spark Link or Coin Sprite." },
    3: { trait: "Harmony lines scale", text: "Higher star power makes completed Harmony lines hit harder." },
    5: { trait: "Larger Harmony shots", text: "Projectiles grow larger; Harmony beams melt entire waves." },
    7: { trait: "Peak Harmony power", text: "Maximum star stats on top of full-row and full-column Harmony bonuses." },
  },
  "coin-sprite": {
    1: { trait: "+12 SP per passive tick", text: "Drag onto a same-★ ally for a safe +1★ (no RNG!) + 30 SP. Passive SP tick of +12 × ★." },
    2: { trait: "+24 SP per passive tick", text: "Passive SP doubles to +24 per tick (every ~7.5s)." },
    3: { trait: "+36 SP, faster tick", text: "Passive SP +36 per tick and the tick interval drops by 0.5s." },
    5: { trait: "+60 SP, faster tick", text: "Passive SP +60 per tick and the interval drops by 1.0s." },
    7: { trait: "+84 SP, fastest tick", text: "Passive SP +84 per tick with the fastest interval (−1.5s)." },
  },
  "t-aurelia-verdant": {
    1: { trait: "Evolves every ~11.5s", text: "Auto-evolves every ~11.5s, rolling Double-Jump (55% chance +2★) or Siphon (+1★ + instant SP burst)." },
    2: { trait: "Evolves every ~10.9s", text: "Growth timer shortens by 0.65s per star; Siphon burst grows with star (+50 + 25 × ★ SP)." },
    3: { trait: "Evolves every ~10.2s", text: "Faster evolution; Siphon grants about +125 SP per evolution." },
    5: { trait: "Evolves every ~8.9s", text: "Faster evolution; Siphon grants about +175 SP per evolution." },
    7: { trait: "+45 SP every 6s", text: "Fully evolved 7★ stops transforming and instead radiates +45 SP every 6s." },
  },
  "ravelle-nocturne": {
    1: { trait: "+5 permanent ATK per kill", text: "Permanently gains +5 flat ATK on every Ravelle kill, shared across all Ravelles." },
    2: { trait: "Kill stacks keep growing", text: "Permanent kill stacks keep raising every Ravelle's damage." },
    3: { trait: "Kill stacks keep growing", text: "Higher star damage stacks on top of permanent kill bonuses." },
    5: { trait: "Larger shadow projectiles", text: "Projectiles grow larger as kill stacks build." },
    7: { trait: "Executes below 15% HP", text: "Executes non-boss enemies under 15% HP and gains +45% crit damage." },
  },
  "iron-striker": {
    1: { trait: "2.0× Boss damage", text: "Drag onto ANY ally to swap Star levels! Heavy shells deal 2.0× damage to Bosses." },
    2: { trait: "2.25× Boss damage", text: "Boss multiplier rises to 2.25×." },
    3: { trait: "2.5× Boss damage", text: "Boss multiplier rises to 2.5×." },
    5: { trait: "Cracks Boss armor", text: "3.0× Boss damage and cracks Boss armor (+25% damage taken) for 4s." },
    7: { trait: "3.5× Boss damage", text: "3.5× Boss damage with armor crack — transfer 6★/7★ onto Kaelis or Solenne." },
  },
  "isolde-solace": {
    1: { trait: "Overcharge per SP spent", text: "Gains Overcharge ATK every time you spend SP, and multiplies total ATK including banked Frostling ATK." },
    2: { trait: "Overcharge scaling grows", text: "Each star adds more weight to her Overcharge and banked-ATK scaling." },
    3: { trait: "Overcharge scaling grows", text: "Stronger hits as SP spending stacks up over the match." },
    5: { trait: "Hits splash 50%", text: "Shots splash 50% damage to nearby enemies." },
    7: { trait: "Peak Overcharge carry", text: "Maximum star stats on her quadratic Frostling + Lunessa + SP scaling." },
  },
  "nyxara-blade": {
    1: { trait: "Merge triggers Assassin strike", text: "Merge triggers an Assassin strike: PvP −1★ enemy / Co-op +1★ partner / Solo 15% HP slice." },
    2: { trait: "Strikes from 2★ merges", text: "Merging 2★ Nyxaras triggers the Assassin strike at higher star power." },
    3: { trait: "Strikes from 3★ merges", text: "Merging 3★ Nyxaras triggers the strike; bleed with the Lv.3 upgrade." },
    5: { trait: "Larger assassin blades", text: "Projectiles grow larger and merge strikes hit harder." },
    7: { trait: "Peak Assassin power", text: "Maximum star stats on every strike and merge." },
  },
  "t-ravelle-nocturne": {
    1: { trait: "Reaper / Berserker roll", text: "+8 permanent DMG per kill. Rolls Reaper (executes non-bosses under 18% HP, 2× stacks) or Berserker (+speed & +crit per kill)." },
    2: { trait: "Kill stacks keep growing", text: "Permanent kill stacks raise all T-Ravelle damage." },
    3: { trait: "Kill stacks keep growing", text: "Higher star damage stacks on top of permanent kill bonuses." },
    5: { trait: "+55% crit damage", text: "Gains +55% crit damage at 5★+ and fires larger shadow projectiles." },
    7: { trait: "Peak Devour scaling", text: "Maximum star stats with +55% crit damage and full Reaper/Berserker scaling." },
  },
};

export const TRANSCENDENT_TIER_TEXT = {
  "t-solenne-pyra": "Transcends into Dual-Mode Solenne: rolls Flare (massive AoE solar rings) or Lance (+85% Boss beam) with Overdrive at 1/4/7 copies.",
  "t-sylvara-thorn": "Transcends into Dual-Mode Sylvara: Corruption +24% + 12%/★, rolling Acid Strain or Neurotoxin — together they trigger Blight Detonation.",
  "t-kaelis-gearhart": "Transcends into Dual-Core Kaelis: rolls Speed Core (+28% chain speed) or Power Core (+55% chain damage); 5★+ fires piercing rail beams.",
  "t-aurelia-verdant": "Transcends into Dual-Mode Aurelia: auto-evolves every ~11.5s rolling Double-Jump (55% +2★) or Siphon (+1★ + SP burst).",
  "t-ravelle-nocturne": "Transcends into Dual-Mode Ravelle: +8 DMG per kill, rolling Reaper (18% execute, 2× stacks) or Berserker (+speed & +crit per kill).",
};
