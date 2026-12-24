import { CHAMPION_MAP, getChampionSprite } from "./data.js";
import { ROWS, COLS, TRACK_POINTS, getTrackPosition, getBoardBounds, getTileCenter } from "./engine.js";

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
    for (const s of stars) getImage(getChampionSprite(id, s));
    if (CHAMPION_MAP[id] && CHAMPION_MAP[id].transcendent) {
      getImage(getChampionSprite(id, 6));
    }
  }
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 400;
    this.height = 500;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(240, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  toPx(nx, ny) {
    return { x: nx * this.width, y: ny * this.height };
  }

  hitTestTile(px, py) {
    const nx = px / this.width;
    const ny = py / this.height;
    const b = getBoardBounds();
    if (nx < b.left || nx > b.left + b.width || ny < b.top || ny > b.top + b.height) return -1;
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((nx - b.left) / b.width) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((ny - b.top) / b.height) * ROWS)));
    return r * COLS + c;
  }

  draw(engine, uiState) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle arena radial backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    bg.addColorStop(0, "#151c30");
    bg.addColorStop(1, "#090c14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    this.drawTrack(ctx, engine);
    this.drawBoard(ctx, engine, uiState);
    this.drawLinks(ctx, engine);
    this.drawUnits(ctx, engine, uiState);
    this.drawEnemies(ctx, engine);
    this.drawProjectiles(ctx, engine);
    this.drawEffects(ctx, engine);
    this.drawDragGhost(ctx, engine, uiState);
  }

  drawTrack(ctx, engine) {
    const pts = TRACK_POINTS.map((p) => this.toPx(p.x, p.y));
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Outer neon track glow
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = Math.max(22, Math.min(34, this.width * 0.068));
    ctx.stroke();

    // Dark lane base
    ctx.strokeStyle = "#101728";
    ctx.lineWidth = Math.max(16, Math.min(26, this.width * 0.052));
    ctx.stroke();

    // Animated center dashes
    ctx.setLineDash([8, 12]);
    ctx.lineDashOffset = -engine.time * 28;
    ctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Spawn & Exit portals
    this.drawPortal(ctx, pts[0].x, pts[0].y, '#38bdf8', 'IN');
    this.drawPortal(ctx, pts[3].x, pts[3].y, '#f43f5e', 'EXIT');
    ctx.restore();
  }

  drawPortal(ctx, x, y, color, label) {
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(11, 14, 23, 0.9)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = "800 8px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y);
  }

  drawBoard(ctx, engine, uiState) {
    const b = getBoardBounds();
    const bx = b.left * this.width;
    const by = b.top * this.height;
    const bw = b.width * this.width;
    const bh = b.height * this.height;
    const cw = bw / COLS;
    const ch = bh / ROWS;

    // Board frame
    ctx.fillStyle = "rgba(13, 18, 32, 0.92)";
    ctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, bx - 5, by - 5, bw + 10, bh + 10, 12);
    ctx.fill();
    ctx.stroke();

    const activeDrag = uiState.dragFromIdx >= 0 ? uiState.dragFromIdx : uiState.selectedIdx;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const pad = 3;
        const tx = bx + c * cw + pad;
        const ty = by + r * ch + pad;
        const tw = cw - pad * 2;
        const th = ch - pad * 2;

        let fill = "#161e33";
        let stroke = "rgba(255,255,255,0.09)";
        let lw = 1.2;

        if (engine.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) {
          fill = "rgba(251, 146, 60, 0.16)";
          stroke = "rgba(251, 146, 60, 0.55)";
        } else if (engine.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) {
          fill = "rgba(56, 189, 248, 0.15)";
          stroke = "rgba(56, 189, 248, 0.55)";
        }

        if (activeDrag >= 0 && engine.canMerge(activeDrag, idx)) {
          fill = "rgba(253, 224, 71, 0.22)";
          stroke = "#fde047";
          lw = 2.4;
        } else if (idx === uiState.selectedIdx || idx === uiState.swapFirstIdx) {
          stroke = "#38bdf8";
          lw = 2.4;
        } else if (uiState.targetingMode && engine.grid[idx]) {
          stroke = "#f472b6";
          lw = 2;
        }

        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        this.roundRect(ctx, tx, ty, tw, th, 8);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  drawLinks(ctx, engine) {
    ctx.save();
    // Kaelis orthogonal links
    for (const [a, b] of engine.synergy.kaelisLinks) {
      const pa = this.toPx(getTileCenter(a).x, getTileCenter(a).y);
      const pb = this.toPx(getTileCenter(b).x, getTileCenter(b).y);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.7)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    // Petalia & Lunessa aura links
    for (const link of engine.synergy.auraLinks) {
      const pa = this.toPx(getTileCenter(link.from).x, getTileCenter(link.from).y);
      const pb = this.toPx(getTileCenter(link.to).x, getTileCenter(link.to).y);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.strokeStyle = link.color;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawUnits(ctx, engine, uiState) {
    const b = getBoardBounds();
    const cw = (b.width * this.width) / COLS;
    const ch = (b.height * this.height) / ROWS;

    for (let i = 0; i < engine.grid.length; i++) {
      const u = engine.grid[i];
      if (!u) continue;
      if (i === uiState.dragFromIdx) continue;
      const c = getTileCenter(i);
      const p = this.toPx(c.x, c.y);
      this.drawSingleUnit(ctx, engine, u, p.x, p.y, cw - 10, ch - 10, i);
    }
  }

  drawSingleUnit(ctx, engine, u, cx, cy, maxW, maxH, tileIdx) {
    const def = CHAMPION_MAP[u.id];
    const isTrans = u.star >= 7 && def.transcendent;
    const cardW = Math.min(maxW, maxH * 0.86);
    const cardH = Math.min(maxH, cardW / 0.86);
    const x = cx - cardW / 2;
    const y = cy - cardH / 2;

    ctx.save();

    // Special animated glow for Transcendent 7★ or active Solenne/Lunessa
    if (isTrans) {
      const pulse = 0.55 + 0.45 * Math.sin(engine.time * 5);
      ctx.shadowColor = '#e879f9';
      ctx.shadowBlur = 14 + pulse * 10;
    } else if (u.id === "solenne-pyra" && engine.synergy.solenneActive) {
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 14;
    } else if (u.id === "lunessa-moon" && engine.synergy.lunessaActive) {
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 14;
    }

    // Clip portrait inside rounded card
    this.roundRect(ctx, x, y, cardW, cardH, 7);
    ctx.save();
    ctx.clip();
    const img = getImage(getChampionSprite(u.id, u.star));
    if (img) {
      ctx.drawImage(img, x, y, cardW, cardH);
    } else {
      ctx.fillStyle = def.color;
      ctx.fillRect(x, y, cardW, cardH);
    }

    // Bottom gradient for crisp star pips
    const grad = ctx.createLinearGradient(x, y + cardH * 0.62, x, y + cardH);
    grad.addColorStop(0, "rgba(7,9,15,0)");
    grad.addColorStop(1, "rgba(7,9,15,0.92)");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y + cardH * 0.62, cardW, cardH * 0.38);
    ctx.restore();

    // Card border
    this.roundRect(ctx, x, y, cardW, cardH, 7);
    ctx.strokeStyle = isTrans ? '#e879f9' : def.rarity === 'legendary' ? '#f5b942' : def.rarity === 'rare' ? '#34d399' : '#7dd3fc';
    ctx.lineWidth = isTrans ? 2.6 : 1.6;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Star badge / pips at bottom
    ctx.font = "900 " + Math.max(9, Math.floor(cardW * 0.22)) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = isTrans ? "#f0abfc" : "#fde047";
    const starLabel = isTrans ? "✦7★" : u.star + "★";
    ctx.fillText(starLabel, cx, y + cardH - 2);

    // Top-right synergy badge (Cassia combo / Aurelia timer / Solenne active)
    if (u.id === "aurelia-verdant" && u.star < 7) {
      const lv = engine.levels[u.id] || 1;
      const dur = Math.max(6.5, 15.0 - 0.7 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.2 : 0));
      const pct = Math.min(1, u.timer / dur);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(x + 3, y + 3, cardW - 6, 4);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(x + 3, y + 3, (cardW - 6) * pct, 4);
    } else if (u.id === "cassia-combo" && engine.cassiaCombo > 0) {
      ctx.fillStyle = "rgba(7,9,15,0.82)";
      this.roundRect(ctx, x + 2, y + 2, 24, 13, 4);
      ctx.fill();
      ctx.fillStyle = "#fb7185";
      ctx.font = "800 9px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("×" + engine.cassiaCombo, x + 14, y + 8.5);
    }

    // Orbitra spinning orbs!
    if (u.id === "orbitra-vale" && tileIdx >= 0) {
      const orbitR = Math.min(cardW, cardH) * 0.62;
      for (let k = 0; k < u.star; k++) {
        const ang = u.orbitAngle + (k * Math.PI * 2) / u.star;
        const ox = cx + Math.cos(ang) * orbitR;
        const oy = cy + Math.sin(ang) * orbitR;
        ctx.beginPath();
        ctx.arc(ox, oy, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = "#22d3ee";
        ctx.fill();
      }
    }

    ctx.restore();
  }

  drawEnemies(ctx, engine) {
    const scale = Math.min(this.width, this.height);
    for (const e of engine.enemies) {
      const np = getTrackPosition(e.t);
      const p = this.toPx(np.x, np.y);
      const r = Math.max(7, e.radius * scale);

      ctx.save();
      // Boss aura
      if (e.isBoss) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5 + Math.sin(engine.time * 6) * 2, 0, Math.PI * 2);
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Enemy body
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = e.freezeTimer > 0 ? '#7dd3fc' : e.color;
      ctx.fill();
      ctx.strokeStyle = e.crackTimer > 0 ? "#fde047" : "#0b0e17";
      ctx.lineWidth = e.crackTimer > 0 ? 2.5 : 1.6;
      ctx.stroke();

      // Shield ring
      if (e.shield > 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Status dots (burn / venom / slow)
      if (e.burnTimer > 0) {
        ctx.beginPath(); ctx.arc(p.x - r * 0.6, p.y - r * 0.6, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#ff6b35"; ctx.fill();
      }
      if (e.venomStacks > 0) {
        ctx.beginPath(); ctx.arc(p.x + r * 0.6, p.y - r * 0.6, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#4ade80"; ctx.fill();
      }

      // HP bar
      const bw = Math.max(22, r * 2.4);
      const bh = e.isBoss ? 5 : 3.5;
      const bx = p.x - bw / 2;
      const by = p.y - r - 8;
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(bx, by, bw, bh);
      const hpPct = Math.max(0, Math.min(1, e.hp / e.maxHp));
      ctx.fillStyle = e.isBoss ? "#f43f5e" : "#22c55e";
      ctx.fillRect(bx, by, bw * hpPct, bh);
      ctx.restore();
    }
  }

  drawProjectiles(ctx, engine) {
    for (const proj of engine.projectiles) {
      const p = this.toPx(proj.x, proj.y);
      ctx.beginPath();
      ctx.arc(p.x, p.y, proj.size, 0, Math.PI * 2);
      ctx.fillStyle = proj.color;
      ctx.fill();
    }
  }

  drawEffects(ctx, engine) {
    const scale = Math.min(this.width, this.height);
    for (const fx of engine.effects) {
      const alpha = Math.max(0, 1 - fx.t / fx.dur);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (fx.type === "beam") {
        const a = this.toPx(fx.x1, fx.y1);
        const b = this.toPx(fx.x2, fx.y2);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (fx.type === "ring") {
        const p = this.toPx(fx.x, fx.y);
        ctx.beginPath();
        ctx.arc(p.x, p.y, fx.maxR * scale * (fx.t / fx.dur), 0, Math.PI * 2);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (fx.type === "text") {
        const p = this.toPx(fx.x, fx.y - 0.04 * (fx.t / fx.dur));
        ctx.font = "800 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, p.x, p.y);
      }
      ctx.restore();
    }
  }

  drawDragGhost(ctx, engine, uiState) {
    if (uiState.dragFromIdx < 0) return;
    const u = engine.grid[uiState.dragFromIdx];
    if (!u) return;
    const b = getBoardBounds();
    const cw = (b.width * this.width) / COLS;
    const ch = (b.height * this.height) / ROWS;
    ctx.save();
    ctx.globalAlpha = 0.88;
    this.drawSingleUnit(ctx, engine, u, uiState.dragX, uiState.dragY, cw, ch, -1);
    ctx.restore();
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