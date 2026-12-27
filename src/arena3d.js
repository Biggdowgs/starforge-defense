// ==================== v0.7.2: UNIFIED THREE.JS 3D BATTLEGROUND (AAA PBR) ====================
// Real 3D obsidian-and-brass forge temple with tilted PerspectiveCamera (~47°-53°),
// painted AAA stone/lava/pedestal/road textures, anisotropic filtering, auto-derived
// bump & roughness PBR maps, grounded AO contact shadows, and exact raycast projection.

import {
  ROWS,
  COLS,
  TRACK_POINTS,
  SOLO_BOARD_BOUNDS,
  PVP_AI_BOARD,
  PVP_PLAYER_BOARD,
  PVP_AI_TRACK,
  PVP_PLAYER_TRACK,
  COOP_TOP_BOARD,
  COOP_BOT_BOARD,
  COOP_TOP_TRACK,
  COOP_BOT_TRACK,
  COOP_LANE_X,
  COOP_LANE_R,
  COOP_LANE_MID_Y,
} from "./engine.js?v=0.7.2";

export const WORLD_SCALE = 10;
export const WORLD_ORIGIN_Y = 0.42;
export const PEDESTAL_TOP_Y = 0.82;
export const ROAD_TOP_Y = 0.045;

const TEX_V = "?v=0.7.2";

function getTHREE() {
  return typeof window !== "undefined" ? window.THREE : null;
}

function setSRGB(THREE, tex) {
  if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
  else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
}

function configureTex(THREE, tex, maxAniso, repeatX = 1, repeatY = 1, mirrored = false) {
  tex.anisotropy = Math.min(16, maxAniso || 4);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  if (repeatX !== 1 || repeatY !== 1 || mirrored) {
    const wrap = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    tex.wrapS = wrap;
    tex.wrapT = wrap;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
}

// Auto-derive crisp Bump & Roughness maps from a loaded painted texture image
function derivePBRMaps(THREE, img, maxAniso, opts = {}) {
  const size = opts.size || 512;
  const srcC = document.createElement("canvas");
  srcC.width = size;
  srcC.height = size;
  const sc = srcC.getContext("2d");
  sc.drawImage(img, 0, 0, size, size);
  const data = sc.getImageData(0, 0, size, size).data;

  const bumpC = document.createElement("canvas");
  bumpC.width = size;
  bumpC.height = size;
  const bc = bumpC.getContext("2d");
  const bumpImg = bc.createImageData(size, size);
  const bd = bumpImg.data;

  const roughC = document.createElement("canvas");
  roughC.width = size;
  roughC.height = size;
  const rc = roughC.getContext("2d");
  const roughImg = rc.createImageData(size, size);
  const rd = roughImg.data;

  const contrast = opts.contrast || 1.65;
  const detectBrass = Boolean(opts.detectBrass);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // High-contrast bump height
    const bv = Math.max(0, Math.min(255, Math.round((lum - 96) * contrast + 128)));
    bd[i] = bd[i + 1] = bd[i + 2] = bv;
    bd[i + 3] = 255;

    // Roughness: dark cracks = very rough (~242), stone faces = matte (~195), warm brass filigree = shinier (~95)
    let rv = Math.max(155, Math.min(248, Math.round(245 - lum * 0.45)));
    if (detectBrass && r > b + 18 && g > b + 10 && lum > 55) {
      rv = Math.max(78, Math.min(138, Math.round(145 - lum * 0.35)));
    }
    rd[i] = rd[i + 1] = rd[i + 2] = rv;
    rd[i + 3] = 255;
  }

  bc.putImageData(bumpImg, 0, 0);
  rc.putImageData(roughImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bumpC);
  const roughnessMap = new THREE.CanvasTexture(roughC);
  configureTex(THREE, bumpMap, maxAniso, opts.rx || 1, opts.ry || 1, opts.mirrored);
  configureTex(THREE, roughnessMap, maxAniso, opts.rx || 1, opts.ry || 1, opts.mirrored);
  return { bumpMap, roughnessMap };
}

// Soft radial/edge AO contact-shadow texture for grounding platforms & gates into the stone floor
function makeAOShadowTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 56, 128, 128, 128);
  g.addColorStop(0, "rgba(0, 0, 0, 0.85)");
  g.addColorStop(0.62, "rgba(0, 0, 0, 0.58)");
  g.addColorStop(0.88, "rgba(0, 0, 0, 0.18)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Subtle brushed antique-brass bump texture so metal trim never looks flat plastic
function makeBrushedMetalBump(THREE, maxAniso) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);
  let s = 4242;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
  for (let y = 0; y < 256; y++) {
    const v = 104 + Math.floor(rnd() * 48);
    ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 180; i++) {
    const v = rnd() > 0.5 ? 168 : 84;
    ctx.fillStyle = "rgba(" + v + "," + v + "," + v + ",0.35)";
    ctx.fillRect(rnd() * 256, rnd() * 256, 16 + rnd() * 44, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  configureTex(THREE, tex, maxAniso, 2, 2, false);
  return tex;
}

export class Arena3D {
  constructor(canvas) {
    const THREE = getTHREE();
    this.canvas = canvas;
    this.THREE = THREE;
    this.ok = false;
    this.texturesReady = false;
    this._loadedTextures = 0;
    this._totalTextures = 4;
    this.width = 390;
    this.height = 728;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.modeId = null;
    this._modeGroup = null;
    this._crystals = [];
    this._chevrons = [];
    this._portals = [];
    this._braziers = [];
    this._lavaLights = [];
    this._embers = null;
    this._emberSpeeds = null;
    this._refScale = 390;
    this.platesReady = false;
    this._plates = {};
    this._plateScene = null;
    this._plateCam = null;
    this._plateQuad = null;

    if (!THREE || !canvas) return;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.ACESFilmicToneMapping !== undefined) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.15;
      }
      if (THREE.SRGBColorSpace !== undefined) {
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      } else if (THREE.sRGBEncoding !== undefined) {
        this.renderer.outputEncoding = THREE.sRGBEncoding;
      }

      this.maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy ? this.renderer.capabilities.getMaxAnisotropy() : 4);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x07090f);
      this.scene.fog = new THREE.FogExp2(0x07090f, 0.0135);

      this.camera = new THREE.PerspectiveCamera(40, 390 / 728, 0.5, 140);
      this.raycaster = new THREE.Raycaster();
      this._tmpVec = new THREE.Vector3();
      this._tmpPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -PEDESTAL_TOP_Y);
      this._tmpHit = new THREE.Vector3();

      this.aoTex = makeAOShadowTexture(THREE);
      this.brassBump = makeBrushedMetalBump(THREE, this.maxAniso);
      this.textures = {};
      this.materials = this._createMaterials(THREE);
      this._loadPaintedTextures(THREE);
      this._setupLights(THREE);
      this._buildStaticEnvironment(THREE);
      this._initPaintedPlates(THREE);
      this.ok = true;
    } catch (err) {
      console.warn("Arena3D init failed:", err);
      this.ok = false;
    }
  }

  _createMaterials(THREE) {
    return {
      floor: new THREE.MeshStandardMaterial({
        color: 0x767e92,
        roughness: 0.88,
        metalness: 0.14,
      }),
      wall: new THREE.MeshStandardMaterial({
        color: 0x8e96aa,
        roughness: 0.78,
        metalness: 0.22,
      }),
      lava: new THREE.MeshBasicMaterial({
        color: 0xffffff,
      }),
      obsidian: new THREE.MeshStandardMaterial({
        color: 0x828a9e,
        roughness: 0.82,
        metalness: 0.2,
      }),
      obsidianDark: new THREE.MeshStandardMaterial({
        color: 0x12151e,
        roughness: 0.9,
        metalness: 0.15,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: 0xd2a44c,
        bumpMap: this.brassBump,
        bumpScale: 0.03,
        roughness: 0.32,
        metalness: 0.78,
      }),
      brassDark: new THREE.MeshStandardMaterial({
        color: 0x8b6424,
        bumpMap: this.brassBump,
        bumpScale: 0.035,
        roughness: 0.42,
        metalness: 0.74,
      }),
      pedestalTopA: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.28,
      }),
      pedestalTopB: new THREE.MeshStandardMaterial({
        color: 0xe6ecf8,
        roughness: 0.84,
        metalness: 0.26,
      }),
      road: new THREE.MeshStandardMaterial({
        color: 0xaab4c8,
        roughness: 0.86,
        metalness: 0.16,
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0xc89840,
        bumpMap: this.brassBump,
        bumpScale: 0.028,
        roughness: 0.34,
        metalness: 0.76,
      }),
      aoShadow: new THREE.MeshBasicMaterial({
        map: this.aoTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
      crystalCyan: new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.0,
        roughness: 0.15,
        metalness: 0.22,
      }),
      crystalEmerald: new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.15,
        roughness: 0.14,
        metalness: 0.22,
      }),
      crystalAmber: new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.0,
        roughness: 0.16,
        metalness: 0.24,
      }),
      portalSpawn: new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      }),
      portalHome: new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      }),
      flame: new THREE.MeshBasicMaterial({
        color: 0xff9d2e,
        transparent: true,
        opacity: 0.92,
      }),
      flameCore: new THREE.MeshBasicMaterial({
        color: 0xfff0a6,
        transparent: true,
        opacity: 0.95,
      }),
    };
  }

  _loadPaintedTextures(THREE) {
    const loader = new THREE.TextureLoader();
    const aniso = this.maxAniso;
    const m = this.materials;
    const markLoaded = () => {
      this._loadedTextures++;
      if (this._loadedTextures >= this._totalTextures) {
        this.texturesReady = true;
      }
    };

    // 1. Obsidian Temple Floor + Carved Stone Walls
    const floorTex = loader.load("assets/arena/tex-obsidian-floor.jpg" + TEX_V, (tex) => {
      setSRGB(THREE, tex);
      configureTex(THREE, tex, aniso, 2.4, 6.2, true);
      const pbr = derivePBRMaps(THREE, tex.image, aniso, { rx: 2.4, ry: 6.2, mirrored: true, contrast: 1.75 });
      m.floor.map = tex;
      m.floor.bumpMap = pbr.bumpMap;
      m.floor.bumpScale = 0.14;
      m.floor.roughnessMap = pbr.roughnessMap;
      m.floor.needsUpdate = true;

      // Cloned repeat for carved retaining walls & stone structures
      const wallTex = tex.clone();
      setSRGB(THREE, wallTex);
      configureTex(THREE, wallTex, aniso, 2.2, 0.55, true);
      const wallBump = pbr.bumpMap.clone();
      configureTex(THREE, wallBump, aniso, 2.2, 0.55, true);
      m.wall.map = wallTex;
      m.wall.bumpMap = wallBump;
      m.wall.bumpScale = 0.12;
      m.wall.needsUpdate = true;

      const obsTex = tex.clone();
      setSRGB(THREE, obsTex);
      configureTex(THREE, obsTex, aniso, 1.0, 1.0, true);
      m.obsidian.map = obsTex;
      m.obsidian.bumpMap = pbr.bumpMap;
      m.obsidian.bumpScale = 0.1;
      m.obsidian.needsUpdate = true;

      this.textures.floorMap = tex;
      markLoaded();
    }, undefined, markLoaded);
    setSRGB(THREE, floorTex);
    m.floor.map = floorTex;

    // 2. Photorealistic Molten Lava Chasms
    const lavaTex = loader.load("assets/arena/tex-molten-lava.jpg" + TEX_V, (tex) => {
      setSRGB(THREE, tex);
      configureTex(THREE, tex, aniso, 1.15, 4.2, true);
      m.lava.map = tex;
      m.lava.needsUpdate = true;
      this.textures.lavaMap = tex;
      markLoaded();
    }, undefined, markLoaded);
    setSRGB(THREE, lavaTex);
    m.lava.map = lavaTex;

    // 3. Carved Basalt & Ornate Antique-Brass Pedestal Tile (edge-to-edge 1:1)
    const pedTex = loader.load("assets/arena/tex-pedestal-tile.jpg" + TEX_V, (tex) => {
      setSRGB(THREE, tex);
      configureTex(THREE, tex, aniso, 1, 1, false);
      const pbr = derivePBRMaps(THREE, tex.image, aniso, { rx: 1, ry: 1, mirrored: false, contrast: 1.8, detectBrass: true });
      for (const pm of [m.pedestalTopA, m.pedestalTopB]) {
        pm.map = tex;
        pm.bumpMap = pbr.bumpMap;
        pm.bumpScale = 0.1;
        pm.roughnessMap = pbr.roughnessMap;
        pm.needsUpdate = true;
      }
      this.textures.pedMap = tex;
      markLoaded();
    }, undefined, markLoaded);
    setSRGB(THREE, pedTex);
    m.pedestalTopA.map = pedTex;
    m.pedestalTopB.map = pedTex;

    // 4. Weathered Dark Slate Cobble Monster Road
    const roadTex = loader.load("assets/arena/tex-stone-road.jpg" + TEX_V, (tex) => {
      setSRGB(THREE, tex);
      configureTex(THREE, tex, aniso, 0.75, 4.2, true);
      const pbr = derivePBRMaps(THREE, tex.image, aniso, { rx: 0.75, ry: 4.2, mirrored: true, contrast: 1.85 });
      m.road.map = tex;
      m.road.bumpMap = pbr.bumpMap;
      m.road.bumpScale = 0.13;
      m.road.roughnessMap = pbr.roughnessMap;
      m.road.needsUpdate = true;
      this.textures.roadMap = tex;
      markLoaded();
    }, undefined, markLoaded);
    setSRGB(THREE, roadTex);
    m.road.map = roadTex;
  }

  _setupLights(THREE) {
    const hemi = new THREE.HemisphereLight(0x7c96c2, 0x5c2008, 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffebd2, 1.55);
    key.position.set(-7.5, 19, 12.5);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 48;
    key.shadow.camera.left = -10.5;
    key.shadow.camera.right = 10.5;
    key.shadow.camera.top = 14;
    key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0012;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.5);
    rim.position.set(9, 11, -12);
    this.scene.add(rim);

    // Warm molten lava point lights flanking the recessed chasms
    const lavaCoords = [
      [-6.1, 0.75, -5.5],
      [6.1, 0.75, -5.5],
      [-6.1, 0.75, 4.5],
      [6.1, 0.75, 4.5],
    ];
    for (let i = 0; i < lavaCoords.length; i++) {
      const [lx, ly, lz] = lavaCoords[i];
      const pl = new THREE.PointLight(0xff6210, 4.0, 18, 1.45);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this._lavaLights.push({ light: pl, base: 4.0, phase: i * 1.55 });
    }
  }

  _buildStaticEnvironment(THREE) {
    const env = new THREE.Group();
    const m = this.materials;

    // Central obsidian temple floor slab (receives shadows)
    const floorGeo = new THREE.BoxGeometry(10.6, 0.8, 34);
    const floorMesh = new THREE.Mesh(floorGeo, m.floor);
    floorMesh.position.set(0, -0.4, 0);
    floorMesh.receiveShadow = true;
    env.add(floorMesh);

    // Stepped jagged obsidian-and-brass ledge walls lining the left & right lava chasms
    const ledgeGeo = new THREE.BoxGeometry(0.46, 1.05, 34);
    const brassStripGeo = new THREE.BoxGeometry(0.14, 0.12, 34);
    for (const side of [-1, 1]) {
      const ledge = new THREE.Mesh(ledgeGeo, m.obsidian);
      ledge.position.set(side * 5.38, -0.36, 0);
      ledge.receiveShadow = true;
      ledge.castShadow = true;
      env.add(ledge);

      const trim = new THREE.Mesh(brassStripGeo, m.brass);
      trim.position.set(side * 5.2, 0.15, 0);
      env.add(trim);

      // Stepped carved volcanic buttresses & jagged rock outcrops overhanging the lava chasm
      const pierGeo = new THREE.BoxGeometry(0.76, 1.25, 1.0);
      const pierCapGeo = new THREE.BoxGeometry(0.88, 0.14, 1.12);
      for (let pz = -12; pz <= 12; pz += 4.0) {
        const pier = new THREE.Mesh(pierGeo, m.obsidian);
        pier.position.set(side * 5.56, -0.18, pz);
        pier.castShadow = true;
        pier.receiveShadow = true;
        env.add(pier);
        const cap = new THREE.Mesh(pierCapGeo, m.brassDark);
        cap.position.set(side * 5.56, 0.48, pz);
        env.add(cap);

        // Jagged dark basalt bank rock protruding into chasm edge for natural volcanic recess
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), m.obsidianDark);
        rock.scale.set(1.1, 0.6, 1.4);
        rock.position.set(side * 5.95, -0.58, pz + 1.9);
        rock.rotation.y = pz * 0.7;
        env.add(rock);
      }

      // Recessed glowing molten lava river plane
      const lavaGeo = new THREE.PlaneGeometry(5.6, 36);
      const lavaMesh = new THREE.Mesh(lavaGeo, m.lava);
      lavaMesh.rotation.x = -Math.PI / 2;
      lavaMesh.position.set(side * 8.15, -0.82, 0);
      env.add(lavaMesh);

      // Outer volcanic cliff wall framing the far side of each lava chasm
      const bankGeo = new THREE.BoxGeometry(3.4, 2.4, 36);
      const bank = new THREE.Mesh(bankGeo, m.obsidianDark);
      bank.position.set(side * 11.6, 0.1, 0);
      env.add(bank);
    }

    // Far-side grand temple sanctuary steps & twin glowing forge braziers
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.38, 1.4), m.obsidian);
      step.position.set(0, 0.18 + s * 0.34, -10.8 - s * 1.15);
      step.receiveShadow = true;
      env.add(step);
      const bTrim = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.08, 0.12), m.brassDark);
      bTrim.position.set(0, 0.37 + s * 0.34, -10.12 - s * 1.15);
      env.add(bTrim);
    }
    for (const side of [-1, 1]) {
      this._addBrazier(THREE, env, side * 4.4, 0.0, -9.6);
      this._addBrazier(THREE, env, side * 4.4, 0.0, 9.6);
    }

    // Rising 3D warm ember motes above the lava chasms
    const emberCount = 72;
    const pos = new Float32Array(emberCount * 3);
    const speeds = new Float32Array(emberCount);
    let es = 5519;
    const ernd = () => {
      es = (es * 1664525 + 1013904223) | 0;
      return ((es >>> 0) % 10000) / 10000;
    };
    for (let i = 0; i < emberCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      pos[i * 3] = side * (5.3 + ernd() * 2.4);
      pos[i * 3 + 1] = -0.4 + ernd() * 4.8;
      pos[i * 3 + 2] = -12 + ernd() * 24;
      speeds[i] = 0.55 + ernd() * 0.85;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffaa44,
      size: 0.15,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const embers = new THREE.Points(emberGeo, emberMat);
    env.add(embers);
    this._embers = embers;
    this._emberSpeeds = speeds;

    this.scene.add(env);
  }

  _addBrazier(THREE, parent, x, y, z) {
    const m = this.materials;
    const g = new THREE.Group();
    g.position.set(x, y, z);

    // AO contact shadow under brazier
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), m.aoShadow);
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.015;
    g.add(ao);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 0.62, 8), m.obsidian);
    base.position.y = 0.31;
    base.castShadow = true;
    g.add(base);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.36, 0.28, 8), m.brassDark);
    bowl.position.y = 0.72;
    g.add(bowl);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.56, 0.08, 8), m.brass);
    rim.position.y = 0.86;
    g.add(rim);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.68, 6), m.flame);
    flame.position.y = 1.18;
    g.add(flame);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 5), m.flameCore);
    core.position.y = 1.08;
    g.add(core);
    parent.add(g);
    this._braziers.push({ flame, core, phase: x * 1.3 + z * 0.7 });
  }

  // ---------- World <-> Engine Arena Coordinate Helpers ----------

  arenaToWorld(ax, ay, wy = 0) {
    return {
      x: (ax - 0.5) * WORLD_SCALE,
      y: wy,
      z: (ay - WORLD_ORIGIN_Y) * WORLD_SCALE,
    };
  }

  worldToArena(wx, wz) {
    return {
      x: wx / WORLD_SCALE + 0.5,
      y: wz / WORLD_SCALE + WORLD_ORIGIN_Y,
    };
  }

  // ---------- Mode Geometry Builders ----------

  setMode(modeId) {
    const norm = modeId === "pvp" ? "pvp" : modeId === "coop" ? "coop" : "solo";
    if (!this.ok) return;
    if (this.modeId === norm && this._modeGroup) {
      this._updateCamera();
      return;
    }
    this.modeId = norm;

    if (this._modeGroup) {
      this.scene.remove(this._modeGroup);
      this._modeGroup.traverse((obj) => {
        if (obj.geometry && !obj.userData.sharedGeo) obj.geometry.dispose();
      });
      this._modeGroup = null;
    }
    this._crystals = [];
    this._chevrons = [];
    this._portals = [];

    const THREE = this.THREE;
    const grp = new THREE.Group();

    if (norm === "pvp") {
      this._buildRoad3D(THREE, grp, PVP_AI_TRACK, {
        spawn: "top",
        spawnY: -0.44,
        home: true,
        homeFacing: "up",
      });
      this._buildRoad3D(THREE, grp, PVP_PLAYER_TRACK, {
        spawn: "bottom",
        spawnY: 1.24,
        home: true,
        homeFacing: "down",
      });
      this._buildPlatform3D(THREE, grp, PVP_AI_BOARD, "rival");
      this._buildPlatform3D(THREE, grp, PVP_PLAYER_BOARD, "player");
      this._buildPvpDivider3D(THREE, grp, 0.3821);
    } else if (norm === "coop") {
      this._buildRoad3D(THREE, grp, COOP_TOP_TRACK, {
        spawn: "top",
        spawnY: -0.42,
        home: false,
        skipSharedFrom: 1,
      });
      this._buildRoad3D(THREE, grp, COOP_BOT_TRACK, {
        spawn: "bottom",
        spawnY: 1.22,
        home: true,
        homeFacing: "right",
      });
      this._buildCoopJunctionPad(THREE, grp, COOP_LANE_X, COOP_LANE_MID_Y);
      this._buildPlatform3D(THREE, grp, COOP_TOP_BOARD, "ally");
      this._buildPlatform3D(THREE, grp, COOP_BOT_BOARD, "player");
    } else {
      this._buildRoad3D(THREE, grp, TRACK_POINTS, {
        spawn: "bottom",
        spawnY: 1.12,
        home: true,
        homeFacing: "down",
      });
      this._buildPlatform3D(THREE, grp, SOLO_BOARD_BOUNDS, "solo");
    }

    this._modeGroup = grp;
    this.scene.add(grp);
    this._updateCamera();
  }

  _buildPlatform3D(THREE, parent, b, role) {
    const m = this.materials;
    const p0 = this.arenaToWorld(b.left, b.top, 0);
    const p1 = this.arenaToWorld(b.left + b.width, b.top + b.height, 0);
    const cx = (p0.x + p1.x) * 0.5;
    const cz = (p0.z + p1.z) * 0.5;
    const bw = p1.x - p0.x;
    const bd = p1.z - p0.z;
    const pad = 0.28;
    const baseH = 0.62;
    const fw = bw + pad * 2 + 0.08;
    const fd = bd + pad * 2 + 0.08;

    // 0. Grounded AO contact shadow on the temple floor around the citadel retaining wall
    const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(fw + 1.5, fd + 1.5), m.aoShadow);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.set(cx, 0.012, cz + 0.12);
    parent.add(aoPlane);

    // 1. Stepped lower obsidian plinth skirt
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(bw + pad * 2 + 0.28, 0.18, bd + pad * 2 + 0.28),
      m.obsidianDark
    );
    skirt.position.set(cx, 0.09, cz);
    skirt.receiveShadow = true;
    skirt.castShadow = true;
    parent.add(skirt);

    // 2. Main extruded 3D stone terrace with painted carved obsidian retaining walls
    const terrace = new THREE.Mesh(
      new THREE.BoxGeometry(bw + pad * 2, baseH, bd + pad * 2),
      [m.wall, m.wall, m.obsidian, m.obsidianDark, m.wall, m.wall]
    );
    terrace.position.set(cx, baseH * 0.5, cz);
    terrace.castShadow = true;
    terrace.receiveShadow = true;
    parent.add(terrace);

    // Decorative lower & upper antique-brass horizontal relief moldings on the front wall
    const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.04, 0.06, 0.08), m.brassDark);
    lowerTrim.position.set(cx, 0.2, cz + fd * 0.5);
    parent.add(lowerTrim);

    // 3. Beveled antique-brass top rim framing all 4 sides of the 5x3 platform
    const rimT = 0.1;
    const rimH = 0.12;
    const rimY = baseH + rimH * 0.5;
    const northRim = new THREE.Mesh(new THREE.BoxGeometry(fw, rimH, rimT), m.brass);
    northRim.position.set(cx, rimY, cz - fd * 0.5 + rimT * 0.5);
    parent.add(northRim);
    const southRim = new THREE.Mesh(new THREE.BoxGeometry(fw, rimH, rimT), m.brass);
    southRim.position.set(cx, rimY, cz + fd * 0.5 - rimT * 0.5);
    parent.add(southRim);
    const westRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, fd), m.brass);
    westRim.position.set(cx - fw * 0.5 + rimT * 0.5, rimY, cz);
    parent.add(westRim);
    const eastRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, fd), m.brass);
    eastRim.position.set(cx + fw * 0.5 - rimT * 0.5, rimY, cz);
    parent.add(eastRim);

    // Subtle colored faction accent bar on front edge for rival / ally clarity
    if (role === "rival" || role === "ally") {
      const accentMat = new THREE.MeshBasicMaterial({
        color: role === "rival" ? 0xfb7185 : 0x34d399,
        transparent: true,
        opacity: 0.72,
      });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.85, 0.045, 0.05), accentMat);
      bar.position.set(cx, baseH - 0.04, cz + fd * 0.5 + 0.02);
      parent.add(bar);
    }

    // 4. 15 individual carved 3D stone pedestals (strictly 5 cols x 3 rows) with painted AAA tile texture
    const cw = bw / COLS;
    const cd = bd / ROWS;
    const pedH = PEDESTAL_TOP_Y - baseH;
    const gap = 0.075;
    const pedGeo = new THREE.BoxGeometry(cw - gap, pedH, cd - gap);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tx = p0.x + (c + 0.5) * cw;
        const tz = p0.z + (r + 0.5) * cd;
        const topMat = (r + c) % 2 === 0 ? m.pedestalTopA : m.pedestalTopB;
        const ped = new THREE.Mesh(pedGeo, [
          m.obsidian,
          m.obsidian,
          topMat,
          m.obsidianDark,
          m.obsidian,
          m.obsidian,
        ]);
        ped.position.set(tx, baseH + pedH * 0.5, tz);
        ped.castShadow = true;
        ped.receiveShadow = true;
        parent.add(ped);
      }
    }

    // 5. Four sculpted 3D corner obelisk crystal pillars
    const crystalSet =
      role === "rival"
        ? [m.crystalAmber, m.crystalCyan, m.crystalAmber, m.crystalCyan]
        : role === "ally"
          ? [m.crystalEmerald, m.crystalCyan, m.crystalEmerald, m.crystalCyan]
          : [m.crystalCyan, m.crystalAmber, m.crystalEmerald, m.crystalAmber];

    const corners = [
      [cx - fw * 0.5 + 0.02, cz - fd * 0.5 + 0.02],
      [cx + fw * 0.5 - 0.02, cz - fd * 0.5 + 0.02],
      [cx - fw * 0.5 + 0.02, cz + fd * 0.5 - 0.02],
      [cx + fw * 0.5 - 0.02, cz + fd * 0.5 - 0.02],
    ];
    for (let i = 0; i < 4; i++) {
      this._buildCornerPillar3D(THREE, parent, corners[i][0], corners[i][1], crystalSet[i], i);
    }
  }

  _buildCornerPillar3D(THREE, parent, x, z, crystalMat, seed) {
    const m = this.materials;
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.56), m.obsidian);
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), m.brass);
    collar.position.y = 0.74;
    g.add(collar);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.62, 6), m.brassDark);
    shaft.position.y = 1.09;
    shaft.castShadow = true;
    g.add(shaft);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.14, 6), m.brass);
    cap.position.y = 1.44;
    g.add(cap);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), crystalMat);
    crystal.scale.set(0.85, 1.48, 0.85);
    crystal.position.y = 1.85;
    g.add(crystal);

    parent.add(g);
    this._crystals.push({ mesh: crystal, baseY: 1.85, phase: seed * 1.45 });
  }

  _buildRoad3D(THREE, parent, trackPts, opts = {}) {
    const m = this.materials;
    const wPts = trackPts.map((p) => this.arenaToWorld(p.x, p.y, 0));
    const roadW = 0.88;
    const curbW = 0.15;
    const curbH = 0.22;
    const skipFrom = opts.skipSharedFrom != null ? opts.skipSharedFrom : wPts.length;

    for (let i = 0; i < wPts.length - 1; i++) {
      if (i >= skipFrom) continue;
      const a = wPts[i];
      const b = wPts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const ang = Math.atan2(dx, dz);

      const segGroup = new THREE.Group();
      segGroup.position.set(mx, 0, mz);
      segGroup.rotation.y = ang;

      // Grounding AO shadow strip along the outside of the curbs
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(roadW + curbW * 2 + 0.5, len + 0.6), m.aoShadow);
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.008;
      segGroup.add(ao);

      // Painted weathered slate cobble 3D road bed
      const slabGeo = new THREE.BoxGeometry(roadW, 0.09, len + roadW * 0.5);
      const slab = new THREE.Mesh(slabGeo, m.road);
      slab.position.y = ROAD_TOP_Y - 0.04;
      slab.receiveShadow = true;
      segGroup.add(slab);

      // Raised 3D beveled obsidian & brushed antique-brass curbs
      for (const side of [-1, 1]) {
        const curbBase = new THREE.Mesh(
          new THREE.BoxGeometry(curbW + 0.04, curbH, len + roadW * 0.35),
          m.obsidian
        );
        curbBase.position.set(side * (roadW * 0.5 + curbW * 0.5), curbH * 0.5 - 0.02, 0);
        curbBase.castShadow = true;
        curbBase.receiveShadow = true;
        segGroup.add(curbBase);

        const curbCap = new THREE.Mesh(
          new THREE.BoxGeometry(curbW, 0.06, len + roadW * 0.35),
          m.curb
        );
        curbCap.position.set(side * (roadW * 0.5 + curbW * 0.5), curbH, 0);
        segGroup.add(curbCap);
      }

      // Embedded glowing golden directional chevrons
      const chevSpacing = 1.15;
      const chevShape = new THREE.Shape();
      chevShape.moveTo(-0.18, -0.14);
      chevShape.lineTo(0, 0.14);
      chevShape.lineTo(0.18, -0.14);
      chevShape.lineTo(0.10, -0.14);
      chevShape.lineTo(0, 0.03);
      chevShape.lineTo(-0.10, -0.14);
      chevShape.closePath();
      const chevGeo = new THREE.ShapeGeometry(chevShape);

      for (let d = -len * 0.5 + 0.65; d <= len * 0.5 - 0.65; d += chevSpacing) {
        const cMat = new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        });
        const cm = new THREE.Mesh(chevGeo, cMat);
        cm.rotation.x = Math.PI / 2;
        cm.position.set(0, ROAD_TOP_Y + 0.025, d);
        segGroup.add(cm);
        this._chevrons.push({ mat: cMat, phase: i * 2.1 + (d + len * 0.5) * 0.9 });
      }

      parent.add(segGroup);
    }

    // Corner junction pads at interior turns
    for (let i = 1; i < wPts.length - 1; i++) {
      if (i > skipFrom) continue;
      const p = wPts[i];
      const pad = new THREE.Mesh(new THREE.BoxGeometry(roadW + 0.12, 0.09, roadW + 0.12), m.road);
      pad.position.set(p.x, ROAD_TOP_Y - 0.04, p.z);
      pad.receiveShadow = true;
      parent.add(pad);
    }

    // 3D Stone Spawn Archway near the visible entry edge
    if (opts.spawn && opts.spawn !== "none") {
      const sp = this.arenaToWorld(trackPts[0].x, opts.spawnY != null ? opts.spawnY : trackPts[0].y, 0);
      this._buildGate3D(THREE, parent, sp.x, sp.z, "spawn", opts.spawn === "top" ? "down" : "up");
    }

    // 3D Fortified Emerald-Crystal Home Base Gate at track end
    if (opts.home) {
      const last = wPts[wPts.length - 1];
      this._buildGate3D(THREE, parent, last.x, last.z, "home", opts.homeFacing || "down");
    }
  }

  _buildCoopJunctionPad(THREE, parent, ax, ay) {
    const p = this.arenaToWorld(ax, ay, 0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.1, 1.14), this.materials.road);
    pad.position.set(p.x, ROAD_TOP_Y - 0.04, p.z);
    pad.receiveShadow = true;
    parent.add(pad);
  }

  _buildGate3D(THREE, parent, x, z, kind, facing) {
    const m = this.materials;
    const isHome = kind === "home";
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (facing === "right") g.rotation.y = Math.PI / 2;
    else if (facing === "up") g.rotation.y = Math.PI;

    const span = isHome ? 0.62 : 0.54;
    const pillarH = isHome ? 1.38 : 1.12;

    // Grounding AO shadow beneath gate
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(span * 3.4, 1.5), m.aoShadow);
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.016;
    g.add(ao);

    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, pillarH, 0.38), m.obsidian);
      pil.position.set(side * span, pillarH * 0.5, 0);
      pil.castShadow = true;
      pil.receiveShadow = true;
      g.add(pil);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.46), m.brassDark);
      foot.position.set(side * span, 0.08, 0);
      g.add(foot);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.44), m.brass);
      cap.position.set(side * span, pillarH + 0.04, 0);
      g.add(cap);
    }

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.48, 0.28, 0.42), m.obsidian);
    lintel.position.set(0, pillarH + 0.22, 0);
    lintel.castShadow = true;
    g.add(lintel);

    const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.54, 0.08, 0.46), m.brass);
    lintelTrim.position.set(0, pillarH + 0.36, 0);
    g.add(lintelTrim);

    const portalMat = (isHome ? m.portalHome : m.portalSpawn).clone();
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.65, pillarH * 0.94), portalMat);
    portal.position.set(0, pillarH * 0.5, 0);
    g.add(portal);
    this._portals.push({ mesh: portal, mat: portalMat, phase: x * 0.9 + z * 0.5 });

    const cryMat = isHome ? m.crystalEmerald : m.crystalCyan;
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(isHome ? 0.38 : 0.22, 0), cryMat);
    cry.scale.set(0.85, 1.5, 0.85);
    cry.position.set(0, pillarH + (isHome ? 0.86 : 0.62), 0);
    g.add(cry);
    if (isHome) {
      const gl = new THREE.PointLight(0x34d399, 2.5, 6.5, 1.8);
      gl.position.set(0, 1.25, 0.35);
      g.add(gl);
    }
    this._crystals.push({ mesh: cry, baseY: cry.position.y, phase: x + z });

    parent.add(g);
  }

  _buildPvpDivider3D(THREE, parent, arenaY) {
    const m = this.materials;
    const p = this.arenaToWorld(0.5, arenaY, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 0.26), m.obsidianDark);
    beam.position.set(0, 0.07, p.z);
    beam.receiveShadow = true;
    parent.add(beam);

    const brassRail = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.07, 0.12), m.brass);
    brassRail.position.set(0, 0.16, p.z);
    parent.add(brassRail);

    const lavaLine = new THREE.Mesh(
      new THREE.PlaneGeometry(8.8, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78 })
    );
    lavaLine.rotation.x = -Math.PI / 2;
    lavaLine.position.set(0, 0.2, p.z);
    parent.add(lavaLine);
  }

  // ---------- Camera Framing & Resize ----------

  resize(width, height, dpr) {
    this.width = Math.max(240, width);
    this.height = Math.max(240, height);
    this.dpr = Math.min(dpr || window.devicePixelRatio || 1, 2);
    if (!this.ok) return;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this._updateCamera();
  }

  _updateCamera() {
    if (!this.ok) return;
    const aspect = this.width / this.height;
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const tanHalfV = Math.tan(fovRad * 0.5);
    const tanHalfH = tanHalfV * aspect;

    let elevDeg = 53;
    let targetZ = -0.35;
    let neededHalfW = 5.45;
    let neededHalfZ = 8.4;

    if (this.modeId === "solo") {
      elevDeg = 47;
      targetZ = 0.52;
      neededHalfW = 4.95;
      neededHalfZ = 5.0;
    } else if (this.modeId === "coop") {
      elevDeg = 53;
      targetZ = -0.45;
      neededHalfW = 5.45;
      neededHalfZ = 8.5;
    } else {
      elevDeg = 53;
      targetZ = -0.25;
      neededHalfW = 5.45;
      neededHalfZ = 8.8;
    }

    const elev = (elevDeg * Math.PI) / 180;
    const distH = (neededHalfW * 1.14) / Math.max(0.18, tanHalfH);
    const distV = (neededHalfZ * Math.sin(elev)) / tanHalfV;
    const dist = Math.max(distH, distV);

    const camY = dist * Math.sin(elev);
    const camZ = targetZ + dist * Math.cos(elev);

    this.camera.position.set(0, camY, camZ);
    this.camera.lookAt(0, 0.25, targetZ);
    this.camera.updateMatrixWorld(true);

    const refBoard =
      this.modeId === "pvp"
        ? PVP_PLAYER_BOARD
        : this.modeId === "coop"
          ? COOP_BOT_BOARD
          : SOLO_BOARD_BOUNDS;
    const cy = refBoard.top + refBoard.height * 0.5;
    const pA = this.worldToScreen(refBoard.left, cy, PEDESTAL_TOP_Y);
    const pB = this.worldToScreen(refBoard.left + refBoard.width, cy, PEDESTAL_TOP_Y);
    this._refScale = Math.max(180, (pB.x - pA.x) / refBoard.width);
  }

  // ---------- Projection & Raycasting Bridge ----------

  worldToScreen(ax, ay, height = 0) {
    if (!this.ok) {
      return { x: ax * this.width, y: ay * this.height, scale: 1, pxPerUnit: this.width };
    }
    const w = this.arenaToWorld(ax, ay, height);
    const v = this._tmpVec.set(w.x, w.y, w.z);
    const dist = this.camera.position.distanceTo(v);
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const visibleWorldH = 2 * Math.max(0.5, dist) * Math.tan(fovRad * 0.5);
    const pxPerWorldUnit = this.height / visibleWorldH;
    const pxPerArenaUnit = pxPerWorldUnit * WORLD_SCALE;

    v.project(this.camera);
    const x = (v.x * 0.5 + 0.5) * this.width;
    const y = (-v.y * 0.5 + 0.5) * this.height;
    return {
      x,
      y,
      pxPerUnit: pxPerArenaUnit,
      scale: this._refScale > 0 ? pxPerArenaUnit / this._refScale : 1,
    };
  }

  screenToWorld(px, py, planeY = PEDESTAL_TOP_Y) {
    if (!this.ok) {
      return { x: px / this.width, y: py / this.height };
    }
    const ndcX = (px / this.width) * 2 - 1;
    const ndcY = -(py / this.height) * 2 + 1;
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    this._tmpPlane.constant = -planeY;
    const hit = this.raycaster.ray.intersectPlane(this._tmpPlane, this._tmpHit);
    if (!hit) return null;
    return this.worldToArena(hit.x, hit.z);
  }


  // v0.7.2 painted AAA arena plates (solo / pvp / coop), stretched 1:1 onto the arena canvas.
  // The perspective camera stays alive purely for worldToScreen / screenToWorld projection.
  _initPaintedPlates(THREE) {
    this._plateScene = new THREE.Scene();
    this._plateCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this._plateQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this._plateQuad.frustumCulled = false;
    this._plateScene.add(this._plateQuad);

    const loader = new THREE.TextureLoader();
    const modes = ["solo", "pvp", "coop"];
    let done = 0;
    const finish = () => {
      done += 1;
      if (done >= modes.length) this.platesReady = true;
    };
    for (const mode of modes) {
      loader.load(
        "assets/arena/bg-battle-" + mode + ".jpg" + TEX_V,
        (tex) => {
          if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
          else if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.anisotropy = this.maxAniso || 1;
          tex.needsUpdate = true;
          this._plates[mode] = tex;
          finish();
        },
        undefined,
        () => {
          console.warn("Painted arena plate failed to load:", mode);
          finish();
        }
      );
    }
  }

  plateForMode(modeId) {
    const norm = modeId === "pvp" ? "pvp" : modeId === "coop" ? "coop" : "solo";
    return this._plates[norm] || null;
  }

  // ---------- Frame Render ----------

  render(modeId, timeSec) {
    if (!this.ok) return;
    this.setMode(modeId);
    const t = timeSec || 0;

    // Gentle organic molten lava flow
    if (this.textures && this.textures.lavaMap) {
      this.textures.lavaMap.offset.y = (t * 0.04) % 2;
    }

    // Flicker warm lava point lights
    for (let i = 0; i < this._lavaLights.length; i++) {
      const l = this._lavaLights[i];
      l.light.intensity = l.base + 0.55 * Math.sin(t * 3.5 + l.phase) + 0.25 * Math.sin(t * 7.2 + l.phase * 1.7);
    }

    // Rotate & bob corner obelisk & gate crystals
    for (let i = 0; i < this._crystals.length; i++) {
      const c = this._crystals[i];
      c.mesh.rotation.y = t * 1.1 + c.phase;
      c.mesh.position.y = c.baseY + Math.sin(t * 2.4 + c.phase) * 0.055;
    }

    // Pulse marching golden road chevrons
    for (let i = 0; i < this._chevrons.length; i++) {
      const ch = this._chevrons[i];
      const wave = 0.5 + 0.5 * Math.sin(t * 4.5 - ch.phase);
      ch.mat.opacity = 0.28 + 0.65 * wave;
    }

    // Shimmer portal energy sheets
    for (let i = 0; i < this._portals.length; i++) {
      const p = this._portals[i];
      p.mat.opacity = 0.68 + 0.24 * Math.sin(t * 3.2 + p.phase);
    }

    // Flicker temple braziers
    for (let i = 0; i < this._braziers.length; i++) {
      const b = this._braziers[i];
      const f = 0.88 + 0.24 * Math.sin(t * 9.5 + b.phase);
      b.flame.scale.set(0.95, f, 0.95);
      if (b.core) b.core.scale.set(0.92, f * 1.05, 0.92);
    }

    // Drift rising 3D lava embers
    if (this._embers && this._emberSpeeds) {
      const attr = this._embers.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < this._emberSpeeds.length; i++) {
        arr[i * 3 + 1] += this._emberSpeeds[i] * 0.016;
        if (arr[i * 3 + 1] > 4.6) arr[i * 3 + 1] = -0.5;
      }
      attr.needsUpdate = true;
    }

    const plate = this.plateForMode(this.modeId);
    if (plate && this._plateQuad) {
      // Full-bleed painted plate. Stretch mapping matches the 390x728 layout the plate was aligned to.
      this._plateQuad.material.map = plate;
      this._plateQuad.material.needsUpdate = true;
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = true;
      this.renderer.render(this._plateScene, this._plateCam);
      this.renderer.autoClear = prevAutoClear;
      return;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
