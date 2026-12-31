import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const SLOT_META = {
  floor: { label: "地面材料", usage: "地面", weight: 0.95, defaultMat: "mat-069" },
  wall: { label: "墙面饰面", usage: "墙面", weight: 0.85, defaultMat: "mat-018" },
  ceiling: { label: "天花吊顶", usage: "天花", weight: 0.55, defaultMat: "mat-046" },
  partition: { label: "隔断系统", usage: "隔断", weight: 0.45, defaultMat: "mat-095" },
  furniture: { label: "家具与五金", usage: "家具五金", weight: 0.65, defaultMat: "mat-003" },
};

const STYLE_PRESETS = {
  minimal: {
    name: "极简科技风",
    delta: 120,
    mats: { floor: "mat-069", wall: "mat-107", ceiling: "mat-046", partition: "mat-095", furniture: "mat-043" },
  },
  warmwood: {
    name: "原木自然风",
    delta: 160,
    mats: { floor: "mat-001", wall: "mat-006", ceiling: "mat-005", partition: "mat-096", furniture: "mat-003" },
  },
  wabi: {
    name: "砂岩侘寂风",
    delta: 210,
    mats: { floor: "mat-070", wall: "mat-018", ceiling: "mat-107", partition: "mat-096", furniture: "mat-014" },
  },
  executive: {
    name: "沉稳商务风",
    delta: 250,
    mats: { floor: "mat-084", wall: "mat-003", ceiling: "mat-045", partition: "mat-098", furniture: "mat-020" },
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

const CAMERA_LABELS = {
  bird: "鸟瞰全景",
  iso: "轴测剖面",
  entry: "入口视角",
  core: "核心区视角",
  detail: "材质特写",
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

class Studio3DApp {
  constructor() {
    this.plans = [];
    this.materials = [];
    this.matById = new Map();
    this.texCache = new Map();
    this.texLoader = new THREE.TextureLoader();
    this.isMobile = window.innerWidth <= 768;
    this.webglOk = checkWebGL();

    this.state = {
      planId: "plan-tower-3f",
      styleId: "warmwood",
      area: 1350,
      activeFloor: 0, // 0 = all, 1..3 = specific
      viewMode: "cutaway", // full | cutaway | xray | explode
      lighting: "day", // day | night
      cameraPreset: "iso",
      walkMode: false,
      tourActive: false,
      tourPaused: false,
      tourIndex: 0,
      fullscreen: false,
      activeSlot: null,
      mats: { ...STYLE_PRESETS.warmwood.mats },
      variantA: null,
      variantB: null,
      activeVariant: "A",
      abCompareOpen: false,
    };

    // Three.js objects
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.buildingGroup = null;
    this.floorGroups = [];
    this.pickableMeshes = [];
    this.emissiveStrips = [];
    this.nightLights = [];
    this.slotMaterials = {};
    this.sunLight = null;
    this.hemiLight = null;
    this.ambientLight = null;
    this.groundMesh = null;

    // Camera tween
    this.camAnim = null;
    // First-person walk state
    this.keys = {};
    this.joyVec = { x: 0, y: 0 };
    this.walkYaw = 0;
    this.walkPitch = -0.05;
    this.walkBounds = { minX: -12, maxX: 12, minZ: -7.5, maxZ: 7.5 };
    this.walkLookDrag = false;
    this.lastLookPt = { x: 0, y: 0 };

    // FPS tracking
    this.fpsFrames = [];
    this.currentFps = 0;
    this.tourTimer = null;

    // Raycast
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

    // Seed initial A/B presets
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
      this.initThree();
      this.buildScene();
      this.applyLighting(this.state.lighting);
      this.applyFloorMode(true);
      this.startOpeningDolly();
      this.animate();
    } else {
      this.showWebGLFallback();
    }

    this.updateCostAndUI();
    window.__GZ3D = this;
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

  /* ===== URL Share & Restore ===== */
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
      const pObj = this.plans.find((x) => x.id === plan);
      this.state.area = pObj.totalArea;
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
    if (CAMERA_LABELS[cam]) this.state.cameraPreset = cam;
    const matsParam = q.get("m");
    if (matsParam) {
      const arr = matsParam.split(",");
      const keys = Object.keys(SLOT_META);
      keys.forEach((k, i) => {
        if (arr[i] && this.matById.has(arr[i])) this.state.mats[k] = arr[i];
      });
    }
  }

  /* ===== Three.js Setup ===== */
  initThree() {
    const container = $("studioCanvasWrap");
    const w = container.clientWidth || 900;
    const h = container.clientHeight || 540;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xeef1f5);
    this.scene.fog = new THREE.Fog(0xeef1f5, 42, 95);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 180);
    this.camera.position.set(22, 18, 22);

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isMobile, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(this.renderer.domElement);

    // RoomEnvironment PMREM for realistic architectural reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0x8d877d, 0.85);
    this.scene.add(this.hemiLight);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e8, 1.85);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = true;
    const sSize = this.isMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(sSize, sSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 80;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Architectural plaza ground
    const gGeo = new THREE.PlaneGeometry(140, 140);
    const gMat = new THREE.MeshStandardMaterial({ color: 0xdce0e6, roughness: 0.92, metalness: 0.02 });
    this.groundMesh = new THREE.Mesh(gGeo, gMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = -0.02;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Subtle architectural grid on plaza
    const grid = new THREE.GridHelper(64, 32, 0xb5bcc7, 0xcfd5de);
    grid.position.y = 0.005;
    grid.material.opacity = 0.32;
    grid.material.transparent = true;
    this.scene.add(grid);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 58;
    this.controls.addEventListener("start", () => {
      this.camAnim = null;
    });

    // Pointer events for raycast & walk look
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
        this.walkPitch = Math.max(-0.45, Math.min(0.45, this.walkPitch - dy * 0.004));
      }
    });
    dom.addEventListener("pointerup", (e) => {
      this.walkLookDrag = false;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist < 7) this.handleCanvasClick(e);
    });

    window.addEventListener("resize", () => this.onResize());
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;
    });
    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });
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

  /* ===== PBR Material Factory ===== */
  getTexture(thumbUrl, repeatX, repeatY) {
    const key = `${thumbUrl}|${repeatX}|${repeatY}`;
    if (this.texCache.has(key)) return this.texCache.get(key);
    const tex = this.texLoader.load(thumbUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.isMobile ? 2 : 4;
    this.texCache.set(key, tex);
    return tex;
  }

  buildSlotMaterial(slot, matId) {
    const matInfo = this.matById.get(matId) || this.matById.get(SLOT_META[slot].defaultMat);
    const cat = matInfo ? matInfo.category : "";
    let roughness = 0.62;
    let metalness = 0.06;
    let transparent = false;
    let opacity = 1.0;

    if (cat.includes("金属")) { roughness = 0.28; metalness = 0.68; }
    else if (cat.includes("石材") || cat.includes("水磨石")) { roughness = 0.32; metalness = 0.05; }
    else if (cat.includes("木作")) { roughness = 0.54; metalness = 0.04; }
    else if (cat.includes("织物") || cat.includes("地毯")) { roughness = 0.88; metalness = 0.0; }
    else if (cat.includes("玻璃") || slot === "partition") {
      roughness = 0.12;
      metalness = 0.12;
      transparent = true;
      opacity = 0.44;
    }

    const repMap = { floor: [6, 4], wall: [4, 2], ceiling: [5, 4], partition: [3, 2], furniture: [2, 2] };
    const [rx, ry] = repMap[slot] || [3, 3];

    const pbr = new THREE.MeshStandardMaterial({
      color: new THREE.Color(matInfo ? matInfo.actualHex : "#dddddd"),
      roughness,
      metalness,
      transparent,
      opacity,
    });

    if (matInfo && matInfo.thumb) {
      const tex = this.getTexture(matInfo.thumb, rx, ry);
      pbr.map = tex;
      pbr.color.setHex(0xffffff);
      pbr.needsUpdate = true;
    }
    pbr.userData = { slot, baseOpacity: opacity, baseTransparent: transparent, matId: matInfo?.id };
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
    this.applyFloorMode(false);
  }

  /* ===== Procedural Architectural Scene Builder ===== */
  clearBuilding() {
    if (this.buildingGroup) {
      this.scene.remove(this.buildingGroup);
      this.buildingGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
    }
    this.buildingGroup = new THREE.Group();
    this.scene.add(this.buildingGroup);
    this.floorGroups = [];
    this.pickableMeshes = [];
    this.emissiveStrips = [];
    this.nightLights = [];
  }

  buildScene() {
    this.clearBuilding();
    const plan = this.getPlan();

    // Ensure slot materials exist
    for (const slot of Object.keys(SLOT_META)) {
      if (this.slotMaterials[slot]) this.slotMaterials[slot].dispose();
      this.slotMaterials[slot] = this.buildSlotMaterial(slot, this.state.mats[slot]);
    }

    const floorsData = plan.floors
      ? plan.floors
      : [{ level: 1, name: "1F", area: plan.totalArea, zones: plan.zones }];

    const scale = 0.034; // 800px -> 27.2m, 500px -> 17.0m
    const bw = 760 * scale;
    const bd = 460 * scale;
    const floorH = 3.8;
    const slabT = 0.24;

    this.walkBounds = {
      minX: -bw / 2 + 1.1,
      maxX: bw / 2 - 1.1,
      minZ: -bd / 2 + 1.1,
      maxZ: bd / 2 - 1.1,
    };

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2f333a, roughness: 0.35, metalness: 0.72 });
    const glassFacadeMat = new THREE.MeshStandardMaterial({
      color: 0xd8eaf5,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.26,
    });
    const slabEdgeMat = new THREE.MeshStandardMaterial({ color: 0x454952, roughness: 0.7, metalness: 0.1 });
    const accentDarkMat = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.5, metalness: 0.35 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x5d7052, roughness: 0.85, metalness: 0.0 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 0.9, metalness: 0.0 });

    floorsData.forEach((fl, idx) => {
      const fg = new THREE.Group();
      const baseY = idx * (floorH + slabT);
      fg.position.y = baseY;
      fg.userData = { level: fl.level, baseY, targetY: baseY, ceilingGroup: new THREE.Group(), materialsCloned: false };

      // Structural floor slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.4, slabT, bd + 0.4), slabEdgeMat);
      slab.position.y = slabT / 2;
      slab.receiveShadow = true;
      slab.castShadow = true;
      fg.add(slab);

      // Main floor surface (clickable)
      const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.1, 0.04, bd - 0.1), this.slotMaterials.floor);
      mainFloor.position.y = slabT + 0.02;
      mainFloor.receiveShadow = true;
      mainFloor.userData = { slot: "floor", label: `${fl.level}F 地面` };
      fg.add(mainFloor);
      this.pickableMeshes.push(mainFloor);

      // Exterior Walls: North (back) & West (left) solid architectural walls; South (front) & East (right) curtain glass walls
      const wallH = floorH;
      const wallY = slabT + wallH / 2;

      const northWall = new THREE.Mesh(new THREE.BoxGeometry(bw, wallH, 0.24), this.slotMaterials.wall);
      northWall.position.set(0, wallY, -bd / 2);
      northWall.castShadow = true;
      northWall.receiveShadow = true;
      northWall.userData = { slot: "wall", label: `${fl.level}F 主墙面` };
      fg.add(northWall);
      this.pickableMeshes.push(northWall);

      const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH, bd), this.slotMaterials.wall);
      westWall.position.set(-bw / 2, wallY, 0);
      westWall.castShadow = true;
      westWall.receiveShadow = true;
      westWall.userData = { slot: "wall", label: `${fl.level}F 侧墙面` };
      fg.add(westWall);
      this.pickableMeshes.push(westWall);

      // Curtain wall glass & mullions on South & East
      const southGlass = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.4, wallH - 0.2, 0.06), glassFacadeMat);
      southGlass.position.set(0, wallY, bd / 2);
      fg.add(southGlass);
      for (let mx = -bw / 2; mx <= bw / 2 + 0.01; mx += bw / 6) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.09, wallH, 0.14), frameMat);
        mullion.position.set(mx, wallY, bd / 2);
        mullion.castShadow = true;
        fg.add(mullion);
      }

      const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, wallH - 0.2, bd - 0.4), glassFacadeMat);
      eastGlass.position.set(bw / 2, wallY, 0);
      fg.add(eastGlass);
      for (let mz = -bd / 2; mz <= bd / 2 + 0.01; mz += bd / 4) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallH, 0.09), frameMat);
        mullion.position.set(bw / 2, wallY, mz);
        mullion.castShadow = true;
        fg.add(mullion);
      }

      // Zones: internal partitions + realistic furniture per role
      for (const z of fl.zones) {
        const [rx, ry, rw, rh] = z.rect;
        const zx = (rx + rw / 2 - 400) * scale;
        const zz = (ry + rh / 2 - 250) * scale;
        const zw = rw * scale;
        const zd = rh * scale;

        // Subtle zone floor border trim
        const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(zw - 0.12, 0.02, zd - 0.12));
        const borderLine = new THREE.LineSegments(borderGeo, new THREE.LineBasicMaterial({ color: z.color, transparent: true, opacity: 0.45 }));
        borderLine.position.set(zx, slabT + 0.05, zz);
        fg.add(borderLine);

        // Internal glass partition on one edge if interior
        if (rx > 50) {
          const px = (rx - 400) * scale - 0.08;
          const partMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallH - 0.25, Math.max(1.2, zd - 1.2)), this.slotMaterials.partition);
          partMesh.position.set(px, slabT + (wallH - 0.25) / 2, zz);
          partMesh.userData = { slot: "partition", label: `${z.name} 隔断` };
          fg.add(partMesh);
          this.pickableMeshes.push(partMesh);

          const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, Math.max(1.2, zd - 1.2)), frameMat);
          topBar.position.set(px, slabT + wallH - 0.22, zz);
          fg.add(topBar);
        }

        // Role-specific realistic furniture
        const role = this.inferRole(z);
        this.populateZoneFurniture(fg, role, zx, zz, zw, zd, slabT + 0.04, accentDarkMat, frameMat, foliageMat, trunkMat);
      }

      // Vertical stair & elevator core for multi-floor building
      if (floorsData.length > 1) {
        const coreX = -bw / 2 + 3.2;
        const coreZ = bd / 2 - 2.6;
        const elevGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, wallH, 2.2), this.slotMaterials.partition);
        elevGlass.position.set(coreX, wallY, coreZ);
        elevGlass.userData = { slot: "partition", label: "观光电梯井" };
        fg.add(elevGlass);
        this.pickableMeshes.push(elevGlass);

        // Stair steps
        for (let s = 0; s < 10; s++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.34), this.slotMaterials.furniture);
          step.position.set(coreX + 2.4, slabT + 0.2 + s * (wallH / 11), coreZ - 1.2 + s * 0.26);
          step.castShadow = true;
          step.receiveShadow = true;
          step.userData = { slot: "furniture", label: "楼层联通楼梯" };
          fg.add(step);
          this.pickableMeshes.push(step);
        }
      }

      // Ceiling + linear LED light strips
      const cg = fg.userData.ceilingGroup;
      const ceilMesh = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.2, 0.12, bd - 0.2), this.slotMaterials.ceiling);
      ceilMesh.position.y = slabT + wallH - 0.06;
      ceilMesh.receiveShadow = true;
      ceilMesh.userData = { slot: "ceiling", label: `${fl.level}F 天花吊顶` };
      cg.add(ceilMesh);
      this.pickableMeshes.push(ceilMesh);

      // 3 Linear emissive light strips per floor
      for (const lz of [-bd * 0.28, 0, bd * 0.28]) {
        const stripMat = new THREE.MeshStandardMaterial({
          color: 0xfff8ec,
          emissive: 0xffd9a0,
          emissiveIntensity: 0.35,
          roughness: 0.2,
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.72, 0.05, 0.18), stripMat);
        strip.position.set(0, slabT + wallH - 0.15, lz);
        cg.add(strip);
        this.emissiveStrips.push(stripMat);
      }
      fg.add(cg);

      // Night interior warm point lights (2 per floor to stay fast)
      const pt1 = new THREE.PointLight(0xffcf8b, 0, 18, 1.5);
      pt1.position.set(-bw * 0.22, slabT + wallH - 0.55, 0);
      fg.add(pt1);
      const pt2 = new THREE.PointLight(0xffe0b2, 0, 18, 1.5);
      pt2.position.set(bw * 0.22, slabT + wallH - 0.55, 0);
      fg.add(pt2);
      this.nightLights.push(pt1, pt2);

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

  populateZoneFurniture(parent, role, cx, cz, zw, zd, floorY, darkMat, frameMat, foliageMat, trunkMat) {
    const addFurn = (geo, mat, x, y, z, label = "定制家具") => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      if (mat === this.slotMaterials.furniture) {
        m.userData = { slot: "furniture", label };
        this.pickableMeshes.push(m);
      }
      parent.add(m);
      return m;
    };

    const addTree = (x, z) => {
      addFurn(new THREE.CylinderGeometry(0.42, 0.36, 0.55, 12), this.slotMaterials.furniture, x, floorY + 0.28, z, "景观花盆");
      addFurn(new THREE.CylinderGeometry(0.08, 0.11, 1.35, 8), trunkMat, x, floorY + 1.15, z);
      addFurn(new THREE.DodecahedronGeometry(0.68, 1), foliageMat, x, floorY + 2.05, z);
      addFurn(new THREE.DodecahedronGeometry(0.48, 1), foliageMat, x + 0.35, floorY + 1.85, z + 0.2);
    };

    if (role === "lobby") {
      // Sculptural reception desk + warm under-glow strip + indoor olive tree
      const deskW = Math.min(3.4, zw * 0.55);
      addFurn(new THREE.BoxGeometry(deskW, 1.05, 0.85), this.slotMaterials.furniture, cx, floorY + 0.525, cz - zd * 0.1, "雕塑接待前台");
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xffb85c, emissiveIntensity: 0.5 });
      const glow = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.15, 0.06, 0.9), glowMat);
      glow.position.set(cx, floorY + 0.08, cz - zd * 0.1);
      parent.add(glow);
      this.emissiveStrips.push(glowMat);
      if (zw > 3.5) addTree(cx + deskW * 0.65, cz + zd * 0.15);
    } else if (role === "office") {
      // Clusters of workstations with monitors and chairs
      const cols = Math.max(1, Math.min(3, Math.floor((zw - 1.2) / 3.0)));
      const rows = Math.max(1, Math.min(2, Math.floor((zd - 1.2) / 2.8)));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const wx = cx - ((cols - 1) * 2.8) / 2 + c * 2.8;
          const wz = cz - ((rows - 1) * 2.4) / 2 + r * 2.4;
          addFurn(new THREE.BoxGeometry(2.1, 0.08, 1.25), this.slotMaterials.furniture, wx, floorY + 0.74, wz, "开放办公工位");
          addFurn(new THREE.BoxGeometry(1.9, 0.72, 0.08), frameMat, wx, floorY + 0.36, wz);
          // 2 monitors
          addFurn(new THREE.BoxGeometry(0.55, 0.34, 0.04), darkMat, wx - 0.5, floorY + 1.0, wz - 0.12);
          addFurn(new THREE.BoxGeometry(0.55, 0.34, 0.04), darkMat, wx + 0.5, floorY + 1.0, wz + 0.12);
          // 2 chairs
          addFurn(new THREE.BoxGeometry(0.45, 0.48, 0.45), darkMat, wx - 0.5, floorY + 0.24, wz - 0.9);
          addFurn(new THREE.BoxGeometry(0.45, 0.48, 0.45), darkMat, wx + 0.5, floorY + 0.24, wz + 0.9);
        }
      }
    } else if (role === "meeting") {
      const tw = Math.min(4.2, zw * 0.62);
      const td = Math.min(1.6, zd * 0.35);
      addFurn(new THREE.BoxGeometry(tw, 0.09, td), this.slotMaterials.furniture, cx, floorY + 0.75, cz, "大型会议桌");
      addFurn(new THREE.BoxGeometry(tw * 0.7, 0.72, td * 0.45), frameMat, cx, floorY + 0.36, cz);
      const seats = Math.max(2, Math.floor(tw / 1.0));
      for (let i = 0; i < seats; i++) {
        const sx = cx - ((seats - 1) * 0.95) / 2 + i * 0.95;
        addFurn(new THREE.BoxGeometry(0.44, 0.52, 0.44), darkMat, sx, floorY + 0.26, cz - td / 2 - 0.38);
        addFurn(new THREE.BoxGeometry(0.44, 0.52, 0.44), darkMat, sx, floorY + 0.26, cz + td / 2 + 0.38);
      }
    } else if (role === "retail") {
      // Minimalist gallery plinths + display tables
      const count = Math.max(2, Math.min(3, Math.floor(zw / 2.6)));
      for (let i = 0; i < count; i++) {
        const px = cx - ((count - 1) * 2.4) / 2 + i * 2.4;
        addFurn(new THREE.BoxGeometry(1.5, 0.85, 1.0), this.slotMaterials.furniture, px, floorY + 0.425, cz, "品牌陈列中岛");
        addFurn(new THREE.BoxGeometry(0.38, 0.38, 0.38), frameMat, px, floorY + 1.05, cz);
      }
    } else if (role === "dining") {
      // Bar counter + dining tables
      addFurn(new THREE.BoxGeometry(Math.min(3.2, zw * 0.65), 1.02, 0.75), this.slotMaterials.furniture, cx, floorY + 0.51, cz - zd * 0.22, "石材吧台/餐桌");
      addFurn(new THREE.BoxGeometry(1.4, 0.74, 0.85), this.slotMaterials.furniture, cx, floorY + 0.37, cz + zd * 0.22, "餐厅餐桌");
      addFurn(new THREE.BoxGeometry(0.42, 0.46, 0.42), darkMat, cx - 0.9, floorY + 0.23, cz + zd * 0.22);
      addFurn(new THREE.BoxGeometry(0.42, 0.46, 0.42), darkMat, cx + 0.9, floorY + 0.23, cz + zd * 0.22);
    } else if (role === "medical") {
      addFurn(new THREE.BoxGeometry(Math.min(2.2, zw * 0.45), 0.72, 0.95), this.slotMaterials.furniture, cx, floorY + 0.36, cz, "诊疗台/医用柜");
      addFurn(new THREE.BoxGeometry(Math.min(2.6, zw * 0.5), 0.85, 0.52), this.slotMaterials.furniture, cx, floorY + 0.425, cz - zd * 0.32, "无孔医用边柜");
    } else {
      // Lounge sofa + coffee table + plant
      addFurn(new THREE.BoxGeometry(Math.min(2.6, zw * 0.55), 0.45, 0.88), this.slotMaterials.furniture, cx, floorY + 0.225, cz - 0.4, "休闲沙发");
      addFurn(new THREE.BoxGeometry(1.2, 0.36, 0.7), frameMat, cx, floorY + 0.18, cz + 0.65);
    }
  }

  /* ===== Floor Visibility, Cutaway, X-Ray & Exploded View ===== */
  applyFloorMode(immediate = false) {
    const mode = this.state.viewMode;
    const af = this.state.activeFloor; // 0 = all, 1..3 = specific
    const totalFloors = this.floorGroups.length;

    this.floorGroups.forEach((fg, idx) => {
      const lvl = fg.userData.level;
      const isAbove = af > 0 && lvl > af;
      const isTopVisible = af === 0 ? lvl === totalFloors : lvl === af;

      // Vertical explode target
      const explodeGap = mode === "explode" ? idx * 3.1 : 0;
      fg.userData.targetY = fg.userData.baseY + explodeGap;
      if (immediate) fg.position.y = fg.userData.targetY;

      if (mode === "cutaway") {
        fg.visible = af === 0 ? true : lvl <= af;
        // Hide ceiling on top visible floor (or all floors in cutaway when viewing single floor) so interior is crystal clear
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
        // full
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
            opacity: 0.16,
            roughness: 0.25,
            depthWrite: false,
          });
        }
        obj.material = obj.userData.xrayMat;
      } else if (obj.userData.origMat) {
        // Restore current slot material if pickable
        if (obj.userData.slot && this.slotMaterials[obj.userData.slot]) {
          obj.material = this.slotMaterials[obj.userData.slot];
        } else {
          obj.material = obj.userData.origMat;
        }
        obj.userData.origMat = null;
      }
    });
  }

  /* ===== Day / Night Lighting ===== */
  applyLighting(mode) {
    this.state.lighting = mode;
    if (!this.scene) return;
    const isNight = mode === "night";
    const bgHex = isNight ? 0x0b101b : 0xeef1f5;
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(bgHex);
    this.groundMesh.material.color.setHex(isNight ? 0x161b26 : 0xdce0e6);

    this.sunLight.intensity = isNight ? 0.28 : 1.85;
    this.sunLight.color.setHex(isNight ? 0x7ba4e8 : 0xfff6e8);
    this.hemiLight.intensity = isNight ? 0.22 : 0.85;
    this.ambientLight.intensity = isNight ? 0.12 : 0.25;
    this.renderer.toneMappingExposure = isNight ? 1.18 : 1.08;

    for (const sMat of this.emissiveStrips) {
      sMat.emissiveIntensity = isNight ? 2.0 : 0.3;
    }
    for (const pt of this.nightLights) {
      pt.intensity = isNight ? 14.0 : 0.0;
    }
  }

  /* ===== Camera Presets & Smooth Transitions ===== */
  getCameraTargetForPreset(preset) {
    const flIdx = Math.max(0, (this.state.activeFloor || 1) - 1);
    const fg = this.floorGroups[Math.min(flIdx, this.floorGroups.length - 1)];
    const baseY = fg ? fg.userData.targetY : 0;
    const isMulti = this.floorGroups.length > 1 && this.state.activeFloor === 0;
    const midY = isMulti ? 5.5 : baseY + 1.4;

    switch (preset) {
      case "bird":
        return { pos: new THREE.Vector3(0, isMulti ? 32 : 24, isMulti ? 18 : 14), target: new THREE.Vector3(0, midY * 0.6, 0) };
      case "iso":
        return { pos: new THREE.Vector3(21, isMulti ? 19 : 14, 21), target: new THREE.Vector3(0, midY, 0) };
      case "entry":
        return { pos: new THREE.Vector3(-4, baseY + 2.1, 13.5), target: new THREE.Vector3(0, baseY + 1.5, -2) };
      case "core":
        return { pos: new THREE.Vector3(6.5, baseY + 3.2, 7.2), target: new THREE.Vector3(-1.5, baseY + 1.0, -1.0) };
      case "detail":
        return { pos: new THREE.Vector3(-2.5, baseY + 1.9, 3.2), target: new THREE.Vector3(-5.2, baseY + 0.9, -1.2) };
      default:
        return { pos: new THREE.Vector3(20, 16, 20), target: new THREE.Vector3(0, midY, 0) };
    }
  }

  moveToPreset(preset, durationMs = 750) {
    if (this.state.walkMode) this.toggleWalkMode(false);
    this.state.cameraPreset = preset;
    if (this.camera && this.controls) {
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
  }

  startOpeningDolly() {
    if (!this.camera || !this.controls) return;
    this.camera.position.set(30, 24, 29);
    this.controls.target.set(0, 4.5, 0);
    this.controls.update();
    this.moveToPreset(this.state.cameraPreset, 1800);
  }

  /* ===== First-Person Walk Mode ===== */
  toggleWalkMode(forceVal = null) {
    const next = forceVal !== null ? forceVal : !this.state.walkMode;
    this.state.walkMode = next;
    $("btnWalkMode")?.classList.toggle("active", next);
    if ($("walkJoystickWrap")) $("walkJoystickWrap").hidden = !next;
    if ($("walkHintBar")) $("walkHintBar").hidden = !next;

    if (!this.camera || !this.controls) return;
    if (next) {
      $("studioCanvasWrap")?.scrollIntoView({ behavior: "smooth", block: "center" });
      this.camAnim = null;
      this.controls.enabled = false;
      const flIdx = Math.max(0, (this.state.activeFloor || 1) - 1);
      const fg = this.floorGroups[Math.min(flIdx, this.floorGroups.length - 1)];
      const eyeY = (fg ? fg.position.y : 0) + 1.75;
      this.camera.position.set(0, eyeY, Math.min(6.2, this.walkBounds.maxZ - 0.8));
      this.walkYaw = 0;
      this.walkPitch = -0.04;
    } else {
      this.controls.enabled = true;
      const forward = new THREE.Vector3(0, 0, -4).applyEuler(new THREE.Euler(this.walkPitch, this.walkYaw, 0, "YXZ"));
      this.controls.target.copy(this.camera.position).add(forward);
    }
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
      if (q) {
        return `${m.name} ${m.category} ${m.colorFamily} ${m.spec}`.toLowerCase().includes(q);
      }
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
      { cam: "bird", text: `【1/5 鸟瞰全局】${plan.title}，套内 ${this.state.area}㎡，动线与功能分区一目了然。` },
      { cam: "iso", text: `【2/5 轴测剖面】当前选用「${cost.styleName}」，支持多层剖切与爆炸视图查看空间垂直关系。` },
      { cam: "entry", text: `【3/5 入口第一印象】入口大堂采用「${wallMat}」墙面，塑造品牌专业形象。` },
      { cam: "core", text: `【4/5 核心功能区】地面铺设「${floorMat}」，兼顾商业高流量耐磨与声学舒适度。` },
      { cam: "detail", text: `【5/5 示例造价测算】当前配置示例单价 ${fmtMoney(cost.unit)}/㎡，预估示例总造价 ${fmtMoney(cost.total)}。` },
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

  /* ===== A/B Comparison ===== */
  renderABCompare() {
    const a = this.state.variantA;
    const b = this.state.variantB;
    const ca = this.calcCost(a);
    const cb = this.calcCost(b);
    const diff = cb.total - ca.total;

    const buildCard = (key, v, c) => `
      <div class="ab-col ${this.state.activeVariant === key ? "active" : ""}">
        <div class="ab-head">
          <strong>${v.label}</strong>
          <span class="badge">${c.styleName}</span>
        </div>
        <div class="ab-price">${fmtMoney(c.total)} <small>示例总价（${fmtMoney(c.unit)}/㎡）</small></div>
        <ul class="ab-list">
          ${c.breakdown.map((x) => `<li><span>${x.label}</span><strong>${x.mat?.name || "-"}</strong></li>`).join("")}
        </ul>
        <button type="button" class="btn btn-primary btn-sm" data-apply-ab="${key}">在 3D 中加载此方案</button>
      </div>`;

    $("abCompareBody").innerHTML =
      buildCard("A", a, ca) +
      buildCard("B", b, cb) +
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

  /* ===== Summary & Sync to Lead Form ===== */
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
        ${cost.breakdown
          .map(
            (b) => `<li><span class="color-dot" style="background:${b.mat?.actualHex || "#ccc"}"></span><span>${b.label}：<strong>${b.mat?.name || "-"}</strong>（${b.mat?.colorFamily || ""}）</span><em>+¥${b.contrib}/㎡ 示例价</em></li>`
          )
          .join("")}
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
        $("copyUrlHint").textContent = "✓ 分享链接已复制到剪贴板，发给团队或客户打开即可还原 3D 方案。";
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
    $("lead-form")?.scrollIntoView({ behavior: "smooth" });
  }

  /* ===== Wizard ===== */
  applyWizard() {
    const industry = $("wizIndustry").value;
    const people = Number($("wizPeople").value) || 40;
    const area = Math.max(40, Math.min(20000, Number($("wizArea").value) || 500));
    const budgetTier = $("wizBudget").value;
    const stylePref = $("wizStyle").value;

    // Recommend plan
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

    // Adjust materials subtly by budget tier
    if (budgetTier === "eco") {
      this.state.mats.floor = industry === "medical" ? "mat-117" : "mat-083";
      this.state.mats.wall = "mat-107";
    } else if (budgetTier === "flagship") {
      this.state.mats.floor = "mat-017";
      this.state.mats.furniture = "mat-020";
    }

    this.state.activeFloor = 0;
    this.state.viewMode = "cutaway";
    if (this.webglOk) {
      this.buildScene();
      this.applyLighting(this.state.lighting);
      this.applyFloorMode(true);
      this.moveToPreset("iso", 900);
    }
    this.renderPlanPills();
    this.renderStyleButtons();
    this.updateCostAndUI();
    $("wizardModal").hidden = true;
    $("studio3d")?.scrollIntoView({ behavior: "smooth" });
  }

  /* ===== Fullscreen ===== */
  toggleFullscreen(forceVal = null) {
    const next = forceVal !== null ? forceVal : !this.state.fullscreen;
    this.state.fullscreen = next;
    const host = $("studio3dHost");
    host.classList.toggle("is-fullscreen", next);
    $("btnFullscreen").textContent = next ? "退出全屏" : "iPad 全屏演示";
    if (next && host.requestFullscreen) {
      host.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setTimeout(() => this.onResize(), 80);
  }

  /* ===== UI Rendering & Events ===== */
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
      .map(
        ([id, st]) =>
          `<button type="button" class="s3d-chip ${id === this.state.styleId ? "active" : ""}" data-s3d-style="${id}">${st.name}</button>`
      )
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
    if ($("stickySpaceName")) $("stickySpaceName").textContent = `${plan.title} · ${cost.styleName}`;
    if ($("stickyTotalPrice")) $("stickyTotalPrice").innerHTML = `${fmtMoney(cost.total)} <small>示例价格</small>`;

    // Multi-floor buttons visibility
    $("floorBtnGroup").hidden = !isMulti;
    document.querySelectorAll("[data-floor-lvl]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.floorLvl) === this.state.activeFloor);
    });
    document.querySelectorAll("[data-view-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.viewMode === this.state.viewMode);
    });
    $("btnLightDay").classList.toggle("active", this.state.lighting === "day");
    $("btnLightNight").classList.toggle("active", this.state.lighting === "night");

    // Slot quick buttons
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
    const wrap = $("studioCanvasWrap");
    wrap.innerHTML = `
      <div class="webgl-fallback">
        <img src="img/spaces/hero-main.webp" alt="商业空间 3D 降级效果示意">
        <div class="webgl-fallback-note">当前设备浏览器暂未开启 WebGL，已自动降级为高清写实图片演示（效果示意），您仍可使用需求向导、材料选配与预约量尺功能。</div>
      </div>`;
  }

  bindUI() {
    $("studioPlanSelect").addEventListener("change", (e) => {
      this.state.planId = e.target.value;
      const p = this.getPlan();
      this.state.area = p.totalArea;
      this.state.activeFloor = 0;
      if (this.webglOk) {
        this.buildScene();
        this.applyLighting(this.state.lighting);
        this.applyFloorMode(true);
        this.moveToPreset("iso", 800);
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
    $("btnLightDay").addEventListener("click", () => {
      this.applyLighting("day");
      this.updateCostAndUI();
    });
    $("btnLightNight").addEventListener("click", () => {
      this.applyLighting("night");
      this.updateCostAndUI();
    });
    $("btnFullscreen").addEventListener("click", () => this.toggleFullscreen());
    $("btnAutoTour").addEventListener("click", () => {
      if (this.state.tourActive) this.stopTour();
      else this.startTour();
    });
    $("btnTourPause").addEventListener("click", () => {
      this.state.tourPaused = !this.state.tourPaused;
      this.runTourStep();
    });
    $("btnTourNext").addEventListener("click", () => {
      this.state.tourIndex += 1;
      this.runTourStep();
    });
    $("btnTourStop").addEventListener("click", () => this.stopTour());

    // Material picker
    $("pickerClose").addEventListener("click", () => ($("studioMatPicker").hidden = true));
    $("pickerSearch").addEventListener("input", (e) => {
      if (this.state.activeSlot) this.renderPickerList(this.state.activeSlot, e.target.value);
    });

    // Wizard
    const openWiz = () => ($("wizardModal").hidden = false);
    $("btnOpenWizard").addEventListener("click", openWiz);
    $("heroOpenWizard")?.addEventListener("click", openWiz);
    $("wizardClose").addEventListener("click", () => ($("wizardModal").hidden = true));
    $("wizardSubmitBtn").addEventListener("click", () => this.applyWizard());

    // A/B Compare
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
    $("btnOpenAB").addEventListener("click", () => {
      this.renderABCompare();
      $("abCompareModal").hidden = false;
    });
    $("abClose").addEventListener("click", () => ($("abCompareModal").hidden = true));

    // Summary & Lead Sync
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
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyVec.x = dx / maxR;
      this.joyVec.y = dy / maxR;
    };
    pad.addEventListener("pointerdown", (e) => {
      joyActive = true;
      pad.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    pad.addEventListener("pointermove", (e) => {
      if (joyActive) updateJoy(e.clientX, e.clientY);
    });
    const resetJoy = () => {
      joyActive = false;
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      knob.style.transform = "translate(0px, 0px)";
    };
    pad.addEventListener("pointerup", resetJoy);
    pad.addEventListener("pointercancel", resetJoy);
  }

  getFps() {
    return this.currentFps;
  }

  /* ===== Main Animation Loop ===== */
  animate() {
    requestAnimationFrame(() => this.animate());
    const now = performance.now();

    // Rolling FPS
    this.fpsFrames.push(now);
    while (this.fpsFrames.length && this.fpsFrames[0] < now - 1000) this.fpsFrames.shift();
    this.currentFps = this.fpsFrames.length;
    if ($("s3dFpsBadge")) $("s3dFpsBadge").textContent = `${this.currentFps} FPS`;

    // Smooth floor explode interpolation
    for (const fg of this.floorGroups) {
      fg.position.y += (fg.userData.targetY - fg.position.y) * 0.12;
    }

    // Smooth camera preset tween
    if (this.camAnim) {
      const t = Math.min(1, (now - this.camAnim.startTime) / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
      if (t >= 1) this.camAnim = null;
    }

    // First-person walk movement + wall collision clamp
    if (this.state.walkMode) {
      const speed = 0.095;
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
      this.camera.rotation.order = "YXZ";
      this.camera.rotation.y = this.walkYaw;
      this.camera.rotation.x = this.walkPitch;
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
