const facets = [
  "元素", "对决标签", "阶段", "奇波类型", "家园工种", "战斗定位", "获得印记", "消耗印记",
  "捕捉地图", "骑乘类型", "种族", "体型", "异色", "特殊", "牧场产物", "击杀掉落",
];
const sorts = new Map([
  ["图鉴编号", null],
  ["工种评分下限", { kind: "labor", key: "min", facet: "家园工种" }],
  ["工种评分上限", { kind: "labor", key: "max", facet: "家园工种" }],
  ["牧场每日期望", { kind: "ranch", key: "expectedPerDay", facet: "牧场产物" }],
  ["骑乘速度下限", { kind: "mount", key: "min", facet: "骑乘类型" }],
  ["骑乘速度上限", { kind: "mount", key: "max", facet: "骑乘类型" }],
]);
const strengthModes = { duel: "奇波对决", coop: "协战" };
const tierOrder = { T0: 0, T1: 1 };
const defaultLayout = () => facets.map(name => ({ name, visible: true }));
const layoutKey = "kibo-selector.filter-layout";
const iconKey = "kibo-selector.icon";
const iconVariants = new Set(["brand", "500609", "500610", "500611"]);
const compareNumber = new Intl.Collator("zh-CN", { numeric: true });
const compareText = new Intl.Collator("zh-CN");
const byId = id => document.getElementById(id);
const motionEase = "cubic-bezier(.22, 1, .36, 1)";
const motionPage = 230;
const motionSwap = 190;
const entrances = new WeakMap();

function enterView(node, { x = 0, y = 0, opacity = .25, duration = motionPage } = {}) {
  entrances.get(node)?.cancel();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  entrances.set(node, node.animate([
    { opacity, transform: `translate3d(${x}px, ${y}px, 0)` },
    { opacity: 1, transform: "translate3d(0, 0, 0)" },
  ], { duration, easing: motionEase }));
}

function openDialog(dialog) {
  if (dialog.open) return;
  const source = document.activeElement?.getBoundingClientRect();
  dialog.showModal();
  if (!source?.width || !source.height || dialog.classList.contains("standalone-map")) return;
  const bounds = dialog.getBoundingClientRect();
  const x = Math.max(0, Math.min(bounds.width, source.left + source.width / 2 - bounds.left));
  const y = Math.max(0, Math.min(bounds.height, source.top + source.height / 2 - bounds.top));
  dialog.style.transformOrigin = `${x}px ${y}px`;
}
const standaloneMap = new URLSearchParams(location.search).get("standalone") === "map";
const selected = new Map();
let rows = [];
let capturePoints = {};
let mapLandmarks = {};
let mapExploration = {};
let mapLabels = {};
let previousFlisPoints = [];
let previousFlisLabels = [];
const flisMapId = "tc-101000";
const landmarkSymbols = {
  photo_spot: "📷", viewpoint: "◇", airship: "⚓", commission: "▤",
  map_mark: "◆", collection_building: "⌂",
};
const explorationSymbols = {
  宝箱: "▣", 每日刷新宝箱: "↻", 乌咪: "✦", 奇波解谜: "◇", 挑战: "⚑",
  星律: "★", 建筑修复: "⚒", 观景点: "◎", 支线任务: "!", 祭坛子机关: "⌘", 头目: "✹", 其他玩法: "◆",
  奇波对决: "⚔", 普通奇波蛋: "⬭", 书籍: "▤", 可星结奇波: "●",
  "采集物·浆果": "●", "采集物·药材": "✚", "采集物·花卉": "✿", "采集物·食材": "✦", "采集物·建材": "◆",
};
let kiboById = new Map();
let evolutionById = new Map();
let ratings = {};
let teams = [];
let options = new Map();
let layout = loadLayout();
let showMore = false;
let descending = false;
let view = "grid";
let layoutDraft = [];
let activeFilter = null;
let currentIcon = "brand";
let queryFrame = 0;
const pageKey = "kibo-selector.page";
const liveKey = "kibo-selector.pets-live";
const petDetailCollapsedKey = "kibo-selector.pet-detail-collapsed";
const petDetailSectionsKey = "kibo-selector.pet-detail-sections";
const petDetailSectionDefs = [
  ["skills", "技能", true],
  ["six", "六维面板", false],
  ["genes", "词条", false],
  ["talents", "天赋", true],
  ["labor", "家园工种", true],
  ["evolution", "进化路线", false],
  ["species", "图鉴资料", false],
];
const pages = ["pets", "catalog", "counter"];
const elementOrder = ["火", "水", "冰", "风", "木", "地", "雷", "光", "暗", "无"];
const sixDimOrder = ["生命", "攻击", "防御", "暴击率", "破韧值", "超限强度"];
const comprehensionRanks = ["F", "E", "D", "C", "B", "A", "S", "SS", "SSS"];
const elementCounter = [
  ["火", ["木", "冰"], ["地", "水"]],
  ["水", ["火", "地"], ["木", "雷"]],
  ["冰", ["木", "雷"], ["火", "风"]],
  ["风", ["地", "冰"], ["木", "雷"]],
  ["木", ["风", "水"], ["火", "冰"]],
  ["地", ["火", "雷"], ["风", "水"]],
  ["雷", ["风", "水"], ["地", "冰"]],
  ["光", ["暗"], []],
  ["暗", ["光"], []],
  ["无", [], []],
];
let page = "pets";
let petPath = "";
let petModified = 0;
let petRows = [];
let petFilters = {};
let petDetailSections = loadPetDetailSections();
let petDetailDefaultCollapsed = loadPetDetailCollapsed();
let petDetailCollapsed = petDetailDefaultCollapsed;
let petBoxes = [];
let selectedPetBox = null;
let petUnique = 0;
let selectedGuid = null;
let petBusy = false;
let petQueryTimer = 0;
let petsLive = false;
let liveTimer = 0;

function el(tag, { cls, text, ...attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function loadLayout() {
  let saved = window.kiboPreviousLayout;
  try {
    saved = JSON.parse(localStorage.getItem(layoutKey)) ?? saved;
  } catch {
    // The previous version's settings remain available if browser storage is unreadable.
  }
  if (!Array.isArray(saved)) return defaultLayout();
  const unique = new Map();
  for (const entry of saved) {
    if (entry && facets.includes(entry.name)) unique.set(entry.name, entry.visible !== false);
  }
  for (const name of facets) {
    if (!unique.has(name)) unique.set(name, true);
  }
  return Array.from(unique, ([name, visible]) => ({ name, visible }));
}

async function applyIcon(variant) {
  if (!iconVariants.has(variant)) throw new Error("未知图标");
  await window.mygo.call("IconSettings.Apply", variant);
  currentIcon = variant;
  byId("brand-icon").src = variant === "brand" ? "./icons/brand.png" : `./data/art/${variant}.png`;
}

async function restoreIcon() {
  try {
    const variant = localStorage.getItem(iconKey);
    if (variant && variant !== currentIcon && iconVariants.has(variant)) await applyIcon(variant);
  } catch (error) {
    console.warn("无法恢复程序图标", error);
  }
}

function setOptions(select, values) {
  select.replaceChildren(...values.map(value => el("option", { value, text: value })));
}

function getTerms() {
  return byId("query").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function matches(row, terms, exclude) {
  if (!terms.every(term => row.search.includes(term))) return false;
  for (const [name, selection] of selected) {
    if (name === exclude) continue;
    const values = row.facets[name];
    const chosen = [...selection.values];
    if (selection.all ? !chosen.every(value => values.includes(value)) : !chosen.some(value => values.includes(value))) {
      return false;
    }
  }
  return true;
}

function score(row, spec, scope) {
  if (!spec) return null;
  if (spec.kind === "mount") {
    if (scope.size && !row.facets[spec.facet].some(value => scope.has(value))) return null;
    return row.mount?.[spec.key] ?? null;
  }
  const values = row[spec.kind].filter(item => !scope.size || scope.has(item.name)).map(item => item[spec.key]);
  return values.length ? Math.max(...values) : null;
}

function strengthOrder(row, mode) {
  const strength = ratings[row.id];
  if (mode === "off" || !strength) return 2;
  if (mode !== "all") return tierOrder[strength[mode]?.tier] ?? 2;
  return Math.min(...Object.keys(strengthModes).map(key => tierOrder[strength[key]?.tier] ?? 2));
}

function renderResults(animate = false) {
  const terms = getTerms();
  const spec = sorts.get(byId("sort").value);
  const explicitScope = byId("scope").value;
  const scope = spec && explicitScope !== "自动" ? new Set([explicitScope]) : selected.get(spec?.facet)?.values ?? new Set();
  const direction = descending ? -1 : 1;
  const mode = byId("strength-sort").value;
  const found = rows.filter(row => matches(row, terms)).map(row => ({
    row, value: score(row, spec, scope), rank: strengthOrder(row, mode),
  }));
  found.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const numberOrder = compareNumber.compare(a.row.number, b.row.number) || compareNumber.compare(a.row.id, b.row.id);
    if (!spec) return direction * numberOrder;
    if (a.value === b.value) return numberOrder;
    if (a.value === null) return 1;
    if (b.value === null) return -1;
    return direction * (a.value - b.value);
  });
  byId("result-count").textContent = `${found.length} / ${rows.length} 只`;
  if (!found.length) {
    byId("results").replaceChildren(el("p", { cls: "empty", text: "没有匹配的奇波，试试放宽筛选条件。" }));
    return;
  }
  const result = view === "grid"
    ? el("div", { cls: "grid" }, found.map(record => renderCard(record, spec)))
    : renderTable(found, spec);
  if (animate === true) result.classList.add("result-arrive");
  byId("results").replaceChildren(result);
}

function elementGroup(row) {
  return el("span", { cls: "element-group" }, row.facets.元素.map(element =>
    el("span", { cls: "element", "data-element": element, text: element })
  ));
}

function artwork(row, { decorative = false, lazy = false } = {}) {
  const image = el("img", {
    src: `./data/art/${row.id}.png`, alt: decorative ? "" : row.name,
    loading: lazy ? "lazy" : "eager", decoding: "async",
  });
  image.addEventListener("error", () => { image.hidden = true; });
  return image;
}

function tierBadge(mode, rating) {
  const label = `${strengthModes[mode]} ${rating.tier}`;
  return el("span", {
    cls: "tier-badge",
    "data-tier": rating.tier,
    text: rating.variant ? `${label} · ${rating.variant}` : label,
    title: rating.scope,
  });
}

function tierBadges(row) {
  const badges = [];
  for (const mode of Object.keys(strengthModes)) {
    const rating = ratings[row.id]?.[mode];
    if (rating) badges.push(tierBadge(mode, rating));
  }
  return badges.length ? el("span", { cls: "tier-badges" }, badges) : null;
}

function renderCard({ row, value }, spec) {
  const badges = tierBadges(row);
  const card = el("button", { type: "button", cls: "card" }, [
    el("span", { cls: "artwork", "data-element": row.facets.元素[0] ?? "" }, [
      el("span", { cls: "art-meta" }, [el("span", { cls: "number", text: `No. ${row.number}` }), elementGroup(row)]),
      artwork(row, { decorative: true, lazy: true }),
    ]),
    el("span", { cls: "card-body" }, [
      el("span", { cls: "card-name" }, [
        el("strong", { text: row.name }), el("span", { cls: "card-stage", text: row.facets.阶段.join(" · ") }),
      ]),
      ...(badges ? [badges] : []),
      el("span", { cls: "tags" }, row.facets.对决标签.map(label => el("span", { cls: "tag", text: label }))),
      el("span", { cls: "card-summary" }, [
        el("span", { text: "家园" }, [el("b", { text: row.facets.家园工种.join(" · ") || "—" })]),
        el("span", { text: spec ? byId("sort").value : "捕捉" }, [
          el("b", { text: spec ? (value ?? "—") : (row.facets.捕捉地图.join(" · ") || "暂无地区") }),
        ]),
      ]),
    ]),
  ]);
  card.addEventListener("click", () => showDetails(row));
  return card;
}

function renderTable(found, spec) {
  const headings = ["编号", "名称", "强度", "元素", "对决标签", "家园工种", "捕捉地图"];
  if (spec) headings.push(byId("sort").value);
  return el("div", { cls: "table-wrap" }, [el("table", {}, [
    el("thead", {}, [el("tr", {}, headings.map(text => el("th", { text, scope: "col" })))]),
    el("tbody", {}, found.map(({ row, value }) => {
      const name = el("button", { type: "button", cls: "table-name" }, [
        artwork(row, { decorative: true, lazy: true }), el("span", { text: row.name }),
      ]);
      name.addEventListener("click", () => showDetails(row));
      const badge = tierBadges(row);
      const cells = [el("td", { text: row.number }), el("td", {}, [name]), el("td", {}, [badge ?? "—"])];
      for (const facet of ["元素", "对决标签", "家园工种", "捕捉地图"]) {
        cells.push(el("td", { text: row.facets[facet].join(" · ") || "—" }));
      }
      if (spec) cells.push(el("td", { text: value ?? "—" }));
      return el("tr", {}, cells);
    })),
  ])]);
}

function renderFilters() {
  const visible = layout.filter(item => item.visible).map(item => item.name);
  const extras = visible.slice(7);
  const buttons = visible.filter((name, index) => index < 7 || showMore || selected.has(name)).map(name => {
    const selection = selected.get(name);
    const values = selection ? [...selection.values].join("、") : "";
    const button = el("button", { type: "button", cls: "filter", "aria-pressed": Boolean(selection) }, [
      el("span", { text: name }),
      ...(selection ? [el("span", { cls: "filter-values", text: values })] : []),
    ]);
    if (selection) button.title = `${name}：${values}`;
    button.addEventListener("click", () => openFilter(name));
    return button;
  });
  if (extras.length) {
    const toggle = el("button", {
      type: "button", cls: "quiet", text: showMore ? "收起筛选" : "更多筛选",
      "aria-expanded": showMore,
    });
    toggle.addEventListener("click", () => {
      showMore = !showMore;
      renderFilters();
      byId("filter-items").querySelector("[aria-expanded]")?.focus();
    });
    buttons.push(toggle);
  }
  if (!visible.length) buttons.push(el("span", { text: "在「配置筛选」中选择显示的项目。" }));
  byId("filter-items").replaceChildren(...buttons);
}

function openFilter(name) {
  const terms = getTerms();
  const counts = new Map();
  for (const row of rows) {
    if (!matches(row, terms, name)) continue;
    for (const value of row.facets[name]) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  activeFilter = { name, values: new Set(selected.get(name)?.values), counts };
  byId("filter-title").textContent = name;
  byId("option-query").value = "";
  byId("all-values").checked = selected.get(name)?.all ?? false;
  renderOptions();
  openDialog(byId("filter-dialog"));
  byId("option-query").focus();
}

function renderOptions() {
  const query = byId("option-query").value.trim().toLowerCase();
  const choices = options.get(activeFilter.name).filter(value => value.toLowerCase().includes(query));
  byId("options").replaceChildren(...choices.map(value => {
    const box = el("input", { type: "checkbox" });
    box.checked = activeFilter.values.has(value);
    box.addEventListener("change", () => {
      if (box.checked) activeFilter.values.add(value);
      else activeFilter.values.delete(value);
    });
    return el("label", { cls: "option-row" }, [
      box, el("span", { text: value }), el("span", { cls: "option-count", text: activeFilter.counts.get(value) ?? 0 }),
    ]);
  }));
  if (!choices.length) byId("options").append(el("p", { cls: "empty", text: "没有匹配选项" }));
}

function renderLayout() {
  byId("layout-items").replaceChildren(...layoutDraft.map((item, index) => {
    const box = el("input", { type: "checkbox" });
    box.checked = item.visible;
    box.addEventListener("change", () => { item.visible = box.checked; });
    const controls = [-1, 1].map(offset => {
      const action = offset < 0 ? "上移" : "下移";
      const button = el("button", { type: "button", cls: "outline", text: offset < 0 ? "↑" : "↓", "aria-label": `${action}${item.name}` });
      button.disabled = index + offset < 0 || index + offset >= layoutDraft.length;
      button.addEventListener("click", () => {
        layoutDraft.splice(index + offset, 0, ...layoutDraft.splice(index, 1));
        renderLayout();
        const replacement = [...byId("layout-items").querySelectorAll("button")]
          .find(control => control.getAttribute("aria-label") === `${action}${item.name}`);
        if (replacement?.disabled) replacement.closest(".layout-row").querySelector("input").focus();
        else replacement?.focus();
      });
      return button;
    });
    return el("div", { cls: "layout-row" }, [el("label", {}, [box, el("span", { text: item.name })]), ...controls]);
  }));
}

function regionScreen(region) {
  const fallback = el("div", { cls: "placeholder", text: "暂无捕捉地区截图" });
  const file = region.screenshot?.file;
  if (typeof file !== "string" || !/^[\w.-]+\.(png|jpe?g|webp)$/i.test(file)) return fallback;
  const image = el("img", {
    cls: "capture-image", src: `./data/capture/${encodeURIComponent(file)}`,
    alt: region.screenshot.caption || `${region.name}捕捉地区截图`,
  });
  image.addEventListener("error", () => image.replaceWith(fallback));
  return image;
}

function externalSource(url) {
  return el("a", { text: "查看来源 ↗", href: url, target: "_blank", rel: "noreferrer" });
}

function strengthSection(row) {
  const hasAny = Object.keys(strengthModes).some(mode => Boolean(ratings[row.id]?.[mode]));
  if (!hasAny) return null;
  const entries = Object.entries(strengthModes).map(([mode, label]) => {
    const rating = ratings[row.id]?.[mode];
    const header = el("div", { cls: "recommendation-heading" }, [
      el("strong", { text: label }), rating ? tierBadge(mode, rating) : el("span", { cls: "muted", text: "暂无" }),
    ]);
    const info = [header];
    if (rating) {
      info.push(
        el("p", { text: rating.note }),
        el("div", { cls: "recommendation-meta" }, [el("span", { text: rating.scope }), externalSource(rating.source)]),
      );
    }
    return el("div", { cls: "recommendation" }, info);
  });
  return el("section", { cls: "detail-section" }, [
    el("h3", { text: "强度" }),
    el("div", { cls: "strength-grid" }, entries),
  ]);
}

function teamsSection(row) {
  const compatible = teams.filter(team => team.slots.some(slot =>
    slot.kibo === row.id || slot.alternatives?.includes(row.id),
  ));
  if (!compatible.length) return null;
  const entries = compatible.map(team => {
    const slots = team.slots.map(slot => {
      const active = slot.kibo === row.id || slot.alternatives?.includes(row.id);
      const name = kiboById.get(slot.kibo)?.name ?? "暂无";
      const alternatives = slot.alternatives?.map(id => kiboById.get(id)?.name).filter(Boolean);
      return el("li", { cls: active ? "team-slot is-current" : "team-slot" }, [
        el("span", { text: slot.character ?? slot.position ?? "暂无" }),
        el("strong", { text: name }),
        ...(alternatives?.length ? [el("small", { text: `可替换：${alternatives.join("、")}` })] : []),
      ]);
    });
    return el("article", { cls: "recommendation" }, [
      el("div", { cls: "recommendation-heading" }, [
        el("h4", { text: team.name }),
        el("span", { cls: "muted", text: strengthModes[team.mode] }),
      ]),
      el("ul", { cls: "team-slots" }, slots),
      el("div", { cls: "recommendation-meta" }, [
        el("span", { text: team.mode === "duel" ? `${team.scope} · 队员为奇波` : team.scope }),
        externalSource(team.source),
      ]),
    ]);
  });
  return el("section", { cls: "detail-section" }, [
    el("h3", { text: "适配队伍" }),
    ...(entries.length ? entries : [el("p", { cls: "placeholder", text: "暂无" })]),
  ]);
}

function captureLocation(region) {
  return region.locations?.length
    ? region.locations.map(location => `${region.name}·${location}`).join("、")
    : region.name;
}

function mapPositionText(point) {
  const [x, y, z] = point.position;
  return y == null ? `X ${Math.round(x)} · Z ${Math.round(z)}` : [x, y, z].map(Math.round).join(", ");
}

function landmarkName(point) {
  return point.type.replace(/·(?:星脉节点|简易节点)$/, "");
}

function mergeFlisLandmarks(wikiLandmarks, gameLandmarks) {
  const navigationPoints = gameLandmarks.filter(p => p.landmark === "teleport" || p.icon);
  const ids = new Set(navigationPoints.map(p => p.id));
  const namedPoints = new Set(navigationPoints
    .filter(p => p.type !== "传送点")
    .map(p => `${p.landmark}/${landmarkName(p)}`));
  return [...navigationPoints, ...wikiLandmarks.filter(p =>
    !ids.has(p.id) && !namedPoints.has(`${p.landmark}/${landmarkName(p)}`))];
}

function showCaptureMap(name, groups, initialMap, initialPoint, worldMap = false) {
  const picker = el("select", { "aria-label": "地图" });
  const search = el("input", { type: "search", placeholder: "搜索奇波名称或编号", "aria-label": "搜索奇波" });
  const matches = el("select", { "aria-label": "匹配的奇波" });
  const status = el("p", { cls: "muted map-search-status", role: "status" });
  let selectedPet = null;
  function setMapOptions(preferredMap) {
    picker.replaceChildren(...Object.entries(groups).map(([key, group]) =>
      el("option", { value: key, text: `${group.name} · ${group.points.length} 处` })));
    if (groups[preferredMap]) picker.value = preferredMap;
  }
  setMapOptions(initialMap);
  const close = el("button", { type: "button", cls: "close", "aria-label": "关闭", text: "×" });
  const fit = el("button", { type: "button", text: "查看全部" });
  const plus = el("button", { type: "button", "aria-label": "放大", text: "+" });
  const minus = el("button", { type: "button", "aria-label": "缩小", text: "−" });
  const list = el("ol", { cls: "map-point-menu", inert: "", "aria-label": "地图点位列表" });
  const listToggle = el("button", { type: "button", "aria-expanded": "false", text: "展开列表" });
  const layersToggle = el("button", { type: "button", "aria-expanded": "false", text: "图层" });
  const layerPanel = el("aside", { cls: "map-layer-panel", inert: "", "aria-label": "地图图层" });
  const areaFilter = el("select", { "aria-label": "探索区域" });
  const layerOptions = el("div", { cls: "map-layer-options" });
  const hideDone = el("input", { type: "checkbox" });
  const supplement = el("input", { type: "checkbox" });
  const supplementOption = el("label", { cls: "map-flis-supplement", hidden: "" }, [
    supplement, el("span", { text: "显示旧版补充点位和地名" }),
  ]);
  const labelMode = el("select", { "aria-label": "地名显示" }, [
    el("option", { value: "auto", text: "自动显示" }),
    el("option", { value: "all", text: "全部显示" }),
    el("option", { value: "off", text: "隐藏" }),
  ]);
  layerPanel.append(areaFilter, el("label", {}, [hideDone, el("span", { text: "隐藏已完成" })]),
    el("label", { cls: "map-label-control" }, [el("span", { text: "地名" }), labelMode]), supplementOption, layerOptions);
  const pointCard = el("aside", { cls: "map-point-card", hidden: "", "aria-live": "polite" });
  const menu = el("div", { cls: "map-context-menu", hidden: "", role: "group", "aria-label": "点位进度" });
  const enabledLayers = new Set(["传送点", "地标", "头目"]);
  let completed = new Set();
  let areaMap;
  let selectedPoint;
  const svg = (tag, attrs = {}) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  };
  const map = svg("svg", { class: "local-capture-map", "aria-label": `${name}点位地图` });
  const layout = el("div", { cls: "local-map-layout map-list-collapsed" }, [map, list, layerPanel, pointCard]);
  const attribution = el("p", { cls: "muted" });
  const dialog = el("dialog", { cls: standaloneMap ? "local-map-dialog standalone-map" : "local-map-dialog",
    "aria-label": `${name}的捕捉点位` }, [
    el("div", { cls: "local-map-tools" }, [picker, ...(worldMap ? [search, matches] : []),
      layersToggle, fit, minus, plus, listToggle, ...(standaloneMap ? [] : [close])]),
    ...(worldMap ? [status] : []),
    layout,
    attribution,
    menu,
  ]);
  let entries = [];
  let view;
  let drag;
  let panFrame = 0;
  let renderedMapId;
  let mapSize;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let detailLayer;
  let detailMapId;
  let labels = [];
  let previousLabelScale;
  let previousLabelGrowth;
  const labelLayer = svg("g", { "pointer-events": "none", "aria-hidden": "true" });
  const visibleMapTiles = new Map();
  function drawMapTiles(unitsPerPixel) {
    if (!detailMapId) return;
    const wanted = new Map();
    if (unitsPerPixel <= 3) {
      const halfWidth = map.clientWidth * unitsPerPixel / 2;
      const halfHeight = map.clientHeight * unitsPerPixel / 2;
      const centerX = view[0] + view[2] / 2;
      const centerY = view[1] + view[3] / 2;
      const tileSize = 2048;
      for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
          const x = column * tileSize;
          const y = row * tileSize;
          if (x + tileSize < centerX - halfWidth || x > centerX + halfWidth ||
              y + tileSize < centerY - halfHeight || y > centerY + halfHeight) continue;
          wanted.set(`${column}-${row}`, { x, y, width: tileSize, height: tileSize });
        }
      }
    }
    for (const [key, tile] of visibleMapTiles) {
      if (wanted.has(key)) continue;
      tile.remove();
      visibleMapTiles.delete(key);
    }
    for (const [key, bounds] of wanted) {
      if (visibleMapTiles.has(key)) continue;
      const tile = svg("image", { ...bounds, href: `./data/maps/detail/${detailMapId}-${key}.webp` });
      detailLayer.append(tile);
      visibleMapTiles.set(key, tile);
    }
  }
  function drawMapLabels(scale, markerGrowth) {
    if (previousLabelScale === scale && previousLabelGrowth === markerGrowth) return;
    previousLabelScale = scale;
    previousLabelGrowth = markerGrowth;
    const mode = labelMode.value;
    labelLayer.style.display = mode === "off" ? "none" : "";
    if (mode === "off") return;

    const occupied = [];
    const order = scale > 4 ? ["anchor", "region", "local"] : ["anchor", "local", "region"];
    for (const kind of order) {
      for (const { label, x, y, width, height, offset, kind: labelKind } of labels) {
        if (labelKind !== kind) continue;
        const centerX = x / scale;
        const displayOffset = offset * markerGrowth;
        const centerY = y / scale + displayOffset;
        const box = [centerX - width / 2, centerY - height / 2,
          centerX + width / 2, centerY + height / 2];
        const overlaps = mode === "auto" && occupied.some(([left, top, right, bottom]) =>
          box[0] < right && box[2] > left && box[1] < bottom && box[3] > top);
        label.style.display = overlaps ? "none" : "";
        if (!overlaps) {
          label.setAttribute("transform", `translate(${x} ${y}) scale(${scale})`);
          if (offset) label.setAttribute("y", displayOffset);
          occupied.push(box);
        }
      }
    }
  }
  const redraw = () => {
    const { clientWidth, clientHeight } = map;
    if (!view || !clientWidth || !clientHeight) return;
    map.setAttribute("viewBox", view.join(" "));
    const unitsPerPixel = Math.max(view[2] / clientWidth, view[3] / clientHeight);
    const overviewScale = mapSize / Math.min(clientWidth, clientHeight);
    const zoom = overviewScale / unitsPerPixel;
    const markerGrowth = Math.min(1.75, Math.max(1, zoom ** 0.4));
    const markerScale = unitsPerPixel * markerGrowth;
    const cellSize = markerScale * 28;
    drawMapTiles(unitsPerPixel);
    drawMapLabels(unitsPerPixel, markerGrowth);
    const occupied = new Set();
    for (const entry of entries) {
      const { marker, x, y, point } = entry;
      if (entry.scale !== markerScale) {
        marker.setAttribute("transform", `translate(${x} ${y}) scale(${markerScale})`);
        entry.scale = markerScale;
      }
      const cell = `${Math.floor((x - view[0]) / cellSize)},${Math.floor((y - view[1]) / cellSize)}`;
      const priority = !point.landmark && !point.layer || point.landmark === "teleport" ||
        point.layer === "头目" || entry === selectedPoint;
      const display = !priority && occupied.has(cell) ? "none" : "";
      if (marker.style.display !== display) marker.style.display = display;
      if (display === "") occupied.add(cell);
    }
  };
  labelMode.addEventListener("change", () => {
    previousLabelScale = undefined;
    redraw();
  });
  function frame(targets) {
    const xs = targets.map(entry => entry.x);
    const ys = targets.map(entry => entry.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const width = Math.max(400, Math.max(...xs) - minX + 320);
    const height = Math.max(400, Math.max(...ys) - minY + 320);
    view = [(minX + Math.max(...xs) - width) / 2, (minY + Math.max(...ys) - height) / 2, width, height];
    redraw();
  }
  function centerPoint(target, animate) {
    cancelAnimationFrame(panFrame);
    const [x, y, width, height] = view;
    const dx = target.x - width / 2 - x;
    const dy = target.y - height / 2 - y;
    if (!animate || reduceMotion.matches || Math.hypot(dx, dy) < 1) {
      view[0] = x + dx;
      view[1] = y + dy;
      redraw();
      return;
    }
    const start = performance.now();
    const step = now => {
      const progress = Math.min(1, (now - start) / 240);
      const eased = 1 - (1 - progress) ** 3;
      view[0] = x + dx * eased;
      view[1] = y + dy * eased;
      redraw();
      if (progress < 1) panFrame = requestAnimationFrame(step);
    };
    redraw();
    panFrame = requestAnimationFrame(step);
  }
  function select(target, center = true, animate = true) {
    selectedPoint = target;
    for (const entry of entries) {
      entry.button.setAttribute("aria-pressed", String(entry === target));
      entry.marker.classList.toggle("selected", entry === target);
    }
    const point = target.point;
    const mapId = groups[picker.value].mapId;
    const routes = mapLandmarks[mapId].points.filter(p => p.landmark === "teleport" && p.type !== "传送点");
    const distance = p => Math.hypot(point.position[0] - p.position[0], point.position[2] - p.position[2]);
    const nearest = routes.reduce((best, p) => !best || distance(p) < distance(best) ? p : best, null);
    const dismiss = el("button", { type: "button", text: "×", "aria-label": "关闭点位详情" });
    dismiss.addEventListener("click", () => { pointCard.hidden = true; });
    const details = el("details", {}, [el("summary", { text: "坐标与刷新" }),
      el("p", { text: mapPositionText(point) }),
      ...(point.appearance ? [el("p", { text: point.appearance })] : [])]);
    pointCard.replaceChildren(el("div", { cls: "map-card-heading" }, [
      el("strong", { text: point.landmark || point.layer ? point.type : `${selectedPet?.name ?? name} · ${target.number} 号点` }), dismiss,
    ]));
    if (nearest && !point.landmark) {
      const dx = point.map[0] - nearest.map[0], dy = point.map[1] - nearest.map[1];
      const direction = (Math.abs(dx) > 30 ? dx > 0 ? "右" : "左" : "") +
        (Math.abs(dy) > 30 ? dy > 0 ? "上" : "下" : "");
      let heightText = "";
      if (point.position[1] != null && nearest.position[1] != null) {
        const height = Math.round(point.position[1] - nearest.position[1]);
        heightText = Math.abs(height) <= 3 ? " · 基本同高度" : ` · ${height > 0 ? "高" : "低"}约 ${Math.abs(height)} 米`;
      }
      pointCard.append(el("p", { text: `${nearest.type} · ${direction || "附近"}约 ${Math.round(distance(nearest))} 米${heightText}` }));
    }
    if (point.appearance?.startsWith("昼 0% / 夜") && !point.appearance.startsWith("昼 0% / 夜 0%")) {
      pointCard.append(el("p", { text: "仅夜间有出现记录" }));
    }
    pointCard.append(details);
    pointCard.hidden = false;
    labelLayer.before(target.marker);
    if (center) centerPoint(target, animate);
    else redraw();
  }
  function availableLayers(mapId) {
    const area = areaFilter.value;
    const includePrevious = mapId === flisMapId && supplement.checked;
    const sources = [...mapLandmarks[mapId].points, ...(mapExploration[mapId] ?? []),
      ...(includePrevious ? previousFlisPoints : [])];
    const buckets = new Map([["头目", []], ["传送点", []], ["地标", []]]);
    for (const layer of Object.keys(explorationSymbols)) buckets.set(layer, []);
    for (const point of sources) {
      if (!point.landmark && area && point.region !== area) continue;
      const layer = point.layer ?? (point.landmark === "teleport" ? "传送点" : "地标");
      buckets.get(layer).push(point);
    }
    return buckets;
  }
  function progressKey(point) {
    return `${groups[picker.value].mapId}/${point.id}`;
  }
  function contextMenu(event, point) {
    event.preventDefault();
    event.stopPropagation();
    menu.replaceChildren(...[true, false].map(done => {
      const button = el("button", { type: "button", text: done ? "已完成" : "未完成" });
      button.addEventListener("click", async () => {
        menu.hidden = true;
        const key = progressKey(point);
        try {
          await window.mygo.call("MapProgress.Set", key, done);
          if (done) completed.add(key);
          else completed.delete(key);
          render(undefined, true);
        } catch (error) {
          status.textContent = "进度保存失败，请重试";
          console.error(error);
        }
      });
      return button;
    }));
    menu.hidden = false;
    const bounds = dialog.getBoundingClientRect();
    menu.style.left = `${Math.max(0, Math.min(event.clientX - bounds.left, bounds.width - menu.offsetWidth))}px`;
    menu.style.top = `${Math.max(0, Math.min(event.clientY - bounds.top, bounds.height - menu.offsetHeight))}px`;
    menu.firstElementChild.focus();
  }
  function render(pointId, keepView = false) {
    menu.hidden = true;
    pointCard.hidden = true;
    selectedPoint = null;
    const key = picker.value;
    const group = groups[key];
    const isFlis = group.mapId === flisMapId;
    supplementOption.hidden = !isFlis;
    attribution.textContent = isFlis
      ? (supplement.checked ? "已显示 BWiki 公测图层和星原档案室补充资料。" : "弗利斯以 BWiki 公测图层为主，传送点和常用地标按公测点位补齐。")
      : "公测候选点，实际出现受刷新和解锁条件影响。底图和地名数据来自 BWiki、星原档案室。";
    const changedMap = renderedMapId && renderedMapId !== group.mapId;
    renderedMapId = group.mapId;
    mapSize = group.mapId === "tc-200000" ? 2048 : 8192;
    const image = svg("image", { href: `./data/maps/${group.mapId}.webp`, width: mapSize, height: mapSize });
    if (detailMapId !== group.mapId || !detailLayer) {
      detailMapId = mapSize === 8192 ? group.mapId : null;
      detailLayer = svg("g", { "pointer-events": "none" });
      visibleMapTiles.clear();
    }
    const placeNames = [...(mapLabels[group.mapId] ?? []), ...(isFlis && supplement.checked ? previousFlisLabels : [])];
    labels = placeNames.map(({ name, map: [x, lat], kind, atNode }) => {
      const fontSize = kind === "region" ? 17 : kind === "anchor" ? 15 : 13;
      const offset = atNode ? -24 : 0;
      const label = svg("text", { class: `map-text-label map-${kind}-label`, "font-size": fontSize, y: offset });
      label.textContent = name;
      return { label, kind, x, y: mapSize - lat, offset, width: name.length * fontSize + 6, height: fontSize + 5 };
    });
    labelLayer.replaceChildren(...labels.map(({ label }) => label));
    previousLabelScale = undefined;
    if (areaMap !== group.mapId) {
      areaMap = group.mapId;
      const areaPoints = [...(mapExploration[group.mapId] ?? []), ...(isFlis ? previousFlisPoints : [])];
      const areas = [...new Set(areaPoints.map(p => p.region).filter(Boolean))];
      areaFilter.replaceChildren(el("option", { value: "", text: "全部探索区域" }),
        ...areas.map(area => el("option", { value: area, text: area })));
    }
    const layers = availableLayers(group.mapId);
    layerOptions.replaceChildren(...Array.from(layers, ([layer, points]) => {
      const checkbox = el("input", { type: "checkbox" });
      checkbox.checked = enabledLayers.has(layer);
      checkbox.disabled = !points.length;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) enabledLayers.add(layer);
        else enabledLayers.delete(layer);
        render(undefined, true);
      });
      const count = points.filter(p => completed.has(progressKey(p))).length;
      return el("label", {}, [checkbox, el("span", { text: layer === "头目" ? "Boss（头目）" : layer }),
        el("small", { text: points[0]?.landmark ? String(points.length) : `${count} / ${points.length}` })]);
    }));
    const candidates = group === mapLandmarks[group.mapId] ? [] : group.points;
    const candidateIds = new Set(candidates.map(p => p.id));
    const visibleLayers = Array.from(layers).flatMap(([layer, points]) => enabledLayers.has(layer) ? points : []);
    const visiblePoints = visibleLayers.filter(p =>
      !candidateIds.has(p.id) && (!hideDone.checked || !completed.has(progressKey(p))));
    entries = [...candidates, ...visiblePoints].map((point, index) => {
      const marker = svg("g", { class: `capture-marker${point.landmark ? ` landmark-${point.landmark}` : ""}` });
      const label = svg("text", { y: 4 });
      label.textContent = point.layer ? explorationSymbols[point.layer] :
        point.landmark ? (landmarkSymbols[point.category] ?? "◆") : index + 1;
      const tooltip = svg("title");
      tooltip.textContent = point.type;
      const boss = point.layer === "头目";
      const icon = point.icon ? `./data/maps/icons/${point.icon}.webp` : null;
      marker.append(tooltip, svg("circle", { r: icon ? 15 : point.landmark ? 9 : 13 }));
      marker.append(icon ? svg("image", { class: "landmark-icon", href: icon,
        x: -16, y: -16, width: 32, height: 32 }) : label);
      if (icon) marker.classList.add("has-landmark-icon");
      const button = el("button", { type: "button", "aria-pressed": "false" }, [
        el("strong", { cls: "map-place-name" }, [
          ...(icon ? [el("img", { src: icon, alt: "" })] : []),
          ...(boss ? [el("span", { cls: "map-boss-symbol", "aria-hidden": "true", text: explorationSymbols.头目 })] : []),
          el("span", { text: point.landmark || point.layer ? point.type : `${index + 1}. ${point.type}` }),
        ]),
        el("small", { text: mapPositionText(point) }),
        ...(point.appearance ? [el("small", { text: point.appearance })] : []),
      ]);
      const entry = { marker, button, point, number: index + 1, x: point.map[0], y: mapSize - point.map[1] };
      if (boss) marker.classList.add("boss-marker");
      if (point.layer) {
        marker.classList.add("exploration-marker");
        marker.addEventListener("contextmenu", event => contextMenu(event, point));
        button.addEventListener("contextmenu", event => contextMenu(event, point));
        if (completed.has(progressKey(point))) {
          marker.classList.add("map-completed");
          button.classList.add("map-completed");
        }
      }
      marker.addEventListener("click", () => select(entry));
      button.addEventListener("click", () => select(entry));
      return entry;
    });
    map.replaceChildren(image, detailLayer, ...entries.filter(entry => entry.point.landmark).map(entry => entry.marker),
      ...entries.filter(entry => !entry.point.landmark && entry.point.layer !== "头目").map(entry => entry.marker),
      ...entries.filter(entry => entry.point.layer === "头目").map(entry => entry.marker), labelLayer);
    list.replaceChildren(...entries.map(entry => el("li", {}, [entry.button])));
    const target = entries.find(entry => entry.point.id === pointId);
    if (keepView && view) redraw();
    else fitMap();
    if (target) select(target, !keepView, false);
    if (changedMap) enterView(map, { opacity: .6, duration: motionSwap });
  }
  function fitMap() {
    cancelAnimationFrame(panFrame);
    const candidates = entries.filter(entry => !entry.point.landmark && !entry.point.layer);
    if (candidates.length) frame(candidates);
    else {
      view = [0, 0, mapSize, mapSize];
      redraw();
    }
  }
  function choosePet(id) {
    selectedPet = kiboById.get(id) ?? null;
    const currentMapId = groups[picker.value]?.mapId;
    const results = capturePoints[id] ?? {};
    groups = selectedPet && Object.keys(results).length ? results : mapLandmarks;
    const nearby = Object.keys(groups).find(key => groups[key].mapId === currentMapId);
    setMapOptions(nearby ?? Object.keys(groups)[0]);
    status.textContent = selectedPet
      ? Object.keys(results).length ? `${selectedPet.name} · ${Object.values(results).reduce((count, group) => count + group.points.length, 0)} 个候选点` : `${selectedPet.name}暂无已收录的野外点位`
      : "在图层中筛选 Boss、传送点和探索标记";
    render();
  }
  function searchPets() {
    const query = search.value.trim().toLowerCase();
    const found = query ? rows.filter(row => row.name.toLowerCase().includes(query) ||
      row.number.toLowerCase() === query.replace(/^no\.\s*/i, "") || row.id === query) : [];
    found.sort((a, b) => Number(b.name === query) - Number(a.name === query));
    matches.replaceChildren(...found.map(row => el("option", { value: row.id, text: row.name })));
    matches.hidden = found.length < 2;
    choosePet(found[0]?.id);
    if (query && !found.length) status.textContent = "没有找到匹配的奇波";
  }
  function zoom(factor, pointer) {
    cancelAnimationFrame(panFrame);
    const [x, y, width, height] = view;
    const next = Math.min(12000, Math.max(125, width * factor));
    const nextHeight = height * next / width;
    const ratioX = pointer ? (pointer.x - x) / width : 0.5;
    const ratioY = pointer ? (pointer.y - y) / height : 0.5;
    view = [x + (width - next) * ratioX, y + (height - nextHeight) * ratioY, next, nextHeight];
    redraw();
  }
  close.addEventListener("click", () => dialog.close());
  layersToggle.addEventListener("click", () => {
    layerPanel.inert = !layerPanel.inert;
    layersToggle.setAttribute("aria-expanded", String(!layerPanel.inert));
  });
  areaFilter.addEventListener("change", () => render(undefined, true));
  hideDone.addEventListener("change", () => render(undefined, true));
  supplement.addEventListener("change", () => render(undefined, true));
  dialog.addEventListener("pointerdown", event => {
    if (!menu.contains(event.target)) menu.hidden = true;
  });
  dialog.addEventListener("cancel", event => {
    if (!menu.hidden) {
      menu.hidden = true;
      event.preventDefault();
    }
  });
  listToggle.addEventListener("click", () => {
    list.inert = !list.inert;
    layout.classList.toggle("map-list-collapsed", list.inert);
    listToggle.setAttribute("aria-expanded", String(!list.inert));
    listToggle.textContent = list.inert ? "展开列表" : "收起列表";
  });
  if (standaloneMap) dialog.addEventListener("cancel", event => event.preventDefault());
  picker.addEventListener("change", () => render());
  fit.addEventListener("click", fitMap);
  search.addEventListener("input", searchPets);
  matches.addEventListener("change", () => choosePet(matches.value));
  plus.addEventListener("click", () => zoom(0.75));
  minus.addEventListener("click", () => zoom(1.33));
  map.addEventListener("wheel", event => {
    event.preventDefault();
    const pointer = map.createSVGPoint();
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    zoom(event.deltaY < 0 ? 0.8 : 1.25, pointer.matrixTransform(map.getScreenCTM().inverse()));
  }, { passive: false });
  map.addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest(".capture-marker")) return;
    cancelAnimationFrame(panFrame);
    map.setPointerCapture(event.pointerId);
    drag = [event.clientX, event.clientY, view[0], view[1]];
  });
  map.addEventListener("pointermove", event => {
    if (!drag) return;
    const units = Math.max(view[2] / map.clientWidth, view[3] / map.clientHeight);
    view[0] = drag[2] - (event.clientX - drag[0]) * units;
    view[1] = drag[3] - (event.clientY - drag[1]) * units;
    redraw();
  });
  map.addEventListener("lostpointercapture", () => { drag = null; });
  const observer = new ResizeObserver(redraw);
  dialog.addEventListener("close", () => {
    cancelAnimationFrame(panFrame);
    entrances.get(map)?.cancel();
    observer.disconnect();
    dialog.remove();
  }, { once: true });
  document.body.append(dialog);
  openDialog(dialog);
  if (worldMap) searchPets();
  else render(initialPoint);
  window.mygo.call("MapProgress.Load").then(ids => {
    completed = new Set(ids ?? []);
    if (dialog.open) render(selectedPoint?.point.id, true);
  }).catch(console.error);
  observer.observe(map);
}

function petCall(method, ...args) {
  return window.mygo.call(`PetLibrary.${method}`, ...args);
}

function hasPetBridge() {
  return typeof window.mygo?.call === "function";
}

function formatPetTime(ms) {
  if (!ms) return "";
  const date = new Date(ms);
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function syncTabIndicator(instant = false) {
  const nav = byId("view-tabs");
  const active = nav.querySelector('[data-view][aria-pressed="true"]');
  let indicator = nav.querySelector(".tab-indicator");
  if (!indicator) {
    indicator = el("span", { cls: "tab-indicator", "aria-hidden": "true" });
    nav.prepend(indicator);
    instant = true;
  }
  if (!active) return;
  if (instant) indicator.classList.add("is-instant");
  indicator.style.width = `${active.offsetWidth}px`;
  indicator.style.height = `${active.offsetHeight}px`;
  indicator.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
  nav.classList.add("has-indicator");
  if (instant) {
    indicator.getBoundingClientRect();
    indicator.classList.remove("is-instant");
  }
}

function setPage(name, focus = false) {
  const previous = page;
  page = pages.includes(name) ? name : "catalog";
  for (const button of byId("view-tabs").querySelectorAll("[data-view]")) {
    const active = button.dataset.view === page;
    button.setAttribute("aria-pressed", String(active));
    if (active && focus) button.focus();
  }
  syncTabIndicator(previous === page);
  byId("view-catalog").hidden = page !== "catalog";
  byId("view-pets").hidden = page !== "pets";
  byId("view-counter").hidden = page !== "counter";
  if (previous !== page) {
    const direction = Math.sign(pages.indexOf(page) - pages.indexOf(previous));
    enterView(byId(`view-${page}`), { x: 16 * direction, opacity: .28, duration: motionPage });
  }
  try {
    localStorage.setItem(pageKey, page);
  } catch {
    // The page still switches without browser storage.
  }
  if (page === "pets") {
    refreshPets({ silent: true });
    if (petsLive && !liveTimer) liveTimer = setInterval(syncPets, 2000);
  } else {
    clearInterval(liveTimer);
    liveTimer = 0;
  }
}

function renderCounter() {
  const rate = text => el("small", { cls: "counter-rate", text });
  const cell = values => values.length
    ? values.map(name => el("span", { cls: "element-pill", "data-element": name, text: name }))
    : [el("span", { cls: "muted", text: "—" })];
  const table = el("table", { cls: "counter-table" }, [
    el("thead", {}, [el("tr", {}, [
      el("th", { scope: "col", text: "攻击属性" }),
      el("th", { scope: "col" }, [el("span", { text: "克制目标 " }), rate("×1.33")]),
      el("th", { scope: "col" }, [el("span", { text: "被目标克制 " }), rate("×0.67")]),
    ])]),
    el("tbody", {}, elementCounter.map(([name, strong, weak]) => el("tr", {}, [
      el("th", { scope: "row" }, [el("span", { cls: "element-pill", "data-element": name, text: name })]),
      el("td", {}, cell(strong)),
      el("td", {}, cell(weak)),
    ]))),
  ]);
  byId("counter-table").replaceChildren(el("div", { cls: "table-wrap" }, [table]));
}

function petArt(pet) {
  const image = el("img", {
    src: `./data/art/${pet.pet_id}.png`, alt: "", loading: "lazy", decoding: "async",
  });
  image.addEventListener("error", () => image.remove());
  return image;
}

function panelValue(panel, attr) {
  if (!panel) return null;
  const value = panel[String(attr)];
  if (value === null || value === undefined) return null;
  // A zeroed export means the mod could not read the panel value; fall back to the 资质.
  return Number(value) === 0 ? null : value;
}

function statText(value) {
  if (value === null || value === undefined) return "—";
  if (typeof value !== "number") return String(value);
  return Number.isInteger(value) ? value.toLocaleString("zh-CN") : String(value);
}

function panelText(name, value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  // 暴击率在导出里是万分位整数（5080 = 50.8%）。
  if (name === "暴击率") return `${Number((number > 100 ? number / 100 : number).toFixed(2))}%`;
  return Math.round(number).toLocaleString("zh-CN");
}

function petSpecialKinds(pet) {
  const star = Boolean(Number(pet.special) & 4);
  return {
    星彩: star,
    异色: Number(pet.color) > 0 || (!star && Boolean(pet.is_color)),
    闪光: Boolean(pet.is_flash),
  };
}

function petFlags(pet) {
  const kinds = petSpecialKinds(pet);
  const flags = [];
  if (kinds.星彩) flags.push("星彩");
  if (kinds.异色) flags.push("异色");
  if (kinds.闪光) flags.push("闪光");
  if (pet.is_special && !kinds.星彩 && !kinds.异色 && !kinds.闪光) flags.push("特殊");
  if (pet.is_lock) flags.push("锁定");
  return flags;
}

function petCrownName(talentId) {
  const id = Number(talentId);
  const names = { 6: "幻彩皇冠", 5: "金色皇冠", 4: "银色皇冠", 3: "铜色皇冠" };
  if (names[id]) return `${names[id]}（${id} 档）`;
  if (id > 0) return `无皇冠（${id} 档）`;
  return "—";
}

function petNotice(title, body, withAction = false) {
  const children = [el("strong", { text: title }), el("p", { text: body })];
  if (withAction) {
    const button = el("button", { type: "button", cls: "primary", text: "选择 pets.json" });
    button.addEventListener("click", choosePets);
    children.push(button);
  }
  return el("div", { cls: "pet-notice" }, children);
}

function updatePetDetailVisibility(available) {
  const toggle = byId("pets-detail-toggle");
  const expanded = available && !petDetailCollapsed;
  toggle.hidden = !available;
  toggle.setAttribute("aria-expanded", String(expanded));
  toggle.textContent = expanded ? "收起详情" : "展开详情";
  byId("pets-detail").hidden = !expanded;
}

function renderPetsEmpty() {
  byId("pets-house-nav").hidden = true;
  byId("pets-count").textContent = "未读取数据";
  byId("pets-source").textContent = "";
  byId("pets-cards").replaceChildren(petNotice(
    "读取你的奇波仓库",
    "选择本地奇波 JSON 文件后，软件会记住路径。文件更新后可点击「刷新」。",
    true,
  ));
  updatePetDetailVisibility(false);
  byId("pets-detail").replaceChildren(el("p", {
    cls: "placeholder", text: "选择 pets.json 后，这里显示等级、总评、小屋槽位与图鉴资料。",
  }));
  setPetBusy(false);
}

async function restorePets() {
  if (!hasPetBridge()) {
    renderPetsEmpty();
    return;
  }
  try {
    const stat = await petCall("Current");
    petPath = stat?.path ?? "";
    if (petPath && stat.exists) {
      await refreshPets();
      return;
    }
    if (petPath) {
      byId("pets-cards").replaceChildren(petNotice(
        "找不到上次的奇波数据",
        `文件已被移动或删除：${petPath}`,
        true,
      ));
      updatePetDetailVisibility(false);
      byId("pets-detail").replaceChildren(el("p", { cls: "placeholder", text: "重新选择 pets.json 后即可继续。" }));
      byId("pets-count").textContent = "未读取数据";
      byId("pets-source").textContent = `上次路径：${petPath}`;
      return;
    }
  } catch (error) {
    console.error("无法读取奇波数据路径", error);
  }
  renderPetsEmpty();
}

function setPetBusy(busy) {
  byId("pets-refresh").disabled = busy || !petPath;
  byId("pets-choose").disabled = busy;
  byId("view-pets").setAttribute("aria-busy", String(busy));
}

async function choosePets() {
  if (!hasPetBridge()) return;
  setPetBusy(true);
  try {
    const chosen = await petCall("Choose");
    if (!chosen) return;
    petPath = chosen;
    petModified = 0;
    await refreshPets();
  } catch (error) {
    console.error("无法选择奇波数据", error);
    byId("pets-cards").replaceChildren(petNotice("无法读取所选文件", String(error?.message ?? error), true));
  } finally {
    setPetBusy(false);
  }
}

function setPetsLive(on, { persist = true } = {}) {
  petsLive = Boolean(on);
  byId("pets-live").setAttribute("aria-pressed", String(petsLive));
  if (persist) {
    try {
      localStorage.setItem(liveKey, petsLive ? "1" : "0");
    } catch {
      // The switch still works without browser storage.
    }
  }
  clearInterval(liveTimer);
  if (petsLive && page === "pets") {
    liveTimer = setInterval(syncPets, 2000);
    syncPets();
  }
}

async function syncPets() {
  if (!petsLive || page !== "pets" || !hasPetBridge() || petBusy) return;
  if (document.visibilityState === "hidden") return;
  try {
    const stat = await petCall("Current");
    if (!stat?.path || !stat.exists) return;
    if (stat.path === petPath && stat.modified === petModified) return;
    petPath = stat.path;
    await refreshPets();
  } catch (error) {
    console.warn("实时同步失败", error);
  }
}

async function refreshPets({ silent = false } = {}) {
  if (!hasPetBridge() || petBusy) return;
  petBusy = true;
  setPetBusy(true);
  try {
    if (silent) {
      const stat = await petCall("Current");
      petPath = stat?.path || petPath;
      if (!petPath) {
        renderPetsEmpty();
        return;
      }
      if (stat.exists && stat.path === petPath && stat.modified === petModified) return;
    }
    const snapshot = await petCall("Load", petPath);
    applyPetSnapshot(snapshot);
    byId("pets-settings-path").textContent = petPath || "未选择数据文件";
  } catch (error) {
    console.error("无法读取奇波数据", error);
    if (petsLive && petRows.length) {
      // The export may be mid-write; keep the last good snapshot and retry next tick.
      return;
    }
    petRows = [];
    byId("pets-filter-open").disabled = true;
    byId("pets-count").textContent = "未读取数据";
    byId("pets-cards").replaceChildren(petNotice("无法读取奇波数据", String(error?.message ?? error), true));
    updatePetDetailVisibility(false);
    byId("pets-detail").replaceChildren(el("p", { cls: "placeholder", text: "重新选择 pets.json 后即可继续。" }));
  } finally {
    petBusy = false;
    setPetBusy(false);
  }
}

function applyPetSnapshot(snapshot) {
  const data = snapshot?.data ?? {};
  petPath = snapshot?.path || petPath;
  petModified = snapshot?.modified ?? 0;
  petBoxes = Array.isArray(data.boxes) ? data.boxes : [];
  const sixNames = data.six_dim_names ?? {};
  const rankNames = data.comprehension_rank_names ?? {};
  const laborNames = data.labor_names ?? {};
  const geneNames = data.gene_names ?? {};
  const talentTable = data.home_talents ?? {};
  const skillTable = data.skill_info ?? {};
  const geneTable = data.gene_desc ?? {};
  const featureTable = data.feature_names ?? {};
  const buildTable = data.build_names ?? {};
  const heroNames = data.hero_names ?? {};
  const catchItemNames = data.catch_item_names ?? {};
  const skillElements = ["无", "火", "风", "地", "木", "冰", "水", "雷", "光", "暗"];
  const sixOrder = name => {
    const index = sixDimOrder.indexOf(name);
    return index < 0 ? 99 : index;
  };
  petRows = (data.pets ?? []).map((pet, index) => {
    const species = kiboById.get(String(pet.pet_id)) ?? null;
    const panel = pet.panel_attrs && typeof pet.panel_attrs === "object" ? pet.panel_attrs : null;
    const six = (pet.comprehension ?? []).map(item => ({
      attr: String(item.attr_id),
      name: sixNames[String(item.attr_id)] ?? `属性 #${item.attr_id}`,
      level: item.level ?? 0,
      init: item.init_level ?? 0,
      value: item.value ?? 0,
      grade: comprehensionGrade(item.level, rankNames),
      panel: panelValue(panel, item.attr_id),
    }));
    if (panel) {
      for (const [attr, value] of Object.entries(panel)) {
        if (six.some(item => item.attr === attr)) continue;
        const safe = Number(value) === 0 ? null : value;
        if (safe !== null) six.push({ attr, name: sixNames[attr] ?? `属性 #${attr}`, level: 0, init: 0, value: null, panel: safe });
      }
    }
    six.sort((a, b) => sixOrder(a.name) - sixOrder(b.name));
    const genes = (pet.genes ?? []).map(gene => {
      const meta = geneTable[String(gene.gene_id)] ?? {};
      return {
        name: geneNames[String(gene.gene_id)] ?? `词条 #${gene.gene_id}`,
        level: gene.gene_lv ?? 0,
        score: meta.score ?? null,
        rarity: meta.rarity ?? null,
      };
    });
    const heroId = snapshot?.heroIds?.[index] || (typeof pet.hero_id === "string" || Number.isSafeInteger(pet.hero_id) ? String(pet.hero_id) : "");
    const heroName = heroNames[heroId]?.name?.trim() || "";
    const catchItemName = catchItemNames[pet.catch_item]?.trim() || "";
    const mutation = pet.mutation_info;
    const mutations = (Array.isArray(mutation) ? mutation : [mutation])
      .filter(record => Number(record?.gene_id) > 0)
      .map(record => ({
        name: geneNames[String(record.gene_id)] ?? `词条 #${record.gene_id}`,
        slot: record.pos,
      }));
    const skills = (pet.skills ?? []).map(skill => {
      const info = skillTable[String(skill.skill_id)] ?? {};
      return {
        name: (info.name ?? "").trim(),
        level: skill.skill_lv ?? 0,
        slot: skill.skill_slot ?? 0,
        element: skillElements[(info.element ?? [])[0] ?? 0] ?? "",
      };
    }).filter(skill => skill.name).sort((a, b) => a.slot - b.slot);
    const feature = featureTable[String(pet.feature_id)]?.name ?? "";
    const gradeName = comprehensionGrade(pet.grade_rank, rankNames);
    const crownName = petCrownName(pet.pet_talent_id);
    const building = buildTable[String(pet.work_build_id)] ?? "";
    const talents = (pet.talent_ids ?? []).filter(id => Number(id) > 0)
      .map(id => resolvePetTalent(id, talentTable[String(id)]));
    const labor = (pet.labor_info ?? []).map(item => {
      const name = laborNames[String(item.laborId)] ?? `工种 #${item.laborId}`;
      return {
        name, grade: item.laborGrade ?? 0,
        satiety: item.satiety_val ?? null,
        range: species?.labor.find(entry => entry.name === name),
      };
    });
    const search = [
      pet.name, pet.pet_id, species?.name, species?.number, `no.${species?.number}`,
      ...(species?.facets.种族 ?? []), pet.box_name,
      ...six.map(item => item.name), ...genes.map(gene => gene.name),
      ...talents.map(talent => talent.name), ...labor.map(item => item.name),
      ...skills.map(skill => skill.name), feature, building,
    ].join(" ").toLowerCase();
    return { pet, species, search, six, genes, heroId, heroName, catchItemName, mutations, talents, labor, skills, feature, gradeName, crownName, building };
  });
  petUnique = new Set(petRows.map(row => row.pet.pet_id)).size;
  if (!petRows.some(row => row.pet.guid === selectedGuid)) selectedGuid = petRows[0]?.pet.guid ?? null;
  const eggs = Number(data.egg_count) || 0;
  byId("pets-count").textContent = `${petRows.length} 只 · ${petUnique} 种${eggs ? ` · 蛋 ${eggs} 枚` : ""}`;
  byId("pets-source").replaceChildren(
    el("span", { text: "数据文件：" }),
    el("code", { cls: "pets-path", text: petPath }),
    ...(petModified ? [el("span", { text: ` · 更新于 ${formatPetTime(petModified)}` })] : []),
    el("span", { text: ` · ${petBoxes.length} 间小屋${data.box_limit ? `（每间上限 ${data.box_limit}）` : ""}` }),
  );
  byId("pets-filter-open").disabled = petRows.length === 0;
  updatePetFilters();
  renderPets();
}

function updatePetFilters() {
  const box = byId("pets-box");
  box.replaceChildren(el("option", { value: "", text: "全部小屋" }),
    ...petBoxes.map(item =>
      el("option", { value: String(item.index), text: `${item.name} · ${item.count}/${item.limit}` })));
  if (selectedPetBox === null || !Array.from(box.options).some(option => option.value === selectedPetBox)) {
    selectedPetBox = petBoxes.length ? String(petBoxes[0].index) : "";
  }
  box.value = selectedPetBox;
}

function selectedPetOptions(id) {
  return Array.from(byId(id).querySelectorAll("input:checked"), input => input.value);
}

function setupPetMultiFilter(id, label, choices) {
  const filter = byId(id);
  const value = el("span", { text: `全部${label}` });
  const summary = el("summary", { cls: "outline", "aria-label": label }, [value]);
  const rows = choices.map(([key, name]) => el("label", { cls: "option-row" }, [
    el("input", { type: "checkbox", value: key }),
    el("span", { text: name }),
  ]));
  const clear = el("button", { type: "button", cls: "quiet", text: "清空选择" });
  const update = () => {
    const selected = selectedPetOptions(id);
    const text = selected.length ? choices.filter(([key]) => selected.includes(key)).map(([, name]) => name).join("、") : `全部${label}`;
    value.textContent = text;
    summary.title = text;
    summary.setAttribute("aria-label", `${label}：${text}`);
    filter.dataset.active = String(selected.length > 0);
    clear.disabled = selected.length === 0;
    renderPets();
  };
  clear.disabled = true;
  clear.addEventListener("click", () => {
    for (const input of filter.querySelectorAll("input:checked")) input.checked = false;
    update();
    summary.focus();
  });
  filter.replaceChildren(summary, el("div", { cls: "pets-multi-options", role: "group", "aria-label": label }, [...rows, clear]));
  filter.addEventListener("change", update);
  document.addEventListener("click", event => {
    if (filter.open && !filter.contains(event.target)) filter.open = false;
  });
  filter.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !filter.open) return;
    event.preventDefault();
    filter.open = false;
    summary.focus();
  });
}

function renderPetHouseNavigation() {
  const index = petBoxes.findIndex(box => String(box.index) === selectedPetBox);
  const house = petBoxes[index];
  byId("pets-house-nav").hidden = !petBoxes.length;
  byId("pets-house-name").textContent = house?.name || (house ? `奇波小屋${house.index}号` : "全部小屋");
  byId("pets-house-position").textContent = house ? `${index + 1} / ${petBoxes.length}` : `${petBoxes.length} 间小屋`;
  const canSwitch = petBoxes.length > 1 || (petBoxes.length === 1 && !house);
  byId("pets-house-prev").disabled = !canSwitch;
  byId("pets-house-next").disabled = !canSwitch;
}

function selectPetBox(value, direction = 0) {
  if (selectedPetBox === value) return;
  const cards = byId("pets-cards");
  const list = cards.parentElement;
  const scrollTop = list.scrollTop;
  selectedPetBox = value;
  byId("pets-box").value = value;
  renderPets();
  if (scrollTop) list.scrollTop = 0;
  enterView(cards, { x: 18 * direction, opacity: .38, duration: motionSwap });
}

function stepPetBox(direction) {
  const count = petBoxes.length;
  if (!count) return;
  const index = petBoxes.findIndex(box => String(box.index) === selectedPetBox);
  const next = index < 0 ? (direction < 0 ? count - 1 : 0) : (index + direction + count) % count;
  selectPetBox(String(petBoxes[next].index), direction);
}

function initPetFilterForm() {
  const form = byId("pets-filter-form");
  form.elements.high.replaceChildren(
    new Option("不限", ""),
    ...Array.from({ length: sixDimOrder.length }, (_, index) => new Option(`至少 ${index + 1} 项`, String(index + 1))),
  );
  const rankChoices = [...comprehensionRanks].reverse();
  byId("pets-rank-filters").replaceChildren(...sixDimOrder.map(name => el("label", {}, [
    document.createTextNode(`${name}最低评级`),
    el("select", { name, "aria-label": `${name}最低评级` }, [
      new Option("不限", ""),
      ...rankChoices.map(rank => new Option(rank === "SSS" ? "SSS" : `${rank} 及以上`, rank)),
    ]),
  ])));
}

function updatePetFilterDependencies() {
  const form = byId("pets-filter-form");
  const hasLabor = Boolean(form.elements.labor.value);
  form.elements.laborScore.disabled = !hasLabor;
  if (!hasLabor) form.elements.laborScore.value = "";
  const hasTalent = Boolean(form.elements.talent.value);
  form.elements.talentLevel.disabled = !hasTalent;
  if (!hasTalent) form.elements.talentLevel.value = "";
}

function readPetFilters(form) {
  const data = new FormData(form);
  const filters = {};
  for (const [key, raw] of data.entries()) {
    if (key === "special" || key === "specialMode") continue;
    const value = String(raw).trim();
    if (value !== "") filters[key] = value;
  }
  const special = data.getAll("special").map(String).filter(Boolean);
  if (special.length) {
    filters.special = special;
    if (data.get("specialMode") === "all") filters.specialMode = "all";
  }
  return filters;
}

function openPetFilters() {
  const form = byId("pets-filter-form");
  const values = {
    labor: petRows.flatMap(row => row.labor.map(item => item.name)),
    talent: petRows.flatMap(row => row.talents.map(item => item.name)),
    mount: rows.flatMap(row => row.facets.骑乘类型 ?? []),
  };
  for (const [name, options] of Object.entries(values)) {
    const available = new Set(options);
    if (petFilters[name]) available.add(petFilters[name]);
    form.elements[name].replaceChildren(new Option("不限", ""),
      ...[...available].sort(compareText.compare).map(value => new Option(value, value)));
  }
  form.reset();
  for (const field of form.elements) {
    if (!field.name) continue;
    if (field.type === "checkbox") field.checked = petFilters.special?.includes(field.value) ?? false;
    else if (petFilters[field.name] != null) field.value = petFilters[field.name];
  }
  updatePetFilterDependencies();
  openDialog(byId("pets-filter-dialog"));
}

function applyPetFilters(filters) {
  petFilters = filters;
  const chips = [];
  const chip = (keys, text) => {
    const button = el("button", { type: "button", cls: "outline", text: `${text} ×`, "aria-label": `移除筛选 ${text}` });
    button.addEventListener("click", () => {
      const remaining = { ...petFilters };
      for (const key of keys) delete remaining[key];
      applyPetFilters(remaining);
      (byId("pets-filter-chips").firstElementChild ?? byId("pets-filter-open")).focus();
    });
    chips.push(button);
  };
  if (filters.high) chip(["high"], `至少 ${filters.high} 项 S+`);
  if (filters.favor) chip(["favor"], `好感 ≥ Lv.${filters.favor}`);
  for (const name of sixDimOrder) {
    if (filters[name]) chip([name], filters[name] === "SSS" ? `${name} SSS` : `${name} ≥ ${filters[name]}`);
  }
  if (filters.labor) chip(["labor", "laborScore"], filters.laborScore ? `${filters.labor} ≥ ${filters.laborScore}` : filters.labor);
  if (filters.talent) chip(["talent", "talentLevel"], filters.talentLevel ? `${filters.talent} ≥ Lv.${filters.talentLevel}` : filters.talent);
  if (filters.mount) chip(["mount"], filters.mount);
  if (filters.speed) chip(["speed"], `骑乘速度 ≥ ${filters.speed}`);
  if (filters.special?.length) chip(["special", "specialMode"], filters.special.join(filters.specialMode === "all" ? " 且 " : " 或 "));
  const host = byId("pets-filter-chips");
  const openButton = byId("pets-filter-open");
  openButton.textContent = chips.length ? `筛选 (${chips.length})` : "筛选";
  openButton.dataset.active = String(chips.length > 0);
  if (chips.length > 1) {
    const clearAll = el("button", { type: "button", cls: "quiet", text: "清空全部" });
    clearAll.addEventListener("click", () => {
      applyPetFilters({});
      openButton.focus();
    });
    chips.push(clearAll);
  }
  host.replaceChildren(...chips);
  host.hidden = chips.length === 0;
  const sort = byId("pets-sort");
  sort.querySelector('[value="labor"]').disabled = !filters.labor;
  if (!filters.labor && sort.value === "labor") sort.value = "box";
  renderPets();
}

function petLaborScore(row, labor) {
  return row.labor.find(item => item.name === labor)?.grade;
}

function matchesPetFilters(row, filters) {
  const { pet, species, six, talents } = row;
  const gradeOrder = comprehensionRanks;
  const hasMinimum = (value, minimum) => !minimum || (value != null && Number(value) >= Number(minimum));
  const sCount = six.filter(item => gradeOrder.indexOf(item.grade) >= gradeOrder.indexOf("S")).length;
  if (!hasMinimum(sCount, filters.high) || !hasMinimum(pet.favor_lv, filters.favor)) return false;
  if (!sixDimOrder.every(name => !filters[name] ||
    gradeOrder.indexOf(six.find(item => item.name === name)?.grade) >= gradeOrder.indexOf(filters[name]))) return false;
  const score = filters.labor ? petLaborScore(row, filters.labor) : null;
  if (filters.labor && (score == null || !hasMinimum(score, filters.laborScore))) return false;
  if (filters.talent && !talents.some(item => item.name === filters.talent && hasMinimum(item.level, filters.talentLevel))) return false;
  if (filters.mount && !species?.facets.骑乘类型.includes(filters.mount)) return false;
  if (!hasMinimum(pet.mount_speed, filters.speed)) return false;
  if (!filters.special?.length) return true;
  const kinds = petSpecialKinds(pet);
  return filters.specialMode === "all"
    ? filters.special.every(kind => kinds[kind])
    : filters.special.some(kind => kinds[kind]);
}

function renderPets() {
  if (!petRows.length) return;
  renderPetHouseNavigation();
  const terms = byId("pets-query").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const elements = selectedPetOptions("pets-element");
  const box = byId("pets-box").value;
  const assignments = selectedPetOptions("pets-assignment");
  const sort = byId("pets-sort").value;
  const found = petRows.filter(row =>
    terms.every(term => row.search.includes(term)) &&
    (!elements.length || elements.some(element => row.species?.facets.元素.includes(element))) &&
    (!box || String(row.pet.box_index) === box) &&
    (!assignments.length || assignments.includes(petAssignment(row)?.kind ?? "unassigned")) &&
    matchesPetFilters(row, petFilters));
  switch (sort) {
    case "grade":
      found.sort((a, b) => b.pet.grade - a.pet.grade || b.pet.lv - a.pet.lv);
      break;
    case "level":
      found.sort((a, b) => b.pet.lv - a.pet.lv || b.pet.grade - a.pet.grade);
      break;
    case "favor":
      found.sort((a, b) => (b.pet.favor_lv ?? -1) - (a.pet.favor_lv ?? -1) ||
        (b.pet.favor_val ?? -1) - (a.pet.favor_val ?? -1));
      break;
    case "speed":
      found.sort((a, b) => (b.pet.mount_speed ?? -1) - (a.pet.mount_speed ?? -1));
      break;
    case "labor":
      found.sort((a, b) => (petLaborScore(b, petFilters.labor) ?? -1) - (petLaborScore(a, petFilters.labor) ?? -1));
      break;
    case "number":
      found.sort((a, b) => compareNumber.compare(a.species?.number ?? "", b.species?.number ?? "") ||
        compareText.compare(a.pet.name, b.pet.name));
      break;
    default:
      found.sort((a, b) => a.pet.box_index - b.pet.box_index || a.pet.box_slot - b.pet.box_slot ||
        compareText.compare(a.pet.name, b.pet.name));
  }
  if (!found.some(row => row.pet.guid === selectedGuid)) selectedGuid = found[0]?.pet.guid ?? null;
  const filtered = Boolean(terms.length || elements.length || assignments.length || Object.keys(petFilters).length);
  const speciesCount = new Set(found.map(row => row.pet.pet_id)).size;
  byId("pets-count").textContent = `${filtered ? "筛选结果共 " : ""}${found.length} 只 · ${speciesCount} 种`;
  const emptyHint = box
    ? "可以切换小屋，或调整搜索和筛选。"
    : "换个关键词，或调整筛选条件。";
  byId("pets-cards").replaceChildren(...(found.length
    ? found.map(renderPetCard)
    : [petNotice("没有符合条件的奇波", emptyHint)]));
  renderPetDetail(found.find(row => row.pet.guid === selectedGuid) ?? null);
}

function comprehensionGrade(level, rankNames) {
  if (comprehensionRanks.includes(level)) return level;
  const name = rankNames[level];
  if (comprehensionRanks.includes(name)) return name;
  const index = Number(level) - 1;
  return Number.isInteger(index) ? comprehensionRanks[index] ?? "" : "";
}

function resolvePetTalent(id, talent) {
  const name = String(talent?.name ?? "").trim();
  if (name && name !== "0") {
    return { name, level: talent.level ?? 0, desc: talent.desc ?? "" };
  }
  if (String(id) === "50010220") {
    return { name: "促进孵化", level: 2, desc: "所有奇波蛋孵化时间-1350秒。" };
  }
  return { name: `天赋 #${id}`, level: 0, desc: "" };
}

function petRanchLabel(role) {
  return { harvest: "牧场采集", product: "牧场产出" }[role] ?? "牧场";
}

function petRanchLocation(pet) {
  return [
    petRanchLabel(pet.ranch_role),
    `区块 ${pet.ranch_block_id}`,
    Number(pet.ranch_slot) > 0 ? `${pet.ranch_slot} 号位` : "",
  ].filter(Boolean).join(" · ");
}

function petAssignment(row) {
  const { pet, building } = row;
  if (Number(pet.ranch_block_id) > 0) {
    return { kind: "ranch", label: petRanchLabel(pet.ranch_role), location: petRanchLocation(pet) };
  }
  if (!pet.work_build_guid && !pet.work_build_id && !pet.in_home_hub) return null;
  if (building?.includes("牧场")) return { kind: "ranch", label: "牧场" };
  return { kind: "home", label: "家园" };
}

function renderPetCard(row) {
  const { pet, species } = row;
  const assignment = petAssignment(row);
  const houseName = pet.box_name?.trim() || (Number(pet.box_index) > 0 ? `奇波小屋${pet.box_index}号` : "");
  const houseLabel = houseName.replace(/^奇波小屋\s*(\d+)\s*号?$/, "$1号");
  const card = el("button", {
    type: "button", cls: "pet-card", "aria-pressed": String(pet.guid === selectedGuid),
    "data-element": species?.facets.元素[0] ?? "",
    title: `${pet.name} · ${pet.box_name || "未放入小屋"}${pet.box_slot ? ` ${pet.box_slot} 号位` : ""}`,
  }, [
    el("span", { cls: "pet-portrait" }, [petArt(pet)]),
    ...(!selectedPetBox && houseLabel ? [el("span", {
      cls: "pet-house-badge", title: houseName, text: houseLabel,
    })] : []),
    ...(assignment ? [el("span", {
      cls: "pet-assignment", "data-assignment": assignment.kind,
      title: assignment.location || row.building || "派驻建筑未知", text: assignment.label,
    })] : []),
    el("span", { cls: "pet-name", text: pet.name }),
    el("span", { cls: "pet-meta", text: `Lv. ${pet.lv} · ${species ? `No. ${species.number}` : `ID ${pet.pet_id}`}` }),
    el("span", { cls: "pet-foot" }, [
      el("b", { cls: "pet-grade" }, [
        ...(row.gradeName ? [el("span", { cls: "pet-letter", "data-grade": row.gradeName, text: row.gradeName })] : []),
        el("span", { text: pet.grade ? pet.grade.toLocaleString("zh-CN") : "—" }),
      ]),
      ...(pet.rank || petFlags(pet).length ? [el("span", { cls: "pet-tags" }, [
        ...(pet.rank ? [el("span", { cls: "pet-rank", "data-rank": String(pet.rank), text: `${pet.rank} 阶` })] : []),
        ...petFlags(pet).map(flag => el("span", { cls: "pet-flag", text: flag })),
      ])] : []),
    ]),
  ]);
  card.addEventListener("click", () => {
    selectedGuid = pet.guid;
    for (const other of byId("pets-cards").querySelectorAll(".pet-card")) {
      other.setAttribute("aria-pressed", String(other === card));
    }
    const changed = byId("pets-detail").dataset.petGuid !== String(pet.guid);
    renderPetDetail(row);
    if (changed && !petDetailCollapsed) enterView(byId("pets-detail"), { y: 6, opacity: .75, duration: motionSwap });
    if (!petDetailCollapsed && matchMedia("(max-width: 790px)").matches) {
      byId("pets-detail").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  return card;
}

function loadPetDetailCollapsed() {
  try {
    const saved = localStorage.getItem(petDetailCollapsedKey);
    if (saved === "0") return false;
    if (saved === "1") return true;
  } catch {
    // Fall back to default collapsed state.
  }
  return true;
}

function defaultPetDetailSections() {
  return Object.fromEntries(petDetailSectionDefs.map(([key, , open]) => [key, open]));
}

function loadPetDetailSections() {
  const defaults = defaultPetDetailSections();
  try {
    const saved = JSON.parse(localStorage.getItem(petDetailSectionsKey) ?? "null");
    if (saved && typeof saved === "object") {
      for (const [key] of petDetailSectionDefs) {
        if (typeof saved[key] === "boolean") defaults[key] = saved[key];
      }
    }
  } catch {
    // Fall back to defaults.
  }
  return defaults;
}

function openPetSettings() {
  const form = byId("pets-settings-form");
  byId("pets-settings-path").textContent = petPath || "未选择数据文件";
  form.elements.namedItem("detailDefault").value = petDetailDefaultCollapsed ? "collapsed" : "expanded";
  const host = byId("pets-settings-sections");
  host.replaceChildren(...petDetailSectionDefs.map(([key, label]) => {
    const checkbox = el("input", { type: "checkbox", name: key });
    checkbox.checked = Boolean(petDetailSections[key]);
    return el("label", { cls: "option-row" }, [checkbox, el("span", { text: label })]);
  }));
  openDialog(byId("pets-settings-dialog"));
}

function animatePetSection(event) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  event.preventDefault();
  const section = event.currentTarget.parentElement;
  const body = section.querySelector(".pet-section-body");
  const currentHeight = section.open ? body.getBoundingClientRect().height : 0;
  const opening = !section.open || section.classList.contains("is-collapsing");
  entrances.get(body)?.cancel();
  section.open = true;
  section.classList.toggle("is-collapsing", !opening);
  const fullHeight = body.getBoundingClientRect().height;
  const animation = body.animate(
    [{ height: `${currentHeight}px`, overflow: "hidden" }, { height: `${opening ? fullHeight : 0}px`, overflow: "hidden" }],
    { duration: motionSwap, easing: motionEase, fill: "both" },
  );
  entrances.set(body, animation);
  animation.finished.then(() => {
    section.open = opening;
    section.classList.remove("is-collapsing");
    animation.cancel();
  }, () => {});
}

function renderPetDetail(row, { resetSections = false } = {}) {
  const host = byId("pets-detail");
  updatePetDetailVisibility(petRows.length > 0);
  if (!row) {
    host.replaceChildren(el("p", { cls: "placeholder", text: "选择一只奇波查看个体资料。" }));
    return;
  }
  const { pet, species } = row;
  host.dataset.petGuid = String(pet.guid);
  const previousSections = resetSections
    ? new Map()
    : new Map(Array.from(host.querySelectorAll("details[data-section]"),
      section => [section.dataset.section, section.open && !section.classList.contains("is-collapsing")]));
  const collapsible = (key, title, content) => {
    const summary = el("summary", { text: title });
    summary.addEventListener("click", animatePetSection);
    return el("details", {
      cls: "pet-section pet-collapsible", "data-section": key,
      ...((previousSections.get(key) ?? Boolean(petDetailSections[key])) ? { open: "" } : {}),
    }, [summary, el("div", { cls: "pet-section-body" }, [el("div", { cls: "pet-section-spacing" }, [content])])]);
  };
  const facets = species?.facets ?? {};
  const subtitle = species
    ? [species.name !== pet.name ? species.name : "", ...(facets.战斗定位 ?? [])].filter(Boolean).join(" · ")
    : "图鉴未收录";
  const info = [
    ["等级", `${pet.lv} / 70`],
    ["总评", pet.grade ? `${row.gradeName ? `${row.gradeName} · ` : ""}${pet.grade.toLocaleString("zh-CN")}` : "—"],
    ["突破阶段", pet.rank ? `${pet.rank} 阶` : "未突破"],
    ["天资皇冠", row.crownName],
    ["小屋", pet.box_name || "未放入小屋"],
    ["槽位", pet.box_slot ? `${pet.box_slot} 号位` : "—"],
    ["锁定", pet.is_lock ? "已锁定" : "否"],
  ];
  if (row.feature) info.push(["特性", row.feature]);
  if (Number.isFinite(pet.favor_lv) || Number.isFinite(pet.favor_val)) {
    info.push(["好感度", [
      Number.isFinite(pet.favor_lv) ? `Lv.${pet.favor_lv}` : "",
      Number.isFinite(pet.favor_val) ? `经验 ${statText(pet.favor_val)}` : "",
    ].filter(Boolean).join(" · ")]);
  }
  if (row.heroId) info.push(["出战角色", row.heroId === "0" ? "未绑定" : row.heroName || "名称未收录"]);
  if (Number(pet.catch_item) > 0) info.push(["捕获星结卡", row.catchItemName || "名称未收录"]);
  if (Number.isFinite(pet.mount_speed)) {
    info.push(["骑乘速度", pet.mount_speed > 0 ? pet.mount_speed.toLocaleString("zh-CN") : "不可骑乘"]);
  } else if (species?.mount) {
    info.push(["骑乘速度", "导出未提供"]);
  }
  if (Number(pet.ranch_block_id) > 0) info.push(["牧场派驻", petRanchLocation(pet)]);
  if (pet.work_build_guid || pet.work_build_id || pet.work_block_id) {
    const place = row.building || `#${pet.work_build_id || "—"}`;
    info.push(["驻扎建筑", row.building ? place : `${place}${pet.work_block_id ? ` · 区块 ${pet.work_block_id}` : ""}`]);
  }
  const speciesInfo = species ? [
    ["阶段", facets.阶段.join(" · ") || "—"],
    ["种族", facets.种族.join(" · ") || "—"],
    ["体型", facets.体型.join(" · ") || "—"],
    ["牧场期望", species.ranch.map(item => `${item.name} ${item.expectedPerDay}/日`).join(" · ") || "—"],
  ] : [];
  const flags = petFlags(pet);
  const actions = el("div", { cls: "pet-actions" });
  if (species) {
    const speciesButton = el("button", { type: "button", cls: "outline", text: "查看物种图鉴" });
    speciesButton.addEventListener("click", () => {
      setPage("catalog");
      showDetails(species);
    });
    actions.append(speciesButton);
  }
  const maps = Object.entries(capturePoints[pet.pet_id] ?? {});
  if (maps.length) {
    const mapButton = el("button", { type: "button", cls: "quiet", text: "查看捕捉点位" });
    mapButton.addEventListener("click", () => {
      showCaptureMap(species?.name ?? pet.name, capturePoints[pet.pet_id], maps[0][0]);
    });
    actions.append(mapButton);
  }
  host.replaceChildren(
    el("header", { cls: "pet-hero", "data-element": facets.元素?.[0] ?? "" }, [
      el("div", { cls: "pet-hero-copy" }, [
        el("span", { cls: "number", text: species ? `No. ${species.number}` : `数据 ID ${pet.pet_id}` }),
        el("h3", { text: pet.name }),
        ...(subtitle ? [el("p", { cls: "muted", text: subtitle })] : []),
        el("div", { cls: "element-group" }, (facets.元素 ?? []).map(name =>
          el("span", { cls: "element", "data-element": name, text: name }))),
      ]),
      el("span", { cls: "pet-hero-art" }, [petArt(pet)]),
    ]),
    ...(flags.length ? [el("div", { cls: "pet-flags" }, flags.map(flag =>
      el("span", { cls: "pet-flag", text: flag })))] : []),
    el("section", { cls: "pet-section" }, [
      el("h4", { text: "个体资料" }),
      el("dl", { cls: "detail-info pet-individual-info" }, info.map(([name, value]) =>
        el("div", {}, [el("dt", { text: name }), el("dd", { text: value })]))),
    ]),
    ...(row.skills.length ? [collapsible("skills", `技能（${row.skills.length}）`,
      el("ul", { cls: "pet-skills" }, row.skills.map(skill => el("li", {}, [
        el("span", { cls: "skill-name", text: skill.name }),
        ...(skill.element ? [el("span", { cls: "element", "data-element": skill.element, text: skill.element })] : []),
        el("small", { text: `Lv.${skill.level}` }),
      ]))),
    )] : []),
    ...(row.six.length ? [collapsible("six", row.six.some(item => item.panel != null) ? "六维面板" : "六维资质",
      el("ul", { cls: "six-grid" }, row.six.map(item => el("li", {}, [
        el("span", { text: item.name }),
        el("b", { cls: "six-value" }, [
          ...(item.grade ? [el("span", { cls: "six-grade", text: item.grade, "data-grade": item.grade, "aria-label": `评级 ${item.grade}` })] : []),
          document.createTextNode(item.panel != null ? panelText(item.name, item.panel) : statText(item.value)),
        ]),
        el("small", {
          text: item.panel != null
            ? `资质 ${statText(item.value)} · Lv.${item.level}`
            : `Lv.${item.level}`,
        }),
      ]))),
    )] : []),
    ...(row.genes.length || row.mutations.length || pet.mutation_times > 0 ? [collapsible("genes", "词条",
      el("div", {}, [
        el("div", { cls: "pet-genes" }, row.genes.map(gene => el("span", {
          cls: "pet-gene",
          text: gene.level ? `${gene.name} Lv.${gene.level}` : gene.name,
          ...(gene.score == null ? {} : { title: `稀有度 ${gene.rarity ?? "—"} · 评分 ${gene.score}` }),
        }))),
        ...(pet.mutation_times > 0 ? [el("p", { cls: "pet-hint", text: `待使用异变次数 ${pet.mutation_times}` })] : []),
        ...row.mutations.map(record => el("p", {
          cls: "pet-hint",
          text: ["待确认异变", Number(record.slot) > 0 ? `${record.slot} 号位` : "", record.name].filter(Boolean).join(" · "),
        })),
      ]),
    )] : []),
    ...(row.talents.length ? [collapsible("talents", "天赋",
      el("ul", { cls: "pet-talents" }, row.talents.map(talent => el("li", {}, [
        el("strong", { text: talent.level ? `${talent.name} Lv.${talent.level}` : talent.name }),
        ...(talent.desc ? [el("small", { text: talent.desc })] : []),
      ]))),
    )] : []),
    ...(row.labor.length ? [collapsible("labor", "家园工种",
      el("ul", { cls: "pet-labor" }, row.labor.map(item => el("li", {}, [
        el("span", { text: item.name }),
        el("b", { text: String(item.grade) }),
        el("small", {
          text: [
            item.range ? `图鉴 ${item.range.min}–${item.range.max}` : "",
            item.satiety != null ? `饱食 ${item.satiety}/100` : "",
          ].filter(Boolean).join(" · "),
        }),
      ]))),
    )] : []),
    ...(species ? [collapsible("evolution", "进化路线", renderEvolutionChain(species.id, { compact: true }))] : []),
    ...(species ? [collapsible("species", "图鉴资料",
      el("dl", { cls: "detail-info" }, speciesInfo.map(([name, value]) =>
        el("div", {}, [el("dt", { text: name }), el("dd", { text: value })]))),
    )] : [el("p", { cls: "pet-hint", text: "图鉴里还没有收录这只奇波，只显示导出文件中的字段。" })]),
    ...(actions.children.length ? [actions] : []),
  );
}

function renderEvolutionChain(speciesId, { compact = false } = {}) {
  const chain = evolutionById.get(String(speciesId));
  if (!chain || chain.length < 2) {
    return el("p", { cls: "pet-hint evo-empty", text: "无进化路线（独立形态）" });
  }
  const items = [];
  chain.forEach((step, index) => {
    const id = String(step.id);
    const target = kiboById.get(id);
    const isCurrent = id === String(speciesId);
    const art = el("img", { src: `./data/art/${id}.png`, alt: "", loading: "lazy", decoding: "async" });
    art.addEventListener("error", () => art.remove());
    const content = [
      art,
      el("strong", { cls: "evo-name", text: target?.name ?? `#${id}` }),
      ...(target?.facets.阶段?.[0] ? [el("small", { cls: "evo-stage", text: target.facets.阶段[0] })] : []),
    ];
    let node;
    if (!isCurrent && target) {
      node = el("button", { type: "button", cls: "evo-node", title: `查看 ${target.name} 图鉴` }, content);
      node.addEventListener("click", () => showDetails(target));
    } else {
      node = el("span", { cls: `evo-node${isCurrent ? " is-current" : ""}`, ...(isCurrent ? { "aria-current": "step" } : {}) }, content);
    }
    items.push(el("li", {}, [node]));
    if (index < chain.length - 1) {
      const condTitle = [step.level ? `Lv.${step.level}` : "", step.material ?? ""].filter(Boolean).join(" · ");
      items.push(el("li", { cls: "evo-arrow", "aria-hidden": "true", ...(condTitle ? { title: condTitle } : {}) }, [
        ...(step.level ? [el("small", { cls: "evo-cond-lv", text: `Lv.${step.level}` })] : []),
        el("span", { cls: "evo-arrow-glyph", text: compact ? "↓" : "→" }),
        ...(step.material ? [el("small", { cls: "evo-cond-mat", text: step.material })] : []),
      ]));
    }
  });
  return el("ol", { cls: `evo-chain${compact ? " evo-chain-compact" : ""}`, "aria-label": "进化路线" }, items);
}

function showDetails(row) {
  const pointGroups = Object.entries(capturePoints[row.id] ?? {}).map(([map, group]) => {
    const visibleCount = 6;
    const pointItems = group.points.map((point, index) => {
      const button = el("button", { type: "button", cls: "capture-point-card" }, [
        el("span", { cls: "capture-point-head" }, [
          el("span", { cls: "capture-point-index", text: String(index + 1) }),
          el("span", { cls: "capture-point-pos", text: mapPositionText(point) }),
        ]),
        ...(["可捕捉奇波", row.name].includes(point.type) ? [] : [el("small", { cls: "muted", text: point.type })]),
        ...(point.appearance ? [el("small", { cls: "muted", text: point.appearance })] : []),
      ]);
      button.addEventListener("click", () => showCaptureMap(row.name, capturePoints[row.id], map, point.id));
      return el("li", {}, [button]);
    });
    const additionalItems = pointItems.slice(visibleCount);
    const listId = `capture-list-${map}`;
    const more = el("button", { type: "button", cls: "quiet capture-more",
      "aria-controls": listId, "aria-expanded": "false", text: `展开其余 ${additionalItems.length} 个点位` });
    for (const item of additionalItems) item.hidden = true;
    more.addEventListener("click", () => {
      const expanded = more.getAttribute("aria-expanded") === "false";
      more.setAttribute("aria-expanded", String(expanded));
      more.textContent = expanded ? "收起点位" : `展开其余 ${additionalItems.length} 个点位`;
      for (const item of additionalItems) item.hidden = !expanded;
    });
    const showAll = el("button", { type: "button", cls: "outline capture-show-all", text: "在地图查看全部" });
    showAll.addEventListener("click", () => showCaptureMap(row.name, capturePoints[row.id], map, null));
    return el("section", { cls: "region" }, [
      el("div", { cls: "region-line" }, [
        el("div", { cls: "capture-region-name" }, [
          el("strong", { text: group.name }),
          el("small", { cls: "muted", text: `${group.points.length} 个点位` }),
        ]),
        showAll,
      ]),
      el("ol", { cls: "capture-point-list", id: listId }, pointItems),
      ...(additionalItems.length ? [more] : []),
    ]);
  });
  const screenRegions = row.captureRegions.filter(region =>
    typeof region.screenshot?.file === "string" && /^[\w.-]+\.(png|jpe?g|webp)$/i.test(region.screenshot.file),
  );
  const regions = screenRegions.map(region => {
    const line = el("div", { cls: "region-line" }, [el("strong", { text: captureLocation(region) })]);
    return el("section", { cls: "region" }, [line, regionScreen(region)]);
  });
  const fields = new Map(facets.map(name => [name, row.facets[name].join(" · ")]));
  if (row.captureRegions.length) fields.set("捕捉地图", row.captureRegions.map(captureLocation).join("、"));
  if (row.captureRegions.length && row.wildLevel) fields.set("野外等级", row.wildLevel);
  if (row.labor.length) fields.set("工种评分", row.labor.map(item => `${item.name} ${item.min}–${item.max}`).join(" · "));
  if (row.ranch.length) fields.set("牧场每日期望", row.ranch.map(item => `${item.name} ${item.expectedPerDay}`).join(" · "));
  if (row.mount) fields.set("骑乘速度", `${row.mount.min}–${row.mount.max}`);
  const strength = strengthSection(row);
  const team = teamsSection(row);
  byId("detail-number").textContent = `图鉴编号 ${row.number}`;
  byId("detail-content").replaceChildren(
    el("header", { cls: "detail-hero", "data-element": row.facets.元素[0] ?? "" }, [
      artwork(row),
      el("div", { cls: "detail-hero-copy" }, [
        el("h2", { id: "detail-title", text: row.name }),
        el("div", { cls: "tags" }, row.facets.对决标签.map(text => el("span", { cls: "tag", text }))),
        elementGroup(row),
      ]),
    ]),
    el("div", { cls: "detail-body" }, [
      el("section", { cls: "detail-section" }, [
        el("h3", { text: "进化路线" }),
        renderEvolutionChain(row.id),
      ]),
      el("section", { cls: "detail-section" }, [
        el("h3", { text: "图鉴资料" }),
        el("dl", { cls: "detail-info detail-catalog-info" }, [...fields].filter(([, value]) => value).map(([name, value]) =>
          el("div", {}, [el("dt", { text: name }), el("dd", { text: value })])
        )),
      ]),
      ...(pointGroups.length ? [el("section", { cls: "detail-section", id: "capture-points" }, [
        el("h3", { text: "捕捉点位" }),
        el("p", { cls: "muted detail-note", text: "公测地图候选点，点击任意点位可在地图中定位。" }),
        ...pointGroups,
      ])] : []),
      ...(strength ? [strength] : []),
      ...(team ? [team] : []),
      ...(regions.length ? [el("section", { cls: "detail-section" }, [
        el("h3", { text: "捕捉地区与截图" }),
        ...regions,
      ])] : []),
      el("p", { cls: "detail-source" }, [
        el("a", { text: "查看来源详情 ↗", href: `https://promilia.wiki/pet/${row.id}`, target: "_blank", rel: "noreferrer" }),
      ]),
    ]),
  );
  openDialog(byId("detail-dialog"));
  byId("detail-content").scrollTop = 0;
}

function updateSort() {
  const spec = sorts.get(byId("sort").value);
  byId("scope").hidden = !spec;
  setOptions(byId("scope"), spec ? ["自动", ...options.get(spec.facet).filter(value => value !== "不可骑乘")] : []);
  renderResults();
}

function updateDirection() {
  byId("direction").textContent = descending ? "↓" : "↑";
  byId("direction").setAttribute("aria-label", descending ? "降序排列" : "升序排列");
}

function updateSearchLabel() {
  const toggle = byId("search-toggle");
  const query = byId("query").value.trim();
  const collapsed = toggle.getAttribute("aria-expanded") === "false";
  byId("search-label").textContent = collapsed && query ? `搜索 · ${query}` : "搜索";
  toggle.dataset.active = Boolean(query);
  toggle.title = query ? `当前搜索：${query}` : "搜索奇波";
}

function setSearchExpanded(expanded, focus = true) {
  const toggle = byId("search-toggle");
  toggle.setAttribute("aria-expanded", expanded);
  if (!expanded && focus) toggle.focus();
  byId("search-panel").inert = !expanded;
  updateSearchLabel();
  if (expanded && focus) byId("query").focus({ preventScroll: true });
}

function bindEvents() {
  for (const button of byId("view-tabs").querySelectorAll("[data-view]")) {
    button.addEventListener("click", () => setPage(button.dataset.view));
  }
  new ResizeObserver(() => syncTabIndicator(true)).observe(byId("view-tabs"));
  byId("pets-query").addEventListener("input", () => {
    clearTimeout(petQueryTimer);
    petQueryTimer = setTimeout(renderPets, 110);
  });
  setupPetMultiFilter("pets-element", "元素", elementOrder.map(name => [name, name]));
  setupPetMultiFilter("pets-assignment", "派驻状态", [["home", "家园"], ["ranch", "牧场"], ["unassigned", "未派驻"]]);
  byId("pets-box").addEventListener("change", event => selectPetBox(event.target.value));
  byId("pets-detail-toggle").addEventListener("click", () => {
    petDetailCollapsed = !petDetailCollapsed;
    updatePetDetailVisibility(petRows.length > 0);
    if (petDetailCollapsed) {
      enterView(byId("pets-cards"), { opacity: .8, duration: motionSwap });
    } else {
      enterView(byId("pets-detail"), { x: 10, opacity: .55, duration: motionSwap });
    }
  });
  byId("pets-house-prev").addEventListener("click", () => stepPetBox(-1));
  byId("pets-house-next").addEventListener("click", () => stepPetBox(1));
  byId("pets-sort").addEventListener("change", renderPets);
  initPetFilterForm();
  const petFilterDialog = byId("pets-filter-dialog");
  const petFilterForm = byId("pets-filter-form");
  byId("pets-filter-open").addEventListener("click", openPetFilters);
  petFilterForm.addEventListener("change", event => {
    if (event.target.name === "labor" || event.target.name === "talent") {
      updatePetFilterDependencies();
    }
  });
  byId("pets-filter-clear").addEventListener("click", () => {
    petFilterForm.reset();
    updatePetFilterDependencies();
  });
  petFilterForm.addEventListener("submit", event => {
    event.preventDefault();
    applyPetFilters(readPetFilters(petFilterForm));
    petFilterDialog.close();
    byId("pets-filter-open").focus();
  });
  byId("pets-live").addEventListener("click", () => setPetsLive(!petsLive));
  byId("pets-refresh").addEventListener("click", () => refreshPets());
  byId("pets-choose").addEventListener("click", choosePets);
  const petSettingsDialog = byId("pets-settings-dialog");
  const petSettingsForm = byId("pets-settings-form");
  byId("pets-settings-open").addEventListener("click", openPetSettings);
  byId("pets-settings-reset").addEventListener("click", () => {
    petSettingsForm.elements.namedItem("detailDefault").value = "collapsed";
    const defaults = defaultPetDetailSections();
    for (const [key] of petDetailSectionDefs) {
      const input = petSettingsForm.elements.namedItem(key);
      if (input) input.checked = defaults[key];
    }
  });
  petSettingsForm.addEventListener("submit", event => {
    event.preventDefault();
    const wasCollapsed = petDetailCollapsed;
    petDetailDefaultCollapsed = petSettingsForm.elements.namedItem("detailDefault").value === "collapsed";
    petDetailCollapsed = petDetailDefaultCollapsed;
    const next = {};
    for (const [key] of petDetailSectionDefs) {
      next[key] = Boolean(petSettingsForm.elements.namedItem(key)?.checked);
    }
    petDetailSections = next;
    try {
      localStorage.setItem(petDetailCollapsedKey, petDetailDefaultCollapsed ? "1" : "0");
      localStorage.setItem(petDetailSectionsKey, JSON.stringify(petDetailSections));
    } catch {
      // Settings still apply for the current session.
    }
    petSettingsDialog.close();
    const current = petRows.find(row => row.pet.guid === selectedGuid) ?? null;
    if (current) renderPetDetail(current, { resetSections: true });
    else updatePetDetailVisibility(petRows.length > 0);
    if (wasCollapsed !== petDetailCollapsed && petRows.length > 0) {
      if (petDetailCollapsed) {
        enterView(byId("pets-cards"), { opacity: .8, duration: motionSwap });
      } else {
        enterView(byId("pets-detail"), { x: 10, opacity: .55, duration: motionSwap });
      }
    }
    byId("pets-settings-open").focus();
  });
  window.addEventListener("focus", () => {
    if (page === "pets" && petPath) refreshPets({ silent: true });
  });
  byId("open-world-map").addEventListener("click", () => showCaptureMap("世界地图", mapLandmarks, null, null, true));
  for (const button of document.querySelectorAll("dialog .close")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }
  const iconDialog = byId("icon-dialog");
  const iconForm = byId("icon-form");
  const iconError = byId("icon-error");
  const saveIcon = byId("save-icon");
  byId("configure-icon").addEventListener("click", () => {
    iconForm.elements.namedItem("variant").value = currentIcon;
    iconError.hidden = true;
    openDialog(iconDialog);
  });
  iconForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (saveIcon.disabled) return;
    const variant = iconForm.elements.namedItem("variant").value;
    saveIcon.disabled = true;
    iconError.hidden = true;
    let applied = false;
    try {
      await applyIcon(variant);
      applied = true;
      localStorage.setItem(iconKey, variant);
      iconDialog.close();
    } catch (error) {
      console.error(error);
      iconError.textContent = applied ? "图标已应用，但本地保存失败。" : "无法应用所选图标，请重试。";
      iconError.hidden = false;
    } finally {
      saveIcon.disabled = false;
    }
  });
  byId("search-toggle").addEventListener("click", () => {
    setSearchExpanded(byId("search-panel").inert);
  });
  byId("query").addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.isComposing) {
      event.preventDefault();
      setSearchExpanded(false);
    }
  });
  byId("query").addEventListener("input", () => {
    updateSearchLabel();
    cancelAnimationFrame(queryFrame);
    queryFrame = requestAnimationFrame(renderResults);
  });
  byId("sort").addEventListener("change", updateSort);
  byId("scope").addEventListener("change", renderResults);
  byId("strength-sort").addEventListener("change", renderResults);
  byId("direction").addEventListener("click", () => {
    descending = !descending;
    updateDirection();
    renderResults();
  });
  for (const name of ["grid", "table"]) {
    byId(`${name}-view`).addEventListener("click", () => {
      if (view === name) return;
      view = name;
      byId("grid-view").setAttribute("aria-pressed", view === "grid");
      byId("table-view").setAttribute("aria-pressed", view === "table");
      renderResults(true);
    });
  }
  byId("reset").addEventListener("click", () => {
    selected.clear();
    byId("query").value = "";
    setSearchExpanded(false, false);
    byId("sort").value = "图鉴编号";
    byId("strength-sort").value = "all";
    descending = false;
    updateDirection();
    renderFilters();
    updateSort();
  });
  byId("filter-form").addEventListener("submit", event => {
    event.preventDefault();
    const { name, values } = activeFilter;
    if (values.size) selected.set(name, { values, all: byId("all-values").checked });
    else selected.delete(name);
    renderFilters();
    renderResults(true);
    byId("filter-dialog").close();
    [...byId("filter-items").querySelectorAll(".filter")].find(button => button.firstChild.textContent === name)?.focus();
  });
  byId("option-query").addEventListener("input", renderOptions);
  byId("clear-options").addEventListener("click", () => {
    activeFilter.values.clear();
    byId("all-values").checked = false;
    renderOptions();
  });
  byId("configure").addEventListener("click", () => {
    byId("config-dialog").querySelector(".dialog-hint").textContent = "勾选要显示的项目，使用箭头调整顺序。";
    layoutDraft = layout.map(item => ({ ...item }));
    renderLayout();
    openDialog(byId("config-dialog"));
  });
  byId("reset-layout").addEventListener("click", () => {
    layoutDraft = defaultLayout();
    renderLayout();
  });
  byId("config-form").addEventListener("submit", event => {
    try {
      localStorage.setItem(layoutKey, JSON.stringify(layoutDraft));
    } catch {
      event.preventDefault();
      byId("config-dialog").querySelector(".dialog-hint").textContent = "无法写入本地配置，请检查应用的存储权限。";
      return;
    }
    layout = layoutDraft;
    for (const item of layout) {
      if (!item.visible) selected.delete(item.name);
    }
    renderFilters();
    renderResults();
  });
}

async function start() {
  if (window.kiboMotion) {
    const motion = window.kiboMotion;
    const style = document.documentElement.style;
    style.setProperty("--snappy-ease", motion.snappy);
    style.setProperty("--snappy-duration", `${motion.snappyDuration}ms`);
    style.setProperty("--gallery-ease", motion.gallery);
    style.setProperty("--gallery-duration", `${motion.galleryDuration}ms`);
  }
  await restoreIcon();
  const [catalog, recommendations, points, landmarks, exploration, labels, flis, evolutions] = await Promise.all(
    ["catalog", "recommendations", "capture-points", "map-landmarks", "map-exploration", "map-labels", "bwiki-flis", "evolutions"].map(async name => {
      const response = await fetch(`./data/${name}.json`);
      if (!response.ok) throw new Error(`无法读取本地资料：${name}`);
      return response.json();
    }),
  );
  byId("version").textContent = catalog.version;
  rows = catalog.items.map(row => ({
    ...row,
    search: [row.name, row.id, row.number, `No.${row.number}`, ...row.facets.种族, ...row.facets.家园工种].join(" ").toLowerCase(),
  }));
  kiboById = new Map(rows.map(row => [row.id, row]));
  evolutionById = new Map();
  for (const chain of evolutions.chains ?? []) {
    for (const node of chain) evolutionById.set(String(node.id), chain);
  }
  const flisLandmarks = mergeFlisLandmarks(flis.landmarks, landmarks[flisMapId].points);
  const flisPointIds = new Set([...flisLandmarks, ...flis.exploration].map(p => p.id));
  previousFlisPoints = [...landmarks[flisMapId].points, ...exploration[flisMapId]]
    .filter(p => !flisPointIds.has(p.id));
  const navigationLabels = flisLandmarks
    .filter(p => p.landmark === "teleport" && p.type !== "传送点")
    .map(p => ({ name: landmarkName(p), map: p.map, kind: "local", atNode: true }));
  const flisLabels = new Map(flis.labels.map(label => [label.name, label]));
  for (const label of navigationLabels) {
    if (flisLabels.get(label.name)?.kind !== "region") flisLabels.set(label.name, label);
  }
  const flisNameSet = new Set(flisLabels.keys());
  previousFlisLabels = labels[flisMapId].filter(label => !flisNameSet.has(label.name));
  landmarks[flisMapId].points = flisLandmarks;
  exploration[flisMapId] = flis.exploration;
  labels[flisMapId] = [...flisLabels.values()];
  for (const id of new Set([...Object.keys(points), ...Object.keys(flis.captures)])) {
    const otherMaps = Object.fromEntries(Object.entries(points[id] ?? {}).filter(([, group]) => group.mapId !== flisMapId));
    points[id] = { ...otherMaps, ...flis.captures[id] };
  }
  capturePoints = points;
  mapLandmarks = landmarks;
  mapExploration = exploration;
  mapLabels = labels;
  if (standaloneMap) {
    document.title = "奇波地图";
    document.querySelector("body > header").hidden = true;
    document.querySelector("body > main").hidden = true;
    showCaptureMap("世界地图", mapLandmarks, null, null, true);
    return;
  }
  ratings = recommendations.ratings;
  teams = recommendations.teams;
  options = new Map(facets.map(name => [
    name, [...new Set(rows.flatMap(row => row.facets[name]))].sort(compareText.compare),
  ]));
  setOptions(byId("sort"), [...sorts.keys()]);
  bindEvents();
  renderFilters();
  updateSort();
  renderCounter();
  let savedPage = "pets";
  try {
    savedPage = localStorage.getItem(pageKey) ?? "pets";
  } catch {
    // Fall back to the default page.
  }
  setPage(savedPage);
  let savedLive = false;
  try {
    savedLive = localStorage.getItem(liveKey) === "1";
  } catch {
    // Off by default.
  }
  setPetsLive(savedLive, { persist: false });
}

start().catch(error => {
  console.error(error);
  byId("result-count").textContent = "";
  byId("results").replaceChildren(el("p", { cls: "empty", text: "无法读取本地奇波图鉴，请重新构建应用。" }));
});
