import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const $ = (id) => document.getElementById(id);
const fmtMoney = (n) => "¥" + Math.round(n).toLocaleString("zh-CN");

const SLOT_META = {
  floor: { label: "地面", usage: "地面", defaultMat: "mat-001", weight: 0.34 },
  wall: { label: "墙面", usage: "墙面", defaultMat: "mat-018", weight: 0.28 },
  ceiling: { label: "天花", usage: "天花", defaultMat: "mat-031", weight: 0.14 },
  partition: { label: "隔断", usage: "隔断", defaultMat: "mat-096", weight: 0.12 },
  furniture: { label: "家具", usage: "家具五金", defaultMat: "mat-003", weight: 0.12 },
};

const PLAN_CONFIGS = {
  "plan-lobby-280": {
    shortName: "前台大堂",
    spaceName: "前台大堂",
    basePrice: 1280,
    lead: "35–50 天（示例工期）",
    w: 16.0, d: 11.5, h: 3.9,
    models: ["cabinet", "sofa", "lounge_chair", "modern_coffee_table", "display_shelf", "plant", "pendant_lamp", "ceiling_lamp", "rug", "laptop", "bar_stool", "decor_vase"],
    walkStart: { x: 0.6, z: 3.9, yaw: 0.32 },
    cameras: {
      entry: { pos: [3.2, 1.72, 4.4], target: [-2.4, 1.15, -2.0] },
      overview: { pos: [6.8, 3.3, 4.9], target: [-0.8, 0.9, -0.6] },
      core: { pos: [-0.2, 1.68, 3.2], target: [-3.4, 1.05, -2.6] },
    },
  },
  "plan-office-500": {
    shortName: "开放办公",
    spaceName: "开放办公",
    basePrice: 1080,
    lead: "40–60 天（示例工期）",
    w: 18.0, d: 12.5, h: 3.6,
    models: ["standing_desk", "conference_chair", "monitor", "meeting_table", "dining_chair", "sofa", "lounge_chair", "modern_coffee_table", "cabinet", "plant", "ceiling_lamp", "pendant_lamp", "rug"],
    walkStart: { x: -1.8, z: 4.5, yaw: 0.25 },
    cameras: {
      entry: { pos: [-6.8, 1.78, 4.8], target: [1.5, 1.05, -1.6] },
      overview: { pos: [-7.6, 3.15, 5.4], target: [0.6, 0.85, -0.4] },
      core: { pos: [1.2, 1.72, 3.6], target: [4.8, 0.95, -2.4] },
    },
  },
  "plan-showroom-400": {
    shortName: "展厅",
    spaceName: "品牌展厅",
    basePrice: 1420,
    lead: "45–65 天（示例工期）",
    w: 17.0, d: 12.0, h: 4.1,
    models: ["cabinet", "display_shelf", "metal_shelf", "round_table", "lounge_chair", "decor_vase", "laptop", "plant", "pendant_lamp", "ceiling_lamp", "rug"],
    walkStart: { x: -5.4, z: 3.8, yaw: -0.58 },
    cameras: {
      entry: { pos: [-6.4, 1.75, 4.4], target: [1.2, 1.15, -1.2] },
      overview: { pos: [-7.0, 3.35, 5.0], target: [0.8, 1.0, -0.5] },
      core: { pos: [1.0, 1.65, 3.4], target: [4.8, 1.0, -1.8] },
    },
  },
  "plan-dining-320": {
    shortName: "餐饮",
    spaceName: "精品餐饮",
    basePrice: 1360,
    lead: "40–55 天（示例工期）",
    w: 16.5, d: 11.5, h: 3.7,
    models: ["cabinet", "bar_stool", "wood_table", "round_table", "dining_chair", "sofa", "lounge_chair", "modern_coffee_table", "plant", "pendant_lamp", "ceiling_lamp", "rug", "decor_vase", "laptop"],
    walkStart: { x: -3.2, z: 4.1, yaw: -0.45 },
    cameras: {
      entry: { pos: [-5.8, 1.72, 4.4], target: [1.2, 1.05, -1.4] },
      overview: { pos: [-6.6, 3.15, 4.9], target: [0.8, 0.9, -0.4] },
      core: { pos: [2.4, 1.68, 3.5], target: [-4.6, 1.1, -1.8] },
    },
  },
  "plan-retail-180": {
    shortName: "零售",
    spaceName: "旗舰零售",
    basePrice: 1320,
    lead: "30–45 天（示例工期）",
    w: 13.5, d: 10.0, h: 3.6,
    models: ["display_shelf", "metal_shelf", "cabinet", "lounge_chair", "modern_coffee_table", "decor_vase", "laptop", "bar_stool", "plant", "pendant_lamp", "ceiling_lamp", "rug"],
    walkStart: { x: 0.2, z: 3.4, yaw: 0.2 },
    cameras: {
      entry: { pos: [4.2, 1.70, 3.9], target: [-1.4, 1.1, -1.6] },
      overview: { pos: [5.4, 2.95, 4.2], target: [-0.4, 0.95, -0.4] },
      core: { pos: [-3.6, 1.65, 3.2], target: [2.4, 1.0, -1.4] },
    },
  },
};

const MODEL_MANIFEST = {
  sofa: { url: "./assets/models/sofa.glb", targetH: 0.86 },
  lounge_chair: { url: "./assets/models/lounge_chair.glb", targetH: 0.82 },
  office_chair: { url: "./assets/models/office_chair.glb", targetH: 0.84 },
  dining_chair: { url: "./assets/models/dining_chair.glb", targetH: 0.84 },
  bar_stool: { url: "./assets/models/bar_stool.glb", targetH: 0.78 },
  wood_table: { url: "./assets/models/wood_table.glb", targetH: 0.76 },
  round_table: { url: "./assets/models/round_table.glb", targetH: 0.75 },
  meeting_table: { url: "./assets/models/meeting_table.glb", targetH: 0.75, size: [2.8, 0.75, 1.05] },
  office_desk: { url: "./assets/models/office_desk.glb", targetH: 0.75 },
  standing_desk: { url: "./assets/models/standing_desk.glb", targetH: 1.05 },
  conference_chair: { url: "./assets/models/conference_chair.glb", targetH: 0.92 },
  monitor: { url: "./assets/models/monitor.glb", targetH: 0.46 },
  modern_coffee_table: { url: "./assets/models/modern_coffee_table.glb", targetH: 0.44 },
  cabinet: { url: "./assets/models/cabinet.glb", targetH: 0.92 },
  display_shelf: { url: "./assets/models/display_shelf.glb", targetH: 1.85 },
  metal_shelf: { url: "./assets/models/metal_shelf.glb", targetH: 1.88 },
  plant: { url: "./assets/models/plant.glb", targetH: 1.38 },
  pendant_lamp: { url: "./assets/models/pendant_lamp.glb", targetH: 0.68, anchorTop: true },
  ceiling_lamp: { url: "./assets/models/ceiling_lamp.glb", targetH: 0.16, anchorTop: true },
  rug: { url: "./assets/models/rug.glb", targetH: 0.016, size: [4.0, 0.016, 2.6] },
  laptop: { url: "./assets/models/laptop.glb", targetH: 0.24 },
  decor_vase: { url: "./assets/models/decor_vase.glb", targetH: 0.42 },
};

/* Fast 96x96 procedural normal & roughness derivation (~1-2ms, zero UI stutter) */
function deriveNormalAndRoughness(img, strength = 2.0) {
  const size = 96;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;

  const gray = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    gray[i] = (src[o] * 0.299 + src[o + 1] * 0.587 + src[o + 2] * 0.114) / 255;
  }

  const nc = document.createElement("canvas");
  nc.width = size;
  nc.height = size;
  const nctx = nc.getContext("2d");
  const nImg = nctx.createImageData(size, size);

  const rc = document.createElement("canvas");
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext("2d");
  const rImg = rctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const dx = (gray[y * size + xp] - gray[y * size + xm]) * strength;
      const dy = (gray[yp * size + x] - gray[ym * size + x]) * strength;
      const inv = 1 / Math.hypot(-dx, -dy, 1);
      const o = idx * 4;
      nImg.data[o] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.round(((inv) * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;

      const rv = Math.max(48, Math.min(242, Math.round((0.86 - gray[idx] * 0.34) * 255)));
      rImg.data[o] = rv;
      rImg.data[o + 1] = rv;
      rImg.data[o + 2] = rv;
      rImg.data[o + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nc);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  const roughMap = new THREE.CanvasTexture(rc);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  return { normalMap, roughMap };
}

function createContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(48, 48, 6, 48, 48, 48);
  g.addColorStop(0, "rgba(12,14,18,0.44)");
  g.addColorStop(0.55, "rgba(12,14,18,0.18)");
  g.addColorStop(1, "rgba(12,14,18,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 96, 96);
  return new THREE.CanvasTexture(c);
}

class Studio3DApp {
  constructor() {
    this.plans = [];
    this.materials = [];
    this.matById = new Map();
    this.slotMaterials = {};
    this.texCache = new Map();
    this.derivedCache = new Map();
    this.modelPrototypes = new Map();
    this.modelPromises = new Map();
    this.pickableMeshes = [];
    this.emissiveMats = [];
    this.nightLights = [];

    this.modelsLoaded = false;
    this.hdriLoaded = false;
    this.isMobile = window.innerWidth <= 768;

    this.state = {
      planId: "plan-lobby-280",
      activeSlot: "floor",
      lighting: "day",
      cameraPreset: "entry",
      walkMode: false,
      drawerOpen: false,
      mats: {
        floor: "mat-001",
        wall: "mat-018",
        ceiling: "mat-031",
        partition: "mat-096",
        furniture: "mat-003",
      },
    };

    this.keys = {};
    this.joyVec = { x: 0, y: 0 };
    this.walkYaw = 0;
    this.walkPitch = 0;
    this.camAnim = null;
    this.isDraggingLook = false;
    this.lastLook = { x: 0, y: 0 };
    this.roomBounds = { halfW: 7.4, halfD: 5.2 };
    this.floorTopY = 0.28;
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };
    this.swatchQuery = "";
    this.switchToken = 0;
    this.planCache = new Map();
    this.builtPlanId = null;
  }

  async init() {
    if (!$("studioCanvasWrap")) return;
    await this.loadData();
    this.renderStaticUI();
    this.bindUIEvents();
    this.updateCostAndUI();

    if (!this.checkWebGL()) {
      this.renderWebGLFallback();
      return;
    }

    this.initThree();
    this.initLoaders();
    this.buildAllSlotMaterials();
    this.buildRoomShell();
    this.setCameraPreset("entry", true);
    this.animate();

    // Parallel fast boot: active plan's models render immediately; HDRI upgrades IBL seamlessly
    const cfg = PLAN_CONFIGS[this.state.planId];
    const hdriPromise = this.loadInteriorHDRI();
    await this.ensureModelsLoaded(cfg.models);

    this.modelsLoaded = true;
    this.builtPlanId = this.state.planId;
    this.populateActivePlanFurniture();
    this.applyLighting(this.state.lighting);
    const loaderEl = $("studioLoadingOverlay");
    if (loaderEl) loaderEl.remove();
    hdriPromise.catch(() => {});

    // Build the other plans in the background so later switches only swap cached scenes
    this.schedulePlanPrebuild();
  }

  checkWebGL() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      return false;
    }
  }

  renderWebGLFallback() {
    $("studioCanvasWrap").innerHTML = `
      <div class="webgl-fallback">
        <img src="img/spaces/hero-main.webp" alt="商业空间 3D 效果示意">
        <div class="webgl-fallback-note">当前浏览器未启用 WebGL，已自动切换为高清静态效果示意；上方与下方选配报价功能仍可正常使用。</div>
      </div>`;
  }

  async loadData() {
    const [plansRes, matsRes] = await Promise.all([
      fetch("data/plans.json"),
      fetch("data/materials.json"),
    ]);
    const pj = await plansRes.json();
    const mj = await matsRes.json();
    this.plans = pj.plans || [];
    this.materials = mj.items || [];
    for (const m of this.materials) this.matById.set(m.id, m);
  }

  getPlan() {
    return this.plans.find((p) => p.id === this.state.planId) || this.plans[0];
  }

  getPlanCfg() {
    return PLAN_CONFIGS[this.state.planId] || PLAN_CONFIGS["plan-lobby-280"];
  }

  calcCost() {
    const plan = this.getPlan();
    const cfg = this.getPlanCfg();
    const area = plan ? plan.totalArea : 280;
    let unit = cfg.basePrice;
    for (const [slot, meta] of Object.entries(SLOT_META)) {
      const mat = this.matById.get(this.state.mats[slot]) || this.matById.get(meta.defaultMat);
      unit += Math.round((mat ? mat.pricePerSqm : 220) * meta.weight);
    }
    return { unit, total: unit * area, area, lead: cfg.lead, planTitle: plan ? plan.title : cfg.shortName, shortName: cfg.shortName };
  }

  initThree() {
    const wrap = $("studioCanvasWrap");
    const w = wrap.clientWidth || 800;
    const h = wrap.clientHeight || 600;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe9e4dc);
    this.scene.fog = new THREE.Fog(0xe9e4dc, 22, 48);

    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 64 : 52, w / h, 0.1, 80);
    this.camera.rotation.order = "YXZ";

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const oldCanvas = wrap.querySelector("canvas");
    if (oldCanvas) oldCanvas.remove();
    wrap.appendChild(this.renderer.domElement);

    // Instant IBL via RoomEnvironment before HDRI finishes
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 1.8;
    this.controls.maxDistance = 18;

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xfffaf2, 0x8f8578, 0.38);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe6c2, 2.15);
    this.sunLight.position.set(10, 14, 9);
    this.sunLight.castShadow = true;
    const sSize = this.isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(sSize, sSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 38;
    const sc = 11.5;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight(0xdce8f8, 0.30);
    this.fillLight.position.set(-10, 8, -8);
    this.scene.add(this.fillLight);

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.contactShadowGeo = new THREE.PlaneGeometry(1, 1);

    this.shellGroup = new THREE.Group();
    this.furnitureGroup = new THREE.Group();
    this.scene.add(this.shellGroup);
    this.scene.add(this.furnitureGroup);

    this.texLoader = new THREE.TextureLoader();

    // Pointer events for raycast & walk-mode look
    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.state.walkMode) {
        this.isDraggingLook = true;
        this.lastLook = { x: e.clientX, y: e.clientY };
      }
    });
    dom.addEventListener("pointermove", (e) => {
      if (this.state.walkMode && this.isDraggingLook) {
        const dx = e.clientX - this.lastLook.x;
        const dy = e.clientY - this.lastLook.y;
        this.lastLook = { x: e.clientX, y: e.clientY };
        this.walkYaw -= dx * 0.0045;
        this.walkPitch = Math.max(-0.35, Math.min(0.35, this.walkPitch - dy * 0.0032));
        this.camera.rotation.set(this.walkPitch, this.walkYaw, 0, "YXZ");
      }
    });
    window.addEventListener("pointerup", () => { this.isDraggingLook = false; });
    dom.addEventListener("pointerup", (e) => {
      if (this.state.walkMode) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist < 6) this.handleCanvasClick(e);
    });

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(wrap);
    window.addEventListener("resize", () => this.onResize());
  }

  onResize() {
    const wrap = $("studioCanvasWrap");
    if (!wrap || !this.renderer) return;
    this.isMobile = window.innerWidth <= 768;
    const w = wrap.clientWidth || 360;
    const h = wrap.clientHeight || 480;
    this.camera.aspect = w / h;
    this.camera.fov = this.state.walkMode ? 64 : (this.isMobile ? 64 : 52);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  }

  initLoaders() {
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath("./vendor/draco/");
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.rgbeLoader = new RGBELoader();
  }

  async loadInteriorHDRI() {
    try {
      const tex = await this.rgbeLoader.loadAsync("./assets/hdri/interior_512.hdr");
      tex.mapping = THREE.EquirectangularReflectionMapping;
      const env = this.pmrem.fromEquirectangular(tex).texture;
      tex.dispose();
      this.scene.environment = env;
      this.hdriLoaded = true;
    } catch (err) {
      console.warn("HDRI fallback to RoomEnvironment:", err);
      this.hdriLoaded = true;
    }
  }

  loadSingleModel(key) {
    if (this.modelPrototypes.has(key)) return Promise.resolve(this.modelPrototypes.get(key));
    if (this.modelPromises.has(key)) return this.modelPromises.get(key);
    const spec = MODEL_MANIFEST[key];
    if (!spec) return Promise.resolve(null);

    const p = this.gltfLoader.loadAsync(spec.url).then((gltf) => {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const sz = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(sz);
      box.getCenter(center);

      const wrap = new THREE.Group();
      const sx = spec.size ? spec.size[0] / Math.max(sz.x, 0.001) : spec.targetH / Math.max(sz.y, 0.001);
      const sy = spec.size ? spec.size[1] / Math.max(sz.y, 0.001) : sx;
      const szScale = spec.size ? spec.size[2] / Math.max(sz.z, 0.001) : sx;

      root.scale.set(sx, sy, szScale);
      root.position.set(
        -center.x * sx,
        spec.anchorTop ? -box.max.y * sy : -box.min.y * sy,
        -center.z * szScale
      );
      root.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = key !== "rug" && key !== "ceiling_lamp";
          o.receiveShadow = true;
          if (o.material) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.72;
            }
          }
        }
      });
      wrap.add(root);
      this.modelPrototypes.set(key, wrap);
      return wrap;
    }).catch((err) => {
      console.warn("Model load failed:", key, err);
      return null;
    });
    this.modelPromises.set(key, p);
    return p;
  }

  async ensureModelsLoaded(keys) {
    const unique = [...new Set(keys)].filter((k) => !this.modelPrototypes.has(k));
    if (!unique.length) return;
    await Promise.all(unique.map((k) => this.loadSingleModel(k)));
  }

  scheduleBackgroundPrefetch() {
    const allModelKeys = Object.keys(MODEL_MANIFEST).filter((k) => !this.modelPrototypes.has(k));
    let i = 0;
    const stepModels = () => {
      if (i >= allModelKeys.length) {
        this.prefetchTopTextures();
        return;
      }
      const batch = allModelKeys.slice(i, i + 2);
      i += 2;
      Promise.all(batch.map((k) => this.loadSingleModel(k))).finally(() => {
        setTimeout(stepModels, 180);
      });
    };
    setTimeout(stepModels, 450);
  }

  prefetchTopTextures() {
    const urls = [];
    for (const [slot, meta] of Object.entries(SLOT_META)) {
      const list = this.materials.filter((m) => m.usages.includes(meta.usage)).slice(0, 5);
      for (const m of list) {
        if (m.thumb) urls.push({ slot, mat: m });
      }
    }
    let idx = 0;
    const next = () => {
      if (idx >= urls.length) return;
      const { slot, mat } = urls[idx++];
      this.preloadMaterialTexture(slot, mat);
      setTimeout(next, 90);
    };
    setTimeout(next, 250);
  }

  getRepeatForSlot(slot) {
    const map = { floor: [8, 6], wall: [7, 2.2], ceiling: [6, 5], partition: [4, 2.2], furniture: [2.2, 2.0] };
    return map[slot] || [4, 4];
  }

  preloadMaterialTexture(slot, matInfo) {
    if (!matInfo || !matInfo.thumb) return null;
    const [rx, ry] = this.getRepeatForSlot(slot);
    const cacheKey = `${matInfo.thumb}|${rx}|${ry}`;
    if (this.texCache.has(cacheKey)) return this.texCache.get(cacheKey);

    const tex = this.texLoader.load(matInfo.thumb, (loaded) => {
      if (loaded.image && tex.userData.callbacks) {
        const cbs = tex.userData.callbacks.slice();
        tex.userData.callbacks.length = 0;
        for (const cb of cbs) cb(loaded.image);
      }
    });
    tex.userData.callbacks = [];
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = this.isMobile ? 2 : 6;
    this.texCache.set(cacheKey, tex);
    return tex;
  }

  applyMaterialToSlotPBR(pbr, slot, matInfo) {
    const cat = matInfo ? matInfo.category : "";
    const isGlass = slot === "partition" && cat.includes("玻璃");
    const partitionName = slot === "partition" ? (matInfo?.name || "") : "";
    const paintedGlass = isGlass && /烤漆/.test(partitionName);
    const frostedGlass = isGlass && /磨砂|雾化/.test(partitionName);
    const tintedGlass = isGlass && matInfo?.colorFamily !== "白色";
    let roughness = 0.62;
    let metalness = 0.04;
    let normalScale = 0.55;
    if (cat.includes("金属")) { roughness = 0.30; metalness = 0.76; normalScale = 0.38; }
    const metalPartition = slot === "partition" && cat.includes("金属");
    if (metalPartition) { roughness = /拉丝/.test(partitionName) ? 0.26 : 0.18; metalness = 0.92; normalScale = 0.18; }
    const paintedSilver = metalPartition && matInfo?.id === "mat-051";
    if (paintedSilver) { roughness = 0.26; metalness = 0.55; }
    else if (cat.includes("石材") || cat.includes("瓷砖")) { roughness = 0.42; metalness = 0.04; normalScale = 0.45; }
    else if (cat.includes("木作")) { roughness = 0.58; metalness = 0.02; normalScale = 0.62; }
    else if (slot === "ceiling") { roughness = 0.86; metalness = 0.01; normalScale = 0.25; }

    pbr.roughness = isGlass ? (frostedGlass ? 0.72 : 0.10) : roughness;
    pbr.metalness = isGlass ? 0.0 : metalness;
    pbr.transparent = isGlass && !paintedGlass;
    pbr.opacity = !pbr.transparent ? 1.0 : frostedGlass ? 0.78 : tintedGlass ? 0.68 : /长虹/.test(partitionName) ? 0.48 : 0.25;
    if (slot === "partition") {
      pbr.depthWrite = !pbr.transparent || frostedGlass;
      pbr.side = THREE.DoubleSide;
    }
    pbr.normalScale.set(normalScale, normalScale);
    pbr.envMapIntensity = slot === "ceiling" ? 0.28 : (paintedSilver ? 1.7 : (metalPartition ? 2.8 : (cat.includes("金属") ? 0.92 : 0.50)));
    pbr.userData = { slot, matId: matInfo?.id || "", matName: matInfo?.name || "" };

    if (!matInfo || !matInfo.thumb) {
      pbr.map = null;
      pbr.normalMap = null;
      pbr.roughnessMap = null;
      pbr.color.set(matInfo ? matInfo.actualHex : "#dddddd");
      pbr.needsUpdate = true;
      return;
    }

    const [rx, ry] = this.getRepeatForSlot(slot);
    const cacheKey = `${matInfo.thumb}|${rx}|${ry}`;
    const applyDerived = (img) => {
      if (pbr.userData.matId !== matInfo.id) return;
      let derived = this.derivedCache.get(cacheKey);
      if (!derived) {
        derived = deriveNormalAndRoughness(img, cat.includes("木作") ? 2.4 : 1.6);
        derived.normalMap.repeat.set(rx, ry);
        derived.roughMap.repeat.set(rx, ry);
        this.derivedCache.set(cacheKey, derived);
      }
      pbr.normalMap = derived.normalMap;
      pbr.roughnessMap = isGlass ? null : derived.roughMap;
      pbr.needsUpdate = true;
    };

    const tex = this.preloadMaterialTexture(slot, matInfo);
    pbr.map = tex;
    pbr.color.setHex(0xffffff);
    if (tex.image) {
      requestAnimationFrame(() => applyDerived(tex.image));
    } else if (tex.userData.callbacks) {
      tex.userData.callbacks.push((img) => requestAnimationFrame(() => applyDerived(img)));
    }
    pbr.needsUpdate = true;
  }

  buildAllSlotMaterials() {
    for (const slot of Object.keys(SLOT_META)) {
      const pbr = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.04 });
      this.applyMaterialToSlotPBR(pbr, slot, this.matById.get(this.state.mats[slot]));
      this.slotMaterials[slot] = pbr;
    }
  }

  applyFurnitureFinish(root) {
    if (!this.furnitureFinish) return;
    const finish = this.furnitureFinish;
    root.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const original = o.userData.originalFurnitureMaterial || o.material;
      if (!original.map) return;
      let custom = finish.materials.get(original);
      if (!custom) {
        custom = original.clone();
        custom.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, finish.uniforms);
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nuniform sampler2D furnTex;\nuniform float furnActive;\nuniform vec2 furnSurface;")
            .replace("#include <map_fragment>", "#include <map_fragment>\n#ifdef USE_MAP\nvec3 furnColor = texture2D(furnTex, vMapUv * vec2(2.2, 2.0)).rgb;\nfloat furnDetail = 0.82 + 0.18 * sqrt(clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0));\ndiffuseColor.rgb = mix(diffuseColor.rgb, furnColor * furnDetail, furnActive);\n#endif")
            .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, furnSurface.x, furnActive);")
            .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, furnSurface.y, furnActive);");
        };
        custom.customProgramCacheKey = () => "furniture-finish-v1";
        finish.materials.set(original, custom);
      }
      o.userData.originalFurnitureMaterial = original;
      o.material = custom;
    });
  }

  updateFurnitureFinish(matInfo) {
    if (!this.furnitureFinish) {
      this.furnitureFinish = {
        materials: new Map(),
        uniforms: {
          furnTex: { value: null },
          furnActive: { value: 0 },
          furnSurface: { value: new THREE.Vector2(0.6, 0.0) },
        },
      };
    }
    const tex = this.slotMaterials.furniture.map;
    if (!tex) return;
    const cat = matInfo.category || "";
    const apply = () => {
      if (this.slotMaterials.furniture.userData.matId !== matInfo.id) return;
      const u = this.furnitureFinish.uniforms;
      u.furnTex.value = tex;
      u.furnSurface.value.set(
        cat.includes("金属") ? 0.32 : cat.includes("织物") ? 0.88 : cat.includes("石材") || cat.includes("玻璃") ? 0.36 : 0.58,
        cat.includes("金属") ? 0.65 : 0.02
      );
      u.furnActive.value = 1;
    };
    if (tex.image) apply();
    else if (tex.userData.callbacks) tex.userData.callbacks.push(apply);
    for (const o of this.furnitureGroup.children) {
      if (o.userData.furnitureModel) this.applyFurnitureFinish(o);
    }
  }

  setSlotMaterial(slot, matId) {
    const matInfo = this.matById.get(matId);
    if (!matInfo || !this.slotMaterials[slot]) return;
    this.state.mats[slot] = matId;
    this.applyMaterialToSlotPBR(this.slotMaterials[slot], slot, matInfo);
    if (slot === "furniture") this.updateFurnitureFinish(matInfo);
    if (slot === "partition") {
      for (const mesh of this.pickableMeshes) {
        if (mesh.userData.slot === "partition") mesh.castShadow = !this.slotMaterials.partition.transparent;
      }
    }
    this.flashVeil(110);
    this.updateCostAndUI();
    this.renderSwatchGrid();
  }

  flashVeil(ms = 140) {
    const veil = $("studioFadeVeil");
    if (!veil) return;
    veil.classList.add("active");
    clearTimeout(this._veilTimer);
    this._veilTimer = setTimeout(() => veil.classList.remove("active"), ms);
  }

  clearGroup(group) {
    while (group.children.length) {
      const ch = group.children.pop();
      group.remove(ch);
    }
  }

  /* Architectural single-floor shell with merged static trim to minimize draw calls */
  buildRoomShell() {
    this.clearGroup(this.shellGroup);
    this.pickableMeshes = [];
    this.emissiveMats = [];
    this.nightLights = [];

    const cfg = this.getPlanCfg();
    const { w, d, h } = cfg;
    const slabT = 0.24;
    const floorY = slabT + 0.04;
    this.floorTopY = floorY;
    this.roomBounds = { halfW: w / 2 - 0.75, halfD: d / 2 - 0.75 };

    // Finished floor slab
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), this.slotMaterials.floor);
    floorMesh.position.set(0, slabT + 0.02, 0);
    floorMesh.receiveShadow = true;
    floorMesh.userData = { slot: "floor", label: "地面" };
    this.shellGroup.add(floorMesh);
    this.pickableMeshes.push(floorMesh);

    // Base structural plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, slabT, d + 0.2), new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.88 }));
    plinth.position.set(0, slabT / 2, 0);
    plinth.receiveShadow = true;
    this.shellGroup.add(plinth);

    // Walls (Back North, Left West, Right East; South side open/glazed for clean viewing)
    const wallT = 0.16;
    const wallY = floorY + h / 2;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, wallT), this.slotMaterials.wall);
    northWall.position.set(0, wallY, -d / 2 - wallT / 2);
    northWall.receiveShadow = true;
    northWall.userData = { slot: "wall", label: "主背景墙" };
    this.shellGroup.add(northWall);
    this.pickableMeshes.push(northWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), this.slotMaterials.wall);
    westWall.position.set(-w / 2 - wallT / 2, wallY, 0);
    westWall.receiveShadow = true;
    westWall.userData = { slot: "wall", label: "左侧墙面" };
    this.shellGroup.add(westWall);
    this.pickableMeshes.push(westWall);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), this.slotMaterials.wall);
    eastWall.position.set(w / 2 + wallT / 2, wallY, 0);
    eastWall.receiveShadow = true;
    eastWall.userData = { slot: "wall", label: "右侧墙面" };
    this.shellGroup.add(eastWall);
    this.pickableMeshes.push(eastWall);

    // Ceiling
    const ceilMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), this.slotMaterials.ceiling);
    ceilMesh.position.set(0, floorY + h + 0.06, 0);
    ceilMesh.receiveShadow = true;
    ceilMesh.userData = { slot: "ceiling", label: "天花吊顶" };
    this.shellGroup.add(ceilMesh);
    this.pickableMeshes.push(ceilMesh);

    // Merged dark aluminum skirting & ceiling cove trim (single draw call!)
    const trimGeos = [];
    const pushBox = (bw, bh, bd, x, y, z) => {
      const g = new THREE.BoxGeometry(bw, bh, bd);
      g.translate(x, y, z);
      trimGeos.push(g);
    };
    pushBox(w, 0.10, 0.03, 0, floorY + 0.05, -d / 2 + 0.015);
    pushBox(0.03, 0.10, d, -w / 2 + 0.015, floorY + 0.05, 0);
    pushBox(0.03, 0.10, d, w / 2 - 0.015, floorY + 0.05, 0);

    // Plan-specific architectural partitions & wood slat accent walls
    const slatGeos = [];
    const addSlats = (x0, x1, z, count, alongZ = false) => {
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const g = alongZ ? new THREE.BoxGeometry(0.045, h - 0.24, 0.07) : new THREE.BoxGeometry(0.07, h - 0.24, 0.045);
        if (alongZ) g.translate(z, floorY + (h - 0.24) / 2 + 0.10, x0 + (x1 - x0) * t);
        else g.translate(x0 + (x1 - x0) * t, floorY + (h - 0.24) / 2 + 0.10, z);
        slatGeos.push(g);
      }
    };

    const addGlassPartition = (x, z, len, rotY = 0) => {
      const partH = h - 0.16;
      const gMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, partH, len), this.slotMaterials.partition);
      gMesh.position.set(x, floorY + partH / 2, z);
      gMesh.rotation.y = rotY;
      gMesh.userData = { slot: "partition", label: "隔断" };
      gMesh.castShadow = !this.slotMaterials.partition.transparent;
      this.shellGroup.add(gMesh);
      this.pickableMeshes.push(gMesh);

      // Slim frame bars merged into trimGeos
      const cos = Math.cos(rotY), sin = Math.sin(rotY);
      const topG = new THREE.BoxGeometry(0.08, 0.06, len);
      topG.rotateY(rotY);
      topG.translate(x, floorY + partH - 0.03, z);
      trimGeos.push(topG);
      const botG = new THREE.BoxGeometry(0.08, 0.05, len);
      botG.rotateY(rotY);
      botG.translate(x, floorY + 0.025, z);
      trimGeos.push(botG);
      for (const s of [-len / 2, len / 2]) {
        const postG = new THREE.BoxGeometry(0.08, partH, 0.06);
        postG.rotateY(rotY);
        postG.translate(x + sin * s, floorY + partH / 2, z + cos * s);
        trimGeos.push(postG);
      }
    };

    if (this.state.planId === "plan-lobby-280") {
      addSlats(-w / 2 + 1.0, -0.5, -d / 2 + 0.03, 22, false);
      addGlassPartition(1.75, -1.6, 5.4, 0);
    } else if (this.state.planId === "plan-office-500") {
      addSlats(-d / 2 + 1.0, d / 2 - 1.0, -w / 2 + 0.03, 20, true);
      addGlassPartition(1.6, -2.0, 7.6, 0);
      addGlassPartition(5.2, 1.8, 7.0, Math.PI / 2);
    } else if (this.state.planId === "plan-showroom-400") {
      addSlats(-3.5, 3.5, -d / 2 + 0.03, 20, false);
      addGlassPartition(2.8, -1.2, 6.2, 0);
    } else if (this.state.planId === "plan-dining-320") {
      addSlats(-d / 2 + 1.0, d / 2 - 1.0, -w / 2 + 0.03, 18, true);
      addGlassPartition(3.0, -0.5, 6.8, 0);
    } else if (this.state.planId === "plan-retail-180") {
      addSlats(-4.0, 4.0, -d / 2 + 0.03, 22, false);
      addGlassPartition(2.4, -1.8, 4.6, 0);
    }

    if (trimGeos.length) {
      const mergedTrim = mergeGeometries(trimGeos, false);
      const trimMesh = new THREE.Mesh(mergedTrim, new THREE.MeshStandardMaterial({ color: 0x1d2129, roughness: 0.42, metalness: 0.65 }));
      this.shellGroup.add(trimMesh);
      trimGeos.forEach((g) => g.dispose());
    }
    if (slatGeos.length) {
      const mergedSlats = mergeGeometries(slatGeos, false);
      const slatMesh = new THREE.Mesh(mergedSlats, this.slotMaterials.furniture);
      slatMesh.castShadow = true;
      slatMesh.receiveShadow = true;
      slatMesh.userData = { slot: "furniture", label: "木格栅饰面" };
      this.shellGroup.add(slatMesh);
      this.pickableMeshes.push(slatMesh);
      slatGeos.forEach((g) => g.dispose());
    }

    // Recessed architectural LED cove strip along north ceiling edge
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xfff8ec,
      emissive: 0xffd79e,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    this.emissiveMats.push(stripMat);
    const coveStrip = new THREE.Mesh(new THREE.BoxGeometry(w - 1.2, 0.04, 0.08), stripMat);
    coveStrip.position.set(0, floorY + h - 0.02, -d / 2 + 0.35);
    this.shellGroup.add(coveStrip);

    // Warm interior point lights for depth & night atmosphere
    const lightCoords = [
      [-w * 0.26, floorY + h - 0.55, -d * 0.16],
      [w * 0.26, floorY + h - 0.55, -d * 0.16],
      [0, floorY + h - 0.55, d * 0.20],
    ];
    for (const [lx, ly, lz] of lightCoords) {
      const pt = new THREE.PointLight(0xffcf94, 3.2, 16, 1.5);
      pt.position.set(lx, ly, lz);
      this.shellGroup.add(pt);
      this.nightLights.push(pt);
    }
  }

  placeModel(key, x, y, z, rotY = 0, scale = 1, shadowR = 1.2, customScale = null) {
    const proto = this.modelPrototypes.get(key);
    if (!proto) return null;
    const furnitureKeys = ["sofa", "lounge_chair", "office_chair", "conference_chair", "dining_chair", "bar_stool", "wood_table", "round_table", "meeting_table", "office_desk", "standing_desk", "modern_coffee_table", "cabinet", "display_shelf", "metal_shelf"];
    const inst = proto.clone(true);
    if (furnitureKeys.includes(key)) {
      inst.userData.furnitureModel = true;
      this.applyFurnitureFinish(inst);
    }
    inst.position.set(x, y, z);
    inst.rotation.y = rotY;
    if (customScale) inst.scale.set(customScale[0], customScale[1], customScale[2]);
    else if (scale !== 1) inst.scale.setScalar(scale);
    this.furnitureGroup.add(inst);

    if (shadowR > 0) {
      const sh = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x, this.floorTopY + 0.004, z);
      sh.scale.set(shadowR, shadowR, 1);
      this.furnitureGroup.add(sh);
    }
    return inst;
  }

  placeCeilingGrid(w, d, ceilY, cols, rows) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = -w * 0.34 + (cols > 1 ? (c / (cols - 1)) * w * 0.68 : 0);
        const z = -d * 0.28 + (rows > 1 ? (r / (rows - 1)) * d * 0.56 : 0);
        this.placeModel("ceiling_lamp", x, ceilY, z, 0, 1.15, 0);
      }
    }
  }

  /* 5 completely distinct single-floor commercial interior layouts — 100% CC0 models */
  populateActivePlanFurniture() {
    this.clearGroup(this.furnitureGroup);
    const cfg = this.getPlanCfg();
    const { w, d, h } = cfg;
    const fy = this.floorTopY;
    const ceilY = fy + h;

    if (this.state.planId === "plan-lobby-280") {
      // Reception desk (fluted walnut CC0 cabinet + laptop + ceramic vase + bar stool behind)
      this.placeModel("cabinet", -3.4, fy, -3.0, 0, 1, 2.2, [1.45, 1.12, 1.15]);
      this.placeModel("laptop", -3.7, fy + 1.03, -2.95, 0.25, 1.0, 0);
      this.placeModel("decor_vase", -2.35, fy + 1.03, -3.0, 0, 1.15, 0);
      this.placeModel("bar_stool", -3.5, fy, -3.85, 0, 1.0, 0.7);
      this.placeModel("pendant_lamp", -3.4, ceilY, -3.0, 0, 1.05, 0);

      // VIP Sofa Lounge Island on Herringbone Rug
      this.placeModel("rug", -2.6, fy, 1.6, 0, 1, 0, [1.15, 1, 1.1]);
      this.placeModel("sofa", -2.6, fy + 0.016, 2.55, Math.PI, 1.08, 2.2);
      this.placeModel("modern_coffee_table", -2.6, fy + 0.016, 1.35, 0, 1.15, 1.4);
      this.placeModel("decor_vase", -2.4, fy + 0.52, 1.35, 0, 0.72, 0);
      this.placeModel("lounge_chair", -4.7, fy + 0.016, 1.35, Math.PI * 0.48, 1.05, 1.1);
      this.placeModel("lounge_chair", -0.5, fy + 0.016, 1.35, -Math.PI * 0.48, 1.05, 1.1);
      this.placeModel("pendant_lamp", -2.6, ceilY, 1.35, 0, 1.0, 0);

      // Brand Display Gallery along East side
      this.placeModel("display_shelf", 6.2, fy, -3.2, 0, 1.05, 1.3);
      this.placeModel("display_shelf", 6.2, fy, -0.4, 0, 1.05, 1.3);
      this.placeModel("cabinet", 4.9, fy, 2.4, -Math.PI / 2, 1.0, 1.6);
      this.placeModel("decor_vase", 4.9, fy + 0.92, 2.4, 0, 1.0, 0);

      // Architectural greenery
      this.placeModel("plant", -6.5, fy, -4.2, 0.4, 1.05, 1.0);
      this.placeModel("plant", 1.2, fy, -4.5, 1.6, 0.95, 0.9);
      this.placeModel("plant", 6.4, fy, 3.8, 2.3, 1.0, 1.0);
      this.placeCeilingGrid(w, d, ceilY, 3, 2);

    } else if (this.state.planId === "plan-office-500") {
      // Open Workstation Zone (West): 2x3 matrix of CC0 wood standing desks + thin monitors + swivel chairs
      const deskXs = [-6.2, -3.4, -0.8];
      const deskZs = [-3.2, 0.8];
      for (const dx of deskXs) {
        for (const dz of deskZs) {
          this.placeModel("standing_desk", dx, fy, dz, 0, 1.0, 1.6);
          this.placeModel("monitor", dx, fy + 1.05, dz - 0.16, 0, 1.0, 0);
          this.placeModel("conference_chair", dx, fy, dz + 0.78, Math.PI, 0.98, 0.85);
        }
      }
      this.placeModel("cabinet", -7.8, fy, -1.2, Math.PI / 2, 1.05, 1.6);
      this.placeModel("plant", -7.6, fy, -4.8, 0.5, 1.0, 0.95);
      this.placeModel("plant", -7.6, fy, 4.4, 1.7, 0.95, 0.9);

      // Executive Glass Meeting Room (Northeast): Rug + Conference Table + 6 Chairs + Credenza
      this.placeModel("rug", 5.2, fy, -2.4, 0, 1, 0, [1.2, 1, 1.15]);
      this.placeModel("meeting_table", 5.2, fy + 0.016, -2.4, 0, 1.0, 2.8);
      for (const sx of [-0.95, 0, 0.95]) {
        this.placeModel("dining_chair", 5.2 + sx, fy + 0.016, -3.22, 0, 1.0, 0.7);
        this.placeModel("dining_chair", 5.2 + sx, fy + 0.016, -1.58, Math.PI, 1.0, 0.7);
      }
      this.placeModel("cabinet", 5.2, fy, -5.2, 0, 1.0, 1.5);
      this.placeModel("pendant_lamp", 4.3, ceilY, -2.4, 0, 0.95, 0);
      this.placeModel("pendant_lamp", 6.1, ceilY, -2.4, 0, 0.95, 0);

      // Breakout Lounge Corner (Southeast)
      this.placeModel("rug", 5.2, fy, 3.8, 0, 1, 0, [0.9, 1, 0.85]);
      this.placeModel("sofa", 5.2, fy + 0.016, 4.65, Math.PI, 0.98, 2.0);
      this.placeModel("modern_coffee_table", 5.2, fy + 0.016, 3.45, 0, 1.05, 1.3);
      this.placeModel("lounge_chair", 3.3, fy + 0.016, 3.55, Math.PI * 0.45, 0.98, 1.0);
      this.placeModel("plant", 7.6, fy, 4.5, 0.9, 1.0, 0.95);
      this.placeCeilingGrid(w, d, ceilY, 4, 2);

    } else if (this.state.planId === "plan-showroom-400") {
      // Gallery Central Exhibition Boulevard: 3 symmetrical display islands with CC0 vases/tech + pendants
      const islandXs = [-4.2, -1.0, 2.0];
      islandXs.forEach((ix, idx) => {
        this.placeModel("rug", ix, fy, -0.4, Math.PI / 2, 1, 0, [0.75, 1, 0.75]);
        this.placeModel("cabinet", ix, fy + 0.016, -0.4, Math.PI / 2, 0.92, 1.6);
        this.placeModel(idx === 1 ? "laptop" : "decor_vase", ix, fy + 0.86, -0.4, idx * 0.5, idx === 1 ? 1.15 : 1.1, 0);
        this.placeModel("pendant_lamp", ix, ceilY, -0.4, 0, 1.0, 0);
      });

      // Perimeter Product Exhibition Walls (North + West)
      this.placeModel("display_shelf", -5.2, fy, -5.2, Math.PI / 2, 1.05, 1.3);
      this.placeModel("display_shelf", -1.4, fy, -5.2, Math.PI / 2, 1.05, 1.3);
      this.placeModel("metal_shelf", -7.7, fy, -2.6, Math.PI / 2, 1.05, 1.3);
      this.placeModel("metal_shelf", -7.7, fy, 0.8, Math.PI / 2, 1.05, 1.3);
      this.placeModel("metal_shelf", -7.7, fy, 3.8, Math.PI / 2, 1.05, 1.3);

      // VIP Negotiation Area behind Glass Screen (East)
      this.placeModel("rug", 5.6, fy, -0.6, 0, 1, 0, [0.95, 1, 1.1]);
      this.placeModel("round_table", 5.6, fy + 0.016, -0.6, 0, 1.15, 1.5);
      this.placeModel("decor_vase", 5.6, fy + 0.88, -0.6, 0, 0.78, 0);
      this.placeModel("lounge_chair", 4.3, fy + 0.016, -1.5, Math.PI * 0.35, 1.0, 1.0);
      this.placeModel("lounge_chair", 6.8, fy + 0.016, -1.5, -Math.PI * 0.35, 1.0, 1.0);
      this.placeModel("lounge_chair", 5.6, fy + 0.016, 0.85, Math.PI, 1.0, 1.0);
      this.placeModel("pendant_lamp", 5.6, ceilY, -0.6, 0, 1.0, 0);

      this.placeModel("plant", 1.8, fy, -4.9, 0.8, 1.05, 1.0);
      this.placeModel("plant", 7.3, fy, -4.8, 1.9, 1.0, 0.95);
      this.placeModel("plant", 7.3, fy, 4.2, 2.7, 1.0, 0.95);
      this.placeCeilingGrid(w, d, ceilY, 3, 2);

    } else if (this.state.planId === "plan-dining-320") {
      // West Coffee / Cocktail Bar Counter + 4 Bar Stools + Linear Pendants
      this.placeModel("cabinet", -5.8, fy, -1.8, Math.PI / 2, 1.08, 1.7);
      this.placeModel("cabinet", -5.8, fy, 1.2, Math.PI / 2, 1.08, 1.7);
      this.placeModel("laptop", -5.8, fy + 0.99, -2.2, Math.PI / 2, 0.95, 0);
      this.placeModel("decor_vase", -5.8, fy + 0.99, 1.0, 0, 1.0, 0);
      for (const bz of [-2.4, -0.9, 0.6, 2.1]) {
        this.placeModel("bar_stool", -4.75, fy, bz, -Math.PI / 2, 1.0, 0.7);
      }
      for (const pz of [-2.0, 0.0, 2.0]) {
        this.placeModel("pendant_lamp", -5.3, ceilY, pz, 0, 0.95, 0);
      }

      // Main Dining Hall: 2 rectangular 4-seat tables + 2 round 3-seat tables
      for (const tz of [-2.8, 1.6]) {
        this.placeModel("wood_table", -1.4, fy, tz, 0, 1.05, 1.7);
        this.placeModel("dining_chair", -2.0, fy, tz - 0.75, 0, 0.96, 0.65);
        this.placeModel("dining_chair", -0.8, fy, tz - 0.75, 0, 0.96, 0.65);
        this.placeModel("dining_chair", -2.0, fy, tz + 0.75, Math.PI, 0.96, 0.65);
        this.placeModel("dining_chair", -0.8, fy, tz + 0.75, Math.PI, 0.96, 0.65);

        this.placeModel("round_table", 1.3, fy, tz, 0, 1.05, 1.3);
        this.placeModel("dining_chair", 1.3, fy, tz - 0.85, 0, 0.96, 0.65);
        this.placeModel("dining_chair", 0.55, fy, tz + 0.55, Math.PI * 0.72, 0.96, 0.65);
        this.placeModel("dining_chair", 2.05, fy, tz + 0.55, -Math.PI * 0.72, 0.96, 0.65);
      }

      // East Semi-Private Sofa Booth Lounge
      this.placeModel("rug", 5.6, fy, -0.4, Math.PI / 2, 1, 0, [1.05, 1, 0.95]);
      this.placeModel("sofa", 6.65, fy + 0.016, -0.4, -Math.PI / 2, 1.05, 2.0);
      this.placeModel("modern_coffee_table", 5.35, fy + 0.016, -0.4, Math.PI / 2, 1.1, 1.3);
      this.placeModel("lounge_chair", 4.35, fy + 0.016, -1.6, Math.PI * 0.3, 0.98, 0.95);
      this.placeModel("lounge_chair", 4.35, fy + 0.016, 0.9, Math.PI * 0.7, 0.98, 0.95);
      this.placeModel("pendant_lamp", 5.35, ceilY, -0.4, 0, 1.0, 0);

      this.placeModel("plant", -6.6, fy, -4.6, 0.3, 1.0, 0.95);
      this.placeModel("plant", 1.8, fy, -4.7, 1.5, 0.95, 0.9);
      this.placeModel("plant", 6.8, fy, 4.2, 2.4, 1.0, 0.95);
      this.placeCeilingGrid(w, d, ceilY, 3, 2);

    } else if (this.state.planId === "plan-retail-180") {
      // Perimeter Boutique Shelving (North wood shelves + West steel frame shelves)
      this.placeModel("display_shelf", -3.2, fy, -4.3, Math.PI / 2, 1.05, 1.2);
      this.placeModel("display_shelf", 0.2, fy, -4.3, Math.PI / 2, 1.05, 1.2);
      this.placeModel("metal_shelf", -6.0, fy, -1.8, Math.PI / 2, 1.05, 1.2);
      this.placeModel("metal_shelf", -6.0, fy, 1.6, Math.PI / 2, 1.05, 1.2);

      // Central Boutique Showcase Islands with clear shopping loop
      this.placeModel("rug", -1.4, fy, -0.4, 0, 1, 0, [1.2, 1, 1.15]);
      this.placeModel("cabinet", -2.6, fy + 0.016, -0.5, 0, 0.95, 1.5);
      this.placeModel("decor_vase", -2.6, fy + 0.89, -0.5, 0, 1.05, 0);
      this.placeModel("cabinet", 0.1, fy + 0.016, -0.5, 0, 0.95, 1.5);
      this.placeModel("decor_vase", 0.1, fy + 0.89, -0.5, 1.2, 0.92, 0);
      this.placeModel("pendant_lamp", -2.6, ceilY, -0.5, 0, 0.95, 0);
      this.placeModel("pendant_lamp", 0.1, ceilY, -0.5, 0, 0.95, 0);

      // Rear Cashier Desk + VIP Try-on Lounge (East)
      this.placeModel("cabinet", 4.5, fy, -3.2, 0, 1.0, 1.6);
      this.placeModel("laptop", 4.5, fy + 0.92, -3.2, -0.3, 0.95, 0);
      this.placeModel("bar_stool", 4.5, fy, -4.0, 0, 0.98, 0.65);

      this.placeModel("rug", 4.4, fy, 1.6, 0, 1, 0, [0.75, 1, 0.95]);
      this.placeModel("modern_coffee_table", 4.4, fy + 0.016, 1.6, 0, 0.95, 1.1);
      this.placeModel("lounge_chair", 3.5, fy + 0.016, 2.55, Math.PI * 0.78, 0.96, 0.95);
      this.placeModel("lounge_chair", 5.3, fy + 0.016, 0.65, -Math.PI * 0.25, 0.96, 0.95);
      this.placeModel("pendant_lamp", 4.4, ceilY, 1.6, 0, 0.92, 0);

      this.placeModel("plant", -5.8, fy, -4.1, 0.7, 0.95, 0.9);
      this.placeModel("plant", 5.8, fy, 3.8, 2.1, 0.95, 0.9);
      this.placeCeilingGrid(w, d, ceilY, 2, 2);
    }
  }

  applyLighting(mode) {
    this.state.lighting = mode;
    if (!this.scene) return;
    const isNight = mode === "night";
    const bgHex = isNight ? 0x0b101b : 0xe9e4dc;
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.scene.environmentIntensity = isNight ? 0.16 : 0.55;
    this.sunLight.intensity = isNight ? 0.10 : 2.15;
    this.sunLight.color.setHex(isNight ? 0x6284be : 0xffe6c2);
    this.fillLight.intensity = isNight ? 0.06 : 0.30;
    this.hemiLight.intensity = isNight ? 0.10 : 0.38;
    this.renderer.toneMappingExposure = isNight ? 0.86 : 0.96;

    for (const m of this.emissiveMats) m.emissiveIntensity = isNight ? 2.8 : 0.65;
    for (const pt of this.nightLights) pt.intensity = isNight ? 18.0 : 3.2;

    $("btnLightDay")?.classList.toggle("active", !isNight);
    $("btnLightNight")?.classList.toggle("active", isNight);
  }

  setCameraPreset(preset, immediate = false) {
    this.state.cameraPreset = preset;
    if (this.state.walkMode) this.toggleWalkMode(false);
    const cfg = this.getPlanCfg();
    const spec = cfg.cameras[preset] || cfg.cameras.entry;
    const toPos = new THREE.Vector3(...spec.pos);
    const toTarget = new THREE.Vector3(...spec.target);

    if (immediate) {
      this.camera.position.copy(toPos);
      this.controls.target.copy(toTarget);
      this.controls.update();
      this.camAnim = null;
    } else {
      this.camAnim = {
        startTime: performance.now(),
        duration: 420,
        fromPos: this.camera.position.clone(),
        toPos,
        fromTarget: this.controls.target.clone(),
        toTarget,
      };
    }

    document.querySelectorAll("#studioCamRow [data-cam-preset]").forEach((b) => {
      b.classList.toggle("active", b.dataset.camPreset === preset);
    });
  }

  toggleWalkMode(force = null) {
    const next = force === null ? !this.state.walkMode : !!force;
    this.state.walkMode = next;
    $("btnWalkMode")?.classList.toggle("active", next);
    if ($("walkHintBar")) $("walkHintBar").hidden = !next;
    if ($("walkJoystickWrap")) $("walkJoystickWrap").hidden = !next;

    if (next) {
      if (this.isMobile) this.setDrawerOpen(false);
      this.controls.enabled = false;
      this.camAnim = null;
      const cfg = this.getPlanCfg();
      const eyeY = this.floorTopY + 1.60;
      this.camera.position.set(cfg.walkStart.x, eyeY, cfg.walkStart.z);
      this.camera.up.set(0, 1, 0);
      this.walkYaw = cfg.walkStart.yaw;
      this.walkPitch = 0.0;
      this.camera.rotation.set(0, this.walkYaw, 0, "YXZ");
      this.camera.fov = 64;
      this.camera.updateProjectionMatrix();
      document.querySelectorAll("#studioCamRow [data-cam-preset]").forEach((b) => b.classList.remove("active"));
    } else {
      this.controls.enabled = true;
      this.camera.fov = this.isMobile ? 64 : 52;
      this.camera.updateProjectionMatrix();
    }
  }

  detachPlanContents() {
    const shellKids = this.shellGroup.children.slice();
    const furnKids = this.furnitureGroup.children.slice();
    for (const c of shellKids) this.shellGroup.remove(c);
    for (const c of furnKids) this.furnitureGroup.remove(c);
    return {
      shellKids,
      furnKids,
      pickable: this.pickableMeshes,
      emissive: this.emissiveMats,
      lights: this.nightLights,
      floorTopY: this.floorTopY,
      roomBounds: this.roomBounds,
    };
  }

  attachPlanContents(saved) {
    for (const c of saved.shellKids) this.shellGroup.add(c);
    for (const c of saved.furnKids) this.furnitureGroup.add(c);
    this.pickableMeshes = saved.pickable;
    this.emissiveMats = saved.emissive;
    this.nightLights = saved.lights;
    this.floorTopY = saved.floorTopY;
    this.roomBounds = saved.roomBounds;
  }

  stashBuiltPlan() {
    if (!this.builtPlanId) return;
    if (!this.shellGroup.children.length && !this.furnitureGroup.children.length) return;
    this.planCache.set(this.builtPlanId, this.detachPlanContents());
  }

  showCachedPlan(planId) {
    const saved = this.planCache.get(planId);
    if (!saved) return false;
    this.stashBuiltPlan();
    this.planCache.delete(planId);
    this.attachPlanContents(saved);
    this.builtPlanId = planId;
    return true;
  }

  warmRenderCurrentPlan() {
    if (!this.renderer || !this.scene || !this.camera) return;
    const rt = new THREE.WebGLRenderTarget(8, 8);
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(prev);
    rt.dispose();
  }

  async prebuildPlan(planId) {
    if (!PLAN_CONFIGS[planId]) return;
    if (planId === this.builtPlanId || this.planCache.has(planId)) return;
    await this.ensureModelsLoaded(PLAN_CONFIGS[planId].models);
    if (planId === this.builtPlanId || this.planCache.has(planId)) return;
    if (planId === this.state.planId) return;
    const visibleId = this.builtPlanId;
    const visibleStatePlan = this.state.planId;
    this.stashBuiltPlan();
    this.state.planId = planId;
    this.buildRoomShell();
    this.populateActivePlanFurniture();
    this.builtPlanId = planId;
    try { this.renderer.compile(this.scene, this.camera); } catch {}
    this.warmRenderCurrentPlan();
    this.planCache.set(planId, this.detachPlanContents());
    this.state.planId = visibleStatePlan;
    if (visibleId && this.planCache.has(visibleId)) {
      const saved = this.planCache.get(visibleId);
      this.planCache.delete(visibleId);
      this.attachPlanContents(saved);
      this.builtPlanId = visibleId;
    }
    try { this.renderer.compile(this.scene, this.camera); } catch {}
  }

  schedulePlanPrebuild() {
    const ids = Object.keys(PLAN_CONFIGS).filter((id) => id !== this.state.planId);
    let i = 0;
    const step = () => {
      if (i >= ids.length) {
        this.scheduleBackgroundPrefetch();
        return;
      }
      const id = ids[i++];
      this.prebuildPlan(id).catch(() => {}).finally(() => setTimeout(step, 30));
    };
    const start = () => setTimeout(step, 80);
    if (typeof requestIdleCallback === "function") requestIdleCallback(start, { timeout: 600 });
    else start();
  }

  async switchPlan(planId) {
    if (!PLAN_CONFIGS[planId] || planId === this.state.planId) return;
    const token = ++this.switchToken;
    this.state.planId = planId;
    this.flashVeil(180);
    this.renderPlanPills();
    this.updateCostAndUI();

    if (this.planCache.has(planId)) {
      this.showCachedPlan(planId);
    } else {
      const cfg = PLAN_CONFIGS[planId];
      await this.ensureModelsLoaded(cfg.models);
      if (token !== this.switchToken) return;
      if (this.planCache.has(planId)) {
        this.showCachedPlan(planId);
      } else {
        this.stashBuiltPlan();
        this.buildRoomShell();
        this.populateActivePlanFurniture();
        this.builtPlanId = planId;
      }
    }
    this.applyLighting(this.state.lighting);
    this.setCameraPreset("entry", true);
    this.renderer.render(this.scene, this.camera);
  }

  handleCanvasClick(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickableMeshes, false);
    if (!hits.length) return;
    const slot = hits[0].object.userData?.slot;
    if (slot && SLOT_META[slot]) {
      this.selectSlotTab(slot);
      const tip = $("studioHudTip");
      if (tip) {
        tip.textContent = `已定位：${SLOT_META[slot].label}材质，可在面板直接切换`;
        clearTimeout(this._tipTimer);
        this._tipTimer = setTimeout(() => {
          tip.textContent = "效果示意 · 拖拽旋转 / 点选面板切换平面与材质";
        }, 2600);
      }
    }
  }

  setDrawerOpen(open) {
    this.state.drawerOpen = open;
    const panel = $("studioPanel");
    if (panel) panel.classList.toggle("drawer-open", open);
    const btn = $("mobileDrawerToggle");
    if (btn) btn.setAttribute("aria-expanded", String(open));
    const lbl = $("drawerToggleLabel");
    if (lbl) lbl.textContent = open ? "▼ 下滑收起控制面板" : "▲ 上滑展开平面与材质";
  }

  renderStaticUI() {
    this.renderPlanPills();
    this.renderSlotTabs();
    this.renderSwatchGrid();
  }

  renderPlanPills() {
    const host = $("studioPlanPills");
    if (!host) return;
    host.innerHTML = Object.entries(PLAN_CONFIGS).map(([id, cfg]) => `
      <button type="button" role="tab" aria-selected="${id === this.state.planId}" class="s3d-plan-pill ${id === this.state.planId ? "active" : ""}" data-plan-id="${id}">${cfg.shortName}</button>
    `).join("");
    host.querySelectorAll(".s3d-plan-pill").forEach((b) => {
      b.addEventListener("click", () => this.switchPlan(b.dataset.planId));
    });
  }

  renderSlotTabs() {
    const host = $("studioSlotTabs");
    if (!host) return;
    host.innerHTML = Object.entries(SLOT_META).map(([slot, meta]) => `
      <button type="button" role="tab" aria-selected="${slot === this.state.activeSlot}" class="s3d-slot-tab ${slot === this.state.activeSlot ? "active" : ""}" data-slot-tab="${slot}">${meta.label}</button>
    `).join("");
    host.querySelectorAll(".s3d-slot-tab").forEach((b) => {
      b.addEventListener("click", () => this.selectSlotTab(b.dataset.slotTab));
    });
  }

  selectSlotTab(slot) {
    if (!SLOT_META[slot]) return;
    this.state.activeSlot = slot;
    this.swatchQuery = "";
    if ($("s3dMatSearch")) $("s3dMatSearch").value = "";
    this.renderSlotTabs();
    this.renderSwatchGrid();
  }

  renderSwatchGrid() {
    const grid = $("studioSwatchGrid");
    if (!grid) return;
    const slot = this.state.activeSlot;
    const meta = SLOT_META[slot];
    const activeId = this.state.mats[slot];
    const activeMat = this.matById.get(activeId);
    if ($("s3dActiveMatName")) $("s3dActiveMatName").textContent = activeMat ? activeMat.name : "";

    const q = this.swatchQuery.trim().toLowerCase();
    let list = this.materials.filter((m) => m.usages.includes(meta.usage));
    if (q) {
      list = list.filter((m) => `${m.name} ${m.category} ${m.colorFamily}`.toLowerCase().includes(q));
    }
    const visible = list.slice(0, 18);
    grid.innerHTML = visible.map((m) => `
      <button type="button" class="s3d-swatch-item ${m.id === activeId ? "active" : ""}" data-mat-id="${m.id}">
        <img src="${m.thumb}" alt="${m.name}" width="38" height="38" loading="lazy">
        <span class="s3d-swatch-meta">
          <strong>${m.name}</strong>
          <small>¥${m.pricePerSqm}/㎡</small>
        </span>
      </button>
    `).join("");
    grid.querySelectorAll(".s3d-swatch-item").forEach((b) => {
      b.addEventListener("click", () => {
        this.setSlotMaterial(slot, b.dataset.matId);
        if (this.isMobile && this.state.drawerOpen) this.setDrawerOpen(false);
      });
    });
  }

  updateCostAndUI() {
    const cost = this.calcCost();
    if ($("s3dPlanName")) $("s3dPlanName").textContent = cost.planTitle;
    if ($("s3dUnitPrice")) $("s3dUnitPrice").textContent = `${fmtMoney(cost.unit)}/㎡`;
    if ($("s3dTotalPrice")) $("s3dTotalPrice").textContent = fmtMoney(cost.total);
    if ($("s3dLeadTime")) $("s3dLeadTime").textContent = cost.lead;
    if ($("drawerPricePreview")) $("drawerPricePreview").textContent = `${fmtMoney(cost.total)} 示例价`;

    // Unified pricing sync to bottom sticky bar & 2D configurator summary
    window.__GZ3D_ACTIVE_PRICE = cost;
    const stickyLabel = `${cost.shortName} · ${cost.area}㎡`;
    if (typeof window.__GZ_SYNC_STICKY === "function") {
      window.__GZ_SYNC_STICKY(stickyLabel, cost.unit, cost.total, { from3d: true, area: cost.area, lead: cost.lead });
    } else {
      if ($("stickySpaceName")) $("stickySpaceName").textContent = stickyLabel;
      if ($("stickyTotalPrice")) $("stickyTotalPrice").innerHTML = `${fmtMoney(cost.total)} <small>示例价格</small>`;
    }
  }

  bindUIEvents() {
    $("btnLightDay")?.addEventListener("click", () => this.applyLighting("day"));
    $("btnLightNight")?.addEventListener("click", () => this.applyLighting("night"));
    $("btnWalkMode")?.addEventListener("click", () => this.toggleWalkMode());

    document.querySelectorAll("#studioCamRow [data-cam-preset]").forEach((b) => {
      b.addEventListener("click", () => this.setCameraPreset(b.dataset.camPreset));
    });

    $("s3dMatSearch")?.addEventListener("input", (e) => {
      this.swatchQuery = e.target.value || "";
      this.renderSwatchGrid();
    });

    $("btnFullscreen")?.addEventListener("click", () => {
      const el = $("studioViewportCard");
      if (!document.fullscreenElement) el?.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    });

    $("btnDirect3dLead")?.addEventListener("click", () => {
      const cost = this.calcCost();
      if ($("fSpaceType")) $("fSpaceType").value = cost.shortName;
      if ($("fArea")) $("fArea").value = cost.area;
      if ($("formPlanPreview")) {
        const matsStr = Object.entries(SLOT_META).map(([k, m]) => `${m.label}：${this.matById.get(this.state.mats[k])?.name || ""}`).join("｜");
        $("formPlanPreview").textContent = `3D 方案：${cost.planTitle}｜${matsStr}｜预估总价 ${fmtMoney(cost.total)}（示例价格）`;
      }
      $("lead-form")?.scrollIntoView({ behavior: "smooth" });
    });

    // Real swipe-up / swipe-down gesture + tap toggle on mobile bottom sheet handle
    const handle = $("mobileDrawerToggle");
    if (handle) {
      let startY = null;
      let swiped = false;
      const onStart = (y) => { startY = y; swiped = false; };
      const onMove = (y) => {
        if (startY === null) return;
        const dy = y - startY;
        if (dy < -28 && !this.state.drawerOpen) {
          this.setDrawerOpen(true);
          swiped = true;
          startY = null;
        } else if (dy > 28 && this.state.drawerOpen) {
          this.setDrawerOpen(false);
          swiped = true;
          startY = null;
        }
      };
      handle.addEventListener("touchstart", (e) => { if (e.touches[0]) onStart(e.touches[0].clientY); }, { passive: true });
      handle.addEventListener("touchmove", (e) => { if (e.touches[0]) onMove(e.touches[0].clientY); }, { passive: true });
      handle.addEventListener("touchend", () => { startY = null; }, { passive: true });
      handle.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") onStart(e.clientY); });
      handle.addEventListener("pointermove", (e) => { if (e.pointerType !== "touch" && startY !== null) onMove(e.clientY); });
      handle.addEventListener("pointerup", () => { startY = null; });
      handle.addEventListener("click", () => {
        if (swiped) { swiped = false; return; }
        this.setDrawerOpen(!this.state.drawerOpen);
      });
    }

    // Keyboard & Virtual Joystick for Walk Mode
    window.addEventListener("keydown", (e) => { this.keys[e.code] = true; });
    window.addEventListener("keyup", (e) => { this.keys[e.code] = false; });

    const pad = $("walkJoystickPad");
    const knob = $("walkJoystickKnob");
    if (pad && knob) {
      let active = false;
      const updateJoy = (cx, cy) => {
        const r = pad.getBoundingClientRect();
        let dx = cx - (r.left + r.width / 2);
        let dy = cy - (r.top + r.height / 2);
        const maxR = r.width * 0.36;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
        this.joyVec.x = dx / maxR;
        this.joyVec.y = dy / maxR;
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
      };
      const resetJoy = () => { active = false; this.joyVec.x = 0; this.joyVec.y = 0; knob.style.transform = "translate(0px, 0px)"; };
      pad.addEventListener("pointerdown", (e) => { active = true; pad.setPointerCapture(e.pointerId); updateJoy(e.clientX, e.clientY); });
      pad.addEventListener("pointermove", (e) => { if (active) updateJoy(e.clientX, e.clientY); });
      pad.addEventListener("pointerup", resetJoy);
      pad.addEventListener("pointercancel", resetJoy);
    }
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();

    if (this.camAnim) {
      const t = Math.min(1, (now - this.camAnim.startTime) / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
      if (t >= 1) this.camAnim = null;
    }

    if (this.state.walkMode) {
      const speed = 0.08;
      let moveF = 0, moveR = 0;
      if (this.keys["KeyW"] || this.keys["ArrowUp"]) moveF += 1;
      if (this.keys["KeyS"] || this.keys["ArrowDown"]) moveF -= 1;
      if (this.keys["KeyD"] || this.keys["ArrowRight"]) moveR += 1;
      if (this.keys["KeyA"] || this.keys["ArrowLeft"]) moveR -= 1;
      moveF -= this.joyVec.y;
      moveR += this.joyVec.x;

      if (moveF !== 0 || moveR !== 0) {
        const sinY = Math.sin(this.walkYaw);
        const cosY = Math.cos(this.walkYaw);
        const nx = this.camera.position.x + (-sinY * moveF + cosY * moveR) * speed;
        const nz = this.camera.position.z + (-cosY * moveF - sinY * moveR) * speed;
        this.camera.position.x = Math.max(-this.roomBounds.halfW, Math.min(this.roomBounds.halfW, nx));
        this.camera.position.z = Math.max(-this.roomBounds.halfD, Math.min(this.roomBounds.halfD, nz));
      }
      this.camera.position.y = this.floorTopY + 1.60;
      this.camera.rotation.z = 0;
    } else {
      this.controls.update();
    }

    this.renderer.render(this.scene, this.camera);
  }
}

const app3d = new Studio3DApp();
window.__GZ3D = app3d;
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => app3d.init());
} else {
  app3d.init();
}
