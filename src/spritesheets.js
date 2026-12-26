// ==================== v0.6.14: FRAME-BY-FRAME ANIMATED SPRITE SHEETS ====================
// 4-frame horizontal transparent strips (1024x256, 256x256 per frame, shared bottom foot baseline at y=244)
// covering all 25 Champions (20 Base + 5 Transcendents) and all 4 Stage Bosses.

const SHEET_V = "?v=0.6.14";
const FRAME_COUNT = 4;
const FRAME_W = 256;
const FRAME_H = 256;
const FOOT_BASELINE_RATIO = 244 / 256;

export const SPRITESHEET_IDS = new Set([
  // 20 Base Champions
  "kaelis-gearhart",
  "ember-scout",
  "brinelle-frost",
  "coin-sprite",
  "iron-striker",
  "solenne-pyra",
  "cassia-combo",
  "sylvara-thorn",
  "ravelle-nocturne",
  "nyxara-blade",
  "yinelle-harmony",
  "orbitra-vale",
  "isolde-solace",
  "petalia-lume",
  "lunessa-moon",
  "frostling",
  "mintara-coil",
  "mimelle-jinx",
  "spark-link",
  "aurelia-verdant",
  // 5 Exclusive Transcendents
  "t-kaelis-gearhart",
  "t-solenne-pyra",
  "t-sylvara-thorn",
  "t-ravelle-nocturne",
  "t-aurelia-verdant",
  // 4 Stage Bosses
  "king-chomper",
  "glacier-golem",
  "hexweaver",
  "slime-monarch",
]);

const sheetCache = new Map();

export function hasSpriteSheet(id) {
  return SPRITESHEET_IDS.has(id);
}

export function getSpriteSheet(id) {
  if (!SPRITESHEET_IDS.has(id)) return null;
  let img = sheetCache.get(id);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.src = "assets/spritesheets/" + id + ".png" + SHEET_V;
    sheetCache.set(id, img);
  }
  return img.complete && img.naturalWidth >= FRAME_W ? img : null;
}

export function preloadSpriteSheets(ids) {
  if (!ids) return;
  for (const id of ids) {
    if (SPRITESHEET_IDS.has(id)) getSpriteSheet(id);
  }
}

/**
 * Draws the current animated frame of a character's 4-frame horizontal sprite strip.
 * Returns true if drawn, or false if the strip is still loading (caller can draw static fallback).
 */
export function drawSpriteSheetFrame(ctx, id, x, y, size, timeSec, opts = {}) {
  const img = getSpriteSheet(id);
  if (!img) return false;

  const {
    phaseOffset = 0,
    fps = 5.2,
    frozen = false,
    throwing = false,
    casting = false,
    flipX = false,
    anchor = "bottom",
    hitFlash = 0,
    scale = 1,
  } = opts;

  const effectiveFps = throwing ? fps * 1.45 : (casting ? fps * 1.55 : fps);
  let frameIdx = 0;
  if (!frozen) {
    const raw = Math.floor((timeSec * effectiveFps) + (phaseOffset * FRAME_COUNT));
    frameIdx = ((raw % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;
  }

  const sx = frameIdx * FRAME_W;
  const drawSize = size * scale;
  const castPulse = casting ? (1 + 0.055 * Math.sin(timeSec * 16)) : 1;

  ctx.save();
  ctx.translate(x, y);
  if (flipX) ctx.scale(-1, 1);
  if (casting) ctx.scale(castPulse, castPulse);

  const dx = -drawSize * 0.5;
  const dy = anchor === "center" ? -drawSize * 0.5 : -drawSize * FOOT_BASELINE_RATIO;
  ctx.drawImage(img, sx, 0, FRAME_W, FRAME_H, dx, dy, drawSize, drawSize);

  if (hitFlash > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = Math.min(0.65, hitFlash * 0.52);
    ctx.drawImage(img, sx, 0, FRAME_W, FRAME_H, dx, dy, drawSize, drawSize);
    ctx.restore();
  }

  ctx.restore();
  return true;
}

// Preload Starter 5 + all 4 Stage Bosses immediately for instant Home & Battle startup.
preloadSpriteSheets([
  "kaelis-gearhart",
  "ember-scout",
  "brinelle-frost",
  "coin-sprite",
  "iron-striker",
  "king-chomper",
  "glacier-golem",
  "hexweaver",
  "slime-monarch",
]);
