// Starforge Defense v0.5.12 — Localized WebGL Soft-Body Mesh Physics
// True Nikke / Destiny Child style fragment-shader UV soft-body deformation:
// each of the 25 Champions has custom anatomical bust, hair, hip, and face-guard
// zones in jiggleZones.js. Phone tilt (deviceorientation), shake/motion
// (devicemotion), targeted tap/poke, and champion/star switches drive independent
// left-bust, right-bust, hair, and hip damped springs while her face, eyes,
// background, and frame remain 100% steady and distortion-free.

import { getJiggleZone, resolveJiggleZoneKey } from "./jiggleZones.js?v=0.5.18";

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
  tiltX: 0,
  tiltY: 0,
  lastEventAt: 0,
  battleIx: 0,
  battleIy: 0,
  impulseSeq: 0,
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
  motion.baseGamma += (g - motion.baseGamma) * 0.0018;
  motion.baseBeta += (b - motion.baseBeta) * 0.0018;
  let dg = g - motion.baseGamma;
  let db = b - motion.baseBeta;
  if (dg > 180) dg -= 360; else if (dg < -180) dg += 360;
  if (db > 180) db -= 360; else if (db < -180) db += 360;
  motion.tiltY = clamp(dg * 0.42, -12, 12);
  motion.tiltX = clamp(-db * 0.35, -10, 10);

  const dGamma = g - motion.lastGamma;
  const dBeta = b - motion.lastBeta;
  motion.lastGamma = g;
  motion.lastBeta = b;
  if (Math.abs(dGamma) > 90 || Math.abs(dBeta) > 90) return;

  const ix = clamp(dGamma * 0.52, -7.5, 7.5);
  const iy = clamp(dBeta * 0.48, -7.5, 7.5);
  if (Math.abs(ix) > 0.02 || Math.abs(iy) > 0.02) {
    motion.battleIx = clamp(motion.battleIx + ix, -12, 12);
    motion.battleIy = clamp(motion.battleIy + iy, -12, 12);
    motion.impulseSeq++;
    for (const s of motion.listeners) s.impulse(ix, iy);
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
      ax *= 1.65; ay *= 1.65; az *= 1.65;
    } else {
      motion.lastAccel = { x: ax, y: ay, z: az };
      return;
    }
  } else {
    return;
  }
  const mag = Math.hypot(ax, ay, az);
  if (mag < 0.32) return;
  const ix = clamp(ax * 0.95, -8.5, 8.5);
  const iy = clamp(-ay * 0.95 + az * 0.38, -8.5, 8.5);
  motion.battleIx = clamp(motion.battleIx + ix, -12, 12);
  motion.battleIy = clamp(motion.battleIy + iy, -12, 12);
  motion.impulseSeq++;
  motion.lastEventAt = performance.now();
  for (const s of motion.listeners) s.impulse(ix, iy);
}

function attachMotionListeners() {
  if (motion.attached) return;
  motion.attached = true;
  window.addEventListener("deviceorientation", onOrientation, { passive: true });
  window.addEventListener("devicemotion", onMotion, { passive: true });
}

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
  // Attach listeners immediately (on iOS Safari they stay silent until requestPermission resolves,
  // while Android Chrome / Chromium begin delivering orientation & motion immediately).
  attachMotionListeners();
  updateMotionPills();
  document.querySelectorAll(".motion-pill").forEach((pill) => {
    if (pill.dataset.liveBound) return;
    pill.dataset.liveBound = "1";
    pill.addEventListener("click", (ev) => {
      ev.stopPropagation();
      requestMotionAccess();
    });
  });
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
// WebGL Localized Soft-Body Mesh Renderer (GLSL ES 1.00 — WebGL1 & WebGL2)
// ---------------------------------------------------------------------------
const VERT_SRC = `
attribute vec2 a_pos;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_coverScale;
uniform vec2 u_coverOffset;
uniform float u_aspect;     // texWidth / texHeight (e.g. 240/460)
uniform float u_invAspect;  // texHeight / texWidth

// Zones: vec4(cx, cy, radius, weight)
uniform vec4 u_bustL;
uniform vec4 u_bustR;
uniform vec4 u_hair0;
uniform vec4 u_hair1;
uniform vec4 u_hips;
uniform vec4 u_face;        // vec4(fx, fy, rx, ry)

// Live spring displacements (in horizontal UV units)
uniform vec2 u_bustDispL;
uniform vec2 u_bustDispR;
uniform vec2 u_hairDisp;
uniform vec2 u_hipsDisp;
// v0.5.16: back-turned booty lobes (left/right) — vec4(cx, cy, r, weight); weight 0 = disabled
uniform vec4 u_bootyL;
uniform vec4 u_bootyR;
uniform vec2 u_bootyBand;   // (top v, bottom v) vertical localization
uniform vec2 u_bootyDispL;
uniform vec2 u_bootyDispR;
uniform float u_breath;

float gauss(vec2 uv, vec2 center, float radius) {
  vec2 d = vec2(uv.x - center.x, (uv.y - center.y) * u_invAspect);
  float r2 = max(0.0004, radius * radius);
  return exp(-dot(d, d) / (2.0 * r2));
}

void main() {
  // Exact object-fit: cover; object-position: center top mapping
  vec2 uv = v_uv * u_coverScale + u_coverOffset;

  // Hard anchor 1: strictly 0 displacement at all 4 image edges (u/v < 0.04 or > 0.96)
  float edgeMask =
    smoothstep(0.04, 0.095, uv.x) *
    smoothstep(0.04, 0.095, 1.0 - uv.x) *
    smoothstep(0.04, 0.095, uv.y) *
    smoothstep(0.04, 0.095, 1.0 - uv.y);

  // Hard anchor 2: strictly 0 displacement across face & eyes
  vec2 fd = vec2((uv.x - u_face.x) / max(0.01, u_face.z), (uv.y - u_face.y) / max(0.01, u_face.w));
  float faceMask = smoothstep(0.88, 1.38, length(fd));

  // Hard anchor 3: bust deformation never creeps into neck / chin (y < 0.28)
  float bustMask = edgeMask * faceMask * smoothstep(0.27, 0.34, uv.y);

  // v0.5.12: SEPARATE left & right breast lobes.
  // Work in aspect-corrected portrait space and build the sternum axis between the two lobe centers.
  vec2 pA  = vec2(uv.x, uv.y * u_invAspect);
  vec2 cLA = vec2(u_bustL.x, u_bustL.y * u_invAspect);
  vec2 cRA = vec2(u_bustR.x, u_bustR.y * u_invAspect);
  vec2 axis = cRA - cLA;
  float sep = max(0.02, length(axis));
  axis /= sep;
  vec2 midA = 0.5 * (cLA + cRA);
  float halfSep = 0.5 * sep;
  // t = -1 at the left lobe center, 0 on the sternum/cleavage midline, +1 at the right lobe center
  float t = dot(pA - midA, axis) / halfSep;

  // Raw Gaussian lobes (tight radii from jiggleZones.js)
  float gLraw = gauss(uv, u_bustL.xy, u_bustL.z) * u_bustL.w;
  float gRraw = gauss(uv, u_bustR.xy, u_bustR.z) * u_bustR.w;

  // Cleavage-split: each lobe fades out as it crosses the sternum toward the other breast,
  // so the lobes never sum into a fake central peak.
  float splitL = 1.0 - smoothstep(-0.30, 0.40, t);
  float splitR = smoothstep(-0.40, 0.30, t);

  // Sternum / cleavage bridge anchor: perpendicular band through the midpoint,
  // ~88% damped right on the midline, fully free by ~55% of the way to each lobe center.
  float sternum = mix(0.12, 1.0, smoothstep(0.0, 0.55, abs(t)));

  float gBL = gLraw * splitL * sternum * bustMask;
  float gBR = gRraw * splitR * sternum * bustMask;

  // Gentle breathing chest lift (vertical only, subtle volume expansion), per lobe, sternum anchored
  vec2 breathLift = vec2(0.0, -u_breath * 0.0055);
  vec2 dBustL = (u_bustDispL + breathLift) * gBL;
  vec2 dBustR = (u_bustDispR + breathLift) * gBR;

  // Subtle volumetric squash/bulge per lobe (vertical bounce + lateral swing), radiating
  // from that breast's own center so each breast swells/compresses independently
  vec2 relL = pA - cLA;
  vec2 relR = pA - cRA;
  float sqL = u_bustDispL.y * 0.45 + u_breath * 0.012 + abs(u_bustDispL.x) * 0.22;
  float sqR = u_bustDispR.y * 0.45 + u_breath * 0.012 + abs(u_bustDispR.x) * 0.22;
  dBustL += relL * sqL * gBL;
  dBustR += relR * sqR * gBR;

  // Hair soft-body sway (2 independent anchors, face strictly locked)
  float hairMask = edgeMask * faceMask;
  float gH0 = gauss(uv, u_hair0.xy, u_hair0.z) * u_hair0.w * hairMask;
  float gH1 = gauss(uv, u_hair1.xy, u_hair1.z) * u_hair1.w * hairMask;
  vec2 dHair = u_hairDisp * gH0 + vec2(u_hairDisp.x * 0.92, u_hairDisp.y * 0.85) * gH1;

  // Subtle hip secondary follow-through
  float hipsMask = edgeMask * smoothstep(0.55, 0.65, uv.y);
  float gHips = gauss(uv, u_hips.xy, u_hips.z) * u_hips.w * hipsMask;
  vec2 dHips = u_hipsDisp * gHips;

  // v0.5.16: SEPARATE left & right booty lobes for back-turned portraits.
  // Same lobe logic as the bust: aspect-corrected midline split + cleft damping,
  // plus a vertical band so the waist/lower back above and thighs below stay locked.
  vec2 dBootyL = vec2(0.0);
  vec2 dBootyR = vec2(0.0);
  if (u_bootyL.w > 0.0 || u_bootyR.w > 0.0) {
    vec2 bLA = vec2(u_bootyL.x, u_bootyL.y * u_invAspect);
    vec2 bRA = vec2(u_bootyR.x, u_bootyR.y * u_invAspect);
    vec2 bAxis = bRA - bLA;
    float bSep = max(0.02, length(bAxis));
    bAxis /= bSep;
    vec2 bMid = 0.5 * (bLA + bRA);
    float bt = dot(pA - bMid, bAxis) / (0.5 * bSep);
    float bSplitL = 1.0 - smoothstep(-0.30, 0.40, bt);
    float bSplitR = smoothstep(-0.40, 0.30, bt);
    float cleft = mix(0.14, 1.0, smoothstep(0.0, 0.55, abs(bt)));
    float band = smoothstep(u_bootyBand.x - 0.035, u_bootyBand.x + 0.035, uv.y) *
                 (1.0 - smoothstep(u_bootyBand.y - 0.035, u_bootyBand.y + 0.035, uv.y));
    // Lateral falloff: never reach the arms / hands / outer silhouette
    float lat = 1.0 - smoothstep(1.25, 1.95, abs(bt));
    float bMask = edgeMask * band * lat;
    float gTL = gauss(uv, u_bootyL.xy, u_bootyL.z) * u_bootyL.w * bSplitL * cleft * bMask;
    float gTR = gauss(uv, u_bootyR.xy, u_bootyR.z) * u_bootyR.w * bSplitR * cleft * bMask;
    dBootyL = u_bootyDispL * gTL + (pA - bLA) * (u_bootyDispL.y * 0.55 + abs(u_bootyDispL.x) * 0.25) * gTL;
    dBootyR = u_bootyDispR * gTR + (pA - bRA) * (u_bootyDispR.y * 0.55 + abs(u_bootyDispR.x) * 0.25) * gTR;
  }

  vec2 totalDisp = dBustL + dBustR + dHair + dHips + dBootyL + dBootyR;
  // Convert horizontal UV displacement units to portrait UV space
  vec2 uvDisp = vec2(totalDisp.x, totalDisp.y * u_aspect);

  vec2 sampleUv = clamp(uv - uvDisp, vec2(0.001), vec2(0.999));
  gl_FragColor = texture2D(u_tex, sampleUv);
}
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error("Shader compile error: " + log);
  }
  return s;
}

class MeshRenderer {
  constructor(card, img) {
    this.card = card;
    this.img = img;
    this.canvas = document.createElement("canvas");
    this.canvas.className = "live-mesh-canvas";
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:1;border-radius:inherit;";
    this.gl = null;
    this.ready = false;
    this.texReady = false;
    this.texW = 240;
    this.texH = 460;
    this.lastW = 0;
    this.lastH = 0;
    this.coverScale = [1, 1];
    this.coverOffset = [0, 0];
    this.u = {};
    this.initGL();
  }

  initGL() {
    try {
      const attrs = { alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: false };
      const gl = this.canvas.getContext("webgl2", attrs) || this.canvas.getContext("webgl", attrs);
      if (!gl) return;
      this.gl = gl;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
      }
      gl.useProgram(prog);
      this.prog = prog;

      // Fullscreen quad: (posX, posY, uvX, uvY), top-left = (0, 0), bottom-right = (1, 1)
      const verts = new Float32Array([
        -1,  1,  0, 0,
         1,  1,  1, 0,
        -1, -1,  0, 1,
         1, -1,  1, 1,
      ]);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      this.buf = buf;

      const aPos = gl.getAttribLocation(prog, "a_pos");
      const aUv = gl.getAttribLocation(prog, "a_uv");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(aUv);
      gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);

      const names = [
        "u_tex", "u_coverScale", "u_coverOffset", "u_aspect", "u_invAspect",
        "u_bustL", "u_bustR", "u_hair0", "u_hair1", "u_hips", "u_face",
        "u_bustDispL", "u_bustDispR", "u_hairDisp", "u_hipsDisp", "u_breath",
        "u_bootyL", "u_bootyR", "u_bootyBand", "u_bootyDispL", "u_bootyDispR",
      ];
      for (const n of names) this.u[n] = gl.getUniformLocation(prog, n);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.tex = tex;

      gl.uniform1i(this.u.u_tex, 0);

      // Insert canvas right after img so stacking order matches img exactly
      this.img.insertAdjacentElement("afterend", this.canvas);
      this.ready = true;
      if (this.img.complete && this.img.naturalWidth > 0) {
        this.uploadImage();
      }
    } catch (e) {
      // Graceful fallback to original <img>
      this.ready = false;
      this.gl = null;
      if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    }
  }

  uploadImage() {
    if (!this.ready || !this.gl || !this.img.complete || !this.img.naturalWidth) return false;
    const gl = this.gl;
    try {
      this.texW = this.img.naturalWidth;
      this.texH = this.img.naturalHeight;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.img);
      this.texReady = true;
      this.img.classList.add("live-mesh-hidden");
      this.img.style.opacity = "0";
      this.img.style.transform = "";
      return true;
    } catch (e) {
      this.texReady = false;
      this.img.classList.remove("live-mesh-hidden");
      this.img.style.opacity = "";
      return false;
    }
  }

  resizeIfNeeded() {
    if (!this.ready || !this.gl) return false;
    // Use un-transformed layout box (clientWidth/clientHeight) so 3D CSS perspective tilt
    // never alters the cover aspect ratio or re-allocates the WebGL canvas every frame.
    const rect = this.card.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(this.card.clientWidth || rect.width));
    const cssH = Math.max(1, Math.round(this.card.clientHeight || rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const pw = Math.max(1, Math.round(cssW * dpr));
    const ph = Math.max(1, Math.round(cssH * dpr));
    if (pw !== this.lastW || ph !== this.lastH) {
      this.lastW = pw;
      this.lastH = ph;
      this.canvas.width = pw;
      this.canvas.height = ph;
      this.gl.viewport(0, 0, pw, ph);
    }
    // Compute exact object-fit: cover; object-position: center top UV transform
    const canvasAspect = cssW / cssH;
    const texAspect = this.texW / Math.max(1, this.texH);
    if (canvasAspect > texAspect) {
      const sy = texAspect / canvasAspect;
      this.coverScale[0] = 1.0;
      this.coverScale[1] = sy;
      this.coverOffset[0] = 0.0;
      this.coverOffset[1] = 0.0; // center top!
    } else {
      const sx = canvasAspect / texAspect;
      this.coverScale[0] = sx;
      this.coverScale[1] = 1.0;
      this.coverOffset[0] = (1.0 - sx) * 0.5;
      this.coverOffset[1] = 0.0;
    }
    return true;
  }

  /** Convert stage-local normalized pointer (0..1, 0..1) into portrait UV (0..1, 0..1). */
  screenToPortraitUV(nx, ny) {
    return {
      u: nx * this.coverScale[0] + this.coverOffset[0],
      v: ny * this.coverScale[1] + this.coverOffset[1],
    };
  }

  draw(zone, state, breath) {
    if (!this.ready || !this.texReady || !this.gl) return;
    if (!this.resizeIfNeeded()) return;
    const gl = this.gl;
    const u = this.u;
    const aspect = this.texW / Math.max(1, this.texH);
    const invAspect = 1.0 / aspect;

    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);

    gl.uniform2f(u.u_coverScale, this.coverScale[0], this.coverScale[1]);
    gl.uniform2f(u.u_coverOffset, this.coverOffset[0], this.coverOffset[1]);
    gl.uniform1f(u.u_aspect, aspect);
    gl.uniform1f(u.u_invAspect, invAspect);

    const bL = zone.bust.left;
    const bR = zone.bust.right;
    const bw = zone.bust.weight != null ? zone.bust.weight : 1.15;
    gl.uniform4f(u.u_bustL, bL.x, bL.y, bL.r, bw);
    gl.uniform4f(u.u_bustR, bR.x, bR.y, bR.r, bw);

    const h0 = (zone.hair && zone.hair[0]) || { x: 0.25, y: 0.2, r: 0.12, weight: 0.8 };
    const h1 = (zone.hair && zone.hair[1]) || { x: 0.75, y: 0.2, r: 0.12, weight: 0.8 };
    gl.uniform4f(u.u_hair0, h0.x, h0.y, h0.r, h0.weight);
    gl.uniform4f(u.u_hair1, h1.x, h1.y, h1.r, h1.weight);

    const hp = zone.hips || { x: 0.5, y: 0.75, r: 0.16, weight: 0.25 };
    gl.uniform4f(u.u_hips, hp.x, hp.y, hp.r, hp.weight);

    const fc = zone.face || { x: 0.5, y: 0.18, rx: 0.14, ry: 0.10 };
    gl.uniform4f(u.u_face, fc.x, fc.y, fc.rx, fc.ry);

    // Scale spring positions into crisp, realistic UV soft-body displacement
    const S_BUST = 0.032;
    const S_HAIR = 0.024;
    const S_HIPS = 0.014;
    const S_BOOTY = 0.034;
    gl.uniform2f(u.u_bustDispL, state.blx * S_BUST, state.bly * S_BUST);
    gl.uniform2f(u.u_bustDispR, state.brx * S_BUST, state.bry * S_BUST);
    gl.uniform2f(u.u_hairDisp,  state.hx  * S_HAIR, state.hy  * S_HAIR);
    gl.uniform2f(u.u_hipsDisp,  state.px  * S_HIPS, state.py  * S_HIPS);
    gl.uniform1f(u.u_breath, breath);

    // v0.5.16: back-turned booty lobes
    const bt = zone.booty;
    if (bt && bt.left && bt.right) {
      const tw = bt.weight != null ? bt.weight : 1.3;
      gl.uniform4f(u.u_bootyL, bt.left.x, bt.left.y, bt.left.r, tw);
      gl.uniform4f(u.u_bootyR, bt.right.x, bt.right.y, bt.right.r, tw);
      gl.uniform2f(u.u_bootyBand, bt.top != null ? bt.top : 0.56, bt.bottom != null ? bt.bottom : 0.80);
      gl.uniform2f(u.u_bootyDispL, (state.tlx || 0) * S_BOOTY, (state.tly || 0) * S_BOOTY);
      gl.uniform2f(u.u_bootyDispR, (state.trx || 0) * S_BOOTY, (state.try_ || 0) * S_BOOTY);
    } else {
      gl.uniform4f(u.u_bootyL, 0.5, 0.68, 0.08, 0.0);
      gl.uniform4f(u.u_bootyR, 0.5, 0.68, 0.08, 0.0);
      gl.uniform2f(u.u_bootyBand, 0.56, 0.80);
      gl.uniform2f(u.u_bootyDispL, 0, 0);
      gl.uniform2f(u.u_bootyDispR, 0, 0);
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  destroy() {
    if (this.img) { this.img.classList.remove("live-mesh-hidden"); this.img.style.opacity = ""; }
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    if (this.gl) {
      try {
        if (this.tex) this.gl.deleteTexture(this.tex);
        if (this.buf) this.gl.deleteBuffer(this.buf);
        if (this.prog) this.gl.deleteProgram(this.prog);
      } catch (e) {}
    }
    this.gl = null;
    this.ready = false;
  }
}

// ---------------------------------------------------------------------------
// Soft-body spring stage
// ---------------------------------------------------------------------------
const stages = new Set();
let rafId = 0;
let lastT = 0;

class LiveStage {
  constructor(card, img, opts = {}) {
    this.card = card;
    this.img = img;
    this.opts = opts;
    this.champId = opts.champId || null;
    this.zoneKey = "default";
    this.lastImgSrc = "";
    this.zone = getJiggleZone(img.getAttribute("src") || img.src, this.champId);
    this.zoneKey = resolveJiggleZoneKey(img.getAttribute("src") || img.src, this.champId);
    this.lastImgSrc = img.getAttribute("src") || img.src || "";

    // Independent anatomical springs: left bust, right bust, hair, hips
    this.s = {
      blx: 0, bly: 0, vblx: 0, vbly: 0,
      brx: 0, bry: 0, vbrx: 0, vbry: 0,
      hx:  0, hy:  0, vhx:  0, vhy:  0,
      px:  0, py:  0, vpx:  0, vpy:  0,
      // v0.5.16: independent left/right booty springs (back-turned portraits)
      tlx: 0, tly: 0, vtlx: 0, vtly: 0,
      trx: 0, try_: 0, vtrx: 0, vtry: 0,
    };

    this.tiltX = 0; this.tiltY = 0;
    this.pointerX = 0; this.pointerY = 0;
    this.pointerActive = false;
    this.lastPointer = null;
    this.down = null;
    this.t = Math.random() * 10;
    this.phase = Math.random() * Math.PI * 2;
    this.autoTilt = opts.autoTilt !== false;

    this.mesh = new MeshRenderer(card, img);
    this.bind();
    card.classList.add("live-spring");
    img.classList.add("live-spring");
    card.__liveStage = this;
    motion.listeners.add(this);
  }

  syncZone(spriteSrc = null) {
    const src = spriteSrc || this.img.getAttribute("src") || this.img.currentSrc || this.img.src || "";
    this.lastImgSrc = src;
    this.zoneKey = resolveJiggleZoneKey(src, this.champId);
    this.zone = getJiggleZone(src, this.champId);
  }

  setChampion(champId, spriteSrc = null) {
    this.champId = champId || null;
    this.syncZone(spriteSrc);
    if (this.mesh && this.img.complete && this.img.naturalWidth > 0) {
      this.mesh.uploadImage();
    }
  }

  /** General inertial impulse (phone tilt velocity, shake, switch pop). */
  impulse(ix = 0, iy = 0) {
    const st = this.s;
    const w = this.zone.bust && this.zone.bust.weight != null ? this.zone.bust.weight : 1.15;
    // v0.5.12: each breast swings on its own pendulum arc. Lateral motion (ix) adds a subtle
    // outward/inward swing away from / toward the sternum plus a small downward dip, mirrored
    // per side, so the two breasts never shift as one rigid block.
    const lat = Math.abs(ix);
    const swing = 0.20;
    const dip = 0.16;
    st.vblx = clamp(st.vblx + (ix * 1.00 - lat * swing) * w, -18, 18);
    st.vbly = clamp(st.vbly + (iy * 1.08 + lat * dip) * w, -20, 20);
    st.vbrx = clamp(st.vbrx + (ix * 0.86 + lat * swing) * w, -18, 18);
    st.vbry = clamp(st.vbry + (iy * 0.94 + lat * dip * 0.8) * w, -20, 20);
    // Hair lags slightly and sways wider horizontally
    st.vhx  = clamp(st.vhx  + ix * 1.15, -18, 18);
    st.vhy  = clamp(st.vhy  + iy * 0.72, -16, 16);
    // Hips get subtle secondary bounce
    st.vpx  = clamp(st.vpx  + ix * 0.45, -10, 10);
    st.vpy  = clamp(st.vpy  + iy * 0.50, -10, 10);
    // v0.5.16: booty lobes swing independently on back-turned portraits (mirrored outward sway)
    if (this.zone.booty) {
      const bw = this.zone.booty.weight != null ? this.zone.booty.weight : 1.3;
      st.vtlx = clamp(st.vtlx + (ix * 1.00 - lat * swing) * bw, -18, 18);
      st.vtly = clamp(st.vtly + (iy * 1.10 + lat * dip) * bw, -20, 20);
      st.vtrx = clamp(st.vtrx + (ix * 0.86 + lat * swing) * bw, -18, 18);
      st.vtry = clamp(st.vtry + (iy * 0.95 + lat * dip * 0.8) * bw, -20, 20);
    }
  }

  /** Targeted poke impulse at portrait UV (u, v). */
  pokeAtUV(u, v, dx = 0, dy = 0) {
    const st = this.s;
    const z = this.zone;
    const aspect = this.mesh.texW / Math.max(1, this.mesh.texH);
    const invAspect = 1.0 / aspect;

    const dist = (pt) => Math.hypot(u - pt.x, (v - pt.y) * invAspect);
    const dL = dist(z.bust.left);
    const dR = dist(z.bust.right);
    const dH0 = z.hair && z.hair[0] ? dist(z.hair[0]) : 1;
    const dH1 = z.hair && z.hair[1] ? dist(z.hair[1]) : 1;

    // Proximity weights sized to each lobe's own tightened radius, so a poke on one breast
    // is clearly attributed to that breast.
    const rL = (z.bust.left.r || 0.08) * 0.95;
    const rR = (z.bust.right.r || 0.08) * 0.95;
    const wL = Math.exp(-(dL * dL) / (2 * rL * rL));
    const wR = Math.exp(-(dR * dR) / (2 * rR * rR));
    const wH = Math.max(Math.exp(-(dH0 * dH0) / 0.08), Math.exp(-(dH1 * dH1) / 0.08));

    const pushX = dx !== 0 ? dx : (u < 0.5 ? 2.4 : -2.4);
    const pushY = dy !== 0 ? dy : 6.8;

    // v0.5.12: poking the left breast primarily bounces the LEFT breast (and vice versa);
    // the other breast only gets a small sympathetic ripple (~12%).
    const symp = 0.12;
    const boostL = 0.15 + wL * 1.95 + wR * symp;
    const boostR = 0.15 + wR * 1.95 + wL * symp;
    // Poked lobe also gets a tiny outward push away from the sternum
    const outL = wL * 0.9, outR = wR * 0.9;
    st.vblx = clamp(st.vblx + pushX * boostL - outL, -20, 20);
    st.vbly = clamp(st.vbly + pushY * boostL, -22, 22);
    st.vbrx = clamp(st.vbrx + pushX * boostR + outR, -20, 20);
    st.vbry = clamp(st.vbry + pushY * boostR * 0.97, -22, 22);

    const boostH = 0.40 + wH * 1.35;
    st.vhx  = clamp(st.vhx + pushX * 1.15 * boostH, -18, 18);
    st.vhy  = clamp(st.vhy + pushY * 0.55 * boostH, -16, 16);

    st.vpx  = clamp(st.vpx + pushX * 0.35, -10, 10);
    st.vpy  = clamp(st.vpy + pushY * 0.38, -10, 10);

    // v0.5.16: poking one booty lobe bounces mostly that side
    if (z.booty && z.booty.left && z.booty.right) {
      const dTL = dist(z.booty.left);
      const dTR = dist(z.booty.right);
      const rTL = (z.booty.left.r || 0.09) * 1.05;
      const rTR = (z.booty.right.r || 0.09) * 1.05;
      const wTL = Math.exp(-(dTL * dTL) / (2 * rTL * rTL));
      const wTR = Math.exp(-(dTR * dTR) / (2 * rTR * rTR));
      const bTL = 0.12 + wTL * 2.0 + wTR * symp;
      const bTR = 0.12 + wTR * 2.0 + wTL * symp;
      st.vtlx = clamp(st.vtlx + pushX * bTL - wTL * 0.9, -20, 20);
      st.vtly = clamp(st.vtly + pushY * bTL, -22, 22);
      st.vtrx = clamp(st.vtrx + pushX * bTR + wTR * 0.9, -20, 20);
      st.vtry = clamp(st.vtry + pushY * bTR * 0.97, -22, 22);
    }
  }

  pop(strength = 1) {
    // Elastic entrance pop on champion / star switch (bust & hair bounce, frame stays steady!)
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.impulse(dir * 2.6 * strength, 8.2 * strength);
  }

  bind() {
    const card = this.card;
    const img = this.img;

    this.onImgLoad = () => {
      this.syncZone();
      if (this.mesh) this.mesh.uploadImage();
    };
    img.addEventListener("load", this.onImgLoad);

    // Watch src attribute swaps so per-outfit zone & texture stay synced automatically
    this.srcObserver = new MutationObserver(() => {
      this.syncZone();
      if (img.complete && img.naturalWidth > 0 && this.mesh) {
        this.mesh.uploadImage();
      }
    });
    this.srcObserver.observe(img, { attributes: true, attributeFilter: ["src"] });

    const localNorm = (ev) => {
      const r = card.getBoundingClientRect();
      return {
        nx: clamp((ev.clientX - r.left) / Math.max(1, r.width), 0, 1),
        ny: clamp((ev.clientY - r.top) / Math.max(1, r.height), 0, 1),
      };
    };

    this.onDown = (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest("[data-no-jiggle]")) return;
      const { nx, ny } = localNorm(ev);
      this.down = { x: ev.clientX, y: ev.clientY, t: performance.now(), moved: 0 };
      this.lastPointer = { x: ev.clientX, y: ev.clientY, t: performance.now() };
      this.pointerActive = true;
      this.pointerX = -(ny - 0.5) * 11;
      this.pointerY = (nx - 0.5) * 14;

      const puv = this.mesh.screenToPortraitUV(nx, ny);
      this.pokeAtUV(puv.u, puv.v);
      if (needsIOSPermission() && !motion.granted) requestMotionAccess();
    };

    this.onMove = (ev) => {
      const isMouse = ev.pointerType === "mouse";
      if (!this.down && !isMouse) return;
      const { nx, ny } = localNorm(ev);
      this.pointerActive = true;
      this.pointerX = -(ny - 0.5) * 11;
      this.pointerY = (nx - 0.5) * 14;
      const now = performance.now();
      if (this.lastPointer) {
        const dt = Math.max(8, now - this.lastPointer.t) / 1000;
        const vx = (ev.clientX - this.lastPointer.x) / dt;
        const vy = (ev.clientY - this.lastPointer.y) / dt;
        if (this.down) {
          this.down.moved += Math.hypot(ev.clientX - this.lastPointer.x, ev.clientY - this.lastPointer.y);
        }
        const ix = clamp(vx * 0.0055, -5.5, 5.5);
        const iy = clamp(vy * 0.0055, -5.5, 5.5);
        if (this.down) {
          const puv = this.mesh.screenToPortraitUV(nx, ny);
          this.pokeAtUV(puv.u, puv.v, ix * 0.65, iy * 0.65);
        } else {
          this.impulse(ix * 0.45, iy * 0.45);
        }
      }
      this.lastPointer = { x: ev.clientX, y: ev.clientY, t: now };
    };

    this.onUp = (ev) => {
      if (this.down && this.lastPointer && this.down.moved > 6) {
        this.impulse(0, -3.2);
      }
      this.down = null;
      if (ev.pointerType !== "mouse") {
        this.pointerActive = false;
        this.lastPointer = null;
      }
    };

    this.onLeave = () => {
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
    this.img.removeEventListener("load", this.onImgLoad);
    if (this.srcObserver) this.srcObserver.disconnect();
    if (this.mesh) this.mesh.destroy();
    motion.listeners.delete(this);
    stages.delete(this);
    if (c.__liveStage === this) delete c.__liveStage;
  }

  step(dt) {
    const st = this.s;
    const bz = this.zone.bust || { stiffness: 46, damping: 4.6 };
    const kL = bz.stiffness || 46;
    const cL = bz.damping || 4.6;
    // v0.5.12: right bust ~16% lower natural frequency (k scales with freq^2: 0.84^2 ~= 0.706)
    // so left & right bounce noticeably out of phase instead of in lockstep.
    const kR = kL * 0.706;
    const cR = cL * 0.84;

    this.t += dt;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      // Minimal elastic coupling (~12% of spring stiffness) between left & right bust
      const kc = kL * 0.12;
      const coupleX = (st.brx - st.blx) * kc;
      const coupleY = (st.bry - st.bly) * kc;

      // Left bust spring
      st.vblx += (-kL * st.blx - cL * st.vblx + coupleX) * h;
      st.vbly += (-kL * st.bly - cL * st.vbly + coupleY) * h;
      st.blx  += st.vblx * h;
      st.bly  += st.vbly * h;

      // Right bust spring
      st.vbrx += (-kR * st.brx - cR * st.vbrx - coupleX) * h;
      st.vbry += (-kR * st.bry - cR * st.vbry - coupleY) * h;
      st.brx  += st.vbrx * h;
      st.bry  += st.vbry * h;

      // Hair spring (softer, floatier sway)
      st.vhx  += (-22 * st.hx - 2.9 * st.vhx) * h;
      st.vhy  += (-26 * st.hy - 3.2 * st.vhy) * h;
      st.hx   += st.vhx * h;
      st.hy   += st.vhy * h;

      // v0.5.16: left/right booty springs (slightly softer than the bust, right side ~16% lower freq)
      if (this.zone.booty) {
        const tz = this.zone.booty;
        const ktL = tz.stiffness || 40;
        const ctL = tz.damping || 4.1;
        const ktR = ktL * 0.706;
        const ctR = ctL * 0.84;
        const ktc = ktL * 0.12;
        const tcX = (st.trx - st.tlx) * ktc;
        const tcY = (st.try_ - st.tly) * ktc;
        st.vtlx += (-ktL * st.tlx - ctL * st.vtlx + tcX) * h;
        st.vtly += (-ktL * st.tly - ctL * st.vtly + tcY) * h;
        st.tlx  += st.vtlx * h;
        st.tly  += st.vtly * h;
        st.vtrx += (-ktR * st.trx - ctR * st.vtrx - tcX) * h;
        st.vtry += (-ktR * st.try_ - ctR * st.vtry - tcY) * h;
        st.trx  += st.vtrx * h;
        st.try_ += st.vtry * h;
      }

      // Hips spring (tighter secondary follow-through)
      st.vpx  += (-64 * st.px - 6.0 * st.vpx) * h;
      st.vpy  += (-68 * st.py - 6.2 * st.vpy) * h;
      st.px   += st.vpx * h;
      st.py   += st.vpy * h;
    }

    // Clamp displacements so extreme shakes never tear the portrait
    st.blx = clamp(st.blx, -1.35, 1.35);
    st.bly = clamp(st.bly, -1.45, 1.45);
    st.brx = clamp(st.brx, -1.35, 1.35);
    st.bry = clamp(st.bry, -1.45, 1.45);
    st.hx  = clamp(st.hx,  -1.45, 1.45);
    st.hy  = clamp(st.hy,  -1.25, 1.25);
    st.px  = clamp(st.px,  -0.90, 0.90);
    st.py  = clamp(st.py,  -0.90, 0.90);
    st.tlx = clamp(st.tlx, -1.35, 1.35);
    st.tly = clamp(st.tly, -1.45, 1.45);
    st.trx = clamp(st.trx, -1.35, 1.35);
    st.try_ = clamp(st.try_, -1.45, 1.45);

    // Subtle, rock-solid 3D card parallax tilt (NO squash/stretch on the photo!)
    const idle  = this.autoTilt ? Math.sin(this.t * 0.85 + this.phase) : 0;
    const idle2 = this.autoTilt ? Math.cos(this.t * 0.65 + this.phase) : 0;
    const gyroFresh = performance.now() - motion.lastEventAt < 1500;
    let tx, ty;
    if (this.pointerActive) {
      tx = this.pointerX; ty = this.pointerY;
    } else if (gyroFresh) {
      tx = motion.tiltX + idle2 * 0.8; ty = motion.tiltY + idle * 1.1;
    } else {
      tx = idle2 * 2.4; ty = idle * 3.2;
    }
    const k = 1 - Math.exp(-dt * 8.5);
    this.tiltX += (tx - this.tiltX) * k;
    this.tiltY += (ty - this.tiltY) * k;

    this.card.style.transform =
      "perspective(820px) rotateY(" + this.tiltY.toFixed(2) + "deg) rotateX(" + this.tiltX.toFixed(2) + "deg)";

    // Holographic sheen parallax
    this.card.style.setProperty("--sheen-x", (this.tiltY * 3.0).toFixed(2) + "%");
    this.card.style.setProperty("--sheen-y", (-this.tiltX * 2.2).toFixed(2) + "%");

    // Gentle living breathing wave
    const breath = Math.sin(this.t * 1.85 + this.phase);

    // Keep per-sprite zone synced if img.src changed programmatically
    const curSrc = this.img.getAttribute("src") || this.img.src || "";
    if (curSrc && curSrc !== this.lastImgSrc) {
      this.syncZone(curSrc);
    }

    // Render localized WebGL soft-body mesh
    if (this.mesh && this.mesh.ready) {
      if (!this.mesh.texReady && this.img.complete && this.img.naturalWidth > 0) {
        this.mesh.uploadImage();
      }
      this.mesh.draw(this.zone, st, breath);
    }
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
    gyroFresh: performance.now() - motion.lastEventAt < 1500,
    impulseSeq: motion.impulseSeq,
  };
}

/** v0.5.16: pointer/touch sway on the battle canvas feeds the same battle impulse pool as phone motion. */
export function addBattleMotionImpulse(ix = 0, iy = 0) {
  motion.battleIx = clamp(motion.battleIx + ix, -12, 12);
  motion.battleIy = clamp(motion.battleIy + iy, -12, 12);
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
    gyroFresh: performance.now() - motion.lastEventAt < 1500,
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
