// ==================== v0.6.13: JOINTED 2D CARTOON PUPPET RIGS ====================
// Reusable articulated 2D character puppets with independent hierarchical joints,
// cel-shaded gradients, chunky cartoon ink outlines, blinking eyes, and 60fps state-driven motion.

const INK = "#1d132b";

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function easeSmooth(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

// Natural cartoon eye blink: 0 = open, 1 = fully closed (~0.13s blink every ~3.4s)
function blinkAmount(t, phase = 0, period = 3.55) {
  const cyc = ((t + phase * 1.13) % period + period) % period;
  if (cyc < 0.14) {
    return Math.sin((cyc / 0.14) * Math.PI);
  }
  // Occasional cute quick double-blink every other cycle
  const cycleIdx = Math.floor((t + phase * 1.13) / period);
  if (cycleIdx % 3 === 1 && cyc >= 0.22 && cyc < 0.34) {
    return Math.sin(((cyc - 0.22) / 0.12) * Math.PI);
  }
  return 0;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawStar5(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawGear(ctx, cx, cy, outerR, innerR, teeth, rot, lw, highlight = true) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const step = (Math.PI * 2) / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.2;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.8;
    const p0x = Math.cos(a0) * innerR, p0y = Math.sin(a0) * innerR;
    if (i === 0) ctx.moveTo(p0x, p0y);
    else ctx.lineTo(p0x, p0y);
    ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    ctx.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
  g.addColorStop(0, "#fde68a");
  g.addColorStop(0.45, "#f59e0b");
  g.addColorStop(1, "#92400e");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Inner recessed ring
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.68, 0, Math.PI * 2);
  ctx.fillStyle = "#b45309";
  ctx.fill();
  ctx.lineWidth = lw * 0.65;
  ctx.stroke();

  // Spokes
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = Math.max(1.1, innerR * 0.16);
  for (let i = 0; i < 4; i++) {
    const sa = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(sa) * innerR * 0.25, Math.sin(sa) * innerR * 0.25);
    ctx.lineTo(Math.cos(sa) * innerR * 0.64, Math.sin(sa) * innerR * 0.64);
    ctx.stroke();
  }

  // Center axle hub
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = highlight ? "#fef08a" : "#d97706";
  ctx.fill();
  ctx.lineWidth = lw * 0.7;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "#29183b";
  ctx.fill();

  ctx.restore();
}

export function hasPuppetChampion(id) {
  return id === "kaelis-gearhart";
}

export function hasPuppetBoss(id) {
  return id === "king-chomper";
}

// ==================== PUPPET #1: KAELIS GEARHART ====================
// Articulated golden-brass & teal clockwork automaton:
// - Interlocking spinning gear-crown behind head
// - Independent bobbing head with blinking cyan eyes + gaze tracking + expressive smile
// - Breathing riveted torso with pulsing cyan 5-point star chest core
// - Planted shifting brass-and-teal boots
// - Left arm fidgeting with a mini cog
// - Right shoulder + forearm + chunky brass-and-teal wrench (autonomous idle swing + full overhead wind-up & whip throw!)
export function drawPuppetKaelis(ctx, opts = {}) {
  const {
    x = 0,
    y = 0,
    size = 80,
    t = 0,
    phase = 0,
    facing = 1,
    state = "idle",
    throwT = 0,
    aimAngle = 0,
  } = opts;

  const frozen = state === "frozen";
  const throwing = state === "throw" && !frozen;
  const u = size / 100; // normalized unit: 100u = full sprite height
  const lw = Math.max(1.35 / Math.max(0.4, u), 2.05);

  const animT = frozen ? 0 : t;
  const breath = frozen ? 0 : Math.sin(animT * 3.1 + phase);
  const weightShift = frozen ? 0 : Math.sin(animT * 1.55 + phase * 1.37);

  // Throw kinematics (0..0.28 wind-up pullback, 0.28..0.58 rapid forward whip, 0.58..1.0 settle)
  let torsoRot = weightShift * 0.045;
  let torsoY = -28 - Math.max(0, breath) * 1.6;
  let torsoX = weightShift * 1.8;
  let headRot = -weightShift * 0.055 + (frozen ? 0 : Math.sin(animT * 1.55 + phase * 1.37 - 0.55) * 0.065);
  let headBob = frozen ? 0 : -Math.sin(animT * 3.1 + phase - 0.45) * 1.5;
  let rShoulderRot = -0.32 + (frozen ? 0 : Math.sin(animT * 3.6 + phase) * 0.34);
  let rElbowRot = -0.22 + (frozen ? 0 : Math.sin(animT * 3.6 + phase - 0.65) * 0.42);
  let wrenchFlick = frozen ? 0 : Math.sin(animT * 3.6 + phase - 1.15) * 0.26;
  let lShoulderRot = 0.26 + (frozen ? 0 : Math.sin(animT * 2.7 + phase + 1.2) * 0.16);
  let lElbowRot = 0.22 + (frozen ? 0 : Math.cos(animT * 2.7 + phase) * 0.12);
  let eyeSquint = 0;
  let mouthOpen = 0.35 + (frozen ? 0 : (breath * 0.5 + 0.5) * 0.15);

  if (throwing) {
    const tt = clamp(throwT, 0, 1);
    if (tt < 0.28) {
      const k = easeSmooth(tt / 0.28);
      torsoRot = -0.24 * k;
      torsoX = -3.8 * k;
      torsoY = -28 + 1.8 * k;
      headRot = -0.14 * k;
      rShoulderRot = -0.32 - 1.55 * k; // wind high behind head
      rElbowRot = -0.22 - 0.68 * k;
      wrenchFlick = -0.45 * k;
      lShoulderRot = 0.26 + 0.65 * k;  // counter-balance forward
      lElbowRot = -0.25 * k;
      eyeSquint = 0.32 * k;
      mouthOpen = 0.72 * k + 0.28;
    } else if (tt < 0.58) {
      const k = easeSmooth((tt - 0.28) / 0.30);
      torsoRot = -0.24 + 0.52 * k;     // snap forward
      torsoX = -3.8 + 8.6 * k;
      torsoY = -26.2 - 2.6 * Math.sin(k * Math.PI);
      headRot = -0.14 + 0.28 * k;
      rShoulderRot = -1.87 + 3.05 * k; // rapid forward whip!
      rElbowRot = -0.90 + 1.35 * k;
      wrenchFlick = -0.45 + 1.25 * k;
      lShoulderRot = 0.91 - 1.15 * k;
      lElbowRot = -0.25 + 0.55 * k;
      eyeSquint = 0.32 * (1 - k * 0.4);
      mouthOpen = 0.95;
    } else {
      const k = (tt - 0.58) / 0.42;
      const damp = Math.cos(k * Math.PI * 1.1) * (1 - k);
      torsoRot = 0.28 * damp;
      torsoX = 4.8 * damp;
      headRot = 0.14 * damp;
      rShoulderRot = -0.32 + 1.50 * damp;
      rElbowRot = -0.22 + 0.67 * damp;
      wrenchFlick = 0.80 * damp;
      lShoulderRot = 0.26 - 0.50 * damp;
      eyeSquint = 0.18 * (1 - k);
      mouthOpen = 0.45 + 0.45 * (1 - k);
    }
  }

  // Gaze vector in local facing-right space
  let gazeX = frozen ? 0 : Math.sin(animT * 1.1 + phase * 2.1) * 1.3;
  let gazeY = frozen ? 0 : Math.cos(animT * 0.85 + phase) * 0.6;
  if (throwing || Math.abs(aimAngle) > 0.001) {
    const localAx = Math.cos(aimAngle) * facing;
    const localAy = Math.sin(aimAngle);
    const blend = throwing ? 1.0 : 0.45;
    gazeX = gazeX * (1 - blend) + clamp(localAx, -1, 1) * 2.2 * blend;
    gazeY = gazeY * (1 - blend) + clamp(localAy, -1, 1) * 1.5 * blend;
  }

  const blink = frozen ? 0 : blinkAmount(animT, phase, 3.45);
  const gearRot = frozen ? 0.3 : animT * 1.15 + phase;
  const corePulse = frozen ? 0.5 : 0.5 + 0.5 * Math.sin(animT * 4.4 + phase);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * u, u);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // --- 1. PLANTED BOOTS & ARTICULATED LEGS ---
  const drawLeg = (hipX, footX, isFront) => {
    const hipY = torsoY + 14;
    const footY = -1.5;
    const kneeX = (hipX + footX) * 0.5 + (isFront ? 1.4 : -1.2) + weightShift * 0.9;
    const kneeY = (hipY + footY) * 0.5 - 1.5;

    // Upper thigh
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9.4 + lw;
    ctx.beginPath();
    ctx.moveTo(hipX + torsoX * 0.55, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    ctx.moveTo(hipX + torsoX * 0.55, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    // Shin (teal band)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9.8 + lw;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, footY - 4.5);
    ctx.stroke();

    ctx.strokeStyle = "#0d9488";
    ctx.lineWidth = 8.6;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, footY - 4.5);
    ctx.stroke();

    // Riveted brass knee cap
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = "#fbbf24";
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Chunky brass boot (planted flat on pedestal)
    ctx.save();
    ctx.translate(footX, footY);
    const bootG = ctx.createLinearGradient(-8, -9, 8, 1);
    bootG.addColorStop(0, "#fde68a");
    bootG.addColorStop(0.5, "#f59e0b");
    bootG.addColorStop(1, "#92400e");
    ctx.beginPath();
    ctx.moveTo(-7.5, -1);
    ctx.quadraticCurveTo(-7.5, -9.5, 0, -9.5);
    ctx.quadraticCurveTo(9.5, -9.5, 9.5, -1.5);
    ctx.quadraticCurveTo(9.5, 1.5, 5.5, 1.5);
    ctx.lineTo(-5.5, 1.5);
    ctx.quadraticCurveTo(-7.5, 1.5, -7.5, -1);
    ctx.closePath();
    ctx.fillStyle = bootG;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Boot toe highlight
    ctx.fillStyle = "rgba(255, 251, 235, 0.55)";
    ctx.beginPath();
    ctx.ellipse(2.8, -5.6, 3.1, 1.5, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawLeg(-10.5, -13.5, false);
  drawLeg(10.5, 13.5, true);

  // --- 2. UPPER BODY ROOT (Torso + Head + Arms) ---
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoRot);

  // --- 2a. BACK LEFT ARM (fidgeting with mini cog) ---
  ctx.save();
  ctx.translate(-17, -4);
  ctx.rotate(lShoulderRot);

  // Shoulder gear pauldron
  drawGear(ctx, 0, 0, 7.6, 5.8, 8, -gearRot * 1.2, lw * 0.75, false);

  // Upper arm + teal cuff
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.4 + lw;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(-7, 11);
  ctx.stroke();
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 7.4;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(-7, 11);
  ctx.stroke();

  // Forearm & hand
  ctx.translate(-7, 11);
  ctx.rotate(lElbowRot);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.4 + lw;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-4, 10);
  ctx.stroke();
  ctx.strokeStyle = "#0d9488";
  ctx.lineWidth = 7.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-4, 10);
  ctx.stroke();

  // Brass fist
  ctx.beginPath();
  ctx.arc(-4.5, 11.5, 5.6, 0, Math.PI * 2);
  ctx.fillStyle = "#f59e0b";
  ctx.fill();
  ctx.lineWidth = lw * 0.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Cute mini spinning brass cog held by left hand
  drawGear(ctx, -10.5, 11.5, 6.2, 4.4, 6, gearRot * 2.1, lw * 0.65, true);
  ctx.restore();

  // --- 2b. RIVETED BRASS & TEAL TORSO ---
  const torsoScaleX = 1 - breath * 0.025;
  const torsoScaleY = 1 + breath * 0.032;
  ctx.save();
  ctx.scale(torsoScaleX, torsoScaleY);

  // Main barrel body
  const bodyG = ctx.createRadialGradient(-6, -8, 4, 0, 0, 26);
  bodyG.addColorStop(0, "#fef08a");
  bodyG.addColorStop(0.45, "#f59e0b");
  bodyG.addColorStop(0.85, "#b45309");
  bodyG.addColorStop(1, "#78350f");
  ctx.beginPath();
  ctx.ellipse(0, 2, 20.5, 18.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Teal side armor plates
  ctx.fillStyle = "#0f766e";
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.7;
  ctx.beginPath();
  ctx.ellipse(-14.2, 3, 5.2, 10.5, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(14.2, 3, 5.2, 10.5, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Belt & brass rivets
  ctx.fillStyle = "#92400e";
  roundRectPath(ctx, -16, 13.5, 32, 5.2, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fde68a";
  for (const rx of [-11, -5.5, 0, 5.5, 11]) {
    ctx.beginPath();
    ctx.arc(rx, 16.1, 1.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Circular brass bezel for the glowing cyan 5-point star chest core
  ctx.beginPath();
  ctx.arc(0, 1.5, 11.4, 0, Math.PI * 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  ctx.lineWidth = lw * 0.85;
  ctx.strokeStyle = INK;
  ctx.stroke();

  const coreG = ctx.createRadialGradient(0, 1.5, 1, 0, 1.5, 9.4);
  coreG.addColorStop(0, "#ffffff");
  coreG.addColorStop(0.35, "#67e8f9");
  coreG.addColorStop(0.8, "#0284c7");
  coreG.addColorStop(1, "#0c4a6e");
  ctx.beginPath();
  ctx.arc(0, 1.5, 9.1, 0, Math.PI * 2);
  ctx.fillStyle = coreG;
  ctx.fill();
  ctx.stroke();

  // Pulsing 5-point cyan star inside chest core
  ctx.save();
  ctx.translate(0, 1.5);
  const starScale = 0.94 + corePulse * 0.12;
  ctx.scale(starScale, starScale);
  drawStar5(ctx, 0, 0, 7.2, 3.1);
  ctx.fillStyle = "#e0f2fe";
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 6 + corePulse * 6;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
  ctx.restore(); // end torso scale

  // --- 2c. ARTICULATED HEAD + SPINNING GEAR-CROWN + BLINKING EYES ---
  ctx.save();
  ctx.translate(0, -18 + headBob);
  ctx.rotate(headRot);

  // Interlocking spinning clockwork gears behind her head (matching her iconic silhouette!)
  drawGear(ctx, -15, -24, 13.5, 10.2, 10, gearRot, lw * 0.85, true);
  drawGear(ctx, 13.5, -23, 10.8, 8.0, 9, -gearRot * 1.25 + 0.3, lw * 0.8, true);
  drawGear(ctx, 21, -11, 8.0, 5.9, 8, gearRot * 1.65, lw * 0.75, false);

  // Side teal ear-pods with brass ring centers
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 22.5, -6);
    roundRectPath(ctx, -3.8, -6.5, 7.6, 13, 3.5);
    ctx.fillStyle = "#0d9488";
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side * 1.2, 0, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = "#fbbf24";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Round golden-brass helmet head
  const headG = ctx.createRadialGradient(-7, -18, 3, 0, -7, 25);
  headG.addColorStop(0, "#fef9c3");
  headG.addColorStop(0.42, "#fbbf24");
  headG.addColorStop(0.84, "#d97706");
  headG.addColorStop(1, "#92400e");
  ctx.beginPath();
  ctx.ellipse(0, -7.5, 22, 19.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Top teal stripe & brass forehead plate
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -7.5, 21.2, 18.7, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = "#0d9488";
  ctx.fillRect(-16, -28, 32, 6.2);
  ctx.fillStyle = "#fbbf24";
  roundRectPath(ctx, -4.5, -28, 9, 8.2, 2);
  ctx.fill();
  ctx.lineWidth = lw * 0.7;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = "#92400e";
  ctx.beginPath();
  ctx.arc(0, -23.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Re-stroke head outline cleanly over clipped stripe
  ctx.beginPath();
  ctx.ellipse(0, -7.5, 22, 19.5, 0, 0, Math.PI * 2);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Cheek rivets
  ctx.fillStyle = "#78350f";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 16.5, -1, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive glowing cyan eyes (with real blink + gaze tracking!)
  const drawEye = (ex) => {
    const ey = -8.5;
    const er = 7.4;
    // Outer teal-brass socket ring
    ctx.beginPath();
    ctx.arc(ex, ey, er + 1.4, 0, Math.PI * 2);
    ctx.fillStyle = "#0f766e";
    ctx.fill();
    ctx.lineWidth = lw * 0.75;
    ctx.strokeStyle = INK;
    ctx.stroke();

    const openFactor = clamp(1 - blink - eyeSquint * 0.45, 0.06, 1);
    if (openFactor < 0.16) {
      // Closed happy/blinking curved eyelid line
      ctx.beginPath();
      ctx.arc(ex, ey + 1.5, er * 0.72, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineWidth = lw * 1.05;
      ctx.strokeStyle = INK;
      ctx.stroke();
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * openFactor, 0, 0, Math.PI * 2);
    ctx.clip();

    // Glowing cyan iris
    const eg = ctx.createRadialGradient(ex + gazeX * 0.5, ey + gazeY * 0.5, 1, ex, ey, er);
    eg.addColorStop(0, "#cffafe");
    eg.addColorStop(0.55, "#22d3ee");
    eg.addColorStop(1, "#0369a1");
    ctx.fillStyle = eg;
    ctx.fillRect(ex - er - 1, ey - er - 1, (er + 1) * 2, (er + 1) * 2);

    // Dark blue pupil tracking gaze
    ctx.beginPath();
    ctx.arc(ex + gazeX, ey + gazeY, er * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = "#082f49";
    ctx.fill();

    // Crisp double white cartoon specular highlights
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(ex + gazeX - 2.0, ey + gazeY - 2.1, 2.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + gazeX + 2.1, ey + gazeY + 1.8, 1.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Eye outline
    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * openFactor, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Cute dark arched eyebrow
    ctx.beginPath();
    const browTilt = throwing ? (ex < 0 ? 0.25 : -0.25) : 0;
    ctx.save();
    ctx.translate(ex, ey - er - 2.2);
    ctx.rotate(browTilt);
    ctx.moveTo(-4.4, 0.8);
    ctx.quadraticCurveTo(0, -1.8, 4.4, 0.8);
    ctx.lineWidth = lw * 0.95;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  };

  drawEye(-8.8);
  drawEye(8.8);

  // Cheerful smiling cartoon mouth with pink tongue
  const mw = 8.4 + mouthOpen * 2.2;
  const mh = 4.2 + mouthOpen * 4.4;
  ctx.save();
  ctx.translate(0, 1.2);
  ctx.beginPath();
  ctx.moveTo(-mw, 0);
  ctx.quadraticCurveTo(0, 1.2, mw, 0);
  ctx.quadraticCurveTo(mw * 0.82, mh * 1.15, 0, mh * 1.15);
  ctx.quadraticCurveTo(-mw * 0.82, mh * 1.15, -mw, 0);
  ctx.closePath();
  ctx.fillStyle = "#450a0a";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(0, mh * 0.95, mw * 0.62, mh * 0.55, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#fb7185";
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = lw * 0.85;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();

  ctx.restore(); // end head

  // --- 2d. FRONT RIGHT ARM + CHUNKY BRASS-AND-TEAL WRENCH (autonomous swing + full throw whip!) ---
  ctx.save();
  ctx.translate(18, -4.5);
  ctx.rotate(rShoulderRot);

  // Shoulder gear pauldron
  drawGear(ctx, 0, 0, 8.2, 6.2, 8, gearRot * 1.35, lw * 0.8, true);

  // Upper arm
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.6 + lw;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(10, 8);
  ctx.stroke();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(10, 8);
  ctx.stroke();

  // Elbow + Forearm + Wrench
  ctx.translate(10, 8);
  ctx.rotate(rElbowRot);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.8 + lw;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, -5);
  ctx.stroke();
  ctx.strokeStyle = "#0d9488";
  ctx.lineWidth = 7.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, -5);
  ctx.stroke();

  // Wrist pivot -> Oversized brass-and-teal wrench!
  ctx.translate(10.5, -5.5);
  ctx.rotate(-0.35 + wrenchFlick);

  // Wrench handle & open C-jaw
  const wrG = ctx.createLinearGradient(-5, -24, 9, 10);
  wrG.addColorStop(0, "#fef08a");
  wrG.addColorStop(0.5, "#f59e0b");
  wrG.addColorStop(1, "#b45309");

  ctx.beginPath();
  // Bottom handle loop
  ctx.moveTo(-3.4, 10);
  ctx.lineTo(-3.8, -12);
  // Open wrench jaw (left prong -> U notch -> right prong)
  ctx.quadraticCurveTo(-11.5, -16, -9.2, -25.5);
  ctx.lineTo(-4.8, -28.2);
  ctx.lineTo(-3.8, -20.5);
  ctx.quadraticCurveTo(0, -18.2, 3.8, -20.5);
  ctx.lineTo(4.8, -28.2);
  ctx.lineTo(9.2, -25.5);
  ctx.quadraticCurveTo(11.5, -16, 3.8, -12);
  ctx.lineTo(3.4, 10);
  ctx.arc(0, 10, 3.6, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = wrG;
  ctx.fill();
  ctx.lineWidth = lw * 0.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Teal inlaid stripe on wrench handle
  roundRectPath(ctx, -1.6, -10.5, 3.2, 16, 1.4);
  ctx.fillStyle = "#14b8a6";
  ctx.fill();

  // Wrench rivet & bottom hole
  ctx.beginPath();
  ctx.arc(0, -14.5, 1.9, 0, Math.PI * 2);
  ctx.fillStyle = "#fde68a";
  ctx.fill();
  ctx.lineWidth = lw * 0.55;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 10, 1.6, 0, Math.PI * 2);
  ctx.fillStyle = "#29183b";
  ctx.fill();

  // Chunky brass fist gripping the wrench handle
  ctx.beginPath();
  ctx.arc(0, 0.5, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  ctx.lineWidth = lw * 0.9;
  ctx.strokeStyle = INK;
  ctx.stroke();
  // Knuckle lines
  ctx.strokeStyle = "#92400e";
  ctx.lineWidth = lw * 0.55;
  ctx.beginPath();
  ctx.moveTo(-3.2, -1.5); ctx.lineTo(3.2, -1.5);
  ctx.moveTo(-3.2, 1.5);  ctx.lineTo(3.2, 1.5);
  ctx.stroke();

  ctx.restore(); // end front right arm
  ctx.restore(); // end upper body root
  ctx.restore(); // end puppet Kaelis
}

// ==================== PUPPET #2: KING CHOMPER ====================
// Articulated purple-and-gold lava dragon boss:
// - Wagging scaly purple tail with golden spines
// - Alternating heavy stomping legs (march) or grounded weight-shift (idle)
// - Chunky purple torso with pulsing cracked molten-orange lava belly
// - Two independent muscular arms with golden pauldrons, riveted bracers & claws (swinging / flexing / raised overhead for roar & Meteor Stomp!)
// - Golden spiked crown, curved horns, blinking fierce yellow-amber eyes, and HINGED LOWER JAW filled with glowing molten fire & chunky white teeth!
export function drawPuppetKingChomper(ctx, opts = {}) {
  const {
    x = 0,
    y = 0,
    size = 120,
    t = 0,
    phase = 0,
    facing = 1,
    state = "idle",
    castProgress = 0,
    hitFlash = 0,
  } = opts;

  const frozen = state === "frozen";
  const marching = state === "march" && !frozen;
  const casting = (state === "cast" || state === "roar") && !frozen;
  const u = size / 100;
  const lw = Math.max(1.4 / Math.max(0.4, u), 2.05);

  const animT = frozen ? 0 : t;
  const breath = frozen ? 0 : Math.sin(animT * 2.7 + phase);
  const lavaPulse = frozen ? 0.5 : 0.5 + 0.5 * Math.sin(animT * 4.8 + phase);

  // Idle periodic playful fiery roar every ~4.6s on Home Screen!
  let roarAmt = 0;
  if (state === "idle" && !frozen) {
    const roarPeriod = 4.6;
    const rc = ((animT + phase * 0.7) % roarPeriod + roarPeriod) % roarPeriod;
    if (rc > 2.85 && rc < 4.15) {
      const rp = (rc - 2.85) / 1.30;
      if (rp < 0.22) roarAmt = easeSmooth(rp / 0.22);
      else if (rp < 0.74) roarAmt = 1.0 - 0.08 * Math.sin((rp - 0.22) * 28);
      else roarAmt = 1.0 - easeSmooth((rp - 0.74) / 0.26);
    }
  } else if (casting) {
    roarAmt = 0.85 + 0.15 * Math.sin(animT * 14);
  }

  // Kinematics per state
  let bodyY = -33 - breath * 1.8;
  let bodyRot = frozen ? 0 : Math.sin(animT * 1.4 + phase) * 0.04;
  let bodySX = 1 - breath * 0.032;
  let bodySY = 1 + breath * 0.036;
  let tailWag = frozen ? 0 : Math.sin(animT * 3.4 + phase) * 0.24;
  let headTilt = -roarAmt * 0.18 + (frozen ? 0 : Math.sin(animT * 1.4 + phase - 0.5) * 0.04);
  let jawOpen = 0.22 + (frozen ? 0 : (breath * 0.5 + 0.5) * 0.12) + roarAmt * 0.78;
  let lLegLift = 0, rLegLift = 0, lLegSwing = 0, rLegSwing = 0;
  // Right arm (+x, side=+1): negative rotation lifts UP-RIGHT; Left arm (-x, side=-1): positive rotation lifts UP-LEFT
  let backArmRot = -0.18 + (frozen ? 0 : Math.sin(animT * 2.7 + phase) * 0.18) - roarAmt * 1.65;
  let frontArmRot = 0.18 + (frozen ? 0 : Math.sin(animT * 2.7 + phase + 0.9) * 0.20) + roarAmt * 1.65;

  if (marching) {
    const stepT = animT * 4.8 + phase;
    const s = Math.sin(stepT);
    const stepAbs = Math.abs(s);
    lLegLift = Math.max(0, s) * 8.5;
    rLegLift = Math.max(0, -s) * 8.5;
    lLegSwing = s * 5.2;
    rLegSwing = -s * 5.2;
    // Heavy stomp bounce & footfall squash
    const land = 1 - stepAbs;
    bodyY = -33 - stepAbs * 4.2 + land * 1.8;
    bodySX = 1 + land * 0.055;
    bodySY = 1 - land * 0.05;
    bodyRot = s * 0.065;
    tailWag = Math.sin(stepT + 0.6) * 0.34;
    backArmRot = -s * 0.42 + 0.18;
    frontArmRot = s * 0.42 - 0.18;
    jawOpen = 0.28 + stepAbs * 0.16;
  } else if (casting) {
    // Meteor Stomp telegraph: crouch & heave arms high overhead, jaw wide open!
    const cp = clamp(castProgress, 0, 1);
    const heave = Math.sin(Math.min(1, cp * 1.35) * Math.PI * 0.5);
    bodyY = -33 - heave * 4.5 + Math.sin(animT * 18) * 0.9;
    bodySX = 1 + 0.04 * Math.sin(animT * 14);
    bodySY = 1 - 0.03 * Math.sin(animT * 14);
    backArmRot = -1.75 - 0.18 * Math.sin(animT * 12);
    frontArmRot = 1.75 + 0.18 * Math.sin(animT * 12);
    tailWag = Math.sin(animT * 9) * 0.35;
  }

  // Hit recoil squish
  const hf = clamp(hitFlash, 0, 1);
  if (hf > 0) {
    bodySX *= 1 + 0.12 * hf;
    bodySY *= 1 - 0.10 * hf;
  }

  const blink = frozen || roarAmt > 0.4 ? 0 : blinkAmount(animT, phase + 0.8, 3.85);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * u, u);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // --- 1. ARTICULATED SCALY PURPLE TAIL WITH GOLDEN SPINES ---
  ctx.save();
  ctx.translate(-22, bodyY + 18);
  ctx.rotate(tailWag);
  const tailG = ctx.createLinearGradient(-26, -6, 4, 8);
  tailG.addColorStop(0, "#4c1d95");
  tailG.addColorStop(0.55, "#7c3aed");
  tailG.addColorStop(1, "#5b21b6");
  ctx.beginPath();
  ctx.moveTo(2, -7);
  ctx.quadraticCurveTo(-14, -6, -24, -13);
  ctx.quadraticCurveTo(-28, -9, -22, 1);
  ctx.quadraticCurveTo(-12, 9, 4, 7);
  ctx.closePath();
  ctx.fillStyle = tailG;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Golden tail spikes
  ctx.fillStyle = "#f59e0b";
  for (const [sx, sy, sr] of [[-10, -8.5, 3.0], [-16.5, -10.5, 2.7], [-22, -13, 2.2]]) {
    ctx.beginPath();
    ctx.moveTo(sx - sr, sy + 2.2);
    ctx.lineTo(sx - sr * 0.4, sy - sr * 1.4);
    ctx.lineTo(sx + sr * 0.9, sy + 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = lw * 0.65;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.restore();

  // --- 2. BACK (FAR) MUSCULAR ARM ---
  // side: +1 = right-side arm (extends down-right), -1 = left-side arm (extends down-left)
  const drawChomperArm = (ax, ay, rot, side, isFront) => {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot);

    // Muscular purple upper/forearm
    const armG = ctx.createLinearGradient(-8, -4, 14, 24);
    armG.addColorStop(0, isFront ? "#8b5cf6" : "#6d28d9");
    armG.addColorStop(1, "#4c1d95");
    ctx.beginPath();
    ctx.ellipse(side * 5, 11, 8.2, 13.5, -side * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = armG;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Golden shoulder pauldron
    const paulG = ctx.createLinearGradient(-10, -8, 10, 8);
    paulG.addColorStop(0, "#fef08a");
    paulG.addColorStop(0.5, "#f59e0b");
    paulG.addColorStop(1, "#92400e");
    ctx.beginPath();
    ctx.ellipse(side * 1.5, -1, 10.2, 7.6, -side * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = paulG;
    ctx.fill();
    ctx.lineWidth = lw * 0.9;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Golden riveted wrist bracer
    ctx.save();
    ctx.translate(side * 7.5, 15.5);
    ctx.rotate(-side * 0.25);
    roundRectPath(ctx, -7.2, -4.2, 14.4, 8.4, 3);
    ctx.fillStyle = paulG;
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(-3.5, 0, 1.3, 0, Math.PI * 2);
    ctx.arc(3.5, 0, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Clawed purple fist + 3 golden claws
    ctx.beginPath();
    ctx.arc(0, 7.8, 6.8, 0, Math.PI * 2);
    ctx.fillStyle = isFront ? "#7c3aed" : "#5b21b6";
    ctx.fill();
    ctx.lineWidth = lw * 0.9;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    for (const cx of [-4.2, 0, 4.2]) {
      ctx.beginPath();
      ctx.moveTo(cx - 2.0, 11.5);
      ctx.lineTo(cx, 17.5);
      ctx.lineTo(cx + 2.0, 11.5);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = lw * 0.65;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  };

  drawChomperArm(23, bodyY - 2, backArmRot, 1, false);

  // --- 3. ARTICULATED STOMPING LEGS ---
  const drawChomperLeg = (lx, swing, lift) => {
    ctx.save();
    ctx.translate(lx + swing, -lift);

    // Muscular purple thigh/foot
    const legG = ctx.createLinearGradient(-10, -18, 10, 2);
    legG.addColorStop(0, "#7c3aed");
    legG.addColorStop(1, "#3b0764");
    ctx.beginPath();
    ctx.moveTo(-9.5, -14);
    ctx.quadraticCurveTo(-11, -3, -9.5, 0);
    ctx.lineTo(10.5, 0);
    ctx.quadraticCurveTo(12, -5, 9.5, -14);
    ctx.closePath();
    ctx.fillStyle = legG;
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // 3 chunky golden toe claws
    ctx.fillStyle = "#fbbf24";
    for (const tx of [-5.2, 0.8, 6.6]) {
      ctx.beginPath();
      ctx.moveTo(tx - 2.6, -1);
      ctx.quadraticCurveTo(tx + 0.5, -6.5, tx + 3.2, -0.5);
      ctx.lineTo(tx + 1.8, 1.4);
      ctx.lineTo(tx - 2.4, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = lw * 0.7;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
  };

  drawChomperLeg(14, rLegSwing, rLegLift);
  drawChomperLeg(-14, lLegSwing, lLegLift);

  // --- 4. MAIN BODY + GOLDEN BACK SHELL + CRACKED LAVA BELLY ---
  ctx.save();
  ctx.translate(0, bodyY);
  ctx.rotate(bodyRot);
  ctx.scale(bodySX, bodySY);

  // Golden bumpy dragon back-plates (upper-left silhouette)
  const shellG = ctx.createLinearGradient(-34, -26, -10, 8);
  shellG.addColorStop(0, "#fde68a");
  shellG.addColorStop(0.5, "#d97706");
  shellG.addColorStop(1, "#78350f");
  for (const [bx, by, br] of [[-22, -20, 7.2], [-27, -11, 7.8], [-28, -1, 7.2], [-25, 8, 6.0]]) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = shellG;
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // Round chunky purple dragon body
  const bodyG = ctx.createRadialGradient(6, -10, 6, 0, 2, 34);
  bodyG.addColorStop(0, "#a855f7");
  bodyG.addColorStop(0.45, "#7c3aed");
  bodyG.addColorStop(0.85, "#4c1d95");
  bodyG.addColorStop(1, "#2e1065");
  ctx.beginPath();
  ctx.ellipse(0, 2, 30, 28, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyG;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Glowing cracked molten-orange lava belly (clipped to body!)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 2, 29.2, 27.2, 0, 0, Math.PI * 2);
  ctx.clip();

  const bellyG = ctx.createRadialGradient(6, 14, 3, 4, 15, 25);
  bellyG.addColorStop(0, "rgba(254, 240, 138, " + (0.78 + lavaPulse * 0.20) + ")");
  bellyG.addColorStop(0.42, "rgba(249, 115, 22, " + (0.72 + lavaPulse * 0.18) + ")");
  bellyG.addColorStop(0.8, "rgba(194, 65, 12, 0.35)");
  bellyG.addColorStop(1, "rgba(124, 45, 18, 0)");
  ctx.fillStyle = bellyG;
  ctx.beginPath();
  ctx.ellipse(5, 14, 25, 19, 0, 0, Math.PI * 2);
  ctx.fill();

  // Branching molten magma cracks across his belly
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 4.2 + lavaPulse * 1.1;
  const drawBellyCracks = () => {
    ctx.beginPath();
    ctx.moveTo(-14, 11); ctx.lineTo(-4, 16); ctx.lineTo(6, 13); ctx.lineTo(17, 18); ctx.lineTo(25, 12);
    ctx.moveTo(-4, 16);  ctx.lineTo(-8, 25);
    ctx.moveTo(6, 13);   ctx.lineTo(9, 24);
    ctx.moveTo(6, 13);   ctx.lineTo(12, 5);
    ctx.moveTo(-4, 16);  ctx.lineTo(-10, 4);
    ctx.stroke();
  };
  drawBellyCracks();
  ctx.strokeStyle = "#fef08a";
  ctx.lineWidth = 1.9 + lavaPulse * 0.8;
  drawBellyCracks();
  ctx.restore();

  // Re-stroke body outline cleanly
  ctx.beginPath();
  ctx.ellipse(0, 2, 30, 28, 0, 0, Math.PI * 2);
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // --- 5. HEAD + HORNS + GOLDEN CROWN + BLINKING EYES + HINGED LAVA JAW ---
  ctx.save();
  ctx.translate(4, -14);
  ctx.rotate(headTilt);

  // Curved golden horns (left & right)
  const hornG = ctx.createLinearGradient(0, -28, 0, -10);
  hornG.addColorStop(0, "#fef08a");
  hornG.addColorStop(0.55, "#f59e0b");
  hornG.addColorStop(1, "#92400e");
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 16, -18);
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.quadraticCurveTo(side * 10, 2, side * 9, -11);
    ctx.quadraticCurveTo(side * 2, -5, -side * 4, 1);
    ctx.closePath();
    ctx.fillStyle = hornG;
    ctx.fill();
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }

  // Golden spiked King's Crown with diamond studs
  ctx.save();
  ctx.translate(0, -22);
  const crownG = ctx.createLinearGradient(-12, -16, 12, 2);
  crownG.addColorStop(0, "#fef9c3");
  crownG.addColorStop(0.45, "#fbbf24");
  crownG.addColorStop(1, "#b45309");
  ctx.beginPath();
  ctx.moveTo(-11.5, 2);
  ctx.lineTo(-14, -11);
  ctx.lineTo(-6.5, -5);
  ctx.lineTo(0, -16.5);
  ctx.lineTo(6.5, -5);
  ctx.lineTo(14, -11);
  ctx.lineTo(11.5, 2);
  ctx.closePath();
  ctx.fillStyle = crownG;
  ctx.fill();
  ctx.lineWidth = lw * 0.9;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Crown diamond jewels
  ctx.fillStyle = "#fde047";
  for (const [jx, jy, js] of [[0, -4.5, 3.2], [-7.5, -2.5, 2.0], [7.5, -2.5, 2.0]]) {
    ctx.beginPath();
    ctx.moveTo(jx, jy - js);
    ctx.lineTo(jx + js * 0.72, jy);
    ctx.lineTo(jx, jy + js);
    ctx.lineTo(jx - js * 0.72, jy);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = lw * 0.55;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  ctx.restore();

  // Upper head dome
  const headG = ctx.createRadialGradient(4, -15, 3, 0, -8, 22);
  headG.addColorStop(0, "#c084fc");
  headG.addColorStop(0.5, "#7c3aed");
  headG.addColorStop(1, "#4c1d95");
  ctx.beginPath();
  ctx.ellipse(0, -10, 21, 14.5, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(21, -2);
  ctx.quadraticCurveTo(0, 2, -21, -2);
  ctx.closePath();
  ctx.fillStyle = headG;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // --- HINGED LOWER JAW + GLOWING MOLTEN MOUTH ---
  const jawDrop = 6.5 + jawOpen * 13.5; // opens wide during roar & Meteor Stomp!
  ctx.save();
  // Mouth cavity (glowing molten lava inside!)
  const mouthG = ctx.createRadialGradient(2, jawDrop * 0.55, 2, 2, jawDrop * 0.4, 20);
  mouthG.addColorStop(0, "#fef08a");
  mouthG.addColorStop(0.45, "#f97316");
  mouthG.addColorStop(0.85, "#9a3412");
  mouthG.addColorStop(1, "#450a0a");

  ctx.beginPath();
  ctx.moveTo(-19.5, -2.5);
  ctx.quadraticCurveTo(0, -5.5, 19.5, -2.5);
  ctx.quadraticCurveTo(20.5, jawDrop + 4, 13.5, jawDrop + 5.5);
  ctx.lineTo(-13.5, jawDrop + 5.5);
  ctx.quadraticCurveTo(-20.5, jawDrop + 4, -19.5, -2.5);
  ctx.closePath();
  ctx.fillStyle = mouthG;
  ctx.fill();

  // Animated lava tongue & roar flames inside mouth
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(2, jawDrop + 1.5, 12.5, 6.2 + roarAmt * 2.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#fb923c";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(2, jawDrop + 2.2, 8.2, 3.6 + roarAmt * 1.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#fef08a";
  ctx.fill();

  // Extra flickering flame tongues when roaring or casting Meteor Stomp!
  if (roarAmt > 0.25) {
    ctx.fillStyle = "rgba(254, 240, 138, " + (0.65 * roarAmt) + ")";
    for (let i = -2; i <= 2; i++) {
      const fx = i * 6 + Math.sin(animT * 14 + i) * 1.5;
      const fh = (5 + (i % 2 === 0 ? 4 : 2)) * roarAmt;
      ctx.beginPath();
      ctx.moveTo(fx - 2.6, jawDrop + 1);
      ctx.quadraticCurveTo(fx, jawDrop - fh, fx + 2.6, jawDrop + 1);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // Purple outer lower jaw lip (hinged!)
  ctx.beginPath();
  ctx.moveTo(-20.5, -2);
  ctx.quadraticCurveTo(-21.5, jawDrop + 5.5, -13.5, jawDrop + 7.5);
  ctx.lineTo(13.5, jawDrop + 7.5);
  ctx.quadraticCurveTo(21.5, jawDrop + 5.5, 20.5, -2);
  ctx.lineWidth = lw * 1.25;
  ctx.strokeStyle = "#6d28d9";
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Chunky white UPPER teeth (bigger corner fangs!)
  const drawTooth = (tx, ty, w, h, dirY) => {
    ctx.beginPath();
    ctx.moveTo(tx - w * 0.5, ty);
    ctx.lineTo(tx - w * 0.35, ty + dirY * h);
    ctx.quadraticCurveTo(tx, ty + dirY * (h + 1.4), tx + w * 0.35, ty + dirY * h);
    ctx.lineTo(tx + w * 0.5, ty);
    ctx.closePath();
    ctx.fillStyle = "#fffbeb";
    ctx.fill();
    ctx.lineWidth = lw * 0.65;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  drawTooth(-14.2, -3.5, 4.4, 7.0, 1);
  drawTooth(-8.4,  -4.0, 4.4, 4.8, 1);
  drawTooth(-2.8,  -4.2, 4.4, 4.6, 1);
  drawTooth(2.8,   -4.2, 4.4, 4.6, 1);
  drawTooth(8.4,   -4.0, 4.4, 4.8, 1);
  drawTooth(14.2,  -3.5, 4.4, 7.0, 1);

  // Chunky white LOWER teeth riding on the hinged lower jaw!
  const ly = jawDrop + 4.8;
  drawTooth(-13.2, ly, 4.4, 6.2, -1);
  drawTooth(-7.6,  ly + 0.5, 4.2, 4.2, -1);
  drawTooth(-2.2,  ly + 0.7, 4.2, 4.0, -1);
  drawTooth(3.2,   ly + 0.7, 4.2, 4.0, -1);
  drawTooth(8.6,   ly + 0.5, 4.2, 4.2, -1);
  drawTooth(13.8,  ly, 4.4, 6.2, -1);
  ctx.restore();

  // Fierce cartoon eyes (white sclera + glowing amber iris + dark pupil + blink!)
  const drawDragonEye = (ex, side) => {
    const ey = -11.5;
    const er = 6.2;
    const openF = clamp(1 - blink, 0.08, 1);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * openF, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fffbeb";
    ctx.fill();
    ctx.clip();

    if (openF > 0.16) {
      // Amber-orange iris
      ctx.beginPath();
      ctx.arc(ex + 1.0, ey + 0.6, er * 0.64, 0, Math.PI * 2);
      ctx.fillStyle = roarAmt > 0.4 ? "#f97316" : "#d97706";
      ctx.fill();

      // Dark pupil
      ctx.beginPath();
      ctx.arc(ex + 1.3, ey + 0.6, er * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#1c1917";
      ctx.fill();

      // Crisp white specular highlight
      ctx.beginPath();
      ctx.arc(ex - 0.8, ey - 1.4, 1.75, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(ex, ey, er, er * openF, 0, 0, Math.PI * 2);
    ctx.lineWidth = lw * 0.85;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Heavy furrowed purple brow ridge
    ctx.beginPath();
    ctx.moveTo(ex - side * 7.2, ey - 5.5 - roarAmt * 1.2);
    ctx.quadraticCurveTo(ex, ey - 7.0, ex + side * 6.5, ey - 2.2);
    ctx.lineWidth = lw * 1.45;
    ctx.strokeStyle = "#5b21b6";
    ctx.stroke();
    ctx.lineWidth = lw * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  drawDragonEye(-7.2, -1);
  drawDragonEye(9.6, 1);

  // Cute little snout nostrils
  ctx.fillStyle = "#2e1065";
  ctx.beginPath();
  ctx.ellipse(-0.5, -7.2, 1.4, 1.0, -0.2, 0, Math.PI * 2);
  ctx.ellipse(3.8, -7.2, 1.4, 1.0, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore(); // end head

  // --- 6. FRONT (NEAR) MUSCULAR ARM ---
  drawChomperArm(-23, -2, frontArmRot, -1, true);

  // Brief crisp hit-flash glow in battle (safe on shared arena canvas)
  if (hf > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(255, 245, 235, " + (hf * 0.42) + ")";
    ctx.beginPath();
    ctx.ellipse(0, -2, 31, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore(); // end main body
  ctx.restore(); // end puppet King Chomper
}
