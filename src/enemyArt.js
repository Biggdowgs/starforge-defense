// Starforge Defense — Stylized etched enemy creature designs (offscreen-cached silhouettes + live animation).

const SPRITE_CACHE = new Map();
const SPRITE_SIZE = 96; // offscreen sprite canvas size in px
const SPRITE_UNIT = 22; // px per creature unit (r = 1)
const INK = '#07090f';
const HATCH = 'rgba(226,232,240,0.16)';

export function getEnemyKind(e) {
  if (e.isBoss) return 'boss-' + (e.bossDef ? e.bossDef.id : 'chaos-knight');
  if (e.isMini) return 'miniboss';
  if (e.isRunner) return 'runner';
  if (e.isTank) return 'tank';
  return 'swarm';
}

// ---------- helpers ----------
function poly(c, pts, fill, stroke = INK, lw = 0.09) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
}

function ell(c, x, y, rx, ry, rot, fill, stroke = null, lw = 0.08) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function line(c, x1, y1, x2, y2, color, lw) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = color; c.lineWidth = lw; c.stroke();
}

// Etched cross-hatching clipped to the current-ish polygon path given by pts.
function hatch(c, pts, spacing = 0.16, angle = -0.7, color = HATCH) {
  c.save();
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
  c.clip();
  c.translate(0, 0);
  c.rotate(angle);
  c.strokeStyle = color;
  c.lineWidth = 0.045;
  for (let d = -3; d <= 3; d += spacing) { c.beginPath(); c.moveTo(d, -3); c.lineTo(d, 3); c.stroke(); }
  c.restore();
}

function glowEyes(c, pts, color, rx = 0.13, ry = 0.07) {
  c.save();
  c.shadowColor = color; c.shadowBlur = 8;
  for (const [x, y, rot] of pts) { ell(c, x, y, rx, ry, rot || 0, color); }
  c.restore();
  for (const [x, y, rot] of pts) { ell(c, x, y, rx * 0.45, ry * 0.5, rot || 0, '#ffffff'); }
}

// ---------- static creature silhouettes (face +x) ----------
function drawSwarmBody(c, pressure) {
  const body = pressure ? '#5b2178' : '#3b1d5e';
  const bodyLight = pressure ? '#8b3bb5' : '#5b2f8a';
  // rear thruster core
  ell(c, -1.05, 0, 0.28, 0.22, 0, pressure ? '#f0abfc' : '#fb7185', INK, 0.06);
  // swept-back fins (base pose)
  poly(c, [[-0.2, -0.45], [-1.25, -1.35], [-0.55, -0.3]], '#6d28d9');
  poly(c, [[-0.2, 0.45], [-1.25, 1.35], [-0.55, 0.3]], '#6d28d9');
  line(c, -0.35, -0.5, -1.1, -1.2, 'rgba(192,132,252,0.7)', 0.06);
  line(c, -0.35, 0.5, -1.1, 1.2, 'rgba(192,132,252,0.7)', 0.06);
  // angular diamond chassis
  const dia = [[1.25, 0], [0.25, -0.62], [-0.85, -0.42], [-1.0, 0.42], [0.25, 0.62]];
  poly(c, dia, body);
  poly(c, [[1.25, 0], [0.25, -0.62], [-0.2, 0], [0.25, 0.62]], bodyLight, null);
  hatch(c, dia, 0.15);
  line(c, 0.25, -0.62, 0.25, 0.62, 'rgba(0,0,0,0.55)', 0.06);
  // twin visor eyes
  glowEyes(c, [[0.5, -0.22, -0.35], [0.5, 0.22, 0.35]], pressure ? '#fde047' : '#ff6b35');
}

function drawRunnerBody(c, pressure) {
  const body = pressure ? '#7c3aed' : '#0e7490';
  const edge = pressure ? '#f0abfc' : '#22d3ee';
  // trailing speed lines
  line(c, -1.0, -0.45, -1.95, -0.55, 'rgba(34,211,238,0.45)', 0.07);
  line(c, -1.1, 0, -2.2, 0, 'rgba(34,211,238,0.6)', 0.08);
  line(c, -1.0, 0.45, -1.95, 0.55, 'rgba(34,211,238,0.45)', 0.07);
  // forward-swept energy blades
  poly(c, [[0.2, -0.35], [-0.9, -1.15], [0.95, -0.62]], edge);
  poly(c, [[0.2, 0.35], [-0.9, 1.15], [0.95, 0.62]], edge);
  // arrowhead body
  const arrow = [[1.6, 0], [-0.2, -0.55], [-0.85, -0.28], [-0.6, 0], [-0.85, 0.28], [-0.2, 0.55]];
  poly(c, arrow, body);
  hatch(c, arrow, 0.14);
  line(c, 1.5, 0, -0.6, 0, 'rgba(165,243,252,0.7)', 0.07);
  glowEyes(c, [[0.45, -0.17, 0.1], [0.45, 0.17, -0.1]], '#a5f3fc', 0.17, 0.05);
}

function drawTankBody(c) {
  // legs / treads hints
  poly(c, [[-0.7, -0.75], [-0.2, -0.95], [0.1, -0.75], [-0.4, -0.6]], '#334155');
  poly(c, [[-0.7, 0.75], [-0.2, 0.95], [0.1, 0.75], [-0.4, 0.6]], '#334155');
  // shoulder spikes
  poly(c, [[-0.3, -0.85], [-0.55, -1.45], [0.15, -0.95]], '#94a3b8');
  poly(c, [[-0.3, 0.85], [-0.55, 1.45], [0.15, 0.95]], '#94a3b8');
  poly(c, [[-0.95, -0.45], [-1.5, -0.8], [-1.05, -0.15]], '#64748b');
  poly(c, [[-0.95, 0.45], [-1.5, 0.8], [-1.05, 0.15]], '#64748b');
  // hexagonal armored shell
  const hex = [[1.05, 0], [0.55, -0.85], [-0.55, -0.95], [-1.15, 0], [-0.55, 0.95], [0.55, 0.85]];
  poly(c, hex, '#1e293b', INK, 0.11);
  poly(c, [[0.55, -0.85], [-0.55, -0.95], [-0.35, -0.3], [0.45, -0.25]], '#475569', null);
  poly(c, [[0.45, 0.25], [-0.35, 0.3], [-0.55, 0.95], [0.55, 0.85]], '#0f172a', null);
  hatch(c, hex, 0.13, -0.8, 'rgba(203,213,225,0.2)');
  // armor plate seams
  line(c, 0.55, -0.85, -0.1, 0, 'rgba(0,0,0,0.6)', 0.06);
  line(c, 0.55, 0.85, -0.1, 0, 'rgba(0,0,0,0.6)', 0.06);
  line(c, -1.15, 0, -0.1, 0, 'rgba(0,0,0,0.5)', 0.05);
  // amber visor
  glowEyes(c, [[0.62, 0]], '#fbbf24', 0.32, 0.1);
}

function drawMiniBossBody(c) {
  // horns
  poly(c, [[0.55, -0.55], [0.15, -1.55], [0.95, -0.85]], '#1f1015');
  poly(c, [[0.55, 0.55], [0.15, 1.55], [0.95, 0.85]], '#1f1015');
  // pauldrons
  poly(c, [[-0.15, -0.8], [-0.75, -1.35], [0.35, -1.2], [0.45, -0.7]], '#7f1d1d');
  poly(c, [[-0.15, 0.8], [-0.75, 1.35], [0.35, 1.2], [0.45, 0.7]], '#7f1d1d');
  // body
  const body = [[1.25, 0], [0.55, -0.8], [-0.6, -0.85], [-1.2, 0], [-0.6, 0.85], [0.55, 0.8]];
  poly(c, body, '#7f1d1d', INK, 0.1);
  poly(c, [[1.25, 0], [0.55, -0.8], [0.1, 0], [0.55, 0.8]], '#b91c1c', null);
  hatch(c, body, 0.14, -0.6);
  // jagged gold-crimson crown crest
  poly(c, [[1.05, -0.3], [1.35, -0.05], [1.2, 0], [1.35, 0.05], [1.05, 0.3], [1.15, 0]], '#fbbf24', '#7c2d12', 0.05);
  glowEyes(c, [[0.55, -0.25, -0.3], [0.55, 0.25, 0.3]], '#fde047', 0.15, 0.07);
}

function drawChaosKnightBody(c) {
  // flowing cape behind
  const cape = [[-0.6, -0.7], [-1.9, -1.0], [-1.6, -0.3], [-2.0, 0.2], [-1.55, 0.7], [-0.6, 0.7]];
  poly(c, cape, '#3b0764');
  hatch(c, cape, 0.18, 0.6, 'rgba(216,180,254,0.22)');
  // jagged horns
  poly(c, [[0.1, -0.6], [-0.55, -1.7], [0.6, -1.05], [0.45, -0.6]], '#f5b942', INK, 0.07);
  poly(c, [[0.1, 0.6], [-0.55, 1.7], [0.6, 1.05], [0.45, 0.6]], '#f5b942', INK, 0.07);
  // horned knight helm
  const helm = [[1.3, 0], [0.7, -0.7], [-0.3, -0.85], [-0.9, -0.4], [-0.9, 0.4], [-0.3, 0.85], [0.7, 0.7]];
  poly(c, helm, '#4c1d95', INK, 0.1);
  poly(c, [[1.3, 0], [0.7, -0.7], [-0.3, -0.85], [0.1, -0.2], [0.6, -0.1]], '#7c3aed', null);
  hatch(c, helm, 0.13, -0.75, 'rgba(253,224,71,0.18)');
  // gold trim ridge
  line(c, 1.25, 0, -0.85, 0, 'rgba(245,185,66,0.8)', 0.08);
  // visor slit eyes
  glowEyes(c, [[0.45, -0.3, -0.25], [0.45, 0.3, 0.25]], '#f0abfc', 0.2, 0.07);
}

function drawStarEaterBody(c) {
  // tentacle arcs
  c.save();
  c.strokeStyle = '#86198f'; c.lineWidth = 0.22; c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(-0.6, s * 0.5); c.bezierCurveTo(-1.4, s * 1.2, -1.9, s * 0.4, -2.4, s * 1.1); c.stroke();
    c.beginPath(); c.moveTo(-0.3, s * 0.8); c.bezierCurveTo(-0.9, s * 1.6, -1.6, s * 1.3, -2.0, s * 1.8); c.stroke();
  }
  c.restore();
  // leviathan body
  const body = [[1.0, -0.55], [0.2, -1.0], [-0.9, -0.85], [-1.35, 0], [-0.9, 0.85], [0.2, 1.0], [1.0, 0.55]];
  poly(c, body, '#701a75', INK, 0.1);
  poly(c, [[0.2, -1.0], [-0.9, -0.85], [-0.6, -0.3], [0.1, -0.35]], '#a21caf', null);
  hatch(c, body, 0.14, -0.6, 'rgba(250,232,255,0.18)');
  // void maw with teeth
  poly(c, [[1.45, 0], [0.75, -0.55], [0.35, -0.2], [0.35, 0.2], [0.75, 0.55]], '#0b0210', '#e879f9', 0.07);
  for (let i = -2; i <= 2; i++) {
    poly(c, [[0.55, i * 0.2 - 0.06], [0.85, i * 0.2], [0.55, i * 0.2 + 0.06]], '#fae8ff', null);
  }
  c.save(); c.shadowColor = '#f0abfc'; c.shadowBlur = 10;
  ell(c, 0.45, 0, 0.16, 0.12, 0, '#f0abfc');
  c.restore();
  glowEyes(c, [[0.1, -0.55, -0.2], [0.1, 0.55, 0.2]], '#f5d0fe', 0.14, 0.08);
}

function drawSolarWardenBody(c) {
  // blazing solar wings
  const wTop = [[-0.2, -0.6], [-1.2, -1.9], [-0.6, -1.3], [-1.5, -1.5], [-0.7, -0.6]];
  const wBot = [[-0.2, 0.6], [-1.2, 1.9], [-0.6, 1.3], [-1.5, 1.5], [-0.7, 0.6]];
  poly(c, wTop, '#f59e0b'); poly(c, wBot, '#f59e0b');
  hatch(c, wTop, 0.16, 0.5, 'rgba(255,251,235,0.35)');
  hatch(c, wBot, 0.16, -0.5, 'rgba(255,251,235,0.35)');
  // radiant armored sentinel
  const body = [[1.15, 0], [0.6, -0.75], [-0.5, -0.9], [-1.05, 0], [-0.5, 0.9], [0.6, 0.75]];
  poly(c, body, '#b45309', INK, 0.1);
  poly(c, [[1.15, 0], [0.6, -0.75], [-0.1, -0.3], [0.4, 0]], '#fbbf24', null);
  poly(c, [[1.15, 0], [0.6, 0.75], [-0.1, 0.3], [0.4, 0]], '#d97706', null);
  hatch(c, body, 0.13, -0.7, 'rgba(255,251,235,0.22)');
  // sun crown
  for (let i = -2; i <= 2; i++) poly(c, [[-0.2 + i * 0.05, -0.1], [-0.55, -0.25 + i * 0.0]], null);
  poly(c, [[0.9, -0.25], [1.35, -0.45], [1.1, 0], [1.35, 0.45], [0.9, 0.25]], '#fde68a', '#92400e', 0.05);
  glowEyes(c, [[0.45, 0]], '#fffbeb', 0.26, 0.11);
}

const BODY_DRAWERS = {
  swarm: (c, pressure) => drawSwarmBody(c, pressure),
  runner: (c, pressure) => drawRunnerBody(c, pressure),
  tank: (c) => drawTankBody(c),
  miniboss: (c) => drawMiniBossBody(c),
  'boss-chaos-knight': (c) => drawChaosKnightBody(c),
  'boss-star-eater': (c) => drawStarEaterBody(c),
  'boss-solar-warden': (c) => drawSolarWardenBody(c),
};

function getSprite(kind, pressure, variant) {
  const key = kind + (pressure ? ':p' : '') + ':' + variant;
  let spr = SPRITE_CACHE.get(key);
  if (spr) return spr;
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = SPRITE_SIZE * 2; cv.height = SPRITE_SIZE * 2;
  const c = cv.getContext('2d');
  c.translate(SPRITE_SIZE, SPRITE_SIZE);
  c.scale(SPRITE_UNIT, SPRITE_UNIT);
  (BODY_DRAWERS[kind] || BODY_DRAWERS.swarm)(c, pressure);
  if (variant === 'flash') {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(-SPRITE_SIZE, -SPRITE_SIZE, SPRITE_SIZE * 2, SPRITE_SIZE * 2);
  }
  spr = cv;
  SPRITE_CACHE.set(key, spr);
  return spr;
}

function drawWingFlutter(c, r, time, phase, pressure) {
  const f = 0.75 + 0.35 * Math.sin(time * 16 + phase);
  c.save();
  c.globalAlpha = 0.85;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(-0.15 * r, s * 0.42 * r);
    c.lineTo(-1.25 * r, s * 1.35 * r * f);
    c.lineTo(-0.55 * r, s * 0.3 * r);
    c.closePath();
    c.fillStyle = pressure ? 'rgba(240,171,252,0.55)' : 'rgba(168,85,247,0.6)';
    c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.08 * r; c.stroke();
  }
  c.restore();
}

function drawRing(c, r, radius, time, speed, color, segments, segArc) {
  c.save();
  c.rotate(time * speed);
  c.strokeStyle = color; c.lineWidth = 0.12 * r;
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    c.beginPath(); c.arc(0, 0, radius, a, a + segArc); c.stroke();
  }
  c.restore();
}

function drawBossExtras(c, kind, r, time, phase) {
  if (kind === 'boss-chaos-knight') {
    drawRing(c, r, 1.75 * r, time, 1.4, 'rgba(192,132,252,0.85)', 6, 0.55);
    for (const s of [-1, 1]) {
      const a = time * 2.2 + phase + (s > 0 ? Math.PI : 0);
      c.save();
      c.translate(Math.cos(a) * 2.1 * r, Math.sin(a) * 2.1 * r);
      c.rotate(a + Math.PI / 2);
      poly(c, [[0.75 * r, 0], [-0.55 * r, -0.14 * r], [-0.7 * r, 0], [-0.55 * r, 0.14 * r]], '#c084fc', INK, 0.06 * r);
      line(c, -0.5 * r, 0, 0.6 * r, 0, '#fde047', 0.05 * r);
      c.restore();
    }
  } else if (kind === 'boss-star-eater') {
    for (let i = 0; i < 5; i++) {
      const a = time * 1.3 + phase + (i * Math.PI * 2) / 5;
      const x = Math.cos(a) * 2.0 * r, y = Math.sin(a) * 2.0 * r;
      c.save(); c.translate(x, y); c.rotate(a * 2);
      c.shadowColor = '#f0abfc'; c.shadowBlur = 6;
      const pts = [];
      for (let k = 0; k < 8; k++) { const rr = k % 2 === 0 ? 0.26 * r : 0.11 * r; pts.push([Math.cos((k * Math.PI) / 4) * rr, Math.sin((k * Math.PI) / 4) * rr]); }
      poly(c, pts, '#f5d0fe', '#86198f', 0.04 * r);
      c.restore();
    }
  } else if (kind === 'boss-solar-warden') {
    drawRing(c, r, 1.8 * r, time, -1.1, 'rgba(253,224,71,0.9)', 4, 0.95);
    drawRing(c, r, 2.1 * r, time, 0.7, 'rgba(251,146,60,0.6)', 8, 0.35);
  } else if (kind === 'miniboss') {
    c.save();
    c.rotate(time * 1.8 + phase);
    c.strokeStyle = 'rgba(88,28,135,0.85)'; c.lineWidth = 0.14 * r;
    c.beginPath(); c.ellipse(0, 0, 1.7 * r, 0.75 * r, 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}

function drawIce(c, r, frozen) {
  c.save();
  c.globalAlpha = frozen ? 0.55 : 0.3;
  const pts = [];
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + 0.3; pts.push([Math.cos(a) * 1.45 * r, Math.sin(a) * 1.45 * r]); }
  poly(c, pts, frozen ? '#bae6fd' : '#e0f2fe', '#7dd3fc', 0.1 * r);
  c.globalAlpha = frozen ? 0.9 : 0.6;
  line(c, -0.9 * r, -0.6 * r, 0.2 * r, 0.1 * r, '#f0f9ff', 0.07 * r);
  line(c, 0.2 * r, 0.1 * r, 0.8 * r, -0.3 * r, '#f0f9ff', 0.06 * r);
  line(c, -0.3 * r, 0.9 * r, 0.1 * r, 0.2 * r, '#f0f9ff', 0.06 * r);
  c.restore();
}

function drawVenom(c, r, time, phase) {
  c.save();
  for (let i = 0; i < 3; i++) {
    const t = (time * 1.6 + phase + i * 0.37) % 1;
    const x = (-0.6 + i * 0.6) * r;
    const y = (-1.0 - t * 0.9) * r;
    c.globalAlpha = 1 - t;
    ell(c, x, y, 0.16 * r * (1 + t * 0.4), 0.2 * r * (1 + t * 0.4), 0, '#4ade80', '#14532d', 0.04 * r);
  }
  c.restore();
}

function drawFlames(c, r, time, phase) {
  c.save();
  for (let i = 0; i < 3; i++) {
    const flick = 0.8 + 0.3 * Math.sin(time * 18 + phase * 3 + i * 2);
    const x = (-0.7 + i * 0.7) * r;
    c.beginPath();
    c.moveTo(x - 0.22 * r, -0.55 * r);
    c.quadraticCurveTo(x - 0.1 * r, -1.0 * r * flick, x + 0.05 * r, -1.45 * r * flick);
    c.quadraticCurveTo(x + 0.2 * r, -1.0 * r * flick, x + 0.22 * r, -0.55 * r);
    c.closePath();
    c.fillStyle = i === 1 ? '#fbbf24' : '#f97316';
    c.fill();
  }
  c.restore();
}

export function drawEnemyCreature(ctx, e, p, r, time, angle) {
  const kind = getEnemyKind(e);
  const phase = e.animPhase || 0;
  const pressure = Boolean(e.isPressure);
  const frozen = e.freezeTimer > 0;

  // Boss aura glow
  if (e.isBoss) {
    ctx.save();
    const g = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 2.6);
    g.addColorStop(0, (e.color || '#f43f5e') + '55');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  // Mirror when moving left so creatures stay upright; otherwise rotate to face travel direction.
  let a = angle;
  if (Math.cos(a) < -0.2) {
    ctx.scale(1, -1);
    a = -a + Math.PI;
  }
  ctx.rotate(a);
  const bob = kind === 'tank' ? Math.sin(time * 6 + phase) * 0.04 * r : Math.sin(time * 9 + phase) * 0.08 * r;
  ctx.translate(0, bob);

  if (kind === 'swarm') drawWingFlutter(ctx, r, time, phase, pressure);
  if (kind === 'runner') {
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 20 + phase);
    for (const s of [-1, 0, 1]) line(ctx, -1.0 * r, s * 0.45 * r, (-2.1 - Math.random() * 0.3) * r, s * 0.5 * r, '#67e8f9', 0.07 * r);
    ctx.restore();
  }
  drawBossExtras(ctx, kind, r, time, phase);

  const flash = e.hitFlash > 0 && !frozen;
  const spr = getSprite(kind, pressure, flash ? 'flash' : 'normal');
  if (spr) {
    const size = (SPRITE_SIZE * 2 * r) / SPRITE_UNIT;
    ctx.drawImage(spr, -size / 2, -size / 2, size, size);
  } else {
    ctx.save(); ctx.scale(r, r); (BODY_DRAWERS[kind] || BODY_DRAWERS.swarm)(ctx, pressure); ctx.restore();
  }

  // Tank front energy barrier arc
  if (kind === 'tank') {
    ctx.save();
    ctx.strokeStyle = 'rgba(125,211,252,0.85)'; ctx.lineWidth = 0.16 * r;
    ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(0.35 * r, 0, 1.25 * r, -0.75, 0.75); ctx.stroke();
    ctx.restore();
  }
  // Swarm pulsing rear core
  if (kind === 'swarm') {
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 10 + phase);
    ell(ctx, -1.05 * r, 0, 0.22 * r, 0.17 * r, 0, pressure ? '#f0abfc' : '#fb7185');
    ctx.restore();
  }

  if (e.crackTimer > 0) {
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 0.09 * r;
    ctx.beginPath(); ctx.moveTo(0.5 * r, -0.5 * r); ctx.lineTo(0.1 * r, -0.05 * r); ctx.lineTo(0.35 * r, 0.2 * r); ctx.lineTo(-0.2 * r, 0.6 * r); ctx.stroke();
  }
  if (pressure) {
    ctx.strokeStyle = 'rgba(240,171,252,0.8)'; ctx.lineWidth = 0.08 * r;
    ctx.setLineDash([0.25 * r, 0.18 * r]);
    ctx.beginPath(); ctx.arc(0, 0, 1.55 * r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  if (e.burnTimer > 0) drawFlames(ctx, r, time, phase);
  if (e.venomStacks > 0 && e.venomTimer > 0) drawVenom(ctx, r, time, phase);
  if (frozen || e.slowTimer > 0) drawIce(ctx, r, frozen);

  ctx.restore();

  // Shield bubble (Solar Warden)
  if (e.shield > 0) {
    ctx.save();
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
    ctx.globalAlpha = 0.55 + 0.3 * Math.sin(time * 8);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.35, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(253,224,71,0.12)'; ctx.fill();
    ctx.restore();
  }
}