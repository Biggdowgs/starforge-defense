// Starforge Defense v0.5.9 — Live 2.5D portrait spring physics
// Zero-dependency 60fps spring controller for the Home Hero Showcase and the
// Character Modal 2.5D stage. Phone tilt (deviceorientation) + motion
// (devicemotion) + pointer tap/drag all feed impulses into coupled damped
// harmonic springs, so the portrait tilts in 3D and jiggles/bounces elastically.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Device motion (shared by every stage)
// ---------------------------------------------------------------------------
const motion = {
  attached: false,
  asked: false,
  granted: false,
  baseGamma: null,
  baseBeta: null,
  lastGamma: null,
  lastBeta: null,
  lastAccel: null,
  tiltX: 0, // target card rotateX from phone tilt (deg)
  tiltY: 0, // target card rotateY from phone tilt (deg)
  lastEventAt: 0,
  listeners: new Set(),
};

function needsIOSPermission() {
  try {
    return typeof window.DeviceOrientationEvent !== "undefined" &&
      typeof window.DeviceOrientationEvent.requestPermission === "function";
  } catch (e) {
    return false;
  }
}

function onOrientation(ev) {
  if (ev.gamma == null || ev.beta == null) return;
  const g = ev.gamma;
  const b = ev.beta;
  motion.lastEventAt = performance.now();
  if (motion.baseGamma == null) {
    motion.baseGamma = g;
    motion.baseBeta = b;
    motion.lastGamma = g;
    motion.lastBeta = b;
    return;
  }
  // Very slow re-centering so a new resting grip gradually becomes "neutral".
  motion.baseGamma += (g - motion.baseGamma) * 0.0015;
  motion.baseBeta += (b - motion.baseBeta) * 0.0015;
  let dg = g - motion.baseGamma;
  let db = b - motion.baseBeta;
  // Wrap-around guard (gamma is -90..90, beta -180..180)
  if (dg > 180) dg -= 360; else if (dg < -180) dg += 360;
  if (db > 180) db -= 360; else if (db < -180) db += 360;
  motion.tiltY = clamp(dg * 0.55, -16, 16);
  motion.tiltX = clamp(-db * 0.45, -13, 13);

  const dGamma = g - motion.lastGamma;
  const dBeta = b - motion.lastBeta;
  motion.lastGamma = g;
  motion.lastBeta = b;
  if (Math.abs(dGamma) > 90 || Math.abs(dBeta) > 90) return; // wrap jump
  // Tilt velocity -> spring impulses (lateral sway + vertical bounce)
  const ix = clamp(dGamma * 0.55, -7, 7);
  const iy = clamp(dBeta * 0.45, -7, 7);
  if (Math.abs(ix) > 0.02 || Math.abs(iy) > 0.02) {
    for (const s of motion.listeners) s.impulse(ix, iy * 0.6, iy);
  }
}

function onMotion(ev) {
  let a = ev.acceleration;
  const hasLinear = a && (a.x != null || a.y != null || a.z != null) &&
    !(a.x === 0 && a.y === 0 && a.z === 0 && !ev.accelerationIncludingGravity);
  let ax, ay, az;
  if (hasLinear) {
    ax = a.x || 0; ay = a.y || 0; az = a.z || 0;
  } else if (ev.accelerationIncludingGravity) {
    const g = ev.accelerationIncludingGravity;
    ax = g.x || 0; ay = g.y || 0; az = g.z || 0;
    if (motion.lastAccel) {
      const p = motion.lastAccel;
      motion.lastAccel = { x: ax, y: ay, z: az };
      ax -= p.x; ay -= p.y; az -= p.z;
      // gravity-delta is small; amplify
      ax *= 1.6; ay *= 1.6; az *= 1.6;
    } else {
      motion.lastAccel = { x: ax, y: ay, z: az };
      return;
    }
  } else {
    return;
  }
  const mag = Math.hypot(ax, ay, az);
  if (mag < 0.35) return; // ignore sensor noise
  const ix = clamp(ax * 0.9, -8, 8);
  const iy = clamp(-ay * 0.9 + az * 0.35, -8, 8);
  for (const s of motion.listeners) s.impulse(ix, iy, iy * 0.8);
}

function attachMotionListeners() {
  if (motion.attached) return;
  motion.attached = true;
  window.addEventListener("deviceorientation", onOrientation, { passive: true });
  window.addEventListener("devicemotion", onMotion, { passive: true });
}

/** Ask for iOS motion permission (must be called from a user gesture). */
export async function requestMotionAccess() {
  if (motion.attached) return true;
  if (!needsIOSPermission()) {
    attachMotionListeners();
    return true;
  }
  if (motion.asked) return motion.granted;
  motion.asked = true;
  try {
    const r1 = await window.DeviceOrientationEvent.requestPermission();
    let r2 = "granted";
    if (typeof window.DeviceMotionEvent !== "undefined" &&
        typeof window.DeviceMotionEvent.requestPermission === "function") {
      r2 = await window.DeviceMotionEvent.requestPermission();
    }
    motion.granted = r1 === "granted" || r2 === "granted";
    if (motion.granted) attachMotionListeners();
  } catch (e) {
    motion.granted = false;
  }
  updateMotionPills();
  return motion.granted;
}

function updateMotionPills() {
  document.querySelectorAll(".motion-pill").forEach((p) => {
    const show = needsIOSPermission() && !motion.granted;
    p.hidden = !show;
  });
}

export function initMotionSensors() {
  if (typeof window === "undefined") return;
  if (!needsIOSPermission()) attachMotionListeners();
  updateMotionPills();
  document.querySelectorAll(".motion-pill").forEach((pill) => {
    if (pill.dataset.liveBound) return;
    pill.dataset.liveBound = "1";
    pill.addEventListener("click", (ev) => {
      ev.stopPropagation();
      requestMotionAccess();
    });
  });
  // First tap anywhere is a user gesture: silently ask iOS for motion access.
  if (needsIOSPermission()) {
    const once = () => {
      window.removeEventListener("pointerdown", once, true);
      window.removeEventListener("touchend", once, true);
      requestMotionAccess();
    };
    window.addEventListener("pointerdown", once, true);
    window.addEventListener("touchend", once, true);
  }
}

// ---------------------------------------------------------------------------
// Spring stage
// ---------------------------------------------------------------------------
const stages = new Set();
let rafId = 0;
let lastT = 0;

class LiveStage {
  constructor(card, img, opts = {}) {
    this.card = card;
    this.img = img;
    this.opts = opts;
    this.s = {
      jx: 0, vx: 0,      // lateral sway
      jy: 0, vy: 0,      // secondary vertical jiggle
      bounce: 0, vb: 0,  // main vertical bounce
    };
    this.tiltX = 0; this.tiltY = 0;       // smoothed card tilt
    this.pointerX = 0; this.pointerY = 0; // pointer-driven tilt target
    this.pointerActive = false;
    this.lastPointer = null;
    this.down = null;
    this.t = Math.random() * 10;
    this.phase = Math.random() * Math.PI * 2;
    this.autoTilt = opts.autoTilt !== false;
    this.bind();
    card.classList.add("live-spring");
    img.classList.add("live-spring");
    card.__liveStage = this;
    motion.listeners.add(this);
  }

  /** ix: lateral impulse, iy: vertical jiggle impulse, ib: bounce impulse */
  impulse(ix = 0, iy = 0, ib = null) {
    const st = this.s;
    st.vx += ix;
    st.vy += iy;
    st.vb += ib == null ? iy : ib;
    // keep velocities bounded so violent shakes never fling the portrait
    st.vx = clamp(st.vx, -22, 22);
    st.vy = clamp(st.vy, -22, 22);
    st.vb = clamp(st.vb, -26, 26);
  }

  pop(strength = 1) {
    // Elastic entrance pop: squash down then spring back up
    this.s.vb += 9 * strength;
    this.s.vy += 4 * strength;
    this.s.vx += (Math.random() < 0.5 ? -1 : 1) * 2.2 * strength;
  }

  bind() {
    const card = this.card;
    const localXY = (ev) => {
      const r = card.getBoundingClientRect();
      return {
        nx: clamp((ev.clientX - r.left) / Math.max(1, r.width) - 0.5, -0.6, 0.6),
        ny: clamp((ev.clientY - r.top) / Math.max(1, r.height) - 0.5, -0.6, 0.6),
      };
    };
    this.onDown = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest("[data-no-jiggle]")) return;
      const { nx, ny } = localXY(ev);
      this.down = { x: ev.clientX, y: ev.clientY, t: performance.now(), moved: 0 };
      this.lastPointer = { x: ev.clientX, y: ev.clientY, t: performance.now() };
      this.pointerActive = true;
      this.pointerX = -ny * 14;
      this.pointerY = nx * 18;
      // Poke impulse: push down and slightly away from the poke point
      this.impulse(-nx * 5.5, 5.5 + ny * 2.5, 7.5);
      if (needsIOSPermission() && !motion.granted) requestMotionAccess();
    };
    this.onMove = (ev) => {
      const isMouse = ev.pointerType === "mouse";
      if (!this.down && !isMouse) return;
      const { nx, ny } = localXY(ev);
      this.pointerActive = true;
      this.pointerX = -ny * 14;
      this.pointerY = nx * 18;
      const now = performance.now();
      if (this.lastPointer) {
        const dt = Math.max(8, now - this.lastPointer.t) / 1000;
        const vx = (ev.clientX - this.lastPointer.x) / dt;
        const vy = (ev.clientY - this.lastPointer.y) / dt;
        if (this.down) this.down.moved += Math.hypot(ev.clientX - this.lastPointer.x, ev.clientY - this.lastPointer.y);
        this.impulse(clamp(vx * 0.0045, -5, 5), clamp(vy * 0.004, -5, 5), clamp(vy * 0.003, -4, 4));
      }
      this.lastPointer = { x: ev.clientX, y: ev.clientY, t: now };
    };
    this.onUp = (ev) => {
      if (this.down) {
        // Release flick: let go with a little settle bounce
        if (this.lastPointer && this.down.moved > 6) {
          this.impulse(0, -2.5, -3.5);
        }
      }
      this.down = null;
      if (ev.pointerType !== "mouse") {
        this.pointerActive = false;
        this.lastPointer = null;
      }
    };
    this.onLeave = (ev) => {
      this.down = null;
      this.pointerActive = false;
      this.lastPointer = null;
    };
    card.addEventListener("pointerdown", this.onDown);
    card.addEventListener("pointermove", this.onMove);
    card.addEventListener("pointerup", this.onUp);
    card.addEventListener("pointercancel", this.onLeave);
    card.addEventListener("pointerleave", this.onLeave);
  }

  destroy() {
    const c = this.card;
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointercancel", this.onLeave);
    c.removeEventListener("pointerleave", this.onLeave);
    motion.listeners.delete(this);
    stages.delete(this);
    if (c.__liveStage === this) delete c.__liveStage;
  }

  step(dt) {
    const st = this.s;
    this.t += dt;
    // Sub-step for stability
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      // Lateral sway spring (softer, more wobbly)
      st.vx += (-46 * st.jx - 5.2 * st.vx) * h;
      st.jx += st.vx * h;
      // Secondary vertical jiggle (slightly different frequency -> organic)
      st.vy += (-78 * st.jy - 6.0 * st.vy) * h;
      st.jy += st.vy * h;
      // Main bounce
      st.vb += (-120 * st.bounce - 8.4 * st.vb) * h;
      st.bounce += st.vb * h;
    }
    st.jx = clamp(st.jx, -1.6, 1.6);
    st.jy = clamp(st.jy, -1.6, 1.6);
    st.bounce = clamp(st.bounce, -1.8, 1.8);

    // Card tilt target: pointer wins while interacting, else phone tilt; plus gentle idle sway
    const idle = this.autoTilt ? Math.sin(this.t * 0.9 + this.phase) : 0;
    const idle2 = this.autoTilt ? Math.cos(this.t * 0.7 + this.phase) : 0;
    const gyroFresh = performance.now() - motion.lastEventAt < 1500;
    let tx, ty;
    if (this.pointerActive) {
      tx = this.pointerX; ty = this.pointerY;
    } else if (gyroFresh) {
      tx = motion.tiltX + idle2 * 1.2; ty = motion.tiltY + idle * 1.6;
    } else {
      tx = idle2 * 3.2; ty = idle * 4.2;
    }
    // Tilt itself is springy: follow target with lag, get kicked by jiggle
    const k = 1 - Math.exp(-dt * 9);
    this.tiltX += (tx - this.tiltX) * k;
    this.tiltY += (ty - this.tiltY) * k;

    const breathe = Math.sin(this.t * 1.9 + this.phase);
    const floatY = breathe * -2.2 + st.bounce * -3.0;
    const cardRotY = this.tiltY + st.jx * 1.6;
    const cardRotX = this.tiltX - st.jy * 1.2;
    this.card.style.transform =
      "perspective(820px) rotateY(" + cardRotY.toFixed(2) + "deg) rotateX(" + cardRotX.toFixed(2) +
      "deg) translateY(" + floatY.toFixed(2) + "px)";

    // Portrait: volume-preserving squash & stretch, bounce, sway, shear, breathing
    const b = st.bounce;
    const jy = st.jy;
    const jx = st.jx;
    const sx = 1.045 + b * 0.045 - jy * 0.035 + breathe * 0.006 + Math.abs(jx) * 0.01;
    const sy = 1.045 - b * 0.045 + jy * 0.045 + breathe * 0.012;
    const ty2 = b * -9 + jy * -5 + breathe * -1.5;
    const tx2 = jx * 7 + this.tiltY * 0.35;
    const skew = clamp(jx * 2.4 + st.vx * 0.12, -2.2, 2.2);
    const rot = clamp(jx * 0.9, -1.6, 1.6);
    this.img.style.transform =
      "translate(" + tx2.toFixed(2) + "px," + ty2.toFixed(2) + "px) rotate(" + rot.toFixed(2) +
      "deg) skewX(" + skew.toFixed(2) + "deg) scale(" + Math.max(1.005, sx).toFixed(4) + "," + Math.max(1.005, sy).toFixed(4) + ")";

    // Holographic sheen parallax
    this.card.style.setProperty("--sheen-x", (cardRotY * 3.2 + jx * 6).toFixed(2) + "%");
    this.card.style.setProperty("--sheen-y", (-cardRotX * 2.4).toFixed(2) + "%");
  }
}

function loop(now) {
  rafId = 0;
  let dt = lastT ? (now - lastT) / 1000 : 1 / 60;
  lastT = now;
  dt = clamp(dt, 1 / 240, 1 / 20); // never explode after tab switches
  for (const s of Array.from(stages)) {
    if (!s.card.isConnected) { s.destroy(); continue; }
    // Skip work when hidden
    if (s.card.offsetParent === null && getComputedStyle(s.card).position !== "fixed") continue;
    s.step(dt);
  }
  if (stages.size) rafId = requestAnimationFrame(loop);
  else lastT = 0;
}

function ensureLoop() {
  if (!rafId && stages.size) {
    lastT = 0;
    rafId = requestAnimationFrame(loop);
  }
}

/** Attach (or re-use) the live spring controller on a portrait stage. */
export function attachLiveStage(card, img, opts) {
  if (!card || !img) return null;
  if (card.__liveStage && card.__liveStage.img === img) return card.__liveStage;
  if (card.__liveStage) card.__liveStage.destroy();
  const s = new LiveStage(card, img, opts);
  stages.add(s);
  ensureLoop();
  return s;
}

export function getLiveStage(card) {
  return card ? card.__liveStage || null : null;
}

/** Fire an elastic pop on a stage (e.g. champion switch / star tier switch). */
export function popLiveStage(card, strength = 1) {
  const s = getLiveStage(card);
  if (s) {
    s.pop(strength);
    ensureLoop();
  }
}

export function impulseLiveStage(card, ix, iy, ib) {
  const s = getLiveStage(card);
  if (s) s.impulse(ix, iy, ib);
}

// Debug/testing hook
if (typeof window !== "undefined") {
  window.__live25d = { stages, motion, attachLiveStage, popLiveStage, impulseLiveStage };
}
