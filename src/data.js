// Starforge Defense — Game Data (20 Base Champions + 5 Separate Transcendent Cards, Deck Synergies, Boards, Commanders)

export const TRANSCENDENT_MODES = {
  "t-kaelis-gearhart": [
    { id: "speed", name: "Speed Core", short: "SPD", icon: "⚡", color: "#22d3ee", desc: "Boosts attack speed of the entire linked Kaelis chain (+28% per Speed Core)." },
    { id: "power", name: "Power Core", short: "PWR", icon: "💥", color: "#facc15", desc: "Multiplies damage of the entire linked Kaelis chain (+55% per Power Core)." },
  ],
  "t-solenne-pyra": [
    { id: "flare", name: "Flare", short: "FLR", icon: "☀", color: "#fb923c", desc: "Massive AoE solar splash & burning solar rings when active (1/4/9 copies)." },
    { id: "lance", name: "Lance", short: "LNC", icon: "⚡", color: "#fef08a", desc: "Extreme single-target boss shred beam (+85% Boss DMG & hyper Heat ramp)." },
  ],
  "t-sylvara-thorn": [
    { id: "acid", name: "Acid Strain", short: "ACD", icon: "☣", color: "#a3e635", desc: "Spawns damaging toxic pools on enemy death that spread Venom." },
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
  // ==================== COMMON (5 STARTERS) ====================
  {
    id: "ember-scout",
    name: "Ember Scout",
    rarity: "common",
    faction: "Arcane",
    role: "Carry",
    transcendent: false,
    color: "#ff6b35",
    baseDamage: 24,
    fireRate: 1.45,
    summary: "Rapid fire shots that apply Burn. 3★ adds splash, 5★ splashes Burn, 7★ fires twin solar beams.",
    starNotes: "More shots/sec per star • 3★ small splash • 5★ Burn splash • 7★ twin solar beams + burning ground.",
    perks: [
      "Lv.1: Rapid fire bolts ignite targets (Burn DoT)",
      "Lv.2: +25% Burn DPS & +15% base damage",
      "Lv.3: Splash radius +25% on 3★+ hits",
      "Lv.4: Burn lasts 1.5s longer & stacks harder",
      "Lv.5: Solar Flare — every 5th shot bursts for 2.2× AoE damage",
    ],
  },
  {
    id: "frostling",
    name: "Frostling",
    rarity: "common",
    faction: "Nature",
    role: "Control",
    transcendent: false,
    color: "#56ccf2",
    baseDamage: 16,
    fireRate: 1.05,
    summary: "Chills front-line enemies to slow them down. 5★ AoE chill, 7★ periodic deep freeze.",
    starNotes: "Stronger slow % per star • 5★ AoE chill • 7★ deep-freezes lead enemy every 4 shots.",
    perks: [
      "Lv.1: Chills target, slowing movement by 22%+",
      "Lv.2: Slow duration +0.8s & +6% slow strength",
      "Lv.3: Chilled foes take +8% extra damage",
      "Lv.4: Chill splashes to nearby enemies on 3★+",
      "Lv.5: Permafrost — slows up to 55% and extends freezes",
    ],
  },
  {
    id: "spark-link",
    name: "Spark Link",
    rarity: "common",
    faction: "Tech",
    role: "Wave Clear",
    transcendent: false,
    color: "#ffd166",
    baseDamage: 22,
    fireRate: 1.15,
    summary: "Chain lightning arcs across nearby enemies. +1 bounce per star (1★=2 hits → 7★=8 hits).",
    starNotes: "+1 chain bounce per star (2 → 8 targets) • 5★/7★ gain +20% crit chance.",
    perks: [
      "Lv.1: Lightning chains to star+1 enemies",
      "Lv.2: Chain falloff reduced (85% damage per bounce)",
      "Lv.3: +18% base damage & wider chain range",
      "Lv.4: +1 bonus bounce on every cast",
      "Lv.5: Overvolt — chains have +25% crit for 1.8× damage",
    ],
  },
  {
    id: "coin-sprite",
    name: "Coin Sprite",
    rarity: "common",
    faction: "Order",
    role: "Economy",
    transcendent: false,
    color: "#f5b942",
    baseDamage: 10,
    fireRate: 0.75,
    summary: "Generates steady bonus SP on a timer. Payout multiplies with star rank.",
    starNotes: "Payout scales with star rank • 3★/5★/7★ shorten SP timer.",
    perks: [
      "Lv.1: Generates bonus SP every 7.5s",
      "Lv.2: +30% SP payout per tick",
      "Lv.3: Timer 10% faster",
      "Lv.4: +55% SP payout per tick",
      "Lv.5: Golden Windfall — 20% chance for a 2× SP jackpot",
    ],
  },
  {
    id: "iron-striker",
    name: "Iron Striker",
    rarity: "common",
    faction: "Chaos",
    role: "Boss Buster",
    transcendent: false,
    color: "#e07a5f",
    baseDamage: 46,
    fireRate: 0.62,
    summary: "Slow, heavy cannon shells with massive bonus damage vs bosses & mini-bosses.",
    starNotes: "Higher boss multiplier per star • 5★/7★ crack armor (+25% team damage taken).",
    perks: [
      "Lv.1: Deals 2.0× damage to Bosses & Mini-Bosses",
      "Lv.2: +22% base damage",
      "Lv.3: Boss multiplier rises to 2.5×",
      "Lv.4: Heavy shells deal 15% splash shockwave",
      "Lv.5: Siege Breaker — Cracked armor boosts all damage by +35%",
    ],
  },

  // ==================== RARE (5 SYNERGY BUILDERS) ====================
  {
    id: "kaelis-gearhart",
    name: "Kaelis Gearhart",
    rarity: "rare",
    faction: "Tech",
    role: "Linked Carry",
    transcendent: false,
    transcendentId: "t-kaelis-gearhart",
    color: "#38bdf8",
    baseDamage: 26,
    fireRate: 1.2,
    summary: "Gains huge bonus damage for every orthogonally linked Kaelis. Max to Lv.10 to unlock Transcendent Kaelis!",
    starNotes: "Bigger link bonus + faster fire per star • 7★ fires piercing rail beams across 4 targets.",
    perks: [
      "Lv.1: +28% damage per orthogonally linked Kaelis",
      "Lv.2: Link bonus rises to +36% per linked unit",
      "Lv.3: +12% attack speed when linked with 3+ Kaelis",
      "Lv.4: Link bonus rises to +46% per linked unit",
      "Lv.5: Rail Overdrive — linked chains gain +20% crit & pierce",
    ],
  },
  {
    id: "sylvara-thorn",
    name: "Sylvara Thorn",
    rarity: "rare",
    faction: "Nature",
    role: "Venom Carry",
    transcendent: false,
    transcendentId: "t-sylvara-thorn",
    color: "#4ade80",
    baseDamage: 22,
    fireRate: 1.35,
    summary: "Stacks armor-shredding Venom on hit. Max to Lv.10 to unlock Transcendent Sylvara!",
    starNotes: "More Venom stacks & higher cap per star • 7★ spreads Venom on death & bursts acid at 5 stacks.",
    perks: [
      "Lv.1: Applies Venom (-4% armor & poison DoT per stack)",
      "Lv.2: +30% Venom poison DPS",
      "Lv.3: Max Venom stacks increased by +3",
      "Lv.4: Armor shred scales to -6% per stack",
      "Lv.5: Toxic Bloom — 5+ stacks deal bonus % HP acid damage",
    ],
  },
  {
    id: "brinelle-frost",
    name: "Brinelle Frost",
    rarity: "rare",
    faction: "Nature",
    role: "Freeze Control",
    transcendent: false,
    color: "#7dd3fc",
    baseDamage: 26,
    fireRate: 0.98,
    summary: "Freezes enemies solid and boosts shatter damage. 5★/7★ fire piercing ice lances.",
    starNotes: "Higher freeze chance + shatter multiplier per star • 5★/7★ piercing ice lance shatters clusters.",
    perks: [
      "Lv.1: 18%+ freeze chance; frozen foes take +35% shatter damage",
      "Lv.2: +8% freeze chance & +0.3s freeze duration",
      "Lv.3: Shatter bonus rises to +55%",
      "Lv.4: Frozen deaths burst ice shards in an AoE",
      "Lv.5: Absolute Zero — piercing lances guarantee frostbite",
    ],
  },
  {
    id: "petalia-lume",
    name: "Petalia Lume",
    rarity: "rare",
    faction: "Nature",
    role: "Aura Support",
    transcendent: false,
    color: "#a3e635",
    baseDamage: 14,
    fireRate: 0.9,
    summary: "Boosts attack speed of adjacent Champions. 5★ adds crit buff; 7★ expands to diagonal tiles.",
    starNotes: "Aura speed % scales per star • 5★ adds +12% crit • 7★ buffs diagonal neighbors too!",
    perks: [
      "Lv.1: Adjacent allies gain +14% (+5%/star) attack speed",
      "Lv.2: Aura speed +6% stronger",
      "Lv.3: Aura grants +10% bonus damage",
      "Lv.4: Aura speed +10% stronger",
      "Lv.5: Solar Blossom — aura adds +15% crit chance to allies",
    ],
  },
  {
    id: "mintara-coil",
    name: "Mintara Coil",
    rarity: "rare",
    faction: "Tech",
    role: "Burst Economy",
    transcendent: false,
    color: "#2dd4bf",
    baseDamage: 18,
    fireRate: 0.85,
    summary: "Charges up and releases big SP bursts scaled by star rank. 5★/7★ zap enemies on payout.",
    starNotes: "Larger SP bursts per star • 5★/7★ fire high-voltage AoE zap on every SP burst.",
    perks: [
      "Lv.1: Charges every 9s for a large SP burst",
      "Lv.2: +30% SP burst size",
      "Lv.3: Charge cycle 12% faster",
      "Lv.4: Zap damage doubled & hits 3 targets",
      "Lv.5: Capacitor Surge — bursts grant +15% board speed for 2s",
    ],
  },

  // ==================== LEGENDARY (10 BUILD-AROUNDS) ====================
  {
    id: "solenne-pyra",
    name: "Solenne Pyra",
    rarity: "legendary",
    faction: "Arcane",
    role: "Solar Carry",
    transcendent: false,
    transcendentId: "t-solenne-pyra",
    color: "#fb923c",
    baseDamage: 30,
    fireRate: 1.25,
    summary: "Ramps Heat on the same target. Activates Solar Overdrive (splash + 2.1× speed) at EXACTLY 1, 4, or 9 copies!",
    starNotes: "Faster Heat ramp & wider splash per star • Max to Lv.10 to unlock Transcendent Solenne!",
    perks: [
      "Lv.1: Active at 1, 4, or 9 copies: +110% speed & solar splash",
      "Lv.2: Heat ramp +35% faster on same target",
      "Lv.3: Splash radius +30% when active",
      "Lv.4: Max Heat bonus damage rises to +240%",
      "Lv.5: Supernova — active hits ignite blinding solar flares",
    ],
  },
  {
    id: "aurelia-verdant",
    name: "Aurelia Verdant",
    rarity: "legendary",
    faction: "Order",
    role: "Merge Engine",
    transcendent: false,
    transcendentId: "t-aurelia-verdant",
    color: "#34d399",
    baseDamage: 14,
    fireRate: 0.85,
    summary: "Automatically upgrades +1★ into a random deck Champion every 15s! Max to Lv.10 to unlock Transcendent Aurelia!",
    starNotes: "Higher stars jump faster • 7★ refunds 180 SP on merge!",
    perks: [
      "Lv.1: Auto-upgrades +1★ into a random deck unit every 15s",
      "Lv.2: Growth timer 1.2s faster",
      "Lv.3: Growth timer 2.4s faster",
      "Lv.4: Grants +25 SP each time Aurelia evolves",
      "Lv.5: Verdant Ascension — 30% chance to jump +2★ at 1★–4★",
    ],
  },
  {
    id: "ravelle-nocturne",
    name: "Ravelle Nocturne",
    rarity: "legendary",
    faction: "Chaos",
    role: "Infinite Carry",
    transcendent: false,
    transcendentId: "t-ravelle-nocturne",
    color: "#c084fc",
    baseDamage: 28,
    fireRate: 1.3,
    summary: "Permanently gains damage on every kill! Max to Lv.10 to unlock Transcendent Ravelle!",
    starNotes: "Faster fire & bigger kill gain per star • 7★ executes non-bosses <15% HP!",
    perks: [
      "Lv.1: Permanently gains +5 base damage on every kill",
      "Lv.2: Kill damage gain rises to +8",
      "Lv.3: +15% attack speed",
      "Lv.4: Kill damage gain rises to +12 & +15% crit chance",
      "Lv.5: Eclipse Harvest — kills burst shadow nova around target",
    ],
  },
  {
    id: "mimelle-jinx",
    name: "Mimelle Jinx",
    rarity: "legendary",
    faction: "Arcane",
    role: "Wildcard Copier",
    transcendent: false,
    color: "#f472b6",
    baseDamage: 18,
    fireRate: 1.0,
    summary: "Drag onto ANY same-star Champion to transform into an exact copy of her! 5★/7★ grant a speed burst.",
    starNotes: "Copies any matching-star unit • 5★/7★ give copied unit +45% attack speed for 6s.",
    perks: [
      "Lv.1: Drag onto any same-star ally to copy it",
      "Lv.2: Copied unit gains +25% attack speed for 4s",
      "Lv.3: Copying refunds 20 SP",
      "Lv.4: Copied unit gains +40% attack speed for 6s",
      "Lv.5: Mirror Trick — copying refunds 45 SP & boosts damage",
    ],
  },
  {
    id: "cassia-combo",
    name: "Cassia Combo",
    rarity: "legendary",
    faction: "Arcane",
    role: "Merge Scaling",
    transcendent: false,
    color: "#fb7185",
    baseDamage: 20,
    fireRate: 1.15,
    summary: "Merging two Cassias adds +1 permanent Combo stack to ALL Cassias for infinite late-game DPS.",
    starNotes: "Higher-star Cassias multiply each Combo stack harder and attack faster.",
    perks: [
      "Lv.1: Each Cassia merge adds +1 global Combo stack",
      "Lv.2: Combo damage multiplier +25% stronger",
      "Lv.3: At 10+ Combo, shots splash in a small AoE",
      "Lv.4: Combo damage multiplier +50% stronger",
      "Lv.5: Infinite Chain — +15% crit & bonus hit at 15+ Combo",
    ],
  },
  {
    id: "lunessa-moon",
    name: "Lunessa Moon",
    rarity: "legendary",
    faction: "Order",
    role: "Overdrive Aura",
    transcendent: false,
    color: "#818cf8",
    baseDamage: 16,
    fireRate: 0.95,
    summary: "Buffs adjacent speed & crit. Enters Lunar Overdrive at EXACTLY 3, 5, or 7 copies on your board!",
    starNotes: "Massive speed & crit % per star • 3/5/7 copies unlock Lunar Overdrive!",
    perks: [
      "Lv.1: Adjacent allies gain speed & crit; Overdrive at 3, 5, or 7 copies",
      "Lv.2: +8% adjacent speed & +5% crit",
      "Lv.3: Overdrive adds +20% bonus damage",
      "Lv.4: +15% adjacent speed & +10% crit",
      "Lv.5: Blood Moon — Overdrive turns neighbors into rapid-fire turrets",
    ],
  },
  {
    id: "yinelle-harmony",
    name: "Yinelle Harmony",
    rarity: "legendary",
    faction: "Order",
    role: "Alignment Carry",
    transcendent: false,
    color: "#e2e8f0",
    baseDamage: 24,
    fireRate: 1.1,
    summary: "Full horizontal row = +180% damage; full vertical column = +150% speed; BOTH = Harmony Overdrive!",
    starNotes: "Star rank multiplies Harmony DPS exponentially when row & column align.",
    perks: [
      "Lv.1: Full Row = Huge DMG • Full Col = Huge SPD • Both = Harmony",
      "Lv.2: +20% base damage & Harmony bonus",
      "Lv.3: Harmony bolts pierce and gain +15% crit",
      "Lv.4: +45% Harmony bonus",
      "Lv.5: Perfect Balance — Harmony fires continuous prismatic beams",
    ],
  },
  {
    id: "orbitra-vale",
    name: "Orbitra Vale",
    rarity: "legendary",
    faction: "Tech",
    role: "HP% Shredder",
    transcendent: false,
    color: "#22d3ee",
    baseDamage: 20,
    fireRate: 1.0,
    summary: "Orbiting energy spheres shred % of current enemy HP! Adds +1 spinning orb per star (1★=1 → 7★=7 orbs).",
    starNotes: "1★=1 orb up to 7★=7 fast-spinning orbs dealing % current HP damage.",
    perks: [
      "Lv.1: Orbs deal 2.5% of target's current HP per pulse",
      "Lv.2: Orb HP% rises to 3.4% & spin faster",
      "Lv.3: Wider orbital reach along the track",
      "Lv.4: Orb HP% rises to 4.5%",
      "Lv.5: Gravity Well — orbs briefly slow enemies they shred",
    ],
  },
  {
    id: "isolde-solace",
    name: "Isolde Solace",
    rarity: "legendary",
    faction: "Chaos",
    role: "Spacing Carry",
    transcendent: false,
    color: "#f43f5e",
    baseDamage: 32,
    fireRate: 1.15,
    summary: "Gains massive damage & crit for every EMPTY tile touching her! 5★/7★ fire piercing void lances.",
    starNotes: "Bigger empty-tile multiplier per star • 5★/7★ add piercing lane lances.",
    perks: [
      "Lv.1: +42% damage & +8% crit per empty orthogonal tile",
      "Lv.2: Empty-tile damage rises to +55%",
      "Lv.3: +15% attack speed",
      "Lv.4: Empty-tile damage rises to +70% & +12% crit",
      "Lv.5: Solitary Execution — 4 empty neighbors = 2.5× crit damage",
    ],
  },
  {
    id: "nyxara-blade",
    name: "Nyxara Blade",
    rarity: "legendary",
    faction: "Chaos",
    role: "Merge Support",
    transcendent: false,
    color: "#a855f7",
    baseDamage: 24,
    fireRate: 1.2,
    summary: "On merge: slashes all active enemies (-15% HP) AND upgrades a random ally on your board by +1★!",
    starNotes: "Higher-star merges hit harder • 5★+ merge boosts TWO random allies by +1★!",
    perks: [
      "Lv.1: On merge, slashes wave HP & upgrades 1 random ally +1★",
      "Lv.2: Wave HP slash rises to 20% & slows enemies",
      "Lv.3: Nyxara attacks apply Bleed DoT",
      "Lv.4: 35% chance for any merge to boost 2 allies",
      "Lv.5: Shadow Contract — merge also refunds 60 SP",
    ],
  },

  // ==================== TRANSCENDENT (5 SEPARATE RD2-STYLE CARDS) ====================
  {
    id: "t-kaelis-gearhart",
    name: "Transcendent Kaelis",
    rarity: "transcendent",
    faction: "Tech",
    role: "Dual-Core Linked Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "kaelis-gearhart",
    color: "#38bdf8",
    baseDamage: 38,
    fireRate: 1.32,
    summary: "Separate Transcendent card (requires Kaelis Lv.10). Every 1★–7★ summon/merge rolls Speed Core (chain haste) or Power Core (chain DMG)!",
    starNotes: "Supercharged linked scaling across 1★–7★ • Speed Core (+28% chain speed) vs Power Core (+55% chain DMG) • 5★+ fires piercing rail beams!",
    perks: [
      "Lv.1: +38% DMG per linked Kaelis + random Speed/Power Core on every copy",
      "Lv.2: Link bonus rises to +48% & Core bonuses +15% stronger",
      "Lv.3: Linked chains of 3+ gain +20% attack speed",
      "Lv.4: Link bonus rises to +62% per linked Kaelis",
      "Lv.5: Hyper-Rail — 5★+ fires 5-target piercing rail beams with +25% crit",
    ],
  },
  {
    id: "t-solenne-pyra",
    name: "Transcendent Solenne",
    rarity: "transcendent",
    faction: "Arcane",
    role: "Dual-Mode Solar Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "solenne-pyra",
    color: "#fb923c",
    baseDamage: 42,
    fireRate: 1.35,
    summary: "Separate Transcendent card (requires Solenne Lv.10). At 1/4/9 activation, each copy ignites as Flare (huge AoE splash) or Lance (boss shred)!",
    starNotes: "Higher Heat DMG across 1★–7★ • Flare (massive solar splash) vs Lance (+85% Boss DMG hyper beam)!",
    perks: [
      "Lv.1: Active at 1/4/9 copies: 2.3× speed + random Flare or Lance ignition",
      "Lv.2: Heat ramps +45% faster & cap rises to 16",
      "Lv.3: Flare splash +35% wider • Lance boss shred +25% higher",
      "Lv.4: Max Heat bonus damage rises to +310%",
      "Lv.5: Eclipse Nova — Flare leaves solar rings & Lance crits pierce armor",
    ],
  },
  {
    id: "t-sylvara-thorn",
    name: "Transcendent Sylvara",
    rarity: "transcendent",
    faction: "Nature",
    role: "Dual-Strain Venom Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "sylvara-thorn",
    color: "#4ade80",
    baseDamage: 32,
    fireRate: 1.45,
    summary: "Separate Transcendent card (requires Sylvara Lv.10). Rolls Acid Strain (death pools) or Neurotoxin (slow + crit amp). Both trigger Blight Detonation!",
    starNotes: "Stronger Venom shred across 1★–7★ • Acid + Neurotoxin on the same enemy triggers a massive Blight Detonation burst!",
    perks: [
      "Lv.1: Applies -6% armor Venom + rolls Acid or Neurotoxin Strain",
      "Lv.2: +35% Venom DPS & Blight Detonation +30% stronger",
      "Lv.3: Max Venom stacks +4 & death pools last longer",
      "Lv.4: Armor shred scales to -8% per stack",
      "Lv.5: Sovereign Plague — Blight Detonations deal % max HP AoE burst",
    ],
  },
  {
    id: "t-aurelia-verdant",
    name: "Transcendent Aurelia",
    rarity: "transcendent",
    faction: "Order",
    role: "Dual-Mode Merge Engine",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "aurelia-verdant",
    color: "#34d399",
    baseDamage: 22,
    fireRate: 1.0,
    summary: "Separate Transcendent card (requires Aurelia Lv.10). Faster auto star-jump rolling Double-Jump (+2★) or Siphon (+SP). Even 7★ radiates SP!",
    starNotes: "Faster star-jumps across 1★–7★ • Double-Jump (55% +2★) vs Siphon (instant SP burst) • 7★ radiates +45 SP every 6s!",
    perks: [
      "Lv.1: Auto-evolves every 11.5s, rolling Double-Jump or Siphon mode",
      "Lv.2: Growth timer 1.2s faster & Siphon SP +25%",
      "Lv.3: Growth timer 2.2s faster & 7★ passive SP +35%",
      "Lv.4: Double-Jump chance rises to 70% at 1★–5★",
      "Lv.5: Astral Overflow — every evolution boosts a random ally's speed!",
    ],
  },
  {
    id: "t-ravelle-nocturne",
    name: "Transcendent Ravelle",
    rarity: "transcendent",
    faction: "Chaos",
    role: "Dual-Mode Infinite Carry",
    transcendent: true,
    isTranscendentCard: true,
    baseId: "ravelle-nocturne",
    color: "#c084fc",
    baseDamage: 38,
    fireRate: 1.42,
    summary: "Separate Transcendent card (requires Ravelle Lv.10). Rolls Reaper (executes <18% HP for 2× stacks) or Berserker (stacking speed + crit per kill)!",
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

export function getChampionSprite(id, star = 1) {
  const champ = CHAMPION_MAP[id];
  if (!champ) return "";
  if (champ.isTranscendentCard) return `assets/champions/${champ.baseId}_sT.jpg`;
  if (star >= 6) return `assets/champions/${id}_s7.jpg`;
  if (star >= 4) return `assets/champions/${id}_s5.jpg`;
  if (star >= 2) return `assets/champions/${id}_s3.jpg`;
  return `assets/champions/${id}_s1.jpg`;
}

export function getCounterpartId(id) {
  const c = CHAMPION_MAP[id];
  if (!c) return null;
  if (c.isTranscendentCard) return c.baseId;
  if (c.transcendentId) return c.transcendentId;
  return null;
}

// ==================== CROSS-CHAMPION DECK SYNERGIES ====================
const FIRE_IDS = ["ember-scout", "solenne-pyra", "t-solenne-pyra"];
const ICE_IDS = ["frostling", "brinelle-frost"];
const VENOM_IDS = ["sylvara-thorn", "t-sylvara-thorn"];
const KAELIS_ORBITRA_IDS = ["kaelis-gearhart", "t-kaelis-gearhart", "orbitra-vale"];
const AURA_IDS = ["lunessa-moon", "petalia-lume"];
const CARRY_IDS = [
  "ember-scout", "kaelis-gearhart", "t-kaelis-gearhart", "sylvara-thorn", "t-sylvara-thorn",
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
    shortDesc: "Venom + Freeze = +40% shred & shatter burst!",
    desc: "Venom (Sylvara / T-Sylvara) + Ice (Brinelle / Frostling): Venom stacks + Freeze amplify armor shred by +40% and deal bonus shatter damage!",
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
    desc: "Aura Support (Lunessa / Petalia) + any Carry: Adjacent aura tethers gain +15% extra speed & crit amplification and pulse brighter on the board!",
    groups: [AURA_IDS, CARRY_IDS],
  },
  {
    id: "merge-cascade",
    name: "Merge Cascade",
    icon: "🔄💎",
    color: "#34d399",
    shortDesc: "Merges grant +20 SP & charge Cassia/Mintara!",
    desc: "Aurelia / T-Aurelia + Mimelle + Cassia or Mintara: Every merge grants +20 bonus SP and accelerates Cassia Combo / Mintara Coil bursts!",
    groups: [GROWTH_IDS, ["mimelle-jinx"], ["cassia-combo", "mintara-coil"]],
  },
  {
    id: "alignment-engine",
    name: "Alignment Engine",
    icon: "☯️✨",
    color: "#e2e8f0",
    shortDesc: "Yinelle aligned rows/cols deal +20% DMG!",
    desc: "Yinelle Harmony + Mimelle or Aurelia: +20% Harmony damage bonus whenever Yinelle's row or column aligns!",
    groups: [["yinelle-harmony"], ["mimelle-jinx", ...GROWTH_IDS]],
  },
  {
    id: "blight-execution",
    name: "Blight Execution",
    icon: "💀☣️",
    color: "#f43f5e",
    shortDesc: "3+ Venom stacks boost Ravelle execute +5%!",
    desc: "Sylvara / T-Sylvara + Ravelle / T-Ravelle: Enemies with 3+ Venom stacks trigger Ravelle's execute threshold +5% earlier!",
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
        // Skip counterpart of self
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
    name: "Starter 5 (All Common)",
    desc: "Balanced Day-1 squad: Thermal Shock (Ember + Frost), Chain Lightning, SP Economy, and Boss Buster.",
    champions: ["ember-scout", "frostling", "spark-link", "coin-sprite", "iron-striker"],
    board: "apex-furnace",
    commander: "alchemist",
  },
  {
    id: "transcendent-overdrive",
    name: "✦ Transcendent Overdrive",
    desc: "Test the RD2-style Transcendents immediately: Dual-Core T-Kaelis, Flare/Lance T-Solenne, T-Aurelia, Lunessa Aura Overdrive & Mimelle!",
    champions: ["t-kaelis-gearhart", "t-solenne-pyra", "t-aurelia-verdant", "lunessa-moon", "mimelle-jinx"],
    board: "weighted-deck",
    commander: "overcharger",
  },
  {
    id: "solenne-cascade",
    name: "Solenne Merge Cascade",
    desc: "Triggers Merge Cascade (+20 SP/merge): Aurelia + Mimelle + Cassia + Mintara powering 4/9 Solennes.",
    champions: ["solenne-pyra", "aurelia-verdant", "mimelle-jinx", "cassia-combo", "mintara-coil"],
    board: "tactical-forge",
    commander: "downgrader",
  },
  {
    id: "kaelis-aura",
    name: "Kaelis Linked Aura",
    desc: "Chain Kaelis tiles & Yinelle alignments inside Lunessa + Petalia Aura Overdrive.",
    champions: ["kaelis-gearhart", "lunessa-moon", "petalia-lume", "brinelle-frost", "yinelle-harmony"],
    board: "quantum-core",
    commander: "shatter",
  },
  {
    id: "chaos-shred",
    name: "Chaos Blight Shred",
    desc: "Blight Execution (T-Sylvara + T-Ravelle) + Toxic Shatter (Brinelle) + Orbitra %HP orbs + Nyxara!",
    champions: ["t-ravelle-nocturne", "t-sylvara-thorn", "brinelle-frost", "orbitra-vale", "nyxara-blade"],
    board: "overclock-grid",
    commander: "overcharger",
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
    id: "alchemist",
    name: "Alchemist",
    icon: "🧪",
    cooldown: 32,
    needsTile: false,
    desc: "Instant +200 SP burst + 10s of double SP from enemy kills.",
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
    id: "broker",
    name: "Broker",
    icon: "💎",
    cooldown: 28,
    needsTile: false,
    desc: "Halve the SP cost of your next 3 summons.",
  },
  {
    id: "overcharger",
    name: "Overcharger",
    icon: "🚀",
    cooldown: 26,
    needsTile: false,
    desc: "+60% attack speed across your entire board for 8s.",
  },
];

export const MODES = [
  {
    id: "blitz",
    name: "Quick Blitz",
    subtitle: "Solo 10 Waves • Bosses at 5 & 10",
    maxWaves: 10,
  },
  {
    id: "endless",
    name: "Endless Marathon",
    subtitle: "Solo Infinite • Boss every 5 Waves",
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
    desc: "Nyxara + Brinelle + Mimelle + Mintara + Aurelia. Feeds you +1★ boosts & freezes the shared lane!",
    champions: ["nyxara-blade", "brinelle-frost", "mimelle-jinx", "mintara-coil", "aurelia-verdant"],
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
    name: "Solar Assassin AI",
    champions: ["solenne-pyra", "nyxara-blade", "aurelia-verdant", "mimelle-jinx", "mintara-coil"],
    board: "tactical-forge",
    commander: "overcharger",
  },
  {
    name: "Kaelis Frost AI",
    champions: ["kaelis-gearhart", "lunessa-moon", "brinelle-frost", "aurelia-verdant", "mintara-coil"],
    board: "overclock-grid",
    commander: "tidebreaker",
  },
  {
    name: "Chaos Venom AI",
    champions: ["ravelle-nocturne", "sylvara-thorn", "nyxara-blade", "mimelle-jinx", "coin-sprite"],
    board: "apex-furnace",
    commander: "alchemist",
  },
];

export const SP_UPGRADE_COSTS = [100, 200, 400, 700];

export const BOSS_TYPES = [
  {
    id: "chaos-knight",
    name: "Chaos Knight",
    color: "#f43f5e",
    abilityDesc: "Shuffles your board positions every 7s!",
    abilityInterval: 7.0,
  },
  {
    id: "star-eater",
    name: "Star Eater",
    color: "#a855f7",
    abilityDesc: "Downgrades 1 random unit by 1★ every 8s!",
    abilityInterval: 8.0,
  },
  {
    id: "solar-warden",
    name: "Solar Warden",
    color: "#f59e0b",
    abilityDesc: "Raises an energy shield every 6.5s!",
    abilityInterval: 6.5,
  },
];
