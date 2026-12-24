// Starforge Defense v0.5.12 — Per-Champion Anatomical Soft-Body Jiggle Zones
// Every Champion's bust, hair, hip, and face-guard coordinates are measured directly
// from her 240x460 portrait in normalized UV space (u: 0..1 left->right, v: 0..1 top->bottom).
// Radii (r) are expressed in horizontal portrait-width units (aspect-corrected in shader
// so each zone is a true circle in pixel space).
// v0.5.12: bust left/right centers sit on each breast's own fullness and radii are tightened
// (~0.40 x center separation) so the two lobes no longer pile up on the cleavage.

export const DEFAULT_JIGGLE_ZONE = {
  bust: {
    left:  { x: 0.380, y: 0.430, r: 0.088 },
    right: { x: 0.600, y: 0.430, r: 0.088 },
    weight: 1.18,
    stiffness: 46,
    damping: 4.6,
  },
  hair: [
    { x: 0.28, y: 0.20, r: 0.13, weight: 0.90 },
    { x: 0.72, y: 0.20, r: 0.13, weight: 0.90 },
  ],
  hips: { x: 0.50, y: 0.75, r: 0.17, weight: 0.28 },
  face: { x: 0.50, y: 0.18, rx: 0.14, ry: 0.10 },
};

export const JIGGLE_ZONES = {
  // ---- MAGIC ----
  "solenne-pyra": {
    bust: {
      left:  { x: 0.300, y: 0.430, r: 0.092 },
      right: { x: 0.545, y: 0.430, r: 0.092 },
      weight: 1.15,
      stiffness: 48,
      damping: 4.7,
    },
    hair: [
      { x: 0.28, y: 0.14, r: 0.15, weight: 1.05 },
      { x: 0.72, y: 0.16, r: 0.13, weight: 0.90 },
    ],
    hips: { x: 0.50, y: 0.75, r: 0.16, weight: 0.28 },
    face: { x: 0.56, y: 0.19, rx: 0.14, ry: 0.10 },
  },
  "mimelle-jinx": {
    bust: {
      left:  { x: 0.580, y: 0.440, r: 0.084 },
      right: { x: 0.790, y: 0.430, r: 0.084 },
      weight: 1.35,
      stiffness: 40,
      damping: 4.2,
    },
    hair: [
      { x: 0.23, y: 0.18, r: 0.16, weight: 1.25 },
      { x: 0.76, y: 0.15, r: 0.15, weight: 1.20 },
    ],
    hips: { x: 0.38, y: 0.76, r: 0.18, weight: 0.32 },
    face: { x: 0.48, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "cassia-combo": {
    bust: {
      left:  { x: 0.280, y: 0.460, r: 0.092 },
      right: { x: 0.525, y: 0.460, r: 0.092 },
      weight: 1.08,
      stiffness: 52,
      damping: 4.9,
    },
    hair: [
      { x: 0.74, y: 0.16, r: 0.16, weight: 1.20 },
      { x: 0.26, y: 0.20, r: 0.11, weight: 0.70 },
    ],
    hips: { x: 0.62, y: 0.77, r: 0.18, weight: 0.32 },
    face: { x: 0.40, y: 0.20, rx: 0.14, ry: 0.10 },
  },
  "ember-scout": {
    bust: {
      left:  { x: 0.470, y: 0.480, r: 0.088 },
      right: { x: 0.690, y: 0.470, r: 0.088 },
      weight: 1.12,
      stiffness: 54,
      damping: 5.0,
    },
    hair: [
      { x: 0.28, y: 0.13, r: 0.11, weight: 0.65 },
      { x: 0.68, y: 0.12, r: 0.11, weight: 0.65 },
    ],
    hips: { x: 0.50, y: 0.74, r: 0.15, weight: 0.25 },
    face: { x: 0.48, y: 0.20, rx: 0.16, ry: 0.10 },
  },
  "t-solenne-pyra": {
    bust: {
      left:  { x: 0.620, y: 0.440, r: 0.072 },
      right: { x: 0.800, y: 0.440, r: 0.072 },
      weight: 1.18,
      stiffness: 46,
      damping: 4.6,
    },
    hair: [
      { x: 0.33, y: 0.22, r: 0.14, weight: 1.05 },
      { x: 0.73, y: 0.23, r: 0.13, weight: 0.95 },
    ],
    hips: { x: 0.42, y: 0.74, r: 0.17, weight: 0.30 },
    face: { x: 0.51, y: 0.21, rx: 0.14, ry: 0.10 },
  },

  // ---- NATURE ----
  "sylvara-thorn": {
    bust: {
      left:  { x: 0.290, y: 0.420, r: 0.092 },
      right: { x: 0.525, y: 0.430, r: 0.092 },
      weight: 1.16,
      stiffness: 48,
      damping: 4.7,
    },
    hair: [
      { x: 0.22, y: 0.28, r: 0.13, weight: 1.05 },
      { x: 0.74, y: 0.45, r: 0.15, weight: 1.10 },
    ],
    hips: { x: 0.60, y: 0.75, r: 0.18, weight: 0.32 },
    face: { x: 0.44, y: 0.16, rx: 0.13, ry: 0.10 },
  },
  "petalia-lume": {
    bust: {
      left:  { x: 0.295, y: 0.430, r: 0.060 },
      right: { x: 0.445, y: 0.430, r: 0.061 },
      weight: 1.14,
      stiffness: 49,
      damping: 4.7,
    },
    hair: [
      { x: 0.76, y: 0.26, r: 0.17, weight: 1.25 },
      { x: 0.30, y: 0.21, r: 0.11, weight: 0.80 },
    ],
    hips: { x: 0.56, y: 0.76, r: 0.17, weight: 0.30 },
    face: { x: 0.47, y: 0.18, rx: 0.13, ry: 0.10 },
  },
  "brinelle-frost": {
    bust: {
      left:  { x: 0.350, y: 0.410, r: 0.086 },
      right: { x: 0.570, y: 0.420, r: 0.090 },
      weight: 1.18,
      stiffness: 46,
      damping: 4.6,
    },
    hair: [
      { x: 0.26, y: 0.24, r: 0.14, weight: 1.15 },
      { x: 0.72, y: 0.26, r: 0.14, weight: 1.15 },
    ],
    hips: { x: 0.48, y: 0.78, r: 0.18, weight: 0.28 },
    face: { x: 0.48, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "frostling": {
    bust: {
      left:  { x: 0.620, y: 0.440, r: 0.082 },
      right: { x: 0.820, y: 0.430, r: 0.078 },
      weight: 1.22,
      stiffness: 45,
      damping: 4.5,
    },
    hair: [
      { x: 0.24, y: 0.16, r: 0.14, weight: 1.05 },
      { x: 0.68, y: 0.14, r: 0.13, weight: 0.95 },
    ],
    hips: { x: 0.46, y: 0.78, r: 0.18, weight: 0.30 },
    face: { x: 0.52, y: 0.19, rx: 0.14, ry: 0.10 },
  },
  "t-sylvara-thorn": {
    bust: {
      left:  { x: 0.300, y: 0.440, r: 0.074 },
      right: { x: 0.490, y: 0.440, r: 0.078 },
      weight: 1.15,
      stiffness: 48,
      damping: 4.7,
    },
    hair: [
      { x: 0.26, y: 0.24, r: 0.13, weight: 1.05 },
      { x: 0.68, y: 0.22, r: 0.13, weight: 1.00 },
    ],
    hips: { x: 0.54, y: 0.76, r: 0.17, weight: 0.30 },
    face: { x: 0.44, y: 0.18, rx: 0.13, ry: 0.10 },
  },

  // ---- ENGINEER ----
  "kaelis-gearhart": {
    bust: {
      left:  { x: 0.580, y: 0.450, r: 0.082 },
      right: { x: 0.780, y: 0.450, r: 0.078 },
      weight: 1.32,
      stiffness: 42,
      damping: 4.3,
    },
    hair: [
      { x: 0.28, y: 0.18, r: 0.12, weight: 0.72 },
      { x: 0.72, y: 0.19, r: 0.11, weight: 0.68 },
    ],
    hips: { x: 0.42, y: 0.78, r: 0.18, weight: 0.32 },
    face: { x: 0.54, y: 0.19, rx: 0.14, ry: 0.10 },
  },
  "spark-link": {
    bust: {
      left:  { x: 0.330, y: 0.430, r: 0.086 },
      right: { x: 0.550, y: 0.430, r: 0.090 },
      weight: 1.22,
      stiffness: 45,
      damping: 4.5,
    },
    hair: [
      { x: 0.24, y: 0.14, r: 0.15, weight: 1.00 },
      { x: 0.76, y: 0.13, r: 0.15, weight: 1.00 },
    ],
    hips: { x: 0.54, y: 0.74, r: 0.17, weight: 0.30 },
    face: { x: 0.50, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "mintara-coil": {
    bust: {
      left:  { x: 0.330, y: 0.450, r: 0.090 },
      right: { x: 0.560, y: 0.440, r: 0.092 },
      weight: 1.20,
      stiffness: 47,
      damping: 4.6,
    },
    hair: [
      { x: 0.30, y: 0.18, r: 0.12, weight: 0.75 },
      { x: 0.66, y: 0.16, r: 0.11, weight: 0.70 },
    ],
    hips: { x: 0.56, y: 0.76, r: 0.19, weight: 0.34 },
    face: { x: 0.48, y: 0.18, rx: 0.13, ry: 0.10 },
  },
  "orbitra-vale": {
    bust: {
      left:  { x: 0.630, y: 0.390, r: 0.069 },
      right: { x: 0.800, y: 0.390, r: 0.067 },
      weight: 1.22,
      stiffness: 46,
      damping: 4.5,
    },
    hair: [
      { x: 0.28, y: 0.26, r: 0.15, weight: 1.20 },
      { x: 0.78, y: 0.48, r: 0.15, weight: 1.15 },
    ],
    hips: { x: 0.46, y: 0.68, r: 0.18, weight: 0.32 },
    face: { x: 0.52, y: 0.17, rx: 0.13, ry: 0.10 },
  },
  "t-kaelis-gearhart": {
    bust: {
      left:  { x: 0.620, y: 0.450, r: 0.073 },
      right: { x: 0.800, y: 0.450, r: 0.071 },
      weight: 1.30,
      stiffness: 43,
      damping: 4.3,
    },
    hair: [
      { x: 0.30, y: 0.20, r: 0.12, weight: 0.72 },
      { x: 0.72, y: 0.20, r: 0.11, weight: 0.68 },
    ],
    hips: { x: 0.44, y: 0.78, r: 0.17, weight: 0.30 },
    face: { x: 0.54, y: 0.20, rx: 0.14, ry: 0.10 },
  },

  // ---- ORDER ----
  "aurelia-verdant": {
    bust: {
      left:  { x: 0.285, y: 0.420, r: 0.067 },
      right: { x: 0.460, y: 0.420, r: 0.073 },
      weight: 1.22,
      stiffness: 45,
      damping: 4.5,
    },
    hair: [
      { x: 0.26, y: 0.22, r: 0.14, weight: 1.10 },
      { x: 0.70, y: 0.25, r: 0.15, weight: 1.15 },
    ],
    hips: { x: 0.48, y: 0.75, r: 0.17, weight: 0.30 },
    face: { x: 0.49, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "lunessa-moon": {
    bust: {
      left:  { x: 0.600, y: 0.410, r: 0.090 },
      right: { x: 0.820, y: 0.400, r: 0.086 },
      weight: 1.34,
      stiffness: 41,
      damping: 4.2,
    },
    hair: [
      { x: 0.22, y: 0.32, r: 0.16, weight: 1.25 },
      { x: 0.68, y: 0.24, r: 0.16, weight: 1.20 },
    ],
    hips: { x: 0.52, y: 0.76, r: 0.18, weight: 0.32 },
    face: { x: 0.40, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "yinelle-harmony": {
    bust: {
      left:  { x: 0.370, y: 0.410, r: 0.084 },
      right: { x: 0.580, y: 0.410, r: 0.084 },
      weight: 1.14,
      stiffness: 50,
      damping: 4.8,
    },
    hair: [
      { x: 0.32, y: 0.18, r: 0.12, weight: 0.72 },
      { x: 0.68, y: 0.18, r: 0.12, weight: 0.72 },
    ],
    hips: { x: 0.49, y: 0.74, r: 0.17, weight: 0.28 },
    face: { x: 0.49, y: 0.18, rx: 0.13, ry: 0.10 },
  },
  "coin-sprite": {
    bust: {
      left:  { x: 0.580, y: 0.440, r: 0.084 },
      right: { x: 0.790, y: 0.440, r: 0.084 },
      weight: 1.28,
      stiffness: 43,
      damping: 4.4,
    },
    hair: [
      { x: 0.26, y: 0.24, r: 0.15, weight: 1.15 },
      { x: 0.76, y: 0.22, r: 0.16, weight: 1.20 },
    ],
    hips: { x: 0.46, y: 0.76, r: 0.18, weight: 0.32 },
    face: { x: 0.45, y: 0.20, rx: 0.14, ry: 0.10 },
  },
  "t-aurelia-verdant": {
    bust: {
      left:  { x: 0.300, y: 0.440, r: 0.084 },
      right: { x: 0.515, y: 0.440, r: 0.088 },
      weight: 1.18,
      stiffness: 46,
      damping: 4.6,
    },
    hair: [
      { x: 0.28, y: 0.22, r: 0.13, weight: 1.05 },
      { x: 0.70, y: 0.26, r: 0.14, weight: 1.10 },
    ],
    hips: { x: 0.44, y: 0.74, r: 0.17, weight: 0.30 },
    face: { x: 0.51, y: 0.20, rx: 0.13, ry: 0.10 },
  },

  // ---- CHAOS ----
  "ravelle-nocturne": {
    bust: {
      left:  { x: 0.300, y: 0.380, r: 0.082 },
      right: { x: 0.510, y: 0.380, r: 0.086 },
      weight: 1.22,
      stiffness: 46,
      damping: 4.5,
    },
    hair: [
      { x: 0.28, y: 0.20, r: 0.13, weight: 0.88 },
      { x: 0.68, y: 0.20, r: 0.13, weight: 0.85 },
    ],
    hips: { x: 0.46, y: 0.73, r: 0.17, weight: 0.30 },
    face: { x: 0.48, y: 0.16, rx: 0.13, ry: 0.10 },
  },
  "iron-striker": {
    bust: {
      left:  { x: 0.610, y: 0.420, r: 0.082 },
      right: { x: 0.810, y: 0.420, r: 0.078 },
      weight: 1.22,
      stiffness: 48,
      damping: 4.7,
    },
    hair: [
      { x: 0.30, y: 0.16, r: 0.11, weight: 0.65 },
      { x: 0.66, y: 0.15, r: 0.11, weight: 0.65 },
    ],
    hips: { x: 0.45, y: 0.74, r: 0.18, weight: 0.32 },
    face: { x: 0.52, y: 0.17, rx: 0.13, ry: 0.10 },
  },
  "isolde-solace": {
    bust: {
      left:  { x: 0.280, y: 0.440, r: 0.088 },
      right: { x: 0.500, y: 0.430, r: 0.088 },
      weight: 1.26,
      stiffness: 44,
      damping: 4.4,
    },
    hair: [
      { x: 0.22, y: 0.26, r: 0.16, weight: 1.25 },
      { x: 0.72, y: 0.28, r: 0.15, weight: 1.15 },
    ],
    hips: { x: 0.52, y: 0.76, r: 0.18, weight: 0.30 },
    face: { x: 0.54, y: 0.18, rx: 0.14, ry: 0.10 },
  },
  "nyxara-blade": {
    bust: {
      left:  { x: 0.310, y: 0.400, r: 0.071 },
      right: { x: 0.490, y: 0.400, r: 0.073 },
      weight: 1.14,
      stiffness: 50,
      damping: 4.8,
    },
    hair: [
      { x: 0.26, y: 0.19, r: 0.12, weight: 0.85 },
      { x: 0.66, y: 0.18, r: 0.12, weight: 0.80 },
    ],
    hips: { x: 0.56, y: 0.72, r: 0.19, weight: 0.34 },
    face: { x: 0.46, y: 0.19, rx: 0.13, ry: 0.10 },
  },
  "t-ravelle-nocturne": {
    bust: {
      left:  { x: 0.320, y: 0.440, r: 0.075 },
      right: { x: 0.510, y: 0.440, r: 0.077 },
      weight: 1.24,
      stiffness: 45,
      damping: 4.5,
    },
    hair: [
      { x: 0.28, y: 0.24, r: 0.13, weight: 0.90 },
      { x: 0.70, y: 0.23, r: 0.13, weight: 0.88 },
    ],
    hips: { x: 0.50, y: 0.75, r: 0.17, weight: 0.30 },
    face: { x: 0.49, y: 0.21, rx: 0.13, ry: 0.10 },
  },
};

export function getJiggleZone(champId) {
  if (!champId) return DEFAULT_JIGGLE_ZONE;
  if (JIGGLE_ZONES[champId]) return JIGGLE_ZONES[champId];
  // Infer from image src path if caller passes a URL or filename
  const m = String(champId).match(/([a-z0-9-]+)_(s[0-9]+|sT)\.(jpg|png|webp)/i);
  if (m) {
    const key = m[2] === "sT" ? "t-" + m[1] : m[1];
    if (JIGGLE_ZONES[key]) return JIGGLE_ZONES[key];
    if (JIGGLE_ZONES[m[1]]) return JIGGLE_ZONES[m[1]];
  }
  return DEFAULT_JIGGLE_ZONE;
}
