// Starforge Defense v0.5.11 — Per-Champion Anatomical Soft-Body Jiggle Zones
// Every Champion's bust, hair, hip, and face-guard coordinates are measured directly
// from her 240x460 portrait in normalized UV space (u: 0..1 left->right, v: 0..1 top->bottom).
// Radii (r) are expressed in horizontal portrait-width units (aspect-corrected in shader
// so each zone is a true circle in pixel space).

export const DEFAULT_JIGGLE_ZONE = {
  bust: {
    left:  { x: 0.38, y: 0.43, r: 0.125 },
    right: { x: 0.60, y: 0.43, r: 0.125 },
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
      left:  { x: 0.30, y: 0.43, r: 0.115 },
      right: { x: 0.50, y: 0.43, r: 0.125 },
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
      left:  { x: 0.58, y: 0.44, r: 0.135 },
      right: { x: 0.79, y: 0.43, r: 0.135 },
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
      left:  { x: 0.28, y: 0.46, r: 0.115 },
      right: { x: 0.48, y: 0.46, r: 0.125 },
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
      left:  { x: 0.47, y: 0.48, r: 0.125 },
      right: { x: 0.69, y: 0.47, r: 0.125 },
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
      left:  { x: 0.62, y: 0.44, r: 0.120 },
      right: { x: 0.80, y: 0.44, r: 0.120 },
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
      left:  { x: 0.29, y: 0.42, r: 0.120 },
      right: { x: 0.48, y: 0.43, r: 0.125 },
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
      left:  { x: 0.23, y: 0.43, r: 0.115 },
      right: { x: 0.41, y: 0.43, r: 0.120 },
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
      left:  { x: 0.35, y: 0.41, r: 0.120 },
      right: { x: 0.57, y: 0.42, r: 0.125 },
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
      left:  { x: 0.62, y: 0.44, r: 0.130 },
      right: { x: 0.82, y: 0.43, r: 0.125 },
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
      left:  { x: 0.30, y: 0.44, r: 0.115 },
      right: { x: 0.49, y: 0.44, r: 0.120 },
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
      left:  { x: 0.58, y: 0.45, r: 0.135 },
      right: { x: 0.78, y: 0.45, r: 0.130 },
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
      left:  { x: 0.33, y: 0.43, r: 0.125 },
      right: { x: 0.55, y: 0.43, r: 0.130 },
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
      left:  { x: 0.33, y: 0.45, r: 0.125 },
      right: { x: 0.56, y: 0.44, r: 0.130 },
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
      left:  { x: 0.63, y: 0.39, r: 0.125 },
      right: { x: 0.80, y: 0.39, r: 0.120 },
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
      left:  { x: 0.62, y: 0.45, r: 0.130 },
      right: { x: 0.80, y: 0.45, r: 0.125 },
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
      left:  { x: 0.26, y: 0.42, r: 0.120 },
      right: { x: 0.46, y: 0.42, r: 0.130 },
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
      left:  { x: 0.60, y: 0.41, r: 0.135 },
      right: { x: 0.82, y: 0.40, r: 0.130 },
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
      left:  { x: 0.37, y: 0.41, r: 0.120 },
      right: { x: 0.58, y: 0.41, r: 0.120 },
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
      left:  { x: 0.58, y: 0.44, r: 0.130 },
      right: { x: 0.79, y: 0.44, r: 0.130 },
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
      left:  { x: 0.30, y: 0.44, r: 0.120 },
      right: { x: 0.48, y: 0.44, r: 0.125 },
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
      left:  { x: 0.30, y: 0.38, r: 0.125 },
      right: { x: 0.51, y: 0.38, r: 0.130 },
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
      left:  { x: 0.61, y: 0.42, r: 0.130 },
      right: { x: 0.81, y: 0.42, r: 0.125 },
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
      left:  { x: 0.28, y: 0.44, r: 0.130 },
      right: { x: 0.50, y: 0.43, r: 0.130 },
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
      left:  { x: 0.31, y: 0.40, r: 0.120 },
      right: { x: 0.49, y: 0.40, r: 0.125 },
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
      left:  { x: 0.32, y: 0.44, r: 0.125 },
      right: { x: 0.51, y: 0.44, r: 0.130 },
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
