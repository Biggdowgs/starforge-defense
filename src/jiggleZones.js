// Starforge Defense v0.5.16 — Per-Outfit-Photo Anatomical Soft-Body Jiggle Zones
// Every individual portrait (all 85 _s1, _s3, _s5, _s7, and _sT JPGs at 240x460)
// has its own measured bust (left & right), face-guard, hair, and hip coordinates
// in true source-image UV space (u: 0..1 left->right, v: 0..1 top->bottom).
// Radii (r) are in horizontal portrait-width units (aspect-corrected in shader so
// every zone is a true circle in pixel space and never bleeds into arms, armpits,
// shoulders, or face).

export const DEFAULT_JIGGLE_ZONE = {
  bust: {
    left:  { x: 0.370, y: 0.415, r: 0.075 },
    right: { x: 0.550, y: 0.415, r: 0.075 },
    weight: 1.15,
    stiffness: 46,
    damping: 4.6,
  },
  hair: [
    { x: 0.28, y: 0.20, r: 0.13, weight: 0.90 },
    { x: 0.72, y: 0.20, r: 0.13, weight: 0.90 },
  ],
  hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.26 },
  face: { x: 0.50, y: 0.19, rx: 0.14, ry: 0.10 },
};

// Base champion physics profiles (hair, hips, spring feel)
const CHAMP_PROFILES = {
  "aurelia-verdant": { weight: 1.18, stiffness: 46, damping: 4.6, hair: [{ x: 0.28, y: 0.20, r: 0.14, weight: 1.00 }, { x: 0.74, y: 0.22, r: 0.13, weight: 0.95 }], hips: { x: 0.50, y: 0.76, r: 0.16, weight: 0.26 } },
  "brinelle-frost":  { weight: 1.18, stiffness: 47, damping: 4.7, hair: [{ x: 0.26, y: 0.22, r: 0.14, weight: 1.05 }, { x: 0.74, y: 0.22, r: 0.14, weight: 1.00 }], hips: { x: 0.48, y: 0.75, r: 0.16, weight: 0.26 } },
  "cassia-combo":    { weight: 1.16, stiffness: 50, damping: 4.8, hair: [{ x: 0.26, y: 0.16, r: 0.15, weight: 1.15 }, { x: 0.74, y: 0.20, r: 0.12, weight: 0.85 }], hips: { x: 0.50, y: 0.76, r: 0.16, weight: 0.26 } },
  "coin-sprite":     { weight: 1.22, stiffness: 44, damping: 4.5, hair: [{ x: 0.28, y: 0.22, r: 0.14, weight: 1.00 }, { x: 0.74, y: 0.22, r: 0.14, weight: 1.00 }], hips: { x: 0.52, y: 0.75, r: 0.16, weight: 0.28 } },
  "ember-scout":     { weight: 1.16, stiffness: 49, damping: 4.7, hair: [{ x: 0.28, y: 0.14, r: 0.13, weight: 0.95 }, { x: 0.72, y: 0.14, r: 0.13, weight: 0.95 }], hips: { x: 0.50, y: 0.78, r: 0.16, weight: 0.24 } },
  "frostling":       { weight: 1.20, stiffness: 45, damping: 4.5, hair: [{ x: 0.22, y: 0.15, r: 0.15, weight: 1.15 }, { x: 0.78, y: 0.15, r: 0.15, weight: 1.15 }], hips: { x: 0.48, y: 0.76, r: 0.16, weight: 0.26 } },
  "iron-striker":    { weight: 1.16, stiffness: 50, damping: 4.8, hair: [{ x: 0.30, y: 0.16, r: 0.12, weight: 0.85 }, { x: 0.70, y: 0.16, r: 0.12, weight: 0.85 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.26 } },
  "isolde-solace":   { weight: 1.20, stiffness: 45, damping: 4.6, hair: [{ x: 0.24, y: 0.24, r: 0.15, weight: 1.15 }, { x: 0.74, y: 0.24, r: 0.14, weight: 1.05 }], hips: { x: 0.48, y: 0.75, r: 0.16, weight: 0.26 } },
  "kaelis-gearhart": { weight: 1.20, stiffness: 46, damping: 4.6, hair: [{ x: 0.28, y: 0.20, r: 0.13, weight: 0.95 }, { x: 0.72, y: 0.20, r: 0.13, weight: 0.95 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 } },
  "lunessa-moon":    { weight: 1.20, stiffness: 46, damping: 4.6, hair: [{ x: 0.26, y: 0.24, r: 0.14, weight: 1.10 }, { x: 0.74, y: 0.24, r: 0.14, weight: 1.05 }], hips: { x: 0.48, y: 0.75, r: 0.16, weight: 0.26 } },
  "mimelle-jinx":    { weight: 1.26, stiffness: 42, damping: 4.3, hair: [{ x: 0.22, y: 0.18, r: 0.16, weight: 1.20 }, { x: 0.78, y: 0.18, r: 0.16, weight: 1.20 }], hips: { x: 0.50, y: 0.76, r: 0.16, weight: 0.28 } },
  "mintara-coil":    { weight: 1.22, stiffness: 44, damping: 4.5, hair: [{ x: 0.28, y: 0.17, r: 0.13, weight: 0.95 }, { x: 0.72, y: 0.17, r: 0.13, weight: 0.95 }], hips: { x: 0.48, y: 0.76, r: 0.16, weight: 0.28 } },
  "nyxara-blade":    { weight: 1.14, stiffness: 50, damping: 4.8, hair: [{ x: 0.26, y: 0.19, r: 0.12, weight: 0.85 }, { x: 0.68, y: 0.18, r: 0.12, weight: 0.80 }], hips: { x: 0.52, y: 0.74, r: 0.16, weight: 0.26 } },
  "orbitra-vale":    { weight: 1.20, stiffness: 45, damping: 4.5, hair: [{ x: 0.28, y: 0.20, r: 0.14, weight: 1.05 }, { x: 0.72, y: 0.20, r: 0.14, weight: 1.00 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.26 } },
  "petalia-lume":    { weight: 1.24, stiffness: 43, damping: 4.4, hair: [{ x: 0.26, y: 0.22, r: 0.14, weight: 1.05 }, { x: 0.74, y: 0.22, r: 0.14, weight: 1.05 }], hips: { x: 0.50, y: 0.76, r: 0.16, weight: 0.28 } },
  "ravelle-nocturne":{ weight: 1.20, stiffness: 46, damping: 4.6, hair: [{ x: 0.28, y: 0.20, r: 0.13, weight: 0.90 }, { x: 0.70, y: 0.20, r: 0.13, weight: 0.88 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 } },
  "solenne-pyra":    { weight: 1.20, stiffness: 46, damping: 4.6, hair: [{ x: 0.26, y: 0.18, r: 0.15, weight: 1.10 }, { x: 0.74, y: 0.18, r: 0.14, weight: 1.00 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 } },
  "spark-link":      { weight: 1.18, stiffness: 47, damping: 4.6, hair: [{ x: 0.22, y: 0.16, r: 0.15, weight: 1.15 }, { x: 0.76, y: 0.16, r: 0.15, weight: 1.15 }], hips: { x: 0.50, y: 0.76, r: 0.16, weight: 0.26 } },
  "sylvara-thorn":   { weight: 1.22, stiffness: 45, damping: 4.5, hair: [{ x: 0.24, y: 0.26, r: 0.15, weight: 1.15 }, { x: 0.74, y: 0.26, r: 0.14, weight: 1.10 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 } },
  "yinelle-harmony": { weight: 1.22, stiffness: 44, damping: 4.5, hair: [{ x: 0.28, y: 0.17, r: 0.13, weight: 0.95 }, { x: 0.72, y: 0.17, r: 0.13, weight: 0.95 }], hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 } },
};

function makeZone(baseId, left, right, face, overrides = {}) {
  const prof = CHAMP_PROFILES[baseId] || CHAMP_PROFILES["kaelis-gearhart"];
  return {
    bust: {
      left:  { x: left[0],  y: left[1],  r: left[2] },
      right: { x: right[0], y: right[1], r: right[2] },
      weight: overrides.weight != null ? overrides.weight : prof.weight,
      stiffness: overrides.stiffness != null ? overrides.stiffness : prof.stiffness,
      damping: overrides.damping != null ? overrides.damping : prof.damping,
    },
    hair: overrides.hair || prof.hair,
    hips: overrides.hips || prof.hips,
    face: { x: face[0], y: face[1], rx: face[2] || 0.14, ry: face[3] || 0.10 },
  };
}

// Exact per-sprite zone table for ALL 85 portrait files (assets/champions/<key>.jpg)
export const SPRITE_JIGGLE_ZONES = {
  // ---- AURELIA VERDANT ----
  "aurelia-verdant_s1": makeZone("aurelia-verdant", [0.370, 0.415, 0.068], [0.530, 0.415, 0.068], [0.53, 0.19]),
  "aurelia-verdant_s3": makeZone("aurelia-verdant", [0.340, 0.405, 0.075], [0.520, 0.410, 0.078], [0.54, 0.19]),
  "aurelia-verdant_s5": makeZone("aurelia-verdant", [0.340, 0.410, 0.075], [0.505, 0.415, 0.075], [0.54, 0.19]),
  "aurelia-verdant_s7": makeZone("aurelia-verdant",  [0.495, 0.435, 0.075], [0.725, 0.440, 0.072], [0.53, 0.19], { hair: [{ x: 0.24, y: 0.28, r: 0.13, weight: 1.05 }, { x: 0.78, y: 0.24, r: 0.13, weight: 1.00 }] }),
  "aurelia-verdant_sT": makeZone("aurelia-verdant",  [0.390, 0.445, 0.078], [0.585, 0.445, 0.078], [0.50, 0.21], { weight: 1.24, hair: [{ x: 0.24, y: 0.28, r: 0.13, weight: 1.05 }, { x: 0.76, y: 0.28, r: 0.13, weight: 1.05 }] }),

  // ---- BRINELLE FROST ----
  "brinelle-frost_s1":  makeZone("brinelle-frost",  [0.340, 0.405, 0.072], [0.510, 0.405, 0.072], [0.48, 0.19]),
  "brinelle-frost_s3":  makeZone("brinelle-frost",  [0.350, 0.400, 0.075], [0.530, 0.400, 0.075], [0.49, 0.19]),
  "brinelle-frost_s5":  makeZone("brinelle-frost",  [0.360, 0.400, 0.078], [0.545, 0.395, 0.078], [0.58, 0.19]),
  "brinelle-frost_s7":  makeZone("brinelle-frost",   [0.535, 0.405, 0.072], [0.715, 0.405, 0.074], [0.51, 0.22], { hair: [{ x: 0.26, y: 0.26, r: 0.13, weight: 1.00 }, { x: 0.78, y: 0.26, r: 0.14, weight: 1.05 }] }),

  // ---- CASSIA COMBO ----
  "cassia-combo_s1":    makeZone("cassia-combo",    [0.550, 0.420, 0.070], [0.730, 0.415, 0.070], [0.55, 0.21]),
  "cassia-combo_s3":    makeZone("cassia-combo",    [0.560, 0.440, 0.072], [0.745, 0.435, 0.074], [0.58, 0.21]),
  "cassia-combo_s5":    makeZone("cassia-combo",    [0.380, 0.445, 0.075], [0.570, 0.445, 0.075], [0.60, 0.22]),
  "cassia-combo_s7":    makeZone("cassia-combo",     [0.465, 0.445, 0.072], [0.655, 0.450, 0.072], [0.49, 0.23], { hair: [{ x: 0.28, y: 0.22, r: 0.12, weight: 0.90 }, { x: 0.68, y: 0.22, r: 0.12, weight: 0.90 }] }),

  // ---- COIN SPRITE ----
  "coin-sprite_s1":     makeZone("coin-sprite",     [0.520, 0.430, 0.072], [0.700, 0.430, 0.072], [0.56, 0.20]),
  "coin-sprite_s3":     makeZone("coin-sprite",     [0.420, 0.410, 0.075], [0.600, 0.415, 0.075], [0.57, 0.20]),
  "coin-sprite_s5":     makeZone("coin-sprite",     [0.400, 0.415, 0.078], [0.580, 0.420, 0.078], [0.55, 0.19]),
  "coin-sprite_s7":     makeZone("coin-sprite",      [0.555, 0.445, 0.074], [0.745, 0.455, 0.076], [0.57, 0.20], { hair: [{ x: 0.30, y: 0.24, r: 0.14, weight: 1.05 }, { x: 0.80, y: 0.24, r: 0.14, weight: 1.05 }] }),

  // ---- EMBER SCOUT ----
  "ember-scout_s1":     makeZone("ember-scout",     [0.410, 0.460, 0.072], [0.580, 0.460, 0.072], [0.50, 0.20]),
  "ember-scout_s3":     makeZone("ember-scout",     [0.515, 0.460, 0.074], [0.700, 0.455, 0.074], [0.48, 0.20]),
  "ember-scout_s5":     makeZone("ember-scout",     [0.430, 0.455, 0.075], [0.620, 0.455, 0.075], [0.50, 0.20]),
  "ember-scout_s7":     makeZone("ember-scout",      [0.360, 0.450, 0.072], [0.555, 0.450, 0.072], [0.47, 0.23], { hair: [{ x: 0.26, y: 0.18, r: 0.13, weight: 0.90 }, { x: 0.66, y: 0.18, r: 0.13, weight: 0.90 }] }),

  // ---- FROSTLING ----
  "frostling_s1":       makeZone("frostling",       [0.475, 0.440, 0.066], [0.625, 0.440, 0.066], [0.53, 0.20]),
  "frostling_s3":       makeZone("frostling",       [0.330, 0.415, 0.075], [0.520, 0.415, 0.075], [0.50, 0.19]),
  "frostling_s5":       makeZone("frostling",       [0.460, 0.425, 0.074], [0.650, 0.425, 0.074], [0.53, 0.19]),
  "frostling_s7":       makeZone("frostling",        [0.415, 0.480, 0.075], [0.630, 0.485, 0.075], [0.53, 0.23], { hair: [{ x: 0.30, y: 0.20, r: 0.13, weight: 0.95 }, { x: 0.75, y: 0.20, r: 0.13, weight: 0.95 }] }),

  // ---- IRON STRIKER ----
  "iron-striker_s1":    makeZone("iron-striker",    [0.350, 0.380, 0.072], [0.520, 0.385, 0.072], [0.48, 0.18]),
  "iron-striker_s3":    makeZone("iron-striker",    [0.350, 0.390, 0.076], [0.520, 0.395, 0.076], [0.48, 0.18]),
  "iron-striker_s5":    makeZone("iron-striker",    [0.340, 0.390, 0.076], [0.520, 0.390, 0.076], [0.48, 0.18]),
  "iron-striker_s7":    makeZone("iron-striker",     [0.380, 0.415, 0.074], [0.575, 0.415, 0.074], [0.54, 0.20], { hair: [{ x: 0.34, y: 0.15, r: 0.12, weight: 0.75 }, { x: 0.72, y: 0.15, r: 0.12, weight: 0.75 }] }),

  // ---- ISOLDE SOLACE ----
  "isolde-solace_s1":   makeZone("isolde-solace",   [0.720, 0.420, 0.050], [0.840, 0.420, 0.050], [0.62, 0.18], { weight: 0.0 }),
  "isolde-solace_s3":   makeZone("isolde-solace",   [0.310, 0.410, 0.076], [0.490, 0.410, 0.076], [0.47, 0.19]),
  "isolde-solace_s5":   makeZone("isolde-solace",   [0.300, 0.410, 0.076], [0.480, 0.410, 0.076], [0.47, 0.19]),
  "isolde-solace_s7":   makeZone("isolde-solace",    [0.540, 0.440, 0.074], [0.735, 0.445, 0.074], [0.56, 0.22], { hair: [{ x: 0.26, y: 0.28, r: 0.14, weight: 1.05 }, { x: 0.80, y: 0.28, r: 0.14, weight: 1.05 }] }),

  // ---- KAELIS GEARHART ----
  "kaelis-gearhart_s1": makeZone("kaelis-gearhart", [0.630, 0.420, 0.050], [0.750, 0.420, 0.050], [0.55, 0.19], { weight: 0.0 }),
  "kaelis-gearhart_s3": makeZone("kaelis-gearhart", [0.330, 0.410, 0.075], [0.510, 0.415, 0.075], [0.55, 0.19]),
  "kaelis-gearhart_s5": makeZone("kaelis-gearhart", [0.330, 0.415, 0.075], [0.500, 0.420, 0.075], [0.46, 0.20]),
  "kaelis-gearhart_s7": makeZone("kaelis-gearhart",  [0.275, 0.435, 0.074], [0.475, 0.440, 0.078], [0.51, 0.21], { hair: [{ x: 0.26, y: 0.21, r: 0.13, weight: 0.90 }, { x: 0.74, y: 0.21, r: 0.13, weight: 0.90 }] }),
  "kaelis-gearhart_sT": makeZone("kaelis-gearhart",  [0.360, 0.425, 0.076], [0.565, 0.425, 0.076], [0.50, 0.23], { weight: 1.24, hair: [{ x: 0.30, y: 0.22, r: 0.13, weight: 0.95 }, { x: 0.70, y: 0.22, r: 0.13, weight: 0.95 }] }),

  // ---- LUNESSA MOON ----
  "lunessa-moon_s1":    makeZone("lunessa-moon",    [0.300, 0.405, 0.074], [0.480, 0.405, 0.074], [0.58, 0.19]),
  "lunessa-moon_s3":    makeZone("lunessa-moon",    [0.310, 0.410, 0.074], [0.490, 0.410, 0.074], [0.46, 0.19]),
  "lunessa-moon_s5":    makeZone("lunessa-moon",    [0.290, 0.400, 0.074], [0.470, 0.405, 0.074], [0.47, 0.19]),
  "lunessa-moon_s7":    makeZone("lunessa-moon",     [0.335, 0.465, 0.074], [0.540, 0.465, 0.074], [0.55, 0.25], { hair: [{ x: 0.28, y: 0.28, r: 0.14, weight: 1.05 }, { x: 0.78, y: 0.28, r: 0.14, weight: 1.05 }] }),

  // ---- MIMELLE JINX ----
  "mimelle-jinx_s1":    makeZone("mimelle-jinx",    [0.420, 0.425, 0.070], [0.590, 0.425, 0.070], [0.50, 0.20]),
  "mimelle-jinx_s3":    makeZone("mimelle-jinx",    [0.390, 0.435, 0.075], [0.570, 0.435, 0.075], [0.51, 0.20]),
  "mimelle-jinx_s5":    makeZone("mimelle-jinx",    [0.400, 0.430, 0.075], [0.580, 0.430, 0.075], [0.52, 0.20]),
  "mimelle-jinx_s7":    makeZone("mimelle-jinx",     [0.340, 0.450, 0.074], [0.545, 0.450, 0.074], [0.50, 0.23], { hair: [{ x: 0.22, y: 0.22, r: 0.15, weight: 1.15 }, { x: 0.78, y: 0.22, r: 0.15, weight: 1.15 }] }),

  // ---- MINTARA COIL ----
  "mintara-coil_s1":    makeZone("mintara-coil",    [0.350, 0.415, 0.075], [0.530, 0.415, 0.075], [0.53, 0.18]),
  "mintara-coil_s3":    makeZone("mintara-coil",    [0.340, 0.405, 0.078], [0.520, 0.405, 0.078], [0.50, 0.19]),
  "mintara-coil_s5":    makeZone("mintara-coil",    [0.340, 0.405, 0.078], [0.520, 0.405, 0.078], [0.50, 0.19]),
  "mintara-coil_s7":    makeZone("mintara-coil",     [0.510, 0.445, 0.074], [0.710, 0.445, 0.074], [0.53, 0.24], { hair: [{ x: 0.28, y: 0.20, r: 0.14, weight: 1.05 }, { x: 0.74, y: 0.20, r: 0.14, weight: 1.05 }] }),

  // ---- NYXARA BLADE ----
  "nyxara-blade_s1":    makeZone("nyxara-blade",    [0.550, 0.440, 0.070], [0.720, 0.440, 0.070], [0.48, 0.23]),
  "nyxara-blade_s3":    makeZone("nyxara-blade",    [0.340, 0.405, 0.072], [0.510, 0.405, 0.072], [0.44, 0.19]),
  "nyxara-blade_s5":    makeZone("nyxara-blade",    [0.340, 0.400, 0.072], [0.510, 0.400, 0.072], [0.47, 0.19]),
  "nyxara-blade_s7":    makeZone("nyxara-blade",     [0.480, 0.430, 0.074], [0.680, 0.430, 0.074], [0.53, 0.22], { hair: [{ x: 0.26, y: 0.22, r: 0.13, weight: 1.00 }, { x: 0.76, y: 0.22, r: 0.13, weight: 1.00 }] }),

  // ---- ORBITRA VALE ----
  "orbitra-vale_s1":    makeZone("orbitra-vale",    [0.540, 0.395, 0.072], [0.710, 0.395, 0.072], [0.56, 0.17]),
  "orbitra-vale_s3":    makeZone("orbitra-vale",    [0.360, 0.365, 0.074], [0.540, 0.365, 0.074], [0.55, 0.17]),
  "orbitra-vale_s5":    makeZone("orbitra-vale",    [0.540, 0.385, 0.074], [0.720, 0.385, 0.074], [0.50, 0.18]),
  "orbitra-vale_s7":    makeZone("orbitra-vale",     [0.510, 0.430, 0.076], [0.715, 0.435, 0.076], [0.53, 0.22], { hair: [{ x: 0.26, y: 0.25, r: 0.14, weight: 1.00 }, { x: 0.78, y: 0.25, r: 0.14, weight: 1.00 }] }),

  // ---- PETALIA LUME ----
  "petalia-lume_s1":    makeZone("petalia-lume",    [0.590, 0.415, 0.074], [0.770, 0.410, 0.074], [0.54, 0.18]),
  "petalia-lume_s3":    makeZone("petalia-lume",    [0.370, 0.390, 0.078], [0.570, 0.390, 0.078], [0.54, 0.18]),
  "petalia-lume_s5":    makeZone("petalia-lume",    [0.340, 0.410, 0.078], [0.530, 0.410, 0.078], [0.50, 0.19]),
  "petalia-lume_s7":    makeZone("petalia-lume",     [0.315, 0.465, 0.080], [0.545, 0.470, 0.080], [0.50, 0.24], { hair: [{ x: 0.22, y: 0.30, r: 0.14, weight: 1.05 }, { x: 0.78, y: 0.30, r: 0.14, weight: 1.05 }] }),

  // ---- RAVELLE NOCTURNE ----
  "ravelle-nocturne_s1":makeZone("ravelle-nocturne",[0.370, 0.385, 0.074], [0.560, 0.385, 0.074], [0.52, 0.18]),
  "ravelle-nocturne_s3":makeZone("ravelle-nocturne",[0.390, 0.395, 0.076], [0.580, 0.395, 0.076], [0.51, 0.18]),
  "ravelle-nocturne_s5":makeZone("ravelle-nocturne",[0.360, 0.395, 0.076], [0.550, 0.395, 0.076], [0.50, 0.18]),
  "ravelle-nocturne_s7":makeZone("ravelle-nocturne", [0.535, 0.445, 0.074], [0.740, 0.450, 0.076], [0.56, 0.21], { hair: [{ x: 0.28, y: 0.24, r: 0.14, weight: 0.95 }, { x: 0.78, y: 0.24, r: 0.14, weight: 0.95 }] }),
  "ravelle-nocturne_sT":makeZone("ravelle-nocturne", [0.535, 0.385, 0.074], [0.735, 0.390, 0.076], [0.50, 0.19], { weight: 1.24, hair: [{ x: 0.26, y: 0.24, r: 0.14, weight: 0.95 }, { x: 0.76, y: 0.24, r: 0.14, weight: 0.95 }] }),

  // ---- SOLENNE PYRA ----
  "solenne-pyra_s1":    makeZone("solenne-pyra",    [0.560, 0.425, 0.072], [0.735, 0.420, 0.072], [0.55, 0.19]),
  "solenne-pyra_s3":    makeZone("solenne-pyra",    [0.360, 0.415, 0.076], [0.540, 0.415, 0.076], [0.56, 0.19]),
  "solenne-pyra_s5":    makeZone("solenne-pyra",    [0.370, 0.415, 0.076], [0.560, 0.415, 0.076], [0.53, 0.19]),
  "solenne-pyra_s7":    makeZone("solenne-pyra",     [0.300, 0.440, 0.076], [0.505, 0.440, 0.078], [0.47, 0.21], { hair: [{ x: 0.20, y: 0.26, r: 0.15, weight: 1.10 }, { x: 0.74, y: 0.24, r: 0.14, weight: 1.05 }] }),
  "solenne-pyra_sT":    makeZone("solenne-pyra",     [0.475, 0.445, 0.078], [0.685, 0.445, 0.078], [0.52, 0.25], { weight: 1.24, hair: [{ x: 0.24, y: 0.30, r: 0.15, weight: 1.10 }, { x: 0.78, y: 0.30, r: 0.15, weight: 1.10 }] }),

  // ---- SPARK LINK ----
  "spark-link_s1":      makeZone("spark-link",      [0.565, 0.430, 0.070], [0.735, 0.430, 0.070], [0.53, 0.20]),
  "spark-link_s3":      makeZone("spark-link",      [0.565, 0.415, 0.072], [0.745, 0.415, 0.072], [0.52, 0.20]),
  "spark-link_s5":      makeZone("spark-link",      [0.520, 0.425, 0.072], [0.700, 0.425, 0.072], [0.52, 0.20]),
  "spark-link_s7":      makeZone("spark-link",       [0.520, 0.460, 0.076], [0.725, 0.460, 0.076], [0.51, 0.22], { hair: [{ x: 0.26, y: 0.18, r: 0.14, weight: 1.10 }, { x: 0.74, y: 0.18, r: 0.14, weight: 1.10 }] }),

  // ---- SYLVARA THORN ----
  "sylvara-thorn_s1":   makeZone("sylvara-thorn",   [0.350, 0.415, 0.075], [0.530, 0.415, 0.075], [0.48, 0.18]),
  "sylvara-thorn_s3":   makeZone("sylvara-thorn",   [0.360, 0.415, 0.076], [0.550, 0.415, 0.076], [0.48, 0.18]),
  "sylvara-thorn_s5":   makeZone("sylvara-thorn",   [0.360, 0.415, 0.076], [0.550, 0.415, 0.076], [0.49, 0.18]),
  "sylvara-thorn_s7":   makeZone("sylvara-thorn",    [0.305, 0.440, 0.078], [0.520, 0.440, 0.078], [0.48, 0.21], { hair: [{ x: 0.24, y: 0.26, r: 0.14, weight: 1.05 }, { x: 0.74, y: 0.26, r: 0.14, weight: 1.05 }] }),
  "sylvara-thorn_sT":   makeZone("sylvara-thorn",    [0.475, 0.440, 0.078], [0.690, 0.440, 0.078], [0.50, 0.22], { weight: 1.24, hair: [{ x: 0.24, y: 0.28, r: 0.14, weight: 1.05 }, { x: 0.78, y: 0.28, r: 0.14, weight: 1.05 }] }),

  // ---- YINELLE HARMONY ----
  "yinelle-harmony_s1": makeZone("yinelle-harmony", [0.380, 0.410, 0.074], [0.570, 0.410, 0.074], [0.53, 0.19]),
  "yinelle-harmony_s3": makeZone("yinelle-harmony", [0.350, 0.405, 0.076], [0.560, 0.405, 0.076], [0.52, 0.19]),
  "yinelle-harmony_s5": makeZone("yinelle-harmony", [0.370, 0.415, 0.078], [0.570, 0.415, 0.078], [0.50, 0.20]),
  "yinelle-harmony_s7": makeZone("yinelle-harmony",  [0.530, 0.480, 0.072], [0.720, 0.485, 0.072], [0.56, 0.27], { hair: [{ x: 0.34, y: 0.24, r: 0.12, weight: 0.90 }, { x: 0.76, y: 0.24, r: 0.12, weight: 0.90 }] }),
};

// v0.5.16: Back-turned / rear-view portraits get dedicated LEFT & RIGHT booty lobes.
// Separate springs per side with a midline (gluteal cleft) damping band, tightly
// localized so arms, shoulders, waist, hair, and background never warp. On these
// photos the front bust is hidden, so the bust weight is already 0.
const BACK_TURNED_BOOTY = {
  // Kaelis (s1): rear 3/4 view looking back over her shoulder; shorts seat ~ v 0.60-0.79
  "kaelis-gearhart_s1": {
    left:  { x: 0.405, y: 0.695, r: 0.088 },
    right: { x: 0.595, y: 0.695, r: 0.088 },
    weight: 1.30, stiffness: 40, damping: 4.1,
    top: 0.575, bottom: 0.815,
  },
  // Isolde (s1): rear view looking back; skirt/seat ~ v 0.56-0.76
  "isolde-solace_s1": {
    left:  { x: 0.405, y: 0.665, r: 0.090 },
    right: { x: 0.590, y: 0.665, r: 0.090 },
    weight: 1.30, stiffness: 40, damping: 4.1,
    top: 0.545, bottom: 0.785,
  },
};
for (const [k, b] of Object.entries(BACK_TURNED_BOOTY)) {
  if (SPRITE_JIGGLE_ZONES[k]) {
    SPRITE_JIGGLE_ZONES[k] = { ...SPRITE_JIGGLE_ZONES[k], backTurned: true, booty: b };
  }
}
export const BACK_TURNED_SPRITE_KEYS = Object.keys(BACK_TURNED_BOOTY);

// Backwards-compatible Champion-ID fallback table (defaults to _s7 or _sT)
export const JIGGLE_ZONES = Object.fromEntries([
  ...Object.keys(CHAMP_PROFILES).map((id) => [id, SPRITE_JIGGLE_ZONES[id + "_s7"] || DEFAULT_JIGGLE_ZONE]),
  ["t-aurelia-verdant",  SPRITE_JIGGLE_ZONES["aurelia-verdant_sT"]],
  ["t-kaelis-gearhart",  SPRITE_JIGGLE_ZONES["kaelis-gearhart_sT"]],
  ["t-ravelle-nocturne", SPRITE_JIGGLE_ZONES["ravelle-nocturne_sT"]],
  ["t-solenne-pyra",     SPRITE_JIGGLE_ZONES["solenne-pyra_sT"]],
  ["t-sylvara-thorn",    SPRITE_JIGGLE_ZONES["sylvara-thorn_sT"]],
]);

/** Extract exact per-sprite stem (e.g. "kaelis-gearhart_s3" or "kaelis-gearhart_sT") from a URL, path, or key. */
export function extractSpriteKey(input) {
  if (!input) return null;
  const s = String(input);
  if (SPRITE_JIGGLE_ZONES[s]) return s;
  const m = s.match(/([a-z0-9-]+_(?:s[0-9]+|sT))(?:.(?:jpg|png|webp))?/i);
  if (m && SPRITE_JIGGLE_ZONES[m[1]]) return m[1];
  return null;
}

/** Resolve the exact zone key used for a given sprite src / key and optional champion ID fallback. */
export function resolveJiggleZoneKey(spriteOrId, fallbackChampId = null) {
  const sp = extractSpriteKey(spriteOrId);
  if (sp) return sp;
  if (fallbackChampId) {
    const sp2 = extractSpriteKey(fallbackChampId);
    if (sp2) return sp2;
    if (JIGGLE_ZONES[fallbackChampId]) return fallbackChampId;
  }
  if (spriteOrId && JIGGLE_ZONES[spriteOrId]) return spriteOrId;
  return "default";
}

/** Look up the exact anatomical soft-body zone, preferring per-outfit sprite key over Champion ID fallback. */
export function getJiggleZone(spriteOrId, fallbackChampId = null) {
  const key = resolveJiggleZoneKey(spriteOrId, fallbackChampId);
  if (SPRITE_JIGGLE_ZONES[key]) return SPRITE_JIGGLE_ZONES[key];
  if (JIGGLE_ZONES[key]) return JIGGLE_ZONES[key];
  return DEFAULT_JIGGLE_ZONE;
}
