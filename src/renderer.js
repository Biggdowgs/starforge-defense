import { CHAMPION_MAP, TRANSCENDENT_MODES, getChampionSprite, getChampionBattleSprite } from "./data.js?v=0.5.19";
import { drawEnemyCreature, getEnemyKind, getMobSpriteTop, getMobSpriteSize, getMobSpriteKey } from "./enemyArt.js?v=0.5.19";
import { consumeBattleMotionImpulse } from "./live25d.js?v=0.5.19";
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
} from "./engine.js?v=0.5.19";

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
    // v0.5.16: per-tile planted-feet upper-body/bust & hair jiggle springs for battle Chibis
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
    const now = performance.now();
    const dt = this._lastSpringT ? Math.max(1 / 120, Math.min(1 / 20, (now - this._lastSpringT) / 1000)) : 1 / 60;
    this._lastSpringT = now;
    this._frameDt = dt;
    this._frameMotion = consumeBattleMotionImpulse();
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
    // ~1.18x cell width; on tall portrait tiles grow toward the tile height (capped) for a bold, readable figurine
    const spriteSize = Math.max(cellW * 1.18, Math.min(cellH * 0.92, cellW * 1.5));
    const feetY = cellH * 0.5 - Math.max(3, cellH * 0.07); // boots just above the tile's bottom edge
    const spriteTop = feetY - spriteSize * (238 / 256);
    const facCol = (def && def.color) || "#f5b942";

    // Plants on Fire-style lively chibi animation + damped spring-bounce & jiggle physics
    const idlePhase = u.idlePhase || (tileIdx >= 0 ? tileIdx * 0.9 : 0);
    const breathWave = tileIdx >= 0 ? Math.sin(engine.time * 4.4 + idlePhase) : 0;
    const idleBob = breathWave * 1.8;
    // Rhythmic volume-preserving idle breathing squash-and-stretch
    const idleScaleY = 1 + breathWave * 0.032;
    const idleScaleX = 1 / idleScaleY;

    const anim = tileIdx >= 0 ? Math.max(0, Math.min(1, u.attackAnim || 0)) : 0;
    const jiggle = tileIdx >= 0 ? Math.max(0, Math.min(1, u.jiggleTimer || 0)) : 0;
    const spawn = tileIdx >= 0 ? Math.max(0, Math.min(1, u.spawnAnim || 0)) : 0;
    const ang = u.attackAngle !== undefined ? u.attackAngle : -Math.PI / 2;

    // Directional lunge toward target on attack
    const snap = anim > 0 ? Math.sin(Math.pow(anim, 0.65) * Math.PI) : 0;
    const lungeDist = 6.5 * snap;
    const lungeX = Math.cos(ang) * lungeDist;
    const lungeY = Math.sin(ang) * lungeDist;

    // Elastic damped harmonic spring recoil jiggle (inverse scaleX/scaleY + subtle elastic shear)
    let jiggleScaleX = 1;
    let jiggleScaleY = 1;
    let skewX = 0;
    if (jiggle > 0) {
      const jp = 1 - jiggle; // 0 -> 1 over 0.42s
      const spring = 0.16 * Math.sin(jp * 18) * Math.exp(-jp * 5);
      jiggleScaleX = 1 + spring;
      jiggleScaleY = 1 / jiggleScaleX;
      const aimDir = Math.cos(ang) >= 0 ? 1 : -1;
      skewX = aimDir * 0.11 * Math.sin(jp * 18 + 0.5) * Math.exp(-jp * 5.2);
    }

    // Juicy summon / merge landing pop (elastic drop + bounce-jiggle settle)
    let spawnScaleX = 1;
    let spawnScaleY = 1;
    let spawnY = 0;
    if (spawn > 0) {
      const sp = 1 - spawn; // 0 -> 1 over 0.48s
      const pop = 0.24 * Math.sin(sp * 18) * Math.exp(-sp * 5);
      const drop = Math.max(0, 1 - sp * 4.2);
      spawnY = -12 * drop * drop;
      spawnScaleY = 1 - pop;
      spawnScaleX = 1 / Math.max(0.72, spawnScaleY);
      skewX += 0.07 * Math.sin(sp * 18) * Math.exp(-sp * 5.5);
    }

    // v0.5.16: punchy, mobile-visible per-tile upper-body / bust-band jiggle spring
    // Triggers on EVERY attack/cast, summon/merge landing, AND live phone tilt/shake!
    let springScaleX = 1;
    let springScaleY = 1;
    let springSkewX = 0;
    let springRot = 0;
    let chibiUpperX = 0;
    let chibiUpperY = 0;
    if (tileIdx >= 0) {
      const springKey = (engine.isAI ? "ai:" : "pl:") + tileIdx;
      let sp = this.chibiSprings.get(springKey);
      if (!sp || sp.uid !== u.id + ":" + u.star) {
        sp = {
          uid: u.id + ":" + u.star,
          jx: 0, jy: 0, vjx: 0, vjy: 0,
          lastAnim: anim,
          lastSpawn: spawn,
          phase: ((tileIdx * 1.37) % (Math.PI * 2)),
          freq: 0.90 + ((tileIdx * 29) % 17) / 60, // organic per-tile stagger
        };
        this.chibiSprings.set(springKey, sp);
      }
      // Rising-edge attack / throw / shot impulse
      if (anim > sp.lastAnim + 0.14) {
        const dirX = Math.cos(ang);
        const dirY = Math.sin(ang);
        // v0.5.16: strong recoil kick on EVERY attack so the bounce reads on a phone
        sp.vjx = Math.max(-34, Math.min(34, sp.vjx + (dirX * 11.0 + (Math.random() - 0.5) * 3.0)));
        sp.vjy = Math.max(-40, Math.min(40, sp.vjy + (19.0 + Math.abs(dirY) * 5.0)));
      }
      // Rising-edge summon / merge landing impulse
      if (spawn > sp.lastSpawn + 0.14) {
        sp.vjx = Math.max(-34, Math.min(34, sp.vjx + (Math.sin(sp.phase) * 7.0)));
        sp.vjy = Math.max(-40, Math.min(40, sp.vjy + 22.0));
      }
      sp.lastAnim = anim;
      sp.lastSpawn = spawn;

      // Live phone movement / tilt / shake impulse (with per-tile organic phase)
      const fm = this._frameMotion;
      if (Math.abs(fm.ix) > 0.02 || Math.abs(fm.iy) > 0.02) {
        const sens = 0.85 + 0.30 * Math.sin(sp.phase + 0.7);
        // v0.5.16: phone tilt / shake / touch-sway now visibly jiggles the Chibis
        sp.vjx = Math.max(-34, Math.min(34, sp.vjx + fm.ix * 2.6 * sens));
        sp.vjy = Math.max(-40, Math.min(40, sp.vjy + (fm.iy * 2.8 + Math.abs(fm.ix) * 0.9) * sens));
      }
      // Continuous subtle gravity-lean target when phone is tilted
      const targetX = fm.gyroFresh ? Math.max(-1.1, Math.min(1.1, fm.tiltY * 0.10)) : 0;
      const targetY = fm.gyroFresh ? Math.max(-0.9, Math.min(0.9, fm.tiltX * 0.08)) : 0;

      // Sub-stepped damped harmonic spring (60fps rock-solid)
      const dt = this._frameDt || (1 / 60);
      // Slightly springier (lower damping) so each kick rings for ~0.5s of visible bounce
      const k = 70 * sp.freq * sp.freq;
      const c = 4.4 * sp.freq;
      const sub = 2;
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        sp.vjx += (-k * (sp.jx - targetX) - c * sp.vjx) * h;
        sp.vjy += (-k * (sp.jy - targetY) - c * sp.vjy) * h;
        sp.jx  += sp.vjx * h;
        sp.jy  += sp.vjy * h;
      }
      sp.jx = Math.max(-3.0, Math.min(3.0, sp.jx));
      sp.jy = Math.max(-3.2, Math.min(3.2, sp.jy));

      // Volume-preserving upper-body bounce + elastic shear (feet stay anchored at feetY!)
      springScaleY = 1 - sp.jy * 0.075;
      springScaleX = 1 / Math.max(0.72, Math.min(1.35, springScaleY));
      springSkewX = sp.jx * 0.05;
      springRot = sp.jx * 0.035;
      chibiUpperX = sp.jx;
      chibiUpperY = sp.jy;
    }

    const scaleX = idleScaleX * jiggleScaleX * spawnScaleX * springScaleX;
    const scaleY = idleScaleY * jiggleScaleY * spawnScaleY * springScaleY;
    const totalSkewX = skewX + springSkewX;
    const tilt = Math.cos(ang) * 0.12 * snap + springRot;

    const acx = cx + lungeX;
    const acy = cy + idleBob + lungeY + spawnY;
    const x = -cardW / 2;
    const y = -cardH / 2;

    // --- Ground layer (stays planted on the tile while the chibi bounces/lunges) ---
    if (tileIdx >= 0) {
      const gy = cy + feetY;
      const rx = cellW * 0.37;
      const ry = rx * 0.34;
      ctx.save();
      const glow = ctx.createRadialGradient(cx, gy, rx * 0.15, cx, gy, rx * 1.15);
      glow.addColorStop(0, this.hexA(facCol, 0.34));
      glow.addColorStop(0.7, this.hexA(facCol, 0.12));
      glow.addColorStop(1, this.hexA(facCol, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx * 1.15, ry * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
      // 2.5D pedestal disc (front rim darker for depth)
      ctx.beginPath();
      ctx.ellipse(cx, gy + ry * 0.28, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(5, 8, 16, 0.55)";
      ctx.fill();
      const disc = ctx.createLinearGradient(cx, gy - ry, cx, gy + ry);
      disc.addColorStop(0, this.hexA(facCol, 0.42));
      disc.addColorStop(1, this.hexA(facCol, 0.16));
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = disc;
      ctx.fill();
      // glowing faction ring
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isTrans ? "#f0abfc" : facCol;
      ctx.lineWidth = isTrans ? 2.0 : 1.5;
      ctx.shadowColor = isTrans ? "#e879f9" : facCol;
      ctx.shadowBlur = 7 + (snap > 0 ? 5 * snap : 0);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx * 0.78, ry * 0.74, 0, 0, Math.PI * 2);
      ctx.strokeStyle = this.hexA(isTrans ? "#fde047" : facCol, 0.45);
      ctx.lineWidth = 0.8;
      ctx.stroke();
      // soft dark ground contact shadow right under the boots
      const sh = ctx.createRadialGradient(cx, gy, 0, cx, gy, rx * 0.6);
      sh.addColorStop(0, "rgba(0, 0, 0, 0.62)");
      sh.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, gy, rx * 0.6, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    // Pivot around feetY so her boots stay planted on the glowing pedestal while
    // her upper body, bust, and hair bounce & sway elastically!
    ctx.translate(acx, acy + feetY);
    if (tilt !== 0) ctx.rotate(tilt);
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

    const spriteStage = isBaseKaelis && uStats && uStats.kaelisVisualStage ? uStats.kaelisVisualStage : u.star;
    const chibiImg = getImage(getChampionBattleSprite(u.id));
    const img = chibiImg || getImage(getChampionSprite(u.id, spriteStage));
    if (img && chibiImg && tileIdx >= 0 && (Math.abs(chibiUpperX) > 0.01 || Math.abs(chibiUpperY) > 0.01)) {
      // v0.5.16: band-deformed Chibi — three clipped horizontal bands drawn from the full
      // sprite (no strip seams): legs/boots stay planted, the torso/bust band gets the
      // strongest bounce & sway, head/hair follow slightly less. Offsets ease to 0 at the feet.
      const feetSrc = 238 / 256;
      const feetLocalY = spriteTop + feetSrc * spriteSize;
      const ampX = spriteSize * 0.085;
      const ampY = spriteSize * 0.070;
      const wOf = (ly) => {
        let hgt = Math.max(0, Math.min(1, (feetLocalY - ly) / (feetSrc * spriteSize)));
        hgt = hgt * hgt * (3 - 2 * hgt);
        const bustBand = Math.exp(-Math.pow((hgt - 0.52) / 0.26, 2));
        return hgt * (0.78 + 0.42 * bustBand);
      };
      const bands = [
        { a: 0.70, b: 1.0, k: 0.0 },   // legs + boots: planted
        { a: 0.36, b: 0.705, k: 1.0 }, // torso / bust band: full jiggle
        { a: 0.0, b: 0.365, k: 0.82 }, // head / hair: follow-through
      ];
      const seam = 0.6;
      for (const bd of bands) {
        const yA = spriteTop + bd.a * spriteSize;
        const yB = spriteTop + bd.b * spriteSize;
        const wgt = bd.k * wOf((yA + yB) / 2);
        const dx = chibiUpperX * ampX * wgt;
        const dy = chibiUpperY * ampY * wgt;
        ctx.save();
        ctx.beginPath();
        ctx.rect(-spriteSize * 1.2, yA - seam, spriteSize * 2.4, (yB - yA) + seam * 2);
        ctx.clip();
        ctx.drawImage(img, -spriteSize / 2 + dx, spriteTop + dy, spriteSize, spriteSize);
        ctx.restore();
      }
    } else if (img) {
      // Full transparent PNG drawn as-is: head/weapon pop past the tile top for 2.5D depth.
      ctx.drawImage(img, -spriteSize / 2, spriteTop, spriteSize, spriteSize);
    } else {
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.ellipse(0, feetY - cellH * 0.3, cellW * 0.25, cellH * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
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

    // Crisp muzzle flash / cast burst ring & sparks at the launch edge toward attackAngle!
    if (anim > 0.35 && tileIdx >= 0) {
      const mProgress = (1 - anim) / 0.65;
      const mAlpha = Math.max(0, 1 - mProgress * 1.1);
      const bodyCY = feetY - spriteSize * (238 / 256) * 0.5;
      const mx = acx + Math.cos(ang) * (spriteSize * 0.36);
      const my = acy + bodyCY + Math.sin(ang) * (spriteSize * 0.30);
      const flashCol = isTrans ? "#f0abfc" : (def.color || "#fde047");
      ctx.save();
      ctx.globalAlpha = mAlpha;
      // Expanding cast ring
      ctx.beginPath();
      ctx.arc(mx, my, 4 + mProgress * 11, 0, Math.PI * 2);
      ctx.strokeStyle = flashCol;
      ctx.lineWidth = 2.0 * (1 - mProgress * 0.6);
      ctx.stroke();
      // White-gold muzzle core
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.8, 5.2 * (1 - mProgress * 0.7)), 0, Math.PI * 2);
      ctx.fillStyle = "#fffbeb";
      ctx.shadowColor = flashCol;
      ctx.shadowBlur = 10;
      ctx.fill();
      // 4 directional sparks fanning around attackAngle
      for (let sp = -1.5; sp <= 1.5; sp += 1) {
        const sAng = ang + sp * 0.38;
        const r1 = 3 + mProgress * 6;
        const r2 = 7 + mProgress * 13;
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(sAng) * r1, my + Math.sin(sAng) * r1);
        ctx.lineTo(mx + Math.cos(sAng) * r2, my + Math.sin(sAng) * r2);
        ctx.strokeStyle = sp % 2 === 0 ? "#ffffff" : flashCol;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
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
      if (e.hitFlash > 0) {
        const hf = Math.min(1, e.hitFlash / 0.13);
        ctx.save();
        ctx.globalAlpha = hf * 0.85;
        const fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.35);
        fg.addColorStop(0, "#ffffff");
        fg.addColorStop(0.55, "#fef08a");
        fg.addColorStop(1, "rgba(254, 240, 138, 0)");
        ctx.fillStyle = fg;
        if (getMobSpriteTop(e, r) !== null) ctx.globalAlpha = hf * 0.3; // v0.5.19: keep the cutout's own crisp flash readable
        // v0.5.19: center the hit burst on the cutout sprite body.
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

      // v0.5.19: float HP bars just above the new cutout sprites' heads.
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
      const sz = Math.max(3.6, proj.size * 0.95);
      const ang = proj.angle || 0;
      const faction = proj.faction || "magic";
      const baseCol = proj.color || "#fde047";

      ctx.save();
      // Glowing motion trail
      if (proj.trail && proj.trail.length > 0) {
        const pts = proj.trail.map((pt) => this.vpToPx(pt.x, pt.y, vp));
        pts.push(p);
        for (let k = 0; k < pts.length - 1; k++) {
          const tAlpha = ((k + 1) / pts.length) * 0.55;
          ctx.beginPath();
          ctx.moveTo(pts[k].x, pts[k].y);
          ctx.lineTo(pts[k + 1].x, pts[k + 1].y);
          ctx.strokeStyle = proj.isTrans ? "#f0abfc" : baseCol;
          ctx.globalAlpha = tAlpha;
          ctx.lineWidth = Math.max(1.2, sz * ((k + 1) / pts.length) * 0.85);
          ctx.lineCap = "round";
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      ctx.translate(p.x, p.y);
      ctx.shadowColor = proj.isTrans ? "#f0abfc" : baseCol;
      ctx.shadowBlur = 9;

      if (faction === "engineer") {
        // Spinning golden gear with amber core
        ctx.rotate((proj.age || 0) * 14 + ang);
        const outerR = sz * 1.18;
        const innerR = sz * 0.72;
        const teeth = 6;
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / teeth;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = "#f59e0b";
        ctx.fill();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = "#fffbeb";
        ctx.fill();
      } else if (faction === "magic") {
        // Blazing solar fireball / arcane lance
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(sz * 1.35, 0);
        ctx.quadraticCurveTo(0, -sz * 0.95, -sz * 1.45, 0);
        ctx.quadraticCurveTo(0, sz * 0.95, sz * 1.35, 0);
        ctx.closePath();
        ctx.fillStyle = baseCol;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sz * 0.25, 0, sz * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = "#fef9c3";
        ctx.fill();
      } else if (faction === "nature") {
        // Crystalline frost shard / emerald thorn dart
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(sz * 1.55, 0);
        ctx.lineTo(0, -sz * 0.72);
        ctx.lineTo(-sz * 1.2, 0);
        ctx.lineTo(0, sz * 0.72);
        ctx.closePath();
        ctx.fillStyle = baseCol;
        ctx.fill();
        ctx.strokeStyle = "#ecfdf5";
        ctx.lineWidth = 1.0;
        ctx.stroke();
      } else if (faction === "order") {
        // Gleaming crescent moonlight blade / golden 4-point star-disc
        ctx.rotate((proj.age || 0) * 10 + ang);
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? sz * 1.35 : sz * 0.45;
          const a = (i * Math.PI) / 4;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = "#fde047";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.0;
        ctx.stroke();
      } else {
        // Chaos: jagged violet-crimson slash arc / dark lightning spear
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.arc(-sz * 0.35, 0, sz * 1.15, -Math.PI * 0.46, Math.PI * 0.46);
        ctx.arc(-sz * 0.75, 0, sz * 0.9, Math.PI * 0.42, -Math.PI * 0.42, true);
        ctx.closePath();
        ctx.fillStyle = "#f43f5e";
        ctx.fill();
        ctx.strokeStyle = "#e879f9";
        ctx.lineWidth = 1.2;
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