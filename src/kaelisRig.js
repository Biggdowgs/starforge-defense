// ==================== KAELIS GEARHART BONE-RIGGED 3D MODULE ====================
// Reusable THREE.SkinnedMesh + THREE.Skeleton builder and procedural animator
// for Kaelis Gearhart (2C Winking Mechanic). Drop-in ready for src/rig3d.js.
//
// Skeleton (14 anatomical bones, world-meter normalized height = 1.85m, feet at y = 0):
//   0: hips      (0.02, 0.86, -0.01)  [root]
//   1: spine     (0.02, 1.06,  0.00)  <- hips
//   2: chest     (0.02, 1.24,  0.01)  <- spine
//   3: head      (0.02, 1.38,  0.01)  <- chest
//   4: shoulderR (-0.15, 1.29, -0.02) <- chest   (screen left, wrench arm)
//   5: elbowR    (-0.27, 1.11, -0.03) <- shoulderR (forearm + hand + rigid wrench)
//   6: shoulderL (+0.18, 1.29, -0.02) <- chest   (screen right)
//   7: elbowL    (+0.29, 1.11, -0.03) <- shoulderL
//   8: hipR      (-0.10, 0.82, -0.01) <- hips
//   9: kneeR     (-0.15, 0.50, -0.02) <- hipR
//  10: ankleR    (-0.22, 0.19, -0.04) <- kneeR
//  11: hipL      (+0.14, 0.82, -0.01) <- hips
//  12: kneeL     (+0.22, 0.50, -0.02) <- hipL
//  13: ankleL    (+0.28, 0.19, -0.04) <- kneeL

export const BONE_DEFS = [
  { name: "hips",      parent: -1, pos: [ 0.02, 0.86, -0.01] },
  { name: "spine",     parent:  0, pos: [ 0.02, 1.06,  0.00] },
  { name: "chest",     parent:  1, pos: [ 0.02, 1.24,  0.01] },
  { name: "head",      parent:  2, pos: [ 0.02, 1.38,  0.01] },
  { name: "shoulderR", parent:  2, pos: [-0.15, 1.29, -0.02] },
  { name: "elbowR",    parent:  4, pos: [-0.25, 1.13, -0.02] },
  { name: "shoulderL", parent:  2, pos: [ 0.18, 1.29, -0.02] },
  { name: "elbowL",    parent:  6, pos: [ 0.29, 1.11, -0.03] },
  { name: "hipR",      parent:  0, pos: [-0.10, 0.82, -0.01] },
  { name: "kneeR",     parent:  8, pos: [-0.15, 0.50, -0.02] },
  { name: "ankleR",    parent:  9, pos: [-0.22, 0.19, -0.04] },
  { name: "hipL",      parent:  0, pos: [ 0.14, 0.82, -0.01] },
  { name: "kneeL",     parent: 11, pos: [ 0.22, 0.50, -0.02] },
  { name: "ankleL",    parent: 12, pos: [ 0.28, 0.19, -0.04] },
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function interpPiecewise(x, xs, ys) {
  if (x <= xs[0]) return ys[0];
  const last = xs.length - 1;
  if (x >= xs[last]) return ys[last];
  for (let i = 0; i < last; i++) {
    if (x >= xs[i] && x <= xs[i + 1]) {
      const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
      return ys[i] + (ys[i + 1] - ys[i]) * t;
    }
  }
  return ys[last];
}

// Compute smooth, region-segmented skin weights for each vertex in normalized
// coordinates (height = 1.85m, boots at y = 0, centered on X/Z).
function computeSkinAttributes(posAttr, THREE) {
  const count = posAttr.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  const raw = new Float32Array(14);

  const cx = 0.02;
  const rSepY = [0.55, 0.90, 1.05, 1.20, 1.34];
  const rSepX = [-0.30, -0.29, -0.21, -0.16, -0.13];
  const lSepY = [0.75, 0.92, 1.06, 1.20, 1.34];
  const lSepX = [0.31, 0.30, 0.23, 0.19, 0.17];

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    raw.fill(0);

    // Ponytail behind back / over right shoulder
    const isPonytail = (y > 1.15 && z < -0.10) || (y > 1.31 && x < -0.21 && z < -0.04);

    // 1. Right arm + brass wrench (screen left, x < 0)
    const xSepR = interpPiecewise(y, rSepY, rSepX);
    let armR = smoothstep(xSepR + 0.028, xSepR - 0.028, x)
             * smoothstep(0.56, 0.62, y)
             * smoothstep(1.36, 1.30, y);
    const wrenchForce = (x < -0.29 && y >= 0.58 && y <= 1.24);
    if (isPonytail && !wrenchForce) armR = 0;
    if (wrenchForce) armR = 1;

    // 2. Left arm (screen right, x > 0)
    const xSepL = interpPiecewise(y, lSepY, lSepX);
    const armL = smoothstep(xSepL - 0.028, xSepL + 0.028, x)
               * smoothstep(0.76, 0.82, y)
               * smoothstep(1.36, 1.30, y);

    const bodyMask = clamp(1 - armR - armL, 0, 1);

    // Right arm: shoulderR (4) -> elbowR (5), with wrench 100% rigid to elbowR
    let elbowRt = smoothstep(1.20, 1.04, y);
    const wrenchRigid = (x < -0.29) && (y < 1.04 || z > 0.10 || z < -0.10);
    if (wrenchRigid) elbowRt = 1;
    raw[4] = armR * (1 - elbowRt);
    raw[5] = armR * elbowRt;

    // Left arm: shoulderL (6) -> elbowL (7)
    const elbowLt = smoothstep(1.20, 1.04, y);
    raw[6] = armL * (1 - elbowLt);
    raw[7] = armL * elbowLt;

    // Legs vs Torso/Head (crotch cleanly at y = 0.80)
    const legMask = bodyMask * smoothstep(0.89, 0.77, y);
    const upperMask = bodyMask - legMask;

    const isLeft = smoothstep(cx - 0.03, cx + 0.03, x);
    const legR = legMask * (1 - isLeft);
    const legL = legMask * isLeft;

    const kneeT = smoothstep(0.56, 0.44, y);
    const ankleT = smoothstep(0.24, 0.14, y);
    const wHip = 1 - kneeT;
    const wKnee = kneeT * (1 - ankleT);
    const wAnkle = kneeT * ankleT;

    raw[8]  = legR * wHip;
    raw[9]  = legR * wKnee;
    raw[10] = legR * wAnkle;

    raw[11] = legL * wHip;
    raw[12] = legL * wKnee;
    raw[13] = legL * wAnkle;

    // Torso + Head: hips (0) -> spine (1) -> chest (2) -> head (3)
    const tSpine = smoothstep(0.92, 1.08, y);
    const tChest = smoothstep(1.12, 1.25, y);
    let tHead = smoothstep(1.33, 1.43, y);

    if (isPonytail) {
      const pBlend = smoothstep(-0.08, -0.14, z);
      tHead = Math.max(tHead, lerp(tHead, 0.90, pBlend));
    }

    const wHips  = 1 - tSpine;
    const wSpine = tSpine * (1 - tChest);
    const wChest = tChest * (1 - tHead);
    const wHead  = tChest * tHead;

    raw[0] += upperMask * wHips;
    raw[1] += upperMask * wSpine;
    raw[2] += upperMask * wChest;
    raw[3] += upperMask * wHead;

    // Pick top 4 bone influences and normalize strictly to 1.0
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

/**
 * Converts a loaded Kaelis GLTF scene into a live bone-rigged THREE.SkinnedMesh rig.
 * @param {THREE.Object3D} rawScene - gltf.scene from GLTFLoader
 * @param {object} THREE - Three.js namespace
 */
export function buildSkinnedKaelis(rawScene, THREE) {
  rawScene.updateMatrixWorld(true);

  // Measure bounding box to normalize height to 1.85m, boots at y = 0, centered X/Z
  const box3 = new THREE.Box3().setFromObject(rawScene);
  const sz = new THREE.Vector3();
  const ctr = new THREE.Vector3();
  box3.getSize(sz);
  box3.getCenter(ctr);
  const scale = 1.85 / Math.max(0.001, sz.y);

  const normMatrix = new THREE.Matrix4().makeTranslation(
    -ctr.x * scale,
    -box3.min.y * scale,
    -ctr.z * scale
  );
  const scaleMatrix = new THREE.Matrix4().makeScale(scale, scale, scale);
  normMatrix.multiply(scaleMatrix);

  // Create 14-bone hierarchy
  const boneList = [];
  const bones = {};
  for (let i = 0; i < BONE_DEFS.length; i++) {
    const def = BONE_DEFS[i];
    const b = new THREE.Bone();
    b.name = def.name;
    if (def.parent === -1) {
      b.position.set(def.pos[0], def.pos[1], def.pos[2]);
    } else {
      const pPos = BONE_DEFS[def.parent].pos;
      b.position.set(
        def.pos[0] - pPos[0],
        def.pos[1] - pPos[1],
        def.pos[2] - pPos[2]
      );
      boneList[def.parent].add(b);
    }
    boneList.push(b);
    bones[def.name] = b;
  }

  const root = new THREE.Group();
  root.name = "kaelisRigRoot";
  root.add(boneList[0]); // hips bone hierarchy

  // CRITICAL: update bone world matrices BEFORE creating Skeleton so boneInverses capture the true bind pose!
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  const meshes = [];

  rawScene.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geom = obj.geometry.clone();
    // Bake node world matrix + normalization into vertex positions
    const bakeMat = new THREE.Matrix4().multiplyMatrices(normMatrix, obj.matrixWorld);
    geom.applyMatrix4(bakeMat);
    if (!geom.attributes.normal) geom.computeVertexNormals();

    const { skinIndex, skinWeight } = computeSkinAttributes(geom.attributes.position, THREE);
    geom.setAttribute("skinIndex", skinIndex);
    geom.setAttribute("skinWeight", skinWeight);

    let mat;
    if (obj.material) {
      mat = obj.material.clone();
      if (mat.map) {
        if ("sRGBEncoding" in THREE) mat.map.encoding = THREE.sRGBEncoding;
        mat.map.needsUpdate = true;
      }
      mat.roughness = Math.max(mat.roughness !== undefined ? mat.roughness : 0.72, 0.62);
      mat.metalness = Math.min(mat.metalness !== undefined ? mat.metalness : 0.10, 0.18);
      if ("skinning" in mat) mat.skinning = true;
      mat.needsUpdate = true;
    } else {
      mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
    }

    const skinned = new THREE.SkinnedMesh(geom, mat);
    skinned.name = obj.name || "kaelisSkinnedMesh";
    skinned.frustumCulled = false;
    root.add(skinned);

    root.updateMatrixWorld(true);
    skinned.bind(skeleton, skinned.matrixWorld);
    meshes.push(skinned);
  });

  const baseHipsPos = boneList[0].position.clone();

  return {
    root,
    skeleton,
    bones,
    boneList,
    meshes,
    baseHipsPos,
  };
}

// Smooth bell curve helper: 0 outside [a, b], peaks to 1 at midpoint
function bell(t, a, b) {
  if (t <= a || t >= b) return 0;
  const u = (t - a) / (b - a);
  return Math.sin(u * Math.PI);
}

// Smooth ease in-out cubic
function easeInOut(u) {
  const t = clamp(u, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Evaluates Kaelis's full skeletal pose at time t (seconds).
 * Keeps feet planted cleanly at y = 0 whenever knees bend via exact cos(theta) hip drop!
 *
 * @param {object} rig - returned by buildSkinnedKaelis
 * @param {number} t - elapsed seconds (0..7 for preview, or continuous)
 * @param {object} opts - { mode?: "profilePreview" | "idle", showcaseYaw?: boolean }
 * @returns {{ sparkBurst: number, rootYaw: number, kneeBend: number }}
 */
export function evaluateKaelisPose(rig, t, opts = {}) {
  const mode = opts.mode || "profilePreview";
  const throwProgress = opts.throwProgress !== undefined ? opts.throwProgress : -1;
  const b = rig.bones;
  const baseHips = rig.baseHipsPos;

  // Reset rotations & scales cleanly
  for (let i = 0; i < rig.boneList.length; i++) {
    rig.boneList[i].rotation.set(0, 0, 0);
    rig.boneList[i].scale.set(1, 1, 1);
  }
  b.hips.position.copy(baseHips);

  // ---- 1. Continuous lively mobile-game idle base (always alive, blended smoothly) ----
  const idleFade = mode === "profilePreview" ? smoothstep(1.5, 2.35, t) : 1.0;

  // Rhythmic knee bounce (~1.35 Hz)
  const bouncePhase = t * Math.PI * 2.55; // ~1.275 cycles/sec
  const bounce01 = 0.5 - 0.5 * Math.cos(bouncePhase); // 0 (tall) -> 1 (bent)
  let kneeL = (0.07 + 0.12 * bounce01) * idleFade;
  let kneeR = (0.07 + 0.12 * bounce01) * idleFade;

  // Playful hip weight shift left-to-right (~0.64 Hz, half bounce freq)
  const swayPhase = t * Math.PI * 1.275;
  const hipSway = Math.sin(swayPhase) * 0.024 * idleFade;
  let hipRollZ = Math.sin(swayPhase) * 0.045 * idleFade;
  let hipYawY = Math.sin(swayPhase * 0.85) * 0.06 * idleFade;

  // Chest breathing (visible ribcage rise + slight expansion)
  const breath = Math.sin(t * 2.9);
  const breath01 = 0.5 + 0.5 * breath;
  let spinePitchX = (0.025 * bounce01 - 0.015 * breath) * idleFade;
  let spineRollZ = -hipRollZ * 0.65;
  let spineYawY = Math.sin(swayPhase + 0.4) * 0.055 * idleFade;

  let chestPitchX = (-0.045 * breath - 0.02 * bounce01) * idleFade;
  let chestRollZ = -hipRollZ * 0.45;
  let chestYawY = Math.sin(swayPhase + 0.8) * 0.045 * idleFade;
  let chestScaleXZ = 1 + (0.018 * breath01) * (0.4 + 0.6 * idleFade);
  let chestScaleY  = 1 + (0.022 * breath01) * (0.4 + 0.6 * idleFade);

  // Head curious tilt & look-around with slight anticipation
  let headPitchX = (0.03 * Math.sin(t * 2.55 - 0.5) - 0.025 * breath) * idleFade;
  let headYawY   = Math.sin(t * 1.15 + 0.3) * 0.13 * idleFade;
  let headRollZ  = Math.sin(t * 1.65 - 0.4) * 0.085 * idleFade;

  // Right arm + brass wrench (follow-through bobbing)
  let shRX = (-0.08 - 0.09 * Math.sin(bouncePhase - 0.35)) * idleFade;
  let shRY = (0.04 * Math.sin(swayPhase)) * idleFade;
  let shRZ = (-0.06 - 0.05 * breath01 - 0.03 * Math.sin(swayPhase)) * idleFade;

  let elRX = (-0.12 - 0.11 * Math.sin(bouncePhase - 0.75)) * idleFade;
  let elRY = (0.06 * Math.sin(t * 2.1 - 0.4)) * idleFade;
  let elRZ = (-0.04 + 0.06 * Math.sin(bouncePhase - 0.9)) * idleFade;

  // Left arm gentle counter-balance sway
  let shLX = (-0.05 + 0.07 * Math.sin(bouncePhase - 0.25)) * idleFade;
  let shLY = (-0.04 * Math.sin(swayPhase)) * idleFade;
  let shLZ = (0.07 + 0.05 * breath01 + 0.04 * Math.sin(swayPhase + 0.5)) * idleFade;

  let elLX = (-0.14 - 0.08 * Math.sin(bouncePhase - 0.65)) * idleFade;
  let elLZ = (0.04 * Math.sin(swayPhase + 0.7)) * idleFade;

  // ---- 2. Energetic Hero Intro Flourish (0.0s - 2.2s in profilePreview) ----
  let sparkBurst = 0;
  let rootYaw = 0.06; // warm slight 3/4 hero angle

  if (mode === "profilePreview") {
    // Phase A (0.0 - 0.45s): Snappy anticipation crouch
    const crouch = bell(t, 0.0, 0.55);
    const crouchPow = crouch * crouch;

    // Phase B (0.30 - 1.55s): Confident hero rise & brass wrench swing flourish!
    const rise = bell(t, 0.32, 1.65);
    const wrenchArc = Math.pow(bell(t, 0.35, 1.75), 0.85);
    const followThrough = bell(t, 1.25, 2.15);

    // Knees: deep snappy crouch -> springy tall pop -> subtle landing cushion
    kneeL += 0.34 * crouchPow + 0.05 * (1 - rise) * (1 - idleFade) + 0.14 * followThrough;
    kneeR += 0.34 * crouchPow + 0.05 * (1 - rise) * (1 - idleFade) + 0.14 * followThrough;

    // Hips & torso: cheeky hip pop + energetic twist into the wrench swing
    const introHipShift = -0.022 * crouch + 0.036 * rise - 0.012 * followThrough;
    b.hips.position.x += introHipShift;
    hipRollZ += -0.05 * crouch + 0.075 * rise - 0.02 * followThrough;
    hipYawY  += -0.10 * crouch + 0.14 * rise;

    spinePitchX += 0.11 * crouch - 0.07 * rise + 0.04 * followThrough;
    spineYawY   += -0.08 * crouch + 0.12 * rise;
    chestPitchX += 0.06 * crouch - 0.11 * rise;
    chestYawY   += -0.06 * crouch + 0.13 * rise;

    // Head: slight dip on crouch, then warm confident tilt & glance toward camera
    headPitchX += 0.08 * crouch - 0.08 * rise + 0.04 * followThrough;
    headYawY   += -0.08 * crouch - 0.16 * rise + 0.06 * followThrough;
    headRollZ  += -0.06 * crouch + 0.14 * rise - 0.04 * followThrough;

    // Right arm + wrench: draw back on crouch, then swing up & forward in a bold arc!
    shRX += 0.15 * crouch - 0.58 * wrenchArc + 0.08 * followThrough;
    shRZ += 0.04 * crouch - 0.32 * wrenchArc - 0.05 * followThrough;
    shRY += -0.08 * crouch + 0.16 * wrenchArc;

    elRX += 0.08 * crouch - 0.38 * wrenchArc - 0.10 * followThrough;
    elRY += 0.20 * wrenchArc;
    elRZ += -0.12 * wrenchArc + 0.08 * followThrough;

    // Left arm balances outward playfully
    shLX += 0.10 * crouch - 0.18 * rise;
    shLZ += 0.06 * crouch + 0.28 * rise + 0.05 * followThrough;
    elLX += -0.08 * crouch - 0.30 * rise;
    elLZ += 0.10 * rise;

    sparkBurst = Math.pow(bell(t, 0.45, 1.50), 1.2);

    // ---- 3. Gentle 3/4 Showcase Sway (4.1s - 6.3s) to prove true 3D ----
    if (opts.showcaseYaw !== false) {
      let yawOffset = 0;
      if (t >= 3.9 && t < 4.75) {
        yawOffset = easeInOut((t - 3.9) / 0.85) * 0.50; // +28.6 deg
      } else if (t >= 4.75 && t < 5.25) {
        yawOffset = 0.50; // brief showcase hold
      } else if (t >= 5.25 && t < 6.05) {
        yawOffset = lerp(0.50, -0.46, easeInOut((t - 5.25) / 0.80)); // sweep to -26.3 deg
      } else if (t >= 6.05 && t <= 6.90) {
        yawOffset = lerp(-0.46, 0, easeInOut((t - 6.05) / 0.85)); // smooth return to hero front
      }
      rootYaw += yawOffset;
    }
  }

  // ---- 4. Apply hip & leg kinematics with exact grounded-foot compensation ----
  const avgKnee = 0.5 * (kneeL + kneeR);
  // Thigh length ~0.32m, shin length ~0.31m => total leg segment ~0.63m
  const hipDrop = -0.63 * (1 - Math.cos(avgKnee));
  b.hips.position.y = baseHips.y + hipDrop;
  b.hips.position.x += hipSway;

  b.hips.rotation.set(0, hipYawY, hipRollZ);

  // Legs: negative X swings thigh forward (+Z), positive 2*theta at knee keeps ankle under hip,
  // negative theta at ankle keeps boot sole flat on y = 0!
  const legSwayZ = -hipSway * 1.05; // keep feet planted when hips shift sideways
  b.hipR.rotation.set(-kneeR, -hipYawY * 0.65, -hipRollZ * 0.85 + legSwayZ);
  b.kneeR.rotation.set(kneeR * 2.0, 0, 0);
  b.ankleR.rotation.set(-kneeR, 0, -legSwayZ * 0.85);

  b.hipL.rotation.set(-kneeL, -hipYawY * 0.65, -hipRollZ * 0.85 + legSwayZ);
  b.kneeL.rotation.set(kneeL * 2.0, 0, 0);
  b.ankleL.rotation.set(-kneeL, 0, -legSwayZ * 0.85);

  // ---- 5. Upper body & arms ----
  b.spine.rotation.set(spinePitchX, spineYawY, spineRollZ);
  b.chest.rotation.set(chestPitchX, chestYawY, chestRollZ);
  b.chest.scale.set(chestScaleXZ, chestScaleY, chestScaleXZ);

  b.head.rotation.set(headPitchX, headYawY, headRollZ);

  b.shoulderR.rotation.set(shRX, shRY, shRZ);
  b.elbowR.rotation.set(elRX, elRY, elRZ);

  b.shoulderL.rotation.set(shLX, shLY, shLZ);
  b.elbowL.rotation.set(elLX, 0, elLZ);

  // ---- 6. v0.6.19 Battle attack: crisp upper-body + wrench throw overlay ----
  // throwProgress 0..1 (wind-up -> snap forward -> settle). Upper body only, feet stay planted.
  let throwAmt = 0;
  if (throwProgress >= 0 && throwProgress <= 1) {
    const p = throwProgress;
    let wind = 0;   // arm drawn back
    let snap = 0;   // arm swung forward / released
    if (p < 0.3) {
      wind = easeInOut(p / 0.3);
    } else if (p < 0.58) {
      const u = easeInOut((p - 0.3) / 0.28);
      wind = 1 - u;
      snap = u;
    } else {
      const u = easeInOut((p - 0.58) / 0.42);
      snap = 1 - u;
    }
    throwAmt = Math.max(wind, snap);
    // Right arm + wrench: cock back over the shoulder, then whip forward and down
    b.shoulderR.rotation.x += 0.62 * wind - 0.95 * snap;
    b.shoulderR.rotation.z += 0.18 * wind - 0.10 * snap;
    b.shoulderR.rotation.y += -0.22 * wind + 0.18 * snap;
    b.elbowR.rotation.x += 0.55 * wind - 0.42 * snap;
    b.elbowR.rotation.y += 0.18 * wind;
    // Torso twists into the throw, head tracks the target
    b.spine.rotation.y += -0.16 * wind + 0.20 * snap;
    b.chest.rotation.y += -0.20 * wind + 0.26 * snap;
    b.chest.rotation.x += -0.06 * wind + 0.12 * snap;
    b.head.rotation.y += 0.10 * wind - 0.12 * snap;
    b.head.rotation.x += -0.04 * wind + 0.06 * snap;
    // Left arm counter-balances
    b.shoulderL.rotation.x += -0.18 * wind + 0.22 * snap;
    b.shoulderL.rotation.z += 0.12 * throwAmt;
    // Small knee dip on release for weight
    b.hips.position.y -= 0.012 * snap;
    if (sparkBurst < snap) sparkBurst = snap;
  }

  return { sparkBurst, rootYaw, kneeBend: avgKnee, throwAmt };
}
