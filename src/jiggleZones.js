// v0.6.0: All-ages cartoon mascot animation profiles (Plants on Fire style).
// Replaces localized anatomical jiggle zones with playful squash-and-stretch,
// bouncy hop height, breathing rhythm, and tilt/sway responsiveness per Champion.

export const DEFAULT_JIGGLE_ZONE = {
  // Playful cartoon bounce profile
  bounce: {
    hopHeight: 16,      // upward cartoon hop distance in px on tap
    squashAmt: 0.14,    // max jelly squash-and-stretch amplitude
    stiffness: 185,     // snappy cartoon spring stiffness
    damping: 10.5,      // lively bounce settle (2-3 crisp oscillations)
    breathAmp: 0.026,   // rhythmic idle breathing squash-and-stretch
    breathSpeed: 2.35,  // cheerful breathing tempo
    bobPx: 3.2,         // gentle vertical float/bob amplitude
    tiltScale: 1.0,     // phone tilt / pointer parallax multiplier
    wiggleDeg: 5.5,     // playful side-to-side tilt wiggle on hop
    sparkleColor: "#fde047",
  },
};

const FACTION_PROFILES = {
  engineer: { hopHeight: 15, squashAmt: 0.13, stiffness: 205, damping: 11.2, breathAmp: 0.024, breathSpeed: 2.55, bobPx: 2.8, tiltScale: 1.0, wiggleDeg: 5.0, sparkleColor: "#38bdf8" },
  magic:    { hopHeight: 19, squashAmt: 0.16, stiffness: 180, damping: 9.8,  breathAmp: 0.030, breathSpeed: 2.65, bobPx: 4.0, tiltScale: 1.08, wiggleDeg: 6.5, sparkleColor: "#fb923c" },
  nature:   { hopHeight: 17, squashAmt: 0.15, stiffness: 175, damping: 10.0, breathAmp: 0.028, breathSpeed: 2.25, bobPx: 3.5, tiltScale: 1.04, wiggleDeg: 6.0, sparkleColor: "#4ade80" },
  order:    { hopHeight: 18, squashAmt: 0.14, stiffness: 190, damping: 10.5, breathAmp: 0.026, breathSpeed: 2.30, bobPx: 3.8, tiltScale: 1.05, wiggleDeg: 5.5, sparkleColor: "#fde047" },
  chaos:    { hopHeight: 17, squashAmt: 0.15, stiffness: 195, damping: 10.2, breathAmp: 0.027, breathSpeed: 2.45, bobPx: 3.4, tiltScale: 1.06, wiggleDeg: 6.2, sparkleColor: "#e879f9" },
};

const CHAMP_FACTION = {
  "solenne-pyra": "magic",
  "mimelle-jinx": "magic",
  "cassia-combo": "magic",
  "ember-scout": "magic",
  "t-solenne-pyra": "magic",
  "sylvara-thorn": "nature",
  "petalia-lume": "nature",
  "brinelle-frost": "nature",
  "frostling": "nature",
  "t-sylvara-thorn": "nature",
  "kaelis-gearhart": "engineer",
  "spark-link": "engineer",
  "mintara-coil": "engineer",
  "orbitra-vale": "engineer",
  "t-kaelis-gearhart": "engineer",
  "aurelia-verdant": "order",
  "lunessa-moon": "order",
  "yinelle-harmony": "order",
  "coin-sprite": "order",
  "t-aurelia-verdant": "order",
  "ravelle-nocturne": "chaos",
  "iron-striker": "chaos",
  "isolde-solace": "chaos",
  "nyxara-blade": "chaos",
  "t-ravelle-nocturne": "chaos",
};

function makeZone(faction, extra = {}) {
  return {
    bounce: {
      ...DEFAULT_JIGGLE_ZONE.bounce,
      ...(FACTION_PROFILES[faction] || {}),
      ...extra,
    },
  };
}

export const SPRITE_JIGGLE_ZONES = Object.fromEntries(
  Object.entries(CHAMP_FACTION).map(([id, fac]) => [
    id,
    makeZone(fac, id.startsWith("t-") ? { hopHeight: 20, squashAmt: 0.17, bobPx: 4.4 } : {}),
  ])
);

// Retained as empty list for backward compatibility
export const BACK_TURNED_SPRITE_KEYS = [];

export const JIGGLE_ZONES = { ...SPRITE_JIGGLE_ZONES };

export function extractSpriteKey(input) {
  if (!input || typeof input !== "string") return "";
  const clean = input.split("?")[0].split("#")[0];
  const file = clean.split("/").pop() || "";
  const base = file.replace(/\.(jpg|jpeg|png|webp)$/i, "");
  return base.replace(/_s[0-9T]+$/i, "");
}

export function resolveJiggleZoneKey(spriteOrId, fallbackChampId = null) {
  if (spriteOrId && JIGGLE_ZONES[spriteOrId]) return spriteOrId;
  const key = extractSpriteKey(spriteOrId);
  if (key && JIGGLE_ZONES[key]) return key;
  if (fallbackChampId && JIGGLE_ZONES[fallbackChampId]) return fallbackChampId;
  return "";
}

export function getJiggleZone(spriteOrId, fallbackChampId = null) {
  const key = resolveJiggleZoneKey(spriteOrId, fallbackChampId);
  return (key && JIGGLE_ZONES[key]) || DEFAULT_JIGGLE_ZONE;
}
