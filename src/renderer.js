import { CHAMPION_MAP, TRANSCENDENT_MODES, UTILITY_COOLDOWNS, getChampionSprite, getChampionBattleSprite } from "./data.js?v=0.7.5";
import { drawEnemyCreature, getEnemyKind, getMobSpriteTop, getMobSpriteSize, getMobSpriteKey, getBossSpriteImage } from "./enemyArt.js?v=0.7.5";
import { consumeBattleMotionImpulse } from "./live25d.js?v=0.7.5";
import { drawSpriteSheetFrame, preloadSpriteSheets } from "./spritesheets.js?v=0.7.5";
import { drawChampionBattle3D, has3DChampionRig } from "./rig3d.js?v=0.7.5";
import { Arena3D, PEDESTAL_TOP_Y, ROAD_TOP_Y } from "./arena3d.js?v=0.7.5";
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
  PVP_AI_BOARD,
  PVP_PLAYER_BOARD,
  PVP_AI_TRACK,
  PVP_PLAYER_TRACK,
  getTrackPosition,
  getTileCenter,
} from "./engine.js?v=0.7.5";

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
  preloadSpriteSheets(deck);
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
    const arenaCanvas = typeof document !== "undefined" ? document.getElementById("arena3d-canvas") : null;
    this.arena3d = arenaCanvas ? new Arena3D(arenaCanvas) : null;
    if (typeof window !== "undefined") {
      window.__battleRenderer = this;
      window.__arena3d = this.arena3d;
    }
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(240, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._bgCacheKey = "";
    this._arenaBgImg = new Image();
    this._arenaBgReady = false;
    this._arenaBgImg.onload = () => { this._arenaBgReady = true; this._bgCacheKey = ""; };
    this._arenaBgImg.src = "assets/ui/bg-arena-forge.jpg?v=0.7.5";
    if (this.arena3d) this.arena3d.resize(this.width, this.height, this.dpr);
  }

  // v0.7.3: One isotropic square viewport for every mode (side = min(canvas w, h), centered).
  // Engine arena coordinates are authored in this space, so tiles stay perfectly 1:1 square and
  // portrait canvases gain visible temple floor above and below the square.
  getArenaViewport() {
    const w = this.width;
    const h = this.height;
    const s = Math.min(w, h);
    return { x: (w - s) * 0.5, y: (h - s) * 0.5, w: s, h: s };
  }

  getPlayerViewport(modeId) {
    void modeId;
    return this.getArenaViewport();
  }

  getAiViewport() {
    return this.getArenaViewport();
  }

  _boardBoundsFor(modeId, isAi) {
    if (isAi) return modeId === "pvp" ? PVP_AI_BOARD : modeId === "coop" ? COOP_TOP_BOARD : null;
    return modeId === "coop" ? COOP_BOT_BOARD : modeId === "pvp" ? PVP_PLAYER_BOARD : SOLO_BOARD_BOUNDS;
  }

  _projectBoardPixelRect(b, vp) {
    if (!b) return null;
    if (this.arena3d && this.arena3d.ok) {
      const corners = [
        this.arena3d.worldToScreen(b.left, b.top, PEDESTAL_TOP_Y),
        this.arena3d.worldToScreen(b.left + b.width, b.top, PEDESTAL_TOP_Y),
        this.arena3d.worldToScreen(b.left + b.width, b.top + b.height, PEDESTAL_TOP_Y),
        this.arena3d.worldToScreen(b.left, b.top + b.height, PEDESTAL_TOP_Y),
      ];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of corners) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    return {
      x: vp.x + b.left * vp.w,
      y: vp.y + b.top * vp.h,
      w: b.width * vp.w,
      h: b.height * vp.h,
    };
  }

  _raycastBoardTile(px, py, b, vp) {
    if (!b) return -1;
    if (this.arena3d && this.arena3d.ok) {
      const w = this.arena3d.screenToWorld(px, py, PEDESTAL_TOP_Y);
      if (!w) return -1;
      if (w.x < b.left || w.x > b.left + b.width || w.y < b.top || w.y > b.top + b.height) return -1;
      const c = Math.min(COLS - 1, Math.max(0, Math.floor(((w.x - b.left) / b.width) * COLS)));
      const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((w.y - b.top) / b.height) * ROWS)));
      return r * COLS + c;
    }
    const rect = { x: vp.x + b.left * vp.w, y: vp.y + b.top * vp.h, w: b.width * vp.w, h: b.height * vp.h };
    if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return -1;
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((px - rect.x) / rect.w) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((py - rect.y) / rect.h) * ROWS)));
    return r * COLS + c;
  }

  traceTileQuad(ctx, b, r, c, inset = 0.05, height = PEDESTAL_TOP_Y) {
    const cw = b.width / COLS;
    const ch = b.height / ROWS;
    const x0 = b.left + (c + inset) * cw;
    const x1 = b.left + (c + 1 - inset) * cw;
    const y0 = b.top + (r + inset) * ch;
    const y1 = b.top + (r + 1 - inset) * ch;
    const p0 = this.vpToPx(x0, y0, this.getArenaViewport(), height);
    const p1 = this.vpToPx(x1, y0, this.getArenaViewport(), height);
    const p2 = this.vpToPx(x1, y1, this.getArenaViewport(), height);
    const p3 = this.vpToPx(x0, y1, this.getArenaViewport(), height);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    return { p0, p1, p2, p3, cx: (p0.x + p1.x + p2.x + p3.x) * 0.25, cy: (p0.y + p1.y + p2.y + p3.y) * 0.25 };
  }

  getPlayerBoardPixelRect(modeId) {
    if (this.arena3d && this.arena3d.ok) this.arena3d.setMode(modeId);
    return this._projectBoardPixelRect(this._boardBoundsFor(modeId, false), this.getPlayerViewport(modeId));
  }

  hitTestTile(px, py, modeId = 'blitz') {
    if (this.arena3d && this.arena3d.ok) this.arena3d.setMode(modeId);
    return this._raycastBoardTile(px, py, this._boardBoundsFor(modeId, false), this.getPlayerViewport(modeId));
  }

  getAiBoardPixelRect(modeId) {
    const b = this._boardBoundsFor(modeId, true);
    if (!b) return null;
    if (this.arena3d && this.arena3d.ok) this.arena3d.setMode(modeId);
    return this._projectBoardPixelRect(b, this.getAiViewport());
  }

  hitTestAiTile(px, py, modeId = 'blitz') {
    const b = this._boardBoundsFor(modeId, true);
    if (!b) return -1;
    if (this.arena3d && this.arena3d.ok) this.arena3d.setMode(modeId);
    return this._raycastBoardTile(px, py, b, this.getAiViewport());
  }

  // v0.7.3: 3D perspective selection quad around the inspected Rival / Partner tile.
  drawAiInspectHighlight(ctx, match, uiState) {
    if (!uiState || !(uiState.inspectAiIdx >= 0) || !match.ai) return;
    const b = this._boardBoundsFor(match.modeId, true);
    if (!b) return;
    const idx = uiState.inspectAiIdx;
    const c = idx % COLS, rr = Math.floor(idx / COLS);
    const coop = match.modeId === "coop";
    const col = coop ? "52, 211, 153" : "251, 113, 133";
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 220);
    ctx.save();
    ctx.shadowColor = "rgba(" + col + ", 0.95)";
    ctx.shadowBlur = 10 + 6 * pulse;
    ctx.strokeStyle = "rgba(" + col + ", " + (0.78 + 0.22 * pulse).toFixed(3) + ")";
    ctx.lineWidth = 3;
    this.traceTileQuad(ctx, b, rr, c, 0.04, PEDESTAL_TOP_Y + 0.02);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.2;
    this.traceTileQuad(ctx, b, rr, c, 0.09, PEDESTAL_TOP_Y + 0.02);
    ctx.stroke();
    ctx.restore();
  }

  // Alias kept for callers that use render().
  render(match, uiState) {
    this.draw(match, uiState);
  }

  // v0.7.3: Pre-render Matte Clay-3D sunlit meadow & sculpted outer diorama scenery to an offscreen canvas for 60fps
  ensureBgCache(modeId) {
    const w = this.width;
    const h = this.height;
    const key = "v070forge:" + (this._arenaBgReady ? 1 : 0) + ":" + w + "x" + h + "@" + this.dpr + ":" + (modeId || "solo");
    if (this._bgCanvas && this._bgCacheKey === key) return this._bgCanvas;
    const off = this._bgCanvas || document.createElement("canvas");
    off.width = Math.floor(w * this.dpr);
    off.height = Math.floor(h * this.dpr);
    const c = off.getContext("2d");
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // v0.7.3: Floor-to-ceiling 3D sculpted arcane fortress arena backdrop
    if (this._arenaBgReady && this._arenaBgImg && this._arenaBgImg.naturalWidth > 0) {
      const iw = this._arenaBgImg.naturalWidth;
      const ih = this._arenaBgImg.naturalHeight;
      const scale = Math.max(w / iw, h / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      c.drawImage(this._arenaBgImg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      // Soft atmospheric depth vignette so 5x3 tiles & units pop cleanly
      const vig = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      vig.addColorStop(0, "rgba(10, 12, 22, 0.14)");
      vig.addColorStop(1, "rgba(6, 8, 16, 0.42)");
      c.fillStyle = vig;
      c.fillRect(0, 0, w, h);
      this._bgCanvas = off;
      this._bgCacheKey = key;
      return off;
    }
    // Fallback gradient while arena image loads
    const bg = c.createRadialGradient(w * 0.44, h * 0.34, 16, w * 0.5, h * 0.52, Math.max(w, h) * 0.86);
    bg.addColorStop(0, "#97c65a");
    bg.addColorStop(0.42, "#7eb146");
    bg.addColorStop(0.78, "#629434");
    bg.addColorStop(1, "#4b7726");
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    // Soft sculpted clay-hill undulations & sunlit warm clearing wash
    c.save();
    c.fillStyle = "rgba(230, 245, 175, 0.16)";
    c.beginPath();
    c.ellipse(w * 0.28, h * 0.18, w * 0.44, h * 0.18, -0.14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "rgba(42, 74, 22, 0.18)";
    c.beginPath();
    c.ellipse(w * 0.80, h * 0.88, w * 0.48, h * 0.18, 0.12, 0, Math.PI * 2);
    c.fill();

    // Warm upper-left studio sunlight bloom
    const sun = c.createRadialGradient(w * 0.16, h * 0.08, 8, w * 0.16, h * 0.08, Math.max(w, h) * 0.68);
    sun.addColorStop(0, "rgba(255, 250, 214, 0.28)");
    sun.addColorStop(0.45, "rgba(220, 242, 166, 0.10)");
    sun.addColorStop(1, "rgba(126, 177, 70, 0)");
    c.fillStyle = sun;
    c.fillRect(0, 0, w, h);

    // Subtle matte grass texture tufts
    const tufts = [
      [0.08, 0.14], [0.92, 0.14], [0.06, 0.34], [0.94, 0.36],
      [0.06, 0.64], [0.94, 0.62], [0.08, 0.86], [0.92, 0.86],
      [0.24, 0.06], [0.50, 0.05], [0.76, 0.06],
      [0.26, 0.94], [0.52, 0.95], [0.75, 0.94],
    ];
    for (const [tx, ty] of tufts) {
      const gx = tx * w;
      const gy = ty * h;
      c.fillStyle = "rgba(38, 66, 18, 0.20)";
      c.beginPath();
      c.ellipse(gx + 1.5, gy + 2, 10, 4.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#8bc04f";
      c.beginPath();
      c.ellipse(gx - 3, gy - 1, 3.2, 5.2, -0.35, 0, Math.PI * 2);
      c.ellipse(gx + 0.5, gy - 2, 3.0, 5.6, 0.08, 0, Math.PI * 2);
      c.ellipse(gx + 4, gy - 1, 3.0, 4.8, 0.38, 0, Math.PI * 2);
      c.fill();
    }

    const isSplit = modeId === "pvp";
    const s = Math.min(w, h) / 420;
    const scenery = [];
    const rec = (kind, x, y, sz, col) => { scenery.push({ kind, x, y, sz: sz || 8, col: col || "#ffffff" }); };

    const drawClaySphere = (x, y, r, hi, mid, lo) => {
      const g = c.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.08, x, y, r * 1.05);
      g.addColorStop(0, hi);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, lo);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };

    const drawStone = (x, y, rx, ry, col = "#b2aba0") => {
      c.save();
      c.fillStyle = "rgba(32, 56, 18, 0.34)";
      c.beginPath();
      c.ellipse(x + 2.5, y + ry * 0.65, rx * 1.08, ry * 0.85, 0, 0, Math.PI * 2);
      c.fill();
      const sg = c.createRadialGradient(x - rx * 0.3, y - ry * 0.35, 1, x, y + ry * 0.1, Math.max(rx, ry) * 1.15);
      sg.addColorStop(0, "#d6d0c5");
      sg.addColorStop(0.55, col);
      sg.addColorStop(1, "#6f6a61");
      c.fillStyle = sg;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#7cb342";
      c.beginPath();
      c.ellipse(x + rx * 0.3, y - ry * 0.15, rx * 0.32, ry * 0.28, 0.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    const drawBush = (x, y, r, flowerCol = "#fde047") => {
      c.save();
      c.fillStyle = "rgba(32, 56, 18, 0.34)";
      c.beginPath();
      c.ellipse(x + r * 0.2, y + r * 0.52, r * 1.2, r * 0.52, 0, 0, Math.PI * 2);
      c.fill();
      drawClaySphere(x - r * 0.45, y + r * 0.08, r * 0.6, "#8fc454", "#6b9e38", "#487022");
      drawClaySphere(x + r * 0.46, y + r * 0.10, r * 0.56, "#88bd4d", "#639632", "#43691f");
      drawClaySphere(x, y - r * 0.14, r * 0.72, "#a7d96c", "#7bb143", "#4e7a25");
      const pts = [[-0.28, -0.22], [0.24, -0.1], [0.02, 0.14]];
      for (const [fx, fy] of pts) {
        c.fillStyle = "rgba(32, 56, 18, 0.25)";
        c.beginPath();
        c.arc(x + r * fx + 0.8, y + r * fy + 1.2, 2.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = flowerCol;
        c.beginPath();
        c.arc(x + r * fx, y + r * fy, 2.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = "#fffbeb";
        c.beginPath();
        c.arc(x + r * fx - 0.6, y + r * fy - 0.6, 1.0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    const drawTree = (x, y, r) => {
      c.save();
      c.fillStyle = "rgba(30, 52, 16, 0.36)";
      c.beginPath();
      c.ellipse(x + r * 0.28, y + r * 0.82, r * 1.15, r * 0.52, 0, 0, Math.PI * 2);
      c.fill();
      const tg = c.createLinearGradient(x - r * 0.28, y, x + r * 0.28, y);
      tg.addColorStop(0, "#9c6b43");
      tg.addColorStop(0.45, "#7d5130");
      tg.addColorStop(1, "#59361d");
      c.fillStyle = tg;
      c.beginPath();
      c.moveTo(x - r * 0.22, y + r * 0.12);
      c.lineTo(x - r * 0.30, y + r * 0.82);
      c.quadraticCurveTo(x, y + r * 0.96, x + r * 0.30, y + r * 0.82);
      c.lineTo(x + r * 0.22, y + r * 0.12);
      c.closePath();
      c.fill();
      drawClaySphere(x - r * 0.52, y + r * 0.08, r * 0.58, "#88be4f", "#649833", "#446b20");
      drawClaySphere(x + r * 0.52, y + r * 0.10, r * 0.56, "#84ba4b", "#5f932f", "#3f651d");
      drawClaySphere(x - r * 0.24, y - r * 0.28, r * 0.62, "#a3d668", "#79af42", "#4d7a24");
      drawClaySphere(x + r * 0.26, y - r * 0.22, r * 0.56, "#96ca5c", "#6ea439", "#477221");
      drawClaySphere(x - r * 0.04, y - r * 0.42, r * 0.54, "#b6e37d", "#88be4e", "#58892c");
      c.restore();
    };

    const drawFlowers = (x, y, col) => {
      c.save();
      const offsets = [[0, 0], [6, 3], [-5, 4]];
      for (const [ox, oy] of offsets) {
        c.fillStyle = "rgba(32, 56, 18, 0.25)";
        c.beginPath();
        c.arc(x + ox + 1, y + oy + 1.4, 3.0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = col;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          c.beginPath();
          c.arc(x + ox + Math.cos(a) * 1.6, y + oy + Math.sin(a) * 1.6, 1.5, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = "#fef08a";
        c.beginPath();
        c.arc(x + ox, y + oy, 1.25, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    if (!isSplit) {
      drawTree(w * 0.065, h * 0.065, 17 * s); rec("tree", w * 0.065, h * 0.065, 17 * s);
      drawTree(w * 0.935, h * 0.065, 16 * s); rec("tree", w * 0.935, h * 0.065, 16 * s);
      drawTree(w * 0.055, h * 0.91, 16 * s); rec("tree", w * 0.055, h * 0.91, 16 * s);
      drawTree(w * 0.945, h * 0.90, 17 * s); rec("tree", w * 0.945, h * 0.90, 17 * s);

      drawBush(w * 0.24, h * 0.042, 11.5 * s, "#f87171"); rec("bush", w * 0.24, h * 0.042, 11.5 * s, "#f87171");
      drawBush(w * 0.76, h * 0.042, 11.5 * s, "#fde047"); rec("bush", w * 0.76, h * 0.042, 11.5 * s, "#fde047");
      drawStone(w * 0.43, h * 0.045, 10 * s, 5.5 * s);
      drawStone(w * 0.56, h * 0.042, 8 * s, 4.5 * s, "#c7c1b6");

      drawBush(w * 0.036, h * 0.42, 10.5 * s, "#60a5fa"); rec("bush", w * 0.036, h * 0.42, 10.5 * s, "#60a5fa");
      drawBush(w * 0.964, h * 0.44, 10.5 * s, "#fb923c"); rec("bush", w * 0.964, h * 0.44, 10.5 * s, "#fb923c");
      drawStone(w * 0.045, h * 0.68, 9.5 * s, 5.5 * s);
      drawStone(w * 0.955, h * 0.68, 9.5 * s, 5.5 * s);

      drawBush(w * 0.22, h * 0.955, 11.5 * s, "#fde047"); rec("bush", w * 0.22, h * 0.955, 11.5 * s, "#fde047");
      drawBush(w * 0.78, h * 0.955, 11.5 * s, "#f472b6"); rec("bush", w * 0.78, h * 0.955, 11.5 * s, "#f472b6");
      drawStone(w * 0.46, h * 0.952, 10.5 * s, 5.5 * s);
      drawStone(w * 0.57, h * 0.958, 7.5 * s, 4.2 * s, "#c7c1b6");

      drawFlowers(w * 0.14, h * 0.055, "#ffffff"); rec("flower", w * 0.14, h * 0.055, 6 * s, "#ffffff");
      drawFlowers(w * 0.85, h * 0.055, "#f472b6"); rec("flower", w * 0.85, h * 0.055, 6 * s, "#f472b6");
      drawFlowers(w * 0.04, h * 0.26, "#fde047"); rec("flower", w * 0.04, h * 0.26, 6 * s, "#fde047");
      drawFlowers(w * 0.96, h * 0.27, "#ffffff"); rec("flower", w * 0.96, h * 0.27, 6 * s, "#ffffff");
      drawFlowers(w * 0.14, h * 0.94, "#60a5fa"); rec("flower", w * 0.14, h * 0.94, 6 * s, "#60a5fa");
      drawFlowers(w * 0.86, h * 0.94, "#fde047"); rec("flower", w * 0.86, h * 0.94, 6 * s, "#fde047");

      const soloVp = { x: 0, y: Math.round(h * 0.14), w, h: Math.round(h * 0.72) };
      if (soloVp.y > 46) {
        const ty = soloVp.y * 0.48;
        drawTree(w * 0.18, ty, 16 * s); rec("tree", w * 0.18, ty, 16 * s);
        drawTree(w * 0.82, ty, 15 * s); rec("tree", w * 0.82, ty, 15 * s);
        drawBush(w * 0.36, ty + 6 * s, 10.5 * s, "#fde047"); rec("bush", w * 0.36, ty + 6 * s, 10.5 * s, "#fde047");
        drawBush(w * 0.64, ty + 4 * s, 11 * s, "#f472b6"); rec("bush", w * 0.64, ty + 4 * s, 11 * s, "#f472b6");
        drawStone(w * 0.50, ty + 8 * s, 12 * s, 6 * s, "#c7c1b6");
        drawFlowers(w * 0.43, ty - 2 * s, "#ffffff"); rec("flower", w * 0.43, ty - 2 * s, 6 * s, "#ffffff");
        drawFlowers(w * 0.72, ty + 10 * s, "#fde047"); rec("flower", w * 0.72, ty + 10 * s, 6 * s, "#fde047");
      }
      const bottomMargin = h - (soloVp.y + soloVp.h);
      if (bottomMargin > 46) {
        const by2 = soloVp.y + soloVp.h + bottomMargin * 0.52;
        drawTree(w * 0.16, by2, 15.5 * s); rec("tree", w * 0.16, by2, 15.5 * s);
        drawTree(w * 0.84, by2, 16 * s); rec("tree", w * 0.84, by2, 16 * s);
        drawBush(w * 0.35, by2 - 2 * s, 11 * s, "#60a5fa"); rec("bush", w * 0.35, by2 - 2 * s, 11 * s, "#60a5fa");
        drawBush(w * 0.65, by2, 11 * s, "#fde047"); rec("bush", w * 0.65, by2, 11 * s, "#fde047");
        drawStone(w * 0.50, by2 - 4 * s, 12 * s, 6 * s);
        drawFlowers(w * 0.26, by2 + 6 * s, "#f472b6"); rec("flower", w * 0.26, by2 + 6 * s, 6 * s, "#f472b6");
        drawFlowers(w * 0.57, by2 + 8 * s, "#ffffff"); rec("flower", w * 0.57, by2 + 8 * s, 6 * s, "#ffffff");
      }
    } else {
      drawBush(w * 0.035, h * 0.08, 9.5 * s, "#fde047"); rec("bush", w * 0.035, h * 0.08, 9.5 * s, "#fde047");
      drawBush(w * 0.965, h * 0.08, 9.5 * s, "#f472b6"); rec("bush", w * 0.965, h * 0.08, 9.5 * s, "#f472b6");
      drawBush(w * 0.035, h * 0.94, 10.5 * s, "#60a5fa"); rec("bush", w * 0.035, h * 0.94, 10.5 * s, "#60a5fa");
      drawBush(w * 0.965, h * 0.94, 10.5 * s, "#fde047"); rec("bush", w * 0.965, h * 0.94, 10.5 * s, "#fde047");
      drawStone(w * 0.035, h * 0.54, 8 * s, 4.5 * s);
      drawStone(w * 0.965, h * 0.54, 8 * s, 4.5 * s);
    }

    c.restore();
    this._sceneryAnchors = scenery;
    this._bgCanvas = off;
    this._bgCacheKey = key;
    return off;
  }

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
    // v0.7.3: drifting warm ember motes rising from the forge lava channels
    for (let k = 0; k < 16; k++) {
      const sp = 0.035 + (k % 4) * 0.012;
      const fx = ((k * 0.173 + t * sp) % 1.1) - 0.05;
      const fy = 1.05 - (((k * 0.37) + t * (0.05 + (k % 3) * 0.02)) % 1.1);
      const a = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 2.4 + k * 1.9));
      ctx.globalAlpha = a;
      ctx.fillStyle = k % 3 === 0 ? "#fdba74" : "#fb923c";
      ctx.shadowColor = "#f97316";
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.arc(fx * w, fy * h, 1.6 + (k % 3) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    void match;
  }


  // Live FX layered over the painted AAA arena plates: brazier flicker, rising embers,
  // and marching chevron pulses along the monster roads. Positions are in 390x728 plate pixels.
  drawPaintedArenaFx(ctx, match, timeSec) {
    const mode = match.modeId === "pvp" ? "pvp" : match.modeId === "coop" ? "coop" : "solo";
    const sx = this.width / 390;
    const sy = this.height / 728;
    const t = timeSec || 0;
    const braziers = {
      solo: [
        [66.8, 115.1, 11], [323.1, 113.6, 11],
        [20.1, 223.4, 13], [368.8, 223.0, 13],
        [12.6, 531.2, 18], [372.6, 532.5, 18],
      ],
      pvp: [
        [72.6, 103.3, 9], [316.5, 103.2, 9],
        [68.4, 148.6, 10], [321.3, 148.5, 10],
        [19.3, 196.0, 12], [370.3, 195.8, 12],
        [24.6, 258.6, 12], [365.2, 258.1, 12],
        [12.5, 347.0, 14], [377.6, 346.9, 14],
        [8.0, 496.0, 10], [382.0, 496.0, 10],
        [18.4, 642.4, 18], [370.0, 641.6, 18],
      ],
      coop: [
        [74.1, 116.9, 12], [319.0, 116.6, 12],
        [23.4, 271.7, 14], [364.1, 278.3, 14],
        [15.1, 361.3, 13], [372.0, 366.0, 12],
        [16.5, 643.5, 18], [374.9, 621.8, 18],
      ],
    }[mode];

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < braziers.length; i++) {
      const [bx, by, br] = braziers[i];
      const x = bx * sx;
      const y = by * sy;
      const flick = 0.55 + 0.28 * Math.sin(t * 8.4 + i * 1.7) + 0.17 * Math.sin(t * 13.1 + i * 0.9);
      const rad = br * sx * (1.15 + 0.12 * flick);
      const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, "rgba(255, 214, 140," + (0.22 * flick).toFixed(3) + ")");
      g.addColorStop(0.35, "rgba(249, 115, 22," + (0.16 * flick).toFixed(3) + ")");
      g.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();

      // tiny sparks lifting off the flame
      for (let s = 0; s < 3; s++) {
        const life = (t * (0.55 + s * 0.12) + i * 0.37 + s * 0.29) % 1;
        const px = x + Math.sin(t * 3.1 + i + s * 2.2) * (3 + s) * sx;
        const py = y - life * (16 + br * 0.45) * sy;
        const a = (1 - life) * 0.75 * flick;
        ctx.fillStyle = "rgba(255, 186, 92," + a.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(px, py, (1.1 + (s % 2) * 0.5) * sx, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // gently rising warm ember motes along the temple walls
    for (let k = 0; k < 18; k++) {
      const side = k % 2 === 0 ? 0.045 : 0.955;
      const drift = Math.sin(t * 0.7 + k * 1.3) * 0.018;
      const fy = 1.02 - ((k * 0.137 + t * (0.035 + (k % 4) * 0.008)) % 1.08);
      const fx = side + drift;
      const a = 0.18 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.7));
      ctx.globalAlpha = a;
      ctx.fillStyle = k % 3 === 0 ? "#fdba74" : "#fb923c";
      ctx.beginPath();
      ctx.arc(fx * this.width, fy * this.height, (1.3 + (k % 3) * 0.45) * sx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    this.drawPaintedTrackChevrons(ctx, match, t);
  }

  drawPaintedTrackChevrons(ctx, match, t) {
    if (!this.arena3d || !this.arena3d.ok) return;
    const mode = match.modeId === "pvp" ? "pvp" : match.modeId === "coop" ? "coop" : "solo";
    const tracks = mode === "pvp"
      ? [PVP_PLAYER_TRACK, PVP_AI_TRACK]
      : mode === "coop"
        ? [COOP_BOT_TRACK, COOP_TOP_TRACK]
        : [TRACK_POINTS];
    const project = (pt) => this.arena3d.worldToScreen(pt.x, pt.y, ROAD_TOP_Y);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let ti = 0; ti < tracks.length; ti++) {
      const pts = tracks[ti].map(project);
      const segs = [];
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy);
        segs.push({ a: pts[i], b: pts[i + 1], dx, dy, len, start: total });
        total += len;
      }
      if (total < 8) continue;
      const spacing = 34;
      const count = Math.max(2, Math.floor(total / spacing));
      for (let n = 0; n < count; n++) {
        const dist = ((n + 0.5) / count) * total;
        let seg = segs[segs.length - 1];
        for (let i = 0; i < segs.length; i++) {
          if (dist <= segs[i].start + segs[i].len) { seg = segs[i]; break; }
        }
        const u = seg.len > 0 ? (dist - seg.start) / seg.len : 0;
        const x = seg.a.x + seg.dx * u;
        const y = seg.a.y + seg.dy * u;
        if (x < -8 || y < -8 || x > this.width + 8 || y > this.height + 8) continue;
        const ang = Math.atan2(seg.dy, seg.dx);
        const wave = 0.5 + 0.5 * Math.sin(t * 3.6 - n * 0.85 - ti * 1.4);
        const alpha = 0.10 + 0.38 * wave;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.strokeStyle = mode === "pvp"
          ? "rgba(125, 211, 252," + alpha.toFixed(3) + ")"
          : "rgba(250, 204, 110," + alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-4.2, -3.4);
        ctx.lineTo(2.4, 0);
        ctx.lineTo(-4.2, 3.4);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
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

    if (this.arena3d && this.arena3d.ok) {
      // Unified 3D Three.js Battleground renders behind our transparent 2D gameplay canvas
      this.arena3d.render(match.modeId, now / 1000);
      if (this.arena3d.plateForMode && this.arena3d.plateForMode(match.modeId)) {
        this.drawPaintedArenaFx(ctx, match, now / 1000);
      }
    } else {
      const bgCanvas = this.ensureBgCache(match.modeId);
      ctx.drawImage(bgCanvas, 0, 0, w, h);
      this.drawLivingScenery(ctx, match);
    }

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

    // v0.7.3: center battle divider between the mirrored tracks, with live HP / wave pills
    const divY = (this.arena3d && this.arena3d.ok) ? this.arena3d.worldToScreen(0.5, 0.3821, 0.24).y : (aiVp.y + 0.3821 * aiVp.h);
    ctx.save();
    const dg = ctx.createLinearGradient(10, 0, w - 10, 0);
    dg.addColorStop(0, "rgba(184, 138, 56, 0)");
    dg.addColorStop(0.2, "rgba(226, 184, 92, 0.85)");
    dg.addColorStop(0.8, "rgba(226, 184, 92, 0.85)");
    dg.addColorStop(1, "rgba(184, 138, 56, 0)");
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(10, divY - 1, w - 20, 5);
    ctx.fillStyle = dg;
    ctx.fillRect(10, divY - 1.5, w - 20, 3);
    ctx.shadowColor = "rgba(249, 115, 22, 0.8)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "rgba(249, 115, 22, 0.35)";
    ctx.fillRect(10, divY + 1.5, w - 20, 1.2);
    ctx.shadowBlur = 0;
    const pill = (cx, text, accent) => {
      ctx.font = "800 9.5px sans-serif";
      const tw = ctx.measureText(text).width + 16;
      ctx.fillStyle = "rgba(10, 12, 18, 0.9)";
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.3;
      this.roundRect(ctx, cx - tw / 2, divY - 9, tw, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cx, divY + 0.5);
    };
    const hearts = (n) => "\u2665".repeat(Math.max(0, n)) + "\u2661".repeat(Math.max(0, 3 - n));
    pill(w * 0.22, "RIVAL " + hearts(match.ai.lives), "#fb7185");
    pill(w * 0.78, "YOU " + hearts(match.player.lives) + "  W" + match.player.wave, "#34d399");
    // v0.7.3: carved obsidian VS crest with antique-brass rim
    ctx.beginPath();
    ctx.arc(w * 0.5, divY, 13, 0, Math.PI * 2);
    const vsg = ctx.createRadialGradient(w * 0.5, divY - 4, 2, w * 0.5, divY, 13);
    vsg.addColorStop(0, "#1d2942");
    vsg.addColorStop(1, "#070b15");
    ctx.fillStyle = vsg;
    ctx.fill();
    ctx.strokeStyle = "#c89d4e";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5, divY, 10.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(240, 211, 138, 0.35)";
    ctx.lineWidth = 0.8;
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

    // v0.7.3 sideways T: both lanes enter off-screen on the left, meet at the center-left junction,
    // and share the middle corridor to the right-edge Home Base gate.
    if (!(this.arena3d && this.arena3d.ok)) {
      this.drawPolylineTrack(ctx, COOP_TOP_TRACK, vp, match.ai.time, false, { spawn: "top" });
      this.drawPolylineTrack(ctx, COOP_BOT_TRACK, vp, match.player.time, true, { spawn: "bottom", homeFacing: "right" });
    }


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
    // v0.7.3: recessed dark-obsidian rival/partner banner with antique-brass trim + accent rune end-caps
    ctx.save();
    ctx.font = "800 10px sans-serif";
    const tw = ctx.measureText(text).width + 30;
    const x0 = cx - tw / 2;
    const g = ctx.createLinearGradient(0, cy - 10, 0, cy + 10);
    g.addColorStop(0, "rgba(23, 33, 58, 0.95)");
    g.addColorStop(0.5, "rgba(11, 16, 29, 0.95)");
    g.addColorStop(1, "rgba(6, 9, 17, 0.95)");
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    this.roundRect(ctx, x0, cy - 8.5, tw, 21, 4);
    ctx.fill();
    ctx.fillStyle = g;
    this.roundRect(ctx, x0, cy - 10, tw, 20, 4);
    ctx.fill();
    ctx.strokeStyle = "#c89d4e";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
    ctx.lineWidth = 1;
    this.roundRect(ctx, x0 + 2, cy - 8, tw - 4, 16, 3);
    ctx.stroke();
    // accent underline glow (crimson ember for Rival, emerald-cyan rune for Partner)
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x0 + 12, cy + 7.2, tw - 24, 1.2);
    ctx.globalAlpha = 1;
    // diamond rune end-caps
    for (const dx of [x0 + 7, x0 + tw - 7]) {
      ctx.save();
      ctx.translate(dx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = accentColor;
      ctx.shadowBlur = 6;
      ctx.fillStyle = accentColor;
      ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
      ctx.restore();
    }
    ctx.fillStyle = "#f6ecd2";
    ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
    ctx.shadowBlur = 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy);
    ctx.restore();
  }

  drawEngineInViewport(ctx, engine, vp, uiState, interactive) {
    if (!(this.arena3d && this.arena3d.ok)) {
      const side = engine.side || "solo";
      const trackOpts = side === "pvp-ai"
        ? { spawn: "top", homeFacing: "up" }
        : { spawn: "bottom", homeFacing: "down" };
      this.drawPolylineTrack(ctx, engine.trackPoints, vp, engine.time, true, trackOpts);
    }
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

  vpToPx(nx, ny, vp, height = PEDESTAL_TOP_Y) {
    if (this.arena3d && this.arena3d.ok) {
      return this.arena3d.worldToScreen(nx, ny, height);
    }
    return { x: vp.x + nx * vp.w, y: vp.y + ny * vp.h, scale: 1, pxPerUnit: vp.w };
  }

  // ==================== v0.7.3: 2.5D OBSIDIAN & ANTIQUE-BRASS TEMPLE ARENA ====================

  // Build a pixel polyline with rounded corners.
  roundedTrackPath(ctx, pts, radius) {
    ctx.beginPath();
    if (pts.length < 2) return;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], a = pts[i - 1], b = pts[i + 1];
      const d1 = Math.hypot(p.x - a.x, p.y - a.y), d2 = Math.hypot(b.x - p.x, b.y - p.y);
      const r = Math.min(radius, d1 * 0.5, d2 * 0.5);
      ctx.arcTo(p.x, p.y, b.x, b.y, r);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }

  // Sample points evenly along a pixel polyline (for flagstones / chevrons).
  samplePolyline(pts, spacing, offset) {
    const out = [];
    let carry = offset;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-3) continue;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      for (let d = carry; d < len; d += spacing) {
        out.push({ x: a.x + ux * d, y: a.y + uy * d, ux, uy, seg: i, d, len });
      }
      carry = carry - len;
      while (carry < 0) carry += spacing;
    }
    return out;
  }

  // v0.7.3: Sunken carved obsidian monster track with beveled antique-brass curbing.
  // opts: { spawn: "top"|"bottom"|"none", home: "emerald"|"none", homeFacing: "down"|"up"|"right" }
  drawPolylineTrack(ctx, trackPts, vp, time, drawExit, opts = {}) {
    const pts = trackPts.map((p) => this.vpToPx(p.x, p.y, vp));
    if (pts.length < 2) return;
    const roadW = 24;
    const curbW = 4.5;
    const cornerR = 22;
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";

    // 1. Warm lava-lit outer shadow where the curb meets the temple floor
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
    ctx.lineWidth = roadW + curbW * 2 + 7;
    ctx.stroke();
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = "rgba(234, 88, 12, 0.16)";
    ctx.lineWidth = roadW + curbW * 2 + 3;
    ctx.stroke();

    // 2. Beveled antique-brass curbing
    const curbGrad = ctx.createLinearGradient(0, 0, this.width, 0);
    curbGrad.addColorStop(0, "#6b4a1c");
    curbGrad.addColorStop(0.35, "#c89a45");
    curbGrad.addColorStop(0.6, "#f1d38a");
    curbGrad.addColorStop(1, "#7a5520");
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = curbGrad;
    ctx.lineWidth = roadW + curbW * 2;
    ctx.stroke();
    // brass inner lip shadow
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = "rgba(40, 24, 6, 0.75)";
    ctx.lineWidth = roadW + 2.2;
    ctx.stroke();

    // 3. Sunken dark slate flagstone bed
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = "#0c0e14";
    ctx.lineWidth = roadW;
    ctx.stroke();
    this.roundedTrackPath(ctx, pts, cornerR);
    ctx.strokeStyle = "#1b1f29";
    ctx.lineWidth = roadW - 3;
    ctx.stroke();

    // 4. Flagstone slabs + mortar cracks clipped to the sunken road
    const stones = this.samplePolyline(pts, 15, 6);
    for (let k = 0; k < stones.length; k++) {
      const s = stones[k];
      const ang = Math.atan2(s.uy, s.ux);
      const nx = -s.uy, ny = s.ux;
      for (let row = 0; row < 2; row++) {
        const seed = (k * 53 + row * 29 + s.seg * 11) % 97;
        const lateral = (row === 0 ? -0.24 : 0.24) * roadW + ((seed % 3) - 1) * 0.4;
        const along = row === 1 ? 7 : 0;
        if (s.d + along < 8 || s.len - (s.d + along) < 8) continue;
        const px = s.x + nx * lateral + s.ux * along;
        const py = s.y + ny * lateral + s.uy * along;
        // keep stones inside the road band near corners: skip if too close to a corner vertex
        const pw = 12.5 + (seed % 3);
        const ph = roadW * 0.36;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        this.roundRect(ctx, -pw / 2, -ph / 2 + 1, pw, ph, 2.2);
        ctx.fill();
        const g = ctx.createLinearGradient(0, -ph / 2, 0, ph / 2);
        const tone = seed % 4;
        g.addColorStop(0, tone === 0 ? "#343a48" : tone === 1 ? "#2d323e" : tone === 2 ? "#3a3f4d" : "#2a2f3a");
        g.addColorStop(1, "#1a1d26");
        ctx.fillStyle = g;
        this.roundRect(ctx, -pw / 2, -ph / 2, pw, ph, 2.2);
        ctx.fill();
        ctx.strokeStyle = "rgba(120, 130, 150, 0.16)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Pulsing golden directional rune chevrons embedded in the stone
    const chevSpacing = 38;
    const shift = (time * 20) % chevSpacing;
    const chevs = this.samplePolyline(pts, chevSpacing, 18 + shift);
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    for (let k = 0; k < chevs.length; k++) {
      const c = chevs[k];
      // skip chevrons that land too close to a corner
      if (c.d < 12 || c.len - c.d < 12) continue;
      const wave = 0.5 + 0.5 * Math.sin(time * 4.2 - (c.seg * 2 + c.d / chevSpacing) * 1.2);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(Math.atan2(c.uy, c.ux));
      ctx.shadowColor = "rgba(251, 191, 36, 0.9)";
      ctx.shadowBlur = 4 + 5 * wave;
      ctx.strokeStyle = "rgba(253, 224, 71, " + (0.45 + 0.5 * wave).toFixed(3) + ")";
      ctx.beginPath();
      ctx.moveTo(-3.6, -4.4);
      ctx.lineTo(2.6, 0);
      ctx.lineTo(-3.6, 4.4);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 6. Portals: spawn arch where the lane enters from off-screen, Home Base gate at the end
    const spawn = opts.spawn || "none";
    if (spawn !== "none") {
      const x = pts[0].x;
      const y = spawn === "top" ? 20 : this.height - 20;
      this.drawStoneGate(ctx, x, y, "spawn", spawn === "top" ? "down" : "up", time);
    }
    if (drawExit && opts.home !== "none") {
      const last = pts[pts.length - 1];
      this.drawStoneGate(ctx, last.x, last.y, "home", opts.homeFacing || "down", time);
    }
  }

  // v0.7.3: Sculpted stone portal archway (spawn) / emerald-crystal Home Base gate.
  // facing = direction monsters travel through it: "down" | "up" | "right"
  drawStoneGate(ctx, x, y, kind, facing, time = 0) {
    const home = kind === "home";
    const glow = home ? "#34d399" : "#38bdf8";
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.0 + (home ? 1.3 : 0));
    ctx.save();
    ctx.translate(x, y);
    if (facing === "right") ctx.rotate(Math.PI / 2);
    else if (facing === "up") ctx.rotate(Math.PI);
    // local space: gate faces downward travel; arch opening spans x, depth along y
    const W = home ? 21 : 18;
    const H = home ? 30 : 24;

    // ground shadow
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.ellipse(2, H * 0.42, W * 1.35, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // outer glow
    const og = ctx.createRadialGradient(0, 0, 2, 0, 0, W * 2.1);
    og.addColorStop(0, home ? "rgba(52, 211, 153, " + (0.45 + 0.25 * pulse).toFixed(3) + ")" : "rgba(56, 189, 248, " + (0.38 + 0.22 * pulse).toFixed(3) + ")");
    og.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(0, 0, W * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // stone arch body
    const arch = () => {
      ctx.beginPath();
      ctx.moveTo(-W, H * 0.42);
      ctx.lineTo(-W, -H * 0.12);
      ctx.arc(0, -H * 0.12, W, Math.PI, 0, false);
      ctx.lineTo(W, H * 0.42);
      ctx.closePath();
    };
    const sg = ctx.createLinearGradient(-W, -H, W, H * 0.4);
    sg.addColorStop(0, "#3b3f4b");
    sg.addColorStop(0.5, "#252833");
    sg.addColorStop(1, "#12141b");
    arch();
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.strokeStyle = "#c89a45";
    ctx.lineWidth = home ? 2.6 : 2.0;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 226, 150, 0.55)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-0.5, -H * 0.12, W - 2, Math.PI * 1.08, Math.PI * 1.6, false);
    ctx.stroke();

    // portal interior
    const iw = W * 0.62;
    ctx.beginPath();
    ctx.moveTo(-iw, H * 0.36);
    ctx.lineTo(-iw, -H * 0.1);
    ctx.arc(0, -H * 0.1, iw, Math.PI, 0, false);
    ctx.lineTo(iw, H * 0.36);
    ctx.closePath();
    const ig = ctx.createRadialGradient(0, 0, 1, 0, 0, iw * 1.6);
    ig.addColorStop(0, "#ffffff");
    ig.addColorStop(0.3, glow);
    ig.addColorStop(0.8, home ? "#064e3b" : "#0c2a4a");
    ig.addColorStop(1, "#05070c");
    ctx.fillStyle = ig;
    ctx.fill();

    // swirling energy
    ctx.save();
    ctx.clip();
    ctx.translate(0, 0);
    ctx.rotate(time * (home ? -1.6 : 2.2));
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, iw * 0.7, iw * 0.35, 0, 0, Math.PI * 1.3);
    ctx.stroke();
    ctx.restore();

    // brass base blocks
    ctx.fillStyle = "#1a1c24";
    ctx.fillRect(-W - 4, H * 0.36, 8, 7);
    ctx.fillRect(W - 4, H * 0.36, 8, 7);
    ctx.strokeStyle = "#b98a38";
    ctx.lineWidth = 1.1;
    ctx.strokeRect(-W - 4, H * 0.36, 8, 7);
    ctx.strokeRect(W - 4, H * 0.36, 8, 7);

    if (home) {
      // faceted emerald crystal crowning the Home Base gate
      const cy = -H * 0.12 - W - 5;
      const cg = ctx.createRadialGradient(0, cy, 0, 0, cy, 14);
      cg.addColorStop(0, "rgba(167, 243, 208, " + (0.7 + 0.3 * pulse).toFixed(3) + ")");
      cg.addColorStop(1, "rgba(16, 185, 129, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, cy, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, cy - 9);
      ctx.lineTo(5, cy - 1);
      ctx.lineTo(3, cy + 7);
      ctx.lineTo(-3, cy + 7);
      ctx.lineTo(-5, cy - 1);
      ctx.closePath();
      const kg = ctx.createLinearGradient(-5, cy - 9, 5, cy + 7);
      kg.addColorStop(0, "#d1fae5");
      kg.addColorStop(0.45, "#34d399");
      kg.addColorStop(1, "#065f46");
      ctx.fillStyle = kg;
      ctx.fill();
      ctx.strokeStyle = "#f1d38a";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      // small cyan crystal keystone on spawn arches
      const cy = -H * 0.12 - W - 1;
      ctx.beginPath();
      ctx.moveTo(0, cy - 5);
      ctx.lineTo(3.5, cy);
      ctx.lineTo(0, cy + 5);
      ctx.lineTo(-3.5, cy);
      ctx.closePath();
      ctx.fillStyle = "#7dd3fc";
      ctx.fill();
      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCornerPillar(ctx, x, y, crystal, time, seed) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.6 + seed * 1.7);
    ctx.save();
    // shadow
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 8, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // brass pillar base + shaft
    const bg = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
    bg.addColorStop(0, "#5a3d14");
    bg.addColorStop(0.4, "#d4a64f");
    bg.addColorStop(0.6, "#f3d996");
    bg.addColorStop(1, "#6b4a1c");
    ctx.fillStyle = "#2a2118";
    this.roundRect(ctx, x - 9, y + 1, 18, 9, 2.5);
    ctx.fill();
    ctx.fillStyle = bg;
    this.roundRect(ctx, x - 6.5, y - 9, 13, 14, 2.5);
    ctx.fill();
    ctx.strokeStyle = "rgba(40, 24, 6, 0.8)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = bg;
    this.roundRect(ctx, x - 8.5, y - 12, 17, 4.5, 1.8);
    ctx.fill();
    // crystal glow
    const cols = {
      cyan: ["#e0f2fe", "#38bdf8", "#075985", "56, 189, 248"],
      emerald: ["#d1fae5", "#34d399", "#065f46", "52, 211, 153"],
      amber: ["#fef3c7", "#fbbf24", "#92400e", "251, 191, 36"],
    }[crystal] || ["#e0f2fe", "#38bdf8", "#075985", "56, 189, 248"];
    const cy = y - 21;
    const gg = ctx.createRadialGradient(x, cy, 0, x, cy, 16);
    gg.addColorStop(0, "rgba(" + cols[3] + ", " + (0.55 + 0.35 * pulse).toFixed(3) + ")");
    gg.addColorStop(1, "rgba(" + cols[3] + ", 0)");
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(x, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, cy - 10);
    ctx.lineTo(x + 5.2, cy - 2);
    ctx.lineTo(x + 3.2, cy + 6);
    ctx.lineTo(x - 3.2, cy + 6);
    ctx.lineTo(x - 5.2, cy - 2);
    ctx.closePath();
    const cg = ctx.createLinearGradient(x - 5, cy - 10, x + 5, cy + 6);
    cg.addColorStop(0, cols[0]);
    cg.addColorStop(0.5, cols[1]);
    cg.addColorStop(1, cols[2]);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, cy - 10);
    ctx.lineTo(x, cy + 6);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.stroke();
    ctx.restore();
  }

  // v0.7.3: Raised 2.5D 5x3 obsidian-and-brass platform carved into the temple floor.
  drawBoard(ctx, engine, vp, uiState) {
    if (this.arena3d && this.arena3d.ok) {
      this.drawBoard3DOverlays(ctx, engine, uiState);
      return;
    }
    const b = engine.boardBounds;
    const bx = vp.x + b.left * vp.w;
    const by = vp.y + b.top * vp.h;
    const bw = b.width * vp.w;
    const bh = b.height * vp.h;
    const cw = bw / COLS;
    const ch = bh / ROWS;
    const isRivalBoard = engine.side === "pvp-ai";
    const isAllyBoard = engine.side === "coop-ai";
    const time = engine.time || 0;
    const frame = 7;
    const wallH = 18;
    const fx = bx - frame, fy = by - frame, fw = bw + frame * 2, fh = bh + frame * 2;

    ctx.save();
    // 1. Soft cast shadow on the temple floor
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    this.roundRect(ctx, fx - 6, fy + 10, fw + 14, fh + wallH + 8, 12);
    ctx.fill();
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    this.roundRect(ctx, fx - 12, fy + 16, fw + 26, fh + wallH + 12, 16);
    ctx.fill();

    // 2. Thick carved 3D front stone wall along the bottom edge
    const wallTop = fy + fh - 4;
    const wg = ctx.createLinearGradient(0, wallTop, 0, wallTop + wallH + 4);
    wg.addColorStop(0, "#2c2f3a");
    wg.addColorStop(0.35, "#1d2029");
    wg.addColorStop(1, "#0b0c11");
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(fx, wallTop);
    ctx.lineTo(fx + fw, wallTop);
    ctx.lineTo(fx + fw - 3, wallTop + wallH + 4);
    ctx.lineTo(fx + 3, wallTop + wallH + 4);
    ctx.closePath();
    ctx.fill();
    // vertical carved block seams
    ctx.save();
    ctx.clip();
    const blocks = 10;
    for (let i = 1; i < blocks; i++) {
      const sx = fx + (fw * i) / blocks;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.65)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, wallTop);
      ctx.lineTo(sx - 0.6, wallTop + wallH + 4);
      ctx.stroke();
      ctx.strokeStyle = "rgba(150, 160, 180, 0.10)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(sx + 1.4, wallTop + 1);
      ctx.lineTo(sx + 0.8, wallTop + wallH + 3);
      ctx.stroke();
    }
    // warm lava bounce-light along the base of the front wall
    const lava = ctx.createLinearGradient(0, wallTop + wallH - 6, 0, wallTop + wallH + 4);
    lava.addColorStop(0, "rgba(249, 115, 22, 0)");
    lava.addColorStop(1, "rgba(249, 115, 22, 0.38)");
    ctx.fillStyle = lava;
    ctx.fillRect(fx, wallTop, fw, wallH + 4);
    ctx.restore();
    // antique-brass relief trim on the front wall
    ctx.strokeStyle = "#b98a38";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx + 1, wallTop + 3);
    ctx.lineTo(fx + fw - 1, wallTop + 3);
    ctx.stroke();
    ctx.strokeStyle = "rgba(243, 217, 150, 0.7)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(fx + 1, wallTop + 1.8);
    ctx.lineTo(fx + fw - 1, wallTop + 1.8);
    ctx.stroke();
    // brass studs
    for (let i = 0; i < blocks; i++) {
      const sx = fx + (fw * (i + 0.5)) / blocks;
      ctx.fillStyle = "#e2b85c";
      ctx.beginPath();
      ctx.arc(sx, wallTop + wallH * 0.55, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(fx + 3, wallTop + wallH + 4);
    ctx.lineTo(fx + fw - 3, wallTop + wallH + 4);
    ctx.stroke();

    // 3. Platform slab: dark obsidian frame with beveled antique-brass trim
    const fg = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    fg.addColorStop(0, "#262a34");
    fg.addColorStop(1, "#14161d");
    ctx.fillStyle = fg;
    this.roundRect(ctx, fx, fy, fw, fh, 8);
    ctx.fill();
    const brass = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
    brass.addColorStop(0, "#f1d38a");
    brass.addColorStop(0.3, "#a8762c");
    brass.addColorStop(0.55, "#e6c070");
    brass.addColorStop(0.8, "#8a5f22");
    brass.addColorStop(1, "#d9b061");
    ctx.strokeStyle = brass;
    ctx.lineWidth = 2.6;
    this.roundRect(ctx, fx + 1.5, fy + 1.5, fw - 3, fh - 3, 7);
    ctx.stroke();
    ctx.strokeStyle = isRivalBoard ? "rgba(251, 113, 133, 0.55)" : isAllyBoard ? "rgba(52, 211, 153, 0.5)" : "rgba(0, 0, 0, 0.7)";
    ctx.lineWidth = 1.2;
    this.roundRect(ctx, bx - 1.5, by - 1.5, bw + 3, bh + 3, 3);
    ctx.stroke();
    ctx.restore();

    const activeDrag = uiState ? (uiState.dragFromIdx >= 0 ? uiState.dragFromIdx : uiState.selectedIdx) : -1;

    // 4. 15 recessed basalt tiles (exact 5x3 grid; cell boundaries == hit-test boundaries)
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const pad = 2.4;
        const tx = bx + c * cw + pad;
        const ty = by + r * ch + pad;
        const tw = cw - pad * 2;
        const th = ch - pad * 2;
        const unit = engine.grid[idx];
        const occupied = !!unit;

        let dragAction = null;
        if (uiState) {
          if (activeDrag >= 0 && activeDrag !== idx) {
            dragAction = engine.getMergeActionType ? engine.getMergeActionType(activeDrag, idx) : (engine.canMerge(activeDrag, idx) ? "merge" : null);
          }
        }

        // recessed shadow lip (top inner edge) gives the carved-in look
        ctx.fillStyle = "#07080c";
        this.roundRect(ctx, tx - 1, ty - 1, tw + 2, th + 2, 5);
        ctx.fill();

        const tg = ctx.createLinearGradient(tx, ty, tx + tw * 0.3, ty + th);
        if ((r + c) % 2 === 0) { tg.addColorStop(0, "#2a2e39"); tg.addColorStop(1, "#1a1d25"); }
        else { tg.addColorStop(0, "#262a34"); tg.addColorStop(1, "#171920"); }
        ctx.fillStyle = tg;
        this.roundRect(ctx, tx, ty + 1.2, tw, th - 1.2, 4);
        ctx.fill();
        // top inner shadow of the recess
        const rs = ctx.createLinearGradient(0, ty, 0, ty + 7);
        rs.addColorStop(0, "rgba(0,0,0,0.55)");
        rs.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = rs;
        this.roundRect(ctx, tx, ty + 1.2, tw, 7, 4);
        ctx.fill();

        // beveled antique-brass framing
        ctx.strokeStyle = occupied ? "rgba(226, 184, 92, 0.85)" : "rgba(184, 138, 56, 0.62)";
        ctx.lineWidth = 1.3;
        this.roundRect(ctx, tx + 0.6, ty + 1.6, tw - 1.2, th - 2.2, 4);
        ctx.stroke();
        // corner rivets
        ctx.fillStyle = "rgba(232, 196, 112, 0.75)";
        for (const [rx, ry] of [[tx + 3.4, ty + 4.4], [tx + tw - 3.4, ty + 4.4], [tx + 3.4, ty + th - 3.2], [tx + tw - 3.4, ty + th - 3.2]]) {
          ctx.beginPath();
          ctx.arc(rx, ry, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }

        // carved center rune
        const cxr = tx + tw / 2, cyr = ty + th / 2;
        const rr = Math.min(tw, th) * 0.2;
        let runeA = occupied ? 0.42 : 0.2;
        let runeCol = "251, 191, 36";
        if (occupied && unit.attackAnim > 0) {
          const def = CHAMPION_MAP[unit.id];
          runeA = 0.45 + 0.45 * Math.min(1, unit.attackAnim);
          runeCol = "251, 191, 36";
          if (def && def.color) {
            ctx.save();
            ctx.globalAlpha = 0.35 * Math.min(1, unit.attackAnim);
            ctx.fillStyle = def.color;
            this.roundRect(ctx, tx, ty + 1.2, tw, th - 1.2, 4);
            ctx.fill();
            ctx.restore();
          }
        }
        if (occupied) {
          // subtle warm rim-glow so dark-toned units pop against basalt
          const rg = ctx.createRadialGradient(cxr, cyr + th * 0.18, 2, cxr, cyr + th * 0.18, Math.min(tw, th) * 0.55);
          rg.addColorStop(0, "rgba(251, 146, 60, 0.22)");
          rg.addColorStop(1, "rgba(251, 146, 60, 0)");
          ctx.fillStyle = rg;
          this.roundRect(ctx, tx, ty + 1.2, tw, th - 1.2, 4);
          ctx.fill();
        }
        ctx.save();
        ctx.strokeStyle = "rgba(" + runeCol + ", " + runeA.toFixed(3) + ")";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cxr, cyr - rr);
        ctx.lineTo(cxr + rr, cyr);
        ctx.lineTo(cxr, cyr + rr);
        ctx.lineTo(cxr - rr, cyr);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cxr, cyr - rr * 0.45);
        ctx.lineTo(cxr + rr * 0.45, cyr);
        ctx.lineTo(cxr, cyr + rr * 0.45);
        ctx.lineTo(cxr - rr * 0.45, cyr);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // special board tiles (kept readable on basalt)
        if (engine.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) {
          ctx.strokeStyle = "rgba(251, 146, 60, 0.85)";
          ctx.lineWidth = 2;
          this.roundRect(ctx, tx + 1, ty + 2, tw - 2, th - 3, 4);
          ctx.stroke();
        } else if (engine.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) {
          ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
          ctx.lineWidth = 2;
          this.roundRect(ctx, tx + 1, ty + 2, tw - 2, th - 3, 4);
          ctx.stroke();
        }

        // interaction highlights
        let rimStroke = null;
        if (uiState) {
          if (dragAction === "swap-star") rimStroke = "#e879f9";
          else if (dragAction === "safe-up") rimStroke = "#facc15";
          else if (dragAction === "switch") rimStroke = "#22d3ee";
          else if (dragAction === "copy") rimStroke = "#f472b6";
          else if (dragAction === "merge") rimStroke = "#34d399";
          else if (idx === uiState.selectedIdx || idx === uiState.swapFirstIdx) rimStroke = "#38bdf8";
          else if (uiState.targetingMode && engine.grid[idx]) rimStroke = "#f472b6";
        }
        if (rimStroke) {
          ctx.save();
          if (dragAction === "merge") {
            ctx.fillStyle = "rgba(52, 211, 153, 0.22)";
            this.roundRect(ctx, tx, ty + 1.2, tw, th - 1.2, 4);
            ctx.fill();
          } else if (dragAction) {
            ctx.fillStyle = this.hexA(rimStroke, 0.2);
            this.roundRect(ctx, tx, ty + 1.2, tw, th - 1.2, 4);
            ctx.fill();
          }
          ctx.shadowColor = rimStroke;
          ctx.shadowBlur = 9;
          ctx.strokeStyle = rimStroke;
          ctx.lineWidth = 2.4;
          this.roundRect(ctx, tx + 1, ty + 2, tw - 2, th - 3, 4);
          ctx.stroke();
          ctx.restore();
        }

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
            ctx.fillStyle = "rgba(12, 14, 20, 0.92)";
            this.roundRect(ctx, tx + 2, ty + 2, Math.min(tw - 4, 36), 13.5, 4.5);
            ctx.fill();
            ctx.fillStyle = bm.col;
            ctx.font = "900 8px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(bm.txt, tx + 2 + Math.min(tw - 4, 36) / 2, ty + 8.8);
            ctx.restore();
          }
        }
      }
    }

    // 5. Four sculpted antique-brass corner pillars topped with glowing crystals
    const crystals = isRivalBoard ? ["amber", "cyan", "amber", "cyan"] : isAllyBoard ? ["emerald", "cyan", "emerald", "cyan"] : ["cyan", "amber", "emerald", "amber"];
    this.drawCornerPillar(ctx, fx + 1, fy + 2, crystals[0], time, 0);
    this.drawCornerPillar(ctx, fx + fw - 1, fy + 2, crystals[1], time, 1);
    this.drawCornerPillar(ctx, fx + 1, fy + fh + 2, crystals[2], time, 2);
    this.drawCornerPillar(ctx, fx + fw - 1, fy + fh + 2, crystals[3], time, 3);
  }

  // v0.7.3: Perspective-projected interactive overlays on top of the real 3D stone pedestals
  drawBoard3DOverlays(ctx, engine, uiState) {
    const b = engine.boardBounds;
    const activeDrag = uiState ? (uiState.dragFromIdx >= 0 ? uiState.dragFromIdx : uiState.selectedIdx) : -1;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const unit = engine.grid[idx];

        // Subtle warm faction pulse on attack cast
        if (unit && unit.attackAnim > 0) {
          const def = CHAMPION_MAP[unit.id];
          ctx.save();
          ctx.globalAlpha = 0.28 * Math.min(1, unit.attackAnim);
          ctx.fillStyle = (def && def.color) || "#fbbf24";
          this.traceTileQuad(ctx, b, r, c, 0.06, PEDESTAL_TOP_Y + 0.015);
          ctx.fill();
          ctx.restore();
        }

        // Special board tile outlines
        if (engine.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) {
          ctx.save();
          ctx.strokeStyle = "rgba(251, 146, 60, 0.85)";
          ctx.lineWidth = 2;
          this.traceTileQuad(ctx, b, r, c, 0.06, PEDESTAL_TOP_Y + 0.018);
          ctx.stroke();
          ctx.restore();
        } else if (engine.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) {
          ctx.save();
          ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
          ctx.lineWidth = 2;
          this.traceTileQuad(ctx, b, r, c, 0.06, PEDESTAL_TOP_Y + 0.018);
          ctx.stroke();
          ctx.restore();
        }

        if (!uiState) continue;
        let dragAction = null;
        if (activeDrag >= 0 && activeDrag !== idx) {
          dragAction = engine.getMergeActionType
            ? engine.getMergeActionType(activeDrag, idx)
            : (engine.canMerge(activeDrag, idx) ? "merge" : null);
        }
        let rimStroke = null;
        if (dragAction === "swap-star") rimStroke = "#e879f9";
        else if (dragAction === "safe-up") rimStroke = "#facc15";
        else if (dragAction === "switch") rimStroke = "#22d3ee";
        else if (dragAction === "copy") rimStroke = "#f472b6";
        else if (dragAction === "merge") rimStroke = "#34d399";
        else if (idx === uiState.selectedIdx || idx === uiState.swapFirstIdx) rimStroke = "#38bdf8";
        else if (uiState.targetingMode && unit) rimStroke = "#f472b6";

        if (rimStroke) {
          ctx.save();
          const q = this.traceTileQuad(ctx, b, r, c, 0.05, PEDESTAL_TOP_Y + 0.02);
          if (dragAction) {
            ctx.fillStyle = this.hexA(rimStroke, 0.24);
            ctx.fill();
          }
          ctx.shadowColor = rimStroke;
          ctx.shadowBlur = 10;
          ctx.strokeStyle = rimStroke;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();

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
              ctx.fillStyle = "rgba(10, 12, 18, 0.92)";
              this.roundRect(ctx, q.cx - 18, q.cy - 18, 36, 13.5, 4.5);
              ctx.fill();
              ctx.fillStyle = bm.col;
              ctx.font = "900 8px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(bm.txt, q.cx, q.cy - 11.2);
              ctx.restore();
            }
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
      const p = this.vpToPx(pool.x, pool.y, vp, ROAD_TOP_Y);
      const r = pool.radius * (p.pxPerUnit || scale) * 0.75;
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
    const is3d = Boolean(this.arena3d && this.arena3d.ok);
    const tileArenaW = b.width / COLS;
    for (let r = 0; r < ROWS; r++) {
      for (let cIdx = 0; cIdx < COLS; cIdx++) {
        const i = r * COLS + cIdx;
        const u = engine.grid[i];
        if (!u) continue;
        if (uiState && i === uiState.dragFromIdx) continue;
        const c = engine.tileCenter(i);
        const p = this.vpToPx(c.x, c.y, vp, PEDESTAL_TOP_Y);
        const uW = is3d ? tileArenaW * p.pxPerUnit : cw;
        const uH = is3d ? uW : ch;
        const uY = is3d ? p.y - uH * 0.24 : p.y;
        this.drawSingleUnit(ctx, engine, u, p.x, uY, uW, uH, i);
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

    // v0.7.3: Frame-by-frame animated illustrated sprite sheets for all 25 Champions!
    // v0.7.3: Kaelis Gearhart renders as a live stylized 3D rig (shared offscreen WebGL), sprite sheet fallback.
    let drew3d = false;
    if (has3DChampionRig(u.id)) {
      drew3d = drawChampionBattle3D(ctx, u.id, 0, feetY, spriteSize, engine.time, {
        phaseOffset: idlePhase / (Math.PI * 2),
        aimAngle: ang,
        throwProgress: throwing ? tt : -1,
        frozen: frozenTile,
        key: (engine.isAI ? "ai" : "p") + ":" + tileIdx + ":" + (u.uid !== undefined ? u.uid : ""),
      });
    }
    const drewSheet = drew3d || drawSpriteSheetFrame(ctx, u.id, 0, feetY, spriteSize, engine.time, {
      phaseOffset: idlePhase / (Math.PI * 2),
      fps: 5.2,
      frozen: frozenTile,
      throwing,
      anchor: "bottom",
    });
    if (!drewSheet) {
      const spriteStage = isBaseKaelis && uStats && uStats.kaelisVisualStage ? uStats.kaelisVisualStage : u.star;
      const chibiImg = getImage(getChampionBattleSprite(u.id));
      const img = chibiImg || getImage(getChampionSprite(u.id, spriteStage));
      if (img) {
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
    if (tileIdx >= 0 && !frozenTile && !throwing) {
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
      const p = this.vpToPx(np.x, np.y, vp, ROAD_TOP_Y);
      const base = Math.max(5.5, e.radius * (p.pxPerUnit || scale));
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
      let x = bx + col * cellW + pad;
      let y = by + row * cellH + pad;
      let w = cellW - pad * 2;
      let h = cellH - pad * 2;
      let cx = x + w * 0.5;
      let cy = y + h * 0.5;
      if (this.arena3d && this.arena3d.ok) {
        const tc = engine.tileCenter(i);
        const tp = this.vpToPx(tc.x, tc.y, vp, PEDESTAL_TOP_Y + 0.02);
        const side = (engine.boardBounds.width / COLS) * tp.pxPerUnit * 0.88;
        w = side;
        h = side * 0.78;
        cx = tp.x;
        cy = tp.y;
        x = cx - w * 0.5;
        y = cy - h * 0.5;
      }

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
        let cx = bx + (col + 0.5) * cellW;
        let cy = by + (row + 0.5) * cellH;
        let r = Math.min(cellW, cellH) * 0.42;
        if (this.arena3d && this.arena3d.ok) {
          const tc = engine.tileCenter(idx);
          const tp = this.vpToPx(tc.x, tc.y, vp, PEDESTAL_TOP_Y + 0.03);
          cx = tp.x;
          cy = tp.y;
          r = (engine.boardBounds.width / COLS) * tp.pxPerUnit * 0.42;
        }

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
      const cvp = this.getArenaViewport();
      const p1 = this.vpToPx(fx.x1, fx.y1, cvp, PEDESTAL_TOP_Y + 0.5);
      const p2 = this.vpToPx(fx.x2, fx.y2, cvp, PEDESTAL_TOP_Y + 0.5);
      const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;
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