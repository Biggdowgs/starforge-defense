import { CHAMPION_MAP, TRANSCENDENT_MODES, getChampionSprite } from "./data.js?v=0.5.7";
import { drawEnemyCreature, getEnemyKind } from "./enemyArt.js?v=0.5.7";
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
} from "./engine.js?v=0.5.7";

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
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(240, Math.floor(rect.width));
    this.height = Math.max(240, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  getPlayerBoardPixelRect(modeId) {
    if (modeId === "pvp") {
      const vpTop = PVP_PLAYER_VIEWPORT.top * this.height;
      const vpH = PVP_PLAYER_VIEWPORT.height * this.height;
      const b = SOLO_BOARD_BOUNDS;
      return { x: b.left * this.width, y: vpTop + b.top * vpH, w: b.width * this.width, h: b.height * vpH };
    }
    const b = modeId === "coop" ? COOP_BOT_BOARD : SOLO_BOARD_BOUNDS;
    return { x: b.left * this.width, y: b.top * this.height, w: b.width * this.width, h: b.height * this.height };
  }

  hitTestTile(px, py, modeId = 'blitz') {
    const rect = this.getPlayerBoardPixelRect(modeId);
    if (px < rect.x || px > rect.x + rect.w || py < rect.y || py > rect.y + rect.h) return -1;
    const c = Math.min(COLS - 1, Math.max(0, Math.floor(((px - rect.x) / rect.w) * COLS)));
    const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((py - rect.y) / rect.h) * ROWS)));
    return r * COLS + c;
  }

  // Alias kept for callers that use render().
  render(match, uiState) {
    this.draw(match, uiState);
  }

  draw(match, uiState) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
    bg.addColorStop(0, "#151c30");
    bg.addColorStop(1, "#090c14");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (match.modeId === "pvp") {
      this.drawPvp(ctx, match, uiState);
    } else if (match.modeId === "coop") {
      this.drawCoop(ctx, match, uiState);
    } else {
      const vp = { x: 0, y: 0, w, h };
      this.drawEngineInViewport(ctx, match.player, vp, uiState, true);
    }

    this.drawCrossEffects(ctx, match);
  }

  drawPvp(ctx, match, uiState) {
    const w = this.width;
    const h = this.height;
    const aiVp = { x: 0, y: PVP_AI_VIEWPORT.top * h, w, h: PVP_AI_VIEWPORT.height * h };
    const plVp = { x: 0, y: PVP_PLAYER_VIEWPORT.top * h, w, h: PVP_PLAYER_VIEWPORT.height * h };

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
    const h = this.height;
    const vp = { x: 0, y: 0, w, h };

    // Draw top & bottom tracks converging into the Shared Center Lane
    this.drawPolylineTrack(ctx, COOP_TOP_TRACK, vp, match.ai.time, false);
    this.drawPolylineTrack(ctx, COOP_BOT_TRACK, vp, match.player.time, true);

    // Shared Center Lane label
    ctx.save();
    ctx.font = "800 9px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(253, 224, 71, 0.65)";
    ctx.fillText("━━━ SHARED CO-OP BOSS LANE ━━━", w * 0.5, 0.455 * h - 13);
    ctx.restore();

    // Top AI Partner board & bottom Player board
    this.drawBoard(ctx, match.ai, vp, null);
    this.drawLinks(ctx, match.ai, vp);
    this.drawUnits(ctx, match.ai, vp, null);

    this.drawBoard(ctx, match.player, vp, uiState);
    this.drawLinks(ctx, match.player, vp);
    this.drawUnits(ctx, match.player, vp, uiState);

    // Draw enemies, projectiles & effects from both engines
    this.drawEnemies(ctx, match.ai, vp);
    this.drawEnemies(ctx, match.player, vp);
    this.drawProjectiles(ctx, match.ai, vp);
    this.drawProjectiles(ctx, match.player, vp);
    this.drawEffects(ctx, match.ai, vp);
    this.drawEffects(ctx, match.player, vp);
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
    this.drawAcidPools(ctx, engine, vp);
    this.drawEnemies(ctx, engine, vp);
    this.drawProjectiles(ctx, engine, vp);
    this.drawEffects(ctx, engine, vp);
    if (interactive && uiState) this.drawDragGhost(ctx, engine, vp, uiState);
  }

  vpToPx(nx, ny, vp) {
    return { x: vp.x + nx * vp.w, y: vp.y + ny * vp.h };
  }

  drawPolylineTrack(ctx, trackPts, vp, time, drawExit) {
    const pts = trackPts.map((p) => this.vpToPx(p.x, p.y, vp));
    const scale = Math.min(vp.w, vp.h);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.16)";
    ctx.lineWidth = Math.max(14, Math.min(30, scale * 0.068));
    ctx.stroke();

    ctx.strokeStyle = "#101728";
    ctx.lineWidth = Math.max(10, Math.min(22, scale * 0.05));
    ctx.stroke();

    ctx.setLineDash([7, 11]);
    ctx.lineDashOffset = -time * 28;
    ctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.setLineDash([]);

    this.drawPortal(ctx, pts[0].x, pts[0].y, '#38bdf8', 'IN', Math.max(9, Math.min(13, scale * 0.032)));
    if (drawExit) {
      const last = pts[pts.length - 1];
      this.drawPortal(ctx, last.x, last.y, '#f43f5e', 'EXIT', Math.max(9, Math.min(13, scale * 0.032)));
    }
    ctx.restore();
  }

  drawPortal(ctx, x, y, color, label, rad = 12) {
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(11, 14, 23, 0.9)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = "800 7.5px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y);
  }

  drawBoard(ctx, engine, vp, uiState) {
    const b = engine.boardBounds;
    const bx = vp.x + b.left * vp.w;
    const by = vp.y + b.top * vp.h;
    const bw = b.width * vp.w;
    const bh = b.height * vp.h;
    const cw = bw / COLS;
    const ch = bh / ROWS;

    ctx.fillStyle = "rgba(13, 18, 32, 0.92)";
    ctx.strokeStyle = uiState ? "rgba(245, 185, 66, 0.35)" : "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 10);
    ctx.fill();
    ctx.stroke();

    const activeDrag = uiState ? (uiState.dragFromIdx >= 0 ? uiState.dragFromIdx : uiState.selectedIdx) : -1;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const pad = 2.5;
        const tx = bx + c * cw + pad;
        const ty = by + r * ch + pad;
        const tw = cw - pad * 2;
        const th = ch - pad * 2;

        let fill = "#161e33";
        let stroke = "rgba(255,255,255,0.09)";
        let lw = 1.1;

        if (engine.boardId === "apex-furnace" && r === 1 && c >= 1 && c <= 3) {
          fill = "rgba(251, 146, 60, 0.16)";
          stroke = "rgba(251, 146, 60, 0.55)";
        } else if (engine.boardId === "overclock-grid" && (r === 0 || r === 2) && (c === 0 || c === 4)) {
          fill = "rgba(56, 189, 248, 0.15)";
          stroke = "rgba(56, 189, 248, 0.55)";
        }

        let dragAction = null;
        if (uiState) {
          if (activeDrag >= 0) {
            dragAction = engine.getMergeActionType ? engine.getMergeActionType(activeDrag, idx) : (engine.canMerge(activeDrag, idx) ? "merge" : null);
          }
          if (dragAction === "swap-star") {
            fill = "rgba(192, 132, 252, 0.28)";
            stroke = "#e879f9";
            lw = 2.4;
          } else if (dragAction === "safe-up") {
            fill = "rgba(245, 185, 66, 0.28)";
            stroke = "#facc15";
            lw = 2.4;
          } else if (dragAction === "switch") {
            fill = "rgba(34, 211, 238, 0.26)";
            stroke = "#22d3ee";
            lw = 2.4;
          } else if (dragAction === "copy") {
            fill = "rgba(244, 114, 182, 0.26)";
            stroke = "#f472b6";
            lw = 2.4;
          } else if (dragAction === "merge") {
            fill = "rgba(253, 224, 71, 0.22)";
            stroke = "#fde047";
            lw = 2.2;
          } else if (idx === uiState.selectedIdx || idx === uiState.swapFirstIdx) {
            stroke = "#38bdf8";
            lw = 2.2;
          } else if (uiState.targetingMode && engine.grid[idx]) {
            stroke = "#f472b6";
            lw = 1.8;
          }
        }

        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        this.roundRect(ctx, tx, ty, tw, th, 6);
        ctx.fill();
        ctx.stroke();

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

    for (let i = 0; i < engine.grid.length; i++) {
      const u = engine.grid[i];
      if (!u) continue;
      if (uiState && i === uiState.dragFromIdx) continue;
      const c = engine.tileCenter(i);
      const p = this.vpToPx(c.x, c.y, vp);
      this.drawSingleUnit(ctx, engine, u, p.x, p.y, cw - 7, ch - 7, i);
    }
  }

  drawSingleUnit(ctx, engine, u, cx, cy, maxW, maxH, tileIdx) {
    const def = CHAMPION_MAP[u.id];
    const uStats = tileIdx >= 0 && engine.synergy.unitStats ? engine.synergy.unitStats[tileIdx] : null;
    const isBaseKaelis = u.id === "kaelis-gearhart";
    const kaelisChain = (isBaseKaelis || u.id === "t-kaelis-gearhart") ? (uStats ? uStats.kaelisChainSize || 1 : 1) : 0;
    const kaelisOverdrive = isBaseKaelis && kaelisChain >= 7;
    const isTrans = Boolean(def.isTranscendentCard);
    const tModes = TRANSCENDENT_MODES[u.id];
    const tModeDef = tModes ? tModes.find((m) => m.id === u.tMode) : null;
    const cardW = Math.min(maxW, maxH * 0.86);
    const cardH = Math.min(maxH, cardW / 0.86);
    const x = cx - cardW / 2;
    const y = cy - cardH / 2;

    ctx.save();
    if (kaelisOverdrive) {
      const hue = (engine.time * 160) % 360;
      ctx.shadowColor = "hsl(" + Math.round(hue) + ", 95%, 65%)";
      ctx.shadowBlur = 16;
    } else if (isTrans) {
      const pulse = 0.55 + 0.45 * Math.sin(engine.time * 5);
      ctx.shadowColor = tModeDef ? tModeDef.color : '#e879f9';
      ctx.shadowBlur = 11 + pulse * 8;
    } else if (isBaseKaelis && kaelisChain >= 3) {
      ctx.shadowColor = kaelisChain >= 5 ? "#f472b6" : "#facc15";
      ctx.shadowBlur = 10;
    } else if ((u.id === "solenne-pyra" || u.id === "t-solenne-pyra") && engine.synergy.solenneActive) {
      ctx.shadowColor = '#fb923c';
      ctx.shadowBlur = 12;
    } else if (u.id === "lunessa-moon" && engine.synergy.lunessaActive) {
      ctx.shadowColor = '#c084fc';
      ctx.shadowBlur = 12;
    }

    this.roundRect(ctx, x, y, cardW, cardH, 6);
    ctx.save();
    ctx.clip();
    // Kaelis Gearhart live board portrait is driven PURELY by connected Gear count (chainSize), NOT Star level!
    const spriteStage = isBaseKaelis && uStats && uStats.kaelisVisualStage ? uStats.kaelisVisualStage : u.star;
    const img = getImage(getChampionSprite(u.id, spriteStage));
    if (img) {
      const iw = img.naturalWidth || img.width || 240;
      const ih = img.naturalHeight || img.height || 460;
      const targetAspect = cardW / cardH;
      const srcAspect = iw / ih;
      let sx = 0, sy = 0, sw = iw, sh = ih;
      if (srcAspect < targetAspect) {
        // Tall 240x460 portrait on a squarer board tile: show upper-to-mid glamour cleanly (face + escalating outfit)
        sh = Math.min(ih, iw / targetAspect);
        sy = Math.min(ih - sh, ih * 0.04);
      } else {
        sw = Math.min(iw, ih * targetAspect);
        sx = (iw - sw) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, y, cardW, cardH);
    }
    else { ctx.fillStyle = def.color; ctx.fillRect(x, y, cardW, cardH); }

    const grad = ctx.createLinearGradient(x, y + cardH * 0.6, x, y + cardH);
    grad.addColorStop(0, "rgba(7,9,15,0)");
    grad.addColorStop(1, "rgba(7,9,15,0.92)");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y + cardH * 0.6, cardW, cardH * 0.4);
    ctx.restore();

    this.roundRect(ctx, x, y, cardW, cardH, 6);
    if (isTrans) {
      const borderGrad = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
      borderGrad.addColorStop(0, "#e879f9");
      borderGrad.addColorStop(0.5, "#fde047");
      borderGrad.addColorStop(1, tModeDef ? tModeDef.color : "#38bdf8");
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 2.4;
    } else {
      ctx.strokeStyle = def.rarity === 'legendary' ? '#f5b942' : def.rarity === 'rare' ? '#34d399' : '#7dd3fc';
      ctx.lineWidth = 1.4;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Dual-Mode badge dot in top-right corner for Transcendent units
    if (tModeDef) {
      const br = Math.max(5.5, cardW * 0.14);
      const bx = x + cardW - br - 1.5;
      const by = y + br + 1.5;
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

    ctx.font = "900 " + Math.max(8, Math.floor(cardW * 0.24)) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = isTrans ? "#f0abfc" : "#fde047";
    ctx.fillText(isTrans ? "✦" + u.star + "★" : u.star + "★", cx, y + cardH - 1.5);

    if ((u.id === "aurelia-verdant" && u.star < 7) || u.id === "t-aurelia-verdant") {
      const lv = engine.levels[u.id] || 1;
      const isT = u.id === "t-aurelia-verdant";
      const dur = isT
        ? (u.star < 7 ? Math.max(5.0, 11.5 - 0.65 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.0 : 0)) : 6.0)
        : Math.max(6.5, 15.0 - 0.7 * (u.star - 1) - (lv >= 2 ? 1.2 : 0) - (lv >= 3 ? 1.2 : 0));
      const pct = Math.min(1, u.timer / dur);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(x + 2, y + 2, cardW - 4, 3);
      ctx.fillStyle = isT && u.tMode === "doubleJump" ? "#facc15" : "#34d399";
      ctx.fillRect(x + 2, y + 2, (cardW - 4) * pct, 3);
    } else if (u.id === "cassia-combo" && engine.cassiaCombo > 0) {
      ctx.fillStyle = "rgba(7,9,15,0.82)";
      this.roundRect(ctx, x + 2, y + 2, 22, 12, 4);
      ctx.fill();
      ctx.fillStyle = "#fb7185";
      ctx.font = "800 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("×" + engine.cassiaCombo, x + 13, y + 8);
    }

    if ((isBaseKaelis || u.id === "t-kaelis-gearhart") && kaelisChain >= 2) {
      const badgeTxt = kaelisChain >= 7 ? "⚡×" + kaelisChain : "🔗×" + kaelisChain;
      ctx.fillStyle = kaelisChain >= 7 ? "rgba(192, 38, 211, 0.92)" : "rgba(7, 9, 15, 0.86)";
      this.roundRect(ctx, x + 2, y + 2, Math.min(cardW - 4, 30), 12, 4);
      ctx.fill();
      ctx.fillStyle = kaelisChain >= 7 ? "#fef08a" : (kaelisChain >= 5 ? "#f472b6" : "#38bdf8");
      ctx.font = "900 8px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeTxt, x + 2 + Math.min(cardW - 4, 30) / 2, y + 8);
    }

    if (u.id === "orbitra-vale" && tileIdx >= 0) {
      const orbitR = Math.min(cardW, cardH) * 0.6;
      for (let k = 0; k < u.star; k++) {
        const ang = u.orbitAngle + (k * Math.PI * 2) / u.star;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * orbitR, cy + Math.sin(ang) * orbitR, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#22d3ee";
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawEnemies(ctx, engine, vp) {
    const scale = Math.min(vp.w, vp.h);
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

      drawEnemyCreature(ctx, e, p, r, engine.time, angle);

      const top = p.y - r * (e.isBoss ? 2.6 : e.isMini ? 2.1 : 1.9);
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
  drawProjectiles(ctx, engine, vp) {
    for (const proj of engine.projectiles) {
      const p = this.vpToPx(proj.x, proj.y, vp);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2.5, proj.size * 0.85), 0, Math.PI * 2);
      ctx.fillStyle = proj.color;
      ctx.fill();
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
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (fx.type === "ring") {
        const p = this.vpToPx(fx.x, fx.y, vp);
        ctx.beginPath();
        ctx.arc(p.x, p.y, fx.maxR * scale * (fx.t / fx.dur), 0, Math.PI * 2);
        ctx.strokeStyle = fx.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else if (fx.type === "text") {
        const p = this.vpToPx(fx.x, fx.y - 0.04 * (fx.t / fx.dur), vp);
        ctx.font = "800 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, p.x, p.y);
      }
      ctx.restore();
    }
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