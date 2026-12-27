// ==================== v0.7.2: CHAMPION 3D RIG PROFILES ====================
// Shared 14-bone THREE.SkinnedMesh pipeline for every true-3D .glb Champion.
// Kaelis Gearhart keeps her hand-tuned weights + poses from ./kaelisRig.js.
// Ember Scout (4A Floating Kitsune Flame-Staff) gets her own region weights
// (staff + right arm, free left arm, flowing tail) and a floating levitation idle.
//
// To add a future 3D Champion: add a profile here (model url, skin function or
// "kaelis" weights, pose function, floating flag) and register its id in rig3d.js.

import { BONE_DEFS, buildSkinnedKaelis, evaluateKaelisPose } from "./kaelisRig.js?v=0.7.2";

export { BONE_DEFS };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function bell(t, a, b) {
  if (t <= a || t >= b) return 0;
  const u = (t - a) / (b - a);
  return Math.sin(u * Math.PI);
}
function easeInOut(u) {
  const t = clamp(u, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ---------------------------------------------------------------- Ember Scout skin weights
// Normalized model space: height 1.85, lowest point (boot tip) at y = 0, centered X/Z.
// Front faces +Z. Staff is on screen-left (x < 0), held in her right hand; the fox tail
// flows out to screen-right and behind (x > 0.25, mostly z < 0).
function computeEmberSkinAttributes(posAttr, THREE) {
  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const raw = new Float32Array(14);

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    raw.fill(0);

    // 1. Staff + right arm (screen left). Staff shaft ~ x -0.40..-0.30, head up to y 1.75.
    const staff = smoothstep(-0.25, -0.31, x) * smoothstep(0.14, 0.22, y) * smoothstep(1.80, 1.74, y);
    const armRgeo = smoothstep(-0.13, -0.19, x) * smoothstep(0.80, 0.88, y) * smoothstep(1.34, 1.27, y);
    const armR = Math.max(staff, armRgeo);

    // 2. Left arm + sleeve (screen right), above the tail.
    const armL = smoothstep(0.17, 0.23, x) * smoothstep(0.84, 0.90, y) * smoothstep(1.32, 1.25, y);

    // 3. Tail: screen-right, behind the body, below the hip line.
    const tail = smoothstep(0.24, 0.31, x) * smoothstep(0.04, -0.04, z) * smoothstep(1.02, 0.94, y) * (1 - armL);

    const rest = clamp(1 - armR - armL - tail, 0, 1);

    // Right arm: shoulderR (4) above the elbow, elbowR (5) below; staff rigid to elbowR.
    let elbowRt = smoothstep(1.22, 1.06, y);
    if (staff > 0.5 && (y < 1.24 || x < -0.30)) elbowRt = 1;
    raw[4] = armR * (1 - elbowRt);
    raw[5] = armR * elbowRt;

    // Left arm: shoulderL (6) -> elbowL (7)
    const elbowLt = smoothstep(1.20, 1.04, y);
    raw[6] = armL * (1 - elbowLt);
    raw[7] = armL * elbowLt;

    // Tail follows the hips (with a soft blend into the skirt at its root)
    raw[0] += tail;

    // Legs vs torso
    const legMask = rest * smoothstep(0.86, 0.74, y);
    const upperMask = rest - legMask;
    const isLeft = smoothstep(-0.03, 0.05, x);
    const legR = legMask * (1 - isLeft);
    const legL = legMask * isLeft;
    const kneeT = smoothstep(0.56, 0.42, y);
    const ankleT = smoothstep(0.22, 0.12, y);
    raw[8] = legR * (1 - kneeT);
    raw[9] = legR * kneeT * (1 - ankleT);
    raw[10] = legR * kneeT * ankleT;
    raw[11] = legL * (1 - kneeT);
    raw[12] = legL * kneeT * (1 - ankleT);
    raw[13] = legL * kneeT * ankleT;

    // Torso + head (hair & ears follow the head)
    const tSpine = smoothstep(0.90, 1.06, y);
    const tChest = smoothstep(1.12, 1.26, y);
    const tHead = smoothstep(1.36, 1.46, y);
    raw[0] += upperMask * (1 - tSpine);
    raw[1] += upperMask * tSpine * (1 - tChest);
    raw[2] += upperMask * tChest * (1 - tHead);
    raw[3] += upperMask * tChest * tHead;

    // Top 4 influences, normalized
    const idx4 = [0, 0, 0, 0];
    const w4 = [0, 0, 0, 0];
    for (let b = 0; b < 14; b++) {
      const w = raw[b];
      if (w <= 1e-6) continue;
      for (let k = 0; k < 4; k++) {
        if (w > w4[k]) {
          for (let m = 3; m > k; m--) {
            w4[m] = w4[m - 1];
            idx4[m] = idx4[m - 1];
          }
          w4[k] = w;
          idx4[k] = b;
          break;
        }
      }
    }
    const sum = w4[0] + w4[1] + w4[2] + w4[3];
    const base = i * 4;
    if (sum > 1e-6) {
      const inv = 1 / sum;
      for (let k = 0; k < 4; k++) {
        skinIndices[base + k] = idx4[k];
        skinWeights[base + k] = w4[k] * inv;
      }
    } else {
      skinIndices[base] = 0;
      skinWeights[base] = 1;
    }
  }
  return {
    skinIndex: new THREE.Uint16BufferAttribute(skinIndices, 4),
    skinWeight: new THREE.Float32BufferAttribute(skinWeights, 4),
  };
}

/** Builds the 14-bone skinned rig for a champion profile. */
export function buildSkinnedChampion(template, THREE, profile) {
  const built = buildSkinnedKaelis(template, THREE);
  if (profile && profile.skin === "ember") {
    for (const mesh of built.meshes) {
      const { skinIndex, skinWeight } = computeEmberSkinAttributes(mesh.geometry.attributes.position, THREE);
      mesh.geometry.setAttribute("skinIndex", skinIndex);
      mesh.geometry.setAttribute("skinWeight", skinWeight);
    }
    built.root.name = "emberScoutRigRoot";
  }
  return built;
}

// ---------------------------------------------------------------- Ember Scout floating pose
// Hovering levitation idle: the whole body floats on a slow sine wave above the pedestal,
// legs dangle and drift, torso and arms sway gracefully, tail swishes from the hips.
// Intro (profile): staff rises and twirls in a casting flourish, then settles into the hover.
// Battle attack: staff is drawn back then thrust forward to cast a Burn bolt.
export function evaluateEmberPose(rig, t, opts = {}) {
  const mode = opts.mode || "profilePreview";
  const throwProgress = opts.throwProgress !== undefined ? opts.throwProgress : -1;
  const b = rig.bones;
  const baseHips = rig.baseHipsPos;

  for (let i = 0; i < rig.boneList.length; i++) {
    rig.boneList[i].rotation.set(0, 0, 0);
    rig.boneList[i].scale.set(1, 1, 1);
  }
  b.hips.position.copy(baseHips);

  // Levitation: slow vertical hover + tiny drift
  const hover = Math.sin(t * 1.35);
  const hover2 = Math.sin(t * 0.9 + 1.1);
  const lift = 0.13 + 0.045 * hover;
  b.hips.position.y += lift;
  b.hips.position.x += 0.012 * hover2;

  // Gentle floating sway of the hips
  const sway = Math.sin(t * 0.8);
  let hipRollZ = 0.035 * sway;
  let hipYawY = 0.05 * Math.sin(t * 0.62 + 0.5);
  let hipPitchX = 0.02 * Math.sin(t * 1.35 - 0.6);

  // Breathing
  const breath = Math.sin(t * 2.2);
  const breath01 = 0.5 + 0.5 * breath;
  let spinePitchX = -0.012 * breath;
  let spineRollZ = -0.02 * sway;
  let spineYawY = 0.035 * Math.sin(t * 0.7 + 0.9);
  let chestPitchX = -0.03 * breath;
  let chestRollZ = -0.018 * sway;
  let chestYawY = 0.03 * Math.sin(t * 0.7 + 1.3);
  const chestScaleXZ = 1 + 0.014 * breath01;
  const chestScaleY = 1 + 0.016 * breath01;

  // Head: soft look-around, slight counter-tilt to the sway
  let headPitchX = 0.025 * Math.sin(t * 1.1 - 0.4) - 0.015 * breath;
  let headYawY = 0.10 * Math.sin(t * 0.55 + 0.3);
  let headRollZ = -0.05 * sway + 0.02 * Math.sin(t * 1.3);

  // Staff arm (right): relaxed grip with delayed follow-through of the hover
  const lag = Math.sin(t * 1.35 - 0.7);
  let shRX = -0.05 * lag;
  let shRY = 0.03 * sway;
  let shRZ = -0.04 - 0.035 * Math.sin(t * 1.0 + 0.4);
  let elRX = -0.06 - 0.05 * Math.sin(t * 1.35 - 1.1);
  let elRY = 0.04 * Math.sin(t * 0.9);
  let elRZ = 0.03 * Math.sin(t * 1.2 - 0.5);

  // Free left arm: graceful floating sway
  let shLX = 0.05 * Math.sin(t * 1.05 - 0.3);
  let shLY = -0.03 * sway;
  let shLZ = 0.06 + 0.05 * Math.sin(t * 0.95 + 0.6) + 0.02 * breath01;
  let elLX = -0.10 - 0.06 * Math.sin(t * 1.05 - 0.8);
  let elLZ = 0.04 * Math.sin(t * 0.9 + 0.2);

  // Dangling legs drift in the air (tucked knee sways a little more)
  const drift = Math.sin(t * 1.35 - 0.9);
  let hipR_X = 0.04 * drift;
  let hipL_X = -0.06 + 0.07 * Math.sin(t * 1.35 - 1.2);
  let kneeR_X = 0.06 + 0.04 * Math.sin(t * 1.35 - 1.4);
  let kneeL_X = 0.10 + 0.06 * Math.sin(t * 1.35 - 1.7);
  const ankleR_X = -0.08 + 0.03 * Math.sin(t * 1.35 - 1.8);
  const ankleL_X = -0.05 + 0.04 * Math.sin(t * 1.35 - 2.1);

  let sparkBurst = 0;
  let rootYaw = 0.04;

  // Intro staff flourish (profile only, first ~2.4 s)
  if (mode === "profilePreview") {
    const rise = bell(t, 0.15, 1.7);
    const twirl = bell(t, 0.4, 2.3);
    const settle = bell(t, 1.6, 2.6);
    // Staff arm lifts the crescent staff up and outward, wrist twirls it
    shRX += -0.55 * rise + 0.06 * settle;
    shRZ += -0.30 * rise;
    shRY += 0.18 * twirl;
    elRX += -0.35 * rise;
    elRY += 0.55 * Math.sin(twirl * Math.PI) * twirl;
    elRZ += -0.18 * twirl;
    // Body lifts a touch higher and turns into the flourish
    b.hips.position.y += 0.05 * rise;
    hipYawY += -0.12 * rise + 0.05 * settle;
    chestYawY += -0.10 * rise;
    headYawY += -0.10 * rise;
    headPitchX += -0.06 * rise;
    // Free arm opens outward gracefully
    shLZ += 0.30 * rise;
    elLX += -0.20 * rise;
    // Legs trail elegantly
    hipL_X += -0.08 * rise;
    kneeL_X += 0.10 * rise;
    sparkBurst = Math.pow(bell(t, 0.35, 1.8), 1.2);
  }

  // Battle attack: draw staff back, thrust forward to cast
  let throwAmt = 0;
  if (throwProgress >= 0 && throwProgress <= 1) {
    const p = throwProgress;
    let wind = 0;
    let snap = 0;
    if (p < 0.3) wind = easeInOut(p / 0.3);
    else if (p < 0.58) {
      const u = easeInOut((p - 0.3) / 0.28);
      wind = 1 - u;
      snap = u;
    } else {
      snap = 1 - easeInOut((p - 0.58) / 0.42);
    }
    throwAmt = Math.max(wind, snap);
    shRX += 0.45 * wind - 0.85 * snap;
    shRZ += -0.12 * wind - 0.06 * snap;
    elRX += 0.35 * wind - 0.30 * snap;
    elRY += 0.25 * wind - 0.15 * snap;
    spineYawY += -0.12 * wind + 0.16 * snap;
    chestYawY += -0.16 * wind + 0.22 * snap;
    chestPitchX += -0.05 * wind + 0.10 * snap;
    headYawY += 0.08 * wind - 0.10 * snap;
    shLX += -0.15 * wind + 0.18 * snap;
    shLZ += 0.12 * throwAmt;
    b.hips.position.y += 0.03 * snap;
    hipPitchX += -0.04 * wind + 0.06 * snap;
    if (sparkBurst < snap) sparkBurst = snap;
  }

  b.hips.rotation.set(hipPitchX, hipYawY, hipRollZ);
  b.spine.rotation.set(spinePitchX, spineYawY, spineRollZ);
  b.chest.rotation.set(chestPitchX, chestYawY, chestRollZ);
  b.chest.scale.set(chestScaleXZ, chestScaleY, chestScaleXZ);
  b.head.rotation.set(headPitchX, headYawY, headRollZ);
  b.shoulderR.rotation.set(shRX, shRY, shRZ);
  b.elbowR.rotation.set(elRX, elRY, elRZ);
  b.shoulderL.rotation.set(shLX, shLY, shLZ);
  b.elbowL.rotation.set(elLX, 0, elLZ);

  b.hipR.rotation.set(hipR_X, 0, -hipRollZ * 0.4);
  b.kneeR.rotation.set(kneeR_X, 0, 0);
  b.ankleR.rotation.set(ankleR_X, 0, 0);
  b.hipL.rotation.set(hipL_X, 0, -hipRollZ * 0.4);
  b.kneeL.rotation.set(kneeL_X, 0, 0);
  b.ankleL.rotation.set(ankleL_X, 0, 0);

  return { sparkBurst, rootYaw, kneeBend: 0, lift, throwAmt };
}

export function evaluateChampionPose(rig, t, opts, profile) {
  if (profile && profile.pose === "ember") return evaluateEmberPose(rig, t, opts);
  return evaluateKaelisPose(rig, t, opts);
}

export const CHAMPION_RIG_PROFILES = {
  "kaelis-gearhart": {
    id: "kaelis-gearhart",
    url: "assets/models/kaelis-gearhart.glb",
    skin: "kaelis",
    pose: "kaelis",
    floating: false,
    sparkColors: [0xffdf73, 0x4ae8ff],
  },
  "ember-scout": {
    id: "ember-scout",
    url: "assets/models/ember-scout.glb",
    skin: "ember",
    pose: "ember",
    floating: true,
    sparkColors: [0xffb347, 0xff5a2a],
  },
};

export function getChampionRigProfile(id) {
  return CHAMPION_RIG_PROFILES[id] || null;
}

export function has3DChampionRig(id) {
  return Boolean(CHAMPION_RIG_PROFILES[id]);
}
