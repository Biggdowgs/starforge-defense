import { CHAMPION_MAP, TRANSCENDENT_MODES, UTILITY_COOLDOWNS, getChampionSprite, getChampionBattleSprite } from "./data.js?v=0.6.13";
import { drawEnemyCreature, getEnemyKind, getMobSpriteTop, getMobSpriteSize, getMobSpriteKey, getBossSpriteImage } from "./enemyArt.js?v=0.6.13";
import { consumeBattleMotionImpulse } from "./live25d.js?v=0.6.13";
import { drawPuppetKaelis, hasPuppetChampion } from "./puppets.js?v=0.6.13";
import {
  ROWS,
  COLS,
  TRACK_POINTS,
  SOLO_BOARD_BOUNDS,
  PVP_AI_VIEWPORT,
  PVP_PLAYER_VIEWPORT,
  COOP_TOP_BOARD,
  COOP_BOT_BOARD,
  COOP_TOP_TRACK,
  COOP_BOT_TRACK,
  getTrackPosition,
  getTileCenter,
} from "./engine.js?v=0.6.13";

const imageCache = new Map();

function getImage(src) {
  if (!src) return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function preloadDeckSprites(deck) {
  const stars = [1, 3, 5, 7];
  for (const id of deck) {
    getImage(getChampionBattleSprite(id));
    for (const s of stars) getImage(getChampionSprite(id, s));
    if (CHAMPION_MAP[id] && CHAMPION_MAP[id].transcendent) getImage(getChampionSprite(id, 6));
  }
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 400;
    this.height = 500;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    // v0.6.1: per-tile cartoon squash-and-stretch & gentle sway springs
    this.chibiSprings = new Map();
    this._lastSpringT = 0;
    this._frameDt = 1 / 60;
    this._frameMotion = { ix: 0, iy: 0, tiltX: 0, tiltY: 0, gyroFresh: false, impulseSeq: 0 };
    if (typeof window !== "undefined") window.__battleRenderer = this;
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(240, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._bgCacheKey = "";
  }

  // v0.6.4: True 1:1 square 5x3 battle tiles shared by rendering, track hugging & hit-testing
  getPlayerViewport(modeId) {
    const w = this.width;
    const h = this.height;
    const soloSquareAspect = (SOLO_BOARD_BOUNDS.width / COLS) / (SOLO_BOARD_BOUNDS.height / ROWS);
    if (modeId === "pvp") {
      const vpTop = PVP_PLAYER_VIEWPORT.top * h;
      const vpH = PVP_PLAYER_VIEWPORT.height * h;
      const availW = w * 0.92;
      const availH = vpH * 0.92;
      const vw = Math.min(availW, availH / soloSquareAspect);
      const vh = vw * soloSquareAspect;
      return { x: (w - vw) * 0.5, y: vpTop + (vpH - vh) * 0.5, w: vw, h: vh };
    }
    if (modeId === "coop") {
      const coopSquareAspect = (COOP_BOT_BOARD.width / COLS) / (COOP_BOT_BOARD.height / ROWS);
      const availW = w * 0.92;
      const availH = h * 0.92;
      const vw = Math.min(availW, availH / coopSquareAspect);
      const vh = vw * coopSquareAspect;
      return { x: (w - vw) * 0.5, y: (h - vh) * 0.52, w: vw, h: vh };
    }
    const availW = w * 0.92;
    const availH = h * 0.88;
    const vw = Math.min(availW, availH / soloSquareAspect);
    const vh = vw * soloSquareAspect;
    return { x: (w - vw) * 0.5, y: (h - vh) * 0.5, w: vw, h: vh };
  }

  getAiViewport() {
    const w = this.width;
    const h = this.height;
    const soloSquareAspect = (SOLO_BOARD_BOUNDS.width / COLS) / (SOLO_BOARD_BOUNDS.height / ROWS);
    const vpTop = PVP_AI_VIEWPORT.top * h;
    const vpH = PVP_AI_VIEWPORT.height * h;
    const availW = w * 0.90;
    const availH = vpH * 0.90;
    const vw = Math.min(availW, availH / soloSquareAspect);
    const vh = vw * soloSquareAspect;
    return { x: (w - vw) * 0.5, y: vpTop + (vpH - vh) * 0.54, w: vw, h: vh };
  }

  getPlayerBoardPixelRect(modeId) {
    const vp = this.getPlayerViewport(modeId);
    const b = modeId === "coop" ? COOP_BOT_BOARD : SOLO_BOARD_BOUNDS;
    return {
      x: vp.x + b.left * vp.w,
      y: vp.y + b.top * vp.h,
      w: b.width * vp.w,
      h: b.height * vp.h,
    };
  }

  hitTestTile(px, py, modeId = 'blitz') {
    const rect = this.getPlayerBoardPixelRect(modeId);
    if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return -1;
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((px - rect.x) / rect.w) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((py - rect.y) / rect.h) * ROWS)));
    return r * COLS + c;
  }

  // v0.6.9: Pixel rect of the Rival (PvP) / Partner (Co-op) top 5x3 board; null in Solo.
  getAiBoardPixelRect(modeId) {
    if (modeId === "pvp") {
      const vp = this.getAiViewport();
      const b = SOLO_BOARD_BOUNDS;
      return { x: vp.x + b.left * vp.w, y: vp.y + b.top * vp.h, w: b.width * vp.w, h: b.height * vp.h };
    }
    if (modeId === "coop") {
      const vp = this.getPlayerViewport("coop");
      const b = COOP_TOP_BOARD;
      return { x: vp.x + b.left * vp.w, y: vp.y + b.top * vp.h, w: b.width * vp.w, h: b.height * vp.h };
    }
    return null;
  }

  // v0.6.9: Hit-test the read-only Rival / Partner board (returns tile index or -1).
  hitTestAiTile(px, py, modeId = 'blitz') {
    const rect = this.getAiBoardPixelRect(modeId);
    if (!rect) return -1;
    if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return -1;
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((px - rect.x) / rect.w) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((py - rect.y) / rect.h) * ROWS)));
    return r * COLS + c;
  }

  // v0.6.9: Subtle selection ring around the inspected Rival / Partner tile.
  drawAiInspectHighlight(ctx, match, uiState) {
    if (!uiState || !(uiState.inspectAiIdx >= 0) || !match.ai) return;
    const rect = this.getAiBoardPixelRect(match.modeId);
    if (!rect) return;
    const idx = uiState.inspectAiIdx;
    const cw = rect.w / COLS, ch = rect.h / ROWS;
    const c = idx % COLS, rr = Math.floor(idx / COLS);
    const x = rect.x + c * cw, y = rect.y + rr * ch;
    const coop = match.modeId === "coop";
    const col = coop ? "52, 211, 153" : "251, 113, 133";
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 220);
    ctx.save();
    ctx.shadowColor = "rgba(" + col + ", 0.95)";
    ctx.shadowBlur = 10 + 6 * pulse;
    ctx.strokeStyle = "rgba(" + col + ", " + (0.75 + 0.25 * pulse).toFixed(3) + ")";
    ctx.lineWidth = 3;
    this.roundRect(ctx, x + 2, y + 2, cw - 4, ch - 4, 7);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.2;
    this.roundRect(ctx, x + 5, y + 5, cw - 10, ch - 10, 5);
    ctx.stroke();
    ctx.restore();
  }

  // Alias kept for callers that use render().
  render(match, uiState) {
    this.draw(match, uiState);
  }

  // v0.6.1: Pre-render static 2.5D sunlit cartoon meadow & outer diorama scenery to an offscreen canvas for 60fps
  ensureBgCache(modeId) {
    const w = this.width;
    const h = this.height;
    const key = w + "x" + h + "@" + this.dpr + ":" + (modeId || "solo");
    if (this._bgCanvas && this._bgCacheKey === key) return this._bgCanvas;
    const off = this._bgCanvas || document.createElement("canvas");
    off.width = Math.floor(w * this.dpr);
    off.height = Math.floor(h * this.dpr);
    const c = off.getContext("2d");
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Sunlit emerald-to-teal meadow base
    const bg = c.createRadialGradient(w * 0.42, h * 0.28, 14, w * 0.5, h * 0.52, Math.max(w, h) * 0.82);
    bg.addColorStop(0, "#4ade80");
    bg.addColorStop(0.38, "#10b981");
    bg.addColorStop(0.78, "#0d9488");
    bg.addColorStop(1, "#0f766e");
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    // Soft terraced meadow contour hills for 2.5D depth
    c.save();
    c.fillStyle = "rgba(167, 243, 208, 0.12)";
    c.beginPath();
    c.ellipse(w * 0.22, h * 0.14, w * 0.42, h * 0.16, -0.14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(6, 95, 70, 0.14)";
    c.beginPath();
    c.ellipse(w * 0.82, h * 0.88, w * 0.46, h * 0.18, 0.12, 0, Math.PI * 2);
    c.fill();

    // Warm upper-left directional sunbeam wash (consistent lighting for all 2.5D cast shadows)
    const sun = c.createRadialGradient(w * 0.18, h * 0.08, 6, w * 0.18, h * 0.08, Math.max(w, h) * 0.65);
    sun.addColorStop(0, "rgba(254, 249, 195, 0.30)");
    sun.addColorStop(0.45, "rgba(187, 247, 208, 0.10)");
    sun.addColorStop(1, "rgba(16, 185, 129, 0)");
    c.fillStyle = sun;
    c.fillRect(0, 0, w, h);

    // Subtle meadow grass blades & dappled shade patches
    const tufts = [
      [0.06, 0.14], [0.94, 0.14], [0.05, 0.34], [0.95, 0.36],
      [0.05, 0.64], [0.95, 0.62], [0.07, 0.86], [0.93, 0.86],
      [0.24, 0.05], [0.50, 0.04], [0.76, 0.05],
      [0.26, 0.95], [0.52, 0.96], [0.75, 0.95],
    ];
    for (const [tx, ty] of tufts) {
      const gx = tx * w;
      const gy = ty * h;
      c.fillStyle = "rgba(6, 78, 59, 0.18)";
      c.beginPath();
      c.ellipse(gx + 1.5, gy + 2, 10, 4.2, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "rgba(167, 243, 208, 0.38)";
      c.lineWidth = 1.4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(gx - 4, gy + 1); c.quadraticCurveTo(gx - 6, gy - 4, gx - 3, gy - 6);
      c.moveTo(gx, gy + 1); c.quadraticCurveTo(gx + 1, gy - 5, gx + 2, gy - 7);
      c.moveTo(gx + 4, gy + 1); c.quadraticCurveTo(gx + 6, gy - 3, gx + 7, gy - 5);
      c.stroke();
    }

    // Outer-perimeter 2.5D cartoon diorama scenery (strictly outside gameplay track)
    const isSplit = modeId === "pvp";
    const s = Math.min(w, h) / 420;

    // Helper: 2.5D Mossy Stepping Stone
    const drawStone = (x, y, rx, ry, col = "#94a3b8") => {
      c.save();
      // Ground shadow
      c.fillStyle = "rgba(4, 47, 46, 0.32)";
      c.beginPath();
      c.ellipse(x + 2, y + 4.5, rx * 1.05, ry * 0.95, 0, 0, Math.PI * 2);
      c.fill();
      // 3D front lip
      c.fillStyle = "#475569";
      c.strokeStyle = "#1e293b";
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(x, y + 3, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Top bevel
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Sunlit highlight
      c.fillStyle = "rgba(255, 255, 255, 0.38)";
      c.beginPath();
      c.ellipse(x - rx * 0.25, y - ry * 0.25, rx * 0.42, ry * 0.32, -0.2, 0, Math.PI * 2);
      c.fill();
      // Little moss cap
      c.fillStyle = "#22c55e";
      c.beginPath();
      c.ellipse(x + rx * 0.28, y - ry * 0.15, rx * 0.32, ry * 0.26, 0.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    // Helper: 2.5D Stylized Cartoon Bush with blossoms
    const drawBush = (x, y, r, flowerCol = "#fde047") => {
      c.save();
      // Cast shadow down-right
      c.fillStyle = "rgba(4, 47, 46, 0.36)";
      c.beginPath();
      c.ellipse(x + r * 0.22, y + r * 0.48, r * 1.18, r * 0.52, 0, 0, Math.PI * 2);
      c.fill();
      // Back dark-emerald base puff
      c.fillStyle = "#047857";
      c.strokeStyle = "#064e3b";
      c.lineWidth = 2.0;
      c.beginPath();
      c.arc(x - r * 0.48, y + r * 0.08, r * 0.62, 0, Math.PI * 2);
      c.arc(x + r * 0.48, y + r * 0.1, r * 0.58, 0, Math.PI * 2);
      c.arc(x, y - r * 0.18, r * 0.72, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Sunlit upper-left foliage puff
      c.fillStyle = "#22c55e";
      c.beginPath();
      c.arc(x - r * 0.38, y - r * 0.05, r * 0.48, 0, Math.PI * 2);
      c.arc(x + r * 0.1, y - r * 0.24, r * 0.52, 0, Math.PI * 2);
      c.fill();
      // Lime highlight dots
      c.fillStyle = "#86efac";
      c.beginPath();
      c.arc(x - r * 0.26, y - r * 0.32, r * 0.2, 0, Math.PI * 2);
      c.arc(x + r * 0.24, y - r * 0.22, r * 0.15, 0, Math.PI * 2);
      c.fill();
      // Cute blossoms
      if (flowerCol) {
        c.fillStyle = flowerCol;
        c.beginPath();
        c.arc(x - r * 0.42, y + r * 0.06, 2.2 * s, 0, Math.PI * 2);
        c.arc(x + r * 0.34, y - r * 0.06, 2.0 * s, 0, Math.PI * 2);
        c.arc(x + r * 0.02, y + r * 0.18, 1.8 * s, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    // Helper: 2.5D Layered Cartoon Tree with shaded trunk & cast shadow
    const drawTree = (x, y, r) => {
      c.save();
      // Cast shadow on meadow floor (down-right)
      c.fillStyle = "rgba(4, 47, 46, 0.38)";
      c.beginPath();
      c.ellipse(x + r * 0.42, y + r * 0.85, r * 1.05, r * 0.45, 0.12, 0, Math.PI * 2);
      c.fill();
      // Chunky 2.5D tree trunk
      c.fillStyle = "#78350f";
      c.strokeStyle = "#451a03";
      c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(x - r * 0.22, y + r * 0.15);
      c.lineTo(x - r * 0.28, y + r * 0.82);
      c.quadraticCurveTo(x, y + r * 0.96, x + r * 0.28, y + r * 0.82);
      c.lineTo(x + r * 0.22, y + r * 0.15);
      c.closePath();
      c.fill();
      c.stroke();
      // Trunk warm left highlight
      c.fillStyle = "#b45309";
      c.fillRect(x - r * 0.16, y + r * 0.22, r * 0.12, r * 0.54);
      // Lower canopy shadow layer
      c.fillStyle = "#047857";
      c.strokeStyle = "#064e3b";
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(x - r * 0.52, y + r * 0.08, r * 0.62, 0, Math.PI * 2);
      c.arc(x + r * 0.52, y + r * 0.1, r * 0.60, 0, Math.PI * 2);
      c.arc(x, y - r * 0.22, r * 0.78, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      // Mid lush green canopy
      c.fillStyle = "#16a34a";
      c.beginPath();
      c.arc(x - r * 0.36, y - r * 0.06, r * 0.52, 0, Math.PI * 2);
      c.arc(x + r * 0.32, y - r * 0.04, r * 0.48, 0, Math.PI * 2);
      c.arc(x - r * 0.05, y - r * 0.34, r * 0.58, 0, Math.PI * 2);
      c.fill();
      // Sunlit lime top crown
      c.fillStyle = "#4ade80";
      c.beginPath();
      c.arc(x - r * 0.18, y - r * 0.38, r * 0.40, 0, Math.PI * 2);
      c.arc(x + r * 0.18, y - r * 0.24, r * 0.26, 0, Math.PI * 2);
      c.fill();
      // Specular leaf gleam
      c.fillStyle = "rgba(220, 252, 231, 0.75)";
      c.beginPath();
      c.arc(x - r * 0.28, y - r * 0.52, r * 0.15, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    // v0.6.12: remember scenery anchors so the live overlay can sway / twinkle them
    const scenery = [];
    const rec = (kind, x, y, sz, col) => { scenery.push({ kind, x, y, sz: sz || 8, col: col || "#ffffff" }); };

    // Helper: 2.5D Glowing Crystal Cluster
    const drawCrystal = (x, y, sz, mainCol, lightCol) => {
      c.save();
      const glow = c.createRadialGradient(x, y, 1, x, y, sz * 1.9);
      glow.addColorStop(0, this.hexA(mainCol, 0.38));
      glow.addColorStop(1, this.hexA(mainCol, 0));
      c.fillStyle = glow;
      c.beginPath();
      c.ellipse(x, y + sz * 0.25, sz * 1.6, sz * 0.9, 0, 0, Math.PI * 2);
      c.fill();
      // Cast shadow
      c.fillStyle = "rgba(4, 47, 46, 0.35)";
      c.beginPath();
      c.ellipse(x + 2, y + sz * 0.38, sz * 0.95, sz * 0.4, 0, 0, Math.PI * 2);
      c.fill();
      const shard = (ox, oy, sw, sh, tilt) => {
        c.save();
        c.translate(x + ox, y + oy);
        c.rotate(tilt);
        c.beginPath();
        c.moveTo(0, -sh);
        c.lineTo(sw, -sh * 0.25);
        c.lineTo(sw * 0.72, sh * 0.28);
        c.lineTo(-sw * 0.72, sh * 0.28);
        c.lineTo(-sw, -sh * 0.25);
        c.closePath();
        c.fillStyle = mainCol;
        c.fill();
        // Left sunlit facet
        c.beginPath();
        c.moveTo(0, -sh);
        c.lineTo(0, sh * 0.28);
        c.lineTo(-sw * 0.72, sh * 0.28);
        c.lineTo(-sw, -sh * 0.25);
        c.closePath();
        c.fillStyle = lightCol;
        c.fill();
        c.strokeStyle = "#0f172a";
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(0, -sh);
        c.lineTo(sw, -sh * 0.25);
        c.lineTo(sw * 0.72, sh * 0.28);
        c.lineTo(-sw * 0.72, sh * 0.28);
        c.lineTo(-sw, -sh * 0.25);
        c.closePath();
        c.stroke();
        c.restore();
      };
      shard(-sz * 0.48, sz * 0.08, sz * 0.34, sz * 0.72, -0.32);
      shard(sz * 0.48, sz * 0.12, sz * 0.30, sz * 0.62, 0.34);
      shard(0, 0, sz * 0.42, sz * 1.05, 0.04);
      c.restore();
    };

    // Helper: Tiny Wildflower Cluster
    const drawFlowers = (x, y, col) => {
      c.save();
      const pts = [[0, 0], [6, 3], [-5, 4]];
      for (const [dx, dy] of pts) {
        c.fillStyle = col;
        c.beginPath();
        c.arc(x + dx, y + dy, 2.3, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#fef08a";
        c.beginPath();
        c.arc(x + dx, y + dy, 1.0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    if (!isSplit) {
      // Corner & perimeter trees (well outside the zoomed-out track)
      drawTree(w * 0.065, h * 0.065, 16 * s);
      rec("Tree", w * 0.065, h * 0.065, 16 * s);
      drawTree(w * 0.935, h * 0.065, 15 * s);
      rec("Tree", w * 0.935, h * 0.065, 15 * s);
      drawTree(w * 0.055, h * 0.91, 15 * s);
      rec("Tree", w * 0.055, h * 0.91, 15 * s);
      drawTree(w * 0.945, h * 0.90, 16 * s);
      rec("Tree", w * 0.945, h * 0.90, 16 * s);

      // Top scenic border bushes & stepping stones
      drawBush(w * 0.24, h * 0.042, 11 * s, "#f472b6");
      rec("Bush", w * 0.24, h * 0.042, 11 * s, "#f472b6");
      drawBush(w * 0.76, h * 0.042, 11 * s, "#fde047");
      rec("Bush", w * 0.76, h * 0.042, 11 * s, "#fde047");
      drawStone(w * 0.43, h * 0.045, 9 * s, 5 * s);
      drawStone(w * 0.56, h * 0.042, 7 * s, 4 * s, "#cbd5e1");

      // Outer left & right flank bushes & crystals
      drawBush(w * 0.036, h * 0.42, 10 * s, "#38bdf8");
      rec("Bush", w * 0.036, h * 0.42, 10 * s, "#38bdf8");
      drawBush(w * 0.964, h * 0.44, 10 * s, "#fb7185");
      rec("Bush", w * 0.964, h * 0.44, 10 * s, "#fb7185");
      drawCrystal(w * 0.045, h * 0.68, 9 * s, "#06b6d4", "#a5f3fc");
      rec("Crystal", w * 0.045, h * 0.68, 9 * s, "#06b6d4", "#a5f3fc");
      drawCrystal(w * 0.955, h * 0.68, 9 * s, "#a855f7", "#e9d5ff");
      rec("Crystal", w * 0.955, h * 0.68, 9 * s, "#a855f7", "#e9d5ff");

      // Bottom scenic meadow border
      drawBush(w * 0.22, h * 0.955, 11 * s, "#fde047");
      rec("Bush", w * 0.22, h * 0.955, 11 * s, "#fde047");
      drawBush(w * 0.78, h * 0.955, 11 * s, "#f472b6");
      rec("Bush", w * 0.78, h * 0.955, 11 * s, "#f472b6");
      drawStone(w * 0.46, h * 0.952, 10 * s, 5.2 * s);
      drawStone(w * 0.57, h * 0.958, 7 * s, 4 * s, "#cbd5e1");
      drawCrystal(w * 0.34, h * 0.948, 7.5 * s, "#f59e0b", "#fef08a");
      rec("Crystal", w * 0.34, h * 0.948, 7.5 * s, "#f59e0b", "#fef08a");

      // Scattered wildflowers
      drawFlowers(w * 0.14, h * 0.055, "#ffffff");
      rec("Flowers", w * 0.14, h * 0.055, "#ffffff");
      drawFlowers(w * 0.85, h * 0.055, "#f472b6");
      rec("Flowers", w * 0.85, h * 0.055, "#f472b6");
      drawFlowers(w * 0.04, h * 0.26, "#fde047");
      rec("Flowers", w * 0.04, h * 0.26, "#fde047");
      drawFlowers(w * 0.96, h * 0.27, "#ffffff");
      rec("Flowers", w * 0.96, h * 0.27, "#ffffff");
      drawFlowers(w * 0.14, h * 0.94, "#38bdf8");
      rec("Flowers", w * 0.14, h * 0.94, "#38bdf8");
      drawFlowers(w * 0.86, h * 0.94, "#fde047");
      rec("Flowers", w * 0.86, h * 0.94, "#fde047");

      // v0.6.4: Extra sunlit meadow diorama details above & below the square 5x3 arena in Solo mode
      if (modeId !== "coop") {
        const vp = this.getPlayerViewport(modeId);
        const topRoom = vp.y;
        const botTop = vp.y + vp.h;
        const botRoom = h - botTop;
        if (topRoom > 58) {
          const ty = topRoom * 0.56;
          drawTree(w * 0.18, ty, 15 * s);
          rec("Tree", w * 0.18, ty, 15 * s);
          drawTree(w * 0.82, ty, 14 * s);
          rec("Tree", w * 0.82, ty, 14 * s);
          drawBush(w * 0.36, ty + 6 * s, 10 * s, "#fde047");
          rec("Bush", w * 0.36, ty + 6 * s, 10 * s, "#fde047");
          drawBush(w * 0.64, ty + 4 * s, 10.5 * s, "#f472b6");
          rec("Bush", w * 0.64, ty + 4 * s, 10.5 * s, "#f472b6");
          drawStone(w * 0.50, ty + 8 * s, 11 * s, 5.5 * s, "#cbd5e1");
          drawCrystal(w * 0.29, ty - 2 * s, 7.5 * s, "#06b6d4", "#a5f3fc");
          rec("Crystal", w * 0.29, ty - 2 * s, 7.5 * s, "#06b6d4", "#a5f3fc");
          drawFlowers(w * 0.43, ty - 2 * s, "#ffffff");
          rec("Flowers", w * 0.43, ty - 2 * s, "#ffffff");
          drawFlowers(w * 0.72, ty + 10 * s, "#fde047");
          rec("Flowers", w * 0.72, ty + 10 * s, "#fde047");
        }
        if (botRoom > 58) {
          const by2 = botTop + botRoom * 0.48;
          drawTree(w * 0.16, by2, 14.5 * s);
          rec("Tree", w * 0.16, by2, 14.5 * s);
          drawTree(w * 0.84, by2, 15 * s);
          rec("Tree", w * 0.84, by2, 15 * s);
          drawBush(w * 0.35, by2 - 2 * s, 10.5 * s, "#38bdf8");
          rec("Bush", w * 0.35, by2 - 2 * s, 10.5 * s, "#38bdf8");
          drawBush(w * 0.65, by2, 10 * s, "#fde047");
          rec("Bush", w * 0.65, by2, 10 * s, "#fde047");
          drawStone(w * 0.50, by2 - 4 * s, 11 * s, 5.5 * s);
          drawCrystal(w * 0.73, by2 + 6 * s, 7.5 * s, "#a855f7", "#e9d5ff");
          rec("Crystal", w * 0.73, by2 + 6 * s, 7.5 * s, "#a855f7", "#e9d5ff");
          drawFlowers(w * 0.26, by2 + 6 * s, "#f472b6");
          rec("Flowers", w * 0.26, by2 + 6 * s, "#f472b6");
          drawFlowers(w * 0.57, by2 + 8 * s, "#ffffff");
          rec("Flowers", w * 0.57, by2 + 8 * s, "#ffffff");
        }
      }
    } else {
      // Compact corner scenery for PvP split-screen
      drawBush(w * 0.035, h * 0.08, 9 * s, "#fde047");
      rec("Bush", w * 0.035, h * 0.08, 9 * s, "#fde047");
      drawBush(w * 0.965, h * 0.08, 9 * s, "#f472b6");
      rec("Bush", w * 0.965, h * 0.08, 9 * s, "#f472b6");
      drawBush(w * 0.035, h * 0.94, 10 * s, "#38bdf8");
      rec("Bush", w * 0.035, h * 0.94, 10 * s, "#38bdf8");
      drawBush(w * 0.965, h * 0.94, 10 * s, "#fde047");
      rec("Bush", w * 0.965, h * 0.94, 10 * s, "#fde047");
      drawCrystal(w * 0.035, h * 0.54, 7.5 * s, "#06b6d4", "#a5f3fc");
      rec("Crystal", w * 0.035, h * 0.54, 7.5 * s, "#06b6d4", "#a5f3fc");
      drawCrystal(w * 0.965, h * 0.54, 7.5 * s, "#a855f7", "#e9d5ff");
      rec("Crystal", w * 0.965, h * 0.54, 7.5 * s, "#a855f7", "#e9d5ff");
    }
    c.restore();

    this._bgCanvas = off;
    this._bgCacheKey = key;
    this._scenery = scenery;
    this._sceneryMode = modeId || "solo";
    return off;
  }

  // v0.6.12: lightweight animated overlay on top of the cached meadow background
  drawLivingScenery(ctx, match) {
    const list = this._scenery || [];
    const t = performance.now() / 1000;
    const w = this.width, h = this.height;
    ctx.save();
    for (let k = 0; k < list.length; k++) {
      const it = list[k];
      const ph = k * 1.37;
      if (it.kind === "Tree") {
        // swaying leaf clusters riding on the cached canopy
        const sway = Math.sin(t * 1.5 + ph);
        const r = it.sz;
        ctx.save();
        ctx.translate(it.x, it.y + r * 0.55);
        ctx.rotate(sway * 0.07);
        ctx.translate(-it.x, -(it.y + r * 0.55));
        ctx.fillStyle = "rgba(134, 239, 172, 0.55)";
        ctx.beginPath();
        ctx.ellipse(it.x - r * 0.42 + sway * 1.2, it.y - r * 0.18, r * 0.26, r * 0.16, -0.5 + sway * 0.2, 0, Math.PI * 2);
        ctx.ellipse(it.x + r * 0.40 + sway * 1.2, it.y - r * 0.05, r * 0.24, r * 0.15, 0.5 + sway * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(220, 252, 231, 0.6)";
        ctx.beginPath();
        ctx.ellipse(it.x - r * 0.12 + sway * 1.6, it.y - r * 0.5, r * 0.2, r * 0.12, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (it.kind === "Bush") {
        const sway = Math.sin(t * 1.9 + ph);
        ctx.save();
        ctx.translate(it.x, it.y + it.sz * 0.6);
        ctx.rotate(sway * 0.09);
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.beginPath();
        ctx.ellipse(sway * 1.0, -it.sz * 0.75, it.sz * 0.42, it.sz * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (it.kind === "Flowers") {
        const bob = Math.sin(t * 2.3 + ph);
        const col = typeof it.sz === "string" ? it.sz : "#ffffff";
        const pts = [[0, 0], [6, 3], [-5, 4]];
        for (let q = 0; q < pts.length; q++) {
          const [dx, dy] = pts[q];
          const b = Math.sin(t * 2.3 + ph + q * 0.9);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          ctx.arc(it.x + dx + b * 1.3, it.y + dy - Math.max(0, b) * 1.2, 2.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(it.x + dx + b * 1.3, it.y + dy - Math.max(0, b) * 1.2, 1.0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        void bob;
      } else if (it.kind === "Crystal") {
        // soft twinkle
        const tw = 0.5 + 0.5 * Math.sin(t * 3.2 + ph);
        const sz = it.sz;
        ctx.globalAlpha = 0.25 + 0.65 * tw;
        const g = ctx.createRadialGradient(it.x, it.y - sz * 0.3, 0, it.x, it.y - sz * 0.3, sz * 1.5);
        g.addColorStop(0, "rgba(255,255,255,0.85)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(it.x, it.y - sz * 0.3, sz * 1.5, 0, Math.PI * 2);
        ctx.fill();
        const ss = sz * (0.25 + 0.45 * tw);
        const sx = it.x + sz * 0.1, sy = it.y - sz * 0.75;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(sx, sy - ss * 1.6); ctx.quadraticCurveTo(sx, sy, sx + ss, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + ss * 1.6); ctx.quadraticCurveTo(sx, sy, sx - ss, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - ss * 1.6);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // drifting golden meadow motes
    for (let k = 0; k < 10; k++) {
      const sp = 0.035 + (k % 4) * 0.012;
      const fx = ((k * 0.173 + t * sp) % 1.1) - 0.05;
      const fy = 0.08 + ((k * 0.37) % 0.86) + Math.sin(t * 0.9 + k) * 0.025;
      const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.4 + k * 1.9));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(fx * w, fy * h, 1.6 + (k % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    void match;
  }

  draw(match, uiState) {
    const now = performance.now();
    const dt = this._lastSpringT ? Math.max(1 / 120, Math.min(1 / 20, (now - this._lastSpringT) / 1000)) : 1 / 60;
    this._lastSpringT = now;
    this._frameDt = dt;
    this._frameMotion = consumeBattleMotionImpulse();
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Draw cached 2.5D cartoon meadow & diorama scenery
    const bgCanvas = this.ensureBgCache(match.modeId);
    ctx.drawImage(bgCanvas, 0, 0, w, h);
    this.drawLivingScenery(ctx, match); // v0.6.12: swaying leaves, bobbing flowers, twinkling crystals & drifting motes

    if (match.modeId === "pvp") {
      this.drawPvp(ctx, match, uiState);
    } else if (match.modeId === "coop") {
      this.drawCoop(ctx, match, uiState);
    } else {
      const vp = this.getPlayerViewport(match.modeId);
      this.drawEngineInViewport(ctx, match.player, vp, uiState, true);
    }

    this.drawAiInspectHighlight(ctx, match, uiState);
    this.drawCrossEffects(ctx, match);
    this.drawBossHudBar(ctx, match);
  }

  drawPvp(ctx, match, uiState) {
    const w = this.width;
    const h = this.height;
    const aiVp = this.getAiViewport();
    const plVp = this.getPlayerViewport("pvp");

    this.drawEngineInViewport(ctx, match.ai, aiVp, null, false);
    this.drawEngineInViewport(ctx, match.player, plVp, uiState, true);

    // AI Opponent status pill at top
    const aiHearts = '❤️'.repeat(match.ai.lives) + '🖤'.repeat(Math.max(0, 3 - match.ai.lives));
    this.drawTopPill(ctx, w * 0.5, 13, match.aiLabel + '  •  SP ' + Math.floor(match.ai.sp) + '  •  ' + aiHearts, '#f43f5e');

    // Split-screen VS divider
    const divY = (PVP_AI_VIEWPORT.height + 0.01) * h;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(10, divY);
    ctx.lineTo(w - 10, divY);
    ctx.strokeStyle = "rgba(245, 185, 66, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, divY, 13, 0, Math.PI * 2);
    ctx.fillStyle = "#111624";
    ctx.fill();
    ctx.strokeStyle = "#f5b942";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fde047";
    ctx.font = "900 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("VS", w * 0.5, divY);
    ctx.restore();
  }

  drawCoop(ctx, match, uiState) {
    const w = this.width;
    const vp = this.getPlayerViewport("coop");

    // Draw top & bottom tracks converging into the Shared Center Lane
    this.drawPolylineTrack(ctx, COOP_TOP_TRACK, vp, match.ai.time, false);
    this.drawPolylineTrack(ctx, COOP_BOT_TRACK, vp, match.player.time, true);

    // Shared Center Lane label
    ctx.save();
    ctx.font = "800 9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(253, 224, 71, 0.85)";
    ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
    ctx.lineWidth = 2.4;
    const laneY = vp.y + 0.455 * vp.h - 14;
    ctx.strokeText("━━━ SHARED CO-OP BOSS LANE ━━━", w * 0.5, laneY);
    ctx.fillText("━━━ SHARED CO-OP BOSS LANE ━━━", w * 0.5, laneY);
    ctx.restore();

    // Top AI Partner board & bottom Player board
    this.drawBoard(ctx, match.ai, vp, null);
    this.drawLinks(ctx, match.ai, vp);
    this.drawUnits(ctx, match.ai, vp, null);
    this.drawTileStatusOverlays(ctx, match.ai, vp);

    this.drawBoard(ctx, match.player, vp, uiState);
    this.drawLinks(ctx, match.player, vp);
    this.drawUnits(ctx, match.player, vp, uiState);
    this.drawTileStatusOverlays(ctx, match.player, vp);

    // Draw enemies, projectiles & effects from both engines
    this.drawEnemies(ctx, match.ai, vp);
    this.drawEnemies(ctx, match.player, vp);
    this.drawProjectiles(ctx, match.ai, vp);
    this.drawProjectiles(ctx, match.player, vp);
    this.drawEffects(ctx, match.ai, vp);
    this.drawEffects(ctx, match.player, vp);
    this.drawBossTelegraphs(ctx, match.ai, vp);
    this.drawBossTelegraphs(ctx, match.player, vp);
    if (uiState) this.drawDragGhost(ctx, match.player, vp, uiState);

    // AI Partner top pill
    this.drawTopPill(ctx, w * 0.5, 13, match.aiLabel + '  •  SP ' + Math.floor(match.ai.sp) + '  •  SHARED CO-OP', '#34d399');
  }

  drawTopPill(ctx, cx, cy, text, accentColor) {
    ctx.save();
    ctx.font = "800 10px sans-serif";
    const tw = ctx.measureText(text).width + 18;
    ctx.fillStyle = "rgba(11, 14, 23, 0.88)";
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.3;
    this.roundRect(ctx, cx - tw / 2, cy - 10, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f1f5f9";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy);
    ctx.restore();
  }

  drawEngineInViewport(ctx, engine, vp, uiState, interactive) {
    this.drawPolylineTrack(ctx, engine.trackPoints, vp, engine.time, true);
    this.drawBoard(ctx, engine, vp, interactive ? uiState : null);
    this.drawLinks(ctx, engine, vp);
    this.drawUnits(ctx, engine, vp, interactive ? uiState : null);
    this.drawTileStatusOverlays(ctx, engine, vp);
    this.drawAcidPools(ctx, engine, vp);
    this.drawEnemies(ctx, engine, vp);
    this.drawProjectiles(ctx, engine, vp);
    this.drawEffects(ctx, engine, vp);
    this.drawBossTelegraphs(ctx, engine, vp);
    if (interactive && uiState) this.drawDragGhost(ctx, engine, vp, uiState);
  }

  getBoardRectPx(b, vp) {
    const bx = vp.x + b.left * vp.w;
    const by = vp.y + b.top * vp.h;
    const bw = b.width * vp.w;
    const bh = b.height * vp.h;
    return { bx, by, bw, bh, cellW: bw / COLS, cellH: bh / ROWS };
  }

  vpToPx(nx, ny, vp) {
    return { x: vp.x + nx * vp.w, y: vp.y + ny * vp.h };
  }

  drawPolylineTrack(ctx, trackPts, vp, time, drawExit) {
    const pts = trackPts.map((p) => this.vpToPx(p.x, p.y, vp));
    const scale = Math.min(vp.w, vp.h);
    const roadW = Math.max(14, Math.min(24, scale * 0.058));
    const lipH = Math.max(4, Math.min(6, scale * 0.014));
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const tracePath = (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x + ox, pts[i].y + oy);
    };

    // 1. Soft 2.5D cast shadow on the meadow below the raised stone road
    tracePath(2.5, lipH + 3.5);
    ctx.strokeStyle = "rgba(4, 47, 46, 0.40)";
    ctx.lineWidth = roadW + 8;
    ctx.stroke();

    // 2. Extruded 3D stone/earth front-edge wall
    tracePath(0, lipH);
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = roadW + 6.5;
    ctx.stroke();
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = roadW + 2.5;
    ctx.stroke();

    // 3. Top road surface with chunky cartoon outline & warm golden-sandstone bevel
    tracePath(0, 0);
    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = roadW + 6;
    ctx.stroke();

    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = roadW + 1.8;
    ctx.stroke();

    // Sunlit sandy-cream cobblestone track center
    ctx.strokeStyle = "#fde68a";
    ctx.lineWidth = Math.max(9, roadW - 3.6);
    ctx.stroke();

    // Subtle upper specular highlight along the raised stone track
    tracePath(-0.5, -1.5);
    ctx.strokeStyle = "rgba(255, 251, 235, 0.42)";
    ctx.lineWidth = Math.max(3, (roadW - 6) * 0.45);
    ctx.stroke();

    // Animated center stepping-stone dash
    tracePath(0, 0);
    ctx.setLineDash([6, 12]);
    ctx.lineDashOffset = -time * 24;
    ctx.strokeStyle = "rgba(180, 83, 9, 0.34)";
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.setLineDash([]);

    // Cartoon directional chevron arrows marching along each segment
    ctx.lineWidth = 2.2;
    const chevSpacing = 36;
    const chevShift = (time * 20) % chevSpacing;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x;
      const ay = pts[i].y;
      const bx = pts[i + 1].x;
      const by = pts[i + 1].y;
      const segLen = Math.hypot(bx - ax, by - ay);
      if (segLen < 24) continue;
      const ux = (bx - ax) / segLen;
      const uy = (by - ay) / segLen;
      const ang = Math.atan2(uy, ux);
      for (let d = 14 + chevShift; d < segLen - 14; d += chevSpacing) {
        const cx = ax + ux * d;
        const cy = ay + uy * d;
        // v0.6.12: march-pulse — each chevron brightens in a wave travelling along the path
        const wave = 0.5 + 0.5 * Math.sin(time * 5.5 - (i * 3 + d / chevSpacing) * 1.1);
        ctx.strokeStyle = "rgba(146, 64, 14, " + (0.32 + 0.5 * wave).toFixed(3) + ")";
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        const cs = 0.9 + 0.25 * wave;
        ctx.scale(cs, cs);
        ctx.beginPath();
        ctx.moveTo(-3.5, -3.5);
        ctx.lineTo(2.5, 0);
        ctx.lineTo(-3.5, 3.5);
        ctx.stroke();
        ctx.restore();
      }
    }

    const pRad = Math.max(11, Math.min(15, scale * 0.036));
    this.drawPortal(ctx, pts[0].x, pts[0].y, "#38bdf8", "IN", pRad, time);
    if (drawExit) {
      const last = pts[pts.length - 1];
      this.drawPortal(ctx, last.x, last.y, "#fb7185", "EXIT", pRad, time);
    }
    ctx.restore();
  }

  // v0.6.1: Chunky 2.5D stone & crystal archway portal with cast shadow & swirling energy vortex
  drawPortal(ctx, x, y, color, label, rad = 13, time = 0) {
    ctx.save();
    const bw = rad * 1.45;
    const bh = rad * 1.35;

    // Cast ground shadow down-right
    ctx.fillStyle = "rgba(4, 47, 46, 0.42)";
    ctx.beginPath();
    ctx.ellipse(x + 3.5, y + rad * 0.52, bw * 1.05, rad * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D beveled stone plinth base
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.0;
    this.roundRect(ctx, x - bw, y + rad * 0.14, bw * 2, rad * 0.44, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    this.roundRect(ctx, x - bw, y + rad * 0.02, bw * 2, rad * 0.28, 4);
    ctx.fill();
    ctx.stroke();

    // Outer 2.5D stone archway frame (extruded back rim + bright front arch)
    ctx.beginPath();
    ctx.arc(x, y - bh * 0.18, rad * 1.12, Math.PI, 0, false);
    ctx.lineTo(x + rad * 1.12, y + rad * 0.22);
    ctx.lineTo(x - rad * 1.12, y + rad * 0.22);
    ctx.closePath();
    ctx.fillStyle = "#64748b";
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Highlighted left stone bevel on arch
    ctx.beginPath();
    ctx.arc(x - 1, y - bh * 0.22, rad * 0.96, Math.PI * 1.06, Math.PI * 1.65, false);
    ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Glowing swirling energy vortex inside the archway
    const vx = x;
    const vy = y - bh * 0.08;
    const vr = rad * 0.76;
    const vg = ctx.createRadialGradient(vx, vy, 1, vx, vy, vr);
    vg.addColorStop(0, "#ffffff");
    vg.addColorStop(0.42, color);
    vg.addColorStop(1, "#0f172a");
    ctx.beginPath();
    ctx.arc(vx, vy, vr, Math.PI, 0, false);
    ctx.lineTo(vx + vr, y + rad * 0.16);
    ctx.lineTo(vx - vr, y + rad * 0.16);
    ctx.closePath();
    ctx.fillStyle = vg;
    ctx.fill();

    // Animated energy swirl arcs
    ctx.save();
    ctx.translate(vx, vy + 1);
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, vr * 0.56, 0.2, 2.0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, vr * 0.34, 3.2, 5.1);
    ctx.stroke();
    ctx.restore();

    // Top crystal keystone gem
    ctx.beginPath();
    ctx.moveTo(x, y - bh * 0.18 - rad * 1.28);
    ctx.lineTo(x + 4.5, y - bh * 0.18 - rad * 0.92);
    ctx.lineTo(x, y - bh * 0.18 - rad * 0.64);
    ctx.lineTo(x - 4.5, y - bh * 0.18 - rad * 0.92);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Crisp IN / EXIT badge on front plinth
    const pillW = Math.max(22, rad * 2.0);
    const pillH = 12;
    const py = y + rad * 0.18;
    ctx.fillStyle = "#0f172a";
    this.roundRect(ctx, x - pillW / 2, py - pillH / 2, pillW, pillH, 5);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 7.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, py + 0.5);
    ctx.restore();
  }

  // v0.6.1: Semi-2.5D raised garden terrace board with extruded front stone wall & beveled lawn tiles
  drawBoard(ctx, engine, vp, uiState) {
    const b = engine.boardBounds;
    const bx = vp.x + b.left * vp.w;
    const by = vp.y + b.top * vp.h;
    const bw = b.width * vp.w;
    const bh = b.height * vp.h;
    const cw = bw / COLS;
    const ch = bh / ROWS;
    const wallH = Math.max(7, Math.min(11, Math.min(vp.w, vp.h) * 0.024));

    ctx.save();
    // 1. Deep soft ground drop shadow beneath the raised 2.5D garden terrace
    ctx.fillStyle = "rgba(4, 47, 46, 0.44)";
    this.roundRect(ctx, bx - 5, by + wallH + 2, bw + 14, bh + 10, 15);
    ctx.fill();

    // 2. Extruded 3D stone/earth front plinth wall
    const wallGrad = ctx.createLinearGradient(bx, by + bh - 4, bx, by + bh + wallH + 6);
    wallGrad.addColorStop(0, "#78716c");
    wallGrad.addColorStop(0.5, "#57534e");
    wallGrad.addColorStop(1, "#44403c");
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = "#1c1917";
    ctx.lineWidth = 2.4;
    this.roundRect(ctx, bx - 6, by + 2, bw + 12, bh + wallH + 4, 14);
    ctx.fill();
    ctx.stroke();

    // Subtle stone masonry seams along the front wall lip
    ctx.strokeStyle = "rgba(28, 25, 23, 0.35)";
    ctx.lineWidth = 1.2;
    const brickStep = bw / 6;
    for (let k = 1; k < 6; k++) {
      const sx = bx + k * brickStep;
      ctx.beginPath();
      ctx.moveTo(sx, by + bh + 4);
      ctx.lineTo(sx, by + bh + wallH + 5);
      ctx.stroke();
    }

    // 3. Raised garden frame top rim
    ctx.fillStyle = "#065f46";
    ctx.strokeStyle = uiState ? "#facc15" : "#1e293b";
    ctx.lineWidth = uiState ? 2.8 : 2.2;
    this.roundRect(ctx, bx - 6, by - 6, bw + 12, bh + 12, 13);
    ctx.fill();
    ctx.stroke();

    // Top-edge sunlit bevel highlight on the garden frame
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx + 6, by - 4.5);
    ctx.lineTo(bx + bw - 6, by - 4.5);
    ctx.stroke();
    ctx.restore();

    const activeDrag = uiState ? (uiState.dragFromIdx >= 0 ? uiState.dragFromIdx : uiState.selectedIdx) : -1;
    const tileLip = Math.max(2.6, Math.min(4.2, ch * 0.065));

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const pad = Math.max(2.8, Math.min(4.2, Math.min(cw, ch) * 0.068));
        const tx = bx + c * cw + pad;
        const ty = by + r * ch + pad;
        const tw = cw - pad * 2;
        const th = ch - pad * 2 - tileLip * 0.65;

        const isAlt = (r + c) % 2 === 0;
        let fill = isAlt ? "#4ade80" : "#22c55e";
        let lipCol = isAlt ? "#16a34a" : "#15803d";
        let stroke = isAlt ? "#15803d" : "#166534";
        let lw = 1.5;

        if (engine.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) {
          fill = "#fdba74";
          lipCol = "#c2410c";
          stroke = "#ea580c";
          lw = 2.0;
        } else if (engine.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) {
          fill = "#7dd3fc";
          lipCol = "#0369a1";
          stroke = "#0284c7";
          lw = 2.0;
        }

        let dragAction = null;
        if (uiState) {
          if (activeDrag >= 0) {
            dragAction = engine.getMergeActionType ? engine.getMergeActionType(activeDrag, idx) : (engine.canMerge(activeDrag, idx) ? "merge" : null);
          }
          if (dragAction === "swap-star") {
            fill = "rgba(192, 132, 252, 0.42)";
            lipCol = "#9333ea";
            stroke = "#e879f9";
            lw = 2.4;
          } else if (dragAction === "safe-up") {
            fill = "rgba(245, 185, 66, 0.42)";
            lipCol = "#ca8a04";
            stroke = "#facc15";
            lw = 2.4;
          } else if (dragAction === "switch") {
            fill = "rgba(34, 211, 238, 0.38)";
            lipCol = "#0891b2";
            stroke = "#22d3ee";
            lw = 2.4;
          } else if (dragAction === "copy") {
            fill = "rgba(244, 114, 182, 0.38)";
            lipCol = "#db2777";
            stroke = "#f472b6";
            lw = 2.4;
          } else if (dragAction === "merge") {
            fill = "rgba(253, 224, 71, 0.36)";
            lipCol = "#ca8a04";
            stroke = "#fde047";
            lw = 2.2;
          } else if (idx === uiState.selectedIdx || idx === uiState.swapFirstIdx) {
            stroke = "#38bdf8";
            lw = 2.4;
          } else if (uiState.targetingMode && engine.grid[idx]) {
            stroke = "#f472b6";
            lw = 1.9;
          }
        }

        // 2.5D tile front extruded turf lip
        ctx.fillStyle = lipCol;
        this.roundRect(ctx, tx, ty + tileLip, tw, th, 6);
        ctx.fill();

        // Tile top sunlit cushion face
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        this.roundRect(ctx, tx, ty, tw, th, 6);
        ctx.fill();
        ctx.stroke();

        // Subtle sunlit upper-left bevel highlight on each 2.5D tile
        ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
        this.roundRect(ctx, tx + 2.5, ty + 1.8, tw - 5, Math.min(5, th * 0.16), 3);
        ctx.fill();

        if (dragAction && dragAction !== "merge") {
          const badgeMap = {
            "swap-star": { txt: "⇄ ★", col: "#e879f9" },
            "safe-up": { txt: "⬆+1★", col: "#facc15" },
            "switch": { txt: "⇄POS", col: "#22d3ee" },
            "copy": { txt: "COPY", col: "#f472b6" },
          };
          const bm = badgeMap[dragAction];
          if (bm) {
            ctx.save();
            ctx.fillStyle = "rgba(7, 9, 15, 0.88)";
            this.roundRect(ctx, tx + 2, ty + 2, Math.min(tw - 4, 34), 13, 4);
            ctx.fill();
            ctx.fillStyle = bm.col;
            ctx.font = "900 8px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(bm.txt, tx + 2 + Math.min(tw - 4, 34) / 2, ty + 8.5);
            ctx.restore();
          }
        }
      }
    }
  }

  drawLinks(ctx, engine, vp) {
    ctx.save();
    const pulse = 0.55 + 0.45 * Math.sin(engine.time * 5.5);
    const meta = engine.synergy.kaelisLinkMeta || [];
    if (meta.length > 0) {
      for (const link of meta) {
        const pa = this.vpToPx(engine.tileCenter(link.a).x, engine.tileCenter(link.a).y, vp);
        const pb = this.vpToPx(engine.tileCenter(link.b).x, engine.tileCenter(link.b).y, vp);
        const cSize = link.chainSize || 2;
        let beamColor = link.color;
        let lineW = 3.2;
        if (cSize >= 7) {
          const hue = (engine.time * 160 + (link.a + link.b) * 28) % 360;
          beamColor = "hsl(" + Math.round(hue) + ", 95%, 68%)";
          lineW = 4.8;
        } else if (cSize >= 5) {
          beamColor = "#f472b6";
          lineW = 4.2;
        } else if (cSize >= 3) {
          beamColor = "#facc15";
          lineW = 3.6;
        } else {
          beamColor = link.isTrans ? link.color : "#38bdf8";
        }
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = beamColor;
        ctx.globalAlpha = cSize >= 7 || link.isTrans ? 0.78 + pulse * 0.22 : 0.72 + pulse * 0.18;
        ctx.lineWidth = lineW;
        ctx.shadowColor = beamColor;
        ctx.shadowBlur = cSize >= 7 ? 14 : cSize >= 3 ? 9 : 6;
        ctx.stroke();

        // Pulsing energy spark traveling along the gear conduit
        const frac = (engine.time * 1.4 + (link.a * 0.17)) % 1;
        const sx = pa.x + (pb.x - pa.x) * frac;
        const sy = pa.y + (pb.y - pa.y) * frac;
        ctx.beginPath();
        ctx.arc(sx, sy, cSize >= 7 ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    } else {
      for (const [a, b] of engine.synergy.kaelisLinks) {
        const pa = this.vpToPx(engine.tileCenter(a).x, engine.tileCenter(a).y, vp);
        const pb = this.vpToPx(engine.tileCenter(b).x, engine.tileCenter(b).y, vp);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    for (const link of engine.synergy.auraLinks) {
      const pa = this.vpToPx(engine.tileCenter(link.from).x, engine.tileCenter(link.from).y, vp);
      const pb = this.vpToPx(engine.tileCenter(link.to).x, engine.tileCenter(link.to).y, vp);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = link.color;
      ctx.globalAlpha = link.overdrive ? 0.42 + pulse * 0.25 : 0.25;
      ctx.lineWidth = link.overdrive ? 2.8 : 1.8;
      if (link.overdrive) {
        ctx.shadowColor = link.color;
        ctx.shadowBlur = 8;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  drawAcidPools(ctx, engine, vp) {
    if (!engine.acidPools || engine.acidPools.length === 0) return;
    const scale = Math.min(vp.w, vp.h);
    ctx.save();
    for (const pool of engine.acidPools) {
      const p = this.vpToPx(pool.x, pool.y, vp);
      const r = pool.radius * scale * 0.75;
      const alpha = Math.min(0.45, pool.dur * 0.2);
      const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, r);
      g.addColorStop(0, "rgba(163, 230, 53, " + (alpha + 0.12) + ")");
      g.addColorStop(1, "rgba(74, 222, 128, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawUnits(ctx, engine, vp, uiState) {
    const b = engine.boardBounds;
    const cw = (b.width * vp.w) / COLS;
    const ch = (b.height * vp.h) / ROWS;

    // v0.5.10: draw row-by-row top-to-bottom (row 0 -> row 2) so front-row 2.5D chibis
    // naturally overlap the tiles / units behind them.
    for (let r = 0; r < ROWS; r++) {
      for (let cIdx = 0; cIdx < COLS; cIdx++) {
        const i = r * COLS + cIdx;
        const u = engine.grid[i];
        if (!u) continue;
        if (uiState && i === uiState.dragFromIdx) continue;
        const c = engine.tileCenter(i);
        const p = this.vpToPx(c.x, c.y, vp);
        this.drawSingleUnit(ctx, engine, u, p.x, p.y, cw, ch, i);
      }
    }
  }

  drawSingleUnit(ctx, engine, u, cx, cy, maxW, maxH, tileIdx) {
    const def = CHAMPION_MAP[u.id];
    // v0.6.2: tiny shake when a utility ability is attempted while on cooldown
    if (tileIdx >= 0 && u.cdShake > 0) cx += Math.sin(u.cdShake * 70) * 3.2 * Math.min(1, u.cdShake / 0.2);
    const uStats = tileIdx >= 0 && engine.synergy.unitStats ? engine.synergy.unitStats[tileIdx] : null;
    const isBaseKaelis = u.id === "kaelis-gearhart";
    const kaelisChain = (isBaseKaelis || u.id === "t-kaelis-gearhart") ? (uStats ? uStats.kaelisChainSize || 1 : 1) : 0;
    const kaelisOverdrive = isBaseKaelis && kaelisChain >= 7;
    const isTrans = Boolean(def.isTranscendentCard);
    const tModes = TRANSCENDENT_MODES[u.id];
    const tModeDef = tModes ? tModes.find((m) => m.id === u.tMode) : null;

    // v0.5.10: transparent chibi cutout standing on the tile (no square photo box).
    // maxW/maxH are the full tile cell size.
    const cellW = maxW;
    const cellH = maxH;
    const side = Math.min(cellW, cellH);
    const cardW = side;
    const cardH = side;
    // Sprite canvas is 256x256 with the boots anchored at y ~= 238/256.
    // v0.6.4: Crisp square-tile proportions so every Champion stands cleanly on her pedestal without overlapping neighbors
    const spriteSize = side * 0.96;
    const feetY = cellH * 0.43;
    const spriteTop = feetY - spriteSize * (238 / 256);
    const facCol = (def && def.color) || "#f5b942";

    // v0.6.1: Crisp cartoon squash-and-stretch (all-ages mascot bounce)
    // v0.6.12: deterministic per-tile phase (golden-ratio stagger + side offset) so no two tiles move in lockstep
    const idlePhase = (u.idlePhase || 0) + (tileIdx >= 0 ? tileIdx * 2.39996 + (engine.isAI ? 1.1 : 0) : 0);
    const idleAlive = tileIdx >= 0 && !(engine.tileFreeze && engine.tileFreeze[tileIdx] > 0);
    const breathWave = idleAlive ? Math.sin(engine.time * 3.3 + idlePhase) : 0;
    // v0.6.12: lively cartoon breathing squash-and-stretch (~+-4.5%)
    const idleBob = -Math.max(0, breathWave) * 1.6;
    const idleScaleY = 1 + breathWave * 0.045;
    const idleScaleX = 1 - breathWave * 0.038;

    const anim = tileIdx >= 0 ? Math.max(0, Math.min(1, u.attackAnim || 0)) : 0;
    const bounceTimer = tileIdx >= 0 ? Math.max(0, Math.min(1, u.jiggleTimer || 0)) : 0;
    const spawn = tileIdx >= 0 ? Math.max(0, Math.min(1, u.spawnAnim || 0)) : 0;
    const ang = u.aimAngle !== undefined ? u.aimAngle : (u.attackAngle !== undefined ? u.attackAngle : -Math.PI / 2);
    const frozenTile = tileIdx >= 0 && engine.tileFreeze && engine.tileFreeze[tileIdx] > 0;
    const throwing = anim > 0 && !frozenTile && tileIdx >= 0;

    // v0.6.11: 3-phase directional cartoon THROW (wind-up -> forward snap -> follow-through settle)
    const aimDx = u.aimDx !== undefined ? u.aimDx : Math.cos(ang);
    const aimDy = u.aimDy !== undefined ? u.aimDy : Math.sin(ang);
    const facing = u.facing || (Math.cos(ang) >= 0 ? 1 : -1);
    const tt = throwing ? 1 - anim : 1; // 0 -> 1 over the throw
    const ease = (a) => { a = Math.max(0, Math.min(1, a)); return a * a * (3 - 2 * a); };
    let throwShift = 0;   // px along aim (negative = pulled back)
    let throwRot = 0;     // radians
    let throwSX = 1;
    let throwSY = 1;
    let snap = 0;         // forward-snap intensity (pedestal glow)
    if (throwing) {
      if (tt < 0.22) {
        const k = ease(tt / 0.22);
        throwShift = -1.3 * k;
        throwRot = -0.42 * facing * k;
        throwSX = 1 - 0.08 * k; // compress horizontally as if cocking an arm back
        throwSY = 1 + 0.04 * k;
      } else if (tt < 0.55) {
        const k = ease((tt - 0.22) / 0.33);
        throwShift = -1.3 + 2.6 * k; // -1.3 -> +1.3 (decisive snap forward)
        throwRot = (-0.42 + 0.92 * k) * facing;
        throwSX = 0.92 + 0.08 * k;
        throwSY = 1.04 - 0.04 * k;
        snap = Math.sin(k * Math.PI * 0.5);
      } else {
        const k = (tt - 0.55) / 0.45;
        const damp = Math.cos(k * Math.PI * 1.5) * (1 - k); // damped recoil back to center
        throwShift = damp;
        throwRot = 0.50 * facing * damp;
        snap = Math.max(0, 1 - k * 2.2);
      }
    }
    const throwPx = throwShift < 0 ? -throwShift : throwShift;
    const lungeX = throwShift < 0 ? aimDx * throwShift * 5.5 : aimDx * throwShift * 12;
    const lungeY = throwShift < 0 ? aimDy * throwShift * 4.2 : aimDy * throwShift * 9;
    // Directional stretch along the throw during the forward snap
    const stretchAmt = throwing && tt >= 0.22 && tt < 0.55 ? 0.14 * snap : 0;

    let recoilScaleX = 1;
    let recoilScaleY = 1;
    let skewX = 0;
    if (bounceTimer > 0 && !throwing) { // v0.6.11: no vertical bounce layered on a throw
      const bp = 1 - bounceTimer; // 0 -> 1 over 0.42s
      // Brief anticipation crouch -> snappy vertical launch stretch -> crisp jelly settle
      const pop = 0.17 * Math.sin(bp * 16 - 0.35) * Math.exp(-bp * 5.2);
      recoilScaleY = 1 + pop;
      recoilScaleX = 1 / Math.max(0.76, Math.min(1.30, recoilScaleY));
      const aimDir = Math.cos(ang) >= 0 ? 1 : -1;
      skewX = aimDir * 0.08 * Math.sin(bp * 15) * Math.exp(-bp * 5.4);
    }

    // Joyful cartoon landing pancake-squash & springy pop on summon / merge!
    let spawnScaleX = 1;
    let spawnScaleY = 1;
    let spawnY = 0;
    if (spawn > 0) {
      const sp = 1 - spawn; // 0 -> 1 over 0.48s
      const drop = Math.max(0, 1 - sp * 4.5);
      spawnY = -16 * drop * drop;
      const squish = 0.28 * Math.sin(sp * 17) * Math.exp(-sp * 5.2);
      spawnScaleY = 1 - squish;
      spawnScaleX = 1 / Math.max(0.70, Math.min(1.38, spawnScaleY));
      skewX += 0.05 * Math.sin(sp * 16) * Math.exp(-sp * 5.5);
    }

    // Gentle per-tile cartoon sway spring on phone tilt / swipe (feet stay planted!)
    let springScaleX = 1;
    let springScaleY = 1;
    let springSkewX = 0;
    let springRot = 0;
    if (tileIdx >= 0) {
      const springKey = (engine.isAI ? "ai:" : "pl:") + tileIdx;
      let sp = this.chibiSprings.get(springKey);
      if (!sp || sp.uid !== u.id + ":" + u.star) {
        sp = {
          uid: u.id + ":" + u.star,
          sx: 0, sy: 0, vsx: 0, vsy: 0,
          lastAnim: anim,
          lastSpawn: spawn,
          phase: ((tileIdx * 1.37) % (Math.PI * 2)),
          freq: 0.92 + ((tileIdx * 29) % 17) / 65,
        };
        this.chibiSprings.set(springKey, sp);
      }
      // Subtle celebratory stretch kick on attack & landing
      // v0.6.11: attack no longer kicks a vertical spring stretch (throw motion replaces the bounce)
      if (spawn > sp.lastSpawn + 0.14) {
        sp.vsy = Math.max(-22, Math.min(22, sp.vsy - 12.0));
      }
      sp.lastAnim = anim;
      sp.lastSpawn = spawn;

      // Playful gentle sway on phone tilt or touch swipe
      const fm = this._frameMotion;
      if (Math.abs(fm.ix) > 0.02 || Math.abs(fm.iy) > 0.02) {
        const sens = 0.85 + 0.25 * Math.sin(sp.phase + 0.7);
        sp.vsx = Math.max(-18, Math.min(18, sp.vsx + fm.ix * 1.35 * sens));
        sp.vsy = Math.max(-20, Math.min(20, sp.vsy + fm.iy * 1.1 * sens));
      }
      const targetX = fm.gyroFresh ? Math.max(-0.9, Math.min(0.9, fm.tiltY * 0.45)) : 0;
      const targetY = fm.gyroFresh ? Math.max(-0.6, Math.min(0.6, fm.tiltX * 0.25)) : 0;

      const dt = this._frameDt || (1 / 60);
      const k = 95 * sp.freq * sp.freq;
      const c = 8.2 * sp.freq;
      const sub = 2;
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        sp.vsx += (-k * (sp.sx - targetX) - c * sp.vsx) * h;
        sp.vsy += (-k * (sp.sy - targetY) - c * sp.vsy) * h;
        sp.sx  += sp.vsx * h;
        sp.sy  += sp.vsy * h;
      }
      sp.sx = Math.max(-1.6, Math.min(1.6, sp.sx));
      sp.sy = Math.max(-1.6, Math.min(1.6, sp.sy));

      springScaleY = 1 + sp.sy * 0.065;
      springScaleX = 1 / Math.max(0.80, Math.min(1.25, springScaleY));
      springSkewX = sp.sx * 0.055;
      springRot = sp.sx * 0.075;
    }

    // v0.6.12: rhythmic idle sway + periodic eager mini-hop (paused while frozen / mid-throw)
    let idleSway = 0;
    let eagerHop = 0;
    let eagerSquash = 0;
    const idleFree = tileIdx >= 0 && !frozenTile && !throwing && spawn <= 0;
    if (idleFree) {
      const isBoxer = u.id === "iron-striker";
      idleSway = Math.sin(engine.time * (isBoxer ? 4.6 : 1.65) + idlePhase * 1.31) * (isBoxer ? 0.07 : 0.055);
      const hopPeriod = 3.2 + (((tileIdx * 7 + (engine.isAI ? 3 : 0)) % 14) / 10); // 3.2s - 4.5s
      const hopT = (engine.time + idlePhase * 0.61) % hopPeriod;
      if (hopT < 0.46) {
        const hp = hopT / 0.46;
        if (hp < 0.18) {
          eagerSquash = Math.sin((hp / 0.18) * Math.PI) * 0.06; // anticipation crouch
        } else if (hp < 0.82) {
          eagerHop = Math.sin(((hp - 0.18) / 0.64) * Math.PI) * 5.2;
        } else {
          eagerSquash = Math.sin(((hp - 0.82) / 0.18) * Math.PI) * 0.07; // landing squash
        }
      }
    }

    const scaleX = idleScaleX * recoilScaleX * spawnScaleX * springScaleX * throwSX * (1 + eagerSquash);
    const scaleY = idleScaleY * recoilScaleY * spawnScaleY * springScaleY * throwSY * (1 - eagerSquash);
    const totalSkewX = skewX + springSkewX;
    const tilt = throwRot + springRot + idleSway;
    // Resting facing lean: units keep looking toward their last target after the throw settles
    const restLean = tileIdx >= 0 && !frozenTile && u.aimAngle !== undefined && !throwing ? facing * 0.045 : 0;

    const acx = cx + lungeX;
    const acy = cy + idleBob + lungeY + spawnY - eagerHop;
    const x = -cardW / 2;
    const y = -cardH / 2;

    // --- Ground layer: v0.6.1 true 3D beveled pedestal puck (stays planted while mascot bounces) ---
    if (tileIdx >= 0) {
      const gy = cy + feetY;
      const rx = cellW * 0.39;
      const ry = rx * 0.36;
      const rimH = Math.max(4.0, ry * 0.52);
      ctx.save();
      // Ambient faction aura glow on grass
      const glow = ctx.createRadialGradient(cx, gy + rimH * 0.5, rx * 0.15, cx, gy + rimH * 0.5, rx * 1.25);
      glow.addColorStop(0, this.hexA(facCol, 0.36));
      glow.addColorStop(0.7, this.hexA(facCol, 0.12));
      glow.addColorStop(1, this.hexA(facCol, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(cx, gy + rimH * 0.4, rx * 1.22, ry * 1.32, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft cast drop shadow beneath the 3D puck
      ctx.fillStyle = "rgba(4, 47, 46, 0.48)";
      ctx.beginPath();
      ctx.ellipse(cx + 1.8, gy + rimH + 2.2, rx * 1.04, ry * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3D cylindrical side rim (extruded thickness)
      const rimGrad = ctx.createLinearGradient(cx - rx, gy, cx + rx, gy);
      rimGrad.addColorStop(0, "#1e293b");
      rimGrad.addColorStop(0.32, "#475569");
      rimGrad.addColorStop(0.68, "#334155");
      rimGrad.addColorStop(1, "#0f172a");
      ctx.beginPath();
      ctx.ellipse(cx, gy + rimH, rx, ry, 0, 0, Math.PI, false);
      ctx.lineTo(cx - rx, gy);
      ctx.ellipse(cx, gy, rx, ry, 0, Math.PI, 0, true);
      ctx.lineTo(cx + rx, gy + rimH);
      ctx.closePath();
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Beveled top disc surface
      const disc = ctx.createLinearGradient(cx - rx * 0.6, gy - ry, cx + rx * 0.6, gy + ry);
      disc.addColorStop(0, this.hexA(facCol, 0.72));
      disc.addColorStop(0.55, this.hexA(facCol, 0.36));
      disc.addColorStop(1, "rgba(15, 23, 42, 0.65)");
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = disc;
      ctx.fill();

      // Glowing faction bevel ring
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isTrans ? "#f0abfc" : facCol;
      ctx.lineWidth = isTrans ? 2.1 : 1.7;
      ctx.shadowColor = isTrans ? "#e879f9" : facCol;
      ctx.shadowBlur = 7 + (snap > 0 ? 5 * snap : 0);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Top-left specular highlight crescent on the pedestal rim
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx * 0.84, ry * 0.78, 0, Math.PI * 1.08, Math.PI * 1.78);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.58)";
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Tight dark contact shadow directly beneath the mascot's feet
      const sh = ctx.createRadialGradient(cx, gy, 0, cx, gy, rx * 0.62);
      sh.addColorStop(0, "rgba(0, 0, 0, 0.58)");
      sh.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    // Pivot around feetY so feet stay planted cleanly on the sunny glowing pedestal
    // while the cartoon mascot squashes, stretches, and sways!
    ctx.translate(acx, acy + feetY);
    if (tilt + restLean !== 0) ctx.rotate(tilt + restLean);
    if (stretchAmt > 0) {
      // Stretch along the aim direction
      ctx.rotate(ang);
      ctx.scale(1 + stretchAmt, 1 - stretchAmt * 0.6);
      ctx.rotate(-ang);
    }
    if (totalSkewX !== 0) ctx.transform(1, 0, totalSkewX, 1, 0, 0);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    ctx.translate(0, -feetY);

    if (kaelisOverdrive) {
      const hue = (engine.time * 160) % 360;
      ctx.shadowColor = "hsl(" + Math.round(hue) + ", 95%, 65%)";
      ctx.shadowBlur = 16;
    } else if (isTrans) {
      const pulse = 0.55 + 0.45 * Math.sin(engine.time * 5);
      ctx.shadowColor = tModeDef ? tModeDef.color : "#e879f9";
      ctx.shadowBlur = 11 + pulse * 8;
    } else if (isBaseKaelis && kaelisChain >= 3) {
      ctx.shadowColor = kaelisChain >= 5 ? "#f472b6" : "#facc15";
      ctx.shadowBlur = 10;
    } else if ((u.id === "solenne-pyra" || u.id === "t-solenne-pyra") && engine.synergy.solenneActive) {
      ctx.shadowColor = "#fb923c";
      ctx.shadowBlur = 12;
    } else if (u.id === "lunessa-moon" && engine.synergy.lunessaActive) {
      ctx.shadowColor = "#c084fc";
      ctx.shadowBlur = 12;
    } else if (snap > 0.15) {
      ctx.shadowColor = def.color || "#fde047";
      ctx.shadowBlur = 10 * snap;
    }

    const isKaelisPuppet = hasPuppetChampion(u.id);
    if (isKaelisPuppet) {
      // v0.6.13: Jointed 2D puppet rig for Kaelis Gearhart (independent head, blinking eyes, spinning gears & throwing wrench arm!)
      // Undo whole-body flat-image squash/tilt so her articulated joints drive the motion cleanly while keeping spawn pop & lunge.
      ctx.save();
      ctx.scale(1 / Math.max(0.5, scaleX), 1 / Math.max(0.5, scaleY));
      ctx.rotate(-(tilt + restLean));
      ctx.scale(spawnScaleX, spawnScaleY);
      drawPuppetKaelis(ctx, {
        x: 0,
        y: feetY,
        size: spriteSize * 0.94,
        t: engine.time,
        phase: idlePhase,
        facing,
        state: frozenTile ? "frozen" : (throwing ? "throw" : "idle"),
        throwT: throwing ? tt : 0,
        aimAngle: ang,
      });
      ctx.restore();
    } else {
      const spriteStage = isBaseKaelis && uStats && uStats.kaelisVisualStage ? uStats.kaelisVisualStage : u.star;
      const chibiImg = getImage(getChampionBattleSprite(u.id));
      const img = chibiImg || getImage(getChampionSprite(u.id, spriteStage));
      if (img) {
        // Full transparent cartoon mascot PNG drawn crisply with whole-body squash-and-stretch!
        ctx.drawImage(img, -spriteSize / 2, spriteTop, spriteSize, spriteSize);
      } else {
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.ellipse(0, feetY - cellH * 0.3, cellW * 0.25, cellH * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;

    // Dual-Mode badge dot in top-right corner for Transcendent units
    if (tModeDef) {
      const br = Math.max(5.5, cardW * 0.14);
      const bx = spriteSize * 0.36;
      const by = spriteTop + br + cellH * 0.12;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(7, 9, 15, 0.88)";
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = tModeDef.color;
      ctx.stroke();
      ctx.fillStyle = tModeDef.color;
      ctx.font = "900 " + Math.max(7, Math.floor(br * 1.15)) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tModeDef.icon, bx, by + 0.5);
    }

    const starTxt = isTrans ? "✦T" : u.star + "★";

    if ((u.id === "aurelia-verdant" && u.star < 7) || u.id === "t-aurelia-verdant") {
      const lv = engine.levels[u.id] || 1;
      const isT = u.id === "t-aurelia-verdant";
      const dur = isT
        ? (u.star < 7 ? Math.max(5.0, 11.5 - 0.65 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.0 : 0)) : 6.0)
        : Math.max(6.5, 15.0 - 0.7 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.2 : 0));
      const pct = Math.min(1, u.timer / dur);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(-cardW * 0.42, spriteTop + cellH * 0.1, cardW * 0.84, 3);
      ctx.fillStyle = isT && u.tMode === "doubleJump" ? "#facc15" : "#34d399";
      ctx.fillRect(-cardW * 0.42, spriteTop + cellH * 0.1, cardW * 0.84 * pct, 3);
    } else if (u.id === "cassia-combo" && engine.cassiaCombo > 0) {
      ctx.fillStyle = "rgba(7,9,15,0.82)";
      this.roundRect(ctx, -cardW * 0.46, spriteTop + cellH * 0.1, 22, 12, 4);
      ctx.fill();
      ctx.fillStyle = "#fb7185";
      ctx.font = "800 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("×" + engine.cassiaCombo, -cardW * 0.46 + 11, spriteTop + cellH * 0.1 + 6);
    }

    if ((isBaseKaelis || u.id === "t-kaelis-gearhart") && kaelisChain >= 2) {
      const badgeTxt = kaelisChain >= 7 ? "⚡×" + kaelisChain : "🔗×" + kaelisChain;
      ctx.fillStyle = kaelisChain >= 7 ? "rgba(192, 38, 211, 0.92)" : "rgba(7, 9, 15, 0.86)";
      this.roundRect(ctx, -cardW * 0.48, spriteTop + cellH * 0.1, Math.min(cardW - 4, 30), 12, 4);
      ctx.fill();
      ctx.fillStyle = kaelisChain >= 7 ? "#fef08a" : (kaelisChain >= 5 ? "#f472b6" : "#38bdf8");
      ctx.font = "900 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeTxt, -cardW * 0.48 + Math.min(cardW - 4, 30) / 2, spriteTop + cellH * 0.1 + 6);
    }

    if (u.id === "orbitra-vale" && tileIdx >= 0) {
      const orbitR = Math.min(cardW, cardH) * 0.6;
      for (let k = 0; k < u.star; k++) {
        const orbAng = u.orbitAngle + (k * Math.PI * 2) / u.star;
        ctx.beginPath();
        ctx.arc(Math.cos(orbAng) * orbitR, Math.sin(orbAng) * orbitR, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#22d3ee";
        ctx.fill();
      }
    }
    ctx.restore();

    // v0.6.12: signature faction idle prop twirling beside the Champion's hand (skip for Kaelis puppet who swings her own wrench!)
    if (tileIdx >= 0 && !frozenTile && !throwing && !hasPuppetChampion(u.id)) {
      this.drawIdleProp(ctx, engine, u, def, cx, cy, cellW, cellH, feetY, spriteSize, idlePhase, facing);
    }

    // Compact star pill badge at the front-bottom edge of the pedestal (never covers her body)
    if (tileIdx >= 0) {
      ctx.save();
      ctx.font = "900 " + Math.max(7, Math.round(cellW * 0.17)) + "px sans-serif";
      const tw = ctx.measureText(starTxt).width;
      const pw = tw + Math.max(7, cellW * 0.14);
      const ph = Math.max(9, cellH * 0.17);
      const pcx = cx;
      const pcy = cy + cellH * 0.5 + ph * 0.05; // sits on the front rim below her boots
      ctx.fillStyle = "rgba(7, 9, 15, 0.9)";
      ctx.strokeStyle = isTrans ? "#e879f9" : "#f5b942";
      ctx.lineWidth = 1.1;
      this.roundRect(ctx, pcx - pw / 2, pcy - ph / 2, pw, ph, ph / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isTrans ? "#f0abfc" : "#fde047";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(starTxt, pcx, pcy + 0.5);
      ctx.restore();
    }

    // v0.6.2: Utility ability cooldown — dark radial sweep over the pedestal + glossy "⏳ Ns" pill badge
    // v0.6.11: drawn only when THIS specific unit is on its own cooldown
    if (tileIdx >= 0 && UTILITY_COOLDOWNS[u.id]) {
      const cdMax = u.abilityCdMax || UTILITY_COOLDOWNS[u.id].cd;
      const cdLeft = u.abilityCd || 0;
      const gyC = cy + feetY;
      const rxC = cellW * 0.39;
      const ryC = rxC * 0.36;
      if (cdLeft > 0) {
        const frac = Math.max(0, Math.min(1, cdLeft / cdMax)); // remaining portion
        ctx.save();
        // Dark translucent radial sweep covering the remaining cooldown on the pedestal top
        ctx.beginPath();
        ctx.moveTo(cx, gyC);
        ctx.ellipse(cx, gyC, rxC * 0.98, ryC * 0.98, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
        ctx.closePath();
        ctx.fillStyle = "rgba(7, 9, 15, 0.62)";
        ctx.fill();
        // Glossy progress ring around the pedestal rim (elapsed portion glows)
        ctx.beginPath();
        ctx.ellipse(cx, gyC, rxC, ryC, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(15, 23, 42, 0.75)";
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, gyC, rxC, ryC, 0, -Math.PI / 2 + Math.PI * 2 * frac, -Math.PI / 2 + Math.PI * 2, false);
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2.8;
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.restore();

        // Countdown pill at the top of the tile
        ctx.save();
        const label = "\u23f3 " + Math.ceil(cdLeft) + "s";
        ctx.font = "900 " + Math.max(8, Math.round(cellW * 0.2)) + "px sans-serif";
        const lw = ctx.measureText(label).width;
        const bw = lw + Math.max(8, cellW * 0.16);
        const bh = Math.max(11, cellH * 0.2);
        const bcx = cx;
        const bcy = cy - cellH * 0.5 + bh * 0.45;
        const pill = ctx.createLinearGradient(0, bcy - bh / 2, 0, bcy + bh / 2);
        pill.addColorStop(0, "rgba(51, 65, 85, 0.96)");
        pill.addColorStop(0.5, "rgba(15, 23, 42, 0.96)");
        pill.addColorStop(1, "rgba(2, 6, 23, 0.96)");
        this.roundRect(ctx, bcx - bw / 2, bcy - bh / 2, bw, bh, bh / 2);
        ctx.fillStyle = pill;
        ctx.fill();
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        // tiny glossy highlight
        ctx.beginPath();
        ctx.moveTo(bcx - bw * 0.32, bcy - bh * 0.22);
        ctx.lineTo(bcx + bw * 0.32, bcy - bh * 0.22);
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#fef3c7";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, bcx, bcy + 0.6);
        ctx.restore();
      } else if (u.abilityReadyPop > 0) {
        // Bright ready-sparkle pop right as THIS unit's cooldown finishes
        const rp = u.abilityReadyPop / 0.7; // 1 -> 0
        const prog = 1 - rp;
        ctx.save();
        ctx.globalAlpha = Math.min(1, rp * 1.4);
        ctx.beginPath();
        ctx.ellipse(cx, gyC, rxC * (1 + prog * 0.35), ryC * (1 + prog * 0.35), 0, 0, Math.PI * 2);
        ctx.strokeStyle = "#86efac";
        ctx.lineWidth = 2.6;
        ctx.shadowColor = "#4ade80";
        ctx.shadowBlur = 10;
        ctx.stroke();
        const sxp = cx + rxC * 0.8;
        const syp = cy - cellH * 0.32 - prog * 6;
        const ss = Math.max(4, cellW * 0.16) * (0.6 + 0.6 * Math.sin(Math.min(1, prog * 1.6) * Math.PI));
        ctx.fillStyle = "#fef9c3";
        ctx.beginPath();
        ctx.moveTo(sxp, syp - ss); ctx.quadraticCurveTo(sxp, syp, sxp + ss, syp);
        ctx.quadraticCurveTo(sxp, syp, sxp, syp + ss); ctx.quadraticCurveTo(sxp, syp, sxp - ss, syp);
        ctx.quadraticCurveTo(sxp, syp, sxp, syp - ss);
        ctx.fill();
        ctx.restore();
      }
    }

    // v0.6.11: cartoon throw-arc swoosh + release flash during the forward snap
    if (throwing && tt >= 0.18 && tt <= 0.78) {
      const bodyCY = feetY - spriteSize * (238 / 256) * 0.5;
      const swooshA = tt < 0.55 ? 1 : Math.max(0, 1 - (tt - 0.55) / 0.23);
      const flashCol = isTrans ? "#f0abfc" : (def.color || "#fde047");
      // Crescent swoosh: starts cocked back over the throwing shoulder and sweeps forward toward the aim direction
      const S = spriteSize;
      const bcx = cx + lungeX * 0.5;
      const bcy = cy + idleBob + lungeY * 0.5 + bodyCY;
      const px = -aimDy, pyy = aimDx; // perpendicular to aim
      const up = pyy < 0 ? 1 : -1;    // choose the perpendicular side that points upward on screen
      const nx = px * up, ny = pyy * up;
      const sweep = Math.min(1, (tt - 0.18) / 0.32);
      const A = { x: bcx - aimDx * S * 0.30 + nx * S * 0.46, y: bcy - aimDy * S * 0.30 + ny * S * 0.46 };
      const B = { x: bcx + aimDx * S * 0.62 + nx * S * 0.10, y: bcy + aimDy * S * 0.62 + ny * S * 0.10 };
      const C = { x: bcx + aimDx * S * 0.10 + nx * S * 0.78, y: bcy + aimDy * S * 0.10 + ny * S * 0.78 };
      const bez = (t) => ({ x: (1 - t) * (1 - t) * A.x + 2 * (1 - t) * t * C.x + t * t * B.x, y: (1 - t) * (1 - t) * A.y + 2 * (1 - t) * t * C.y + t * t * B.y });
      const N = 14;
      const outer = [], inner = [];
      for (let k = 0; k <= N; k++) {
        const t = (k / N) * Math.max(0.08, sweep);
        const pt = bez(t);
        const t2 = Math.min(1, t + 0.02), t1 = Math.max(0, t - 0.02);
        const q2 = bez(t2), q1 = bez(t1);
        let tx = q2.x - q1.x, ty = q2.y - q1.y;
        const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
        const w = (0.6 + 4.6 * Math.sin(Math.min(1, t / Math.max(0.08, sweep)) * Math.PI * 0.85)) * (S / 58);
        outer.push({ x: pt.x - ty * w, y: pt.y + tx * w });
        inner.push({ x: pt.x + ty * w, y: pt.y - tx * w });
      }
      ctx.save();
      ctx.globalAlpha = swooshA;
      ctx.beginPath();
      ctx.moveTo(outer[0].x, outer[0].y);
      for (const q of outer) ctx.lineTo(q.x, q.y);
      for (let k = inner.length - 1; k >= 0; k--) ctx.lineTo(inner[k].x, inner[k].y);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.fill();
      ctx.strokeStyle = this.hexA(flashCol, 0.95);
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.stroke();
      // small trailing speed lines behind the crescent tail
      for (let k = 0; k < 2; k++) {
        const off = (k + 1) * 4.5;
        ctx.beginPath();
        ctx.moveTo(A.x - aimDx * (6 + off) + nx * off * 0.4, A.y - aimDy * (6 + off) + ny * off * 0.4);
        ctx.lineTo(A.x - aimDx * off * 0.3 + nx * off * 0.2, A.y - aimDy * off * 0.3 + ny * off * 0.2);
        ctx.strokeStyle = k ? "rgba(255,255,255,0.55)" : this.hexA(flashCol, 0.8);
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.restore();

      // Tiny release flash / spark at the forward throw point (hand)
      if (tt >= 0.30 && tt <= 0.70) {
        const rel = (tt - 0.30) / 0.40;
        const hx = cx + lungeX + aimDx * spriteSize * 0.40;
        const hy = cy + idleBob + lungeY + bodyCY + aimDy * spriteSize * 0.34;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - rel);
        ctx.translate(hx, hy);
        ctx.rotate(ang + rel * 0.8);
        const fs = Math.max(3, spriteSize * 0.13) * (1 - rel * 0.45);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rr = k % 2 === 0 ? fs : fs * 0.38;
          const a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = "#fffbeb";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.0;
        ctx.shadowColor = flashCol;
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();
        ctx.restore();
      }
    }
  }


  // v0.6.12: crisp, cute, dark-outlined signature idle prop beside each Champion (the "fidgeting" feel)
  drawIdleProp(ctx, engine, u, def, cx, cy, cellW, cellH, feetY, spriteSize, phase, facing) {
    const t = engine.time;
    const id = u.id;
    const fac = (def && def.factionId) || "engineer";
    const side = facing < 0 ? -1 : 1; // prop sits on the side the Champion faces
    const size = Math.max(8, Math.min(11, cellW * 0.2));
    const R = size * 0.5;
    const bob = Math.sin(t * 3.1 + phase) * size * 0.22;
    const px = cx + side * cellW * 0.37;
    const py = cy + feetY - spriteSize * 0.40 + bob;
    const INK = "#0f172a";
    ctx.save();
    ctx.translate(px, py);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    const gear = (r, rot, fill, teethFill) => {
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      const teeth = 8;
      for (let k = 0; k < teeth * 2; k++) {
        const a = (k * Math.PI) / teeth;
        const rr = k % 2 === 0 ? r : r * 0.74;
        const a2 = a + Math.PI / teeth;
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        ctx.lineTo(Math.cos(a2) * rr, Math.sin(a2) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = teethFill;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    const star = (r, fill, rot) => {
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 === 0 ? r : r * 0.46;
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    const sparkle = (x, y, s, col) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.quadraticCurveTo(0, 0, s, 0); ctx.quadraticCurveTo(0, 0, 0, s);
      ctx.quadraticCurveTo(0, 0, -s, 0); ctx.quadraticCurveTo(0, 0, 0, -s);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();
    };

    if (fac === "engineer") {
      // Clockwork gear ticking / spinning (stepped tick for a clockwork feel)
      const tick = Math.floor(t * 6 + phase) * (Math.PI / 12) + (t * 0.6);
      gear(R * 1.05, tick, "#fbbf24", "#fffbeb");
      ctx.save();
      ctx.rotate(tick);
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.55, -2.4, -1.2); ctx.stroke();
      ctx.restore();
      if (id === "spark-link" || id === "mintara-coil") {
        // little electric spark crackle
        const fl = Math.sin(t * 22 + phase);
        if (fl > -0.2) {
          ctx.beginPath();
          ctx.moveTo(R * 1.1, -R * 1.3);
          ctx.lineTo(R * 0.55, -R * 0.35);
          ctx.lineTo(R * 1.25, -R * 0.2);
          ctx.lineTo(R * 0.6, R * 0.9);
          ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
          ctx.strokeStyle = "#67e8f9"; ctx.lineWidth = 1.3; ctx.stroke();
        }
      }
    } else if (fac === "magic") {
      if (id === "mimelle-jinx" || id === "cassia-combo") {
        // orbiting glowing arcane star twirling around the hand
        const a = t * 3.2 + phase;
        const ox = Math.cos(a) * R * 0.9;
        const oy = Math.sin(a) * R * 0.55;
        ctx.strokeStyle = "rgba(216, 180, 254, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, R * 0.9, R * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.save(); ctx.translate(ox, oy); star(R * 0.95, "#c084fc", t * 4 + phase); ctx.restore();
      } else {
        // flickering cartoon fireball bobbing beside the hand
        const fl = 1 + 0.12 * Math.sin(t * 14 + phase) + 0.06 * Math.sin(t * 23 + phase * 2);
        ctx.save();
        ctx.scale(fl, 1 / fl * 1.0 + 0.0);
        ctx.rotate(Math.sin(t * 5 + phase) * 0.18);
        // outer flame
        ctx.beginPath();
        ctx.moveTo(0, -R * 1.55);
        ctx.quadraticCurveTo(R * 1.15, -R * 0.55, R * 0.95, R * 0.25);
        ctx.quadraticCurveTo(R * 0.8, R * 1.1, 0, R * 1.05);
        ctx.quadraticCurveTo(-R * 0.8, R * 1.1, -R * 0.95, R * 0.25);
        ctx.quadraticCurveTo(-R * 1.15, -R * 0.55, 0, -R * 1.55);
        ctx.closePath();
        ctx.fillStyle = "#f97316";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
        // inner flame
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.55);
        ctx.quadraticCurveTo(R * 0.6, R * 0.05, 0, R * 0.72);
        ctx.quadraticCurveTo(-R * 0.6, R * 0.05, 0, -R * 0.55);
        ctx.fillStyle = "#fef08a";
        ctx.fill();
        ctx.restore();
      }
    } else if (fac === "nature") {
      if (id === "brinelle-frost" || id === "frostling") {
        // twirling ice crystal / snowball
        ctx.save();
        ctx.rotate(t * 2.4 + phase);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          const x = Math.cos(a) * R * 1.15, y = Math.sin(a) * R * 1.15;
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = "#bae6fd";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(-Math.cos(a) * R * 0.8, -Math.sin(a) * R * 0.8);
          ctx.lineTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8);
          ctx.stroke();
        }
        ctx.restore();
        const tw = 0.5 + 0.5 * Math.sin(t * 6 + phase);
        sparkle(R * 1.3, -R * 1.1, R * 0.55 * tw + 0.6, "#f0f9ff");
      } else {
        // swirling glowing leaf / petal dancing beside them
        const sw = Math.sin(t * 3.4 + phase);
        ctx.save();
        ctx.translate(sw * R * 0.5, Math.cos(t * 2.2 + phase) * R * 0.3);
        ctx.rotate(sw * 0.9 + t * 0.8);
        ctx.scale(Math.cos(t * 3.4 + phase) * 0.6 + 0.4 > 0 ? 1 : 1, 1);
        const petal = id === "petalia-lume";
        ctx.beginPath();
        ctx.moveTo(0, -R * 1.25);
        ctx.quadraticCurveTo(R * 0.95, -R * 0.2, 0, R * 1.15);
        ctx.quadraticCurveTo(-R * 0.95, -R * 0.2, 0, -R * 1.25);
        ctx.closePath();
        ctx.fillStyle = petal ? "#f9a8d4" : "#4ade80";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -R * 0.9); ctx.lineTo(0, R * 1.0);
        ctx.strokeStyle = petal ? "#fdf2f8" : "#dcfce7";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      }
    } else if (fac === "order") {
      if (id === "coin-sprite") {
        // shiny golden coin flipping & juggling up and down
        const jug = Math.abs(Math.sin(t * 4.2 + phase));
        ctx.save();
        ctx.translate(0, -jug * R * 1.6);
        const flip = Math.cos(t * 7 + phase);
        ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.05, 0, Math.PI * 2);
        ctx.fillStyle = flip >= 0 ? "#facc15" : "#f59e0b";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2 / Math.max(0.3, Math.abs(flip));
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.6, 0, Math.PI * 2);
        ctx.strokeStyle = "#a16207";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        sparkle(R * 1.1, -R * 1.9 * jug - R * 0.2, R * 0.45, "#fffbeb");
      } else {
        // glowing sun / moon crescent glint orbiting
        const a = t * 2.2 + phase;
        const ox = Math.cos(a) * R * 0.7;
        const oy = Math.sin(a) * R * 0.45;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(t * 1.3 + phase);
        if (id === "lunessa-moon") {
          // crescent moon: outer disc arc + inner cut arc
          ctx.beginPath();
          ctx.arc(0, 0, R * 1.1, Math.PI * 0.42, Math.PI * 1.58, false);
          ctx.arc(R * 0.42, 0, R * 0.82, Math.PI * 1.42, Math.PI * 0.58, true);
          ctx.closePath();
          ctx.fillStyle = "#e0e7ff";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.2;
          ctx.fill(); ctx.stroke();
        } else {
          // sun glint
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.4;
          for (let k = 0; k < 8; k++) {
            const ra = (k * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ra) * R * 0.95, Math.sin(ra) * R * 0.95);
            ctx.lineTo(Math.cos(ra) * R * 1.45, Math.sin(ra) * R * 1.45);
            ctx.stroke();
          }
          ctx.strokeStyle = "#fde047";
          ctx.lineWidth = 1.2;
          for (let k = 0; k < 8; k++) {
            const ra = (k * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ra) * R * 0.95, Math.sin(ra) * R * 0.95);
            ctx.lineTo(Math.cos(ra) * R * 1.45, Math.sin(ra) * R * 1.45);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(0, 0, R * 0.8, 0, Math.PI * 2);
          ctx.fillStyle = "#facc15";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.2;
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
        const tw = 0.5 + 0.5 * Math.sin(t * 5 + phase);
        sparkle(-R * 1.4, R * 1.0, R * 0.5 * tw + 0.5, "#fffbeb");
      }
    } else {
      // Chaos: shadow dagger / crescent blade twirled back-and-forth; Iron Striker spins a mini iron bolt
      if (id === "iron-striker") {
        ctx.save();
        ctx.rotate(t * 5 + phase);
        ctx.fillStyle = "#94a3b8";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-R * 0.35, -R * 1.2); ctx.lineTo(R * 0.35, -R * 1.2); ctx.lineTo(R * 0.35, R * 0.7); ctx.lineTo(0, R * 1.35); ctx.lineTo(-R * 0.35, R * 0.7);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-R * 0.55, -R * 1.35, R * 1.1, R * 0.4);
        ctx.strokeRect(-R * 0.55, -R * 1.35, R * 1.1, R * 0.4);
        ctx.restore();
      } else {
        const twirl = Math.sin(t * 4.0 + phase) * 1.15;
        ctx.save();
        ctx.rotate(twirl - side * 0.3);
        // dagger blade
        ctx.beginPath();
        ctx.moveTo(0, -R * 1.6);
        ctx.quadraticCurveTo(R * 0.55, -R * 0.4, R * 0.28, R * 0.55);
        ctx.lineTo(-R * 0.28, R * 0.55);
        ctx.quadraticCurveTo(-R * 0.55, -R * 0.4, 0, -R * 1.6);
        ctx.closePath();
        ctx.fillStyle = id === "isolde-solace" ? "#a78bfa" : "#8b5cf6";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.fill(); ctx.stroke();
        // edge highlight
        ctx.beginPath();
        ctx.moveTo(0, -R * 1.3); ctx.lineTo(0, R * 0.4);
        ctx.strokeStyle = "#ede9fe"; ctx.lineWidth = 0.9; ctx.stroke();
        // guard + grip
        ctx.fillStyle = "#fbbf24";
        ctx.strokeStyle = INK; ctx.lineWidth = 1;
        ctx.fillRect(-R * 0.7, R * 0.5, R * 1.4, R * 0.32);
        ctx.strokeRect(-R * 0.7, R * 0.5, R * 1.4, R * 0.32);
        ctx.fillStyle = "#4c1d95";
        ctx.fillRect(-R * 0.18, R * 0.82, R * 0.36, R * 0.6);
        ctx.strokeRect(-R * 0.18, R * 0.82, R * 0.36, R * 0.6);
        ctx.restore();
        // twirl motion arc
        ctx.strokeStyle = "rgba(196, 181, 253, 0.55)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.9, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();
      }
    }
    ctx.restore();
    if (typeof window !== "undefined") window.__livingProps = (window.__livingProps || 0) + 1;
  }

  drawEnemies(ctx, engine, vp) {
    const scale = Math.min(vp.w, vp.h);
    // v0.6.1: Depth-sort enemies by screen Y so closer (lower-Y) monsters naturally overlap ones behind them
    const drawList = [];
    for (const e of engine.enemies) {
      const track = e.trackPoints || engine.trackPoints;
      const np = engine.enemyPos(e);
      const p = this.vpToPx(np.x, np.y, vp);
      const base = Math.max(5.5, e.radius * scale);
      const kind = getEnemyKind(e);
      const r = e.isBoss ? base * 1.55 : e.isMini ? base * 1.25 : kind === 'tank' ? base * 1.1 : base;

      const ahead = getTrackPosition(Math.min(1, e.t + 0.012), track);
      let dx = ahead.x - np.x;
      let dy = ahead.y - np.y;
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
        const behind = getTrackPosition(Math.max(0, e.t - 0.012), track);
        dx = np.x - behind.x;
        dy = np.y - behind.y;
      }
      const angle = Math.atan2(dy, dx);
      drawList.push({ e, p, r, angle });
    }
    drawList.sort((a, b) => a.p.y - b.p.y);

    for (const item of drawList) {
      const { e, p, r, angle } = item;
      drawEnemyCreature(ctx, e, p, r, engine.time, angle);
      if (e.hitFlash > 0) {
        const hf = Math.min(1, e.hitFlash / 0.13);
        ctx.save();
        ctx.globalAlpha = hf * 0.85;
        const fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.35);
        fg.addColorStop(0, "#ffffff");
        fg.addColorStop(0.55, "#fef08a");
        fg.addColorStop(1, "rgba(254, 240, 138, 0)");
        ctx.fillStyle = fg;
        if (getMobSpriteTop(e, r) !== null) ctx.globalAlpha = hf * 0.3;
        const st = getMobSpriteTop(e, r);
        const fy = st !== null ? p.y + st + getMobSpriteSize(e, r) * 0.45 : p.y;
        const fr = st !== null ? Math.max(r * 1.35, getMobSpriteSize(e, r) * 0.42) : r * 1.35;
        if (st !== null) {
          const fg2 = ctx.createRadialGradient(p.x, fy, 0, p.x, fy, fr);
          fg2.addColorStop(0, "rgba(255,255,255,0.55)");
          fg2.addColorStop(0.5, "rgba(255,80,110,0.35)");
          fg2.addColorStop(1, "rgba(255,45,85,0)");
          ctx.fillStyle = fg2;
        }
        ctx.beginPath();
        ctx.arc(p.x, fy, fr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, fy, fr * (0.6 + (1 - hf) * 0.45), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const spriteTop = getMobSpriteTop(e, r);
      const top = spriteTop !== null ? p.y + spriteTop - (e.isBoss ? 9 : 6) : p.y - r * (e.isBoss ? 2.6 : e.isMini ? 2.1 : 1.9);
      const bw = Math.max(20, r * (e.isBoss ? 2.6 : 2.3));
      const bh = e.isBoss ? 5 : 3.5;
      const bx = p.x - bw / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.8)';
      this.roundRect(ctx, bx - 1, top - 1, bw + 2, bh + 2, 2);
      ctx.fill();
      const hpPct = Math.max(0, Math.min(1, e.hp / e.maxHp));
      ctx.fillStyle = e.isBoss ? '#f43f5e' : hpPct < 0.35 ? '#fb923c' : '#22c55e';
      ctx.fillRect(bx, top, bw * hpPct, bh);
      if (e.shield > 0) {
        const shPct = Math.min(1, e.shield / e.maxHp);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx, top + bh + 1, bw * shPct, 2);
      }
      // v0.6.9: Crisp live HP number above each regular monster's HP bar so the per-wave HP rise is visible
      if (!e.isBoss) {
        const hpNow = Math.max(0, Math.ceil(e.hp));
        const hpLbl = hpNow >= 1000000 ? (hpNow / 1000000).toFixed(1) + 'M' : hpNow >= 10000 ? (hpNow / 1000).toFixed(0) + 'K' : hpNow >= 1000 ? (hpNow / 1000).toFixed(1) + 'K' : String(hpNow);
        ctx.font = (e.isMini ? '900 8.5px' : '800 8px') + ' sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(7,9,15,0.92)';
        ctx.strokeText(hpLbl, p.x, top - 1.5);
        ctx.fillStyle = e.isMini ? '#fde047' : '#f8fafc';
        ctx.fillText(hpLbl, p.x, top - 1.5);
      }
      if (e.isBoss && e.bossDef) {
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(7,9,15,0.9)';
        ctx.strokeText(e.bossDef.name, p.x, top - 2);
        ctx.fillStyle = e.color;
        ctx.fillText(e.bossDef.name, p.x, top - 2);
      }
      ctx.restore();
    }
  }

  // v0.6.11: pick the cute chunky thrown object for a Champion / Faction
  thrownKind(proj) {
    const id = proj.champId || "";
    const f = proj.faction || "magic";
    if (f === "engineer") return "gear";
    if (f === "magic") return "fireball";
    if (f === "nature") return (id.includes("brinelle") || id.includes("frostling")) ? "snowball" : "seed";
    if (f === "order") return "coin";
    if (f === "chaos") return id.includes("iron-striker") ? "bolt" : "shuriken";
    return "fireball";
  }

  // v0.6.11: hurled 2.5D projectiles — parabolic arc, ground shadow, spin, tapered speed-trail ribbon,
  // and distinct faction-themed cartoon thrown objects with crisp dark outlines.
  drawProjectiles(ctx, engine, vp) {
    for (const proj of engine.projectiles) {
      const p = this.vpToPx(proj.x, proj.y, vp);
      const sz = Math.max(5.2, proj.size * 1.35);
      const baseCol = proj.color || "#fde047";
      const kind = this.thrownKind(proj);

      // Parabolic 2.5D lob scaled to travel distance
      let arcZ = 8;
      let prog = 0.5;
      if (proj.sx !== undefined && proj.sy !== undefined) {
        const sp = this.vpToPx(proj.sx, proj.sy, vp);
        let tp = p;
        if (proj.target && !proj.target.dead) {
          const ep = engine.enemyPos(proj.target);
          tp = this.vpToPx(ep.x, ep.y, vp);
        }
        const totD = Math.hypot(tp.x - sp.x, tp.y - sp.y);
        const trvD = Math.hypot(p.x - sp.x, p.y - sp.y);
        prog = totD > 4 ? Math.max(0, Math.min(1, trvD / totD)) : 0.5;
        const arcPeak = Math.min(34, Math.max(12, totD * 0.22));
        arcZ = 6 + Math.sin(prog * Math.PI) * arcPeak;
      }
      const py = p.y - arcZ;

      ctx.save();
      // Crisp dark ground shadow gliding beneath along the ground line
      const shScale = Math.max(0.5, 1 - arcZ * 0.014);
      ctx.fillStyle = "rgba(2, 20, 18, " + (0.50 * shScale).toFixed(2) + ")";
      ctx.beginPath();
      ctx.ellipse(p.x + 1, p.y + 3, sz * 1.05 * shScale, sz * 0.42 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tapered cartoon speed-trail ribbon behind the thrown object
      if (proj.trail && proj.trail.length > 1) {
        const pts = proj.trail.map((pt, idx) => {
          const tpx = this.vpToPx(pt.x, pt.y, vp);
          const frac = (idx + 1) / (proj.trail.length + 1);
          return { x: tpx.x, y: tpx.y - arcZ * (0.35 + 0.65 * frac) };
        });
        pts.push({ x: p.x, y: py });
        const n = pts.length;
        const left = [];
        const right = [];
        for (let k = 0; k < n; k++) {
          const a = pts[Math.max(0, k - 1)];
          const b = pts[Math.min(n - 1, k + 1)];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          const L = Math.hypot(dx, dy) || 1;
          dx /= L; dy /= L;
          const w = sz * 0.78 * Math.pow(k / (n - 1), 1.3);
          left.push({ x: pts[k].x - dy * w, y: pts[k].y + dx * w });
          right.push({ x: pts[k].x + dy * w, y: pts[k].y - dx * w });
        }
        ctx.beginPath();
        ctx.moveTo(left[0].x, left[0].y);
        for (let k = 1; k < n; k++) ctx.lineTo(left[k].x, left[k].y);
        for (let k = n - 1; k >= 0; k--) ctx.lineTo(right[k].x, right[k].y);
        ctx.closePath();
        const tg = ctx.createLinearGradient(pts[0].x, pts[0].y, p.x, py);
        const trailCol = proj.isTrans ? "#f0abfc" : baseCol;
        tg.addColorStop(0, this.hexA(trailCol, 0));
        tg.addColorStop(0.6, this.hexA(trailCol, 0.55));
        tg.addColorStop(1, "rgba(255,255,255,0.9)");
        ctx.fillStyle = tg;
        ctx.fill();
      }

      ctx.translate(p.x, py);
      const spin = proj.spin !== undefined ? proj.spin : (proj.age || 0) * 17;
      ctx.shadowColor = proj.isTrans ? "#f0abfc" : baseCol;
      ctx.shadowBlur = 8;
      const OUT = "#0f172a";

      if (kind === "gear") {
        // Spinning golden clockwork gear with teeth & center hole
        ctx.rotate(spin);
        const outerR = sz * 1.25;
        const innerR = sz * 0.86;
        const teeth = 8;
        ctx.beginPath();
        for (let i = 0; i < teeth * 4; i++) {
          const r = (i % 4 === 0 || i % 4 === 1) ? outerR : innerR;
          const a = (i * Math.PI) / (teeth * 2);
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        const gg = ctx.createRadialGradient(-sz * 0.3, -sz * 0.3, sz * 0.1, 0, 0, outerR);
        gg.addColorStop(0, "#fef9c3");
        gg.addColorStop(0.55, "#fbbf24");
        gg.addColorStop(1, "#d97706");
        ctx.fillStyle = gg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = "#1e293b";
        ctx.fill();
        ctx.strokeStyle = "#92400e";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else if (kind === "fireball") {
        // Blazing fireball with flickering tail sparks
        const ang = proj.angle || 0;
        const flick = 0.85 + 0.15 * Math.sin((proj.age || 0) * 40);
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-sz * 2.1 * flick, 0);
        ctx.quadraticCurveTo(-sz * 0.9, -sz * 0.75, sz * 0.2, -sz * 0.95);
        ctx.arc(sz * 0.2, 0, sz * 0.95, -Math.PI / 2, Math.PI / 2);
        ctx.quadraticCurveTo(-sz * 0.9, sz * 0.75, -sz * 2.1 * flick, 0);
        ctx.closePath();
        ctx.fillStyle = "#f97316";
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sz * 0.25, 0, sz * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = "#fde047";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sz * 0.35, -sz * 0.12, sz * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = "#fffbeb";
        ctx.fill();
        ctx.restore();
        // flickering tail sparks
        for (let k = 0; k < 3; k++) {
          const back = sz * (1.6 + k * 0.55);
          const off = Math.sin((proj.age || 0) * 30 + k * 2.1) * sz * 0.55;
          ctx.beginPath();
          ctx.arc(p.x * 0 - Math.cos(ang) * back - Math.sin(ang) * off, -Math.sin(ang) * back + Math.cos(ang) * off, Math.max(1.2, sz * (0.24 - k * 0.05)), 0, Math.PI * 2);
          ctx.fillStyle = k % 2 ? "#fde047" : "#fb923c";
          ctx.fill();
        }
      } else if (kind === "snowball") {
        // Spinning frost snowball / ice crystal
        ctx.rotate(spin);
        ctx.beginPath();
        ctx.arc(0, 0, sz * 1.05, 0, Math.PI * 2);
        const sg = ctx.createRadialGradient(-sz * 0.35, -sz * 0.35, sz * 0.1, 0, 0, sz * 1.05);
        sg.addColorStop(0, "#ffffff");
        sg.addColorStop(0.6, "#bae6fd");
        sg.addColorStop(1, "#38bdf8");
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // little ice crystal facets
        ctx.strokeStyle = "rgba(14, 116, 144, 0.85)";
        ctx.lineWidth = 1.1;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(-Math.cos(a) * sz * 0.62, -Math.sin(a) * sz * 0.62);
          ctx.lineTo(Math.cos(a) * sz * 0.62, Math.sin(a) * sz * 0.62);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(-sz * 0.38, -sz * 0.38, sz * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      } else if (kind === "seed") {
        // Spiky glowing seed / petal
        ctx.rotate(spin * 0.8);
        ctx.beginPath();
        const spikes = 7;
        for (let i = 0; i < spikes * 2; i++) {
          const r = i % 2 === 0 ? sz * 1.35 : sz * 0.78;
          const a = (i * Math.PI) / spikes;
          const yy = Math.sin(a) * r * 0.82;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, yy);
          else ctx.lineTo(Math.cos(a) * r, yy);
        }
        ctx.closePath();
        ctx.fillStyle = "#4ade80";
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-sz * 0.05, 0, sz * 0.5, sz * 0.34, 0.4, 0, Math.PI * 2);
        ctx.fillStyle = "#d9f99d";
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(sz * 0.55, -sz * 0.55, sz * 0.42, sz * 0.2, -0.7, 0, Math.PI * 2);
        ctx.fillStyle = "#f9a8d4";
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else if (kind === "coin") {
        // Spinning golden coin / radiant sun disc with glint (squash simulates coin flip)
        const flip = Math.abs(Math.cos(spin * 0.6));
        ctx.rotate(spin * 0.35);
        ctx.scale(0.35 + 0.65 * flip, 1);
        ctx.beginPath();
        ctx.arc(0, 0, sz * 1.12, 0, Math.PI * 2);
        const cg = ctx.createLinearGradient(-sz, -sz, sz, sz);
        cg.addColorStop(0, "#fef9c3");
        cg.addColorStop(0.5, "#facc15");
        cg.addColorStop(1, "#ca8a04");
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.72, 0, Math.PI * 2);
        ctx.strokeStyle = "#a16207";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // radiant sun-crescent mark
        ctx.beginPath();
        ctx.arc(sz * 0.08, 0, sz * 0.42, Math.PI * 0.35, Math.PI * 1.65);
        ctx.strokeStyle = "#854d0e";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // glint
        ctx.beginPath();
        ctx.moveTo(-sz * 0.55, -sz * 0.2);
        ctx.lineTo(-sz * 0.25, -sz * 0.62);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.stroke();
      } else if (kind === "bolt") {
        // Spinning mini iron boxing-bolt (chunky iron fist bolt)
        ctx.rotate(spin);
        ctx.beginPath();
        this.roundRect(ctx, -sz * 1.15, -sz * 0.8, sz * 2.3, sz * 1.6, sz * 0.55);
        const ig = ctx.createLinearGradient(0, -sz, 0, sz);
        ig.addColorStop(0, "#cbd5e1");
        ig.addColorStop(0.5, "#64748b");
        ig.addColorStop(1, "#334155");
        ctx.fillStyle = ig;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-sz * 0.6, -sz * 0.35);
        ctx.lineTo(sz * 0.3, -sz * 0.35);
        ctx.strokeStyle = "rgba(255,255,255,0.8)";
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = "#e879f9";
        ctx.beginPath();
        ctx.arc(sz * 0.55, sz * 0.2, sz * 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Spinning purple shadow shuriken-blade
        ctx.rotate(spin * 1.2);
        ctx.beginPath();
        const blades = 4;
        for (let i = 0; i < blades; i++) {
          const a = (i * Math.PI * 2) / blades;
          const tip = a;
          const mid = a + Math.PI / blades;
          ctx.lineTo(Math.cos(tip) * sz * 1.45, Math.sin(tip) * sz * 1.45);
          ctx.lineTo(Math.cos(mid) * sz * 0.5, Math.sin(mid) * sz * 0.5);
        }
        ctx.closePath();
        const bg = ctx.createRadialGradient(0, 0, sz * 0.1, 0, 0, sz * 1.45);
        bg.addColorStop(0, "#f5d0fe");
        bg.addColorStop(0.5, "#c026d3");
        bg.addColorStop(1, "#581c87");
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 1.4;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = "#0f172a";
        ctx.fill();
        ctx.strokeStyle = "#f0abfc";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawEffects(ctx, engine, vp) {
    const scale = Math.min(vp.w, vp.h);
    for (const fx of engine.effects) {
      const alpha = Math.max(0, 1 - fx.t / fx.dur);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.type === "beam") {
        const a = this.vpToPx(fx.x1, fx.y1, vp);
        const b = this.vpToPx(fx.x2, fx.y2, vp);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 6);
        ctx.lineTo(b.x, b.y - 6);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      } else if (fx.type === "ring") {
        const p = this.vpToPx(fx.x, fx.y, vp);
        const prog = fx.t / fx.dur;
        const rad = fx.maxR * scale * prog;
        // 2.5D perspective ground shockwave ellipse
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 2, rad, rad * 0.62, 0, 0, Math.PI * 2);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3.0;
        ctx.stroke();
        // Punchy comic-style 4-point star impact pops
        if (prog < 0.76) {
          const spR = rad * 0.92 + 4;
          const starSz = Math.max(2.2, 4.6 * (1 - prog));
          ctx.fillStyle = "#fef08a";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.1;
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k + prog * 1.5;
            const sx = p.x + Math.cos(a) * spR;
            const sy = p.y + Math.sin(a) * spR * 0.68 - 4 * (1 - prog);
            ctx.beginPath();
            ctx.moveTo(sx, sy - starSz);
            ctx.lineTo(sx + starSz * 0.35, sy - starSz * 0.35);
            ctx.lineTo(sx + starSz, sy);
            ctx.lineTo(sx + starSz * 0.35, sy + starSz * 0.35);
            ctx.lineTo(sx, sy + starSz);
            ctx.lineTo(sx - starSz * 0.35, sy + starSz * 0.35);
            ctx.lineTo(sx - starSz, sy);
            ctx.lineTo(sx - starSz * 0.35, sy - starSz * 0.35);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
      } else if (fx.type === "hitpop") {
        // v0.6.11: snappy cartoon hit-pop ring + 4–6 directional impact sparks
        const prog = Math.min(1, fx.t / fx.dur);
        const p = this.vpToPx(fx.x, fx.y, vp);
        const cy = p.y - 8;
        const easeOut = 1 - Math.pow(1 - prog, 2);
        ctx.save();
        ctx.translate(p.x, cy);
        // expanding outlined pop ring
        ctx.beginPath();
        ctx.arc(0, 0, 3 + easeOut * 15, 0, Math.PI * 2);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 4.2 * (1 - prog * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 3 + easeOut * 15, 0, Math.PI * 2);
        ctx.strokeStyle = prog < 0.4 ? "#ffffff" : (fx.color || "#fde047");
        ctx.lineWidth = 2.4 * (1 - prog * 0.6);
        ctx.stroke();
        // white hit-pop core
        if (prog < 0.55) {
          const cs = 7.5 * (1 - prog / 0.55) + 1.5;
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const rr = k % 2 === 0 ? cs : cs * 0.45;
            const a = (k * Math.PI) / 5 + (fx.angle || 0);
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fillStyle = "#fffbeb";
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 1.1;
          ctx.fill();
          ctx.stroke();
        }
        // directional impact sparks (mostly spraying back/outward from the hit)
        const n = fx.sparks || 5;
        for (let k = 0; k < n; k++) {
          const a = (fx.angle || 0) + Math.PI + (k - (n - 1) / 2) * 0.62;
          const r1 = 4 + easeOut * 12;
          const r2 = r1 + 6 * (1 - prog * 0.5);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
          ctx.strokeStyle = "#0f172a";
          ctx.lineWidth = 3.4;
          ctx.lineCap = "round";
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
          ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
          ctx.strokeStyle = k % 2 ? (fx.color || "#fde047") : "#ffffff";
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        ctx.restore();
      } else if (fx.type === "text") {
        const prog = fx.t / fx.dur;
        const p = this.vpToPx(fx.x, fx.y - 0.052 * prog, vp);
        const popScale = prog < 0.18 ? 0.82 + (prog / 0.18) * 0.36 : 1.0;
        ctx.translate(p.x, p.y);
        ctx.scale(popScale, popScale);
        ctx.font = "900 11px sans-serif";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 3.2;
        ctx.lineJoin = "round";
        ctx.strokeText(fx.text, 0, 0);
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, 0, 0);
      }
      ctx.restore();
    }
  }


  // v0.6.5: Frozen (Glacier Golem) & Scorched (King Chomper) tile overlays
  drawTileStatusOverlays(ctx, engine, vp) {
    if (!engine.tileFreeze && !engine.tileScorch) return;
    const { bx, by, cellW, cellH } = this.getBoardRectPx(engine.boardBounds, vp);
    const pad = Math.max(2, cellW * 0.06);

    for (let i = 0; i < ROWS * COLS; i++) {
      const frz = engine.tileFreeze ? engine.tileFreeze[i] : 0;
      const scr = engine.tileScorch ? engine.tileScorch[i] : 0;
      if (frz <= 0 && scr <= 0) continue;

      const row = Math.floor(i / COLS);
      const col = i % COLS;
      const x = bx + col * cellW + pad;
      const y = by + row * cellH + pad;
      const w = cellW - pad * 2;
      const h = cellH - pad * 2;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;

      if (frz > 0) {
        ctx.save();
        // Translucent cartoon ice block
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, "rgba(224, 242, 254, 0.72)");
        g.addColorStop(0.5, "rgba(56, 189, 248, 0.44)");
        g.addColorStop(1, "rgba(14, 116, 144, 0.62)");
        ctx.fillStyle = g;
        this.roundRect(ctx, x, y, w, h, 9);
        ctx.fill();

        // Diagonal glossy ice reflection streak
        ctx.save();
        this.roundRect(ctx, x, y, w, h, 9);
        ctx.clip();
        ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
        ctx.beginPath();
        ctx.moveTo(x - 4, y + h * 0.32);
        ctx.lineTo(x + w * 0.46, y - 4);
        ctx.lineTo(x + w * 0.66, y - 4);
        ctx.lineTo(x - 4, y + h * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Crisp frost crystal border
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = 2.2;
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 8;
        this.roundRect(ctx, x, y, w, h, 9);
        ctx.stroke();

        // Corner ice crystal shards
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#bae6fd";
        ctx.strokeStyle = "#0369a1";
        ctx.lineWidth = 1;
        const shard = Math.max(5, w * 0.16);
        const corners = [
          [x + 2, y + 2, 1, 1],
          [x + w - 2, y + 2, -1, 1],
        ];
        for (const [sx, sy, dx, dy] of corners) {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + dx * shard, sy);
          ctx.lineTo(sx + dx * shard * 0.4, sy + dy * shard * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Thaw timer pill
        const lbl = "❄️ " + frz.toFixed(1) + "s";
        ctx.font = "900 9px sans-serif";
        const tw = ctx.measureText(lbl).width + 10;
        ctx.fillStyle = "rgba(7, 26, 46, 0.86)";
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.2;
        this.roundRect(ctx, cx - tw / 2, y + h - 15, tw, 13, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, cx, y + h - 8.5);
        ctx.restore();
      } else if (scr > 0) {
        ctx.save();
        const pulse = 0.55 + 0.35 * Math.sin(engine.time * 9 + i);
        ctx.strokeStyle = "rgba(249, 115, 22, " + pulse.toFixed(2) + ")";
        ctx.fillStyle = "rgba(249, 115, 22, 0.18)";
        ctx.lineWidth = 2.2;
        this.roundRect(ctx, x, y, w, h, 9);
        ctx.fill();
        ctx.stroke();

        const lbl = "🔥 " + scr.toFixed(1) + "s";
        ctx.font = "900 9px sans-serif";
        const tw = ctx.measureText(lbl).width + 10;
        ctx.fillStyle = "rgba(45, 14, 7, 0.86)";
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = 1.1;
        this.roundRect(ctx, cx - tw / 2, y + h - 15, tw, 13, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fed7aa";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, cx, y + h - 8.5);
        ctx.restore();
      }
    }
  }

  // v0.6.5: Visual Boss Ability Cast Telegraphs
  drawBossTelegraphs(ctx, engine, vp) {
    if (!engine.bossTelegraphs || engine.bossTelegraphs.length === 0) return;
    const { bx, by, cellW, cellH } = this.getBoardRectPx(engine.boardBounds, vp);

    for (const tele of engine.bossTelegraphs) {
      const prog = Math.max(0, Math.min(1, tele.t / Math.max(0.05, tele.dur)));
      if (tele.type === "slime" && tele.boss && !tele.boss.dead) {
        const ep = engine.enemyPos(tele.boss);
        const p = this.vpToPx(ep.x, ep.y, vp);
        ctx.save();
        const rad = (14 + prog * 28);
        ctx.strokeStyle = "#2dd4bf";
        ctx.fillStyle = "rgba(74, 222, 128, " + (0.28 * (1 - prog * 0.4)).toFixed(2) + ")";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 6, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }

      for (const idx of tele.targets) {
        const row = Math.floor(idx / COLS);
        const col = idx % COLS;
        const cx = bx + (col + 0.5) * cellW;
        const cy = by + (row + 0.5) * cellH;
        const r = Math.min(cellW, cellH) * 0.42;

        ctx.save();
        if (tele.type === "meteor") {
          // Pulsing fiery target reticle + falling cartoon meteor
          ctx.strokeStyle = "#fb923c";
          ctx.fillStyle = "rgba(249, 115, 22, " + (0.18 + 0.24 * prog).toFixed(2) + ")";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r * (1.15 - prog * 0.25), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Crosshair ticks
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = 1.8;
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k + prog * 2.2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45);
            ctx.lineTo(cx + Math.cos(a) * r * 1.15, cy + Math.sin(a) * r * 1.15);
            ctx.stroke();
          }
          // Falling cartoon meteor fireball
          const startX = cx + 28 * (1 - prog);
          const startY = cy - 72 * (1 - prog);
          const mg = ctx.createRadialGradient(startX, startY, 1, startX, startY, 10 + prog * 5);
          mg.addColorStop(0, "#fef08a");
          mg.addColorStop(0.55, "#f97316");
          mg.addColorStop(1, "rgba(220, 38, 38, 0)");
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(startX, startY, 10 + prog * 5, 0, Math.PI * 2);
          ctx.fill();
        } else if (tele.type === "frost") {
          // Spinning icy snowflake crystal ring
          ctx.translate(cx, cy);
          ctx.rotate(prog * Math.PI * 1.5);
          ctx.strokeStyle = "#7dd3fc";
          ctx.fillStyle = "rgba(56, 189, 248, " + (0.16 + 0.24 * prog).toFixed(2) + ")";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, r * (1.2 - prog * 0.25), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "#e0f2fe";
          ctx.lineWidth = 1.7;
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
            ctx.stroke();
          }
        } else if (tele.type === "hex") {
          // Swirling purple arcane runes
          ctx.translate(cx, cy);
          ctx.rotate(-prog * Math.PI * 2);
          ctx.strokeStyle = "#e879f9";
          ctx.fillStyle = "rgba(168, 85, 247, " + (0.16 + 0.25 * prog).toFixed(2) + ")";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, r * (1.15 - prog * 0.2), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#f0abfc";
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI / 2) * k + prog * 3;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  formatBossHp(n) {
    const v = Math.max(0, Math.round(n));
    if (v >= 1000000) return (v / 1000000).toFixed(2) + "M";
    if (v >= 1000) return (v / 1000).toFixed(1) + "K";
    return String(v);
  }

  // v0.6.5: Live Boss HP, Shield & Ability Cast Progress Bar pinned cleanly above the 5x3 board
  drawBossHudBar(ctx, match) {
    if (!match || !match.player) return;
    let boss = match.player.getActiveBoss ? match.player.getActiveBoss() : null;
    if (!boss && match.modeId === "coop" && match.ai && match.ai.getActiveBoss) {
      boss = match.ai.getActiveBoss();
    }
    if (!boss || !boss.bossDef) return;

    const def = boss.bossDef;
    const w = this.width;
    const barW = Math.min(w - 20, 326);
    const barH = 44;
    const x = (w - barW) * 0.5;
    const y = (match.modeId === "pvp" || match.modeId === "coop") ? 26 : 6;

    ctx.save();
    // Dark cartoon card backdrop
    ctx.fillStyle = "rgba(11, 15, 28, 0.92)";
    ctx.strokeStyle = def.color || "#f97316";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 10;
    this.roundRect(ctx, x, y, barW, barH, 11);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    // Boss portrait badge on the left
    const iconBox = 34;
    const ix = x + 6;
    const iy = y + (barH - iconBox) * 0.5;
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    this.roundRect(ctx, ix, iy, iconBox, iconBox, 8);
    ctx.fill();
    const spriteImg = getBossSpriteImage(def.id);
    if (spriteImg) {
      ctx.drawImage(spriteImg, ix + 1, iy + 1, iconBox - 2, iconBox - 2);
    } else {
      ctx.font = "18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.icon || "👑", ix + iconBox * 0.5, iy + iconBox * 0.5);
    }

    const contentX = ix + iconBox + 8;
    const contentW = barW - (contentX - x) - 8;

    // Row 1: Boss Name + HP text
    ctx.font = "900 11px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#f8fafc";
    ctx.fillText((def.icon || "👑") + " " + def.name, contentX, y + 5);

    const hpText = this.formatBossHp(boss.hp) + " / " + this.formatBossHp(boss.maxHp) + (boss.shield > 0 ? " (+" + this.formatBossHp(boss.shield) + ")" : "");
    ctx.font = "800 10px sans-serif";
    ctx.textAlign = "right";
    ctx.fillStyle = boss.shield > 0 ? "#5eead4" : "#fde047";
    ctx.fillText(hpText, contentX + contentW, y + 6);

    // Row 2: HP Bar (+ Shield overlay)
    const hpY = y + 20;
    const hpH = 9;
    ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
    this.roundRect(ctx, contentX, hpY, contentW, hpH, 4.5);
    ctx.fill();

    const hpPct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    if (hpPct > 0) {
      const hg = ctx.createLinearGradient(contentX, hpY, contentX + contentW, hpY);
      hg.addColorStop(0, def.color || "#f43f5e");
      hg.addColorStop(1, def.accent || "#fbbf24");
      ctx.fillStyle = hg;
      this.roundRect(ctx, contentX, hpY, Math.max(6, contentW * hpPct), hpH, 4.5);
      ctx.fill();
    }
    if (boss.shield > 0) {
      const shPct = Math.max(0.04, Math.min(1, boss.shield / Math.max(1, boss.maxHp)));
      ctx.fillStyle = "rgba(45, 212, 191, 0.85)";
      ctx.strokeStyle = "#ccfbf1";
      ctx.lineWidth = 1;
      this.roundRect(ctx, contentX, hpY, contentW * shPct, hpH, 4.5);
      ctx.fill();
      ctx.stroke();
    }

    // Row 3: Ability Cast Progress Bar + countdown label
    const castY = y + 32;
    const castH = 6;
    const isCasting = Boolean(boss.pendingTelegraph);
    const castMax = Math.max(0.1, boss.bossCastMax || def.abilityInterval || 6);
    const castPct = isCasting
      ? 1
      : Math.max(0, Math.min(1, 1 - (boss.bossTimer / castMax)));

    const castBarW = Math.max(40, contentW * 0.44);
    ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
    this.roundRect(ctx, contentX, castY + 1, castBarW, castH, 3);
    ctx.fill();
    ctx.fillStyle = isCasting ? "#fde047" : (def.accent || "#38bdf8");
    if (castPct > 0) {
      this.roundRect(ctx, contentX, castY + 1, Math.max(4, castBarW * castPct), castH, 3);
      ctx.fill();
    }

    ctx.font = "800 9px sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isCasting ? "#fde047" : "#cbd5e1";
    const castLabel = isCasting
      ? "⚡ CASTING " + def.abilityName + "!"
      : "⚡ " + def.abilityName + " in " + Math.max(0.1, boss.bossTimer).toFixed(1) + "s";
    ctx.fillText(castLabel, contentX + contentW, castY + 4);

    ctx.restore();
  }

  drawCrossEffects(ctx, match) {
    for (const fx of match.crossEffects) {
      const progress = Math.min(1, fx.t / fx.dur);
      const alpha = Math.max(0, 1 - progress * 0.85);
      const x1 = fx.x1 * this.width;
      const y1 = fx.y1 * this.height;
      const x2 = fx.x2 * this.width;
      const y2 = fx.y2 * this.height;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = fx.color;
      ctx.lineWidth = 4;
      ctx.shadowColor = fx.color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      const mx = x1 + (x2 - x1) * progress;
      const my = y1 + (y2 - y1) * progress;
      ctx.beginPath();
      ctx.arc(mx, my, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();
    }
  }

  drawDragGhost(ctx, engine, vp, uiState) {
    if (uiState.dragFromIdx < 0) return;
    const u = engine.grid[uiState.dragFromIdx];
    if (!u) return;
    const b = engine.boardBounds;
    const cw = (b.width * vp.w) / COLS;
    const ch = (b.height * vp.h) / ROWS;
    ctx.save();
    ctx.globalAlpha = 0.88;
    this.drawSingleUnit(ctx, engine, u, uiState.dragX, uiState.dragY, cw, ch, -1);
    ctx.restore();
  }

  hexA(hex, a) {
    if (!hex || hex[0] !== "#" || (hex.length !== 7 && hex.length !== 4)) return "rgba(245, 185, 66, " + a + ")";
    let h = hex.slice(1);
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return "rgba(" + ((n >> 16) & 255) + ", " + ((n >> 8) & 255) + ", " + (n & 255) + ", " + a + ")";
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}