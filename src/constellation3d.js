// ============================================================================
// Starforge Defense v0.7.3 — Interactive 3D Draggable Starforge Constellations
// Real Three.js WebGL starfield, 3D depth nodes, spinning Starforge Core,
// astrolabe rings, drag-to-glide inertia, pinch/wheel zoom, and crisp tap popups.
// ============================================================================

import { FACTION_MAP, CHAMPION_MAP, GAME_VERSION } from "./data.js?v=0.7.4";
import {
  WEB_CX,
  WEB_CY,
  FACTION_SPOKES,
  SKILL_WEB_NODES,
  SKILL_WEB_EDGES,
  SKILL_WEB_NODE_MAP,
  getWebNodeRank,
  isWebNodeAvailable,
  getWebNodeCost,
  computeWebBonuses,
} from "./skillWeb.js?v=0.7.4";

const ASSET_V = "?v=0.7.4";
const WORLD_SCALE = 1 / 17.5;

function toWorld(x, y, z = 0) {
  return {
    x: (x - WEB_CX) * WORLD_SCALE,
    y: -(y - WEB_CY) * WORLD_SCALE,
    z,
  };
}

function getNodeZ(node) {
  if (node.kind === "core") return 3.2;
  if (node.kind === "transcendent") return 2.8;
  if (node.kind === "champion") return 1.5 + (node.ringIdx || 0) * 0.25;
  if (node.kind === "cross") return 1.15;
  return 0.55;
}

function makeGlowTexture(innerHex, outerRgba, size = 128) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.32, outerRgba);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new window.THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeFactionBadgeTexture(spoke, count) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const f = FACTION_MAP[spoke.id] || { icon: "✦", name: spoke.id };

  // Soft outer halo
  const halo = ctx.createRadialGradient(128, 108, 18, 128, 108, 92);
  halo.addColorStop(0, spoke.color + "aa");
  halo.addColorStop(0.65, spoke.color + "28");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 256);

  // Sculpted brass/faction circular medallion
  ctx.beginPath();
  ctx.arc(128, 108, 56, 0, Math.PI * 2);
  const bg = ctx.createRadialGradient(112, 88, 10, 128, 108, 58);
  bg.addColorStop(0, "#1d2b48");
  bg.addColorStop(1, "#090f22");
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = spoke.color;
  ctx.stroke();

  // Inner gold rim
  ctx.beginPath();
  ctx.arc(128, 108, 48, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#f5d078";
  ctx.stroke();

  // Faction icon
  ctx.font = "46px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(f.icon, 128, 110);

  // Label pill underneath
  drawRoundedRect(ctx, 42, 174, 172, 62, 16);
  ctx.fillStyle = "rgba(8, 13, 30, 0.92)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#d4a648";
  ctx.stroke();

  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#e8f0ff";
  ctx.fillText(f.name.toUpperCase(), 128, 195);

  ctx.font = "900 26px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = spoke.color;
  ctx.fillText(String(count), 128, 222);

  const tex = new window.THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function makeNodeCardCanvas(node, rank, stateKind, portraitImg = null) {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const isMax = stateKind === "max";
  const isUnlocked = stateKind === "unlocked" || isMax;
  const isAvail = stateKind === "available";
  const col = node.color || "#38bdf8";

  if (node.kind === "champion") {
    // Sculpted beveled square portrait tile
    const pad = 22;
    const box = size - pad * 2;

    // Outer glow
    if (isUnlocked || isAvail) {
      ctx.save();
      ctx.shadowColor = isMax ? "#facc15" : col;
      ctx.shadowBlur = isUnlocked ? 24 : 14;
      drawRoundedRect(ctx, pad, pad, box, box - 14, 24);
      ctx.fillStyle = "#0e172d";
      ctx.fill();
      ctx.restore();
    }

    // Clip portrait inside frame
    ctx.save();
    drawRoundedRect(ctx, pad + 8, pad + 8, box - 16, box - 30, 18);
    ctx.clip();
    if (portraitImg && portraitImg.complete && portraitImg.naturalWidth > 0) {
      if (!isUnlocked) ctx.filter = isAvail ? "brightness(0.65) saturate(0.75)" : "grayscale(0.95) brightness(0.38)";
      ctx.drawImage(portraitImg, pad + 8, pad + 8, box - 16, box - 30);
      ctx.filter = "none";
    } else {
      const g = ctx.createLinearGradient(pad, pad, pad + box, pad + box);
      g.addColorStop(0, "#1c2d52");
      g.addColorStop(1, "#0a1024");
      ctx.fillStyle = g;
      ctx.fillRect(pad + 8, pad + 8, box - 16, box - 30);
      ctx.font = "68px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.icon || "⚔️", size / 2, size / 2 - 8);
    }
    ctx.restore();

    // Sculpted metallic brass/gold beveled border
    drawRoundedRect(ctx, pad + 4, pad + 4, box - 8, box - 22, 20);
    ctx.lineWidth = 10;
    const borderGrad = ctx.createLinearGradient(0, pad, 0, pad + box);
    if (isUnlocked) {
      borderGrad.addColorStop(0, "#fff2b2");
      borderGrad.addColorStop(0.45, "#e0a93a");
      borderGrad.addColorStop(1, "#855214");
    } else if (isAvail) {
      borderGrad.addColorStop(0, col);
      borderGrad.addColorStop(1, "#334155");
    } else {
      borderGrad.addColorStop(0, "#475569");
      borderGrad.addColorStop(1, "#1e293b");
    }
    ctx.strokeStyle = borderGrad;
    ctx.stroke();

    // Bottom rank / status pill
    drawRoundedRect(ctx, 56, size - 52, size - 112, 38, 12);
    ctx.fillStyle = isUnlocked ? "#111b36" : "rgba(10, 14, 28, 0.94)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isUnlocked ? "#f5c962" : isAvail ? col : "#475569";
    ctx.stroke();

    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isUnlocked ? "#fde047" : isAvail ? "#e0f2fe" : "#94a3b8";
    const lbl = isUnlocked ? "UNLOCKED" : isAvail ? "🪙 " + getWebNodeCost(node, 0, false) : "LOCKED";
    ctx.fillText(lbl, size / 2, size - 33);
  } else if (node.kind === "cross") {
    // 3D Diamond Multi-Level Boost Node
    ctx.save();
    ctx.translate(size / 2, size / 2 - 14);
    ctx.rotate(Math.PI / 4);

    const d = 112;
    if (isUnlocked || isAvail) {
      ctx.shadowColor = isMax ? "#facc15" : col;
      ctx.shadowBlur = 22;
    }
    drawRoundedRect(ctx, -d / 2, -d / 2, d, d, 16);
    const dg = ctx.createLinearGradient(-d / 2, -d / 2, d / 2, d / 2);
    if (isUnlocked) {
      dg.addColorStop(0, col);
      dg.addColorStop(1, "#0f172a");
    } else if (isAvail) {
      dg.addColorStop(0, "#1e3a5f");
      dg.addColorStop(1, "#0b132b");
    } else {
      dg.addColorStop(0, "#1e293b");
      dg.addColorStop(1, "#090d1a");
    }
    ctx.fillStyle = dg;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = isMax ? "#fde047" : isUnlocked ? "#f5c962" : isAvail ? col : "#475569";
    ctx.stroke();
    ctx.restore();

    ctx.font = "44px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = isUnlocked ? 1 : isAvail ? 0.92 : 0.45;
    ctx.fillText(node.icon || "✦", size / 2, size / 2 - 22);
    ctx.globalAlpha = 1;

    // Level pill
    drawRoundedRect(ctx, 64, size - 62, size - 128, 38, 12);
    ctx.fillStyle = "rgba(9, 14, 30, 0.94)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isMax ? "#facc15" : isUnlocked ? col : "#475569";
    ctx.stroke();
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isMax ? "#fde047" : "#f8fafc";
    ctx.fillText(isMax ? "Lv.MAX" : rank + "/" + node.maxRank, size / 2, size - 43);
  } else if (node.kind === "transcendent") {
    // Radiant Gold-Rimmed Transcendent Node
    const r = 82;
    const halo = ctx.createRadialGradient(size / 2, size / 2 - 8, 22, size / 2, size / 2 - 8, 118);
    halo.addColorStop(0, isUnlocked ? "rgba(253,224,71,0.9)" : "rgba(250,204,21,0.42)");
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(size / 2, size / 2 - 10, r, 0, Math.PI * 2);
    const rg = ctx.createRadialGradient(size / 2 - 20, size / 2 - 30, 12, size / 2, size / 2 - 10, r);
    rg.addColorStop(0, isUnlocked ? "#fef08a" : "#3b2c12");
    rg.addColorStop(0.55, isUnlocked ? "#d97706" : "#1c1917");
    rg.addColorStop(1, "#0f0b18");
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = isUnlocked ? "#fef08a" : isAvail ? "#f59e0b" : "#64748b";
    ctx.stroke();

    ctx.font = "60px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("👑", size / 2, size / 2 - 12);

    drawRoundedRect(ctx, 28, size - 52, size - 56, 38, 12);
    ctx.fillStyle = "rgba(18, 11, 28, 0.94)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#facc15";
    ctx.stroke();
    ctx.font = "900 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#fef08a";
    ctx.fillText("TRANSCENDENT", size / 2, size - 33);
  } else {
    // Small circular upgrade orb branching off a Champion
    const r = 74;
    if (isUnlocked || isAvail) {
      const h = ctx.createRadialGradient(size / 2, size / 2 - 10, 14, size / 2, size / 2 - 10, 108);
      h.addColorStop(0, (isMax ? "#facc15" : col) + "99");
      h.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = h;
      ctx.fillRect(0, 0, size, size);
    }
    ctx.beginPath();
    ctx.arc(size / 2, size / 2 - 10, r, 0, Math.PI * 2);
    const cg = ctx.createRadialGradient(size / 2 - 18, size / 2 - 28, 10, size / 2, size / 2 - 10, r);
    cg.addColorStop(0, isUnlocked ? "#233c68" : "#151f38");
    cg.addColorStop(1, "#090e1d");
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = isMax ? "#fde047" : isUnlocked ? col : isAvail ? "#94a3b8" : "#334155";
    ctx.stroke();

    ctx.font = "54px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = isUnlocked ? 1 : isAvail ? 0.9 : 0.45;
    ctx.fillText(node.icon || "⚡", size / 2, size / 2 - 12);
    ctx.globalAlpha = 1;

    drawRoundedRect(ctx, 62, size - 56, size - 124, 38, 12);
    ctx.fillStyle = "rgba(8, 12, 26, 0.94)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isMax ? "#facc15" : isUnlocked ? col : "#475569";
    ctx.stroke();
    ctx.font = "900 22px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = isMax ? "#fde047" : "#f1f5f9";
    ctx.fillText(isMax ? "MAX" : rank + "/" + node.maxRank, size / 2, size - 37);
  }

  return c;
}

export function createConstellation3DView(rootEl, api) {
  const viewport = rootEl.querySelector("#skill-web-viewport");
  const canvas = rootEl.querySelector("#constellation-3d-canvas");
  const drawerEl = rootEl.querySelector("#skill-web-drawer");
  const statsModalEl = rootEl.querySelector("#constellation-stats-modal");
  const summaryEl = rootEl.querySelector("#skill-web-summary");
  const goldValEl = rootEl.querySelector("#const-gold-val");
  const spValEl = rootEl.querySelector("#const-sp-val");
  const btnUnlockAll = rootEl.querySelector("#btn-skill-max-all");
  const btnReset = rootEl.querySelector("#btn-skill-reset");
  const btnClose = rootEl.querySelector("#btn-const-close");
  const btnStats = rootEl.querySelector("#btn-const-stats");
  const btnDeck = rootEl.querySelector("#btn-const-deck");
  const btnZoomIn = rootEl.querySelector("#btn-web-zoom-in");
  const btnZoomOut = rootEl.querySelector("#btn-web-zoom-out");
  const btnCenter = rootEl.querySelector("#btn-web-center");
  const factionBtns = [...rootEl.querySelectorAll(".web-faction-pill")];

  const THREE = window.THREE;
  if (!THREE || !canvas) {
    console.warn("Constellation3D: THREE or canvas missing");
    return { render() {}, focusNode() {}, selectNode() {} };
  }

  // ---- Renderer & Scene ----
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x050816, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050816, 0.0048);

  const camera = new THREE.PerspectiveCamera(48, 390 / 640, 1, 450);

  // Lights for 3D Starforge Core & Astrolabe rings
  scene.add(new THREE.AmbientLight(0xa5c4ff, 0.9));
  const keyLight = new THREE.PointLight(0xffe08a, 2.2, 160);
  keyLight.position.set(18, 26, 48);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x38bdf8, 1.8, 140);
  rimLight.position.set(-28, -18, 30);
  scene.add(rimLight);

  // ---- Deep 3D Parallax Starfield ----
  function addStarLayer(count, zMin, zMax, spread, size, colorHex, opacity) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * spread;
      pos[i * 3 + 1] = (Math.random() - 0.5) * spread;
      pos[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: colorHex, size, transparent: true, opacity, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    return pts;
  }
  const starsFar = addStarLayer(520, -140, -55, 290, 0.95, 0xc7dcff, 0.78);
  const starsMid = addStarLayer(320, -55, -18, 210, 1.25, 0xffe8a3, 0.75);
  const starsNear = addStarLayer(140, -18, -4, 150, 1.45, 0x7dd3fc, 0.65);

  // ---- Nebula Clouds ----
  const nebulaColors = [
    ["rgba(56,189,248,0.22)", "rgba(30,64,175,0.08)"],
    ["rgba(168,85,247,0.24)", "rgba(88,28,135,0.08)"],
    ["rgba(250,204,21,0.16)", "rgba(180,83,9,0.05)"],
    ["rgba(74,222,128,0.16)", "rgba(21,128,61,0.05)"],
    ["rgba(251,113,133,0.18)", "rgba(159,18,57,0.06)"],
  ];
  const nebulaGroup = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const [c1, c2] = nebulaColors[i % nebulaColors.length];
    const tex = makeGlowTexture(c1, c2, 128);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    const ang = (i / 12) * Math.PI * 2;
    const rad = 18 + (i % 3) * 24;
    sp.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, -22 - (i % 4) * 9);
    const sc = 36 + (i % 3) * 16;
    sp.scale.set(sc, sc, 1);
    nebulaGroup.add(sp);
  }
  scene.add(nebulaGroup);

  // ---- Golden Brass 3D Astrolabe Rings around Core ----
  const astrolabeGroup = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.72,
    roughness: 0.28,
    emissive: 0x3a2408,
    emissiveIntensity: 0.35,
  });
  const ringRadii = [11.5, 22.5, 35.5, 49.0];
  const astrolabeRings = ringRadii.map((r, idx) => {
    const geo = new THREE.TorusGeometry(r, idx === 0 ? 0.22 : 0.14, 12, 96);
    const mesh = new THREE.Mesh(geo, brassMat);
    mesh.position.z = -1.8 - idx * 0.4;
    astrolabeGroup.add(mesh);
    return mesh;
  });
  scene.add(astrolabeGroup);

  // ---- Sculpted 3D Center Starforge Core ----
  const coreGroup = new THREE.Group();
  coreGroup.position.set(0, 0, 3.2);
  const crystalGeo = new THREE.OctahedronGeometry(2.35, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.75,
    metalness: 0.25,
    roughness: 0.15,
  });
  const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  crystalMesh.scale.set(0.95, 1.35, 0.95);
  coreGroup.add(crystalMesh);

  const coreFrameGeo = new THREE.OctahedronGeometry(3.05, 0);
  const coreFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf5c962,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
    metalness: 0.85,
    roughness: 0.2,
    wireframe: true,
  });
  const coreFrame = new THREE.Mesh(coreFrameGeo, coreFrameMat);
  coreGroup.add(coreFrame);

  const coreHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeGlowTexture("rgba(255,244,180,0.95)", "rgba(56,189,248,0.45)", 128),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  coreHalo.scale.set(11.5, 11.5, 1);
  coreGroup.add(coreHalo);
  // Invisible raycast sphere for clicking Core
  const coreHit = new THREE.Mesh(
    new THREE.SphereGeometry(3.6, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  coreHit.userData.nodeId = "core-hub";
  coreGroup.add(coreHit);
  scene.add(coreGroup);

  // ---- 5 Live Faction Point Counter Sprites around Core ----
  const factionSprites = new Map();
  for (const spoke of FACTION_SPOKES) {
    const rad = (spoke.angleDeg * Math.PI) / 180;
    const dist = 7.4;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeFactionBadgeTexture(spoke, 0), transparent: true, depthTest: false })
    );
    sp.position.set(Math.cos(rad) * dist, -Math.sin(rad) * dist, 2.4);
    sp.scale.set(4.5, 4.5, 1);
    sp.renderOrder = 5;
    scene.add(sp);
    factionSprites.set(spoke.id, sp);
  }

  // ---- 3D Starlight Connector Beams ----
  const edgeEntries = [];
  for (const edge of SKILL_WEB_EDGES) {
    const a = SKILL_WEB_NODE_MAP[edge.from];
    const b = SKILL_WEB_NODE_MAP[edge.to];
    if (!a || !b) continue;
    const pa = toWorld(a.x, a.y, getNodeZ(a) - 0.15);
    const pb = toWorld(b.x, b.y, getNodeZ(b) - 0.15);
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pa.x, pa.y, pa.z),
      new THREE.Vector3(pb.x, pb.y, pb.z),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.45 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    edgeEntries.push({ edge, a, b, line, mat });
  }

  // ---- Node Sprites + Portrait Preloading + Selection Ring ----
  const portraitCache = new Map();
  let refreshQueued = false;
  function scheduleRefresh() {
    if (refreshQueued) return;
    refreshQueued = true;
    requestAnimationFrame(() => {
      refreshQueued = false;
      refreshSceneTextures();
    });
  }
  const nodeVisuals = new Map();
  const hitMeshes = [coreHit];

  const selRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.15, 32),
    new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
  );
  selRing.visible = false;
  selRing.renderOrder = 20;
  scene.add(selRing);

  for (const node of SKILL_WEB_NODES) {
    if (node.kind === "core") continue;
    const p = toWorld(node.x, node.y, getNodeZ(node));
    const baseScale =
      node.kind === "champion" ? 5.2 :
      node.kind === "transcendent" ? 5.6 :
      node.kind === "cross" ? 4.0 : 2.95;

    const canvasTex = new THREE.CanvasTexture(makeNodeCardCanvas(node, 0, "locked", null));
    const mat = new THREE.SpriteMaterial({ map: canvasTex, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(p.x, p.y, p.z);
    sprite.scale.set(baseScale, baseScale, 1);
    sprite.renderOrder = node.kind === "champion" || node.kind === "transcendent" ? 8 : 6;
    scene.add(sprite);

    const hitRadius = baseScale * 0.56;
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(hitRadius, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.copy(sprite.position);
    hitMesh.userData.nodeId = node.id;
    scene.add(hitMesh);
    hitMeshes.push(hitMesh);

    nodeVisuals.set(node.id, { node, sprite, mat, baseScale, lastKey: "" });

    if (node.kind === "champion" && node.champId) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        portraitCache.set(node.champId, img);
        const entry = nodeVisuals.get(node.id);
        if (entry) entry.lastKey = "";
        scheduleRefresh();
      };
      img.src = "assets/champions/" + node.champId + "_s7.jpg" + ASSET_V;
    }
  }

  // ---- Camera & Inertia State ----
  const cam = {
    x: 0,
    y: 0,
    dist: 42,
    tx: 0,
    ty: 0,
    tdist: 42,
    vx: 0,
    vy: 0,
    minDist: 17,
    maxDist: 92,
  };

  let selectedId = null;
  let dragging = false;
  let movedPx = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  const activePointers = new Map();
  let pinchStartDist = 0;
  let pinchStartCamDist = 42;
  let rafId = 0;
  let lastT = performance.now();

  function clampCameraTargets() {
    cam.tdist = Math.max(cam.minDist, Math.min(cam.maxDist, cam.tdist));
    cam.tx = Math.max(-64, Math.min(64, cam.tx));
    cam.ty = Math.max(-64, Math.min(64, cam.ty));
  }

  function resize() {
    if (!viewport) return;
    const w = Math.max(240, viewport.clientWidth || 390);
    const h = Math.max(320, viewport.clientHeight || 620);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function refreshSceneTextures() {
    const { webRanks, sandbox, gold } = api.getState();
    const bonuses = computeWebBonuses(webRanks);

    if (summaryEl) {
      summaryEl.textContent = bonuses.totalRanks + " / " + bonuses.maxRanks + " Ranks • " + (bonuses.unlockedChamps ? (bonuses.unlockedChamps.size ?? bonuses.unlockedChamps) : 0) + "/20 Champions";
    }
    if (goldValEl) goldValEl.textContent = Number(gold || 0).toLocaleString();
    if (spValEl) spValEl.textContent = sandbox ? "∞" : String(bonuses.totalRanks);
    if (btnUnlockAll) btnUnlockAll.style.display = sandbox ? "" : "none";

    // Update 5 faction point counters
    const factionTotals = {};
    for (const s of FACTION_SPOKES) factionTotals[s.id] = 0;
    for (const node of SKILL_WEB_NODES) {
      if (node.factionId && factionTotals[node.factionId] != null) {
        factionTotals[node.factionId] += getWebNodeRank(node, webRanks);
      }
    }
    for (const spoke of FACTION_SPOKES) {
      const sp = factionSprites.get(spoke.id);
      if (sp) {
        const key = spoke.id + ":" + factionTotals[spoke.id];
        if (sp.userData.lastKey !== key) {
          sp.userData.lastKey = key;
          const oldMap = sp.material.map;
          sp.material.map = makeFactionBadgeTexture(spoke, factionTotals[spoke.id]);
          sp.material.needsUpdate = true;
          if (oldMap) oldMap.dispose();
        }
      }
    }

    // Update node textures
    for (const [id, entry] of nodeVisuals.entries()) {
      const { node, mat } = entry;
      const rank = getWebNodeRank(node, webRanks);
      const avail = isWebNodeAvailable(node, webRanks, sandbox);
      const stateKind = rank >= node.maxRank ? "max" : rank > 0 ? "unlocked" : avail ? "available" : "locked";
      const hasPortrait = node.champId && portraitCache.has(node.champId) ? "1" : "0";
      const key = rank + "|" + stateKind + "|" + hasPortrait + "|" + (sandbox ? 1 : 0);
      if (entry.lastKey !== key) {
        entry.lastKey = key;
        const oldMap = mat.map;
        const c = makeNodeCardCanvas(node, rank, stateKind, node.champId ? portraitCache.get(node.champId) : null);
        mat.map = new THREE.CanvasTexture(c);
        mat.needsUpdate = true;
        if (oldMap) oldMap.dispose();
      }
    }

    // Update edge colors & opacity
    for (const e of edgeEntries) {
      const rA = getWebNodeRank(e.a, webRanks);
      const rB = getWebNodeRank(e.b, webRanks);
      const active = rA > 0 && rB > 0;
      const avail = rA > 0 && isWebNodeAvailable(e.b, webRanks, sandbox);
      if (active) {
        e.mat.color.set(e.edge.color || "#38bdf8");
        e.mat.opacity = 0.92;
      } else if (avail) {
        e.mat.color.set(e.edge.color || "#94a3b8");
        e.mat.opacity = 0.52;
      } else {
        e.mat.color.set(0x283655);
        e.mat.opacity = 0.3;
      }
    }

    // Selection ring position
    if (selectedId) {
      const n = SKILL_WEB_NODE_MAP[selectedId];
      if (n) {
        const p = toWorld(n.x, n.y, getNodeZ(n) + 0.12);
        selRing.position.set(p.x, p.y, p.z);
        const s = n.kind === "core" ? 1.3 : n.kind === "champion" || n.kind === "transcendent" ? 1.15 : 0.78;
        selRing.scale.set(s, s, 1);
        selRing.visible = true;
      }
    } else {
      selRing.visible = false;
    }

    renderDrawer();
  }

  function renderStatsModal() {
    if (!statsModalEl) return;
    const { webRanks } = api.getState();
    const b = computeWebBonuses(webRanks);
    const g = b.global || {};
    const rows = [
      ["⚔️ Global ATK", "+" + Math.round((g.atk || 0) * 100) + "%"],
      ["⚡ Attack Speed", "+" + Math.round((g.speed || 0) * 100) + "%"],
      ["💥 Global Crit DMG", "+" + Math.round((g.critDmg || 0) * 100) + "%"],
      ["🎯 Global Crit Rate", "+" + Math.round((g.crit || 0) * 100) + "%"],
      ["👑 Boss Damage", "+" + Math.round((g.bossDmg || 0) * 100) + "%"],
      ["🔋 Starting SP", "+" + Math.round(g.startSp || 0) + " SP"],
      ["🪙 Gold Gain", "+" + Math.round((g.goldGain || 0) * 100) + "%"],
      ["🌟 Unlocked Roster", (b.unlockedChamps ? (b.unlockedChamps.size ?? b.unlockedChamps) : 0) + " / 20 Champions"],
    ];
    statsModalEl.innerHTML =
      '<div class="const-stats-card">' +
      '<div class="const-stats-head"><h3>✦ Constellation Bonuses</h3><button type="button" class="const-pop-close" id="btn-const-stats-close">✕</button></div>' +
      '<div class="const-stats-grid">' +
      rows.map(([k, v]) => '<div class="const-stat-row"><span>' + k + '</span><strong>' + v + '</strong></div>').join("") +
      '</div></div>';
    statsModalEl.classList.remove("hidden");
    const cBtn = statsModalEl.querySelector("#btn-const-stats-close");
    if (cBtn) cBtn.addEventListener("click", () => statsModalEl.classList.add("hidden"));
  }

  function renderDrawer() {
    if (!drawerEl) return;
    if (!selectedId || !SKILL_WEB_NODE_MAP[selectedId]) {
      drawerEl.classList.add("hidden");
      return;
    }
    const node = SKILL_WEB_NODE_MAP[selectedId];
    const { webRanks, sandbox, gold } = api.getState();
    const rank = getWebNodeRank(node, webRanks);
    const maxRank = node.maxRank || 1;
    const isMax = rank >= maxRank;
    const avail = isWebNodeAvailable(node, webRanks, sandbox);
    const cost = getWebNodeCost(node, rank, sandbox);
    const canAfford = sandbox || gold >= cost;
    const fDef = node.factionId ? FACTION_MAP[node.factionId] : null;
    const champ = node.champId ? CHAMPION_MAP[node.champId] : null;

    const factionPill = fDef
      ? '<span class="const-pill" style="--pcol:' + (node.color || "#38bdf8") + '">' + fDef.icon + " " + fDef.name + "</span>"
      : '<span class="const-pill" style="--pcol:#facc15">✦ Starforge</span>';
    const rankPill = '<span class="const-rank-pill' + (isMax ? " max" : "") + '">' + (isMax ? "Lv.MAX" : "Lv." + rank + "/" + maxRank) + "</span>";

    let bodyHtml = "";
    if ((node.kind === "champion" || node.kind === "transcendent") && champ) {
      const targetTxt = champ.targetMode === "front" ? "Lead" : champ.targetMode === "strong" ? "Strongest" : champ.targetMode === "random" ? "Random" : "Multi";
      bodyHtml =
        '<div class="const-champ-grid">' +
        '<div class="const-mini-stat"><span>⚔️ ATK</span><strong>' + Math.round(champ.baseDmg || 40) + '</strong></div>' +
        '<div class="const-mini-stat"><span>⚡ SPD</span><strong>' + (champ.attackSpeed || 1).toFixed(2) + '/s</strong></div>' +
        '<div class="const-mini-stat"><span>🎯 Target</span><strong>' + targetTxt + '</strong></div>' +
        '<div class="const-mini-stat"><span>💥 Crit</span><strong>' + Math.round((champ.critChance || 0.1) * 100) + '%</strong></div>' +
        '</div>' +
        '<p class="const-pop-desc">' + (champ.role ? "<strong>" + champ.role + "</strong> — " : "") + (node.desc || champ.summary || "") + "</p>";
    } else {
      bodyHtml = '<p class="const-pop-desc">' + (node.desc || "") + "</p>";
    }

    const thumbHtml = champ
      ? '<img class="const-pop-thumb" src="assets/champions/' + champ.id + '_s7.jpg' + ASSET_V + '" alt="' + champ.name + '" />'
      : '<div class="const-pop-ico" style="--pcol:' + (node.color || "#38bdf8") + '">' + (node.icon || "✦") + "</div>";

    const upLabel = isMax
      ? "✓ MAXED"
      : !avail
      ? "🔒 Unlock Parent First"
      : (node.kind === "champion" ? "UNLOCK " : "UPGRADE ") + (sandbox ? "(FREE)" : "🪙 " + cost.toLocaleString());

    drawerEl.innerHTML =
      '<div class="const-pop-card">' +
      '<button type="button" class="const-pop-close" id="btn-const-pop-close" aria-label="Close">✕</button>' +
      '<div class="const-pop-head">' +
      thumbHtml +
      '<div class="const-pop-meta">' +
      '<div class="const-pop-title">' + node.name + "</div>" +
      '<div class="const-pop-badges">' + factionPill + rankPill + "</div>" +
      "</div></div>" +
      bodyHtml +
      '<div class="const-pop-actions">' +
      '<button type="button" class="const-btn-upgrade' + (isMax ? " maxed" : !avail || !canAfford ? " disabled" : "") + '" id="btn-const-upgrade"' + (isMax || !avail || !canAfford ? " disabled" : "") + ">" + upLabel + "</button>" +
      (champ ? '<button type="button" class="const-btn-inspect" id="btn-const-inspect">🔍 Inspect</button>' : "") +
      "</div></div>";

    drawerEl.classList.remove("hidden");

    const closeBtn = drawerEl.querySelector("#btn-const-pop-close");
    if (closeBtn) closeBtn.addEventListener("click", () => { selectedId = null; refreshSceneTextures(); });

    const upBtn = drawerEl.querySelector("#btn-const-upgrade");
    if (upBtn) {
      upBtn.addEventListener("click", () => {
        if (api.onUpgradeNode(node)) refreshSceneTextures();
      });
    }

    const inspBtn = drawerEl.querySelector("#btn-const-inspect");
    if (inspBtn && champ) {
      inspBtn.addEventListener("click", () => api.onViewInDeck(champ.id));
    }
  }

  function focusNode(nodeId, targetDist = 30) {
    const n = SKILL_WEB_NODE_MAP[nodeId];
    if (!n) return;
    selectedId = nodeId;
    const p = toWorld(n.x, n.y, getNodeZ(n));
    cam.tx = p.x;
    cam.ty = p.y - 3.2; // slight lift so bottom tap popup never covers node
    cam.tdist = targetDist;
    clampCameraTargets();
    refreshSceneTextures();
  }

  // ---- Raycast Tap ----
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function pickAtClient(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length > 0) {
      const id = hits[0].object.userData.nodeId;
      if (id) {
        focusNode(id, Math.min(cam.tdist, 34));
        return;
      }
    }
    if (selectedId) {
      selectedId = null;
      refreshSceneTextures();
    }
  }

  // ---- Pointer Drag & Pinch Zoom ----
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      dragging = true;
      movedPx = 0;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      cam.vx = 0;
      cam.vy = 0;
    } else if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchStartCamDist = cam.tdist;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const curDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      cam.tdist = pinchStartCamDist * (pinchStartDist / curDist);
      clampCameraTargets();
      movedPx = 99;
      return;
    }

    if (!dragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    movedPx += Math.hypot(dx, dy);

    const worldPerPx = (cam.dist * 0.00215);
    cam.tx -= dx * worldPerPx;
    cam.ty += dy * worldPerPx;
    cam.vx = -dx * worldPerPx * 0.35;
    cam.vy = dy * worldPerPx * 0.35;
    clampCameraTargets();
  });

  const endPtr = (e) => {
    const wasSingle = activePointers.size === 1 && dragging;
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) dragging = false;
    if (wasSingle && movedPx < 9) {
      pickAtClient(e.clientX, e.clientY);
    }
  };
  canvas.addEventListener("pointerup", endPtr);
  canvas.addEventListener("pointercancel", endPtr);

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    cam.tdist *= e.deltaY > 0 ? 1.12 : 0.89;
    clampCameraTargets();
  }, { passive: false });

  // ---- Buttons ----
  if (btnZoomIn) btnZoomIn.addEventListener("click", () => { cam.tdist *= 0.8; clampCameraTargets(); });
  if (btnZoomOut) btnZoomOut.addEventListener("click", () => { cam.tdist *= 1.24; clampCameraTargets(); });
  if (btnCenter) btnCenter.addEventListener("click", () => { cam.tx = 0; cam.ty = 0; cam.tdist = 42; selectedId = null; refreshSceneTextures(); });
  if (btnUnlockAll) btnUnlockAll.addEventListener("click", () => { api.onUnlockAllSandbox(); refreshSceneTextures(); });
  if (btnReset) btnReset.addEventListener("click", () => { api.onResetWeb(); selectedId = null; refreshSceneTextures(); });
  if (btnStats) btnStats.addEventListener("click", renderStatsModal);
  if (btnDeck) btnDeck.addEventListener("click", () => { if (api.onBackToDeck) api.onBackToDeck(); });
  if (btnClose) btnClose.addEventListener("click", () => { if (api.onClose) api.onClose(); else if (api.onBackToDeck) api.onBackToDeck(); });

  factionBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const fid = btn.dataset.faction;
      const spoke = FACTION_SPOKES.find((s) => s.id === fid);
      if (!spoke) return;
      const rad = (spoke.angleDeg * Math.PI) / 180;
      cam.tx = Math.cos(rad) * 24;
      cam.ty = -Math.sin(rad) * 24;
      cam.tdist = 36;
      clampCameraTargets();
    });
  });

  window.addEventListener("resize", resize);

  // ---- Animation Loop ----
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (!rootEl.classList.contains("active")) return;

    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (!dragging) {
      cam.tx += cam.vx;
      cam.ty += cam.vy;
      cam.vx *= 0.88;
      cam.vy *= 0.88;
      clampCameraTargets();
    }

    const ease = 1 - Math.exp(-dt * 10);
    cam.x += (cam.tx - cam.x) * ease;
    cam.y += (cam.ty - cam.y) * ease;
    cam.dist += (cam.tdist - cam.dist) * ease;

    camera.position.set(cam.x, cam.y - cam.dist * 0.14, cam.dist);
    camera.lookAt(cam.x, cam.y, 0.8);

    // Subtle 3D animations
    crystalMesh.rotation.y += dt * 0.75;
    crystalMesh.rotation.x = Math.sin(now * 0.0012) * 0.18;
    coreFrame.rotation.y -= dt * 0.35;
    coreFrame.rotation.z += dt * 0.22;

    astrolabeRings.forEach((ring, i) => {
      ring.rotation.z += dt * (i % 2 === 0 ? 0.055 : -0.04) * (1 - i * 0.15);
    });
    starsFar.rotation.z += dt * 0.004;
    starsMid.rotation.z -= dt * 0.006;
    if (selRing.visible) selRing.rotation.z += dt * 1.1;

    renderer.render(scene, camera);
  }

  resize();
  refreshSceneTextures();
  rafId = requestAnimationFrame(tick);

  const controller = {
    render() {
      resize();
      refreshSceneTextures();
    },
    focusNode,
    selectNode(id) {
      selectedId = id;
      refreshSceneTextures();
    },
    getCamera() {
      return { x: cam.x, y: cam.y, z: cam.dist, tx: cam.tx, ty: cam.ty };
    },
    dragBy(dx, dy) {
      cam.tx += dx;
      cam.ty += dy;
      clampCameraTargets();
    },
  };

  if (typeof window !== "undefined") window.__constellation3d = controller;
  return controller;
}
