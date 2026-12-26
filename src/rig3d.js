// ==================== v0.6.15: STYLIZED 3D RIGGED CARTOON — KAELIS GEARHART ====================
// Procedural chunky clay/matte 3D cartoon rig built from smooth Three.js geometry
// (local vendored Three.js r149 UMD, window.THREE). Used live in Character Info
// (interactive 360° drag-to-spin + tap flourish) and blitted onto the 2D battle
// canvas from ONE shared lightweight offscreen WebGL renderer.

const V = "?v=0.6.15";
void V;

let THREE = null;
let webglOk = null;

function T() {
  if (!THREE && typeof window !== "undefined" && window.THREE) THREE = window.THREE;
  return THREE;
}

export function isRig3DAvailable() {
  if (webglOk !== null) return webglOk;
  if (!T()) { webglOk = false; return false; }
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl");
    webglOk = Boolean(gl);
  } catch (e) {
    webglOk = false;
  }
  return webglOk;
}

// ---------------------------------------------------------------- materials
const PAL = {
  brass: 0xf2b53c,
  brassLight: 0xffd46a,
  brassDeep: 0xd08a22,
  brassDark: 0xa8651a,
  teal: 0x1f8f8a,
  tealDeep: 0x156b6a,
  slate: 0x2b3446,
  slateLight: 0x3d4a63,
  cyan: 0x3fe3ff,
  cyanDeep: 0x12b8e6,
  glove: 0xc98a2e,
  mouth: 0x5a2a1c,
  tongue: 0xff7a6b,
};

function matte(color, rough = 0.68, metal = 0.18, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra));
}

// ---------------------------------------------------------------- shapes
function gearGeometry(radius, teeth, thickness, holeRatio = 0.34) {
  const shape = new THREE.Shape();
  const root = radius * 0.78;
  const steps = teeth * 4;
  for (let i = 0; i < steps; i++) {
    const seg = i % 4; // 0,1 = tooth tip, 2,3 = gap
    const r = seg === 0 || seg === 1 ? radius : root;
    const a = (i / steps) * Math.PI * 2 + (seg === 1 || seg === 2 ? 0 : 0) ;
    const aa = ((i + (seg === 0 ? 0.0 : 0)) / steps) * Math.PI * 2;
    const x = Math.cos(aa) * r;
    const y = Math.sin(aa) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    void a;
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * holeRatio, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  // lightening holes between hub and rim for the big gears
  if (radius > 0.2 && holeRatio < 0.4) {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const rr = radius * 0.56;
      const h = new THREE.Path();
      h.absarc(Math.cos(a) * rr, Math.sin(a) * rr, radius * 0.1, 0, Math.PI * 2, true);
      shape.holes.push(h);
    }
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.22,
    bevelSize: radius * 0.035,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

function starGeometry(outer, inner, thickness) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: outer * 0.06,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

// Open-end wrench silhouette extruded into chunky 3D.
function wrenchGeometry() {
  const s = new THREE.Shape();
  // drawn pointing up (+Y), handle bottom
  s.moveTo(-0.045, -0.30);
  s.quadraticCurveTo(-0.06, -0.34, 0, -0.345);
  s.quadraticCurveTo(0.06, -0.34, 0.045, -0.30);
  s.lineTo(0.04, 0.12);
  s.quadraticCurveTo(0.13, 0.15, 0.135, 0.25);
  s.quadraticCurveTo(0.135, 0.33, 0.075, 0.37);
  s.lineTo(0.05, 0.30);
  s.lineTo(0.045, 0.235);
  s.lineTo(-0.045, 0.235);
  s.lineTo(-0.05, 0.30);
  s.lineTo(-0.075, 0.37);
  s.quadraticCurveTo(-0.135, 0.33, -0.135, 0.25);
  s.quadraticCurveTo(-0.13, 0.15, -0.04, 0.12);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.025);
  return geo;
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, "rgba(20, 14, 8, 0.55)");
  grd.addColorStop(0.55, "rgba(20, 14, 8, 0.28)");
  grd.addColorStop(1, "rgba(20, 14, 8, 0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function glowTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, "rgba(" + rgb + ",0.85)");
  grd.addColorStop(0.4, "rgba(" + rgb + ",0.32)");
  grd.addColorStop(1, "rgba(" + rgb + ",0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------------------------------------------------------------- rig builder
// v0.6.15 art direction: stylized chibi-heroic 3D HUMANOID female engineer —
// warm skin, expressive cartoon eyes, auburn hair with swaying ponytail, brass
// goggles on her forehead, collared teal engineer tunic with glowing cyan star,
// articulated arms with gloved hands (wrench + spinning cog), legs & boots, and
// 3 counter-rotating golden gears on a brass backpack halo frame.
export function createKaelis3DRig() {
  if (!T()) return null;
  const root = new THREE.Group();
  const body = new THREE.Group(); // squash-and-stretch + hop
  root.add(body);

  const M = {
    skin: matte(0xf6c49a, 0.72, 0.02),
    skinShade: matte(0xe3a67c, 0.74, 0.02),
    blush: matte(0xf28f86, 0.8, 0.0),
    hair: matte(0xa8481f, 0.7, 0.04),
    hairLight: matte(0xc25a28, 0.68, 0.04),
    hairDark: matte(0x8e3d1d, 0.72, 0.04),
    sclera: matte(0xfffdf8, 0.35, 0.0),
    iris: new THREE.MeshStandardMaterial({ color: 0x1fb6d6, emissive: 0x0e7490, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.0 }),
    pupil: matte(0x14202e, 0.3, 0.0),
    lash: matte(0x3a2218, 0.6, 0.0),
    highlight: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    mouth: matte(0x8a2f2a, 0.7, 0.0),
    lip: matte(0xd9554f, 0.6, 0.0),
    brass: matte(PAL.brass, 0.62, 0.28),
    brassLight: matte(PAL.brassLight, 0.58, 0.26),
    brassDeep: matte(PAL.brassDeep, 0.66, 0.28),
    brassDark: matte(PAL.brassDark, 0.7, 0.28),
    lens: new THREE.MeshStandardMaterial({ color: 0x7fe9ff, emissive: 0x22d3ee, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.05 }),
    tunic: matte(0x17807c, 0.74, 0.05),
    tunicDeep: matte(0x156b6a, 0.76, 0.05),
    collar: matte(0xf3ead2, 0.78, 0.0),
    leather: matte(0x7a4a26, 0.78, 0.05),
    leatherLight: matte(0x9a6436, 0.76, 0.05),
    pants: matte(0x3b4258, 0.8, 0.02),
    glove: matte(0x8a5530, 0.76, 0.04),
    boot: matte(0x6b3f20, 0.72, 0.06),
    bootCuff: matte(0xc9913a, 0.64, 0.26),
    star: new THREE.MeshStandardMaterial({ color: 0x4fdcff, emissive: 0x12c8f0, emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.05 }),
    rivet: matte(0xffe08a, 0.5, 0.35),
  };
  const tintables = [];
  for (const k of Object.keys(M)) {
    const m = M[k];
    tintables.push({ m, color: m.color.clone(), emissive: m.emissive ? m.emissive.clone() : null });
  }

  const sph = (r, m, seg = 32) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), m);
  const cyl = (rt, rb, h, m, seg = 28) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  const cap = (r, len, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 24), m);
  const tor = (r, t, m, seg = 36) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, seg), m);

  // ---------------- ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.0),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  root.add(shadow);

  // ---------------- legs & boots (humanoid: thigh, knee, shin, boot)
  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.115, 0.66, 0);
    const thigh = cap(0.078, 0.16, M.pants);
    thigh.position.y = -0.13;
    leg.add(thigh);
    const knee = sph(0.07, M.pants, 20);
    knee.position.y = -0.26;
    leg.add(knee);
    const shin = cap(0.066, 0.1, M.pants);
    shin.position.y = -0.34;
    leg.add(shin);
    const bootShaft = cyl(0.092, 0.084, 0.17, M.boot, 26);
    bootShaft.position.y = -0.47;
    leg.add(bootShaft);
    const cuff = tor(0.094, 0.03, M.bootCuff);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.395;
    leg.add(cuff);
    const foot = sph(0.1, M.boot, 26);
    foot.scale.set(0.95, 0.62, 1.45);
    foot.position.set(0, -0.585, 0.05);
    leg.add(foot);
    const toe = sph(0.07, M.leatherLight, 20);
    toe.scale.set(1.05, 0.6, 0.8);
    toe.position.set(0, -0.59, 0.15);
    leg.add(toe);
    const sole = cyl(0.1, 0.104, 0.035, M.leather, 26);
    sole.scale.set(0.98, 1, 1.45);
    sole.position.set(0, -0.642, 0.05);
    leg.add(sole);
    const buckle = sph(0.022, M.rivet, 10);
    buckle.position.set(side * 0.07, -0.47, 0.06);
    leg.add(buckle);
    body.add(leg);
    return leg;
  }
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // hips / shorts
  const hips = sph(0.2, M.pants, 30);
  hips.scale.set(1.15, 0.62, 0.9);
  hips.position.y = 0.68;
  body.add(hips);

  // ---------------- torso: collared engineer tunic
  const torso = new THREE.Group();
  torso.position.y = 0.7;
  body.add(torso);

  const chest = cap(0.2, 0.2, M.tunic);
  chest.scale.set(1.08, 1.0, 0.82);
  chest.position.y = 0.2;
  torso.add(chest);
  const waist = cyl(0.2, 0.215, 0.12, M.tunicDeep, 30);
  waist.scale.set(1.05, 1, 0.84);
  waist.position.y = 0.03;
  torso.add(waist);

  // leather belt + brass buckle
  const belt = tor(0.205, 0.032, M.leather, 36);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.86, 1);
  belt.position.y = 0.0;
  torso.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.03), M.brassLight);
  buckle.position.set(0, 0.0, 0.18);
  torso.add(buckle);
  // side pouches
  for (const side of [-1, 1]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.05), M.leatherLight);
    pouch.position.set(side * 0.19, -0.02, 0.07);
    torso.add(pouch);
  }

  // collar: cream shirt collar + brass neck ring
  const neck = cyl(0.065, 0.075, 0.1, M.skin, 20);
  neck.position.y = 0.43;
  torso.add(neck);
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.03), M.collar);
    lapel.position.set(side * 0.065, 0.36, 0.15);
    lapel.rotation.z = side * 0.55;
    lapel.rotation.x = -0.25;
    torso.add(lapel);
  }
  const collarBack = tor(0.1, 0.028, M.collar, 28);
  collarBack.rotation.x = Math.PI / 2;
  collarBack.position.y = 0.4;
  torso.add(collarBack);

  // glowing cyan star chest emblem
  const bezel = cyl(0.1, 0.108, 0.03, M.brass, 36);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.2, 0.165);
  torso.add(bezel);
  const starCore = new THREE.Mesh(starGeometry(0.078, 0.034, 0.022), M.star);
  starCore.position.set(0, 0.2, 0.186);
  torso.add(starCore);
  const starHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("80,235,255"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  starHalo.scale.set(0.36, 0.36, 1);
  starHalo.position.set(0, 0.2, 0.2);
  torso.add(starHalo);

  // tunic buttons
  for (const y of [0.08]) {
    const b = sph(0.016, M.brassLight, 10);
    b.position.set(0, y, 0.17);
    torso.add(b);
  }

  // ---------------- brass backpack halo frame with 3 gears (behind shoulders)
  const gearCrown = new THREE.Group();
  gearCrown.position.set(0, 0.3, -0.2);
  torso.add(gearCrown);
  {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.1), M.leather);
    pack.position.set(0, -0.08, -0.02);
    gearCrown.add(pack);
    const packTrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.11), M.brassDeep);
    packTrim.position.set(0, 0.03, -0.02);
    gearCrown.add(packTrim);
    // halo ring frame
    const halo = tor(0.27, 0.018, M.brassDeep, 48);
    halo.position.set(0.02, 0.3, -0.07);
    gearCrown.add(halo);
    for (const side of [-1, 1]) {
      const strut = cyl(0.014, 0.014, 0.26, M.brass, 10);
      strut.position.set(side * 0.1, 0.08, -0.05);
      strut.rotation.z = side * -0.25;
      gearCrown.add(strut);
    }
  }
  const gearDefs = [
    { r: 0.19, teeth: 10, x: -0.17, y: 0.34, z: -0.06, dir: 1, speed: 0.9 },
    { r: 0.14, teeth: 8, x: 0.12, y: 0.46, z: -0.09, dir: -1, speed: 1.2 },
    { r: 0.115, teeth: 8, x: 0.27, y: 0.24, z: -0.05, dir: 1, speed: 1.45 },
  ];
  const gears = gearDefs.map((g, i) => {
    const grp = new THREE.Group();
    grp.position.set(g.x, g.y, g.z);
    const mesh = new THREE.Mesh(gearGeometry(g.r, g.teeth, 0.045), i === 1 ? M.brassLight : M.brass);
    grp.add(mesh);
    const hub = cyl(g.r * 0.2, g.r * 0.2, 0.075, M.teal, 18);
    hub.rotation.x = Math.PI / 2;
    grp.add(hub);
    const axle = cyl(0.018, 0.018, 0.1, M.brassDark, 10);
    axle.rotation.x = Math.PI / 2;
    axle.position.z = 0.04;
    grp.add(axle);
    gearCrown.add(grp);
    return { grp, mesh, dir: g.dir, speed: g.speed };
  });

  // shoulder pads (small brass pauldrons)
  for (const side of [-1, 1]) {
    const p = sph(0.085, M.brass, 24);
    p.scale.set(1.05, 0.75, 1.0);
    p.position.set(side * 0.235, 0.36, 0);
    torso.add(p);
  }

  // ---------------- head
  const head = new THREE.Group();
  head.position.y = 1.2;
  body.add(head);

  const skull = sph(0.3, M.skin, 44);
  skull.scale.set(1.0, 0.98, 0.95);
  skull.position.y = 0.2;
  head.add(skull);
  const jaw = sph(0.22, M.skin, 32);
  jaw.scale.set(1.0, 0.78, 0.9);
  jaw.position.set(0, 0.08, 0.04);
  head.add(jaw);
  for (const side of [-1, 1]) {
    const ear = sph(0.055, M.skin, 18);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(side * 0.295, 0.17, 0);
    head.add(ear);
    const blush = sph(0.05, M.blush, 16);
    blush.scale.set(1.2, 0.6, 0.3);
    blush.position.set(side * 0.17, 0.1, 0.245);
    head.add(blush);
  }
  const nose = sph(0.028, M.skinShade, 14);
  nose.position.set(0, 0.15, 0.285);
  head.add(nose);

  // expressive cartoon eyes
  const lids = [];
  for (const side of [-1, 1]) {
    const ex = side * 0.105;
    const ey = 0.2;
    const white = sph(0.078, M.sclera, 28);
    white.scale.set(0.86, 1.12, 0.5);
    white.position.set(ex, ey, 0.245);
    head.add(white);
    const iris = sph(0.052, M.iris, 24);
    iris.scale.set(0.9, 1.15, 0.4);
    iris.position.set(ex, ey - 0.004, 0.278);
    head.add(iris);
    const pupil = sph(0.028, M.pupil, 18);
    pupil.scale.set(0.9, 1.15, 0.4);
    pupil.position.set(ex, ey - 0.004, 0.292);
    head.add(pupil);
    const hl = sph(0.018, M.highlight, 12);
    hl.position.set(ex - 0.018, ey + 0.028, 0.3);
    head.add(hl);
    const hl2 = sph(0.009, M.highlight, 10);
    hl2.position.set(ex + 0.018, ey - 0.024, 0.3);
    head.add(hl2);
    // upper lash line
    const lash = tor(0.07, 0.011, M.lash, 24);
    lash.geometry = new THREE.TorusGeometry(0.07, 0.011, 8, 24, Math.PI);
    lash.scale.set(0.95, 1.1, 1);
    lash.position.set(ex, ey + 0.005, 0.272);
    head.add(lash);
    // eyelid (skin) drops to blink
    const lidPivot = new THREE.Group();
    lidPivot.position.set(ex, ey, 0.25);
    const lid = sph(0.084, M.skin, 24);
    lid.scale.set(0.9, 1.16, 0.56);
    lidPivot.add(lid);
    const lidLine = tor(0.07, 0.01, M.lash, 20);
    lidLine.geometry = new THREE.TorusGeometry(0.07, 0.01, 8, 20, Math.PI);
    lidLine.rotation.z = Math.PI;
    lidLine.position.set(0, -0.01, 0.03);
    lidPivot.add(lidLine);
    lidPivot.scale.y = 0.001;
    head.add(lidPivot);
    lids.push(lidPivot);
    // eyebrow
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 8, 18, Math.PI * 0.75), M.hairDark);
    brow.rotation.z = Math.PI * 0.12;
    brow.position.set(ex + side * 0.005, ey + 0.105, 0.262);
    head.add(brow);
  }

  // smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 22, Math.PI), M.mouth);
  smile.rotation.z = Math.PI;
  smile.scale.set(1.1, 0.8, 1);
  smile.position.set(0, 0.075, 0.262);
  head.add(smile);

  // ---------------- hair: cap, bangs, side tufts, swaying ponytail
  const hairCap = sph(0.315, M.hair, 40);
  hairCap.scale.set(1.02, 0.98, 0.98);
  hairCap.position.set(0, 0.235, -0.035);
  head.add(hairCap);
  const hairBack = sph(0.29, M.hairDark, 32);
  hairBack.scale.set(1.0, 1.0, 0.7);
  hairBack.position.set(0, 0.17, -0.1);
  head.add(hairBack);
  // bangs
  const bangDefs = [
    { x: -0.17, y: 0.36, z: 0.2, rz: 0.5, s: 0.085 },
    { x: -0.06, y: 0.385, z: 0.235, rz: 0.2, s: 0.095 },
    { x: 0.07, y: 0.38, z: 0.23, rz: -0.25, s: 0.09 },
    { x: 0.18, y: 0.35, z: 0.19, rz: -0.55, s: 0.08 },
  ];
  for (const b of bangDefs) {
    const bang = sph(b.s, M.hairLight, 20);
    bang.scale.set(0.8, 1.35, 0.55);
    bang.position.set(b.x, b.y, b.z);
    bang.rotation.z = b.rz;
    head.add(bang);
  }
  // side locks framing the face
  const sideLocks = [];
  for (const side of [-1, 1]) {
    const lock = new THREE.Group();
    lock.position.set(side * 0.27, 0.3, 0.08);
    const l = cap(0.05, 0.16, M.hair);
    l.position.y = -0.12;
    l.rotation.z = side * 0.12;
    lock.add(l);
    const tip = sph(0.05, M.hairLight, 16);
    tip.scale.set(0.9, 1.1, 0.8);
    tip.position.set(side * 0.03, -0.24, 0.0);
    lock.add(tip);
    head.add(lock);
    sideLocks.push({ lock, side });
  }
  // top tuft
  const tuft = cap(0.035, 0.08, M.hairLight);
  tuft.position.set(-0.04, 0.55, -0.02);
  tuft.rotation.z = 0.5;
  tuft.rotation.x = -0.3;
  head.add(tuft);

  // ponytail (two-segment chain for secondary sway)
  const pony = new THREE.Group();
  pony.position.set(0.02, 0.36, -0.28);
  head.add(pony);
  const ponyTie = tor(0.06, 0.022, M.brass, 20);
  ponyTie.rotation.x = Math.PI / 2.4;
  pony.add(ponyTie);
  const pony1 = new THREE.Group();
  pony.add(pony1);
  {
    const p = cap(0.085, 0.16, M.hair);
    p.position.set(0, -0.08, -0.1);
    p.rotation.x = -0.9;
    pony1.add(p);
  }
  const pony2 = new THREE.Group();
  pony2.position.set(0, -0.14, -0.2);
  pony1.add(pony2);
  {
    const p = cap(0.065, 0.14, M.hairLight);
    p.position.set(0, -0.08, -0.04);
    p.rotation.x = -0.35;
    pony2.add(p);
    const tip = sph(0.05, M.hairLight, 16);
    tip.scale.set(0.8, 1.3, 0.8);
    tip.position.set(0, -0.19, -0.07);
    pony2.add(tip);
  }

  // ---------------- brass goggles on forehead
  const goggles = new THREE.Group();
  goggles.position.set(0, 0.41, 0.0);
  goggles.rotation.x = -0.42;
  head.add(goggles);
  {
    const strap = tor(0.315, 0.026, M.leather, 48);
    strap.rotation.x = Math.PI / 2;
    strap.scale.set(1.0, 1.0, 1);
    goggles.add(strap);
    for (const side of [-1, 1]) {
      const rim = tor(0.078, 0.022, M.brass, 30);
      rim.position.set(side * 0.085, 0.0, 0.29);
      goggles.add(rim);
      const cup = cyl(0.076, 0.08, 0.05, M.brassDeep, 28);
      cup.rotation.x = Math.PI / 2;
      cup.position.set(side * 0.085, 0, 0.275);
      goggles.add(cup);
      const lens = cyl(0.064, 0.064, 0.02, M.lens, 28);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(side * 0.085, 0, 0.3);
      goggles.add(lens);
      const glint = sph(0.014, M.highlight, 8);
      glint.position.set(side * 0.085 - 0.022, 0.024, 0.312);
      goggles.add(glint);
    }
    const br = cyl(0.014, 0.014, 0.04, M.brassDeep, 10);
    br.rotation.z = Math.PI / 2;
    br.position.set(0, 0, 0.3);
    goggles.add(br);
  }

  // ---------------- arms
  function makeArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.25, 0.34, 0);
    torso.add(shoulder);
    const upper = cap(0.058, 0.12, M.tunic);
    upper.position.y = -0.09;
    shoulder.add(upper);
    const elbow = sph(0.056, M.skin, 18);
    elbow.position.y = -0.19;
    shoulder.add(elbow);
    const forearm = new THREE.Group();
    forearm.position.y = -0.19;
    shoulder.add(forearm);
    const fore = cap(0.05, 0.1, M.skin);
    fore.position.y = -0.07;
    forearm.add(fore);
    const cuff = tor(0.058, 0.02, M.bootCuff, 20);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.12;
    forearm.add(cuff);
    const hand = new THREE.Group();
    hand.position.y = -0.17;
    forearm.add(hand);
    const palm = sph(0.068, M.glove, 22);
    palm.scale.set(0.95, 1.05, 1.0);
    hand.add(palm);
    const thumb = sph(0.028, M.glove, 12);
    thumb.position.set(-side * 0.05, 0.02, 0.035);
    hand.add(thumb);
    return { shoulder, forearm, hand };
  }
  const L = makeArm(1);
  const R = makeArm(-1);
  const leftShoulder = L.shoulder;
  const leftForearm = L.forearm;
  const leftHand = L.hand;
  const rightShoulder = R.shoulder;
  const rightForearm = R.forearm;
  const rightHand = R.hand;

  const miniCog = new THREE.Group();
  miniCog.position.set(0.02, -0.03, 0.08);
  leftHand.add(miniCog);
  {
    const cog = new THREE.Mesh(gearGeometry(0.085, 8, 0.03, 0.3), M.brassLight);
    miniCog.add(cog);
    const hub = cyl(0.024, 0.024, 0.05, M.tunic, 14);
    hub.rotation.x = Math.PI / 2;
    miniCog.add(hub);
  }
  leftShoulder.rotation.z = -0.35;
  leftForearm.rotation.x = -0.95;
  leftForearm.rotation.z = 0.3;

  const wrench = new THREE.Group();
  wrench.position.set(0, -0.02, 0.1);
  rightHand.add(wrench);
  {
    const w = new THREE.Mesh(wrenchGeometry(), M.brassDeep);
    w.scale.setScalar(1.45);
    w.position.y = 0.24;
    wrench.add(w);
    const grip = cyl(0.05, 0.05, 0.15, M.tunic, 18);
    grip.position.y = 0.02;
    wrench.add(grip);
    const gripRing = tor(0.05, 0.013, M.brassDeep, 20);
    gripRing.rotation.x = Math.PI / 2;
    gripRing.position.y = 0.095;
    wrench.add(gripRing);
  }
  rightShoulder.rotation.z = 1.95;
  rightForearm.rotation.z = 0.3;
  rightForearm.rotation.x = -0.15;

  // ---------------- particles
  const particles = new THREE.Group();
  root.add(particles);
  const sparkGeo = new THREE.OctahedronGeometry(0.028, 0);
  const sparkMats = [
    new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc23d, emissiveIntensity: 1.1, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: 0x9ff6ff, emissive: 0x38e8ff, emissiveIntensity: 1.1, roughness: 0.4 }),
  ];
  const sparks = [];
  for (let i = 0; i < 12; i++) {
    const isGear = i % 4 === 3;
    const mesh = isGear
      ? new THREE.Mesh(gearGeometry(0.04, 6, 0.014, 0.35), M.brassLight)
      : new THREE.Mesh(sparkGeo, sparkMats[i % 2]);
    particles.add(mesh);
    sparks.push({
      mesh,
      a: (i / 12) * Math.PI * 2,
      r: 0.62 + (i % 3) * 0.1,
      y: 0.35 + ((i * 0.37) % 1.3),
      sp: 0.25 + (i % 5) * 0.07,
      ph: i * 1.7,
      burst: 0,
    });
  }

  // ---------------- animation state
  const st = {
    frozenMix: 0,
    flourishT: -1,
    flourishDur: 1.35,
    wristLag: 0,
    cogLag: 0,
    ponyLag: 0,
    ponyLag2: 0,
    lastT: null,
    frozenClock: 0,
  };

  function burst() {
    for (const s of sparks) s.burst = 1;
  }

  function update(time, opts = {}) {
    const {
      frozen = false,
      throwProgress = -1,
      flourish = false,
      aimYaw = 0,
    } = opts;
    let t = time;
    const dt = st.lastT === null ? 0.016 : Math.max(0.0001, Math.min(0.25, time - st.lastT));
    st.lastT = time;
    if (flourish && st.flourishT < 0) { st.flourishT = 0; burst(); }
    if (frozen) {
      if (st.frozenClock === 0) st.frozenClock = t;
      t = st.frozenClock;
    } else {
      st.frozenClock = 0;
    }
    st.frozenMix += ((frozen ? 1 : 0) - st.frozenMix) * Math.min(1, dt * 8);

    const breath = Math.sin(t * 2.4);
    let sy = 1 + breath * 0.035;
    let hop = Math.max(0, Math.sin(t * 1.2)) * 0.012;
    let spin = 0;
    let fl = 0;
    if (st.flourishT >= 0) {
      st.flourishT += dt;
      const k = st.flourishT / st.flourishDur;
      if (k >= 1) st.flourishT = -1;
      else {
        fl = Math.sin(k * Math.PI);
        hop += fl * 0.28;
        spin = k * Math.PI * 2;
        sy += Math.sin(k * Math.PI * 3) * 0.06 * (1 - k);
      }
    }

    let throwArm = 0;
    let throwTwist = 0;
    let throwLean = 0;
    const throwing = throwProgress >= 0 && !frozen;
    if (throwing) {
      const p = Math.max(0, Math.min(1, throwProgress));
      if (p < 0.3) {
        const k = p / 0.3;
        throwArm = -1.1 * k;
        throwTwist = 0.35 * k;
        sy *= 1 + 0.03 * k;
      } else if (p < 0.58) {
        const k = (p - 0.3) / 0.28;
        const e = 1 - Math.pow(1 - k, 3);
        throwArm = -1.1 + 2.2 * e;
        throwTwist = 0.35 - 0.75 * e;
        throwLean = 0.22 * e;
        sy *= 1.03 - 0.09 * e;
      } else {
        const k = (p - 0.58) / 0.42;
        const d = Math.cos(k * Math.PI * 1.5) * (1 - k);
        throwArm = 1.1 * d;
        throwTwist = -0.4 * d;
        throwLean = 0.22 * (1 - k);
      }
      if (p < 0.05) burst();
    }
    const sxz = 1 / Math.sqrt(Math.max(0.5, sy));

    body.scale.set(sxz, sy, sxz);
    body.position.y = hop;
    body.rotation.y = spin;
    body.rotation.x = throwLean;

    torso.rotation.y = throwTwist + Math.sin(t * 0.7) * 0.04 + aimYaw * 0.35;
    torso.rotation.z = Math.sin(t * 1.2 + 0.5) * 0.02;
    chest.scale.y = 1.0 + breath * 0.02;

    head.rotation.y = Math.sin(t * 0.55) * 0.22 + aimYaw * 0.65;
    head.rotation.z = Math.sin(t * 0.8 + 1.0) * 0.05;
    head.rotation.x = Math.sin(t * 2.4) * 0.025 - (fl > 0 ? fl * 0.15 : 0);
    head.position.y = 1.2 + Math.sin(t * 2.4 + 0.6) * 0.008;

    // hair secondary motion
    const ponyTarget = Math.sin(t * 2.4 - 0.9) * 0.12 + hop * 0.9 + (fl > 0 ? fl * 0.5 : 0) + (throwing ? throwLean * 0.8 : 0);
    st.ponyLag += (ponyTarget - st.ponyLag) * Math.min(1, dt * 6);
    st.ponyLag2 += (st.ponyLag - st.ponyLag2) * Math.min(1, dt * 5);
    pony1.rotation.x = st.ponyLag;
    pony1.rotation.z = Math.sin(t * 1.3) * 0.1;
    pony2.rotation.x = (st.ponyLag2 - st.ponyLag) * 1.4 + Math.sin(t * 2.4 - 1.6) * 0.1;
    pony2.rotation.z = Math.sin(t * 1.3 - 0.8) * 0.12;
    for (const sl of sideLocks) sl.lock.rotation.x = Math.sin(t * 2.4 - 0.7) * 0.06 + st.ponyLag * 0.3;
    tuft.rotation.z = 0.5 + Math.sin(t * 2.4 - 0.5) * 0.08;

    // blinking
    const cyc = t % 3.2;
    const blinkShape = (x) => (x < 0 || x > 0.16 ? 0 : Math.sin((x / 0.16) * Math.PI));
    let blink = blinkShape(cyc - 2.9);
    const dbl = Math.floor(t / 3.2) % 3 === 2;
    if (dbl) blink = Math.max(blink, blinkShape(cyc - 3.1));
    if (frozen) blink = 0;
    for (const lp of lids) lp.scale.y = Math.max(0.001, blink);

    for (const g of gears) {
      g.mesh.rotation.z = t * g.speed * g.dir + (fl > 0 ? fl * 2 * g.dir : 0);
    }
    gearCrown.rotation.z = Math.sin(t * 1.1) * 0.02;

    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    M.star.emissiveIntensity = frozen ? 0.6 : 0.95 + pulse * 0.7;
    const hs = 0.32 + pulse * 0.08;
    starHalo.scale.set(hs, hs, 1);
    starCore.rotation.z = Math.sin(t * 0.9) * 0.08;

    leftShoulder.rotation.z = -0.35 - Math.sin(t * 1.6) * 0.07 - fl * 0.6;
    leftShoulder.rotation.x = Math.sin(t * 1.1) * 0.08;
    leftForearm.rotation.x = -0.95 + Math.sin(t * 1.6 + 0.8) * 0.1;
    miniCog.rotation.z = t * 2.2;
    const cogTarget = Math.sin(t * 1.6 + 0.4) * 0.25;
    st.cogLag += (cogTarget - st.cogLag) * Math.min(1, dt * 5);
    miniCog.rotation.x = st.cogLag;
    miniCog.rotation.y = Math.sin(t * 0.9) * 0.3;

    const swing = Math.sin(t * 2.0) * 0.14;
    let sh = 1.95 + swing + throwArm;
    if (fl > 0 && !throwing) sh += Math.sin(st.flourishT * 18) * 0.25 * fl;
    rightShoulder.rotation.z = sh;
    rightShoulder.rotation.x = throwing ? -0.3 * Math.sin(Math.min(1, Math.max(0, throwProgress)) * Math.PI) : Math.sin(t * 1.3) * 0.05;
    rightForearm.rotation.z = 0.3 + Math.sin(t * 2.0 - 0.6) * 0.1;
    const wristTarget = Math.sin(t * 2.0 - 1.1) * 0.26 + (throwing ? throwArm * 0.35 : 0);
    st.wristLag += (wristTarget - st.wristLag) * Math.min(1, dt * 7);
    if (fl > 0 && !throwing) {
      wrench.rotation.z = st.flourishT * 14 * fl;
    } else {
      wrench.rotation.z += (st.wristLag - wrench.rotation.z) * Math.min(1, dt * 10);
    }
    wrench.rotation.x = Math.sin(t * 1.4) * 0.08;

    const shift = Math.sin(t * 1.2);
    leftLeg.rotation.z = shift * 0.025;
    rightLeg.rotation.z = shift * 0.025;
    leftLeg.rotation.x = Math.max(0, shift) * 0.03;
    rightLeg.rotation.x = Math.max(0, -shift) * 0.03;
    body.rotation.z = shift * 0.022;

    const sScale = 1 - hop * 0.9 + (sy - 1) * 0.6;
    shadow.scale.set(sScale, sScale, 1);
    shadow.material.opacity = 1 - hop * 0.8;

    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      s.burst = Math.max(0, s.burst - dt * 1.6);
      const a = s.a + t * s.sp;
      const rr = s.r + s.burst * 0.35;
      s.mesh.position.set(Math.cos(a) * rr, s.y + Math.sin(t * 1.7 + s.ph) * 0.08 + s.burst * 0.2, Math.sin(a) * rr * 0.8);
      s.mesh.rotation.z = t * (i % 2 ? 1.5 : -1.2);
      s.mesh.rotation.y = t * 0.8;
      const sc = (0.75 + 0.25 * Math.sin(t * 3 + s.ph)) * (1 + s.burst * 1.2);
      s.mesh.scale.setScalar(frozen ? sc * 0.8 : sc);
    }

    const fm = st.frozenMix;
    if (fm > 0.001 || st._wasFrozen) {
      const ice = new THREE.Color(0x9fdcff);
      const iceE = new THREE.Color(0x38bdf8);
      for (const tb of tintables) {
        tb.m.color.copy(tb.color).lerp(ice, fm * 0.6);
        if (tb.emissive) tb.m.emissive.copy(tb.emissive).lerp(iceE, fm * 0.7);
      }
      st._wasFrozen = fm > 0.001;
    }
  }

  return {
    root,
    body,
    head,
    torso,
    update,
    flourish() { if (st.flourishT < 0) { st.flourishT = 0; burst(); } },
    triggerThrowFx() { burst(); },
    isFlourishing() { return st.flourishT >= 0; },
  };
}

// ---------------------------------------------------------------- lighting & renderer helpers
function addStudioLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff6e0, 0x8a6a45, 0.72);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1d6, 1.05);
  key.position.set(2.2, 4.0, 3.2);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfe6ff, 0.85);
  rim.position.set(-2.5, 2.6, -3.0);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffe2b8, 0.45);
  fill.position.set(-2.0, 0.8, 2.5);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0xffffff, 0.08));
}

function makeRenderer(canvas, alpha = true) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 0);
  if ("outputEncoding" in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.NoToneMapping;
  
  return renderer;
}

// ---------------------------------------------------------------- Character Info stage
export function mountKaelisStage(canvas, opts = {}) {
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
  const rig = createKaelis3DRig();
  scene.add(rig.root);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);

  const state = {
    yaw: opts.yaw !== undefined ? opts.yaw : 0.38, // front 3/4 view
    vel: 0,
    dragging: false,
    lastX: 0,
    lastMoveAt: 0,
    releasedAt: -1e9,
    moved: 0,
    downAt: 0,
    nextFlourish: 5.5,
    nextThrow: 3.4,
    throwStart: -1,
    raf: 0,
    alive: true,
  };
  const t0 = performance.now();
  let lastNow = t0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(80, Math.round(rect.width || 220));
    const ch = Math.max(80, Math.round(rect.height || 360));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(cw, ch, false);
    }
    camera.aspect = cw / ch;
    // frame full body (feet ~0, gears top ~1.95)
    const vfov = (camera.fov * Math.PI) / 180;
    const needH = 2.24;
    const needW = 1.7 / camera.aspect;
    const dist = Math.max(needH, needW) / (2 * Math.tan(vfov / 2));
    camera.position.set(0, 1.1, dist);
    camera.lookAt(0, 1.0, 0);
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
      state.vel *= Math.pow(0.08, dt); // inertia decay
      if (t - state.releasedAt > 2.6 && Math.abs(state.vel) < 0.6) {
        // ease back to the front 3/4 view
        const target = 0.38;
        let diff = target - state.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        state.yaw += diff * Math.min(1, dt * 1.8);
      }
    }

    if (t > state.nextFlourish) {
      rig.flourish();
      state.nextFlourish = t + 5.5;
    }
    let tp = -1;
    if (state.throwStart < 0 && t > state.nextThrow) {
      state.throwStart = t;
      state.nextThrow = t + 4.6;
    }
    if (state.throwStart >= 0) {
      tp = (t - state.throwStart) / 0.55;
      if (tp > 1) { state.throwStart = -1; tp = -1; }
    }

    rig.root.rotation.y = state.yaw;
    rig.update(t, { throwProgress: tp });
    renderer.render(scene, camera);
  }
  state.raf = requestAnimationFrame(frame);

  const api = {
    setYaw(rad) { state.yaw = rad; state.vel = 0; state.releasedAt = 1e9; },
    getYaw() { return state.yaw; },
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

// ---------------------------------------------------------------- shared offscreen battle renderer
let off = null;
function getOffscreen() {
  if (off) return off;
  if (!isRig3DAvailable()) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 160;
  canvas.height = 160;
  let renderer;
  try {
    renderer = makeRenderer(canvas, true);
  } catch (e) {
    webglOk = false;
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setSize(160, 160, false);
  const scene = new THREE.Scene();
  addStudioLights(scene);
  const rig = createKaelis3DRig();
  scene.add(rig.root);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const vfov = (camera.fov * Math.PI) / 180;
  const dist = 2.12 / (2 * Math.tan(vfov / 2));
  camera.position.set(0, 1.1, dist);
  camera.lookAt(0, 0.95, 0);
  off = { canvas, renderer, scene, rig, camera, clock0: performance.now(), frozenTimes: new Map() };
  return off;
}

/**
 * Renders Kaelis's live 3D rig offscreen and blits it onto a 2D canvas.
 * (x, feetY) is the bottom-center anchor, matching the sprite-sheet bottom anchor.
 * Returns true if drawn, false if WebGL/Three is unavailable (caller falls back to sprite sheet).
 */
export function drawKaelisBattle3D(ctx, x, feetY, size, timeSec, opts = {}) {
  const o = getOffscreen();
  if (!o) return false;
  const { phaseOffset = 0, aimAngle = -Math.PI / 2, throwProgress = -1, frozen = false, key = "k" } = opts;
  const aimDx = Math.cos(aimAngle);
  const aimYaw = Math.max(-0.55, Math.min(0.55, aimDx * 0.6));
  const rig = o.rig;
  // per-unit staggered idle clock; frozen units hold their pose
  let t = timeSec + phaseOffset * 3.7;
  if (frozen) {
    if (!o.frozenTimes.has(key)) o.frozenTimes.set(key, t);
    t = o.frozenTimes.get(key);
  } else {
    o.frozenTimes.delete(key);
  }
  rig.root.rotation.y = 0.3 - aimYaw;
  rig.update(t + (frozen ? 0 : 0), { frozen, throwProgress: frozen ? -1 : throwProgress, aimYaw });
  if (frozen) {
    // apply tint even though clock is held
    rig.update(t, { frozen: true, throwProgress: -1, aimYaw });
  }
  o.renderer.render(o.scene, o.camera);
  const draw = size * 1.04;
  ctx.drawImage(o.canvas, x - draw / 2, feetY - draw * 0.93, draw, draw);
  return true;
}
