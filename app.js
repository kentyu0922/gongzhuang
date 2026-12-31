(() => {
  "use strict";

  const CFG = window.GZ_CONFIG || {};
  const state = {
    prices: null,
    materials: [],
    plans: [],
    faq: null,
    // Configurator state
    spaceId: "office",
    styleId: "minimal",
    area: 500,
    activeDim: "floor",
    selected: {},
    // Materials filter state
    matQuery: "",
    matCat: "",
    matColor: "",
    matUsage: "",
    matVisibleCount: 24,
    // Floor plan state
    planId: "plan-office-500",
    activeZoneId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    // Theme state
    themeMode: localStorage.getItem("gz_theme") || "auto",
  };

  const $ = (id) => document.getElementById(id);
  const fmtMoney = (n) => "¥" + Math.round(n).toLocaleString("zh-CN");

  /* ===== Theme ===== */
  function applyTheme(mode) {
    state.themeMode = mode;
    const root = document.documentElement;
    if (mode === "light" || mode === "dark") {
      root.setAttribute("data-theme", mode);
      localStorage.setItem("gz_theme", mode);
    } else {
      root.removeAttribute("data-theme");
      localStorage.removeItem("gz_theme");
    }
    const labelMap = { auto: "自动", light: "浅色", dark: "深色" };
    const iconMap = { auto: "◐", light: "☀", dark: "☾" };
    if ($("themeLabel")) $("themeLabel").textContent = labelMap[mode] || "自动";
    if ($("themeIcon")) $("themeIcon").textContent = iconMap[mode] || "◐";
  }

  function initTheme() {
    applyTheme(state.themeMode);
    $("themeToggle").addEventListener("click", () => {
      const order = ["auto", "light", "dark"];
      const next = order[(order.indexOf(state.themeMode) + 1) % order.length];
      applyTheme(next);
    });
  }

  /* ===== Data Bootstrap ===== */
  async function loadAllData() {
    const [pricesRes, matsRes, plansRes, faqRes] = await Promise.all([
      fetch("data/prices.json"),
      fetch("data/materials.json"),
      fetch("data/plans.json"),
      fetch("data/faq.json"),
    ]);
    state.prices = await pricesRes.json();
    const matsJson = await matsRes.json();
    state.materials = matsJson.items || [];
    const plansJson = await plansRes.json();
    state.plans = plansJson.plans || [];
    state.faq = await faqRes.json();
  }

  /* ===== Helpers for Configurator ===== */
  function getSpace() {
    return state.prices.spaces.find((s) => s.id === state.spaceId) || state.prices.spaces[0];
  }
  function getStyle(space) {
    return space.styles.find((st) => st.id === state.styleId) || space.styles[0];
  }
  function getDimOption(dimKey, optId) {
    const dim = state.prices.dimensions.find((d) => d.key === dimKey);
    if (!dim) return null;
    return dim.options.find((o) => o.id === optId) || dim.options[0];
  }

  function calcPricing() {
    const space = getSpace();
    const style = getStyle(space);
    let unit = space.basePricePerSqm + style.deltaPerSqm;
    const chosen = {};
    for (const dim of state.prices.dimensions) {
      const opt = getDimOption(dim.key, state.selected[dim.key]);
      chosen[dim.key] = opt;
      if (opt) unit += opt.deltaPerSqm;
    }
    const total = unit * state.area;
    return { space, style, chosen, unit, total };
  }

  function selectSpace(spaceId, scrollToCfg = false) {
    const space = state.prices.spaces.find((s) => s.id === spaceId);
    if (!space) return;
    state.spaceId = space.id;
    state.area = space.defaultArea;
    const firstStyle = space.styles[0];
    state.styleId = firstStyle.id;
    state.selected = { ...firstStyle.defaults };

    $("cfgAreaInput").min = space.minArea;
    $("cfgAreaInput").max = space.maxArea;
    $("cfgAreaInput").value = space.defaultArea;
    $("cfgAreaRange").min = space.minArea;
    $("cfgAreaRange").max = space.maxArea;
    $("cfgAreaRange").value = space.defaultArea;
    $("cfgMinAreaMark").textContent = space.minArea + "㎡";
    $("cfgMaxAreaMark").textContent = space.maxArea + "㎡";

    renderConfigurator();
    if (scrollToCfg) {
      $("configurator").scrollIntoView({ behavior: "smooth" });
    }
  }

  function selectStyle(styleId) {
    const space = getSpace();
    const style = space.styles.find((st) => st.id === styleId);
    if (!style) return;
    state.styleId = style.id;
    state.selected = { ...style.defaults };
    renderConfigurator();
  }

  /* ===== Render Space Overview ===== */
  function renderSpaceOverview() {
    const grid = $("spaceOverviewGrid");
    grid.innerHTML = state.prices.spaces
      .map(
        (sp) => `
      <button type="button" class="space-card" data-space="${sp.id}">
        <div class="space-card-media">
          <img src="${sp.image}" alt="${sp.name}效果示意" width="640" height="360" loading="lazy">
          <span class="space-card-tag">效果示意</span>
        </div>
        <div class="space-card-body">
          <h3>${sp.name}</h3>
          <p>${sp.tagline}</p>
          <span class="space-card-price">基础示例价 ${fmtMoney(sp.basePricePerSqm)}/㎡ 起 · ${sp.styles.length} 种风格</span>
        </div>
      </button>`
      )
      .join("");
    grid.querySelectorAll(".space-card").forEach((btn) => {
      btn.addEventListener("click", () => selectSpace(btn.dataset.space, true));
    });
  }

  /* ===== Render Configurator ===== */
  function renderConfigurator() {
    const { space, style, chosen, unit, total } = calcPricing();

    // Space pills
    const pills = $("cfgSpacePills");
    pills.innerHTML = state.prices.spaces
      .map(
        (sp) =>
          `<button type="button" role="tab" aria-selected="${sp.id === space.id}" class="pill-btn ${sp.id === space.id ? "active" : ""}" data-space="${sp.id}">${sp.name}</button>`
      )
      .join("");
    pills.querySelectorAll(".pill-btn").forEach((b) => {
      b.addEventListener("click", () => selectSpace(b.dataset.space, false));
    });

    // Stage image & overlays
    const baseImg = $("stageBaseImg");
    if (baseImg.getAttribute("src") !== space.image) {
      baseImg.setAttribute("src", space.image);
      baseImg.setAttribute("alt", `${space.name} · ${style.name}效果示意`);
    }
    $("stageCaption").textContent = `${space.name} · ${style.name} · ${state.area}㎡`;
    $("cfgSpaceTitle").textContent = space.name;

    const ovMap = {
      floor: $("ovFloor"),
      wall: $("ovWall"),
      ceiling: $("ovCeiling"),
      partition: $("ovPartition"),
      lighting: $("ovLighting"),
      furniture: $("ovFurniture"),
    };
    for (const [k, el] of Object.entries(ovMap)) {
      const opt = chosen[k];
      if (opt && el) {
        el.style.backgroundColor = opt.color;
        el.style.opacity = String(opt.opacity ?? 0.35);
      }
    }

    // Prices
    $("cfgUnitPrice").textContent = `${fmtMoney(unit)} / ㎡`;
    $("cfgTotalPrice").textContent = fmtMoney(total);
    $("cfgPriceMeta").textContent = `${state.area} ㎡ · 预计工期 ${space.leadTime}`;
    if (!window.__GZ3D_ACTIVE_PRICE) {
      $("stickySpaceName").textContent = `${space.name} · ${style.name} · ${state.area}㎡`;
      $("stickyTotalPrice").innerHTML = `${fmtMoney(total)} <small>示例价格</small>`;
    }

    // Summary chips
    $("cfgSummaryChips").innerHTML = state.prices.dimensions
      .map((d) => `<span class="summary-chip">${d.label}：<strong>${chosen[d.key]?.name || ""}</strong></span>`)
      .join("");

    // Style cards
    const sGrid = $("cfgStyleGrid");
    sGrid.innerHTML = space.styles
      .map(
        (st) => `
      <button type="button" class="style-card ${st.id === style.id ? "active" : ""}" data-style="${st.id}">
        <strong>${st.name}</strong>
        <span>${st.desc}</span>
        <small>风格增量 +${fmtMoney(st.deltaPerSqm)}/㎡（示例价格）</small>
      </button>`
      )
      .join("");
    sGrid.querySelectorAll(".style-card").forEach((b) => {
      b.addEventListener("click", () => selectStyle(b.dataset.style));
    });

    // Dimension tabs
    const dTabs = $("cfgDimTabs");
    dTabs.innerHTML = state.prices.dimensions
      .map(
        (d) =>
          `<button type="button" role="tab" aria-selected="${d.key === state.activeDim}" class="dim-tab ${d.key === state.activeDim ? "active" : ""}" data-dim="${d.key}">${d.label}</button>`
      )
      .join("");
    dTabs.querySelectorAll(".dim-tab").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeDim = b.dataset.dim;
        renderConfigurator();
      });
    });

    // Swatches for active dimension
    const activeDimObj = state.prices.dimensions.find((d) => d.key === state.activeDim) || state.prices.dimensions[0];
    const swGrid = $("cfgSwatchGrid");
    swGrid.innerHTML = activeDimObj.options
      .map(
        (opt) => `
      <button type="button" class="swatch-card ${state.selected[activeDimObj.key] === opt.id ? "active" : ""}" data-opt="${opt.id}">
        <img src="${opt.thumb}" alt="${opt.name}" width="48" height="48" loading="lazy" class="swatch-thumb">
        <div class="swatch-meta">
          <strong>${opt.name}</strong>
          <small>+${fmtMoney(opt.deltaPerSqm)}/㎡（示例价）</small>
        </div>
      </button>`
      )
      .join("");
    swGrid.querySelectorAll(".swatch-card").forEach((b) => {
      b.addEventListener("click", () => {
        state.selected[activeDimObj.key] = b.dataset.opt;
        renderConfigurator();
      });
    });

    syncFormPlanPreview();
  }

  window.__GZ_SYNC_STICKY = function (label, unit, total, meta) {
    if ($("stickySpaceName")) $("stickySpaceName").textContent = label;
    if ($("stickyTotalPrice")) $("stickyTotalPrice").innerHTML = `${fmtMoney(total)} <small>示例价格</small>`;
    if ($("cfgUnitPrice") && meta?.from3d) $("cfgUnitPrice").textContent = `${fmtMoney(unit)} / ㎡`;
    if ($("cfgTotalPrice") && meta?.from3d) $("cfgTotalPrice").textContent = fmtMoney(total);
    if ($("cfgPriceMeta") && meta?.from3d && meta?.lead) $("cfgPriceMeta").textContent = `${meta.area} ㎡ · 预计工期 ${meta.lead}`;
  };

  function updatePricingOnly() {
    const { space, style, unit, total } = calcPricing();
    $("stageCaption").textContent = `${space.name} · ${style.name} · ${state.area}㎡`;
    $("cfgUnitPrice").textContent = `${fmtMoney(unit)} / ㎡`;
    $("cfgTotalPrice").textContent = fmtMoney(total);
    $("cfgPriceMeta").textContent = `${state.area} ㎡ · 预计工期 ${space.leadTime}`;
    $("stickySpaceName").textContent = `${space.name} · ${style.name} · ${state.area}㎡`;
    $("stickyTotalPrice").innerHTML = `${fmtMoney(total)} <small>示例价格</small>`;
    syncFormPlanPreview();
  }

  function initConfiguratorEvents() {
    const syncArea = (val, clampInput = true) => {
      const sp = getSpace();
      const raw = Number(val);
      if (!raw || Number.isNaN(raw)) return;
      const num = Math.max(sp.minArea, Math.min(sp.maxArea, raw));
      state.area = num;
      if (clampInput) $("cfgAreaInput").value = num;
      $("cfgAreaRange").value = num;
      updatePricingOnly();
    };
    $("cfgAreaRange").addEventListener("input", (e) => syncArea(e.target.value, true));
    $("cfgAreaInput").addEventListener("input", (e) => syncArea(e.target.value, false));
    $("cfgAreaInput").addEventListener("change", (e) => syncArea(e.target.value, true));
    $("btnResetCfg").addEventListener("click", () => selectStyle(state.styleId));
    $("btnSyncToForm").addEventListener("click", () => {
      $("fSpaceType").value = getSpace().name;
      $("fArea").value = state.area;
      syncFormPlanPreview();
      $("lead-form").scrollIntoView({ behavior: "smooth" });
    });
  }

  /* ===== Material Library ===== */
  function populateMaterialFilters() {
    const cats = [...new Set(state.materials.map((m) => m.category))];
    const colors = [...new Set(state.materials.map((m) => m.colorFamily))];
    const usages = [...new Set(state.materials.flatMap((m) => m.usages))];

    $("matTotalCount").textContent = String(state.materials.length);
    $("matCatSelect").innerHTML = `<option value="">全部品类（${cats.length}）</option>` + cats.map((c) => `<option value="${c}">${c}</option>`).join("");
    $("matColorSelect").innerHTML = `<option value="">全部色系（${colors.length}）</option>` + colors.map((c) => `<option value="${c}">${c}</option>`).join("");
    $("matUsageSelect").innerHTML = `<option value="">全部用途（${usages.length}）</option>` + usages.map((u) => `<option value="${u}">${u}</option>`).join("");
  }

  function getFilteredMaterials() {
    const q = state.matQuery.trim().toLowerCase();
    return state.materials.filter((m) => {
      if (state.matCat && m.category !== state.matCat) return false;
      if (state.matColor && m.colorFamily !== state.matColor) return false;
      if (state.matUsage && !m.usages.includes(state.matUsage)) return false;
      if (q) {
        const hay = `${m.name} ${m.category} ${m.colorFamily} ${m.spec} ${m.scenes} ${m.usages.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMaterials() {
    const list = getFilteredMaterials();
    const shown = list.slice(0, state.matVisibleCount);
    $("matMatchCount").textContent = `当前匹配 ${list.length} 种（共 ${state.materials.length} 种），已展示 ${shown.length} 种`;

    const grid = $("materialGrid");
    if (shown.length === 0) {
      grid.innerHTML = `<div class="muted" style="grid-column:1/-1;padding:28px 0;text-align:center;">未找到匹配的材料样板，请尝试放宽筛选条件。</div>`;
    } else {
      grid.innerHTML = shown
        .map(
          (m) => `
        <button type="button" class="mat-card" data-mat="${m.id}">
          <div class="mat-thumb-wrap">
            <img src="${m.thumb}" alt="${m.name}" width="320" height="240" loading="lazy">
            <span class="mat-color-pill"><i style="background:${m.actualHex}"></i>${m.colorFamily}</span>
          </div>
          <div class="mat-body">
            <span class="mat-cat">${m.category} · ${m.usages.join("/")}</span>
            <h3 class="mat-name">${m.name}</h3>
            <div class="mat-spec">${m.spec}</div>
            <div class="mat-price">${fmtMoney(m.pricePerSqm)}/㎡ <small class="muted">示例价格</small></div>
          </div>
        </button>`
        )
        .join("");
      grid.querySelectorAll(".mat-card").forEach((btn) => {
        btn.addEventListener("click", () => openMaterialModal(btn.dataset.mat));
      });
    }

    const wrap = $("matLoadMoreWrap");
    wrap.hidden = shown.length >= list.length;
  }

  function openMaterialModal(matId) {
    const m = state.materials.find((x) => x.id === matId);
    if (!m) return;
    $("matModalImg").src = m.thumb;
    $("matModalImg").alt = m.name;
    $("matModalTitle").textContent = m.name;
    $("matModalTags").innerHTML = `<span class="badge">${m.category}</span>` + m.usages.map((u) => `<span class="badge">${u}</span>`).join("");
    $("matModalColorDot").style.background = m.actualHex;
    $("matModalColorText").textContent = `${m.colorFamily} · 实测均色 ${m.actualHex}`;
    $("matModalSpec").textContent = m.spec;
    $("matModalScenes").textContent = m.scenes;
    $("matModalPrice").textContent = `${fmtMoney(m.pricePerSqm)} / ㎡（示例价格）`;
    $("matModal").hidden = false;
  }

  function initMaterialEvents() {
    $("matSearchInput").addEventListener("input", (e) => {
      state.matQuery = e.target.value;
      state.matVisibleCount = 24;
      renderMaterials();
    });
    $("matCatSelect").addEventListener("change", (e) => {
      state.matCat = e.target.value;
      state.matVisibleCount = 24;
      renderMaterials();
    });
    $("matColorSelect").addEventListener("change", (e) => {
      state.matColor = e.target.value;
      state.matVisibleCount = 24;
      renderMaterials();
    });
    $("matUsageSelect").addEventListener("change", (e) => {
      state.matUsage = e.target.value;
      state.matVisibleCount = 24;
      renderMaterials();
    });
    $("matResetBtn").addEventListener("click", () => {
      state.matQuery = "";
      state.matCat = "";
      state.matColor = "";
      state.matUsage = "";
      state.matVisibleCount = 24;
      $("matSearchInput").value = "";
      $("matCatSelect").value = "";
      $("matColorSelect").value = "";
      $("matUsageSelect").value = "";
      renderMaterials();
    });
    $("matLoadMoreBtn").addEventListener("click", () => {
      state.matVisibleCount += 24;
      renderMaterials();
    });
    $("matShowAllBtn").addEventListener("click", () => {
      state.matVisibleCount = state.materials.length;
      renderMaterials();
    });
    $("matModalClose").addEventListener("click", () => ($("matModal").hidden = true));
    $("matModal").addEventListener("click", (e) => {
      if (e.target === $("matModal")) $("matModal").hidden = true;
    });
  }

  /* ===== Interactive Floor Plans ===== */
  function getActivePlan() {
    return state.plans.find((p) => p.id === state.planId) || state.plans[0];
  }

  function updatePlanTransform() {
    const g = $("planTransformGroup");
    if (g) {
      g.setAttribute("transform", `translate(${state.panX}, ${state.panY}) scale(${state.zoom})`);
    }
    $("planZoomLabel").textContent = Math.round(state.zoom * 100) + "%";
  }

  function selectZone(zoneId) {
    const plan = getActivePlan();
    const zone = plan.zones.find((z) => z.id === zoneId) || plan.zones[0];
    state.activeZoneId = zone.id;

    $("zoneFocusDot").style.background = zone.color;
    $("zoneFocusName").textContent = zone.name;
    $("zoneFocusArea").textContent = `${zone.area} ㎡`;
    $("zoneFocusDesc").textContent = zone.desc;
    $("zoneFocusSpec").textContent = zone.spec;

    document.querySelectorAll(".plan-zone-rect").forEach((el) => {
      el.classList.toggle("active", el.dataset.zone === zone.id);
    });
    document.querySelectorAll("#planLegend button").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.zone === zone.id);
    });
  }

  function renderFloorPlan() {
    const plan = getActivePlan();
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;

    // Tabs
    const tabs = $("planTabs");
    tabs.innerHTML = state.plans
      .map(
        (p) =>
          `<button type="button" role="tab" aria-selected="${p.id === plan.id}" class="pill-btn ${p.id === plan.id ? "active" : ""}" data-plan="${p.id}">${p.title}</button>`
      )
      .join("");
    tabs.querySelectorAll(".pill-btn").forEach((b) => {
      b.addEventListener("click", () => {
        state.planId = b.dataset.plan;
        renderFloorPlan();
      });
    });

    $("planCanvasTitle").textContent = plan.title;
    $("planSpaceBadge").textContent = plan.spaceType;
    $("planCapacity").textContent = plan.capacity;
    $("planSummaryTitle").textContent = plan.title;
    $("planSummaryText").textContent = plan.summary;

    const sumArea = plan.zones.reduce((acc, z) => acc + z.area, 0);
    $("planAreaCheck").textContent = `分区合计：${sumArea}㎡ / 总面积 ${plan.totalArea}㎡`;

    // Build SVG
    const svg = $("planSvg");
    const gridLines = [];
    for (let x = 20; x <= 780; x += 40) gridLines.push(`<line x1="${x}" y1="20" x2="${x}" y2="480" stroke="currentColor" stroke-opacity="0.06" stroke-width="1"/>`);
    for (let y = 20; y <= 480; y += 40) gridLines.push(`<line x1="20" y1="${y}" x2="780" y2="${y}" stroke="currentColor" stroke-opacity="0.06" stroke-width="1"/>`);

    const zonesMarkup = plan.zones
      .map((z) => {
        const [x, y, w, h] = z.rect;
        const cx = x + w / 2;
        const cy = y + h / 2;
        return `
        <g class="plan-zone-group" data-zone="${z.id}">
          <rect class="plan-zone-rect" data-zone="${z.id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="8"
            fill="${z.color}" fill-opacity="0.22" stroke="${z.color}" stroke-width="2" />
          <text x="${cx}" y="${cy - 6}" text-anchor="middle" fill="currentColor" font-size="14" font-weight="600" pointer-events="none">${z.name}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="currentColor" fill-opacity="0.72" font-size="12" pointer-events="none">${z.area} ㎡</text>
        </g>`;
      })
      .join("");

    svg.innerHTML = `
      <g id="planTransformGroup">
        ${gridLines.join("")}
        <rect x="20" y="20" width="760" height="460" rx="12" fill="none" stroke="currentColor" stroke-opacity="0.28" stroke-width="3"/>
        ${zonesMarkup}
        <text x="40" y="492" fill="currentColor" fill-opacity="0.55" font-size="11">▲ 建筑外廓示意 · 单位：㎡（点击任意分区查看详情）</text>
      </g>`;

    svg.querySelectorAll(".plan-zone-rect").forEach((r) => {
      r.addEventListener("click", (e) => {
        e.stopPropagation();
        selectZone(r.dataset.zone);
      });
    });

    // Legend
    const leg = $("planLegend");
    leg.innerHTML = plan.zones
      .map(
        (z) => `
      <li>
        <button type="button" data-zone="${z.id}">
          <span class="zone-dot" style="background:${z.color}"></span>
          <span>${z.name}</span>
          <span class="leg-area">${z.area} ㎡</span>
        </button>
      </li>`
      )
      .join("");
    leg.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => selectZone(b.dataset.zone));
    });

    updatePlanTransform();
    selectZone(plan.zones[0].id);
  }

  function initPlanEvents() {
    const setZoom = (next) => {
      state.zoom = Math.max(0.7, Math.min(2.4, Number(next.toFixed(2))));
      updatePlanTransform();
    };
    $("planZoomIn").addEventListener("click", () => setZoom(state.zoom + 0.2));
    $("planZoomOut").addEventListener("click", () => setZoom(state.zoom - 0.2));
    $("planZoomReset").addEventListener("click", () => {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      updatePlanTransform();
    });

    const stage = $("planSvgStage");
    stage.addEventListener("wheel", (e) => {
      e.preventDefault();
      setZoom(state.zoom + (e.deltaY < 0 ? 0.15 : -0.15));
    }, { passive: false });

    stage.addEventListener("pointerdown", (e) => {
      if (e.target.classList.contains("plan-zone-rect")) return;
      state.dragging = true;
      state.dragStartX = e.clientX - state.panX;
      state.dragStartY = e.clientY - state.panY;
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!state.dragging) return;
      state.panX = e.clientX - state.dragStartX;
      state.panY = e.clientY - state.dragStartY;
      updatePlanTransform();
    });
    stage.addEventListener("pointerup", () => (state.dragging = false));
    stage.addEventListener("pointercancel", () => (state.dragging = false));
  }

  /* ===== Lead Form ===== */
  function buildPlanSummaryText() {
    if (window.__GZ3D_OVERRIDE_SUMMARY) return window.__GZ3D_OVERRIDE_SUMMARY;
    const { space, style, chosen, unit, total } = calcPricing();
    const mats = state.prices.dimensions.map((d) => `${d.label}:${chosen[d.key]?.name || "-"}`).join("；");
    return `空间：${space.name}｜风格：${style.name}｜面积：${state.area}㎡｜示例单价：${fmtMoney(unit)}/㎡｜示例总价：${fmtMoney(total)}｜材料：${mats}`;
  }

  function syncFormPlanPreview() {
    if ($("formPlanPreview")) {
      $("formPlanPreview").textContent = buildPlanSummaryText();
    }
  }

  function initDateSelects() {
    const now = new Date();
    const ySel = $("fYear");
    const mSel = $("fMonth");
    const dSel = $("fDay");
    const curY = now.getFullYear();
    ySel.innerHTML = [curY, curY + 1].map((y) => `<option value="${y}">${y}年</option>`).join("");
    mSel.innerHTML = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((m) => `<option value="${String(m).padStart(2, "0")}">${m}月</option>`)
      .join("");
    const refreshDays = () => {
      const y = Number(ySel.value);
      const m = Number(mSel.value);
      const days = new Date(y, m, 0).getDate();
      const prev = Number(dSel.value) || now.getDate();
      dSel.innerHTML = Array.from({ length: days }, (_, i) => i + 1)
        .map((d) => `<option value="${String(d).padStart(2, "0")}">${d}日</option>`)
        .join("");
      dSel.value = String(Math.min(prev, days)).padStart(2, "0");
    };
    ySel.value = String(curY);
    mSel.value = String(now.getMonth() + 1).padStart(2, "0");
    refreshDays();
    ySel.addEventListener("change", refreshDays);
    mSel.addEventListener("change", refreshDays);
  }

  function initLeadForm() {
    $("fSpaceType").innerHTML = state.prices.spaces.map((s) => `<option value="${s.name}">${s.name}</option>`).join("");
    $("asideDisclaimer").textContent = CFG.priceDisclaimer || "";
    initDateSelects();
    syncFormPlanPreview();

    const form = $("inquiryForm");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      $("errName").textContent = "";
      $("errPhone").textContent = "";
      $("errArea").textContent = "";
      $("formGlobalStatus").textContent = "";

      const name = $("fName").value.trim();
      const phone = $("fPhone").value.trim();
      const company = $("fCompany").value.trim();
      const spaceType = $("fSpaceType").value;
      const area = Number($("fArea").value);
      const budget = $("fBudget").value;
      const desiredDate = `${$("fYear").value}年${$("fMonth").value}月${$("fDay").value}日`;
      const needs = $("fNeeds").value.trim();

      let valid = true;
      if (!name) {
        $("errName").textContent = "请填写您的姓名或称呼";
        valid = false;
      }
      if (!/^1[3-9]\d{9}$/.test(phone)) {
        $("errPhone").textContent = "请输入有效的 11 位中国大陆手机号";
        valid = false;
      }
      if (!area || area < 20 || area > 50000) {
        $("errArea").textContent = "请输入 20 至 50000 之间的面积数值";
        valid = false;
      }
      if (!valid) {
        $("formGlobalStatus").textContent = "请先修正标红的必填项。";
        return;
      }

      const planSummary = buildPlanSummaryText();
      const payload = {
        _subject: CFG.emailSubject || "【筑境工装】新的预约量尺咨询",
        _template: "table",
        _captcha: "false",
        姓名: name,
        手机号: phone,
        公司名称: company || "未填写",
        空间类型: spaceType,
        预计面积: `${area}㎡`,
        预算区间: budget,
        期望量尺日期: desiredDate,
        项目需求: needs || "未填写",
        选配方案详情: planSummary,
        提交时间_北京时间: new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }),
      };

      const btn = $("fSubmitBtn");
      btn.disabled = true;
      btn.textContent = "正在提交…";

      let remoteStatus = "已保存至本地记录";
      try {
        if (CFG.submitUrl) {
          const resp = await fetch(CFG.submitUrl, {
            method: CFG.submitMethod || "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(payload),
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          remoteStatus = "已通过表单接口发送";
        }
        // Save local backup
        const list = JSON.parse(localStorage.getItem("gz_inquiries") || "[]");
        list.unshift(payload);
        localStorage.setItem("gz_inquiries", JSON.stringify(list.slice(0, 20)));

        form.hidden = true;
        $("formSuccessBox").hidden = false;
        $("formSuccessDesc").textContent = `感谢 ${name}，您的量尺预约与选配方案${remoteStatus}。`;
        $("formSuccessSummary").textContent =
          `联系人：${name}（${phone}）\n空间与面积：${spaceType} · ${area}㎡ · 预算 ${budget}\n期望量尺日期：${desiredDate}\n附带选配：${planSummary}`;
        $("formSuccessContact").textContent = CFG.contactNote || "";
      } catch (err) {
        $("formGlobalStatus").textContent = `提交遇到网络波动（${err.message}），请稍后重试或检查接口配置。`;
      } finally {
        btn.disabled = false;
        btn.textContent = "提交预约与选配方案";
      }
    });

    $("btnNewInquiry").addEventListener("click", () => {
      form.hidden = false;
      $("formSuccessBox").hidden = true;
      $("formGlobalStatus").textContent = "";
    });
  }

  /* ===== AI Preset Chat Assistant ===== */
  function appendChatMsg(role, text, withLeadBtn = false) {
    const box = $("chatMessages");
    const div = document.createElement("div");
    div.className = `msg ${role === "user" ? "msg-user" : "msg-bot"}`;
    div.textContent = text;
    if (withLeadBtn) {
      const br = document.createElement("br");
      const a = document.createElement("a");
      a.href = "#lead-form";
      a.className = "msg-cta";
      a.textContent = "前往预约量尺与方案沟通";
      a.addEventListener("click", () => closeChat());
      div.appendChild(br);
      div.appendChild(a);
    }
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  function matchFaq(query) {
    const q = query.trim().toLowerCase();
    let best = null;
    let bestScore = 0;
    for (const item of state.faq.items) {
      let score = 0;
      for (const kw of item.keywords) {
        if (q.includes(kw.toLowerCase())) score += kw.length >= 2 ? 3 : 1;
      }
      if (item.q.toLowerCase().includes(q) && q.length >= 2) score += 4;
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return bestScore >= 2 ? best : null;
  }

  function handleUserQuestion(q) {
    const text = q.trim();
    if (!text) return;
    appendChatMsg("user", text);
    const hit = matchFaq(text);
    if (hit) {
      appendChatMsg("bot", `【${hit.q}】\n${hit.a}`, false);
    } else {
      appendChatMsg("bot", state.faq.fallback, true);
    }
  }

  function openChat() {
    $("chatDrawer").hidden = false;
    $("chatOpenBtn").setAttribute("aria-expanded", "true");
    $("chatInput").focus();
  }
  function closeChat() {
    $("chatDrawer").hidden = true;
    $("chatOpenBtn").setAttribute("aria-expanded", "false");
  }

  function initChat() {
    appendChatMsg("bot", `您好！我是工装在线顾问，内置 ${state.faq.items.length} 条商业空间装修常见问答（工期、报价、消防、环保、物业、洁净室等）。${state.faq.notice}`);
    const qBox = $("chatQuickTopics");
    qBox.innerHTML = state.faq.quickTopics.map((t) => `<button type="button">${t}</button>`).join("");
    qBox.querySelectorAll("button").forEach((b) => {
      b.addEventListener("click", () => handleUserQuestion(b.textContent));
    });

    $("chatOpenBtn").addEventListener("click", () => {
      if ($("chatDrawer").hidden) openChat();
      else closeChat();
    });
    $("chatCloseBtn").addEventListener("click", closeChat);
    $("chatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const val = $("chatInput").value;
      $("chatInput").value = "";
      handleUserQuestion(val);
    });
  }

  /* ===== Init ===== */
  async function main() {
    initTheme();
    try {
      await loadAllData();
      renderSpaceOverview();
      selectSpace("office", false);
      initConfiguratorEvents();

      populateMaterialFilters();
      renderMaterials();
      initMaterialEvents();

      renderFloorPlan();
      initPlanEvents();

      initLeadForm();
      initChat();
    } catch (err) {
      console.error("初始化数据失败:", err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();
