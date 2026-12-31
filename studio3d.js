import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

const SLOT_META = {
  floor: { label: "地面材料", usage: "地面", weight: 0.95, defaultMat: "mat-001" },
  wall: { label: "墙面饰面", usage: "墙面", weight: 0.85, defaultMat: "mat-018" },
  ceiling: { label: "天花吊顶", usage: "天花", weight: 0.55, defaultMat: "mat-031" },
  partition: { label: "隔断系统", usage: "隔断", weight: 0.45, defaultMat: "mat-096" },
  furniture: { label: "定制家具与五金", usage: "家具五金", weight: 0.65, defaultMat: "mat-003" },
};

const STYLE_PRESETS = {
  warmwood: {
    name: "原木自然风",
    delta: 160,
    mats: { floor: "mat-001", wall: "mat-018", ceiling: "mat-031", partition: "mat-096", furniture: "mat-003" },
  },
  minimal: {
    name: "极简科技风",
    delta: 120,
    mats: { floor: "mat-069", wall: "mat-107", ceiling: "mat-031", partition: "mat-095", furniture: "mat-043" },
  },
  wabi: {
    name: "砂岩侘寂风",
    delta: 210,
    mats: { floor: "mat-070", wall: "mat-018", ceiling: "mat-033", partition: "mat-096", furniture: "mat-014" },
  },
  executive: {
    name: "沉稳商务风",
    delta: 250,
    mats: { floor: "mat-084", wall: "mat-003", ceiling: "mat-032", partition: "mat-098", furniture: "mat-020" },
  },
  medical: {
    name: "洁净康养风",
    delta: 180,
    mats: { floor: "mat-118", wall: "mat-110", ceiling: "mat-061", partition: "mat-097", furniture: "mat-022" },
  },
};

const BASE_PRICE_BY_PLAN = {
  "plan-tower-3f": { base: 1180, lead: "75–110 天（示例工期）", spaceName: "办公空间" },
  "plan-office-500": { base: 920, lead: "35–55 天（示例工期）", spaceName: "办公空间" },
  "plan-retail-180": { base: 1150, lead: "25–40 天（示例工期）", spaceName: "商业零售" },
  "plan-dining-320": { base: 1320, lead: "35–50 天（示例工期）", spaceName: "餐饮空间" },
  "plan-showroom-400": { base: 1380, lead: "35–60 天（示例工期）", spaceName: "展厅空间" },
  "plan-hotel-600": { base: 1520, lead: "60–95 天（示例工期）", spaceName: "酒店空间" },
  "plan-medical-360": { base: 1480, lead: "45–70 天（示例工期）", spaceName: "医疗空间" },
};

const MODEL_MANIFEST = {
  sofa: { url: "assets/models/sofa.glb", targetH: 0.84 },
  lounge_chair: { url: "assets/models/lounge_chair.glb", targetH: 0.82 },
  dining_chair: { url: "assets/models/dining_chair.glb", targetH: 0.84 },
  wood_table: { url: "assets/models/wood_table.glb", targetH: 0.76 },
  coffee_table: { url: "assets/models/coffee_table.glb", targetH: 0.44 },
  cabinet: { url: "assets/models/cabinet.glb", targetH: 0.92 },
  plant: { url: "assets/models/plant.glb", targetH: 1.55 },
  pendant_lamp: { url: "assets/models/pendant_lamp.glb", targetH: 0.62 },
  meeting_table: { url: "assets/models/meeting_table.glb", targetH: 0.75, size: [2.8, 0.75, 1.0] },
  display_shelf: { url: "assets/models/display_shelf.glb", targetH: 1.56 },
  rug: { url: "assets/models/rug.glb", targetH: 0.014 },
};

const $ = (id) => document.getElementById(id);
const fmtMoney = (n) => "¥" + Math.round(n).toLocaleString("zh-CN");

function checkWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

/* Soft radial AO contact shadow texture (baked once on 2D canvas) */
function createContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, "rgba(15, 18, 24, 0.42)");
  g.addColorStop(0.55, "rgba(15, 18, 24, 0.18)");
  g.addColorStop(1, "rgba(15, 18, 24, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/* Derive tangent-space NormalMap & RoughnessMap from any material WebP image via Sobel filter */
function deriveNormalAndRoughness(img, strength = 2.4) {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;

  const h = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    h[i] = (0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2]) / 255;
  }

  const nc = document.createElement("canvas");
  nc.width = size;
  nc.height = size;
  const nctx = nc.getContext("2d");
  const nImg = nctx.createImageData(size, size);
  const nd = nImg.data;

  const rc = document.createElement("canvas");
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext("2d");
  const rImg = rctx.createImageData(size, size);
  const rd = rImg.data;

  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -gx * strength;
      let ny = -gy * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * size + x) * 4;
      nd[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      // Roughness micro-variation from height
      const rv = Math.max(80, Math.min(245, Math.round(170 + (0.5 - at(x, y)) * 110)));
      rd[idx] = rv;
      rd[idx + 1] = rv;
      rd[idx + 2] = rv;
      rd[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);
  const normalMap = new THREE.CanvasTexture(nc);
  const roughMap = new THREE.CanvasTexture(rc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  return { normalMap, roughMap };
}

class Studio3DApp {
  constructor() {
    this.plans = [];
    this.materials = [];
    this.matById = new Map();
    this.texCache = new Map();
    this.derivedCache = new Map();
    this.modelPrototypes = new Map();
    this.modelsLoaded = false;
    this.hdriLoaded = false;
    this.texLoader = new THREE.TextureLoader();
    this.isMobile = window.innerWidth <= 768;
    this.webglOk = checkWebGL();
    this.aoTex = null;

    this.state = {
      planId: "plan-tower-3f",
      styleId: "warmwood",
      area: 1350,
      activeFloor: 0,
      viewMode: "full", // Start in full interior architecture so entry shot has real ceiling & lighting
      lighting: "day",
      cameraPreset: "entry", // Hero architectural interior entry shot by default!
      walkMode: false,
      tourActive: false,
      tourPaused: false,
      tourIndex: 0,
      fullscreen: false,
      drawerOpen: false,
      activeSlot: null,
      mats: { ...STYLE_PRESETS.warmwood.mats },
      variantA: null,
      variantB: null,
      activeVariant: "A",
    };

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.buildingGroup = null;
    this.floorGroups = [];
    this.pickableMeshes = [];
    this.emissiveStrips = [];
    this.lampBulbs = [];
    this.nightLights = [];
    this.slatGroups = [];
    this.slotMaterials = {};
    this.sunLight = null;
    this.fillLight = null;
    this.hemiLight = null;
    this.groundMesh = null;

    this.camAnim = null;
    this.keys = {};
    this.joyVec = { x: 0, y: 0 };
    this.walkYaw = 0;
    this.walkPitch = 0;
    this.walkBounds = { minX: -12, maxX: 12, minZ: -7.5, maxZ: 7.5 };
    this.walkLookDrag = false;
    this.lastLookPt = { x: 0, y: 0 };

    this.fpsFrames = [];
    this.currentFps = 0;
    this.tourTimer = null;
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };
  }

  async init() {
    const [plansRes, matsRes] = await Promise.all([
      fetch("data/plans.json"),
      fetch("data/materials.json"),
    ]);
    this.plans = (await plansRes.json()).plans || [];
    this.materials = (await matsRes.json()).items || [];
    for (const m of this.materials) this.matById.set(m.id, m);

    this.restoreFromUrl();

    this.state.variantA = this.snapshotVariant("方案 A（当前）");
    this.state.variantB = {
      label: "方案 B（极简科技对比）",
      planId: this.state.planId,
      styleId: "minimal",
      area: this.state.area,
      mats: { ...STYLE_PRESETS.minimal.mats },
    };

    this.bindUI();
    this.renderPlanPills();
    this.renderStyleButtons();

    if (this.webglOk) {
      this.aoTex = createContactShadowTexture();
      this.initThree();
      // Start loading HDRI & CC0 models immediately in parallel
      const assetPromise = Promise.all([this.loadHDRI(), this.loadCC0Models()]);
      // Build immediate base architecture so screen is never blank, then upgrade with CC0 GLB models as soon as ready
      this.buildScene();
      this.applyLighting(this.state.lighting);
      this.applyFloorMode(true);
      this.startOpeningDolly();
      this.animate();

      assetPromise.then(() => {
        this.modelsLoaded = true;
        this.buildScene();
        this.applyLighting(this.state.lighting);
        this.applyFloorMode(true);
      });
    } else {
      this.showWebGLFallback();
    }

    this.updateCostAndUI();
    window.__GZ3D = this;
  }

  async loadHDRI() {
    try {
      const rgbe = new RGBELoader();
      const hdrTex = await rgbe.loadAsync("assets/hdri/interior_1k.hdr");
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envRT = pmrem.fromEquirectangular(hdrTex);
      this.scene.environment = envRT.texture;
      this.scene.environmentIntensity = this.state.lighting === "night" ? 0.22 : 0.92;
      hdrTex.dispose();
      pmrem.dispose();
      this.hdriLoaded = true;
    } catch (e) {
      console.warn("HDRI fallback to RoomEnvironment:", e);
    }
  }

  async loadCC0Models() {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("./vendor/draco/");
    loader.setDRACOLoader(draco);

    const entries = Object.entries(MODEL_MANIFEST);
    await Promise.all(
      entries.map(async ([key, cfg]) => {
        try {
          const gltf = await loader.loadAsync(cfg.url);
          const root = gltf.scene;
          // Normalize height & ground pivot to y=0, center x/z
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const scaleFactor = size.y > 0.001 ? cfg.targetH / size.y : 1;

          const wrapper = new THREE.Group();
          const sx = cfg.size ? cfg.size[0] / size.x : scaleFactor;
          const sy = cfg.size ? cfg.size[1] / size.y : scaleFactor;
          const sz = cfg.size ? cfg.size[2] / size.z : scaleFactor;
          root.scale.set(sx, sy, sz);
          root.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);
          root.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              if (obj.material) {
                obj.material.envMapIntensity = 1.05;
              }
            }
          });
          wrapper.add(root);
          this.modelPrototypes.set(key, wrapper);
        } catch (err) {
          console.warn("Failed loading CC0 model:", key, err);
        }
      })
    );
    draco.dispose();
  }

  cloneModel(key, scaleMult = 1) {
    const proto = this.modelPrototypes.get(key);
    if (!proto) return null;
    const inst = proto.clone(true);
    if (scaleMult !== 1) inst.scale.setScalar(scaleMult);
    return inst;
  }

  snapshotVariant(label) {
    return {
      label,
      planId: this.state.planId,
      styleId: this.state.styleId,
      area: this.state.area,
      mats: { ...this.state.mats },
    };
  }

  getPlan() {
    return this.plans.find((p) => p.id === this.state.planId) || this.plans[0];
  }

  calcCost(override = null) {
    const s = override || this.state;
    const planMeta = BASE_PRICE_BY_PLAN[s.planId] || { base: 1050, lead: "35–55 天（示例工期）", spaceName: "办公空间" };
    const styleObj = STYLE_PRESETS[s.styleId] || STYLE_PRESETS.warmwood;
    let unit = planMeta.base + styleObj.delta;
    const breakdown = [];
    for (const [slot, meta] of Object.entries(SLOT_META)) {
      const mat = this.matById.get(s.mats[slot]) || this.matById.get(meta.defaultMat);
      const contrib = Math.round((mat ? mat.pricePerSqm : 200) * meta.weight);
      unit += contrib;
      breakdown.push({ slot, label: meta.label, mat, contrib });
    }
    const total = unit * (s.area || 400);
    return { unit, total, breakdown, lead: planMeta.lead, spaceName: planMeta.spaceName, styleName: styleObj.name };
  }

  encodeShareQuery() {
    const p = new URLSearchParams();
    p.set("plan", this.state.planId);
    p.set("style", this.state.styleId);
    p.set("area", String(this.state.area));
    p.set("fl", String(this.state.activeFloor));
    p.set("vm", this.state.viewMode);
    p.set("lt", this.state.lighting);
    p.set("cam", this.state.cameraPreset);
    p.set("m", Object.keys(SLOT_META).map((k) => this.state.mats[k]).join(","));
    return p.toString();
  }

  restoreFromUrl() {
    const q = new URLSearchParams(window.location.search);
    const plan = q.get("plan");
    if (plan && this.plans.some((x) => x.id === plan)) {
      this.state.planId = plan;
      this.state.area = this.plans.find((x) => x.id === plan).totalArea;
    }
    const style = q.get("style");
    if (style && STYLE_PRESETS[style]) {
      this.state.styleId = style;
      this.state.mats = { ...STYLE_PRESETS[style].mats };
    }
    const area = Number(q.get("area"));
    if (area >= 40 && area <= 20000) this.state.area = area;
    const fl = Number(q.get("fl"));
    if (!Number.isNaN(fl) && fl >= 0 && fl <= 3) this.state.activeFloor = fl;
    const vm = q.get("vm");
    if (["full", "cutaway", "xray", "explode"].includes(vm)) this.state.viewMode = vm;
    const lt = q.get("lt");
    if (lt === "day" || lt === "night") this.state.lighting = lt;
    const cam = q.get("cam");
    if (["bird", "iso", "entry", "core", "detail"].includes(cam)) this.state.cameraPreset = cam;
    const matsParam = q.get("m");
    if (matsParam) {
      const arr = matsParam.split(",");
      Object.keys(SLOT_META).forEach((k, i) => {
        if (arr[i] && this.matById.has(arr[i])) this.state.mats[k] = arr[i];
      });
    }
  }

  initThree() {
    const container = $("studioCanvasWrap");
    const w = container.clientWidth || 900;
    const h = container.clientHeight || 560;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6e1d8);
    this.scene.fog = new THREE.Fog(0xe6e1d8, 38, 95);

    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.12, 160);
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(10, 2.2, 7);

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isMobile, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    // Fallback PMREM RoomEnvironment while HDRI loads
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.75;
    pmrem.dispose();

    // Warm golden architectural sunlight raking through curtain walls
    this.hemiLight = new THREE.HemisphereLight(0xfff7eb, 0x7b7166, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe8c7, 2.35);
    this.sunLight.position.set(18, 19, 22);
    this.sunLight.castShadow = true;
    const sSize = this.isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(sSize, sSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 20;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    // Soft cool sky bounce fill from opposite side for rich sculptural contrast
    this.fillLight = new THREE.DirectionalLight(0xd9e8ff, 0.55);
    this.fillLight.position.set(-16, 10, -14);
    this.scene.add(this.fillLight);

    // Exterior architectural stone plaza
    const gGeo = new THREE.PlaneGeometry(140, 140);
    const gMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.88, metalness: 0.04 });
    this.groundMesh = new THREE.Mesh(gGeo, gMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.03;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 56;
    this.controls.addEventListener("start", () => {
      this.camAnim = null;
    });

    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.state.walkMode) {
        this.walkLookDrag = true;
        this.lastLookPt = { x: e.clientX, y: e.clientY };
      }
    });
    dom.addEventListener("pointermove", (e) => {
      if (this.state.walkMode && this.walkLookDrag) {
        const dx = e.clientX - this.lastLookPt.x;
        const dy = e.clientY - this.lastLookPt.y;
        this.lastLookPt = { x: e.clientX, y: e.clientY };
        this.walkYaw -= dx * 0.005;
        this.walkPitch = Math.max(-0.32, Math.min(0.32, this.walkPitch - dy * 0.0035));
      }
    });
    dom.addEventListener("pointerup", (e) => {
      this.walkLookDrag = false;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist < 7) this.handleCanvasClick(e);
    });

    window.addEventListener("resize", () => this.onResize());
    window.addEventListener("keydown", (e) => { this.keys[e.code] = true; });
    window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });
  }

  onResize() {
    if (!this.renderer || !this.camera) return;
    const wrap = $("studioCanvasWrap");
    if (!wrap) return;
    const w = wrap.clientWidth || 390;
    const h = wrap.clientHeight || 360;
    this.isMobile = window.innerWidth <= 768;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /* ===== True PBR Material with Derived Normal & Roughness Maps ===== */
  buildSlotMaterial(slot, matId) {
    const matInfo = this.matById.get(matId) || this.matById.get(SLOT_META[slot].defaultMat);
    const cat = matInfo ? matInfo.category : "";
    let roughness = 0.65;
    let metalness = 0.05;
    let normalScale = 0.9;
    let transparent = false;
    let opacity = 1.0;

    if (cat.includes("金属")) { roughness = 0.34; metalness = 0.72; normalScale = 0.42; }
    else if (cat.includes("石材") || cat.includes("水磨石")) { roughness = 0.56; metalness = 0.03; normalScale = 0.45; }
    else if (cat.includes("木作")) { roughness = 0.64; metalness = 0.02; normalScale = 0.55; }
    else if (cat.includes("织物") || cat.includes("地毯")) { roughness = 0.94; metalness = 0.0; normalScale = 0.75; }
    else if (cat.includes("微水泥") || cat.includes("涂料")) { roughness = 0.88; metalness = 0.01; normalScale = 0.35; }
    else if (cat.includes("玻璃") || slot === "partition") {
      roughness = 0.10;
      metalness = 0.15;
      transparent = true;
      opacity = 0.42;
      normalScale = 0.7;
    }

    // Physical scale repeats: ~2.0m per tile
    const repMap = { floor: [10, 7], wall: [8, 2.2], ceiling: [8, 6], partition: [4, 2.2], furniture: [2.5, 2.0] };
    const [rx, ry] = repMap[slot] || [4, 4];

    const pbr = new THREE.MeshStandardMaterial({
      color: new THREE.Color(matInfo ? matInfo.actualHex : "#dddddd"),
      roughness,
      metalness,
      transparent,
      opacity,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      envMapIntensity: slot === "ceiling" ? 0.32 : (cat.includes("金属") ? 0.95 : 0.52),
    });

    if (matInfo && matInfo.thumb) {
      const cacheKey = `${matInfo.thumb}|${rx}|${ry}`;
      const applyDerived = (img) => {
        let derived = this.derivedCache.get(cacheKey);
        if (!derived) {
          const d = deriveNormalAndRoughness(img, cat.includes("木作") ? 3.2 : 2.2);
          d.normalMap.repeat.set(rx, ry);
          d.roughMap.repeat.set(rx, ry);
          derived = d;
          this.derivedCache.set(cacheKey, derived);
        }
        pbr.normalMap = derived.normalMap;
        if (!transparent) pbr.roughnessMap = derived.roughMap;
        pbr.needsUpdate = true;
      };

      let tex = this.texCache.get(cacheKey);
      if (!tex) {
        const callbacks = [applyDerived];
        tex = this.texLoader.load(matInfo.thumb, (loaded) => {
          if (loaded.image) callbacks.forEach((cb) => cb(loaded.image));
          callbacks.length = 0;
        });
        tex.userData.derivedCallbacks = callbacks;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(rx, ry);
        tex.anisotropy = this.isMobile ? 2 : 8;
        this.texCache.set(cacheKey, tex);
      } else if (tex.image) {
        applyDerived(tex.image);
      } else if (tex.userData.derivedCallbacks) {
        tex.userData.derivedCallbacks.push(applyDerived);
      }
      pbr.map = tex;
      pbr.color.setHex(0xffffff);
    }

    pbr.userData = { slot, matId: matInfo?.id, matName: matInfo?.name || "" };
    return pbr;
  }

  refreshSlotMaterial(slot) {
    const matId = this.state.mats[slot];
    const newMat = this.buildSlotMaterial(slot, matId);
    const oldMat = this.slotMaterials[slot];
    this.slotMaterials[slot] = newMat;

    for (const mesh of this.pickableMeshes) {
      if (mesh.userData.slot === slot) {
        mesh.material = newMat;
      }
    }
    if (oldMat) oldMat.dispose();

    // Show 3D timber slats prominently when wall uses wood/slat or warmwood style
    if (slot === "wall") {
      const mInfo = this.matById.get(matId);
      const showSlats = Boolean(mInfo && (mInfo.name.includes("格栅") || mInfo.category === "木作饰面"));
      for (const sg of this.slatGroups) sg.visible = showSlats;
    }
    this.applyFloorMode(false);
  }

  addContactShadow(parent, x, y, z, w, d) {
    if (!this.aoTex) return;
    const mat = new THREE.MeshBasicMaterial({
      map: this.aoTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.01, z);
    parent.add(m);
  }

  /* ===== Beveled Architectural Reception Desk (No Boxy Blocks!) ===== */
  buildSculpturalReception(parent, x, floorY, z) {
    const g = new THREE.Group();
    g.position.set(x, floorY, z);

    // Base plinth recessed for floating architectural look + warm LED strip
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.45, metalness: 0.4 });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.72), darkMat);
    plinth.position.set(0, 0.07, 0);
    g.add(plinth);

    const stripMat = new THREE.MeshStandardMaterial({ color: 0xfff0d4, emissive: 0xffb347, emissiveIntensity: 0.85, roughness: 0.2 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.045, 0.82), stripMat);
    led.position.set(0, 0.15, 0.03);
    g.add(led);
    this.emissiveStrips.push(stripMat);

    // Beveled main monolithic counter body via ExtrudeGeometry
    const shape = new THREE.Shape();
    const hw = 1.9, hd = 0.44, r = 0.16;
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.88, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
    bodyGeo.rotateX(-Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, this.slotMaterials.furniture);
    body.position.y = 0.17;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { slot: "furniture", label: "雕塑接待前台" };
    g.add(body);
    this.pickableMeshes.push(body);

    // Brass / anodized trim inlay + countertop monitor
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a87c, roughness: 0.28, metalness: 0.82 });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.025, 0.025), brassMat);
    trim.position.set(0, 0.82, 0.47);
    g.add(trim);

    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.03), darkMat);
    screen.position.set(-0.55, 1.27, -0.05);
    screen.rotation.y = 0.18;
    screen.castShadow = true;
    g.add(screen);

    this.addContactShadow(parent, x, floorY, z, 4.6, 1.8);
    parent.add(g);
  }

  /* ===== Detailed Dual Workstation Island (Metal Legs, Divider, Dual Monitors, Real Chairs) ===== */
  buildWorkstationIsland(parent, x, floorY, z) {
    const g = new THREE.Group();
    g.position.set(x, floorY, z);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.35, metalness: 0.72 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.2, metalness: 0.5 });
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x7a8580, roughness: 0.92, metalness: 0.0 });

    // Beveled tabletop
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.05, 1.32), this.slotMaterials.furniture);
    top.position.y = 0.75;
    top.castShadow = true;
    top.receiveShadow = true;
    top.userData = { slot: "furniture", label: "开放办公工位" };
    g.add(top);
    this.pickableMeshes.push(top);

    // 4 A-frame metal legs
    for (const lx of [-1.06, 1.06]) {
      for (const lz of [-0.56, 0.56]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.73, 8), legMat);
        leg.position.set(lx, 0.365, lz);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    // Acoustic felt desk divider
    const div = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.34, 0.03), feltMat);
    div.position.set(0, 0.94, 0);
    div.castShadow = true;
    g.add(div);

    // 4 Monitors + stands
    for (const mx of [-0.58, 0.58]) {
      for (const [mz, rotY] of [[-0.14, Math.PI], [0.14, 0]]) {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), legMat);
        stand.position.set(mx, 0.84, mz);
        g.add(stand);
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.31, 0.025), screenMat);
        mon.position.set(mx, 1.02, mz);
        mon.rotation.y = rotY;
        mon.castShadow = true;
        g.add(mon);
      }
    }

    // 4 Real CC0 Chairs around the island
    for (const cx of [-0.58, 0.58]) {
      for (const [cz, rotY] of [[-0.92, 0], [0.92, Math.PI]]) {
        const chair = this.cloneModel("dining_chair", 1.0);
        if (chair) {
          chair.position.set(cx, 0, cz);
          chair.rotation.y = rotY;
          g.add(chair);
        }
      }
    }

    this.addContactShadow(parent, x, floorY, z, 2.9, 2.3);
    parent.add(g);
  }

  /* ===== Architectural Glass Display Plinth ===== */
  buildDisplayShowcase(parent, x, floorY, z) {
    const g = new THREE.Group();
    g.position.set(x, floorY, z);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xe6f2fa, roughness: 0.06, metalness: 0.18, transparent: true, opacity: 0.32 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a97c, roughness: 0.25, metalness: 0.82 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.84, 0.85), this.slotMaterials.furniture);
    base.position.y = 0.42;
    base.castShadow = true;
    base.receiveShadow = true;
    base.userData = { slot: "furniture", label: "品牌展陈中岛" };
    g.add(base);
    this.pickableMeshes.push(base);

    const glassCase = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.56, 0.78), glassMat);
    glassCase.position.y = 1.12;
    g.add(glassCase);

    // Sculptural bronze artifact inside showcase
    const art = new THREE.Mesh(new THREE.TorusKnotGeometry(0.14, 0.042, 48, 8), goldMat);
    art.position.y = 1.06;
    art.castShadow = true;
    g.add(art);

    this.addContactShadow(parent, x, floorY, z, 1.85, 1.35);
    parent.add(g);
  }

  /* ===== Clear & Rebuild Full 3D Building ===== */
  clearBuilding() {
    if (this.buildingGroup) {
      this.scene.remove(this.buildingGroup);
      this.buildingGroup.traverse((obj) => {
        if (obj.geometry && !obj.userData.sharedGeo) obj.geometry.dispose();
      });
    }
    this.buildingGroup = new THREE.Group();
    this.scene.add(this.buildingGroup);
    this.floorGroups = [];
    this.pickableMeshes = [];
    this.emissiveStrips = [];
    this.lampBulbs = [];
    this.nightLights = [];
    this.slatGroups = [];
  }

  buildScene() {
    this.clearBuilding();
    const plan = this.getPlan();

    for (const slot of Object.keys(SLOT_META)) {
      if (this.slotMaterials[slot]) this.slotMaterials[slot].dispose();
      this.slotMaterials[slot] = this.buildSlotMaterial(slot, this.state.mats[slot]);
    }

    const floorsData = plan.floors
      ? plan.floors
      : [{ level: 1, name: "1F", area: plan.totalArea, zones: plan.zones }];

    const scale = 0.032; // 760 -> 24.3m, 460 -> 14.7m
    const bw = 760 * scale;
    const bd = 460 * scale;
    const floorH = 3.9;
    const slabT = 0.24;

    this.walkBounds = {
      minX: -bw / 2 + 1.0,
      maxX: bw / 2 - 1.0,
      minZ: -bd / 2 + 1.0,
      maxZ: bd / 2 - 1.0,
    };

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.32, metalness: 0.78 });
    const glassFacadeMat = new THREE.MeshStandardMaterial({ color: 0xdbeaf5, roughness: 0.06, metalness: 0.18, transparent: true, opacity: 0.20 });
    const slabEdgeMat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.68, metalness: 0.12 });
    const rugMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b6, roughness: 0.94, metalness: 0.0 });
    const slatWoodMat = new THREE.MeshStandardMaterial({ color: 0xb9966d, roughness: 0.52, metalness: 0.04 });

    const wallInfo = this.matById.get(this.state.mats.wall);
    const showExtraSlats = Boolean(wallInfo && (wallInfo.name.includes("格栅") || wallInfo.category === "木作饰面"));

    floorsData.forEach((fl, idx) => {
      const fg = new THREE.Group();
      const baseY = idx * (floorH + slabT);
      fg.position.y = baseY;
      fg.userData = { level: fl.level, baseY, targetY: baseY, ceilingGroup: new THREE.Group() };

      // Structural slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.45, slabT, bd + 0.45), slabEdgeMat);
      slab.position.y = slabT / 2;
      slab.receiveShadow = true;
      slab.castShadow = true;
      fg.add(slab);

      // Floor surface (clickable PBR)
      const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.08, 0.04, bd - 0.08), this.slotMaterials.floor);
      mainFloor.position.y = slabT + 0.02;
      mainFloor.receiveShadow = true;
      mainFloor.userData = { slot: "floor", label: `${fl.level}F 地面` };
      fg.add(mainFloor);
      this.pickableMeshes.push(mainFloor);

      const wallY = slabT + floorH / 2;

      // North & West Architectural Feature Walls (clickable PBR)
      const northWall = new THREE.Mesh(new THREE.BoxGeometry(bw, floorH, 0.26), this.slotMaterials.wall);
      northWall.position.set(0, wallY, -bd / 2);
      northWall.castShadow = true;
      northWall.receiveShadow = true;
      northWall.userData = { slot: "wall", label: `${fl.level}F 主背景墙` };
      fg.add(northWall);
      this.pickableMeshes.push(northWall);

      const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.26, floorH, bd), this.slotMaterials.wall);
      westWall.position.set(-bw / 2, wallY, 0);
      westWall.castShadow = true;
      westWall.receiveShadow = true;
      westWall.userData = { slot: "wall", label: `${fl.level}F 侧墙面` };
      fg.add(westWall);
      this.pickableMeshes.push(westWall);

      // Baseboards (Skirting) & Top Cove Glow Strip along North & West walls for crisp architectural detail
      const skirtN = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.1, 0.11, 0.04), frameMat);
      skirtN.position.set(0, slabT + 0.09, -bd / 2 + 0.15);
      fg.add(skirtN);
      const skirtW = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, bd - 0.1), frameMat);
      skirtW.position.set(-bw / 2 + 0.15, slabT + 0.09, 0);
      fg.add(skirtW);

      // Architectural 3D vertical timber feature slats on West Accent Wall (visible always on feature panel + synced to wall)
      const featSlatGroup = new THREE.Group();
      for (let sx = -bw / 2 + 0.8; sx <= -bw / 2 + 8.4; sx += 0.22) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, floorH - 0.3, 0.08), this.slotMaterials.wall);
        slat.position.set(sx, wallY, -bd / 2 + 0.18);
        slat.castShadow = true;
        slat.receiveShadow = true;
        slat.userData = { slot: "wall", label: "立体木格栅墙" };
        featSlatGroup.add(slat);
        this.pickableMeshes.push(slat);
      }
      featSlatGroup.visible = showExtraSlats;
      fg.add(featSlatGroup);
      this.slatGroups.push(featSlatGroup);

      // Permanent Warm Wood Acoustic Accent Rib Panel on West Wall (adds Foster+Partners architectural signature)
      for (let sz = -bd / 2 + 1.2; sz <= bd / 2 - 1.2; sz += 0.28) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, floorH - 0.28, 0.07), slatWoodMat);
        rib.position.set(-bw / 2 + 0.16, wallY, sz);
        rib.castShadow = true;
        rib.receiveShadow = true;
        fg.add(rib);
      }

      // Wall-wash Cove Light Strip at top of North wall
      const coveMat = new THREE.MeshStandardMaterial({ color: 0xfff3de, emissive: 0xffc675, emissiveIntensity: 0.75, roughness: 0.2 });
      const coveN = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.8, 0.05, 0.08), coveMat);
      coveN.position.set(0, slabT + floorH - 0.16, -bd / 2 + 0.18);
      fg.add(coveN);
      this.emissiveStrips.push(coveMat);

      // Architectural structural columns
      for (const cx of [-bw * 0.18, bw * 0.22]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, floorH, 16), this.slotMaterials.wall);
        col.position.set(cx, wallY, bd * 0.34);
        col.castShadow = true;
        col.receiveShadow = true;
        col.userData = { slot: "wall", label: "建筑结构圆柱" };
        fg.add(col);
        this.pickableMeshes.push(col);
      }

      // South & East Full-Height Curtain Glass Walls with crisp mullions
      const southGlass = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.3, floorH - 0.18, 0.05), glassFacadeMat);
      southGlass.position.set(0, wallY, bd / 2);
      fg.add(southGlass);
      for (let mx = -bw / 2; mx <= bw / 2 + 0.01; mx += bw / 6) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.08, floorH, 0.14), frameMat);
        mul.position.set(mx, wallY, bd / 2);
        mul.castShadow = true;
        fg.add(mul);
      }
      const southTransom = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, 0.14), frameMat);
      southTransom.position.set(0, slabT + floorH - 0.08, bd / 2);
      fg.add(southTransom);

      const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, floorH - 0.18, bd - 0.3), glassFacadeMat);
      eastGlass.position.set(bw / 2, wallY, 0);
      fg.add(eastGlass);
      for (let mz = -bd / 2; mz <= bd / 2 + 0.01; mz += bd / 4) {
        const mul = new THREE.Mesh(new THREE.BoxGeometry(0.14, floorH, 0.08), frameMat);
        mul.position.set(bw / 2, wallY, mz);
        mul.castShadow = true;
        fg.add(mul);
      }

      // Populate zones with dense, realistic CC0 models + architectural built-ins
      const floorY = slabT + 0.04;
      for (const z of fl.zones) {
        const [rx, ry, rw, rh] = z.rect;
        const zx = (rx + rw / 2 - 400) * scale;
        const zz = (ry + rh / 2 - 250) * scale;
        const zw = rw * scale;
        const zd = rh * scale;

        const role = this.inferRole(z);
        // Interior frameless glass partition (skip open lobby-to-retail divider on 1F for clean architectural sightline)
        if (rx > 50 && !(fl.level === 1 && role === "retail")) {
          const px = (rx - 400) * scale - 0.06;
          const pLen = Math.max(1.4, zd - 1.3);
          const partMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, floorH - 0.22, pLen), this.slotMaterials.partition);
          partMesh.position.set(px, slabT + (floorH - 0.22) / 2, zz);
          partMesh.userData = { slot: "partition", label: `${z.name} 隔断` };
          fg.add(partMesh);
          this.pickableMeshes.push(partMesh);

          const pTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, pLen), frameMat);
          pTop.position.set(px, slabT + floorH - 0.18, zz);
          fg.add(pTop);
          const pBot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.06, pLen), frameMat);
          pBot.position.set(px, floorY + 0.03, zz);
          fg.add(pBot);
        }

        this.populateZoneWithCC0(fg, role, zx, zz, zw, zd, floorY, floorH, rugMat);
      }

      // Multi-floor vertical stair + glass elevator core
      if (floorsData.length > 1) {
        const coreX = -bw / 2 + 2.6;
        const coreZ = bd / 2 - 2.3;
        const elev = new THREE.Mesh(new THREE.BoxGeometry(2.0, floorH, 2.0), this.slotMaterials.partition);
        elev.position.set(coreX, wallY, coreZ);
        elev.userData = { slot: "partition", label: "观光电梯井" };
        fg.add(elev);
        this.pickableMeshes.push(elev);

        for (let s = 0; s < 11; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.10, 0.30), this.slotMaterials.furniture);
          step.position.set(coreX + 2.2, floorY + 0.22 + s * (floorH / 12), coreZ - 1.3 + s * 0.24);
          step.castShadow = true;
          step.receiveShadow = true;
          step.userData = { slot: "furniture", label: "联通楼梯踏步" };
          fg.add(step);
          this.pickableMeshes.push(step);
        }
      }

      // Ceiling + Recessed Downlights + Linear LED Strips + Real CC0 Pendant Lamps
      const cg = fg.userData.ceilingGroup;
      const ceilMesh = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.14, 0.12, bd - 0.14), this.slotMaterials.ceiling);
      ceilMesh.position.y = slabT + floorH - 0.06;
      ceilMesh.receiveShadow = true;
      ceilMesh.userData = { slot: "ceiling", label: `${fl.level}F 天花吊顶` };
      cg.add(ceilMesh);
      this.pickableMeshes.push(ceilMesh);

      // Recessed architectural downlights grid
      const dlRingMat = frameMat;
      const dlGlowMat = new THREE.MeshStandardMaterial({ color: 0xfff8ea, emissive: 0xffd599, emissiveIntensity: 0.7, roughness: 0.15 });
      this.emissiveStrips.push(dlGlowMat);
      for (let lx = -bw * 0.36; lx <= bw * 0.37; lx += bw * 0.24) {
        for (let lz = -bd * 0.32; lz <= bd * 0.33; lz += bd * 0.32) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), dlRingMat);
          ring.position.set(lx, slabT + floorH - 0.13, lz);
          cg.add(ring);
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.035, 12), dlGlowMat);
          bulb.position.set(lx, slabT + floorH - 0.135, lz);
          cg.add(bulb);
        }
      }

      // Linear suspended light channels
      for (const lz of [-bd * 0.18, bd * 0.18]) {
        const sMat = new THREE.MeshStandardMaterial({ color: 0xfff7e6, emissive: 0xffd394, emissiveIntensity: 0.55, roughness: 0.2 });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.68, 0.04, 0.12), sMat);
        strip.position.set(0, slabT + floorH - 0.14, lz);
        cg.add(strip);
        this.emissiveStrips.push(sMat);
      }

      // Real CC0 Pendant Lamps suspended over lobby & core zones
      for (const [px, pz] of [[-bw * 0.22, -bd * 0.14], [bw * 0.08, -bd * 0.14], [bw * 0.32, 0.0]]) {
        const pLamp = this.cloneModel("pendant_lamp", 1.0);
        if (pLamp) {
          pLamp.position.set(px, slabT + floorH - 0.85, pz);
          cg.add(pLamp);
          // Warm emissive bulb inside pendant
          const bMat = new THREE.MeshStandardMaterial({ color: 0xfff2d6, emissive: 0xffb957, emissiveIntensity: 1.2 });
          const bMesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), bMat);
          bMesh.position.set(px, slabT + floorH - 0.72, pz);
          cg.add(bMesh);
          this.lampBulbs.push(bMat);
        }
      }
      fg.add(cg);

      // Warm architectural interior accent point lights (3 per floor)
      for (const [lx, lz] of [[-bw * 0.24, -bd * 0.12], [bw * 0.05, 0.0], [bw * 0.30, 0.0]]) {
        const pt = new THREE.PointLight(0xffcb85, 0, 16, 1.45);
        pt.position.set(lx, slabT + floorH - 0.75, lz);
        fg.add(pt);
        this.nightLights.push(pt);
      }

      this.buildingGroup.add(fg);
      this.floorGroups.push(fg);
    });
  }

  inferRole(z) {
    if (z.role) return z.role;
    const n = z.name || "";
    if (n.includes("前台") || n.includes("前厅") || n.includes("大堂") || n.includes("接待") || n.includes("迎宾")) return "lobby";
    if (n.includes("会议") || n.includes("洽谈") || n.includes("高管") || n.includes("签约") || n.includes("视听")) return "meeting";
    if (n.includes("工位") || n.includes("办公") || n.includes("研发")) return "office";
    if (n.includes("餐") || n.includes("吧") || n.includes("卡座") || n.includes("茶水") || n.includes("水吧") || n.includes("后厨")) return "dining";
    if (n.includes("展") || n.includes("陈列") || n.includes("橱窗") || n.includes("零售")) return "retail";
    if (n.includes("诊") || n.includes("影像") || n.includes("消毒") || n.includes("候诊")) return "medical";
    return "lounge";
  }

  placeModel(parent, key, x, y, z, rotY = 0, scaleMult = 1, shadowSize = 1.4) {
    const m = this.cloneModel(key, scaleMult);
    if (!m) return;
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    parent.add(m);
    if (shadowSize > 0) this.addContactShadow(parent, x, y, z, shadowSize, shadowSize);
  }

  populateZoneWithCC0(parent, role, cx, cz, zw, zd, floorY, floorH, rugMat) {
    const addRug = (x, z, rw, rd) => {
      const rugModel = this.cloneModel("rug");
      if (rugModel) {
        rugModel.scale.set(rw / 4, 1, rd / 2.6);
        rugModel.position.set(x, floorY, z);
        rugModel.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        parent.add(rugModel);
        return;
      }
      const rug = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.014, rd), rugMat);
      rug.position.set(x, floorY + 0.007, z);
      rug.receiveShadow = true;
      parent.add(rug);
    };

    if (role === "lobby") {
      // Sculptural reception desk + lounge sofa & armchairs on area rug + large CC0 potted plants + wooden credenza
      this.buildSculpturalReception(parent, cx - zw * 0.08, floorY, cz - zd * 0.16);
      addRug(cx + zw * 0.06, cz + zd * 0.22, Math.min(4.2, zw * 0.62), Math.min(2.6, zd * 0.42));
      this.placeModel(parent, "sofa", cx + zw * 0.06, floorY + 0.015, cz + zd * 0.28, Math.PI, 1.05, 2.2);
      this.placeModel(parent, "coffee_table", cx + zw * 0.06, floorY + 0.015, cz + zd * 0.14, 0, 1.0, 1.3);
      this.placeModel(parent, "lounge_chair", cx - zw * 0.24, floorY + 0.015, cz + zd * 0.18, Math.PI * 0.4, 1.0, 1.1);
      this.placeModel(parent, "plant", cx + zw * 0.34, floorY, cz - zd * 0.36, 0.4, 0.72, 0.9);
      this.placeModel(parent, "plant", cx - zw * 0.40, floorY, cz - zd * 0.34, 1.8, 0.68, 0.85);
      this.placeModel(parent, "display_shelf", cx + zw * 0.17, floorY, cz - zd * 0.44, Math.PI / 2, 1.0, 1.2);
    } else if (role === "office") {
      // Dense realistic workstation islands with clear walkways + side storage cabinet & plants
      const cols = Math.max(1, Math.min(3, Math.floor((zw - 1.2) / 3.2)));
      const rows = Math.max(1, Math.min(2, Math.floor((zd - 1.2) / 3.0)));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const wx = cx - ((cols - 1) * 3.1) / 2 + c * 3.1;
          const wz = cz - ((rows - 1) * 2.8) / 2 + r * 2.8;
          this.buildWorkstationIsland(parent, wx, floorY, wz);
        }
      }
      this.placeModel(parent, "cabinet", cx - zw * 0.38, floorY, cz - zd * 0.36, 0, 1.05, 1.6);
      this.placeModel(parent, "plant", cx + zw * 0.40, floorY, cz - zd * 0.36, 0.8, 0.72, 0.9);
    } else if (role === "meeting") {
      addRug(cx, cz, Math.min(4.8, zw * 0.72), Math.min(3.0, zd * 0.62));
      this.placeModel(parent, this.modelPrototypes.has("meeting_table") ? "meeting_table" : "wood_table", cx, floorY + 0.015, cz, 0, this.modelPrototypes.has("meeting_table") ? 1 : Math.min(1.45, zw * 0.22), 2.8);
      for (const sx of [-1.1, 0, 1.1]) {
        this.placeModel(parent, "dining_chair", cx + sx, floorY + 0.015, cz - 0.82, 0, 1.0, 0.75);
        this.placeModel(parent, "dining_chair", cx + sx, floorY + 0.015, cz + 0.82, Math.PI, 1.0, 0.75);
      }
      this.placeModel(parent, "cabinet", cx, floorY, cz - zd * 0.38, 0, 1.0, 1.5);
      this.placeModel(parent, "plant", cx + zw * 0.36, floorY, cz - zd * 0.36, 0.5, 0.72, 0.9);
    } else if (role === "retail") {
      const count = Math.max(2, Math.min(3, Math.floor(zw / 2.4)));
      for (let i = 0; i < count; i++) {
        const px = cx - ((count - 1) * 2.15) / 2 + i * 2.15;
        this.buildDisplayShowcase(parent, px, floorY, cz - zd * 0.06);
      }
      if (this.modelPrototypes.has("display_shelf")) {
        this.placeModel(parent, "display_shelf", cx - zw * 0.26, floorY, cz - zd * 0.43, Math.PI / 2, 1.0, 1.2);
      } else {
        this.placeModel(parent, "cabinet", cx - zw * 0.26, floorY, cz - zd * 0.36, 0, 1.05, 1.5);
      }
      this.placeModel(parent, "cabinet", cx + zw * 0.22, floorY, cz - zd * 0.36, 0, 1.05, 1.5);
      this.placeModel(parent, "lounge_chair", cx, floorY, cz + zd * 0.30, Math.PI, 1.0, 1.0);
      this.placeModel(parent, "plant", cx + zw * 0.38, floorY, cz - zd * 0.36, 1.2, 0.68, 0.85);
    } else if (role === "dining") {
      // Bar cabinet + multiple dining table sets with CC0 chairs + potted greenery
      this.placeModel(parent, "cabinet", cx, floorY, cz - zd * 0.34, 0, 1.15, 1.7);
      const tRows = Math.max(1, Math.min(2, Math.floor(zd / 3.4)));
      for (let r = 0; r < tRows; r++) {
        const tz = cz + (r === 0 ? 0.2 : zd * 0.28);
        this.placeModel(parent, "wood_table", cx, floorY, tz, 0, 0.95, 1.8);
        this.placeModel(parent, "dining_chair", cx - 0.55, floorY, tz - 0.72, 0, 0.96, 0.7);
        this.placeModel(parent, "dining_chair", cx + 0.55, floorY, tz - 0.72, 0, 0.96, 0.7);
        this.placeModel(parent, "dining_chair", cx - 0.55, floorY, tz + 0.72, Math.PI, 0.96, 0.7);
        this.placeModel(parent, "dining_chair", cx + 0.55, floorY, tz + 0.72, Math.PI, 0.96, 0.7);
      }
      this.placeModel(parent, "plant", cx - zw * 0.32, floorY, cz - zd * 0.32, 0.3, 1.0, 1.0);
    } else if (role === "medical") {
      this.placeModel(parent, "cabinet", cx, floorY, cz - zd * 0.34, 0, 1.05, 1.5);
      this.placeModel(parent, "wood_table", cx, floorY, cz + 0.1, 0, 0.9, 1.6);
      this.placeModel(parent, "lounge_chair", cx - 0.9, floorY, cz + 0.4, Math.PI * 0.35, 0.95, 1.0);
      this.placeModel(parent, "lounge_chair", cx + 0.9, floorY, cz + 0.4, -Math.PI * 0.35, 0.95, 1.0);
      this.placeModel(parent, "plant", cx + zw * 0.32, floorY, cz - zd * 0.3, 0.7, 0.95, 1.0);
    } else {
      // Lounge / collaboration / corridor accent
      addRug(cx, cz, Math.min(3.4, zw * 0.55), Math.min(2.2, zd * 0.55));
      this.placeModel(parent, "sofa", cx, floorY + 0.015, cz - 0.5, 0, 0.95, 2.0);
      this.placeModel(parent, "coffee_table", cx, floorY + 0.015, cz + 0.45, 0, 0.95, 1.2);
      this.placeModel(parent, "plant", cx + zw * 0.30, floorY, cz - 0.4, 0.9, 0.95, 1.0);
    }
  }

  /* ===== Floor Mode & Visibility ===== */
  applyFloorMode(immediate = false) {
    const mode = this.state.viewMode;
    const af = this.state.activeFloor;
    const totalFloors = this.floorGroups.length;

    this.floorGroups.forEach((fg, idx) => {
      const lvl = fg.userData.level;
      const isAbove = af > 0 && lvl > af;
      const isTopVisible = af === 0 ? lvl === totalFloors : lvl === af;

      const explodeGap = mode === "explode" ? idx * 3.1 : 0;
      fg.userData.targetY = fg.userData.baseY + explodeGap;
      if (immediate) fg.position.y = fg.userData.targetY;

      if (mode === "cutaway") {
        fg.visible = af === 0 ? true : lvl <= af;
        fg.userData.ceilingGroup.visible = af === 0 ? lvl < totalFloors : lvl < af;
        this.setGroupXray(fg, false);
      } else if (mode === "xray") {
        fg.visible = true;
        fg.userData.ceilingGroup.visible = !isTopVisible;
        this.setGroupXray(fg, isAbove || (af === 0 && lvl > 1));
      } else if (mode === "explode") {
        fg.visible = true;
        fg.userData.ceilingGroup.visible = false;
        this.setGroupXray(fg, false);
      } else {
        fg.visible = af === 0 ? true : lvl <= af;
        fg.userData.ceilingGroup.visible = true;
        this.setGroupXray(fg, false);
      }
    });
  }

  setGroupXray(fg, enable) {
    fg.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (enable) {
        if (!obj.userData.origMat) obj.userData.origMat = obj.material;
        if (!obj.userData.xrayMat) {
          obj.userData.xrayMat = new THREE.MeshStandardMaterial({
            color: 0x9ec5f0,
            transparent: true,
            opacity: 0.14,
            roughness: 0.25,
            depthWrite: false,
          });
        }
        obj.material = obj.userData.xrayMat;
      } else if (obj.userData.origMat) {
        obj.material = (obj.userData.slot && this.slotMaterials[obj.userData.slot]) || obj.userData.origMat;
        obj.userData.origMat = null;
      }
    });
  }

  /* ===== Day / Night Lighting ===== */
  applyLighting(mode) {
    this.state.lighting = mode;
    if (!this.scene) return;
    const isNight = mode === "night";
    const bgHex = isNight ? 0x090d16 : 0xe6e1d8;
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.scene.environmentIntensity = isNight ? 0.13 : 0.58;
    this.groundMesh.material.color.setHex(isNight ? 0x0d111a : 0xc9c3b8);

    this.sunLight.intensity = isNight ? 0.08 : 2.65;
    this.sunLight.color.setHex(isNight ? 0x5c7eb8 : 0xffdfad);
    this.fillLight.intensity = isNight ? 0.04 : 0.38;
    this.hemiLight.intensity = isNight ? 0.08 : 0.42;
    this.renderer.toneMappingExposure = isNight ? 0.88 : 1.02;

    for (const sMat of this.emissiveStrips) {
      sMat.emissiveIntensity = isNight ? 3.4 : 0.72;
    }
    for (const bMat of this.lampBulbs) {
      bMat.emissiveIntensity = isNight ? 4.2 : 1.05;
    }
    for (const pt of this.nightLights) {
      pt.intensity = isNight ? 28.0 : 2.8;
    }
  }

  /* ===== Architectural-Photography Composed Camera Presets ===== */
  getCameraTargetForPreset(preset) {
    const flIdx = Math.max(0, (this.state.activeFloor || 1) - 1);
    const fg = this.floorGroups[Math.min(flIdx, this.floorGroups.length - 1)];
    const baseY = fg ? fg.userData.targetY : 0;
    const isMulti = this.floorGroups.length > 1 && this.state.activeFloor === 0;
    const midY = isMulti ? 5.6 : baseY + 1.5;

    switch (preset) {
      case "entry":
        // Unobstructed architectural lobby composition: sculptural reception + timber feature wall + sofa lounge + sunlight
        return { pos: new THREE.Vector3(1.2, baseY + 1.62, 4.8), target: new THREE.Vector3(-5.6, baseY + 1.30, -3.6) };
      case "core":
        // Interior eye-level sweep across gallery showcases, cafe seating, pendant lamps & curtain wall
        return { pos: new THREE.Vector3(-3.0, baseY + 1.66, 4.4), target: new THREE.Vector3(5.6, baseY + 1.24, -2.4) };
      case "detail":
        // Unobstructed close-up material shot of feature wall, reception stone/wood edge & floor texture
        return { pos: new THREE.Vector3(-2.6, baseY + 1.50, 0.2), target: new THREE.Vector3(-7.0, baseY + 1.32, -5.6) };
      case "iso":
        return { pos: new THREE.Vector3(20.5, isMulti ? 18.5 : 13.5, 20.5), target: new THREE.Vector3(0, midY, 0) };
      case "bird":
        return { pos: new THREE.Vector3(0, isMulti ? 31 : 23, isMulti ? 16 : 13), target: new THREE.Vector3(0, midY * 0.55, 0) };
      default:
        return { pos: new THREE.Vector3(2.8, baseY + 1.65, 5.4), target: new THREE.Vector3(-5.8, baseY + 1.35, -3.6) };
    }
  }

  moveToPreset(preset, durationMs = 800) {
    if (this.state.walkMode) this.toggleWalkMode(false);
    this.state.cameraPreset = preset;

    // Auto-switch cutaway when viewing bird/iso, and full ceiling when viewing interior shots (entry/core/detail)
    if (preset === "bird" || preset === "iso") {
      if (this.state.viewMode === "full") {
        this.state.viewMode = "cutaway";
        this.applyFloorMode(false);
      }
    } else if (this.state.viewMode === "cutaway" || this.state.viewMode === "explode") {
      this.state.viewMode = "full";
      this.applyFloorMode(false);
    }

    if (this.camera && this.controls) {
      this.camera.fov = 54;
      this.camera.up.set(0, 1, 0);
      this.camera.updateProjectionMatrix();
      const { pos, target } = this.getCameraTargetForPreset(preset);
      this.camAnim = {
        startTime: performance.now(),
        duration: durationMs,
        fromPos: this.camera.position.clone(),
        toPos: pos,
        fromTarget: this.controls.target.clone(),
        toTarget: target,
      };
    }
    document.querySelectorAll("[data-cam-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.camPreset === preset);
    });
    document.querySelectorAll("[data-view-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.viewMode === this.state.viewMode);
    });
  }

  startOpeningDolly() {
    if (!this.camera || !this.controls) return;
    // Cinematic slow push-in inside the lobby
    this.camera.position.set(5.4, 1.95, 6.2);
    this.controls.target.set(-5.8, 1.35, -3.6);
    this.controls.update();
    this.moveToPreset(this.state.cameraPreset, 1600);
  }

  /* ===== Zero-Roll Level First-Person Walk Mode (y=1.60m, FOV=64°, roll=0) ===== */
  toggleWalkMode(forceVal = null) {
    const next = forceVal !== null ? forceVal : !this.state.walkMode;
    this.state.walkMode = next;
    $("btnWalkMode")?.classList.toggle("active", next);
    if ($("walkJoystickWrap")) $("walkJoystickWrap").hidden = !next;
    if ($("walkHintBar")) $("walkHintBar").hidden = !next;

    // On mobile, collapse bottom drawer so it never obscures the joystick!
    if (next && this.isMobile) this.setDrawerOpen(false);

    if (!this.camera || !this.controls) return;
    if (next) {
      this.state.viewMode = "full";
      this.applyFloorMode(false);
      this.camAnim = null;
      this.controls.enabled = false;
      this.camera.fov = 64;
      this.camera.up.set(0, 1, 0);
      this.camera.updateProjectionMatrix();

      const flIdx = Math.max(0, (this.state.activeFloor || 1) - 1);
      const fg = this.floorGroups[Math.min(flIdx, this.floorGroups.length - 1)];
      const eyeY = (fg ? fg.position.y : 0) + 0.28 + 1.60;
      this.camera.position.set(1.8, eyeY, 4.4);
      this.walkYaw = 0.58; // Facing sculptural lobby reception & lounge cleanly
      this.walkPitch = 0.0; // Strictly level horizon!
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.set(this.walkPitch, this.walkYaw, 0);
      window.scrollTo({ top: 0, behavior: "instant" });
    } else {
      this.camera.fov = 54;
      this.camera.updateProjectionMatrix();
      this.controls.enabled = true;
      const forward = new THREE.Vector3(0, 0, -4).applyEuler(new THREE.Euler(this.walkPitch, this.walkYaw, 0, "YXZ"));
      this.controls.target.copy(this.camera.position).add(forward);
    }
  }

  /* ===== Mobile Bottom Sheet Drawer ===== */
  setDrawerOpen(open) {
    this.state.drawerOpen = open;
    const panel = $("studioPanel");
    if (panel) panel.classList.toggle("drawer-open", open);
    const btn = $("mobileDrawerToggle");
    if (btn) btn.setAttribute("aria-expanded", String(open));
    const lbl = $("drawerToggleLabel");
    if (lbl) lbl.textContent = open ? "▼ 收起控制台" : "▲ 展开空间与材料控制";
  }

  /* ===== Raycast Click Material Picker ===== */
  handleCanvasClick(e) {
    if (!this.renderer || !this.camera || this.pickableMeshes.length === 0) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickableMeshes.filter((m) => m.visible && m.parent?.visible), false);
    if (hits.length > 0) {
      const slot = hits[0].object.userData.slot;
      if (slot && SLOT_META[slot]) {
        this.openMaterialPicker(slot, hits[0].object.userData.label);
      }
    }
  }

  openMaterialPicker(slot, clickedLabel = "") {
    this.state.activeSlot = slot;
    const meta = SLOT_META[slot];
    $("pickerSlotTitle").textContent = `更换${meta.label}${clickedLabel ? " · " + clickedLabel : ""}`;
    $("pickerSearch").value = "";
    this.renderPickerList(slot, "");
    $("studioMatPicker").hidden = false;
  }

  renderPickerList(slot, query) {
    const meta = SLOT_META[slot];
    const q = query.trim().toLowerCase();
    const matched = this.materials.filter((m) => {
      const usageHit = m.usages.includes(meta.usage);
      if (!usageHit && !q) return false;
      if (q) return `${m.name} ${m.category} ${m.colorFamily} ${m.spec}`.toLowerCase().includes(q);
      return true;
    });
    const list = matched.length ? matched : this.materials.slice(0, 24);
    const grid = $("pickerGrid");
    grid.innerHTML = list
      .map(
        (m) => `
      <button type="button" class="picker-item ${this.state.mats[slot] === m.id ? "active" : ""}" data-pick-mat="${m.id}">
        <img src="${m.thumb}" alt="${m.name}" width="80" height="60" loading="lazy">
        <div>
          <strong>${m.name}</strong>
          <small>${m.colorFamily} · ¥${m.pricePerSqm}/㎡ 示例价</small>
        </div>
      </button>`
      )
      .join("");
    grid.querySelectorAll("[data-pick-mat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.state.mats[slot] = btn.dataset.pickMat;
        if (this.webglOk) this.refreshSlotMaterial(slot);
        this.updateCostAndUI();
        this.renderPickerList(slot, $("pickerSearch").value);
      });
    });
  }

  /* ===== Auto Narrated Tour ===== */
  startTour() {
    this.stopTour();
    this.state.tourActive = true;
    this.state.tourPaused = false;
    this.state.tourIndex = 0;
    $("tourSubtitleBar").hidden = false;
    $("btnAutoTour").classList.add("active");
    this.runTourStep();
  }

  getTourSteps() {
    const plan = this.getPlan();
    const cost = this.calcCost();
    const floorMat = this.matById.get(this.state.mats.floor)?.name || "";
    const wallMat = this.matById.get(this.state.mats.wall)?.name || "";
    return [
      { cam: "entry", text: `【1/5 入口第一印象】${plan.title}，雕塑石材前台搭配「${wallMat}」与室内绿植，营造高端商业迎宾氛围。` },
      { cam: "core", text: `【2/5 核心功能区】地面铺设「${floorMat}」，配合高密度工位/展陈动线与垂吊灯具。` },
      { cam: "detail", text: `【3/5 PBR 材质特写】近距离检视墙面、木格栅、长虹玻璃与定制台面的真实光影与凹凸质感。` },
      { cam: "iso", text: `【4/5 轴测剖面】当前选用「${cost.styleName}」，支持多层剖切、半透明透视与爆炸视图查看空间关系。` },
      { cam: "bird", text: `【5/5 示例造价测算】套内 ${this.state.area}㎡，示例单价 ${fmtMoney(cost.unit)}/㎡，预估示例总造价 ${fmtMoney(cost.total)}。` },
    ];
  }

  runTourStep() {
    if (!this.state.tourActive) return;
    const steps = this.getTourSteps();
    const step = steps[this.state.tourIndex % steps.length];
    this.moveToPreset(step.cam, 950);
    $("tourSubtitleText").textContent = step.text;
    $("btnTourPause").textContent = this.state.tourPaused ? "继续讲解" : "暂停";
    clearTimeout(this.tourTimer);
    if (!this.state.tourPaused) {
      this.tourTimer = setTimeout(() => {
        this.state.tourIndex = (this.state.tourIndex + 1) % steps.length;
        this.runTourStep();
      }, 4200);
    }
  }

  stopTour() {
    this.state.tourActive = false;
    this.state.tourPaused = false;
    clearTimeout(this.tourTimer);
    if ($("tourSubtitleBar")) $("tourSubtitleBar").hidden = true;
    $("btnAutoTour")?.classList.remove("active");
  }

  /* ===== A/B Compare ===== */
  renderABCompare() {
    const a = this.state.variantA;
    const b = this.state.variantB;
    const ca = this.calcCost(a);
    const cb = this.calcCost(b);
    const diff = cb.total - ca.total;

    const buildCard = (key, v, c) => `
      <div class="ab-col ${this.state.activeVariant === key ? "active" : ""}">
        <div class="ab-head"><strong>${v.label}</strong><span class="badge">${c.styleName}</span></div>
        <div class="ab-price">${fmtMoney(c.total)} <small>示例总价（${fmtMoney(c.unit)}/㎡）</small></div>
        <ul class="ab-list">${c.breakdown.map((x) => `<li><span>${x.label}</span><strong>${x.mat?.name || "-"}</strong></li>`).join("")}</ul>
        <button type="button" class="btn btn-primary btn-sm" data-apply-ab="${key}">在 3D 中加载此方案</button>
      </div>`;

    $("abCompareBody").innerHTML =
      buildCard("A", a, ca) + buildCard("B", b, cb) +
      `<div class="ab-diff-bar">方案 B 相对方案 A 示例差价：<strong>${diff >= 0 ? "+" : ""}${fmtMoney(diff)}</strong>（均为示例价格）</div>`;

    $("abCompareBody").querySelectorAll("[data-apply-ab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.applyAb;
        const src = key === "A" ? this.state.variantA : this.state.variantB;
        this.state.activeVariant = key;
        this.state.planId = src.planId;
        this.state.styleId = src.styleId;
        this.state.area = src.area;
        this.state.mats = { ...src.mats };
        if (this.webglOk) {
          this.buildScene();
          this.applyLighting(this.state.lighting);
          this.applyFloorMode(true);
        }
        this.updateCostAndUI();
        this.renderABCompare();
      });
    });
  }

  /* ===== Summary & Lead Sync ===== */
  openSummaryModal() {
    const plan = this.getPlan();
    const cost = this.calcCost();
    const shareUrl = `${window.location.origin}${window.location.pathname}?${this.encodeShareQuery()}#studio3d`;
    history.replaceState(null, "", `?${this.encodeShareQuery()}`);

    $("summary3dContent").innerHTML = `
      <div class="sum3d-grid">
        <div><span>所选平面</span><strong>${plan.title}</strong></div>
        <div><span>楼层与面积</span><strong>${plan.floors ? plan.floors.length + " 层" : "单层"} · ${this.state.area} ㎡</strong></div>
        <div><span>设计风格</span><strong>${cost.styleName}</strong></div>
        <div><span>示例工期</span><strong>${cost.lead}</strong></div>
        <div><span>示例单价</span><strong>${fmtMoney(cost.unit)} / ㎡（示例价格）</strong></div>
        <div><span>示例总造价</span><strong style="color:var(--accent)">${fmtMoney(cost.total)}（示例价格）</strong></div>
      </div>
      <h4 style="margin:14px 0 8px;font-size:13px;">五大区域已选写实材料</h4>
      <ul class="sum3d-mats">
        ${cost.breakdown.map((b) => `<li><span class="color-dot" style="background:${b.mat?.actualHex || "#ccc"}"></span><span>${b.label}：<strong>${b.mat?.name || "-"}</strong>（${b.mat?.colorFamily || ""}）</span><em>+¥${b.contrib}/㎡ 示例价</em></li>`).join("")}
      </ul>
      <div class="share-url-row">
        <input type="text" id="share3dUrlInput" readonly value="${shareUrl}" aria-label="方案分享链接">
        <button type="button" class="btn btn-outline btn-sm" id="btnCopyShareUrl">复制链接</button>
      </div>
      <div id="copyUrlHint" class="muted small" style="margin-top:6px;">打开该链接可完整还原当前的平面、楼层、灯光与全部 3D 材料配置。</div>
    `;

    $("btnCopyShareUrl").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        $("copyUrlHint").textContent = "✓ 分享链接已复制到剪贴板。";
      } catch {
        $("share3dUrlInput").select();
        $("copyUrlHint").textContent = "已全选链接，请按 Ctrl/Cmd+C 复制。";
      }
    });
    $("summary3dModal").hidden = false;
  }

  sync3DToLeadForm() {
    const plan = this.getPlan();
    const cost = this.calcCost();
    const shareUrl = `${window.location.origin}${window.location.pathname}?${this.encodeShareQuery()}#studio3d`;
    const matStr = cost.breakdown.map((b) => `${b.label}:${b.mat?.name || "-"}`).join("；");
    const fullText = `【3D演示方案】平面：${plan.title}｜风格：${cost.styleName}｜面积：${this.state.area}㎡｜示例单价：${fmtMoney(cost.unit)}/㎡｜示例总价：${fmtMoney(cost.total)}｜示例工期：${cost.lead}｜材料：${matStr}｜还原链接：${shareUrl}`;

    if ($("fSpaceType")) $("fSpaceType").value = cost.spaceName;
    if ($("fArea")) $("fArea").value = this.state.area;
    if ($("formPlanPreview")) $("formPlanPreview").textContent = fullText;
    window.__GZ3D_OVERRIDE_SUMMARY = fullText;

    $("summary3dModal").hidden = true;
    if (this.state.fullscreen) this.toggleFullscreen(false);
    this.setDrawerOpen(false);
    $("lead-form")?.scrollIntoView({ behavior: "smooth" });
  }

  applyWizard() {
    const industry = $("wizIndustry").value;
    const people = Number($("wizPeople").value) || 40;
    const area = Math.max(40, Math.min(20000, Number($("wizArea").value) || 500));
    const budgetTier = $("wizBudget").value;
    const stylePref = $("wizStyle").value;

    const planMap = {
      tower: "plan-tower-3f",
      office: area >= 900 || people >= 80 ? "plan-tower-3f" : "plan-office-500",
      retail: "plan-retail-180",
      dining: "plan-dining-320",
      showroom: "plan-showroom-400",
      hotel: "plan-hotel-600",
      medical: "plan-medical-360",
    };
    this.state.planId = planMap[industry] || "plan-tower-3f";
    this.state.area = area;
    this.state.styleId = STYLE_PRESETS[stylePref] ? stylePref : "warmwood";
    this.state.mats = { ...STYLE_PRESETS[this.state.styleId].mats };

    if (budgetTier === "eco") {
      this.state.mats.floor = industry === "medical" ? "mat-117" : "mat-083";
      this.state.mats.wall = "mat-107";
    } else if (budgetTier === "flagship") {
      this.state.mats.floor = "mat-017";
      this.state.mats.furniture = "mat-020";
    }

    this.state.activeFloor = 0;
    this.state.viewMode = "full";
    if (this.webglOk) {
      this.buildScene();
      this.applyLighting(this.state.lighting);
      this.applyFloorMode(true);
      this.moveToPreset("entry", 900);
    }
    this.renderPlanPills();
    this.renderStyleButtons();
    this.updateCostAndUI();
    $("wizardModal").hidden = true;
    $("studio3d")?.scrollIntoView({ behavior: "smooth" });
  }

  toggleFullscreen(forceVal = null) {
    const next = forceVal !== null ? forceVal : !this.state.fullscreen;
    this.state.fullscreen = next;
    const host = $("studio3dHost");
    host.classList.toggle("is-fullscreen", next);
    $("btnFullscreen").textContent = next ? "退出全屏" : "全屏演示";
    if (next && host.requestFullscreen) host.requestFullscreen().catch(() => {});
    else if (!next && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setTimeout(() => this.onResize(), 80);
  }

  renderPlanPills() {
    const bar = $("studioPlanSelect");
    if (!bar) return;
    bar.innerHTML = this.plans
      .map((p) => `<option value="${p.id}" ${p.id === this.state.planId ? "selected" : ""}>${p.title}</option>`)
      .join("");
  }

  renderStyleButtons() {
    const wrap = $("studioStylePills");
    if (!wrap) return;
    wrap.innerHTML = Object.entries(STYLE_PRESETS)
      .map(([id, st]) => `<button type="button" class="s3d-chip ${id === this.state.styleId ? "active" : ""}" data-s3d-style="${id}">${st.name}</button>`)
      .join("");
    wrap.querySelectorAll("[data-s3d-style]").forEach((b) => {
      b.addEventListener("click", () => {
        const sid = b.dataset.s3dStyle;
        this.state.styleId = sid;
        this.state.mats = { ...STYLE_PRESETS[sid].mats };
        if (this.webglOk) {
          for (const slot of Object.keys(SLOT_META)) this.refreshSlotMaterial(slot);
        }
        this.renderStyleButtons();
        this.updateCostAndUI();
      });
    });
  }

  updateCostAndUI() {
    const plan = this.getPlan();
    const cost = this.calcCost();
    const isMulti = Boolean(plan.floors && plan.floors.length > 1);

    $("s3dPlanName").textContent = plan.title;
    $("s3dUnitPrice").textContent = `${fmtMoney(cost.unit)}/㎡`;
    $("s3dTotalPrice").textContent = fmtMoney(cost.total);
    $("s3dLeadTime").textContent = cost.lead;
    if ($("drawerPricePreview")) $("drawerPricePreview").textContent = `${fmtMoney(cost.total)} 示例价`;
    if ($("stickySpaceName")) $("stickySpaceName").textContent = `${plan.title} · ${cost.styleName}`;
    if ($("stickyTotalPrice")) $("stickyTotalPrice").innerHTML = `${fmtMoney(cost.total)} <small>示例价格</small>`;

    $("floorBtnGroup").hidden = !isMulti;
    document.querySelectorAll("[data-floor-lvl]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.floorLvl) === this.state.activeFloor);
    });
    document.querySelectorAll("[data-view-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.viewMode === this.state.viewMode);
    });
    $("btnLightDay").classList.toggle("active", this.state.lighting === "day");
    $("btnLightNight").classList.toggle("active", this.state.lighting === "night");

    const slotWrap = $("studioSlotButtons");
    slotWrap.innerHTML = cost.breakdown
      .map(
        (b) => `
      <button type="button" class="s3d-slot-btn" data-open-slot="${b.slot}">
        <span class="color-dot" style="background:${b.mat?.actualHex || "#ccc"}"></span>
        <span><small>${b.label}</small><strong>${b.mat?.name || "-"}</strong></span>
      </button>`
      )
      .join("");
    slotWrap.querySelectorAll("[data-open-slot]").forEach((btn) => {
      btn.addEventListener("click", () => this.openMaterialPicker(btn.dataset.openSlot));
    });
  }

  showWebGLFallback() {
    $("studioCanvasWrap").innerHTML = `
      <div class="webgl-fallback">
        <img src="img/spaces/hero-main.webp" alt="商业空间 3D 降级效果示意">
        <div class="webgl-fallback-note">当前设备浏览器暂未开启 WebGL，已自动降级为高清写实图片演示（效果示意），您仍可使用需求向导、材料选配与预约量尺功能。</div>
      </div>`;
  }

  bindUI() {
    $("mobileDrawerToggle")?.addEventListener("click", () => this.setDrawerOpen(!this.state.drawerOpen));

    $("studioPlanSelect").addEventListener("change", (e) => {
      this.state.planId = e.target.value;
      const p = this.getPlan();
      this.state.area = p.totalArea;
      this.state.activeFloor = 0;
      if (this.webglOk) {
        this.buildScene();
        this.applyLighting(this.state.lighting);
        this.applyFloorMode(true);
        this.moveToPreset("entry", 800);
      }
      this.updateCostAndUI();
    });

    document.querySelectorAll("[data-floor-lvl]").forEach((b) => {
      b.addEventListener("click", () => {
        this.state.activeFloor = Number(b.dataset.floorLvl);
        if (this.webglOk) this.applyFloorMode(false);
        this.updateCostAndUI();
      });
    });

    document.querySelectorAll("[data-view-mode]").forEach((b) => {
      b.addEventListener("click", () => {
        this.state.viewMode = b.dataset.viewMode;
        if (this.webglOk) this.applyFloorMode(false);
        this.updateCostAndUI();
      });
    });

    document.querySelectorAll("[data-cam-preset]").forEach((b) => {
      b.addEventListener("click", () => this.moveToPreset(b.dataset.camPreset));
    });

    $("btnWalkMode").addEventListener("click", () => this.toggleWalkMode());
    $("btnLightDay").addEventListener("click", () => { this.applyLighting("day"); this.updateCostAndUI(); });
    $("btnLightNight").addEventListener("click", () => { this.applyLighting("night"); this.updateCostAndUI(); });
    $("btnFullscreen").addEventListener("click", () => this.toggleFullscreen());
    $("btnAutoTour").addEventListener("click", () => { if (this.state.tourActive) this.stopTour(); else this.startTour(); });
    $("btnTourPause").addEventListener("click", () => { this.state.tourPaused = !this.state.tourPaused; this.runTourStep(); });
    $("btnTourNext").addEventListener("click", () => { this.state.tourIndex += 1; this.runTourStep(); });
    $("btnTourStop").addEventListener("click", () => this.stopTour());

    $("pickerClose").addEventListener("click", () => ($("studioMatPicker").hidden = true));
    $("pickerSearch").addEventListener("input", (e) => {
      if (this.state.activeSlot) this.renderPickerList(this.state.activeSlot, e.target.value);
    });

    const openWiz = () => ($("wizardModal").hidden = false);
    $("btnOpenWizard").addEventListener("click", openWiz);
    $("heroOpenWizard")?.addEventListener("click", openWiz);
    $("wizardClose").addEventListener("click", () => ($("wizardModal").hidden = true));
    $("wizardSubmitBtn").addEventListener("click", () => this.applyWizard());

    $("btnSaveA").addEventListener("click", () => {
      this.state.variantA = this.snapshotVariant("方案 A");
      this.state.activeVariant = "A";
      $("abHint").textContent = "已存为方案 A";
      if (!$("abCompareModal").hidden) this.renderABCompare();
    });
    $("btnSaveB").addEventListener("click", () => {
      this.state.variantB = this.snapshotVariant("方案 B");
      this.state.activeVariant = "B";
      $("abHint").textContent = "已存为方案 B";
      if (!$("abCompareModal").hidden) this.renderABCompare();
    });
    $("btnOpenAB").addEventListener("click", () => { this.renderABCompare(); $("abCompareModal").hidden = false; });
    $("abClose").addEventListener("click", () => ($("abCompareModal").hidden = true));

    $("btnOpenSummary").addEventListener("click", () => this.openSummaryModal());
    $("summary3dClose").addEventListener("click", () => ($("summary3dModal").hidden = true));
    $("btnSummaryToLead").addEventListener("click", () => this.sync3DToLeadForm());
    $("btnDirect3dLead").addEventListener("click", () => this.sync3DToLeadForm());

    // Virtual Joystick for mobile/iPad first-person walk
    const pad = $("walkJoystickPad");
    const knob = $("walkJoystickKnob");
    let joyActive = false;
    const updateJoy = (clientX, clientY) => {
      const r = pad.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = r.width * 0.38;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / maxR;
      this.joyVec.y = dy / maxR;
    };
    pad.addEventListener("pointerdown", (e) => { joyActive = true; pad.setPointerCapture(e.pointerId); updateJoy(e.clientX, e.clientY); });
    pad.addEventListener("pointermove", (e) => { if (joyActive) updateJoy(e.clientX, e.clientY); });
    const resetJoy = () => { joyActive = false; this.joyVec.x = 0; this.joyVec.y = 0; knob.style.transform = "translate(0px, 0px)"; };
    pad.addEventListener("pointerup", resetJoy);
    pad.addEventListener("pointercancel", resetJoy);
  }

  getFps() {
    return this.currentFps;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();

    // Internal FPS counter only (no debug badge shown in UI)
    this.fpsFrames.push(now);
    while (this.fpsFrames.length && this.fpsFrames[0] < now - 1000) this.fpsFrames.shift();
    this.currentFps = this.fpsFrames.length;

    for (const fg of this.floorGroups) {
      fg.position.y += (fg.userData.targetY - fg.position.y) * 0.12;
    }

    if (this.camAnim) {
      const t = Math.min(1, (now - this.camAnim.startTime) / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
      if (t >= 1) this.camAnim = null;
    }

    if (this.state.walkMode) {
      const speed = 0.085;
      let moveF = 0;
      let moveR = 0;
      if (this.keys["KeyW"] || this.keys["ArrowUp"]) moveF += 1;
      if (this.keys["KeyS"] || this.keys["ArrowDown"]) moveF -= 1;
      if (this.keys["KeyD"] || this.keys["ArrowRight"]) moveR += 1;
      if (this.keys["KeyA"] || this.keys["ArrowLeft"]) moveR -= 1;
      moveF -= this.joyVec.y;
      moveR += this.joyVec.x;

      const sinY = Math.sin(this.walkYaw);
      const cosY = Math.cos(this.walkYaw);
      const nx = this.camera.position.x + (-sinY * moveF + cosY * moveR) * speed;
      const nz = this.camera.position.z + (-cosY * moveF - sinY * moveR) * speed;

      this.camera.position.x = Math.max(this.walkBounds.minX, Math.min(this.walkBounds.maxX, nx));
      this.camera.position.z = Math.max(this.walkBounds.minZ, Math.min(this.walkBounds.maxZ, nz));
      this.camera.up.set(0, 1, 0);
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.set(this.walkPitch, this.walkYaw, 0); // Strictly roll = 0!
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const app = new Studio3DApp();
  app.init().catch((err) => console.error("Studio3D init error:", err));
});
