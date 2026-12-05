// 加工页与仓库页的数据与渲染。
// 两份数据都只读库存存档，不再单独存一份库存：
//   web/data/crafting.json      加工配方（tools/fetch-crafting.ps1 生成）
//   settings.inventoryJsonPath  home.inventory 导出的 data.json（背包在 inventory 字段里）
(() => {
  "use strict";

  const state = {
    loaded: false,
    loading: null,
    crafting: null,
    inventory: null,
    settings: null,
    inventoryError: "",
    inventoryPath: "",
    facility: "all",
    tier: "all",
    query: "",
    storageGroup: "all",
    storageQuery: "",
    craftRendered: false,
    storageRendered: false,
  };

  const $ = (id) => document.getElementById(id);
  const num = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

  // 用途分组：优先用加工数据里的细类，其次退回存档 item_type。
  const TYPE_GROUP = {
    305: "食材", 308: "食材", 314: "食材", 320: "食材", 321: "食材", 322: "食材",
    330: "食材", 355: "食材", 358: "食材", 360: "食材", 402: "食材",
    310: "种子",
    301: "矿产", 303: "矿产",
    300: "半成品", 313: "半成品", 317: "半成品", 350: "半成品", 351: "半成品",
    312: "星结", 410: "星结",
  };
  const CATEGORY_GROUP = {
    料理半成品: "半成品",
    工业半成品: "半成品",
    木材: "半成品",
    皮革和布: "半成品",
    矿石: "矿产",
    料理材料: "食材",
    星结卡材料: "星结",
  };
  const GROUP_ORDER = ["食材", "半成品", "矿产", "星结", "种子", "其他"];

  function fmtDuration(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    if (s < 60) return `${num.format(Math.round(s * 10) / 10)} 秒`;
    const m = Math.floor(s / 60);
    const rest = Math.round(s - m * 60);
    return rest ? `${m} 分 ${rest} 秒` : `${m} 分`;
  }

  async function call(service, ...args) {
    if (!window.mygo || !window.mygo.call) throw new Error("桌面接口不可用");
    return window.mygo.call(service, ...args);
  }

  async function loadSettings() {
    let loaded = null;
    try {
      loaded = await call("SettingsService.Load");
    } catch {}
    if (!loaded) {
      try {
        loaded = JSON.parse(localStorage.getItem("homestead-calc.settings.v2") || "null");
      } catch {}
    }
    state.settings = loaded || {};
    return state.settings;
  }

  async function loadInventory() {
    const path = state.settings && state.settings.inventoryJsonPath;
    if (!path) {
      state.inventoryError = "还没有选择数据文件。在「我的奇波 → 数据文件」里选一次 data.json，烹饪、加工、仓库都会读它。";
      return null;
    }
    try {
      const raw = await call("InventoryService.ReadInventoryJSON", path);
      // 新模组只导出一个 data.json，背包在 inventory 里；旧版 inventory.json 仍是平铺结构。
      state.inventory = unwrapExport(JSON.parse(raw));
      state.inventoryPath = path;
      state.inventoryError = "";
    } catch (error) {
      state.inventoryError = `读数据文件失败：${error && error.message ? error.message : error}`;
      state.inventory = null;
      state.inventoryPath = path;
    }
    return state.inventory;
  }

  // 统一数据文件把背包放在 inventory 字段里，旧文件没有这层包装。
  function unwrapExport(payload) {
    if (!payload || typeof payload !== "object") return payload;
    const inner = payload.inventory;
    if (inner && typeof inner === "object" && !Array.isArray(inner)) return inner;
    return payload;
  }

  function inventoryRows() {
    const bag = state.inventory && Array.isArray(state.inventory.items) ? state.inventory.items : [];
    const seeds = state.inventory && Array.isArray(state.inventory.seed_warehouse) ? state.inventory.seed_warehouse : [];
    const rows = [];
    for (const row of bag) {
      const count = Number(row.count) || 0;
      if (count > 0) rows.push({ ...row, count, fromSeed: false });
    }
    for (const row of seeds) {
      const count = Number(row.count) || 0;
      if (count > 0) rows.push({ ...row, count, fromSeed: true });
    }
    return rows;
  }

  function inventoryByName() {
    const map = new Map();
    for (const row of inventoryRows()) {
      map.set(row.name, (map.get(row.name) || 0) + row.count);
    }
    return map;
  }

  function craftableRounds(item, stock) {
    if (!item.materials || !item.materials.length) return { rounds: null, missing: [] };
    let rounds = Infinity;
    const missing = [];
    for (const material of item.materials) {
      const need = Number(material.quantity) || 0;
      const have = stock.get(material.name) || 0;
      if (need <= 0) continue;
      rounds = Math.min(rounds, Math.floor(have / need));
      if (have < need) missing.push({ name: material.name, need, have });
    }
    if (!Number.isFinite(rounds)) rounds = null;
    return { rounds, missing };
  }

  function speedFactor() {
    const pct = Number(state.settings && state.settings.craftSpeedPct) || 0;
    return 1 + pct / 100;
  }

  // ---------- 加工页 ----------

  function facilityCounts() {
    const counts = new Map();
    for (const item of state.crafting.items) {
      for (const facility of item.facilities || []) {
        counts.set(facility, (counts.get(facility) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh"));
  }

  function renderCraftChips() {
    const box = $("craft-facilities");
    if (!box) return;
    const counts = facilityCounts();
    const chips = [["all", "全部设施", state.crafting.count]];
    for (const [name, count] of counts) chips.push([name, name, count]);
    box.replaceChildren(...chips.map(([value, label, count]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.dataset.value = value;
      button.setAttribute("aria-pressed", String(state.facility === value));
      button.textContent = `${label} ${count}`;
      return button;
    }));
  }

  function filteredCraftItems() {
    const query = state.query.trim();
    return state.crafting.items.filter((item) => {
      if (state.facility !== "all" && !(item.facilities || []).includes(state.facility)) return false;
      if (state.tier !== "all" && String(item.tier || "").indexOf(state.tier) !== 0) return false;
      if (!query) return true;
      if ((item.name || "").includes(query)) return true;
      return (item.materials || []).some((material) => (material.name || "").includes(query));
    });
  }

  function craftNameCell(item) {
    const cell = document.createElement("td");
    const wrap = document.createElement("div");
    wrap.className = "craft-name";
    if (item.image) {
      const img = document.createElement("img");
      img.className = "craft-icon";
      img.src = item.image;
      img.alt = "";
      img.loading = "lazy";
      wrap.appendChild(img);
    }
    const text = document.createElement("span");
    text.textContent = item.name;
    wrap.appendChild(text);
    cell.appendChild(wrap);
    return cell;
  }

  function craftMaterialCell(item, stock) {
    const cell = document.createElement("td");
    const wrap = document.createElement("div");
    wrap.className = "craft-materials";
    if (!item.materials || !item.materials.length) {
      const empty = document.createElement("span");
      empty.className = "muted";
      empty.textContent = "无配方（采集或掉落）";
      wrap.appendChild(empty);
    } else {
      for (const material of item.materials) {
        const line = document.createElement("span");
        line.className = "craft-material";
        const have = stock.get(material.name) || 0;
        if (have < Number(material.quantity)) line.classList.add("is-short");
        line.textContent = `${material.name} ×${num.format(material.quantity)}`;
        line.title = `库存 ${num.format(have)}`;
        wrap.appendChild(line);
      }
    }
    cell.appendChild(wrap);
    return cell;
  }

  function renderCraft(force = false) {
    if (!state.crafting) return;
    if (state.craftRendered && !force) return;
    state.craftRendered = true;

    const stock = inventoryByName();
    const facilityRank = new Map(facilityCounts().map(([name], index) => [name, index]));
    const items = filteredCraftItems().slice().sort((a, b) => {
      const rankA = facilityRank.get((a.facilities || [])[0]) ?? 999;
      const rankB = facilityRank.get((b.facilities || [])[0]) ?? 999;
      if (rankA !== rankB) return rankA - rankB;
      const tierA = parseInt(a.tier, 10) || 0;
      const tierB = parseInt(b.tier, 10) || 0;
      if (tierB !== tierA) return tierB - tierA;
      return (a.name || "").localeCompare(b.name || "", "zh");
    });

    const factor = speedFactor();
    const tbody = $("craft-rows");
    tbody.replaceChildren(...items.map((item) => {
      const info = craftableRounds(item, stock);
      const tr = document.createElement("tr");

      tr.appendChild(craftNameCell(item));

      const facility = document.createElement("td");
      facility.textContent = (item.facilities || []).join(" / ") || "—";
      tr.appendChild(facility);

      tr.appendChild(craftMaterialCell(item, stock));

      const qty = document.createElement("td");
      qty.className = "num";
      qty.textContent = `×${num.format(item.outputQty || 1)}`;
      tr.appendChild(qty);

      const time = document.createElement("td");
      time.className = "num";
      const base = Number(item.duration) || 0;
      if (base > 0) {
        time.textContent = fmtDuration(base / factor);
        if (factor !== 1) time.title = `基础 ${fmtDuration(base)}，提速 ${Math.round((factor - 1) * 100)}%`;
      } else {
        time.textContent = "—";
      }
      tr.appendChild(time);

      const rounds = document.createElement("td");
      rounds.className = "num";
      if (info.rounds == null) {
        rounds.textContent = "—";
      } else {
        rounds.textContent = num.format(info.rounds);
        if (info.rounds === 0) rounds.classList.add("is-short");
      }
      tr.appendChild(rounds);

      const price = document.createElement("td");
      price.className = "num";
      price.textContent = item.sellPrice ? `${num.format(item.sellPrice)} 币` : "—";
      if (item.sellPrice) price.title = "交易站挂牌卖价";
      tr.appendChild(price);

      return tr;
    }));

    const empty = $("craft-empty");
    if (empty) empty.hidden = items.length > 0;

    // 指标：全部产物口径，不跟筛选走，避免筛一下就变脸。
    const all = state.crafting.items;
    let ready = 0;
    let blocked = 0;
    for (const item of all) {
      const info = craftableRounds(item, stock);
      if (info.rounds == null) continue;
      if (info.rounds > 0) ready += 1;
      else blocked += 1;
    }
    $("craft-count").textContent = num.format(all.length);
    $("craft-count-note").textContent = `${facilityCounts().length} 个设施`;
    $("craft-ready").textContent = num.format(ready);
    $("craft-blocked").textContent = num.format(blocked);
    $("craft-blocked-note").textContent = state.inventoryError ? "库存未读到" : "差至少一种材料";

    const speedValue = $("craft-speed-value");
    if (speedValue) {
      const pct = Number(state.settings && state.settings.craftSpeedPct) || 0;
      speedValue.textContent = `${num.format(pct)}%`;
    }

    const sub = $("craft-sub");
    if (sub) {
      const who = state.inventory && state.inventory.player_name ? state.inventory.player_name : "未读到存档";
      sub.textContent = `家园加工设施 · 配方 ${all.length} 条 · 库存 ${who}`;
    }
    const source = $("craft-source");
    if (source) {
      const missing = state.crafting.missingMaterials && state.crafting.missingMaterials.length
        ? `缺配方的产物：${state.crafting.missingMaterials.join("、")}（游戏里靠采集或木炭窑，不在加工台）。`
        : "";
      source.textContent = `${state.inventoryError || ""} 数据：promilia.wiki ${state.crafting.dataVersion || ""}（${state.crafting.fetchedAt || ""}）。${missing}`;
    }
  }

  function bindCraft() {
    const chips = $("craft-facilities");
    if (chips && !chips.dataset.bound) {
      chips.dataset.bound = "1";
      chips.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-value]");
        if (!button) return;
        state.facility = button.dataset.value;
        for (const chip of chips.querySelectorAll("button")) {
          chip.setAttribute("aria-pressed", String(chip === button));
        }
        renderCraft(true);
      });
    }
    const tier = $("craft-tier");
    if (tier && !tier.dataset.bound) {
      tier.dataset.bound = "1";
      tier.addEventListener("change", () => {
        state.tier = tier.value;
        renderCraft(true);
      });
    }
    const search = $("craft-search");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      let timer = 0;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.query = search.value;
          renderCraft(true);
        }, 120);
      });
    }
  }

  // ---------- 仓库页 ----------

  function craftingByName() {
    const map = new Map();
    if (!state.crafting) return map;
    for (const item of state.crafting.items) map.set(item.name, item);
    return map;
  }

  function materialUseCounts() {
    const counts = new Map();
    if (!state.crafting) return counts;
    for (const item of state.crafting.items) {
      for (const material of item.materials || []) {
        counts.set(material.name, (counts.get(material.name) || 0) + 1);
      }
    }
    return counts;
  }

  function groupOf(row, crafted, usedBy) {
    const recipe = crafted.get(row.name);
    if (recipe) {
      const mapped = CATEGORY_GROUP[recipe.category || ""];
      if (mapped) return mapped;
      if ((row.name || "").includes("星结卡")) return "星结";
      if (recipe.category) return "其他";
    }
    const byType = TYPE_GROUP[Number(row.item_type)];
    if (byType) return byType;
    if (usedBy.has(row.name)) return "半成品";
    if (row.fromSeed || Number(row.item_type) === 310) return "种子";
    return "其他";
  }

  function usageText(row, crafted, usedBy) {
    const recipe = crafted.get(row.name);
    const asMaterial = usedBy.get(row.name);
    if (recipe) {
      const facility = (recipe.facilities || [])[0];
      const where = facility ? `在${facility}` : "在家园设施";
      const hasMaterials = recipe.materials && recipe.materials.length > 0;
      const head = hasMaterials ? `${where}加工产出` : `${where}产出（无配方）`;
      return asMaterial ? `${head}，也是 ${asMaterial} 条配方的材料` : head;
    }
    if (asMaterial) return `加工原料 · 用于 ${asMaterial} 条配方`;
    if (row.fromSeed) return "种子 · 拿去家园田里播种";
    const group = groupOf(row, crafted, usedBy);
    if (group === "食材") return "烹饪食材";
    if (group === "矿产") return "矿产原料";
    if (group === "星结") return "星结相关";
    return "—";
  }

  function renderStorage(force = false) {
    if (state.storageRendered && !force) return;
    if (!state.inventory) {
      const empty = $("storage-empty");
      if (empty) {
        empty.hidden = false;
        empty.textContent = state.inventoryError || "还没有读到库存存档。";
      }
      return;
    }
    state.storageRendered = true;

    const crafted = craftingByName();
    const usedBy = materialUseCounts();
    const rows = inventoryRows().map((row) => {
      const group = groupOf(row, crafted, usedBy);
      return { ...row, group, usage: usageText(row, crafted, usedBy) };
    });

    const counts = new Map();
    let total = 0;
    let star = 0;
    for (const row of rows) {
      counts.set(row.group, (counts.get(row.group) || 0) + row.count);
      total += row.count;
      if (row.group === "星结" && (row.name || "").includes("星结卡")) star += row.count;
    }

    const groups = GROUP_ORDER.filter((group) => counts.has(group));
    const chipBox = $("storage-groups");
    if (chipBox) {
      const definitions = [["all", "全部", total]];
      for (const group of groups) definitions.push([group, group, counts.get(group)]);
      chipBox.replaceChildren(...definitions.map(([value, label, count]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "chip";
        button.dataset.value = value;
        button.setAttribute("aria-pressed", String(state.storageGroup === value));
        button.textContent = `${label} ${num.format(count)}`;
        return button;
      }));
    }

    const query = state.storageQuery.trim();
    const visible = rows
      .filter((row) => state.storageGroup === "all" || row.group === state.storageGroup)
      .filter((row) => !query || (row.name || "").includes(query))
      .sort((a, b) => b.count - a.count || (a.name || "").localeCompare(b.name || "", "zh"));

    const tbody = $("storage-rows");
    tbody.replaceChildren(...visible.map((row) => {
      const tr = document.createElement("tr");
      const name = document.createElement("td");
      name.textContent = row.name || "—";
      tr.appendChild(name);
      const group = document.createElement("td");
      group.textContent = row.group;
      tr.appendChild(group);
      const count = document.createElement("td");
      count.className = "num";
      count.textContent = num.format(row.count);
      tr.appendChild(count);
      const usage = document.createElement("td");
      usage.textContent = row.usage;
      tr.appendChild(usage);
      return tr;
    }));

    const empty = $("storage-empty");
    if (empty) {
      empty.hidden = visible.length > 0;
      empty.textContent = "没有匹配的物品。";
    }

    const top = groups.slice().sort((a, b) => counts.get(b) - counts.get(a))[0];
    $("storage-kinds").textContent = num.format(rows.length);
    $("storage-total").textContent = num.format(total);
    $("storage-top-group").textContent = top || "—";
    $("storage-top-note").textContent = top ? `${num.format(counts.get(top))} 件` : "按件数";
    $("storage-star").textContent = num.format(star);

    const inv = state.inventory;
    const sub = $("storage-sub");
    if (sub) {
      sub.textContent = `读自 ${inv.player_name || "存档"} · 家园 Lv.${inv.home_lv || "?"} · 道具 ${inv.item_count || 0} 条 + 种子仓 ${inv.seed_warehouse_count || 0} 条`;
    }
    const source = $("storage-source");
    if (source) source.textContent = `来源：home.inventory 导出的统一数据文件（${state.settings.inventoryJsonPath || ""}）`;
    const pathInput = $("storage-path");
    if (pathInput && document.activeElement !== pathInput) pathInput.value = state.settings.inventoryJsonPath || "";
  }

  function bindStorage() {
    const chips = $("storage-groups");
    if (chips && !chips.dataset.bound) {
      chips.dataset.bound = "1";
      chips.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-value]");
        if (!button) return;
        state.storageGroup = button.dataset.value;
        for (const chip of chips.querySelectorAll("button")) {
          chip.setAttribute("aria-pressed", String(chip === button));
        }
        renderStorage(true);
      });
    }
    const search = $("storage-search");
    if (search && !search.dataset.bound) {
      search.dataset.bound = "1";
      let timer = 0;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.storageQuery = search.value;
          renderStorage(true);
        }, 120);
      });
    }
    const save = $("storage-path-save");
    if (save && !save.dataset.bound) {
      save.dataset.bound = "1";
      save.addEventListener("click", async () => {
        const input = $("storage-path");
        const path = input ? input.value.trim() : "";
        if (!path) return;
        try {
          // 统一入口：Go 侧同时更新奇波数据源与库存路径，避免两个设置互相打架。
          await call("PetLibrary.UsePath", path);
          state.inventoryError = "";
        } catch (error) {
          state.inventoryError = `路径保存失败：${error && error.message ? error.message : error}`;
        }
        await loadSettings();
        await loadInventory();
        state.storageRendered = false;
        state.craftRendered = false;
        renderStorage(true);
        renderCraft(true);
        window.dispatchEvent(new CustomEvent("kogyoku:data-path", { detail: path }));
      });
    }
  }

  // ---------- 入口 ----------

  async function load() {
    if (state.loading) return state.loading;
    state.loading = (async () => {
      const [crafting] = await Promise.all([
        fetch("./data/crafting.json").then((response) => {
          if (!response.ok) throw new Error(`加工数据加载失败：${response.status}`);
          return response.json();
        }),
        loadSettings(),
      ]);
      state.crafting = crafting;
      await loadInventory();
      state.loaded = true;
      bindCraft();
      bindStorage();
      renderCraftChips();
      if (!$("view-craft").hidden) renderCraft(true);
      if (!$("view-storage").hidden) renderStorage(true);
    })();
    return state.loading;
  }

  function ensure() {
    load().then(async () => {
      // 每次进来都重读一次设置，避免烹饪页改了加工提速这里还拿旧值。
      try {
        await loadSettings();
      } catch {}
      // 在「我的奇波」换了数据文件后，这里同步换成新文件。
      if (state.inventoryPath !== state.settings.inventoryJsonPath) {
        await loadInventory();
        state.craftRendered = false;
        state.storageRendered = false;
        renderCraftChips();
      }
      if (!$("view-craft").hidden) renderCraft(true);
      if (!$("view-storage").hidden) renderStorage(true);
    }).catch((error) => {
      const sub = $("craft-sub");
      if (sub) sub.textContent = `数据加载失败：${error.message || error}`;
      const empty = $("craft-empty");
      if (empty) {
        empty.hidden = false;
        empty.textContent = `数据加载失败：${error.message || error}`;
      }
    });
  }

  window.ProductionPage = { ensure, renderCraft: () => renderCraft(true), renderStorage: () => renderStorage(true), state };
})();
