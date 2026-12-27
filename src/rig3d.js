// ==================== v0.7.2: 14-BONE SKELETAL RIG — KAELIS GEARHART ====================
// Loads Kaelis Gearhart's sculpted matte-3D TRELLIS 2C .glb model via vendored Three.js +
// GLTFLoader and binds it to the 14-bone THREE.SkinnedMesh skeleton from ./kaelisRig.js.
// Character Info: intro wrench flourish on open, then a looping weight-shift / knee-bounce /
// chest-breathing / wrench-bob idle, with interactive 360° drag-to-spin + tap flourish.
// Battle board: compact skeletal idle + upper-body / wrench throw on every attack, rendered
// through a shared offscreen WebGL canvas (sprite-sheet fallback only while the .glb loads).

import { BONE_DEFS } from "./kaelisRig.js?v=0.7.2";
import {
  buildSkinnedChampion,
  evaluateChampionPose,
  getChampionRigProfile,
  has3DChampionRig,
  CHAMPION_RIG_PROFILES,
} from "./championRig.js?v=0.7.2";

export { has3DChampionRig, CHAMPION_RIG_PROFILES };

const ASSET_V = "?v=0.7.2";

let THREE = null;
let webglOk = null;

function T() {
  if (!THREE && typeof window !== "undefined" && window.THREE) THREE = window.THREE;
  return THREE;
}

export function isRig3DAvailable() {
  if (webglOk !== null) return webglOk;
  if (!T() || !T().GLTFLoader) { webglOk = false; return false; }
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
    webglOk = Boolean(gl);
  } catch (e) {
    webglOk = false;
  }
  return webglOk;
}

// ---------------------------------------------------------------- shared .glb cache (per champion)
const modelCache = new Map(); // id -> { template, promise, failed }

function cacheFor(id) {
  let c = modelCache.get(id);
  if (!c) {
    c = { template: null, promise: null, failed: false };
    modelCache.set(id, c);
  }
  return c;
}

function normalizeLoadedModel(rawScene) {
  const wrap = new THREE.Group();
  rawScene.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.geometry && !obj.geometry.attributes.normal) {
      obj.geometry.computeVertexNormals();
    }
    const hasVC = Boolean(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color);
    if (hasVC && (!obj.material || !obj.material.map)) {
      obj.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.08,
      });
    } else if (obj.material) {
      if (obj.material.map) {
        obj.material.map.encoding = THREE.sRGBEncoding;
        obj.material.map.needsUpdate = true;
      }
      obj.material.roughness = Math.max(obj.material.roughness !== undefined ? obj.material.roughness : 0.72, 0.64);
      obj.material.metalness = Math.min(obj.material.metalness !== undefined ? obj.material.metalness : 0.1, 0.18);
      obj.material.needsUpdate = true;
    }
  });

  // Auto-center X/Z, place boots squarely at y = 0, normalize height to 1.85 units
  const box3 = new THREE.Box3().setFromObject(rawScene);
  const sz = new THREE.Vector3();
  const ctr = new THREE.Vector3();
  box3.getSize(sz);
  box3.getCenter(ctr);
  const scale = 1.85 / Math.max(0.001, sz.y);
  rawScene.scale.setScalar(scale);
  rawScene.position.set(-ctr.x * scale, -box3.min.y * scale, -ctr.z * scale);
  wrap.add(rawScene);
  return wrap;
}

export function preloadChampionGLB(id = "kaelis-gearhart") {
  const profile = getChampionRigProfile(id);
  if (!profile) return Promise.resolve(null);
  const c = cacheFor(id);
  if (c.template) return Promise.resolve(c.template);
  if (c.failed) return Promise.resolve(null);
  if (c.promise) return c.promise;
  if (!isRig3DAvailable()) return Promise.resolve(null);
  const url = profile.url + ASSET_V;

  c.promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error("HTTP " + res.status + " for " + url);
      return res.arrayBuffer();
    })
    .then((buf) => new Promise((resolve) => {
      try {
        const loader = new THREE.GLTFLoader();
        loader.parse(
          buf,
          "",
          (gltf) => {
            c.template = normalizeLoadedModel(gltf.scene);
            resolve(c.template);
          },
          (err) => {
            console.warn("[rig3d] Failed to parse " + id + " GLB:", err);
            c.failed = true;
            resolve(null);
          }
        );
      } catch (e) {
        console.warn("[rig3d] GLTFLoader parse error:", e);
        c.failed = true;
        resolve(null);
      }
    }))
    .catch((err) => {
      console.warn("[rig3d] " + id + " GLB fetch retryable error:", err);
      c.promise = null;
      return null;
    });
  return c.promise;
}

export function preloadKaelisGLB() {
  return preloadChampionGLB("kaelis-gearhart");
}

function templateFor(id) {
  const c = modelCache.get(id);
  return c ? c.template : null;
}

// ---------------------------------------------------------------- v0.7.2 skinned base cache
// One cached base skinned rig built from the untouched GLB template. Every on-screen instance
// gets its own cloned bone hierarchy + its own THREE.Skeleton (geometry & textures are shared,
// since skin attributes are static), so no two meshes ever share a mutated skeleton.
const skinnedBases = new Map(); // champion id -> base skinned rig
const skinnedBaseFailed = new Set();

function getSkinnedBase(template, profile) {
  const id = profile.id;
  if (skinnedBases.has(id) || skinnedBaseFailed.has(id) || !template) return skinnedBases.get(id) || null;
  try {
    const built = buildSkinnedChampion(template, THREE, profile);
    if (!built.meshes.length || built.boneList.length !== BONE_DEFS.length) {
      throw new Error("unexpected skinned rig: meshes=" + built.meshes.length + " bones=" + built.boneList.length);
    }
    skinnedBases.set(id, built);
  } catch (e) {
    console.warn("[rig3d] Could not build " + id + " skeletal rig, using static model:", e);
    skinnedBaseFailed.add(id);
  }
  return skinnedBases.get(id) || null;
}

function cloneSkinnedInstance(base) {
  const root = base.root.clone(true);
  const boneList = BONE_DEFS.map((d) => root.getObjectByName(d.name));
  const bones = {};
  BONE_DEFS.forEach((d, i) => { bones[d.name] = boneList[i]; });
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList);
  const meshes = [];
  const tintables = [];
  root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return;
    obj.material = Array.isArray(obj.material) ? obj.material.map((m) => m.clone()) : obj.material.clone();
    // Fresh skeleton per instance; keep the base bind matrix (identity bind pose).
    obj.bind(skeleton, obj.bindMatrix);
    obj.frustumCulled = false;
    meshes.push(obj);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      tintables.push({
        m,
        color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
        emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
      });
    }
  });
  return {
    root,
    skeleton,
    bones,
    boneList,
    meshes,
    baseHipsPos: boneList[0].position.clone(),
    tintables,
  };
}

function cloneKaelisModel(template) {
  const clone = template.clone(true);
  const tintables = [];
  clone.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.material = obj.material.clone();
    tintables.push({
      m: obj.material,
      color: obj.material.color ? obj.material.color.clone() : new THREE.Color(0xffffff),
      emissive: obj.material.emissive ? obj.material.emissive.clone() : new THREE.Color(0x000000),
    });
  });
  return { model: clone, tintables };
}

// ---------------------------------------------------------------- ground shadow & sparks
function makeShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, "rgba(6, 12, 26, 0.56)");
  grad.addColorStop(0.55, "rgba(6, 12, 26, 0.24)");
  grad.addColorStop(1, "rgba(6, 12, 26, 0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createChampionGLBRig(template, profile) {
  const root = new THREE.Group();

  // Soft circular ground shadow at y = 0
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 1.48),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.006;
  root.add(shadow);

  // Feet-anchored animation pivot (y = 0)
  const body = new THREE.Group();
  root.add(body);

  let tintables = [];
  let modelAttached = false;
  let skel = null; // per-instance 14-bone skeletal rig (null => static fallback clone)
  function attachTemplate(tpl) {
    if (!tpl || modelAttached) return;
    const base = getSkinnedBase(tpl, profile);
    if (base) {
      skel = cloneSkinnedInstance(base);
      body.add(skel.root);
      tintables = skel.tintables;
    } else {
      const built = cloneKaelisModel(tpl);
      body.add(built.model);
      tintables = built.tintables;
    }
    modelAttached = true;
  }
  if (template) attachTemplate(template);

  // Floating 3D golden & cyan sparks
  const sparkCols = profile.sparkColors || [0xffdf73, 0x4ae8ff];
  const sparkMatGold = new THREE.MeshBasicMaterial({ color: sparkCols[0], transparent: true, opacity: 0.9 });
  const sparkMatCyan = new THREE.MeshBasicMaterial({ color: sparkCols[1], transparent: true, opacity: 0.92 });
  const sparkGeo = new THREE.OctahedronGeometry(0.036, 0);
  const sparks = [];
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(sparkGeo, i % 2 === 0 ? sparkMatGold : sparkMatCyan);
    root.add(mesh);
    sparks.push({
      mesh,
      a: (i / 6) * Math.PI * 2,
      r: 0.68 + (i % 3) * 0.14,
      y: 0.45 + (i % 4) * 0.34,
      sp: (i % 2 ? 0.55 : -0.48),
      ph: i * 1.15,
      burst: 0,
    });
  }

  const st = {
    flourishT: -1,
    lastT: -1,
    frozenMix: 0,
    _wasFrozen: false,
    animT: 0,       // profile skeletal clock (restarted by a tap flourish)
    lastSpark: 0,
  };

  function burst() {
    for (const s of sparks) s.burst = 1.0;
  }

  function updateSparksAndTint(t, dt, frozen) {
    st.frozenMix += ((frozen ? 1 : 0) - st.frozenMix) * Math.min(1, dt * 8);
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.burst = Math.max(0, s.burst - dt * 1.6);
      const a = s.a + t * s.sp;
      const rr = s.r + s.burst * 0.34;
      s.mesh.position.set(
        Math.cos(a) * rr,
        s.y + Math.sin(t * 1.7 + s.ph) * 0.08 + s.burst * 0.2,
        Math.sin(a) * rr * 0.8
      );
      s.mesh.rotation.z = t * (i % 2 ? 1.5 : -1.2);
      s.mesh.rotation.y = t * 0.8;
      const sc = (0.72 + 0.28 * Math.sin(t * 3 + s.ph)) * (1 + s.burst * 1.15);
      s.mesh.scale.setScalar(frozen ? sc * 0.7 : sc);
    }
    const fm = st.frozenMix;
    if (fm > 0.001 || st._wasFrozen) {
      const ice = new THREE.Color(0x9fdcff);
      const iceE = new THREE.Color(0x38bdf8);
      for (const tb of tintables) {
        if (tb.m.color) tb.m.color.copy(tb.color).lerp(ice, fm * 0.55);
        if (tb.m.emissive) tb.m.emissive.copy(tb.emissive).lerp(iceE, fm * 0.6);
      }
      st._wasFrozen = fm > 0.001;
    }
  }

  /**
   * Advances the rig.
   *  - Skeletal path (v0.7.2): bones are posed by evaluateKaelisPose; the outer body group stays
   *    unscaled, so the old whole-mesh squash/stretch wobble is gone.
   *  - mode "profile": intro wrench flourish, then looping lively idle.
   *  - mode "battle": compact idle loop + wrench throw while throwProgress is within 0..1.
   */
  function update(t, opts = {}) {
    const { frozen = false, throwProgress = -1, mode = "battle" } = opts;
    const dt = st.lastT < 0 ? 0.016 : Math.min(0.08, Math.max(0.001, t - st.lastT));
    st.lastT = t;

    if (skel) {
      let pose;
      if (mode === "profile") {
        if (!frozen) st.animT += dt;
        if (st.flourishT >= 0) {
          // Tap flourish: replay the intro wrench swing from the top.
          st.animT = 0;
          st.flourishT = -1;
          st.lastSpark = 0;
          burst();
        }
        pose = evaluateChampionPose(skel, st.animT, { mode: "profilePreview", showcaseYaw: false }, profile);
        if (pose.sparkBurst > st.lastSpark + 0.3) burst();
        st.lastSpark = Math.max(st.lastSpark, pose.sparkBurst);
        st.heroYaw = pose.rootYaw - 0.06;
      } else {
        pose = evaluateChampionPose(skel, t, {
          mode: "idle",
          throwProgress: frozen ? -1 : throwProgress,
        }, profile);
        st.heroYaw = 0;
      }
      body.scale.set(1, 1, 1);
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
      const knee = pose.kneeBend || 0;
      let sScale = 1 - knee * 0.12;
      let shadowOpacity = 0.95;
      if (profile.floating) {
        // Hovering: shadow stays on the pedestal and softens as she floats higher
        const lift = pose.lift || 0;
        sScale *= 1 - Math.min(0.3, lift * 0.9);
        shadowOpacity = Math.max(0.45, 0.9 - lift * 1.2);
      }
      shadow.scale.set(sScale, sScale, 1);
      shadow.material.opacity = shadowOpacity;
      updateSparksAndTint(t, dt, frozen);
      st.lastPose = pose;
      return;
    }

    // ---------------- static fallback (only if the skeletal rig could not be built) ----------------
    let hop = 0;
    let flSpin = 0;
    if (st.flourishT >= 0 && !frozen) {
      st.flourishT += dt;
      const p = st.flourishT / 0.85;
      if (p >= 1) {
        st.flourishT = -1;
      } else {
        hop = Math.sin(p * Math.PI) * 0.24;
        flSpin = (1 - Math.cos(p * Math.PI)) * Math.PI;
      }
    }

    let lungeZ = 0;
    let lungePitch = 0;
    let lungeSquash = 0;
    if (throwProgress >= 0 && throwProgress <= 1 && !frozen) {
      if (throwProgress < 0.3) {
        const u = throwProgress / 0.3;
        lungeZ = -0.07 * Math.sin(u * Math.PI * 0.5);
        lungePitch = -0.14 * u;
        lungeSquash = -0.05 * u;
      } else if (throwProgress < 0.62) {
        const u = (throwProgress - 0.3) / 0.32;
        lungeZ = -0.07 + 0.25 * Math.sin(u * Math.PI * 0.5);
        lungePitch = -0.14 + 0.32 * u;
        lungeSquash = 0.07 * Math.sin(u * Math.PI);
      } else {
        const u = (throwProgress - 0.62) / 0.38;
        lungeZ = 0.18 * (1 - u);
        lungePitch = 0.18 * (1 - u);
      }
    }

    const breath = frozen ? 0 : Math.sin(t * 2.5) * 0.024;
    const sy = 1 + breath + hop * 0.28 + lungeSquash;
    const sxz = 1 / Math.sqrt(Math.max(0.75, sy));
    body.scale.set(sxz, sy, sxz);
    body.position.set(0, hop, lungeZ);

    const shift = frozen ? 0 : Math.sin(t * 1.25);
    body.rotation.z = shift * 0.026;
    body.rotation.x = lungePitch + (frozen ? 0 : Math.sin(t * 1.7) * 0.014);
    body.rotation.y = flSpin + (frozen ? 0 : Math.sin(t * 0.85) * 0.075);

    const sScale = 1 - hop * 0.85 + (sy - 1) * 0.5;
    shadow.scale.set(sScale, sScale, 1);
    shadow.material.opacity = Math.max(0.25, 0.95 - hop * 0.9);
    updateSparksAndTint(t, dt, frozen);
  }

  return {
    root,
    body,
    attachTemplate,
    isLoaded() { return modelAttached; },
    isSkeletal() { return Boolean(skel); },
    boneCount() { return skel ? skel.boneList.length : 0; },
    heroYaw() { return st.heroYaw || 0; },
    debugRig() { return skel; },
    animTime() { return st.animT; },
    update,
    flourish() { if (st.flourishT < 0) { st.flourishT = 0; burst(); } },
    triggerThrowFx() { burst(); },
    isFlourishing() { return st.flourishT >= 0; },
  };
}

// ---------------------------------------------------------------- studio lighting & renderer
function addStudioLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff7e6, 0x8b6e4e, 0.92);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff5e0, 1.0);
  key.position.set(2.0, 3.8, 3.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe6ff, 0.74);
  rim.position.set(-2.5, 2.5, -3.0);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe8c8, 0.48);
  fill.position.set(-2.2, 1.0, 2.5);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0xffffff, 0.1));
}

function makeRenderer(canvas, alpha = true) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  if ("outputEncoding" in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  return renderer;
}

// ---------------------------------------------------------------- Character Info 360° stage
export function mountChampionStage(canvas, championId = "kaelis-gearhart", opts = {}) {
  const profile = getChampionRigProfile(championId);
  if (!profile) return null;
  if (!isRig3DAvailable() || !canvas) return null;
  let renderer;
  try {
    renderer = makeRenderer(canvas, true);
  } catch (e) {
    webglOk = false;
    return null;
  }
  const scene = new THREE.Scene();
  addStudioLights(scene);
  const rig = createChampionGLBRig(templateFor(championId), profile);
  scene.add(rig.root);
  if (!templateFor(championId)) {
    preloadChampionGLB(championId).then((tpl) => {
      if (tpl && state.alive) rig.attachTemplate(tpl);
    });
  }

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const defaultYaw = opts.yaw !== undefined ? opts.yaw : 0.14;

  const state = {
    yaw: defaultYaw,
    vel: 0,
    dragging: false,
    lastX: 0,
    lastMoveAt: 0,
    releasedAt: -1e9,
    moved: 0,
    downAt: 0,
    nextFlourish: 6.5,
    raf: 0,
    alive: true,
  };
  const t0 = performance.now();
  let lastNow = t0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(80, Math.round(rect.width || 220));
    const ch = Math.max(80, Math.round(rect.height || 340));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(cw, ch, false);
    }
    camera.aspect = cw / ch;
    const vfov = (camera.fov * Math.PI) / 180;
    const needH = 2.18;
    const needW = 1.65 / camera.aspect;
    const dist = Math.max(needH, needW) / (2 * Math.tan(vfov / 2));
    camera.position.set(0, 1.0, dist);
    camera.lookAt(0, 0.93, 0);
    camera.updateProjectionMatrix();
  }

  function onDown(e) {
    state.dragging = true;
    state.lastX = e.clientX;
    state.moved = 0;
    state.downAt = performance.now();
    state.vel = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.stopPropagation();
  }
  function onMove(e) {
    if (!state.dragging) return;
    const dx = e.clientX - state.lastX;
    state.lastX = e.clientX;
    state.moved += Math.abs(dx);
    const rect = canvas.getBoundingClientRect();
    const k = (Math.PI * 2) / Math.max(120, rect.width * 1.1);
    state.yaw += dx * k;
    const now = performance.now();
    const dtm = Math.max(8, now - (state.lastMoveAt || now - 16)) / 1000;
    state.vel = (dx * k) / dtm;
    state.lastMoveAt = now;
    e.stopPropagation();
  }
  function onUp(e) {
    if (!state.dragging) return;
    state.dragging = false;
    state.releasedAt = (performance.now() - t0) / 1000;
    if (state.moved < 7 && performance.now() - state.downAt < 400) {
      rig.flourish();
    }
    e.stopPropagation();
  }
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);

  function frame(now) {
    if (!state.alive || !canvas.isConnected) { api.destroy(); return; }
    state.raf = requestAnimationFrame(frame);
    const t = (now - t0) / 1000;
    const dt = Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    resize();

    if (!state.dragging) {
      state.yaw += state.vel * dt;
      state.vel *= Math.pow(0.08, dt);
      if (t - state.releasedAt > 2.8 && Math.abs(state.vel) < 0.6) {
        let diff = defaultYaw - state.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        state.yaw += diff * Math.min(1, dt * 1.8);
      }
    }

    // v0.7.2: the skeletal intro wrench flourish plays once on open; afterwards the lively idle
    // loops continuously (a tap on the model replays the flourish). Static fallback keeps the old hop.
    if (t > state.nextFlourish && rig.isLoaded() && !rig.isSkeletal()) {
      rig.flourish();
      state.nextFlourish = t + 7.0;
    }

    rig.update(t, { mode: "profile" });
    rig.root.rotation.y = state.yaw + rig.heroYaw();
    renderer.render(scene, camera);
  }
  state.raf = requestAnimationFrame(frame);

  const api = {
    setYaw(rad) { state.yaw = rad; state.vel = 0; state.releasedAt = 1e9; },
    getYaw() { return state.yaw; },
    isLoaded() { return rig.isLoaded(); },
    isSkeletal() { return rig.isSkeletal(); },
    boneCount() { return rig.boneCount(); },
    animTime() { return rig.animTime(); },
    debugRig() { return rig.debugRig(); },
    flourish() { rig.flourish(); },
    canvas,
    destroy() {
      if (!state.alive) return;
      state.alive = false;
      cancelAnimationFrame(state.raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      renderer.dispose();
    },
  };
  canvas.__kaelisStage = api;
  return api;
}

export function mountKaelisStage(canvas, opts = {}) {
  return mountChampionStage(canvas, "kaelis-gearhart", opts);
}

export function drawKaelisBattle3D(ctx, x, feetY, size, timeSec, opts = {}) {
  return drawChampionBattle3D(ctx, "kaelis-gearhart", x, feetY, size, timeSec, opts);
}

// ---------------------------------------------------------------- shared offscreen battle renderer
const offscreens = new Map(); // champion id -> offscreen renderer + rig
function getOffscreen(championId = "kaelis-gearhart") {
  const profile = getChampionRigProfile(championId);
  if (!profile) return null;
  const existing = offscreens.get(championId);
  if (existing) {
    const tpl = templateFor(championId);
    if (tpl && !existing.rig.isLoaded()) existing.rig.attachTemplate(tpl);
    return existing;
  }
  if (!isRig3DAvailable()) return null;
  preloadChampionGLB(championId);
  const canvas = document.createElement("canvas");
  canvas.width = 220;
  canvas.height = 220;
  let renderer;
  try {
    renderer = makeRenderer(canvas, true);
  } catch (e) {
    webglOk = false;
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(220, 220, false);
  const scene = new THREE.Scene();
  addStudioLights(scene);
  const rig = createChampionGLBRig(templateFor(championId), profile);
  scene.add(rig.root);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const vfov = (camera.fov * Math.PI) / 180;
  // Floating champions sit higher and are wider (staff + tail), so frame a bit more room.
  const frameH = profile.floating ? 2.24 : 2.02;
  const dist = frameH / (2 * Math.tan(vfov / 2));
  camera.position.set(0, profile.floating ? 1.08 : 1.02, dist);
  camera.lookAt(0, profile.floating ? 0.98 : 0.92, 0);
  const off = { canvas, renderer, scene, rig, camera, frozenTimes: new Map() };
  offscreens.set(championId, off);
  return off;
}

/**
 * Renders Kaelis's live 3D .glb model offscreen and blits it onto the 2D battle canvas.
 * Returns false while the .glb is still loading so the caller gracefully falls back to her sprite sheet.
 */
export function drawChampionBattle3D(ctx, championId, x, feetY, size, timeSec, opts = {}) {
  const o = getOffscreen(championId);
  if (!o || !o.rig.isLoaded()) return false;
  const { phaseOffset = 0, aimAngle = -Math.PI / 2, throwProgress = -1, frozen = false, key = "k" } = opts;
  const aimDx = Math.cos(aimAngle);
  const aimYaw = Math.max(-0.42, Math.min(0.42, aimDx * 0.45));
  const rig = o.rig;
  let t = timeSec + phaseOffset * 3.7;
  if (frozen) {
    if (!o.frozenTimes.has(key)) o.frozenTimes.set(key, t);
    t = o.frozenTimes.get(key);
  } else {
    o.frozenTimes.delete(key);
  }
  rig.root.rotation.y = 0.16 - aimYaw;
  rig.update(t, { mode: "battle", frozen, throwProgress: frozen ? -1 : throwProgress });
  o.renderer.render(o.scene, o.camera);
  const draw = size * 1.18;
  ctx.drawImage(o.canvas, x - draw / 2, feetY - draw * 0.91, draw, draw);
  return true;
}

// Kick off background preload right away if WebGL & GLTFLoader are ready
if (typeof window !== "undefined") {
  const kick = () => {
    if (!isRig3DAvailable()) return;
    for (const id of Object.keys(CHAMPION_RIG_PROFILES)) preloadChampionGLB(id);
  };
  if (document.readyState === "complete") kick();
  else window.addEventListener("load", kick, { once: true });
}
