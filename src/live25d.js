// v0.6.0: Playful Plants on Fire-style Cartoon Mascot Stage Animation
// Smooth breathing squash-and-stretch, phone-tilt & pointer parallax, and
// a bouncy cartoon hop + jelly-pop squash-and-stretch with sparkle bursts on tap!

import { getJiggleZone, resolveJiggleZoneKey } from "./jiggleZones.js?v=0.6.0";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const stages = new Set();
let rafId = 0;
let lastT = 0;

// Shared motion / tilt sensor state (feeds both showcase parallax & battle chibi gentle sway)
const motion = {
  inited: false,
  permissionState: "unknown", // "unknown" | "needed" | "granted" | "denied" | "unsupported"
  tiltX: 0, // smoothed beta-ish (-1..1)
  tiltY: 0, // smoothed gamma-ish (-1..1)
  lastGamma: null,
  lastBeta: null,
  lastEventAt: 0,
  battleIx: 0,
  battleIy: 0,
  impulseSeq: 0,
};

function updateMotionPills() {
  const pills = document.querySelectorAll(".motion-pill");
  for (const el of pills) {
    if (motion.permissionState === "needed") {
      el.hidden = false;
      el.textContent = "📱 Tilt Motion";
      el.classList.remove("active");
    } else if (motion.permissionState === "granted") {
      el.hidden = true;
    } else {
      el.hidden = true;
    }
  }
}

function broadcastTiltImpulse(ix, iy) {
  motion.battleIx = clamp(motion.battleIx + ix * 0.65, -8, 8);
  motion.battleIy = clamp(motion.battleIy + iy * 0.55, -8, 8);
  motion.impulseSeq++;
  for (const s of stages) {
    s.impulse(ix * 0.55, iy * 0.45);
  }
}

function onDeviceOrientation(e) {
  if (e.gamma == null && e.beta == null) return;
  const g = clamp(e.gamma || 0, -45, 45);
  const b = clamp((e.beta || 45) - 45, -45, 45);
  const now = performance.now();
  motion.lastEventAt = now;
  if (motion.permissionState !== "granted") {
    motion.permissionState = "granted";
    updateMotionPills();
  }
  const targetY = clamp(g / 28, -1, 1);
  const targetX = clamp(b / 28, -1, 1);
  motion.tiltY += (targetY - motion.tiltY) * 0.22;
  motion.tiltX += (targetX - motion.tiltX) * 0.22;

  if (motion.lastGamma != null) {
    const dg = g - motion.lastGamma;
    const db = b - motion.lastBeta;
    if (Math.abs(dg) > 1.2 || Math.abs(db) > 1.2) {
      broadcastTiltImpulse(clamp(dg * 0.14, -3.5, 3.5), clamp(db * 0.12, -3.0, 3.0));
    }
  }
  motion.lastGamma = g;
  motion.lastBeta = b;
}

function onDeviceMotion(e) {
  const acc = e.acceleration || e.accelerationIncludingGravity;
  if (!acc) return;
  const ax = acc.x || 0;
  const ay = acc.y || 0;
  const mag = Math.hypot(ax, ay);
  // Gentle shake triggers a cheerful hop on the showcase & playful sway in battle
  if (e.acceleration && mag > 3.2) {
    motion.lastEventAt = performance.now();
    broadcastTiltImpulse(clamp(ax * 0.22, -4, 4), clamp(ay * 0.22, -4, 4));
    if (mag > 9.5) {
      for (const s of stages) s.pop(0.85);
    }
  }
}

function bindMotionListeners() {
  if (motion._bound) return;
  motion._bound = true;
  window.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
  window.addEventListener("devicemotion", onDeviceMotion, { passive: true });
}

export async function requestMotionAccess() {
  try {
    const DME = typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : null;
    const DOE = typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null;
    let granted = true;
    if (DOE && typeof DOE.requestPermission === "function") {
      const res = await DOE.requestPermission();
      granted = res === "granted";
    }
    if (granted && DME && typeof DME.requestPermission === "function") {
      const res = await DME.requestPermission();
      granted = granted && res === "granted";
    }
    motion.permissionState = granted ? "granted" : "denied";
    if (granted) bindMotionListeners();
    updateMotionPills();
    return granted;
  } catch {
    motion.permissionState = "denied";
    updateMotionPills();
    return false;
  }
}

export function initMotionSensors() {
  if (motion.inited) {
    updateMotionPills();
    return;
  }
  motion.inited = true;
  const DOE = typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null;
  const DME = typeof DeviceMotionEvent !== "undefined" ? DeviceMotionEvent : null;
  if (!DOE && !DME) {
    motion.permissionState = "unsupported";
    updateMotionPills();
    return;
  }
  const needsPerm =
    (DOE && typeof DOE.requestPermission === "function") ||
    (DME && typeof DME.requestPermission === "function");
  if (needsPerm) {
    motion.permissionState = "needed";
    updateMotionPills();
    document.querySelectorAll(".motion-pill").forEach((btn) => {
      if (btn._motionBound) return;
      btn._motionBound = true;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        requestMotionAccess();
      });
    });
  } else {
    motion.permissionState = "granted";
    bindMotionListeners();
    updateMotionPills();
  }
}

class LiveStage {
  constructor(card, img, opts = {}) {
    this.card = card;
    this.img = img;
    this.champId = opts.champId || "";
    this.zone = getJiggleZone(img.getAttribute("src") || img.src, this.champId);
    this.zoneKey = resolveJiggleZoneKey(img.getAttribute("src") || img.src, this.champId);

    this.phase = Math.random() * Math.PI * 2;
    this.t = 0;

    // Cartoon squash-and-stretch spring state (s = vertical stretch offset: >0 tall/narrow, <0 squashed/wide)
    this.s = 0;
    this.vs = 0;
    // Cartoon hop arc timer (0 = idle, 0..1 = hopping!)
    this.hopT = 0;
    this.hopPower = 0;
    this.hopDir = 1;

    // Smooth parallax tilt & gentle mascot sway
    this.swayX = 0;
    this.vSwayX = 0;
    this.swayY = 0;
    this.vSwayY = 0;
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerActive = false;

    this.card.__liveStage = this;
    this.card.classList.add("live-cartoon-stage");
    this.img.style.transformOrigin = "50% 88%";
    this.img.style.willChange = "transform";

    this.bindEvents();
  }

  setChampion(champId, spriteSrc = null) {
    this.champId = champId || this.champId;
    const src = spriteSrc || this.img.getAttribute("src") || this.img.src;
    this.zoneKey = resolveJiggleZoneKey(src, this.champId);
    this.zone = getJiggleZone(src, this.champId);
  }

  bindEvents() {
    this._onPointerDown = (e) => {
      if (e.target && e.target.closest && e.target.closest("[data-no-jiggle], [data-no-bounce], .hero-caption, .hero-details-btn, .motion-pill, button")) {
        return;
      }
      const rect = this.card.getBoundingClientRect();
      const nx = rect.width > 0 ? clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1) : 0;
      const ny = rect.height > 0 ? clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1) : 0;
      this.hopDir = nx >= 0 ? 1 : -1;
      this.pop(1.0);
      this.spawnSparkles(e.clientX - rect.left, e.clientY - rect.top);
      this.impulse(nx * 1.4, ny * 0.8);
    };

    this._onPointerMove = (e) => {
      const rect = this.card.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      this.pointerX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      this.pointerY = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      this.pointerActive = true;
    };

    this._onPointerLeave = () => {
      this.pointerActive = false;
      this.pointerX = 0;
      this.pointerY = 0;
    };

    this.card.addEventListener("pointerdown", this._onPointerDown);
    this.card.addEventListener("pointermove", this._onPointerMove, { passive: true });
    this.card.addEventListener("pointerleave", this._onPointerLeave, { passive: true });
  }

  spawnSparkles(localX, localY) {
    if (!this.card || !this.card.isConnected) return;
    const col = (this.zone && this.zone.bounce && this.zone.bounce.sparkleColor) || "#fde047";
    const glyphs = ["✦", "★", "✨", "✧"];
    const count = 5;
    for (let i = 0; i < count; i++) {
      const sp = document.createElement("span");
      sp.className = "cartoon-tap-sparkle";
      sp.textContent = glyphs[i % glyphs.length];
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = 26 + Math.random() * 28;
      sp.style.left = Math.round(localX) + "px";
      sp.style.top = Math.round(localY) + "px";
      sp.style.color = i % 2 === 0 ? col : "#ffffff";
      sp.style.setProperty("--sx", Math.round(Math.cos(ang) * dist) + "px");
      sp.style.setProperty("--sy", Math.round(Math.sin(ang) * dist - 18) + "px");
      this.card.appendChild(sp);
      setTimeout(() => sp.remove(), 540);
    }
  }

  pop(strength = 1.0) {
    const str = clamp(strength, 0.35, 1.5);
    this.hopT = 0.001;
    this.hopPower = str;
    // Kick the squash-and-stretch spring into a crisp anticipation crouch -> tall stretch -> bouncy settle!
    this.vs = -4.2 * str;
    this.vSwayX += this.hopDir * 5.5 * str;
    ensureLoop();
  }

  impulse(ix = 0, iy = 0) {
    this.vSwayX = clamp(this.vSwayX + ix * 3.8, -16, 16);
    this.vSwayY = clamp(this.vSwayY + iy * 3.2, -16, 16);
    this.vs = clamp(this.vs - (Math.abs(ix) * 0.55 + iy * 0.7), -10, 10);
    ensureLoop();
  }

  step(dt) {
    const prof = (this.zone && this.zone.bounce) || DEFAULT_JIGGLE_ZONE.bounce;
    this.t += dt;

    // 1. Rhythmic cheerful cartoon breathing + gentle float
    const breathWave = Math.sin(this.t * prof.breathSpeed + this.phase);
    const breathScaleY = 1 + breathWave * prof.breathAmp;
    const breathBob = -Math.max(0, breathWave) * prof.bobPx;

    // 2. Bouncy cartoon hop arc on tap (anticipation -> upward leap -> soft squash landing)
    let hopY = 0;
    let hopStretch = 0;
    let hopRot = 0;
    if (this.hopT > 0) {
      this.hopT += dt / 0.52;
      if (this.hopT >= 1) {
        this.hopT = 0;
        // Landing jelly-squash kick!
        this.vs -= 3.8 * this.hopPower;
      } else {
        const p = this.hopT;
        if (p < 0.16) {
          // Quick anticipation crouch
          const c = p / 0.16;
          hopY = Math.sin(c * Math.PI) * 4.5 * this.hopPower;
          hopStretch = -0.11 * Math.sin(c * Math.PI) * this.hopPower;
        } else {
          // Joyful parabolic leap
          const u = (p - 0.16) / 0.84;
          const arc = Math.sin(u * Math.PI);
          hopY = -arc * prof.hopHeight * this.hopPower;
          // Stretch tall on launch, neutral at apex, stretch slightly before landing
          hopStretch = Math.sin(u * Math.PI * 2) * 0.085 * this.hopPower + arc * 0.055 * this.hopPower;
          hopRot = Math.sin(u * Math.PI * 2) * prof.wiggleDeg * this.hopDir * this.hopPower;
        }
      }
    }

    // 3. Damped cartoon jelly-pop squash-and-stretch spring
    const k = prof.stiffness || 185;
    const c = prof.damping || 10.5;
    const sub = 2;
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      this.vs += (-k * this.s - c * this.vs) * h;
      this.s += this.vs * h;
    }
    this.s = clamp(this.s, -prof.squashAmt, prof.squashAmt);

    // 4. Smooth tilt & pointer parallax target
    const gyroFresh = performance.now() - motion.lastEventAt < 1800;
    const tgtX = this.pointerActive ? this.pointerX : (gyroFresh ? motion.tiltY : Math.sin(this.t * 0.9 + this.phase) * 0.16);
    const tgtY = this.pointerActive ? this.pointerY : (gyroFresh ? motion.tiltX : Math.cos(this.t * 0.75 + this.phase) * 0.10);

    for (let i = 0; i < sub; i++) {
      this.vSwayX += (-95 * (this.swayX - tgtX) - 11.5 * this.vSwayX) * h;
      this.vSwayY += (-95 * (this.swayY - tgtY) - 11.5 * this.vSwayY) * h;
      this.swayX += this.vSwayX * h;
      this.swayY += this.vSwayY * h;
    }
    this.swayX = clamp(this.swayX, -1.35, 1.35);
    this.swayY = clamp(this.swayY, -1.35, 1.35);

    // Combine volume-preserving cartoon squash & stretch
    const totalScaleY = clamp(breathScaleY * (1 + this.s + hopStretch), 0.80, 1.24);
    const totalScaleX = clamp(1 / totalScaleY, 0.82, 1.25);

    const tx = this.swayX * 5.5 * prof.tiltScale;
    const ty = breathBob + hopY + this.swayY * 3.5 * prof.tiltScale;
    const rot = this.swayX * 2.8 * prof.tiltScale + hopRot;

    this.img.style.transform =
      "translate3d(" + tx.toFixed(2) + "px," + ty.toFixed(2) + "px,0) " +
      "rotate(" + rot.toFixed(2) + "deg) " +
      "scale(" + totalScaleX.toFixed(4) + "," + totalScaleY.toFixed(4) + ")";

    // Subtle 3D tilt + glossy sheen shift on the stage card
    const rx = (-this.swayY * 4.5).toFixed(2);
    const ry = (this.swayX * 5.5).toFixed(2);
    this.card.style.setProperty("--tilt-rx", rx + "deg");
    this.card.style.setProperty("--tilt-ry", ry + "deg");
    this.card.style.setProperty("--sheen-x", (50 + this.swayX * 28).toFixed(1) + "%");
    this.card.style.setProperty("--sheen-y", (35 + this.swayY * 22).toFixed(1) + "%");
  }

  destroy() {
    this.card.removeEventListener("pointerdown", this._onPointerDown);
    this.card.removeEventListener("pointermove", this._onPointerMove);
    this.card.removeEventListener("pointerleave", this._onPointerLeave);
    if (this.img) {
      this.img.style.transform = "";
      this.img.style.willChange = "";
    }
    this.card.classList.remove("live-cartoon-stage");
    delete this.card.__liveStage;
    stages.delete(this);
  }
}

function loop(now) {
  rafId = 0;
  let dt = lastT ? (now - lastT) / 1000 : 1 / 60;
  lastT = now;
  dt = clamp(dt, 1 / 240, 1 / 20);
  for (const s of Array.from(stages)) {
    if (!s.card.isConnected) { s.destroy(); continue; }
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

export function attachLiveStage(card, img, opts = {}) {
  if (!card || !img) return null;
  if (card.__liveStage && card.__liveStage.img === img) {
    if (opts.champId) card.__liveStage.setChampion(opts.champId);
    return card.__liveStage;
  }
  if (card.__liveStage) card.__liveStage.destroy();
  const s = new LiveStage(card, img, opts);
  stages.add(s);
  ensureLoop();
  return s;
}

export function setStageChampion(card, champId, spriteSrc = null) {
  const s = getLiveStage(card);
  if (s) s.setChampion(champId, spriteSrc);
}

export function getMotionState() {
  return {
    tiltX: motion.tiltX,
    tiltY: motion.tiltY,
    gyroFresh: performance.now() - motion.lastEventAt < 1800,
    impulseSeq: motion.impulseSeq,
  };
}

export function addBattleMotionImpulse(ix = 0, iy = 0) {
  motion.battleIx = clamp(motion.battleIx + ix, -10, 10);
  motion.battleIy = clamp(motion.battleIy + iy, -10, 10);
  motion.impulseSeq++;
}

export function consumeBattleMotionImpulse() {
  const ix = motion.battleIx;
  const iy = motion.battleIy;
  motion.battleIx = 0;
  motion.battleIy = 0;
  return {
    ix,
    iy,
    tiltX: motion.tiltX,
    tiltY: motion.tiltY,
    gyroFresh: performance.now() - motion.lastEventAt < 1800,
    impulseSeq: motion.impulseSeq,
  };
}

export function getLiveStage(card) {
  return card ? card.__liveStage || null : null;
}

export function popLiveStage(card, strength = 1) {
  const s = getLiveStage(card);
  if (s) {
    s.pop(strength);
    ensureLoop();
  }
}

export function impulseLiveStage(card, ix, iy) {
  const s = getLiveStage(card);
  if (s) s.impulse(ix, iy);
}

if (typeof window !== "undefined") {
  window.__live25d = { stages, motion, attachLiveStage, setStageChampion, popLiveStage, impulseLiveStage, getMotionState, consumeBattleMotionImpulse };
}
