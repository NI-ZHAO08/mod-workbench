// app.js —— 由 0.1.0 发行包 renderer bundle 反编译恢复（apps/web/js 原样拆分）。
import { project, targets, items, blocks, diagnostics, POLICY_LABEL, POLICY_HINT, DIAG_LABEL, RARITY, BLOCK_MODELS, TOOLS, TEXTURE_POLICIES, MAPPING_LABEL, LEVEL_LABEL, CONSOLE_TABS } from './data.js';
import { textureFor } from './texture.js';
import {gearKinds,gearIcon,isGear,allowedTiers,gearTag,layerOf} from '../../../packages/core/src/equipment.js';
import {plannerDialog, plannerHandlers} from './planner.js';
import { blockTool, cookingTypes, fullId, inspectGameplay, recipeRepairs, isCooking, materials, recipeData, recipeTypes, toolLevels } from '../../../packages/core/src/gameplay.js';
import { addStarlightKit, starlightKit } from '../../../packages/core/src/starter.js';
import { addDragonKit, dragonGuide, dragonStats, isDragon, hasElementPowers, mobOutputs, elementConflict, setMobElement } from '../../../packages/core/src/dragon-kit.js';
import { mobEntry, mobPicker, mobForm, portrait } from './mob-ui.js';

// apps/web/js/app.js
var state = {
  // 目标一律由 spec.target 派生（见 currentTarget）。这里只缓存"显式点选过"的 id；
  // 旧版写死 "fabric-26.3"，用户一打开就停在 broken 目标上，且 chip 与工程规格相互矛盾。
  target: null,
  selection: { kind: "item", id: "ruby" },
  mode: "form",
  diags: [],
  generationDiags: [],
  generating: false,
  checking: false,
  materialVersion: null,
  vanilla: [],
  materialNames: new Map(),
  lintReady: false,
  // 首屏占位；打开工程后由 mymod.spec.json 覆盖
  project: null,
  spec: {
    items: items.map((i) => ({ ...i })),
    blocks: blocks.map((b) => ({ ...b })),
    mobs: []
  },
  dirty: false,
  consoleOpen: true,
  consoleTab: "build",
  modal: null,
  pixelEditor: null,
  recipeOpen: {},
  targetPickerLoader: null,
  minecraftVersions: null,
  minecraftStatusError: null,
  minecraftInstall: null,
  env: null,
  jdkInstall: { running: false, percent: null, error: null, home: null },
  info: null,
  consoleLines: null,
  build: { running: false, mode: null, result: null, lastRun: null },
  workflowStatus: { generatedSnapshot: null, builtSnapshot: null, testedSnapshot: null, runningSnapshot: null },
  workflowArtifact: null,
  // 历史版本（从 .modwork/backup 读出；IPC 未就绪时为空）
  backups: [],
  backupsReady: false,
  restoreTarget: null,
  // 模板包（从 .modwork/template.lock.json 读出；IPC 未就绪时为空）
  templates: [],
  templatesReady: false,
  trustedKeys: 0,
  // 结构化指标（汇总 audit 与 managed；IPC 未就绪时为 null）
  metrics: null,
  metricsReady: false,
  metricsBusy: false,
  metricsError: null,
  metricsDays: 7,
  // 保留资产（占位策略下已从 spec 移除、但磁盘仍留着的文件；由 IPC 真读清单）
  kept: [],
  keptReady: false,
  // 冲突（来自 generate 返回值的 planMerge 三方原文；空数组 = 没有冲突）
  conflictList: [],
  conflictIndex: 0
};
var ID_RE = /^[a-z][a-z0-9_]{1,63}$/;
var esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
var el = (id) => document.getElementById(id);
// 把 spec.target（mc/loader/...）映射回 targets 列表里的 id。
// 界面显示、生成、构建都以 spec.target 为准，state.target 只是显式选择的缓存。
function targetIdOf(specTarget) {
  if (!specTarget || !specTarget.mc || !specTarget.loader) return null;
  const hit = targets.find((t) => t.loader === specTarget.loader && t.mc === specTarget.mc);
  return hit ? hit.id : null;
}
var currentTarget = () => {
  const id = targetIdOf(state.spec?.target) ?? state.target;
  const hit = targets.find((t) => t.id === id);
  if (hit) return hit;
  // 兜底：第一个已测试通过的目标，绝不默认落到 broken / unsupported
  return targets.find((t) => t.level === "supported") ?? targets[0];
};
// 目标是否可选：unsupported 与 broken 都禁用（broken 给出失败原因，见目标弹窗）
var targetSelectable = (t) => t.level === "supported" || t.level === "experimental";
function setSelectedTarget(hit) {
  state.target = hit.id;
  state.spec.target = {
    mc: hit.mc,
    loader: hit.loader,
    loaderVersion: hit.combo.loaderVersion,
    pluginVersion: (hit.combo.plugin.match(/(\d+(?:\.\d+)+)/) ?? [, hit.combo.plugin])[1],
    javaMajor: hit.combo.java
  };
  state.dirty = true;
  state.modal = null;
  state.targetPickerLoader = null;
}
// 命名空间一律取当前工程的 spec.meta.modId：data.js 里的 project.modId 只是
// 「还没打开工程」时的首屏占位，拿它渲染真实界面会在改过 modId 后与实际产物脱节。
function nsOf() {
  return state.spec?.meta?.modId ?? project.modId;
}
// 显示名是语言文件的真相来源：改名要当场写进 spec.lang，否则保存时
// normalizeSpec 只会报 LANG_NAME_OVERRIDE，产物里仍是旧译文。
function syncLangName(node) {
  const tables = state.spec?.lang;
  if (!tables || typeof tables !== "object") return;
  const prefix = node.kind === "block" ? "block" : node.kind === "mob" ? "entity" : "item";
  const key = `${prefix}.${nsOf()}.${node.id}`;
  for (const code of Object.keys(tables)) {
    if (code !== "zh_cn") continue;
    const table = tables[code];
    if (!table || typeof table !== "object" || Array.isArray(table)) continue;
    table[key] = String(node.name ?? "");
    if (node.kind === "mob") table[`item.${nsOf()}.${node.id}_spawn_egg`] = `${node.name ?? ""} 生成蛋`;
  }
  state.dirty = true;
}
// 改 id 等于换语言键：旧的 item.<ns>.<old> 要迁到新键，
// 否则语言文件里留一堆指向不存在物品的孤儿译文。
function renameLangKey(node, oldId, newId) {
  const tables = state.spec?.lang;
  if (!tables || typeof tables !== "object") return;
  const prefix = node.kind === "block" ? "block" : node.kind === "mob" ? "entity" : "item";
  const from = `${prefix}.${nsOf()}.${oldId}`;
  const to = `${prefix}.${nsOf()}.${newId}`;
  for (const code of Object.keys(tables)) {
    const table = tables[code];
    if (!table || typeof table !== "object" || Array.isArray(table)) continue;
    if (!Object.prototype.hasOwnProperty.call(table, from)) continue;
    table[to] = table[from];
    delete table[from];
    if (node.kind === "mob") {
      const eggFrom = `item.${nsOf()}.${oldId}_spawn_egg`;
      const eggTo = `item.${nsOf()}.${newId}_spawn_egg`;
      if (Object.prototype.hasOwnProperty.call(table, eggFrom)) {
        table[eggTo] = table[eggFrom];
        delete table[eggFrom];
      }
    }
  }
}
function registeredItems(node, id = node.id) {
  return node.kind === "mob" ? mobOutputs(node, id) : [id];
}
function renameRecipeRefs(node, oldId, newId) {
  const names = new Map();
  const replacements = registeredItems(node, newId);
  registeredItems(node, oldId).forEach((id, i) => {
    names.set(id, replacements[i]);
    names.set(nsOf() + ":" + id, nsOf() + ":" + replacements[i]);
  });
  const rename = value => names.get(value) ?? value;
  for (const b of state.spec.blocks ?? []) if (b.dropItem) b.dropItem = rename(b.dropItem);
  const suspended = collection("mob").flatMap(m => m.storedEggRecipes ?? []);
  for (const recipe of [...(state.spec.recipes ?? []), ...suspended]) {
    if (recipe.result) recipe.result.item = rename(recipe.result.item);
    if (Array.isArray(recipe.ingredients)) recipe.ingredients = recipe.ingredients.map(rename);
    if (recipe.key && typeof recipe.key === "object") {
      for (const key of Object.keys(recipe.key)) recipe.key[key] = rename(recipe.key[key]);
    }
  }
}
function collection(kind) {
  if (kind === "recipe") return state.spec.recipes ?? [];
  const list = kind === "item" ? state.spec.items : kind === "block" ? state.spec.blocks : state.spec.mobs;
  return list ?? [];
}
function adoptSpec(spec) {
  state.reviewedSnapshot = null;
  state.dirty = false;
  state.lintReady = false;
  state.diags = [];
  state.generationDiags = [];
  state.workflowArtifact = null;
  state.workflowStatus = { generatedSnapshot: null, builtSnapshot: null, testedSnapshot: null, runningSnapshot: null };
  state.build.result = null;
  state.conflictList = [];
  state.spec = {
    ...spec,
    items: (spec.items ?? []).map((i) => ({ ...i, kind: "item", maxStack: i.maxStack ?? 64 })),
    blocks: (spec.blocks ?? []).map((b) => ({ ...b, kind: "block", hardness: b.hardness ?? 3 })),
    mobs: (spec.mobs ?? []).map((m) => ({ ...m, kind: "mob", maxHealth: m.maxHealth ?? 20, movementSpeed: m.movementSpeed ?? 0.25, width: m.width ?? 0.8, height: m.height ?? 1.8 })),
    // 配方也要带 kind：它仍保存在同一份规格数组里，只是编辑入口放在对应内容中。
    recipes: (spec.recipes ?? []).map((r) => ({ ...r, kind: "recipe", result: { item: r.result?.item ?? "", count: r.result?.count ?? 1 } }))
  };
  state.recipeOpen = {};
  // 目标从工程规格派生：打开工程后必须立刻对齐 spec.target，
  // 不能让界面停在上一轮选过的目标（更不能停在写死的 broken 目标）上。
  state.target = targetIdOf(state.spec.target);
  const firstItem = state.spec.items[0];
  const firstBlock = state.spec.blocks[0];
  const firstMob = state.spec.mobs[0];
  const pick = firstItem ?? firstBlock ?? firstMob;
  state.selection = pick ? { kind: firstItem ? "item" : firstBlock ? "block" : "mob", id: pick.id } : { kind: "item", id: "" };
}
function selected() {
  const { kind, id } = state.selection;
  return collection(kind).find((n) => n.id === id) ?? collection(kind)[0];
}
function options(pairs, current) {
  return pairs.map(([v, label]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(label)}</option>`).join("");
}
function renderTopbar() {
  const t = currentTarget();
  const env = state.env;
  let dot = "unsupported";
  let javaLabel = "\u68C0\u6D4B Java\u2026";
  if (env) {
    if (env.picked) {
      dot = "supported";
      javaLabel = `Java ${env.picked.major}`;
    } else if (env.jdks.length > 0) {
      dot = "experimental";
      javaLabel = `\u7F3A Java ${env.required}`;
    } else {
      dot = "broken";
      javaLabel = "\u672A\u627E\u5230 Java";
    }
  }
  el("topbar").innerHTML = `
  <div class="brand">
    <div class="brand-mark"></div>
    <div class="brand-name" title="${state.info ? `Electron ${state.info.electron} \xB7 Chromium ${state.info.chrome} \xB7 Node ${state.info.node}` : ""}">
      \u6A21\u7EC4\u5DE5\u4F5C\u53F0${state.info ? `<span style="font-size:11px;margin-left:8px;color:var(--fg-3)">\u684C\u9762\u7248 ${esc(state.info.version)}</span>` : ""}
    </div>
  </div>
  <button class="crumbs" data-act="open-settings" title="\u70B9\u51FB\u7F16\u8F91\u5DE5\u7A0B\u8BBE\u7F6E"
          style="border:0;background:transparent;padding:0;cursor:pointer">
    <span>${esc(state.spec?.meta?.modId ?? project.modId)}</span><span>/</span>
    <b>${esc(state.spec?.meta?.modName ?? (state.project ? state.project.split(/[\\/]/).pop() : project.name))}</b>
    <span>v${esc(state.spec?.meta?.version ?? project.version)}</span>
    ${state.dirty ? `<span class="dirty-dot" title="\u6709\u672A\u4FDD\u5B58\u7684\u6539\u52A8\uFF08\u70B9\u751F\u6210\u4F1A\u81EA\u52A8\u4FDD\u5B58\uFF09">\u25CF \u672A\u4FDD\u5B58</span>` : ""}
    ${state.project ? `<span class="crumb-path" title="${esc(state.project)}">${esc(state.project)}</span>` : ""}
  </button>
  <div class="topbar-actions">
  <button class="chip" data-act="open-targets" title="\u5207\u6362\u6784\u5EFA\u76EE\u6807">
    <span class="workflow-number">1</span><span class="dot ${t.level}"></span>
    ${esc(t.loader)} \xB7 \u6E38\u620F ${esc(t.mc)} \xB7 Java ${t.combo.java}
  </button>
  <button class="chip" data-act="open-jdks" title="\u672C\u673A Java \u8FD0\u884C\u73AF\u5883">
    <span class="dot ${dot}"></span>${javaLabel}
  </button>
  <button class="btn" data-act="open-project" title="\u7B2C 2 \u6B65\uFF1A\u9009\u62E9\u6216\u521B\u5EFA\u4E00\u4E2A\u6A21\u7EC4\u5DE5\u7A0B\u6587\u4EF6\u5939">
    <span class="workflow-number">2</span>\u6253\u5F00 / \u65B0\u5EFA\u5DE5\u7A0B
  </button>
  <button class="btn workflow-action" data-act="generate" ${state.build.running ? "disabled" : ""} title="4/8 \u751F\u6210\u6E38\u620F\u9700\u8981\u7684 Java\u3001JSON \u548C\u8D34\u56FE\u6587\u4EF6">
    <span class="workflow-number">4</span>\u751F\u6210\u6587\u4EF6
  </button>
  <button class="btn workflow-action" data-act="run" ${state.build.running ? "disabled" : ""} title="6/8 \u68C0\u67E5\u65E0\u8BEF\u540E\u6784\u5EFA\u53EF\u7528\u7684 JAR \u6A21\u7EC4\u6587\u4EF6">
    <span class="workflow-number">6</span>\u6784\u5EFA JAR
  </button>
  <button class="btn primary" data-act="run-client" ${state.build.running ? "disabled" : ""} title="7/8 \u542F\u52A8 Minecraft \u5BA2\u6237\u7AEF\u8FDB\u5165\u6E38\u620F\u8BD5\u73A9">
    <span class="workflow-number">7</span>
    <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5v11l9-5.5z"/></svg>
    \u542F\u52A8\u6E38\u620F
  </button>
  ${state.build.running ? `<button class="btn" data-act="stop-build" style="border-color:#8a2b28;color:#ff7b72">
         \u25A0 ${state.build.mode === "run" ? "\u505C\u6B62\u6E38\u620F" : "\u505C\u6B62\u6784\u5EFA"}
       </button>` : ""}
  <button class="btn ghost" data-act="toggle-console" title="\u6298\u53E0\u63A7\u5236\u53F0">
    ${state.consoleOpen ? "\u25BE" : "\u25B4"}
  </button>
  </div>
`;
  for (const button of el("topbar").querySelectorAll("[data-act]")) {
    const action = button.dataset.act;
    if (["generate", "run", "run-client", "open-project", "open-settings"].includes(action))
      button.disabled = state.generating || state.build.running || state.saving === true;
    if (action === "run" || action === "run-client") button.disabled ||= state.checking;
  }
}
function workflowSnapshot() {
  return `${state.project ?? ""}\n${JSON.stringify(state.spec)}`;
}
function renderWorkflow() {
  const root = el("workflow");
  if (!root) return;
  const snapshot = workflowSnapshot();
  if (state.dirty && state.reviewedSnapshot !== snapshot && !state.generating) {
    state.lintReady = false;
    state.generationDiags = [];
    state.reviewedSnapshot = snapshot;
    state.diags = inspectGameplay(state.spec, state.vanilla.length ? new Set(state.vanilla) : null);
  }
  const generated = !state.dirty && state.workflowStatus.generatedSnapshot === snapshot;
  const contentCount = (state.spec.items ?? []).length + (state.spec.blocks ?? []).length + (state.spec.mobs ?? []).length;
  const hasErrors = state.diags.some((d) => d.level === "error");
  const steps = [
    { key: "target", label: "目标", action: "open-targets", done: targetSelectable(currentTarget()), hint: "选择 Minecraft 版本和 Fabric / Forge / NeoForge" },
    { key: "project", label: "工程", action: "open-project", done: Boolean(state.project), hint: "新建工程文件夹，或打开已有工程" },
    { key: "content", label: "内容", action: "workflow-content", done: Boolean(state.project) && contentCount > 0, hint: "添加并编辑物品、方块、生物和配方" },
    { key: "generate", label: "生成", action: "generate", done: generated, hint: "写入 Java、JSON、语言和贴图文件" },
    { key: "check", label: "检查", action: "check-project", done: generated && state.lintReady && !hasErrors, issue: hasErrors, hint: "检查材料来源、配方和生成文件" },
    { key: "build", label: "构建", action: "run", done: generated && state.workflowStatus.builtSnapshot === snapshot, hint: "编译并校验 JAR 内的模组资源" },
    { key: "play", label: "试玩", action: "run-client", done: generated && state.workflowStatus.testedSnapshot === snapshot, hint: "启动测试客户端；多人模组还应另测专用服务器" },
    { key: "publish", label: "发布", action: "open-publish", done: false, hint: "检查发布资料，并前往 Modrinth 或 CurseForge 上传" }
  ];
  const currentIndex = Math.max(0, steps.findIndex((step) => !step.done));
  root.innerHTML = steps.map((step, index) => {
    const status = step.done ? "complete" : step.issue ? "issue" : index === currentIndex ? "current" : "";
    const stateLabel = step.done ? "完成" : step.issue ? "需处理" : index === currentIndex ? "下一步" : "待办";
    const marker = step.done ? "✓" : step.issue ? "!" : String(index + 1);
    const locked = ((state.build.running || state.generating || state.saving) && ["project", "generate", "build", "play"].includes(step.key)) ||
      (state.checking && ["build", "play"].includes(step.key));
    return `<button class="flow-step ${status}" data-act="workflow-step" data-action="${step.action}" title="${esc(step.hint)}" ${locked ? "disabled" : ""} ${index === currentIndex ? 'aria-current="step"' : ""}>
      <span class="flow-number">${marker}</span><span class="flow-label">${step.label}</span><span class="flow-state">${stateLabel}</span>
    </button>`;
  }).join("");
}
function nodeRow(node) {
  const on = state.selection.kind === node.kind && state.selection.id === node.id;
  const bad = state.diags.some(
    (d) => d.anchor && d.anchor.kind === node.kind && d.anchor.id === node.id && d.level === "error"
  );
  // 配方没有贴图，用「有序/无序」徽标代替色块；没有 color 的节点也走这条，
  // 否则 textureFor → shade(undefined) 会在 .slice 上崩掉整个 render。
  const nodeType = node.kind === "recipe" ? (node.type === "shaped" ? "有序" : "无序") : node.kind === "mob" ? "生物" : node.kind === "block" ? "方块" : node.type === "weapon" ? "武器" : node.type === "food" ? "食物" : "物品";
  const typedItem = node.kind === "item" && (node.type === "weapon" || node.type === "food");
  const lead = node.kind === "mob" ? portrait(node) : node.kind === "recipe" || ((typedItem || !node.color) && !node.texturePixels)
    ? `<span class="badge" style="margin-right:2px">${esc(nodeType)}</span>`
    : `<span class="swatch" style="background-image:url('${textureFor(node)}')"></span>`;
  return `
  <div class="node" role="option" aria-selected="${on}"
       data-act="select" data-kind="${node.kind}" data-id="${esc(node.id)}">
    ${lead}
    <span class="node-name" title="${esc(node.id)}"><span>${esc(node.name || node.id)}</span><small>${esc(node.id)}</small></span>
    ${bad ? '<span class="badge" style="color:#ff7b72">!</span>' : ""}
  </div>`;
}
function renderRail() {
  const fileTree = [
    [`assets/${nsOf()}/items/`, "owned"],
    [`assets/${nsOf()}/models/item/`, "owned"],
    [`assets/${nsOf()}/textures/item/`, "seed"],
    [`assets/${nsOf()}/lang/`, "owned"],
    ["registry/ModItems.java", "merge"]
  ];
  el("rail").innerHTML = `
  <button class="btn assistant-entry" data-act="open-planner" ${!state.project||state.generating||state.build.running||state.saving?"disabled":""}>开发助手 · 生成套装</button>
  <div class="rail-section">
    <div class="rail-title"><span>\u7269\u54C1 \xB7 ${collection("item").length}</span>
      <button class="diag-act rail-new" data-act="add-item" title="\u65B0\u5EFA\u7269\u54C1">\u65B0\u5EFA\u7269\u54C1</button></div>
    ${collection("item").map(nodeRow).join("")}
  </div>
  <div class="rail-section">
    <div class="rail-title"><span>方块 · ${collection("block").length}</span>
      </div>
    ${collection("block").map(nodeRow).join("")}
  </div>
  <div class="rail-section">
    <div class="rail-title"><span>生物 · ${collection("mob").length}</span></div>
    ${collection("mob").map(nodeRow).join("")}
  </div>
  <details class="rail-section rail-files">
    <summary class="rail-title"><span>工程文件</span><span class="count">${fileTree.length}</span></summary>
    <div class="rail-file-list">${fileTree.map(([p, policy]) => `
      <div class="node" data-act="noop" style="padding-left:8px" title="${esc(POLICY_HINT[policy])}">
        <span class="id" style="font-size:11px;color:var(--fg-3)">${esc(p)}</span>
        <span class="badge">${esc(POLICY_LABEL[policy])}</span>
      </div>`).join("")}
    </div>
  </details>
`;
}
function recipeOutputId(node) {
  return registeredItems(node)[0];
}
function recipesForOutput(outputId) {
  return (state.spec.recipes ?? []).map((recipe, index) => ({ recipe, index }))
    .filter(({ recipe }) => recipe.result?.item === outputId || recipe.result?.item === `${nsOf()}:${outputId}`);
}
function appendRecipeFiles(files, node) {
  const ns = nsOf();
  for (const { recipe } of registeredItems(node).flatMap(recipesForOutput)) {
    files.push([`data/${ns}/recipe/${recipe.id}.json`, "owned", "合成配方；目录名随游戏版本变化"]);
    if (recipe.unlock !== false) files.push([`data/${ns}/advancement/recipes/${recipe.id}.json`, "owned", "配方书解锁"]);
  }
}
function filesFor(node) {
  const ns = nsOf();
  if (node.kind === "recipe") {
    // 目录名随包格式变化（旧档 recipe / 新档 recipes），这里只提示大致位置，
    // 真实路径由 core 的 paths.recipe 按 ResourceProfile 决定。
    return [[`data/${ns}/recipe/${node.id}.json`, "owned", "合成配方（目录名随包格式）"]];
  }
  if (node.kind === "item") {
    const generatedItem = isGear(node) ? gearKinds[node.type][node.equipment]+"模型" : node.type === "weapon" ? "手持剑模型" : node.type === "food" ? "可食用食物" : "普通物品";
    const files = [
      [`assets/${ns}/items/${node.id}.json`, "owned", "1.21.4 \u8D77\u7684\u7269\u54C1\u5B9A\u4E49"],
      [`assets/${ns}/models/item/${node.id}.json`, "owned", generatedItem],
      ["registry/ModItems.java", "merge", "\u533A\u57DF\uFF1A\u7269\u54C1"]
    ];
    if(isGear(node)){
      files.push([`data/minecraft/tags/item/${gearTag[node.equipment]}.json`,"owned","装备分类标签"]);
      if(node.type==="armor") files.push([`assets/${ns}/equipment/${node.id}.json`,"owned","装备模型定义"],
        [`assets/${ns}/textures/entity/equipment/${layerOf(node)}/${node.id}.png`,"owned","64×32 穿戴贴图"]);
    }
    if (node.texturePixels?.length === 256 || isGear(node)) files.splice(2, 0, [`assets/${ns}/textures/item/${node.id}.png`, "owned", "16×16 自定义像素贴图"]);
    else if (node.texture !== "none") files.splice(2, 0, [`assets/${ns}/textures/item/${node.id}.png`, "seed", "\u5360\u4F4D\u8D34\u56FE\uFF0C\u53EF\u66FF\u6362"]);
    appendRecipeFiles(files, node);
    return files;
  }
  if (node.kind === "mob") {
    const javaPackage = state.spec.meta?.javaPackage ?? "com.example.mymod";
    if (hasElementPowers(node)) {
      const files = [
        ["entity/SkyDragon.java", "owned", "成长、结契、护主与骑乘"],
        ["block/BroodEgg.java", "owned", "孵化条件与进度"],
        ["item/WindChime.java", "owned", "呼风铃召回伙伴"],
        [`data/${ns}/recipe/sky_chime.json`, "owned", "呼风铃共享配方"],
        ["registry/DragonRegistry.java", "owned", "生物属性、龙蛋和龙巢"],
        isDragon(node) ? ["client/SkyDragonClient.java", "owned", "龙型生物模型与关节动画"] : ["client/ModMobModel.java", "owned", "人形模型与行走动画"],
        [`assets/${ns}/textures/entity/${node.id}.png`, isDragon(node) ? "owned" : "seed", isDragon(node) ? "128 × 128 龙鳞贴图" : "64 × 32 人形贴图"],
        [`data/${ns}/advancement/sky/tame_${node.id}.json`, "owned", "结契进度"]
      ];
      if (node.nestChance) files.push([`data/${ns}/worldgen/placed_feature/${node.id}_roost.json`, "owned", "野外龙巢"]);
      appendRecipeFiles(files, node);
      return files;
    }
    const files = [
      [`src/main/java/${javaPackage.replace(/\./g, "/")}/entity/ModMobEntity.java`, "owned", "默认生物行为和巡逻 AI"],
      [`src/main/java/${javaPackage.replace(/\./g, "/")}/registry/ModEntities.java`, "owned", "生物注册与基础属性"],
      [`src/main/java/${javaPackage.replace(/\./g, "/")}/client/ModMobModel.java`, "owned", "默认方块人模型"],
      [`src/main/resources/assets/${ns}/textures/entity/${node.id}.png`, "seed", "64×32 默认生物贴图"],
      [`src/main/resources/assets/${ns}/textures/item/${node.id}_spawn_egg.png`, "seed", "生物生成蛋贴图"],
      [`registry/ModItems.java`, "merge", "生成蛋物品注册"],
      [`fabric.mod.json`, "owned", "注册生物与客户端渲染入口"]
    ];
    appendRecipeFiles(files, node);
    return files;
  }
  const files = [
    [`assets/${ns}/blockstates/${node.id}.json`, "owned", "\u65B9\u5757\u72B6\u6001\u53D8\u4F53"],
    [`assets/${ns}/models/block/${node.id}.json`, "owned", "\u7236\u6A21\u578B\u5DF2\u5185\u7F6E"],
    [`assets/${ns}/models/item/${node.id}.json`, "owned", "\u65B9\u5757\u7269\u54C1\u6A21\u578B"],
    [`data/${ns}/loot_table/blocks/${node.id}.json`, "owned", "\u6389\u843D\u8868"],
    ["registry/ModBlocks.java", "merge", "\u533A\u57DF\uFF1A\u65B9\u5757"]
  ];
  files.push([`assets/${ns}/items/${node.id}.json`, "owned", "方块物品定义"]);
  if (node.texture !== false || node.texturePixels) files.push([`assets/${ns}/textures/block/${node.id}.png`, node.texturePixels ? "owned" : "seed", "方块贴图"]);
  if (blockTool(node) !== "none") files.push([`data/minecraft/tags/block/mineable/${blockTool(node)}.json`, "owned", "采掘工具"]);
  if (node.requiresTool && node.toolLevel && node.toolLevel !== "any") files.push([`data/minecraft/tags/block/needs_${node.toolLevel}_tool.json`, "owned", "最低等级"]);
  appendRecipeFiles(files, node);
  return files;
}
function generatedJson(node) {
  const ns = nsOf();
  if (hasElementPowers(node)) return { ...node, egg: ns + ":" + node.id + "_egg", spawnEgg: ns + ":" + node.id + "_spawn_egg" };
  if (node.kind === "recipe") return recipeData(node, ns, state.spec.target?.mc);
  if (node.kind === "item") {
    return { model: { type: "minecraft:model", model: `${ns}:item/${node.id}` } };
  }
  if (node.kind === "mob") {
    return { entity: `${ns}:${node.id}`, spawnEgg: `${ns}:${node.id}_spawn_egg`, attributes: { maxHealth: node.maxHealth, movementSpeed: node.movementSpeed }, model: "default humanoid" };
  }
  return { variants: { "": { model: `${ns}:block/${node.id}` } } };
}
function highlightJson(obj) {
  return JSON.stringify(obj, null, 2).split("\n").map((line) => esc(line).replace(/&quot;([^&]+?)&quot;:/g, '<span class="tk-type">"$1"</span>:').replace(/: &quot;([^&]*?)&quot;/g, ': <span class="tk-str">"$1"</span>').replace(/: (\d+(?:\.\d+)?|true|false)/g, ': <span class="tk-key">$1</span>')).map((line) => `<div class="ln">${line || " "}</div>`).join("");
}
function field(label, inner, hint = "") {
  return `<div class="field">
  <label>${label}</label>
  ${inner}
  ${hint ? `<span class="hint">${hint}</span>` : ""}
</div>`;
}
function englishKey(node) {
  return `${node.kind === "mob" ? "entity" : node.kind}.${nsOf()}.${node.id}`;
}
function advancedOptions(summary, hint, fields) {
  const node = selected();
  const name = state.spec.lang?.en_us?.[englishKey(node)] ?? "";
  return `<details class="advanced-options wide">
    <summary><b>${summary}</b><span>${hint}</span></summary>
    <div class="advanced-grid">${fields}${field("英文名称", `<input class="input" data-bind="english" value="${esc(name)}" placeholder="留空沿用游戏内名称">`)}</div>
  </details>`;
}
const PIXEL_PALETTE = ["#1b1b1b", "#ffffff", "#777777", "#d7263d", "#f25f5c", "#f2cc8f", "#f4d35e", "#6a994e", "#43aa8b", "#277da1", "#577590", "#7b2cbf", "#8d5524", "#d08c60"];
function pixelHex(r, g, b, a = 255) {
  if (a === 0) return null;
  const hex = [r, g, b, a].map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
  return `#${hex}`;
}
function pixelRGBA(value) {
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/.test(value)) return [0, 0, 0, 0];
  const hex = value.slice(1);
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16), hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) : 255];
}
function pixelEditorItem() {
  const id = state.pixelEditor?.itemId;
  return collection(state.pixelEditor?.kind ?? "item").find(item => item.id === id);
}
function renderPixelEditorModal() {
  const editor = state.pixelEditor;
  const item = pixelEditorItem();
  if (!editor || !item) return "";
  const tool = (id, label, title) => `<button class="btn pixel-tool ${editor.tool === id ? "active" : ""}" data-act="pixel-tool" data-tool="${id}" title="${title}">${label}</button>`;
  return `
  <div class="modal pixel-modal">
    <div class="modal-head">
      <div><div class="modal-title">像素贴图制作台</div><div class="modal-sub">${esc(item.name ?? item.id)} · 16 × 16 · PNG 透明背景</div></div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">✕</button>
    </div>
    <div class="modal-body pixel-studio">
      <div class="pixel-board-wrap">
        <canvas id="pixelCanvas" class="pixel-canvas" width="320" height="320" aria-label="16乘16像素贴图画布"></canvas>
        <div class="pixel-help">按住鼠标拖动绘制。棋盘格表示透明像素。</div>
        <input id="pixelImageInput" type="file" accept="image/*" hidden>
      </div>
      <div class="pixel-controls">
        <div class="pixel-section-label">工具</div>
        <div class="pixel-tool-row">${tool("pencil", "画笔", "绘制像素")}${tool("eraser", "橡皮", "擦成透明")}${tool("fill", "填充", "填充相连颜色")}${tool("picker", "取色", "从画布取色")}</div>
        <div class="pixel-section-label">颜色</div>
        <div class="pixel-color-row"><input id="pixelColorPicker" type="color" value="${esc(editor.color)}"><span>${esc(editor.color.toUpperCase())}</span></div>
        <div class="pixel-palette">${PIXEL_PALETTE.map((color) => `<button class="pixel-swatch ${editor.color.toLowerCase() === color ? "active" : ""}" data-act="pixel-color" data-color="${color}" style="--swatch:${color}" title="${color}"></button>`).join("")}</div>
        <div class="pixel-section-label">编辑</div>
        <div class="pixel-edit-row">
          <button class="btn" data-act="pixel-undo" ${editor.undo.length ? "" : "disabled"}>撤销</button>
          <button class="btn" data-act="pixel-redo" ${editor.redo.length ? "" : "disabled"}>重做</button>
          <button class="btn" data-act="pixel-clear">清空</button>
        </div>
        <button class="btn pixel-import" data-act="pixel-import">导入外部图像</button>
        <div class="hint pixel-import-hint">PNG、JPG、WEBP 等图片会按比例缩放并以最近邻像素方式放入画布。</div>
        ${editor.error ? `<div class="form-error">${esc(editor.error)}</div>` : ""}
        ${editor.importName ? `<div class="hint">已导入：${esc(editor.importName)}</div>` : ""}
        ${Array.isArray(item.texturePixels) ? '<button class="btn ghost pixel-reset" data-act="pixel-reset">恢复自动占位贴图</button>' : ""}
      </div>
    </div>
    <div class="modal-foot">
      <span class="pixel-foot-note">保存后点击“生成”，贴图会写入工程 assets 资源目录。</span>
      <div class="spacer" style="flex:1"></div>
      <button class="btn" data-act="close-modal">取消</button>
      <button class="btn primary" data-act="pixel-save">保存贴图</button>
    </div>
  </div>`;
}
function drawPixelCanvas() {
  const canvas = el("pixelCanvas");
  const editor = state.pixelEditor;
  if (!canvas || !editor) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const step = canvas.width / 16;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const i = y * 16 + x;
      ctx.fillStyle = (x + y) % 2 ? "#32383d" : "#252a2f";
      ctx.fillRect(x * step, y * step, step, step);
      if (editor.pixels[i]) {
        const [r, g, b, a] = pixelRGBA(editor.pixels[i]);
        ctx.fillStyle = `rgba(${r},${g},${b},${a / 255})`;
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
  }
  ctx.strokeStyle = "#00000055";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const pos = i * step + 0.5;
    ctx.beginPath(); ctx.moveTo(pos, 0); ctx.lineTo(pos, canvas.height); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, pos); ctx.lineTo(canvas.width, pos); ctx.stroke();
  }
}
function pixelPoint(event) {
  const canvas = event.target.closest?.("#pixelCanvas");
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  return {
    canvas,
    x: Math.max(0, Math.min(15, Math.floor((event.clientX - rect.left) / rect.width * 16))),
    y: Math.max(0, Math.min(15, Math.floor((event.clientY - rect.top) / rect.height * 16)))
  };
}
function pixelSnapshot(editor) {
  if (editor.undo.length >= 50) editor.undo.shift();
  editor.undo.push(editor.pixels.slice());
  editor.redo = [];
}
function pixelWrite(editor, x, y, value) {
  const i = y * 16 + x;
  if (editor.pixels[i] === value) return false;
  editor.pixels[i] = value;
  return true;
}
function pixelFill(editor, x, y) {
  const start = y * 16 + x;
  const target = editor.pixels[start] ?? null;
  const replacement = editor.color.toLowerCase() + "ff";
  if (target === replacement) return false;
  const stack = [start];
  const seen = new Uint8Array(256);
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || (editor.pixels[i] ?? null) !== target) continue;
    seen[i] = 1;
    editor.pixels[i] = replacement;
    const cx = i % 16, cy = Math.floor(i / 16);
    if (cx > 0) stack.push(i - 1);
    if (cx < 15) stack.push(i + 1);
    if (cy > 0) stack.push(i - 16);
    if (cy < 15) stack.push(i + 16);
  }
  return true;
}
async function importPixelImage(file) {
  const editor = state.pixelEditor;
  if (!editor || !file) return;
  if (!file.type.startsWith("image/")) { editor.error = "请选择图像文件。"; render(); return; }
  if (file.size > 20 * 1024 * 1024) { editor.error = "图像文件不能超过 20 MB。"; render(); return; }
  try {
    const bitmap = await createImageBitmap(file);
    const sourceWidth = bitmap.width, sourceHeight = bitmap.height;
    if (!sourceWidth || !sourceHeight || sourceWidth * sourceHeight > 16000000) {
      bitmap.close?.();
      throw new Error("图像尺寸过大，请先缩小后再导入。\uFF08\u6700\u5927 1600 \u4E07\u50CF\u7D20\uFF09");
    }
    const scale = Math.min(16 / sourceWidth, 16 / sourceHeight);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const x = Math.floor((16 - width) / 2), y = Math.floor((16 - height) / 2);
    const tmp = document.createElement("canvas");
    tmp.width = 16; tmp.height = 16;
    const ctx = tmp.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, 16, 16);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, x, y, width, height);
    bitmap.close?.();
    const data = ctx.getImageData(0, 0, 16, 16).data;
    const pixels = [];
    for (let i = 0; i < data.length; i += 4) pixels.push(pixelHex(data[i], data[i + 1], data[i + 2], data[i + 3]));
    pixelSnapshot(editor);
    editor.pixels = pixels;
    editor.error = "";
    editor.importName = file.name;
    render();
  } catch (error) {
    editor.error = error?.message ?? "无法读取这张图像。";
    render();
  }
}
function renderItemForm(node) {
  const idOk = ID_RE.test(node.id);
  const gear = isGear(node);
  const typeFields = gear ? [
    field(node.type==="armor"?"穿戴部位":"工具类型",`<select class="input" data-bind="equipment">${options(Object.entries(gearKinds[node.type]),node.equipment)}</select>`),
    field("材质等级",`<select class="input" data-bind="tier">${options(allowedTiers(node.type),node.tier)}</select>`,"属性和修理材料继承所选的原版材质"),
    field("耐久度",`<input class="input" type="number" min="0" max="99999" step="1" data-bind="durability" value="${esc(node.durability??0)}">`,"0 使用材质默认值"),
    field("装备主色",`<input class="input dragon-color" type="color" data-bind="color" value="${esc(node.color)}">`,"控制自动图标和穿戴贴图，保留手绘图标")
  ].join("") : node.type === "weapon"
    ? `${field("攻击伤害", `<input class="input" type="number" min="0" max="100" step="0.5" data-bind="attackDamage" value="${node.attackDamage ?? 3}">`, "使用钻石剑工具材料；武器可在游戏中攻击并消耗耐久")}
       ${field("攻击速度", `<input class="input" type="number" min="-4" max="4" step="0.1" data-bind="attackSpeed" value="${node.attackSpeed ?? -2.4}">`, "单位为每秒攻击次数基准，默认接近原版剑")}`
    : node.type === "food"
      ? `${field("饥饿恢复", `<input class="input" type="number" min="1" max="20" step="1" data-bind="nutrition" value="${node.nutrition ?? 4}">`, "食用后恢复的饥饿值")}
         ${field("饱和度", `<input class="input" type="number" min="0" max="5" step="0.1" data-bind="saturation" value="${node.saturation ?? 0.6}">`, "食物提供的饱和度倍率")}`
      : "";
  const idField = field(
    "物品 ID",
    `<input class="input" data-bind="id" value="${esc(node.id)}" aria-invalid="${!idOk}">
     ${idOk ? "" : '<span class="form-error">ID 只能用小写字母、数字和下划线</span>'}`,
    `游戏内部名称：${esc(nsOf())}:${esc(node.id)}；配方会用到这个 ID`
  );
  const stackField = field("最大堆叠数量", `<input class="input" type="number" min="1" max="64" data-bind="maxStack" value="${node.maxStack ?? 64}">`, "普通物品通常用 64，武器通常用 1");
  const rarityField = field("稀有度", `<select class="input" data-bind="rarity">${options(RARITY, node.rarity)}</select>`, "影响游戏内名称的颜色");
  const tabs = [[`${nsOf()}:main`, "主物品栏"], ["minecraft:ingredients", "原版材料栏"]];
  if (node.tab && !tabs.some(([value]) => value === node.tab)) tabs.push([node.tab, `当前：${node.tab}`]);
  const tabField = field("创造模式物品栏", `<select class="input" data-bind="tab">${options(tabs, node.tab ?? `${nsOf()}:main`)}</select>`, "决定物品在创造模式哪里显示");
  const textureField = field("默认贴图", `<select class="input" data-bind="texture">${options(TEXTURE_POLICIES, node.texture ?? "seed")}</select>`, "不使用自定义贴图时，决定是否生成彩色占位图");
  return `
  <div class="field-grid">
    ${gear ? '<div class="modal-note wide">装备不可堆叠。可手绘物品栏图标，在下方添加生存配方。</div>' : node.type === "weapon" ? '<div class="modal-note wide">武器（剑）可以直接攻击敌人；攻击属性可在下方修改。</div>' : node.type === "food" ? '<div class="modal-note wide">食物可以直接食用；恢复量可在下方修改。</div>' : '<div class="modal-note wide">先填写游戏内名称；贴图和更多选项可以之后再调整。</div>'}
    ${field("游戏内名称", `<input class="input" data-bind="name" value="${esc(node.name)}" placeholder="例如：蓝宝石" required>`, "玩家在游戏里看到的名称")}
    ${typeFields}
    <div class="field wide texture-card">
      <div><b>物品外观</b><span class="hint">${Array.isArray(node.texturePixels) ? "已设置自定义贴图" : "制作贴图或导入图片；暂时不做也可以使用占位图"}</span></div>
      <button class="btn texture-action" data-act="open-pixel-studio">${Array.isArray(node.texturePixels) ? "编辑贴图" : "制作像素贴图"}<span aria-hidden="true">›</span></button>
    </div>
    ${renderAttachedRecipes(node)}
    ${gear ? advancedOptions("更多设置","装备 ID、稀有度和译名",idField+rarityField) : advancedOptions("更多设置", "物品 ID、堆叠数量、物品栏", `${idField}${stackField}${rarityField}${tabField}${textureField}`)}
  </div>
`;
}
function renderMobForm(node) {
  const idOk = ID_RE.test(node.id);
  const idField = field("生物 ID", `<input class="input" data-bind="id" value="${esc(node.id)}" aria-invalid="${!idOk}">`, `游戏内部名称：${esc(nsOf())}:${esc(node.id)}`);
  const spawnOpen = hasElementPowers(node) && recipesForOutput(node.id + "_spawn_egg").some(({index}) => state.recipeOpen[index]);
  return mobForm(node, idField, state.spec.target, {esc,field,options,advancedOptions,renderAttachedRecipes,spawnOpen});
}
function renderBlockForm(node) {
  const tool = blockTool(node);
  const level = node.requiresTool ? node.toolLevel ?? "any" : "free";
  const idField = field("方块 ID", `<input class="input" data-bind="id" value="${esc(node.id)}" aria-invalid="${!ID_RE.test(node.id)}">`);
  return `
  <div class="field-grid">
    ${field("游戏内名称", `<input class="input" data-bind="name" value="${esc(node.name)}" placeholder="例如红宝石矿" required>`)}
    ${field("发光亮度", `<input class="input" type="number" min="0" max="15" step="1" data-bind="light" value="${node.light ?? 0}">`, "0 不发光，15 最亮")}
    <div class="field wide texture-card">
      <div><b>方块贴图</b><span class="hint">六面共用一张 16 × 16 贴图</span></div>
      <button class="btn texture-action" data-act="open-pixel-studio">${node.texturePixels ? "编辑贴图" : "绘制或导入贴图"} ›</button>
    </div>
    ${field("高效采掘工具", `<select class="input" data-bind="tool">${options([...TOOLS, ["hoe", "锄"]], tool)}</select>`)}
    ${field("掉落条件", `<select class="input" data-bind="harvest" ${tool === "none" ? "disabled" : ""}>${options([["free", "徒手也会掉落"], ["any", "需要对应工具"], ...Object.entries(toolLevels).slice(1)], level)}</select>`, "限制等级时还需用对应工具采掘")}
    ${field("掉落物品", `<input class="input" data-bind="dropItem" list="gameMaterials" value="${esc(node.dropItem ?? "")}" placeholder="默认掉落方块本身">`, "可选本模组或原版物品，每次掉落 1 个")}
    ${field("硬度", `<input class="input" type="number" min="0" max="100" step="0.1" data-bind="hardness" value="${node.hardness ?? 3}">`, "数值越大越难挖")}
    ${renderAttachedRecipes(node)}
    ${advancedOptions("更多设置", "方块 ID", idField)}
  </div>`;
}
function renderFilePlan(node) {
  const files = filesFor(node);
  return `
  <details class="file-plan">
    <summary><b>本内容生成的文件</b><span>${files.length} 项</span></summary>
    <div class="keep-list">
    ${files.map(([p, policy, note]) => `
      <div class="keep-item" title="${esc(POLICY_HINT[policy])}">
        <span class="badge" style="background:var(--bg-3);color:var(--fg-3);padding:0 5px;border-radius:3px;font-size:10px">${esc(POLICY_LABEL[policy])}</span>
        <span style="overflow:hidden;text-overflow:ellipsis">${esc(p)}</span>
        <span class="size" style="margin-left:auto">${esc(note)}</span>
      </div>`).join("")}
    </div>
  </details>
`;
}
// ── 配方编辑器 ─────────────────────────────────────────
// 配方不是「有贴图的节点」，所以走独立表单：有序用 3×3 图案 + 字符映射，
// 无序用材料列表；嵌入内容表单时产物锁定为当前物品、方块或生物生成蛋。
const commonMaterials = {
  "minecraft:amethyst_shard": "紫水晶碎片", "minecraft:glowstone_dust": "萤石粉", "minecraft:sand": "沙子",
  "minecraft:iron_ingot": "铁锭", "minecraft:gold_ingot": "金锭", "minecraft:copper_ingot": "铜锭",
  "minecraft:stick": "木棍", "minecraft:diamond": "钻石", "minecraft:coal": "煤炭",
  "minecraft:stone": "石头", "minecraft:glass": "玻璃", "minecraft:redstone": "红石粉",
  "minecraft:apple": "苹果", "minecraft:wheat": "小麦", "minecraft:sugar": "糖", "minecraft:egg": "鸡蛋"
};
function materialOptions() {
  const entries = new Map([...collection("item"), ...collection("block"), ...collection("mob")].map(n =>
    [recipeOutputId(n), n.name + (hasElementPowers(n) ? "蛋" : n.kind === "mob" ? "生成蛋" : "")]));
  for (const [key, label] of Object.entries(commonMaterials)) entries.set(key, label);
  for (const d of collection("mob").filter(hasElementPowers)) {
    entries.set(d.id + "_spawn_egg", d.name + "生成蛋");
    entries.set(d.id + "_scale", d.name + "鳞");
    entries.set("sky_chime", "呼风铃");
  }
  return entries;
}
function updateMaterials() {
  const version = state.spec.target?.mc;
  if (version && state.materialVersion !== version && window.modwork?.project?.materials) {
    state.materialVersion = version;
    state.vanilla = [];
    state.materialNames = new Map();
    window.modwork.project.materials(version).then(pairs => {
      if (state.materialVersion !== version) return;
      state.materialNames = new Map(pairs);
      state.vanilla = [...state.materialNames.keys()];
      updateMaterials();
    }).catch(() => {});
  }
  let list = el("gameMaterials");
  if (!list) {
    list = document.createElement("datalist");
    list.id = "gameMaterials";
    document.body.append(list);
  }
  const entries = materialOptions();
  const signature = JSON.stringify([...entries]) + version + state.vanilla.length;
  if (list.dataset.key === signature) return;
  list.dataset.key = signature;
  for (const [id, label] of state.materialNames) if (!entries.has(id) && id !== "minecraft:air") entries.set(id, label);
  list.innerHTML = [...entries].map(([key, name]) => `<option value="${esc(key)}" label="${esc(name)}"></option>`).join("");
}
function materialLabel(id) {
  const key = id?.startsWith(nsOf() + ":") ? id.slice(nsOf().length + 1) : id;
  return materialOptions().get(key) || state.materialNames.get(key) || key?.replace(/^minecraft:/, "") || "";
}
const brushes = new WeakMap();
function gridOf(r) {
  return Array.from({ length: 9 }, (_, i) => {
    const ch = r.pattern?.[Math.floor(i / 3)]?.[i % 3];
    return !ch || ch === " " ? "" : r.key?.[ch] ?? "";
  });
}
function setGrid(r, grid) {
  const refs = [...new Set(grid.filter(Boolean))];
  const symbol = value => value ? "ABCDEFGHI"[refs.indexOf(value)] : " ";
  const rows = [0, 3, 6].map(i => grid.slice(i, i + 3).map(symbol).join(""));
  while (rows.length && !rows.at(-1).trim()) rows.pop();
  r.pattern = rows;
  r.key = Object.fromEntries(refs.map(ref => [symbol(ref), ref]));
}
function recipeMaterials(r, index) {
  const shaped = r.type === "shaped";
  const brush = brushes.get(r) ?? "";
  const entries = materialOptions();
  const chips = [...entries.keys()].slice(0, 6).map(id =>
    `<button class="mat-chip" data-act="choose-material" data-value="${esc(id)}" title="${esc(id)}">${esc(entries.get(id))}</button>`).join("");
  const button = (act, label) => `<button class="btn" data-act="${act}">${label}</button>`;
  const slots = shaped ? gridOf(r) : materials(r);
  const cells = slots.map((id, i) => {
    const node = [...collection("item"), ...collection("block")].find(n => id && fullId(nsOf(), id) === fullId(nsOf(), n.id));
    const icon = node?.texturePixels ? `<img alt="" src="${textureFor(node)}">` : "";
    return `<button class="material-slot ${id ? "filled" : ""}" data-act="recipe-slot" data-slot="${i}"
      title="${esc(id || "空位")}" aria-label="第 ${i + 1} 格 ${esc(materialLabel(id) || "空位")}">${icon}<span>${esc(materialLabel(id) || "＋")}</span>${shaped ? "" : " ×"}</button>`;
  }).join("");
  return `<div class="field wide ingredient-editor" data-matrix="${index}">
    <label>${shaped ? "选择材料，点击格子摆放" : "选择材料，按份添加"}</label>
    <div class="material-picker">
      <input class="input" list="gameMaterials" data-brush value="${esc(brush)}" placeholder="选材料或输入 ID，例如 minecraft:iron_ingot">
      ${shaped ? button("erase-material", "橡皮擦") : button("append-material", "＋ 添加")}
      ${button("clear-materials", "清空")}
    </div>
    <div class="material-chips">${chips}</div>
    <div class="${shaped ? "craft-matrix" : "material-chips"}">${cells}</div>
    <span class="hint">${shaped ? "同种材料可连续摆放。选橡皮擦后点击格子清除。" : "同种材料可以重复添加，点击已添加的材料移除一份。最多 9 份。"}</span>
  </div>`;
}
function editMatrix(t, action) {
  const root = t.closest("[data-matrix]");
  const recipe = state.spec.recipes[Number(root.dataset.matrix)];
  const field = root.querySelector("[data-brush]");
  const value = field.value.trim();
  if (action === "pick") {
    field.value = t.dataset.value ?? "";
    brushes.set(recipe, field.value);
    field.placeholder = field.value ? "" : "橡皮擦已启用，点击格子清除";
    field.focus();
    return;
  }
  if (action === "clear") {
    if (recipe.type === "shaped") setGrid(recipe, []);
    else recipe.ingredients = [];
  } else if (action === "add") {
    if (!value || recipe.ingredients.length >= 9) {
      field.setCustomValidity(value ? "最多添加 9 份材料" : "请先选择材料");
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
    recipe.ingredients.push(value);
  } else if (recipe.type === "shaped") {
    const grid = gridOf(recipe);
    if (!value && !grid[t.dataset.slot]) { field.focus(); return; }
    grid[t.dataset.slot] = value;
    setGrid(recipe, grid);
  } else recipe.ingredients.splice(Number(t.dataset.slot), 1);
  brushes.set(recipe, value);
  state.dirty = true;
  state.recipeOpen[Number(root.dataset.matrix)] = true;
  render();
}
function recipeResultOptions(current) {
  const list = [
    ...(state.spec.items ?? []).map((i) => [i.id, `${i.id}（物品）`]),
    ...(state.spec.blocks ?? []).map((b) => [b.id, `${b.id}（方块）`]),
    ...collection("mob").flatMap(m => [
      [m.id + "_spawn_egg", (m.name ?? m.id) + " 生成蛋"],
      ...(hasElementPowers(m) ? [[m.id + "_egg", (m.name ?? m.id) + "蛋"]] : [])
    ])
  ];
  if (current && !list.some(([v]) => v === current)) list.push([current, `${current}（未声明）`]);
  return options(list, current);
}
function renderAttachedRecipes(node, spawn = false) {
  const outputId = spawn ? node.id + "_spawn_egg" : recipeOutputId(node);
  const related = recipesForOutput(outputId);
  const ownerLabel = !spawn && hasElementPowers(node) ? "孵化蛋" : node.kind === "mob" ? "生物生成蛋" : node.kind === "block" ? "方块" : "物品";
  return `<section class="field wide recipe-module" data-output-role="${spawn ? "spawn" : "primary"}">
    <div class="recipe-module-head">
      <div><b>获取方式</b><span>为${ownerLabel}添加工作台、熔炉或营火配方</span></div>
      <button class="btn recipe-add" data-act="add-recipe">＋ 添加配方</button>
    </div>
    ${related.length === 0
      ? `<div class="recipe-empty">还没有配方。添加后，填写所需材料即可。</div>`
      : `<div class="recipe-list">${related.map(({ recipe, index }) => `
        <details class="recipe-card" data-recipe-details="${index}" ${state.recipeOpen[index] ? "open" : ""}>
          <summary><span class="badge">${esc(recipeTypes[recipe.type] ?? recipe.type)}</span><span class="recipe-card-name">${esc(recipe.id)}</span><span class="recipe-yield">× ${esc(recipe.result?.count ?? 1)}</span></summary>
          <div class="recipe-card-body">
            <div class="recipe-card-toolbar"><span data-recipe-owner-output>产物：${esc(nsOf())}:${esc(outputId)}</span><button class="btn ghost" data-act="delete-item-recipe" data-recipe-index="${index}">删除配方</button></div>
            ${renderRecipeForm(recipe, { index, ownerOutput: outputId })}
          </div>
        </details>`).join("")}</div>`}
  </section>`;
}
function renderRecipeForm(recipe, { index, ownerOutput } = {}) {
  const fields = [];
  const recipeAttr = (path) => `${index === undefined ? "" : `data-recipe-index="${index}" `}data-recipe="${esc(path)}"`;
  fields.push(field("配方标识",
    `<input class="input" ${recipeAttr("id")} value="${esc(recipe.id)}" aria-invalid="false" placeholder="ruby_block">
     <div class="field-hint">小写字母开头，会写进 data/${esc(nsOf())}/recipe/&lt;id&gt;.json</div>`));
  fields.push(field("制作方式", `<select class="input" ${recipeAttr("type")}>${options(Object.entries(recipeTypes), recipe.type)}</select>`));
  if (isCooking(recipe.type)) {
    fields.push(field("原料", `<input class="input" list="gameMaterials" ${recipeAttr("source")} value="${esc(recipe.ingredients?.[0] ?? "")}" placeholder="选择一种原料">`, "选择本模组或原版物品"));
    fields.push(field("烧炼时间（刻）", `<input class="input" type="number" min="1" step="1" ${recipeAttr("time")} value="${esc(recipe.cookingtime ?? cookingTypes[recipe.type][1])}">`, "20 刻约为 1 秒"));
    if (recipe.type !== "campfire_cooking") fields.push(field("经验值", `<input class="input" type="number" min="0" step="0.05" ${recipeAttr("xp")} value="${esc(recipe.experience ?? 0.35)}">`));
  } else {
    fields.push(recipeMaterials(recipe, index));
  }
  fields.push(field("配方书", `<select class="input" ${recipeAttr("unlock")}>${options([["auto","获得任一材料时解锁"],["off","不自动解锁"]], recipe.unlock === false ? "off" : "auto")}</select>`));
  fields.push(ownerOutput === undefined
    ? field("产出物品", `<select class="input" ${recipeAttr("resultItem")}>${recipeResultOptions(recipe.result?.item)}</select>`)
    : field("产出物品", `<div class="recipe-fixed-result"><code data-recipe-fixed-output>${esc(nsOf())}:${esc(ownerOutput)}</code><span>自动关联当前内容</span></div>`));
  if (!isCooking(recipe.type)) fields.push(field("产出数量",
    `<input class="input" type="number" min="1" max="64" ${recipeAttr("resultCount")} value="${esc(recipe.result?.count ?? 1)}">`, "不能超过物品的最大堆叠数"));
  return `<div class="${ownerOutput === undefined ? "editor-body" : "recipe-editor"}">
    ${ownerOutput === undefined ? `<div class="editor-head">
      <div class="editor-title">${esc(recipe.id)}</div>
      <div class="editor-sub">${esc(recipe.type === "shaped" ? "有序配方" : "无序配方")}</div>
    </div>` : ""}
    <div class="field-grid recipe-fields">${fields.join("")}</div>
  </div>`;
}
// 配方字段写入：统一在这里夹取与清洗，避免碎片逻辑散落在监听器里
function applyRecipeField(recipe, path, raw) {
  if (path === "id") {
    if (!ID_RE.test(raw)) return false;
    const old = recipe.id;
    recipe.id = raw;
    if (state.selection.kind === "recipe" && state.selection.id === old) state.selection.id = raw;
    return true;
  }
  if (path === "type") {
    if (!Object.hasOwn(recipeTypes, raw)) return false;
    const refs = materials(recipe).filter(Boolean);
    if (isCooking(raw) && (refs.length > 1 || recipe.result.count > 1) &&
        !window.confirm("烧炼每次只用一份原料，产出一个物品。切换后仅保留第一种原料，继续切换吗？")) return false;
    recipe.type = raw;
    if (raw === "shaped") {
      setGrid(recipe, Array.from({ length: 9 }, (_, i) => refs[i] ?? ""));
      delete recipe.ingredients;
    } else {
      delete recipe.pattern;
      delete recipe.key;
      recipe.ingredients = isCooking(raw) ? refs.slice(0, 1) : refs;
    }
    if (isCooking(raw)) {
      recipe.cookingtime = cookingTypes[raw][1];
      recipe.experience = raw === "campfire_cooking" ? 0 : 0.35;
      recipe.result.count = 1;
    } else {
      delete recipe.cookingtime;
      delete recipe.experience;
    }
    return true;
  }
  if (path === "unlock") { recipe.unlock = raw !== "off"; return true; }
  if (path === "source") { recipe.ingredients = raw.trim() ? [raw.trim()] : []; return true; }
  if (path === "time" || path === "xp") {
    if (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0 ||
        (path === "time" && (!Number.isInteger(Number(raw)) || Number(raw) < 1))) return false;
    recipe[path === "time" ? "cookingtime" : "experience"] = Number(raw);
    return true;
  }
  if (path === "resultItem") {
    recipe.result = { ...(recipe.result ?? { count: 1 }), item: raw };
    return true;
  }
  if (path === "resultCount") {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1 || n > 64) return false;
    recipe.result = { ...(recipe.result ?? { item: "" }), count: Math.round(n) };
    return true;
  }
  return false;
}
function renderEditor() {
  updateMaterials();
  const node = selected();
  if (!node) {
    el("editor").innerHTML = `
      <div class="empty-guide">
        <div class="empty-guide-mark">＋</div>
        <h2>开始制作你的模组</h2>
        <p>从上方“目标”开始，依次完成工程、内容、生成、检查、构建和试玩。</p>
        <div class="empty-guide-actions">
          <button class="btn primary" data-act="add-item">新建内容</button>
        </div>
        <div class="empty-guide-flow"><span>目标与工程</span><i>›</i><span>编辑内容</span><i>›</i><span>生成与检查</span><i>›</i><span>构建、试玩、发布</span></div>
      </div>`;
    return;
  }
  const formOf = node.kind === "item" ? renderItemForm : node.kind === "block" ? renderBlockForm : node.kind === "mob" ? renderMobForm : renderRecipeForm;
  const kindLabel = isGear(node) ? (node.type==="tool"?"工具":"盔甲") : node.kind === "item" ? (node.type === "weapon" ? "武器" : node.type === "food" ? "食物" : "物品") : node.kind === "block" ? "方块" : node.kind === "mob" ? "生物" : "配方";
  const form = node.kind === "recipe"
    ? renderRecipeForm(node, { index: (state.spec.recipes ?? []).indexOf(node) })
    : formOf(node);
  const body = state.mode === "form"
    ? form + renderFilePlan(node) +
      `<div style="padding:0 16px 18px">
         <button class="btn ghost" data-act="delete-node" style="color:var(--danger)">删除此${kindLabel}</button>
       </div>`
    : `<div class="code">${highlightJson(generatedJson(node))}</div>
     <div class="hint" style="margin-top:10px;color:var(--fg-3);font-size:11px">
       代码视图只读。复杂逻辑请直接改工程里的 Java，生成器不会碰标记区域外的代码。
     </div>`;
  el("editor").innerHTML = `
  <div class="tabs">
    <button class="tab" aria-selected="${state.mode === "form"}" data-act="mode" data-mode="form">
      表单<span class="ext">${kindLabel}</span>
    </button>
    <button class="tab" aria-selected="${state.mode === "code"}" data-act="mode" data-mode="code">
      ${esc(node.id)}<span class="ext">.json</span>
    </button>
  </div>
  <div class="editor-body">
    <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:16px">
      <b style="font-size:15px">${esc(node.kind === "recipe" ? node.id : (node.name ?? node.id ?? ""))}</b>
      <code style="color:var(--fg-3)">${esc(nsOf())}:${esc(node.id)}${node.kind === "recipe" ? "（合成配方）" : node.kind === "mob" ? "（生物）" : ""}</code>
    </div>
    <div class="quick-guide"><b>制作流程</b><span>编辑后生成文件，检查通过后构建 JAR，再启动游戏试玩。</span></div>
    ${body}
  </div>
`;
}
function renderPreview(node) {
  if (node.kind === "mob") return `<div class="stage"><span class="stage-tag">生物示意</span>${portrait(node)}</div><div class="review-note">${hasElementPowers(node) ? esc(dragonGuide(node)) : "普通生物 · 使用生成蛋放置"}</div>`;
  // 配方没有贴图，别去碰 textureFor（缺 color 会在 shade 里炸），直接给一张配方格示意
  if (node.kind === "recipe") {
    const cells = node.type === "shaped"
      ? (node.pattern ?? []).flatMap((row) => String(row).padEnd(3, " ").slice(0, 3).split(""))
      : (node.ingredients ?? []).slice(0, 9);
    const items = cells.map((ch) => `<div class="cell">${esc(String(ch).trim())}</div>`).join("");
    return `
  <div class="stage">
    <span class="stage-tag">合成示意</span>
    <div class="recipe-grid">${items}</div>
    <span class="stage-meta">${esc(node.id)}</span>
  </div>
  <div class="hint" style="color:var(--fg-3);font-size:11px;margin-top:8px;line-height:1.5">
    ${node.type === "shaped"
      ? "格子里的字符对应下面的材料表；空格表示不占位。产物数量见「产出数量」。"
      : "无序合成只校验材料与数量，摆放位置无关。"}
  </div>
`;
  }
  const tex = textureFor(node);
  // 物品是 16×16 平面精灵（游戏里物品栏就是这样），只有方块才画六面立方体。
  // 旧版两种都画立方体，物品看起来像方块，容易被误认为产物是方块模型。
  const isBlock = node.kind === "block";
  const stage = isBlock
    ? `<div class="cube">
      ${`<div class="face f-front" style="background-image:url('${tex}')"></div>`}
      ${`<div class="face f-back" style="background-image:url('${tex}')"></div>`}
      ${`<div class="face f-right" style="background-image:url('${tex}')"></div>`}
      ${`<div class="face f-left" style="background-image:url('${tex}')"></div>`}
      ${`<div class="face f-top" style="background-image:url('${tex}')"></div>`}
      ${`<div class="face f-bottom" style="background-image:url('${tex}')"></div>`}
    </div>`
    : `<div class="sprite" style="background-image:url('${tex}')"></div>`;
  return `
  <div class="stage">
    <span class="stage-tag">\u8FD1\u4F3C\u9884\u89C8</span>
    ${stage}
    <span class="stage-meta">${esc(node.id)}</span>
  </div>
  <div class="hint" style="color:var(--fg-3);font-size:11px;margin-top:8px;line-height:1.5">
    ${isBlock
      ? "\u53EA\u4FDD\u8BC1\u57FA\u7840\u6A21\u578B\u5143\u7D20\u548C\u5355\u5C42\u7236\u6A21\u578B\u7684\u5F62\u72B6\u3001\u8D34\u56FE\u6B63\u786E\u3002\u591A\u53D8\u4F53\u6761\u4EF6\u3001\u751F\u7269\u7FA4\u7CFB\u67D3\u8272\u3001\u624B\u6301\u663E\u793A\u53D8\u6362\u90FD\u4E0D\u652F\u6301\u3002"
      : "\u5E73\u9762 16\xD716 \u7CBE\u7075\uFF08\u6E38\u620F\u5185\u7269\u54C1\u680F\u5C31\u662F\u8FD9\u4E2A\u89C6\u89D2\uFF09\u3002\u5B9E\u9645\u663E\u793A\u53D6\u51B3\u4E8E models/item/<id>.json \u91CC\u5F15\u7528\u7684\u6A21\u578B\u3002"
    }
  </div>
`;
}
function renderDiags() {
  const sev = { error: 0, warn: 1, info: 2 };
  const list = [...state.diags].sort((a, b) => sev[a.level] - sev[b.level]);
  return `
  <div class="pane-title">
    <span>\u8BCA\u65AD</span><span class="count">${list.length}</span>
  </div>
  <div class="review-note">${state.checking ? "正在检查…" : !state.project ? "打开工程后开始检查" : state.dirty ? "当前为编辑中的内容，生成后再检查文件" : state.lintReady ? `${list.filter(d=>d.level === "error").length} 个错误 · ${list.filter(d=>d.level === "warn").length} 条建议` : "等待检查"}</div>
  ${list.map((d, i) => `
    <div class="diag" data-act="diag" data-i="${i}">
      <div class="sev ${d.level}"></div>
      <div class="diag-main">
        <div class="diag-code">${esc(DIAG_LABEL[d.code] ?? d.code)}</div>
        <div class="diag-msg">${esc(d.message)}</div>
        <div class="diag-file">${esc(d.file ?? d.rel ?? "")}</div>
      </div>
      ${d.anchor ? '<button class="diag-act">定位 ›</button>' : ""}
    </div>`).join("")}
`;
}
function renderInspector() {
  const node = selected();
  el("inspector").innerHTML = `
  <div class="pane">
    <div class="pane-title"><span>预览</span><span class="count">${node?.kind === "mob" ? (isDragon(node) ? "龙型生物" : "人形") : "16×16"}</span></div>
    ${node ? renderPreview(node) : ""}
  </div>
  <div class="pane" id="diagnosticsPane">${renderDiags()}</div>
  ${renderMetrics()}
  <div class="pane">
    <div class="pane-title"><span>\u4FDD\u7559\u8D44\u4EA7</span><span class="count">${state.kept.length}</span></div>
    <div class="hint" style="color:var(--fg-3);font-size:11px;margin-bottom:8px">
      \u5360\u4F4D\u7B56\u7565\u4E0B\u751F\u6210\u5668\u6C38\u4E0D\u5220\u9664\u8FD9\u4E9B\u6587\u4EF6\uFF0C\u9700\u8981\u4F60\u624B\u52A8\u786E\u8BA4\u3002
    </div>
    <div class="keep-list">
      ${state.kept.length === 0
        ? `<div class="hint" style="color:var(--fg-3);font-size:11.5px">${state.keptReady ? "\u6CA1\u6709\u88AB\u4FDD\u7559\u7684\u5360\u4F4D\u8D44\u4EA7" : "\u8BFB\u53D6\u4E2D\u2026"}</div>`
        : state.kept.map((k) => `
        <div class="keep-item" title="${esc(k.rel)}">
          <span style="overflow:hidden;text-overflow:ellipsis">${esc(k.rel.split("/").pop())}</span>
          <span class="size">${esc(String(Math.round(k.bytes / 1024 * 10) / 10))} KB</span>
        </div>`).join("")}
    </div>
  </div>
  ${renderTemplates()}
  ${renderBackups()}
`;
}
function renderConsole() {
  const c = el("console");
  c.dataset.open = String(state.consoleOpen);
  const lines = state.consoleLines ?? [
    { t: "\u8FD8\u6CA1\u6709\u6784\u5EFA\u8BB0\u5F55\u3002\u70B9\u53F3\u4E0A\u89D2\u300C\u6784\u5EFA\u300D\u8DD1\u4E00\u6B21\u3002", c: "dim" }
  ];
  // 产物只认后端 verifyArtifact 校验过的 artifact.json 结果，不在前端猜路径
  const art = !state.dirty && state.workflowStatus.builtSnapshot === workflowSnapshot() && state.workflowArtifact?.ok ? state.workflowArtifact : null;
  const status = state.build.running
    ? `<span style="color:var(--warn)">${state.build.mode === "run" ? "\u5BA2\u6237\u7AEF\u8FD0\u884C\u4E2D\u2026\uFF08\u5173\u6389\u6E38\u620F\u5C31\u7ED3\u675F\uFF09" : "\u6784\u5EFA\u4E2D\u2026"}</span>`
    : state.build.result
      ? `<span style="color:${state.build.result.ok ? "var(--accent)" : "var(--danger)"}">
         ${state.build.result.mode === "run"
            ? (state.build.result.ok ? (state.build.result.modLoaded ? "\u6A21\u7EC4\u5DF2\u52A0\u8F7D" : "\u5BA2\u6237\u7AEF\u5DF2\u9000\u51FA") : "\u8FD0\u884C\u5931\u8D25")
            : (state.build.result.ok ? "\u6784\u5EFA\u6210\u529F" : "\u6784\u5EFA\u5931\u8D25")} \xB7 ${state.build.result.seconds ?? "?"} \u79D2
       </span>`
      : '<span style="color:var(--fg-3)">\u672A\u6784\u5EFA</span>';
  c.innerHTML = `
  <div class="console-head">
    <div class="seg">
      ${CONSOLE_TABS.map(([k, label]) => `
        <button aria-selected="${state.consoleTab === k}" data-act="console-tab" data-tab="${k}">
          ${label}
        </button>`).join("")}
    </div>
    <span>${esc(currentTarget().id)}</span>
    <span class="spacer" style="flex:1"></span>
    ${art ? `<span class="artifact-chip" title="${esc(art.path)}">${esc(art.path.split(/[\\/]/).pop() ?? "产物")} \xB7 ${(Math.max(1, Math.round((art.sizeBytes ?? 0) / 102.4)) / 10).toFixed(1)} KB</span>
      <button class="diag-act" data-act="reveal-artifact" title="\u5728\u8D44\u6E90\u7BA1\u7406\u5668\u91CC\u5B9A\u4F4D\u5230 jar">\u6253\u5F00\u76EE\u5F55</button>
      <button class="diag-act" data-act="copy-artifact" title="\u590D\u5236 jar \u7684\u5B8C\u6574\u8DEF\u5F84">\u590D\u5236\u8DEF\u5F84</button>` : ""}
    <button class="diag-act" data-act="clear-log" title="\u6E05\u7A7A\u63A7\u5236\u53F0\uFF08\u4E0D\u5F71\u54CD\u6784\u5EFA\uFF09">\u6E05\u7A7A</button>
    <button class="diag-act" data-act="export-log" title="\u628A\u5F53\u524D\u63A7\u5236\u53F0\u5185\u5BB9\u5B58\u6210 txt">\u5BFC\u51FA</button>
    ${status}
  </div>
  <div class="console-body" id="consoleBody">
    ${lines.map((l) => `<div class="console-line ${l.c ?? ""}">${esc(l.t) || "&nbsp;"}</div>`).join("")}
    ${state.build.running ? '<div class="console-line console-caret"></div>' : ""}
  </div>
`;
  const body = el("consoleBody");
  if (body) body.scrollTop = body.scrollHeight;
}
function appendConsoleLine(text, kind = "") {
  const next = [...state.consoleLines ?? [], { t: text, c: kind }];
  state.consoleLines = next.slice(-400);
  renderConsole();
}
let reviewId = 0;
async function refreshLint() {
  if (!state.project || !window.modwork?.lint) return false;
  const token = ++reviewId;
  const snapshot = workflowSnapshot();
  state.checking = true;
  state.lintReady = false;
  renderTopbar();
  renderWorkflow();
  renderInspector();
  try {
    const r = await window.modwork.lint(state.dirty ? state.spec : null);
    if (token !== reviewId || snapshot !== workflowSnapshot()) return false;
    if (!r?.ok) throw new Error(r?.reason || "工程检查失败");
    const combined = [...state.generationDiags, ...(r.diagnostics ?? [])];
    state.diags = [...new Map(combined.map(d => [[d.code, d.rel, d.message].join("|"), { ...d, file: d.rel ?? "" }])).values()];
    state.reviewedSnapshot = snapshot;
    state.lintReady = true;
    return !state.diags.some(d => d.level === "error");
  } catch (err) {
    if (token !== reviewId || snapshot !== workflowSnapshot()) return false;
    state.diags = [{ level: "error", code: "CHECK_FAILED", message: String(err?.message ?? err) }];
    state.reviewedSnapshot = snapshot;
    return false;
  } finally {
    if (token === reviewId) {
      state.checking = false;
      renderTopbar();
      renderWorkflow();
      renderRail();
      renderInspector();
      if (["review","publish"].includes(state.modal)) renderModal();
    }
  }
}
function showReview() {
  state.modal = "review";
  renderModal();
}
function renderReview() {
  const repairs=state.checking ? [] : recipeRepairs(state.spec,new Set(state.vanilla)).changes;
  return `<div class="modal review-modal">
    <div class="modal-head"><div><div class="modal-title">工程检查</div><div class="modal-sub">${state.dirty ? "检查当前编辑的内容" : "检查材料来源、配方和工程资源"}</div></div>
    <button class="btn ghost" data-act="close-modal" aria-label="关闭">✕</button></div>
    <div class="modal-body">${renderDiags()}
    ${repairs.length ? `<section class="recipe-fixes"><h4>可修复的配方问题</h4>
      <ul>${repairs.map(change=>`<li>${esc(change)}</li>`).join('')}</ul>
      <button class="btn" data-act="repair-recipes">修复并重新检查草稿</button>
      <p class="hint">确认后再生成文件。未识别的材料会保留，供手动选择。</p></section>` : ''}</div>
    <div class="modal-foot"><span>建议不影响构建。点击带定位的条目即可修改。</span>
    <button class="btn primary" data-act="close-modal">返回编辑</button></div></div>`;
}
async function prepareAction() {
  if (state.generating || state.build.running || state.checking) return false;
  if (!state.project) { handlers["open-project"](); return false; }
  const snapshot = workflowSnapshot();
  if (state.dirty || state.workflowStatus.generatedSnapshot !== snapshot) {
    if (!await handlers.generate()) return false;
  } else if (!await refreshLint()) {
    if (snapshot === workflowSnapshot()) showReview();
    return false;
  }
  return !state.dirty && !state.build.running && snapshot === workflowSnapshot();
}
function refreshBackups() {
  if (!window.modwork || !window.modwork.backup) return;
  window.modwork.backup.list().then((r) => {
    state.backups = (r && r.ok && r.items) || [];
    state.backupsReady = true;
    renderInspector();
  }).catch((e) => {
    appendConsoleLine(`读取历史版本失败：${e?.message ?? e}`, "err");
    state.backupsReady = true;
    renderInspector();
  });
}
function refreshKept() {
  if (!window.modwork?.project?.keptAssets) {
    state.kept = [];
    state.keptReady = true;
    renderInspector();
    return;
  }
  window.modwork.project.keptAssets().then((r) => {
    state.kept = (r && r.ok && r.items) || [];
    state.keptReady = true;
    if (r && !r.ok) appendConsoleLine(`\u4FDD\u7559\u8D44\u4EA7\u8BFB\u53D6\u5931\u8D25\uFF1A${r.error}`, "err");
    renderInspector();
  }).catch((e) => {
    state.kept = [];
    state.keptReady = true;
    appendConsoleLine(`\u4FDD\u7559\u8D44\u4EA7\u8BFB\u53D6\u5931\u8D25\uFF1A${e?.message ?? e}`, "err");
    renderInspector();
  });
}
function refreshTemplates() {
  if (!window.modwork || !window.modwork.template) {
    state.templates = [];
    state.templatesReady = true;
    return;
  }
  window.modwork.template.list().then((r) => {
    state.templates = (r && r.ok && r.items) || [];
    state.trustedKeys = (r && r.trustedKeys) || 0;
    state.templatesReady = true;
    renderInspector();
  }).catch((e) => {
    appendConsoleLine(`读取模板包失败：${e?.message ?? e}`, "err");
    state.templates = [];
    state.templatesReady = true;
    renderInspector();
  });
}
/** 指标面板：只读汇总，拉不到就降级成一句话，不阻塞其它面板 */
function refreshMetrics() {
  if (!window.modwork || !window.modwork.metrics) {
    state.metrics = null;
    state.metricsReady = true;
    state.metricsBusy = false;
    return;
  }
  state.metricsBusy = true;
  window.modwork.metrics.summary({ days: state.metricsDays }).then((r) => {
    state.metrics = (r && r.ok && r.metrics) || null;
    state.metricsError = r && !r.ok ? r.error || r.reason || null : null;
    state.metricsReady = true;
    state.metricsBusy = false;
    renderInspector();
  }).catch((err) => {
    state.metrics = null;
    state.metricsError = String(err && err.message);
    state.metricsReady = true;
    state.metricsBusy = false;
    renderInspector();
  });
}
function diffLines(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i2 = n - 1; i2 >= 0; i2--) {
    for (let j2 = m - 1; j2 >= 0; j2--) {
      dp[i2][j2] = a[i2] === b[j2] ? dp[i2 + 1][j2 + 1] + 1 : Math.max(dp[i2 + 1][j2], dp[i2][j2 + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", text: a[i++] });
    } else {
      out.push({ type: "add", text: b[j++] });
    }
  }
  while (i < n) out.push({ type: "del", text: a[i++] });
  while (j < m) out.push({ type: "add", text: b[j++] });
  return out;
}
function diffColumn(title, sub, base, side) {
  const lines = diffLines(base, side);
  return `
  <div class="diff-col">
    <div class="diff-head"><b>${title}</b><span>${sub}</span></div>
    <div class="diff-box">
      ${lines.map((l) => `
        <div class="diff-line ${l.type}">
          <span class="g">${l.type === "add" ? "+" : l.type === "del" ? "\u2212" : ""}</span>
          <span>${esc(l.text) || "&nbsp;"}</span>
        </div>`).join("")}
    </div>
  </div>`;
}
function renderConflictModal() {
  const list = state.conflictList ?? [];
  const idx = Math.min(state.conflictIndex ?? 0, Math.max(0, list.length - 1));
  const cur = list[idx] ?? null;
  // 冲突数据来自 generate 的返回值（planMerge 的三方原文），不是示例常量。
  // 后端没能给出 base 时（首次写入就没有 base 文件），三栏里那一栏显式写明原因。
  const head = cur
    ? `<div class="modal-title">解决冲突 · 区域 <code>${esc(cur.region)}</code></div>
       <div class="modal-sub">${esc(cur.rel)}</div>`
    : `<div class="modal-title">没有待解决的冲突</div>
       <div class="modal-sub">下一次生成如果发现区域被改过，会在这里列出</div>`;
  const tabs = list.length > 1
    ? `<div class="modal-note" style="margin-bottom:10px">共 ${list.length} 个冲突：
        ${list.map((c, i) => `<button class="btn ghost" data-act="conflict-pick" data-i="${i}"
          style="${i === idx ? "border-color:var(--accent);color:var(--accent)" : ""}">${esc(c.rel.split("/").pop())}</button>`).join(" ")}
       </div>`
    : "";
  const diff = cur ? `
      <div class="diff">
        ${diffColumn("上次生成", "生成器写入的", cur.base ?? "", cur.base ?? "")}
        ${diffColumn("当前磁盘", "你的版本", cur.base ?? "", cur.current ?? "")}
        ${diffColumn("本次生成", "即将写入", cur.base ?? "", cur.next ?? "")}
      </div>` : "";
  return `
  <div class="modal" style="width:min(1080px,100%)">
    <div class="modal-head">
      <div>${head}</div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">✕</button>
    </div>
    <div class="modal-body">${tabs}${diff}</div>
    <div class="modal-foot">
      <span style="font-size:11.5px;color:var(--fg-3)">冲突是默认结果：不确认就不会写入，也不会偷偷用掉备份。</span>
      <div class="spacer" style="flex:1"></div>
      <button class="btn" data-act="conflict-keep">保留我的（承认现状为基线）</button>
      <button class="btn primary" data-act="conflict-accept" ${cur ? "" : "disabled"}>用生成的覆盖</button>
    </div>
  </div>`;
}
function renderTargetsModal() {
  const loaders = ["fabric", "forge", "neoforge"];
  const cur = currentTarget();
  const loader = state.targetPickerLoader;
  const list = loader
    ? targets.filter((t) => t.loader === loader).sort((a, b) => b.mc.localeCompare(a.mc, "en", { numeric: true }))
    : [];
  const install = state.minecraftInstall;
  const installNote = install?.running
    ? `<div class="modal-note target-progress">${install.phase === "download" ? `正在下载 Minecraft ${esc(install.mc)} 原版客户端：${install.percent === null ? "正在连接官方源…" : `${install.percent}%`}${install.receivedMb !== undefined ? `（${install.receivedMb} / ${install.totalMb ?? "?"} MB）` : ""}` : install.phase === "verify" ? `正在校验 Minecraft ${esc(install.mc)} 客户端文件…` : `正在检查 Minecraft ${esc(install.mc)} 本体文件…`}</div>`
    : install?.error
      ? `<div class="modal-note target-error">Minecraft ${esc(install.mc)} 本体准备失败：${esc(install.error)}</div>`
      : state.minecraftStatusError
        ? `<div class="modal-note target-error">读取本地游戏文件失败：${esc(state.minecraftStatusError)}</div>`
        : "";
  const body = loader
    ? `<div class="target-loader-head">
         <button class="btn ghost" data-act="target-back">\u2190 \u52A0\u8F7D\u5668</button>
         <b>${esc(loader)}</b>
       </div>
       <div class="target-list">
       ${list.map((t) => {
         const ready = state.minecraftVersions?.[t.mc]?.available === true;
         const selectable = targetSelectable(t);
         const busy = install?.running === true;
         const canClick = selectable && !busy;
         const label = LEVEL_LABEL[t.level] ?? t.level;
         const cacheLabel = !selectable
           ? "\u5F53\u524D\u76EE\u6807\u4E0D\u53EF\u9009\u62E9"
           : ready ? "\u672C\u4F53\u5DF2\u7F13\u5B58\uFF0C\u70B9\u51FB\u6821\u9A8C\u5E76\u9009\u4E2D" : "\u672C\u4F53\u672A\u4E0B\u8F7D\uFF0C\u70B9\u51FB\u81EA\u52A8\u4E0B\u8F7D";
         return `<button type="button" class="target target-version" ${canClick ? 'data-act="select-target-version"' : "disabled aria-disabled=\"true\""}
                  data-id="${esc(t.id)}" data-level="${t.level}" aria-selected="${t.id === cur.id}">
           <span class="lvl ${t.level}">${esc(label)}</span>
           <span class="target-version-main">
             <span class="target-name">\u6E38\u620F ${esc(t.mc)}</span>
             <span class="target-combo">Java ${t.combo.java} \xB7 ${esc(t.combo.plugin)} \xB7 Gradle ${esc(t.combo.gradle)} \xB7 ${esc(MAPPING_LABEL[t.combo.mappings] ?? t.combo.mappings)}</span>
           <span class="target-note">${esc(t.loader === "neoforge" ? "可以准备游戏文件，当前 Java 生成模板仅适用于 Fabric。" : t.note)}</span>
             <span class="target-cache ${ready ? "ready" : ""}">${cacheLabel}</span>
           </span>
           <span class="target-version-meta"><span>${esc(t.combo.loaderVersion)}</span>${t.id === cur.id ? '<span class="target-current">\u5F53\u524D\u76EE\u6807</span>' : ""}</span>
         </button>`;
       }).join("")}
       </div>`
    : `<div class="target-loader-list">
       ${loaders.map((name) => {
         const count = targets.filter((t) => t.loader === name).length;
         const isCurrent = cur.loader === name;
         return `<button type="button" class="target-loader" data-act="pick-target-loader" data-loader="${name}" aria-selected="${isCurrent}">
           <span><span class="target-loader-name">${name}</span>${isCurrent ? '<span class="target-current">\u5F53\u524D</span>' : ""}</span>
           <span class="target-loader-count">${count} \u4E2A\u6E38\u620F\u7248\u672C <b>\u203A</b></span>
         </button>`;
       }).join("")}
       </div>`;
  return `
  <div class="modal" style="width:min(680px,100%)">
    <div class="modal-head">
      <div>
        <div class="modal-title">\u6784\u5EFA\u76EE\u6807</div>
        <div class="modal-sub">${loader ? `\u9009\u62E9 ${esc(loader)} \u7684 Minecraft \u6E38\u620F\u7248\u672C` : "\u5148\u9009\u52A0\u8F7D\u5668\uFF0C\u518D\u9009\u6E38\u620F\u7248\u672C"}</div>
      </div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">\u2715</button>
    </div>
    <div class="modal-body">${installNote}${body}</div>
    <div class="modal-foot">
      <span style="font-size:11.5px;color:var(--fg-3)">
        ${loader ? "\u70B9\u51FB\u53EF\u9009\u76EE\u6807\u4F1A\u6821\u9A8C\u672C\u4F53\u5E76\u9009\u4E2D\uFF1B\u7F3A\u5931\u65F6\u81EA\u52A8\u4E0B\u8F7D\u3002\u300C\u6784\u5EFA\u5931\u8D25\u300D\u6216\u300C\u4E0D\u652F\u6301\u300D\u7684\u76EE\u6807\u6682\u4E0D\u53EF\u9009\u3002" : "\u9009\u4E2D\u52A0\u8F7D\u5668\u540E\u663E\u793A\u53EF\u7528\u7684\u6E38\u620F\u7248\u672C\u3002"}
        <br>\u539F\u7248\u5BA2\u6237\u7AEF JAR \u4FDD\u5B58\u5728 <code>runtime/minecraft/versions/&lt;\u7248\u672C\u53F7&gt;/</code>
      </span>
    </div>
  </div>`;
}
function renderJdkModal() {
  const env = state.env;
  const list = env?.jdks ?? [];
  const invalid = env?.invalid ?? [];
  const need = env?.required ?? "?";
  const targetJava = state.spec?.target?.javaMajor ?? "?";
  const install = state.jdkInstall ?? {};
  const installBusy = install.running === true;
  const installStatus = installBusy
    ? `<div class="modal-note" style="margin-top:12px;color:var(--fg-2)">
        正在下载 Java ${esc(need)}：${install.percent === null ? "正在连接下载源…" : `${install.percent}%`}<br>
        ${install.receivedMb !== undefined ? `已下载 ${install.receivedMb} MB${install.totalMb !== undefined ? ` / ${install.totalMb} MB` : ""}` : "下载完成后会自动解压并校验版本。"}
      </div>`
    : install.error
      ? `<div class="modal-note" style="margin-top:12px;color:var(--danger, #d97757)">安装失败：${esc(install.error)}</div>`
      : install.home
        ? `<div class="modal-note" style="margin-top:12px;color:var(--ok, #8dbd8d)">Java ${esc(need)} 已安装到工作台：${esc(install.home)}</div>`
        : "";
  // 两个 Java 不是一回事：spec.target.javaMajor 是写进构建脚本的编译目标，
  // REQUIRED_JAVA 是真正运行 Gradle/Loom 的 JDK —— 后者必须够新，否则插件初始化就崩。
  const intro = `<div class="modal-note" style="margin-bottom:12px;line-height:1.6">
      <b>要区分两个 Java：</b><br>
      · 编译目标 Java ${esc(targetJava)} —— 来自工程规格，写进 build.gradle.kts 的 toolchain，改这里不改工程配置是不会变的。<br>
      · 运行 Gradle 的 JDK 需要 <b>Java ${esc(need)}</b> —— 低于这个版本 Loom 初始化会直接失败；可从 Temurin 自动下载（约 180 MB），并安装在工作台程序目录内。
    </div>`;
  const foundBlock = list.length === 0
    ? `<div class="modal-note" style="margin-bottom:10px;color:var(--warn)">
        没有找到可用的 JDK。点击下方「下载到工作台」自动安装，或直接点构建由工作台自动下载。
      </div>`
    : `<div class="target-list">
      ${list.map((j) => `
        <div class="target" data-level="${env?.picked?.home === j.home ? "supported" : "experimental"}"
             aria-selected="${env?.picked?.home === j.home}">
          <span class="lvl ${env?.picked?.home === j.home ? "supported" : "experimental"}">
            ${env?.picked?.home === j.home ? "将使用" : "Java " + j.major}
          </span>
          <div>
            <div class="target-name">Java ${j.major} · ${esc(j.version)}</div>
            <div class="target-combo">${esc(j.home)}</div>
            <div class="target-note">来源：${esc(j.source)}</div>
          </div>
        </div>`).join("")}
      </div>`;
  const invalidBlock = invalid.length === 0 ? "" : `
    <div class="modal-note" style="margin-top:12px;margin-bottom:6px;color:var(--warn)">
      这些位置指向了 Java，但用不了（不是「未安装」，是「配置无效」）：
    </div>
    <div class="target-list">
      ${invalid.map((j) => `
        <div class="target" aria-disabled="true">
          <span class="lvl broken">无效</span>
          <div>
            <div class="target-name">${esc(j.source)}</div>
            <div class="target-combo">${esc(j.home)}</div>
            <div class="target-note">${esc(j.reason)}</div>
          </div>
        </div>`).join("")}
    </div>`;
  return `
  <div class="modal" style="width:min(760px,100%)">
    <div class="modal-head">
      <div>
        <div class="modal-title">Java 运行环境</div>
        <div class="modal-sub">构建时会把 JAVA_HOME 指向选中的那个 JDK</div>
      </div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">✕</button>
    </div>
    <div class="modal-body">${intro}${foundBlock}${invalidBlock}${installStatus}</div>
    <div class="modal-foot">
      <span style="font-size:11.5px;color:var(--fg-3)">
        工作台 Java 目录：${esc(env?.managedDir ?? "程序目录/runtime")}<br>
        探测来源：工作台目录 → JAVA_HOME → PATH → 常见安装目录。
      </span>
      <div class="spacer" style="flex:1"></div>
      <button class="btn" data-act="install-jdk" ${installBusy ? "disabled" : ""}>${installBusy ? "正在下载…" : env?.managed ? "检查工作台 Java" : "下载到工作台"}</button>
      <button class="btn" data-act="rescan-jdk">重新检测</button>
    </div>
  </div>`;
}
function renderTemplates() {
  const items = state.templates ?? [];
  const kb = (n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
  const badge = (t) => {
    if (!t.ok) return `<span style="color:#d97757">${esc(t.reason ?? "损坏")}</span>`;
    return t.verified ? "已签名" : `<span style="color:var(--warn)">未签名</span>`;
  };
  return `
  <div class="pane">
    <div class="pane-title">
      <span>模板包</span><span class="count">${items.length}</span>
      <button class="diag-act" data-act="install-template">安装…</button>
    </div>
    <div class="hint" style="color:var(--fg-3);font-size:11px;margin-bottom:8px">
      模板包从外部装入：逐文件校哈希、验 ed25519 签名；装完被改过会标红。
    </div>
    ${items.length === 0
      ? `<div class="hint" style="color:var(--fg-3);font-size:11.5px">${!window.modwork?.template ? "IPC 未就绪，重启应用后重试。" : state.templatesReady ? "还没有安装模板包。选一个内含 pack.json 的目录即可。" : "读取中…"}</div>`
      : `<div class="keep-list">
      ${items.map((t) => `
        <div class="keep-item">
          <span style="overflow:hidden;text-overflow:ellipsis" title="${esc(t.id)}@${esc(t.version)}">${esc(t.id)}@${esc(t.version)} · ${badge(t)}</span>
          <span class="size">${kb(t.bytes ?? 0)}</span>
          <button class="diag-act" data-act="uninstall-template" data-id="${esc(t.id)}" data-version="${esc(t.version)}">卸载</button>
        </div>`).join("")}
    </div>`}
  </div>`;
}
function renderMetrics() {
  const m = state.metrics;
  const days = state.metricsDays ?? 7;
  const pct = (n) => `${((n ?? 0) * 100).toFixed(1)}%`;
  const head = `
    <div class="pane-title">
      <span>指标</span><span class="count">${days} 天</span>
      <button class="diag-act" data-act="metrics-refresh">刷新</button>
      ${m ? '<button class="diag-act" data-act="metrics-snapshot">导出</button>' : ""}
    </div>
    <div class="hint" style="color:var(--fg-3);font-size:11px;margin-bottom:8px">
      从审计与清单只读汇总：写入率、跳过原因、清单规模。不额外记事件。
    </div>`;
  const offline = !window.modwork || !window.modwork.metrics;
  let body;
  if (offline) {
    body = `<div class="hint" style="color:var(--fg-3);font-size:11.5px">IPC 未就绪，重启应用后重试。</div>`;
  } else if (!state.metricsReady) {
    body = `<div class="hint" style="color:var(--fg-3);font-size:11.5px">读取中…</div>`;
  } else if (!m) {
    body = `<div class="hint" style="color:var(--fg-3);font-size:11.5px">${esc(state.metricsError ?? "还没有审计记录，生成一次就会出现。")}</div>`;
  } else {
    const top = (m.byDiag ?? [])[0];
    const runs = (m.perRun ?? []).slice(0, 3);
    const row = (label, value, title) =>
      `<div class="keep-item"><span style="overflow:hidden;text-overflow:ellipsis"${title ? ` title="${esc(title)}"` : ""}>${label}</span><span class="size">${value}</span></div>`;
    body = `<div class="keep-list">
      ${row("窗口", `${esc(String(m.window.from ?? "—"))} → ${esc(String(m.window.to ?? "—"))}`)}
      ${row("记录", `${m.window.files} 条 · ${m.totals.runs} 次运行${m.window.badLines ? ` · ${m.window.badLines} 坏行` : ""}`)}
      ${row("写入 / 未变", `${pct(m.rates.write)} / ${pct(m.rates.unchanged)}`)}
      ${row("跳过", `${pct(m.rates.skip)}${top ? " · " + esc(top.code) + " " + top.count : ""}`)}
      ${row("冲突 / 只读", `${pct(m.rates.conflict)} / ${pct(m.rates.readOnly)}`)}
      ${(m.targets ?? []).map((t) => row(
        `清单 ${esc(t.targetId)}`,
        t.broken ? "损坏" : `${t.files} 文件 · ${t.regions ?? 0} 区域`,
        t.broken ? "读不出来，按只读处理" : `owned ${t.byPolicy?.owned ?? 0} / merge ${t.byPolicy?.merge ?? 0} / seed ${t.byPolicy?.seed ?? 0}`
      )).join("")}
      ${runs.length === 0 ? "" : row("最近运行", runs.map((r) => `${r.files} 条`).join(" · "), runs.map((r) => r.txid).join(" "))}
      ${row("模板 / 备份", `${m.templates?.ok ?? 0}/${m.templates?.total ?? 0} · ${m.backups?.count ?? 0} 份`)}
    </div>`;
  }
  return `<div class="pane">${head}${body}</div>`;
}
function renderBackups() {
  const items = state.backups ?? [];
  const fmt = (at) => {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return at;
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const kb = (n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
  const desc = (b) => {
    const c = b.counts ?? {};
    const parts = [];
    if (c.update) parts.push(`改 ${c.update}`);
    if (c.trash) parts.push(`删 ${c.trash}`);
    if (c.create) parts.push(`建 ${c.create}`);
    return parts.join(" · ") || `${b.fileCount ?? 0} 个文件`;
  };
  return `
  <div class="pane">
    <div class="pane-title">
      <span>历史版本</span><span class="count">${items.length}</span>
      ${items.length > 1 ? '<button class="diag-act" data-act="prune-backups">清理</button>' : ""}
    </div>
    <div class="hint" style="color:var(--fg-3);font-size:11px;margin-bottom:8px">
      每次真正写入都留了一份快照，可以整体回滚到那一次之前。
    </div>
    ${items.length === 0
      ? `<div class="hint" style="color:var(--fg-3);font-size:11.5px">${!window.modwork?.backup ? "IPC 未就绪，重启应用后重试。" : state.backupsReady ? "还没有历史版本，生成一次就会出现。" : "读取中…"}</div>`
      : `<div class="keep-list">
      ${items.map((b) => `
        <div class="keep-item">
          <span style="overflow:hidden;text-overflow:ellipsis" title="${esc(b.summary ?? b.id)}">${esc(fmt(b.at))} · ${esc(desc(b))}</span>
          <span class="size">${b.bytesTotal > 0 ? kb(b.bytesTotal) : "—"}</span>
          <button class="diag-act" data-act="ask-restore" data-id="${esc(b.id)}">回滚</button>
        </div>`).join("")}
    </div>`}
  </div>`;
}
function renderRestoreModal() {
  const b = (state.backups ?? []).find((x) => x.id === state.restoreTarget);
  if (!b) return "";
  const c = b.counts ?? {};
  const fmt = (at) => {
    const d = new Date(at);
    return Number.isNaN(d.getTime()) ? at : d.toLocaleString();
  };
  return `
  <div class="modal" style="width:min(560px,100%)">
    <div class="modal-head">
      <div>
        <div class="modal-title">回滚到这次之前</div>
        <div class="modal-sub">${esc(fmt(b.at))} · ${esc(b.targetId ?? "")}</div>
      </div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">✕</button>
    </div>
    <div class="modal-body">
      <div class="modal-note">
        会把 ${c.update ?? 0} 个被改过的文件恢复成当时的内容，
        删掉当时新建的 ${c.create ?? 0} 个文件${c.trash ? `，并恢复当时删掉的 ${c.trash} 个文件` : ""}。
        回滚本身也会记一份快照，可以再回滚回来。
      </div>
      <div class="modal-note" style="margin-top:10px;color:var(--warn)">
        从这次生成之后你又手改过的文件不会被覆盖，会留在原地并提示跳过。
      </div>
    </div>
    <div class="modal-foot">
      <span style="font-size:11.5px;color:var(--fg-3)">${esc(b.id)}</span>
      <div class="spacer" style="flex:1"></div>
      <button class="btn" data-act="close-modal">取消</button>
      <button class="btn primary" data-act="do-restore" data-id="${esc(b.id)}">回滚</button>
    </div>
  </div>`;
}
function renderSettingsModal() {
  const { meta, target } = state.settings;
  const f = (label, key, value, hint = "", scope = "meta", type = "text") => `
  <div class="field">
    <label>${label}</label>
    <input class="input" type="${type}" data-scope="${scope}" data-key="${key}"
           value="${esc(value ?? "")}">
    ${hint ? `<span class="hint">${hint}</span>` : ""}
  </div>`;
  return `
  <div class="modal" style="width:min(720px,100%)">
    <div class="modal-head">
      <div>
        <div class="modal-title">\u5DE5\u7A0B\u8BBE\u7F6E</div>
        <div class="modal-sub">${esc(state.project ?? "\uFF08\u672A\u6253\u5F00\u5DE5\u7A0B\uFF09")}</div>
      </div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">\u2715</button>
    </div>
    <div class="modal-body">
      <div class="field-grid">
        ${f("\u6A21\u7EC4\u6807\u8BC6", "modId", meta.modId, "\u5C0F\u5199\u5B57\u6BCD\u5F00\u5934\uFF0C\u53EA\u542B\u5C0F\u5199\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u4E0B\u5212\u7EBF")}
        ${f("\u663E\u793A\u540D", "modName", meta.modName)}
        ${f("\u7248\u672C\u53F7", "version", meta.version, "\u8BED\u4E49\u5316\u7248\u672C\uFF0C\u5982 0.1.0")}
        ${f("Java \u5305\u540D", "javaPackage", meta.javaPackage, "\u5982 com.example.mymod")}
        ${f("作者", "author", meta.author, "多位作者用逗号分隔")}
        ${f("许可证", "license", meta.license, "填写你选用的许可证，留空则不声明")}
        <div class="field wide"><label>模组简介</label><textarea class="input" data-scope="meta" data-key="description" rows="3" placeholder="玩家可以做什么，第一步从哪里开始？">${esc(meta.description ?? "")}</textarea></div>
        ${f("\u76EE\u6807 MC \u7248\u672C", "mc", target.mc, "1.21.11 \u662F\u5B9E\u6D4B\u80FD\u6784\u5EFA\u901A\u8FC7\u7684\u7EC4\u5408", "target")}
        ${f("Java \u5927\u7248\u672C", "javaMajor", target.javaMajor, "", "target", "number")}
        ${f("Loader \u7248\u672C", "loaderVersion", target.loaderVersion, "", "target")}
        ${f("\u6784\u5EFA\u63D2\u4EF6\u7248\u672C", "pluginVersion", target.pluginVersion, "", "target")}
      </div>
      <div class="modal-note" style="margin-top:14px">
        \u6539\u6A21\u7EC4\u6807\u8BC6\u4F1A\u6539\u53D8\u4EA7\u7269\u547D\u540D\u7A7A\u95F4\uFF0C\u65E7\u547D\u540D\u7A7A\u95F4\u4E0B\u7531\u751F\u6210\u5668\u638C\u7BA1\u7684\u6587\u4EF6\u4F1A\u88AB\u81EA\u52A8\u6E05\u7406\u3002
      </div>
    </div>
    <div class="modal-foot">
      <span style="font-size:11.5px;color:var(--fg-3)">\u6539\u5B8C\u70B9\u300C\u4FDD\u5B58\u5E76\u5173\u95ED\u300D\uFF0C\u4E4B\u540E\u70B9\u300C\u751F\u6210\u300D\u624D\u4F1A\u5199\u8FDB\u5DE5\u7A0B</span>
      <div class="spacer" style="flex:1"></div>
      <button class="btn" data-act="close-modal">\u53D6\u6D88</button>
      <button class="btn primary" data-act="save-settings">\u4FDD\u5B58\u5E76\u5173\u95ED</button>
    </div>
  </div>`;
}
function renderNewContentModal() {
  const kit = starlightKit();
  const types = [
    ["item", "普通物品", "材料、收藏品等基础物品"],
    ["tool", "工具", "镐、锹、锄，可调整材质和耐久"],
    ["armor", "盔甲", "头盔、胸甲、护腿、靴子，自动生成穿戴贴图"],
    ["block", "方块", "可放置、可采掘并有掉落表的方块"],
    ["weapon", "武器（剑）", "可挥舞攻击的耐久剑，属性可调整"],
    ["food", "食物", "可食用，并可设置饥饿值与饱和度"]
  ];
  return `
  <div class="modal" style="width:min(680px,100%)">
    <div class="modal-head">
      <div><div class="modal-title">新建物品</div><div class="modal-sub">选择一种能生成到游戏中的内容类型</div></div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal">✕</button>
    </div>
    <div class="modal-body">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">
        ${types.map(([type, title, description]) => `<button type="button" class="target" data-act="create-content" data-type="${type}" style="display:block;text-align:left;cursor:pointer">
          <span class="target-name">${title}</span><span class="target-note" style="display:block;margin-top:5px">${description}</span>
        </button>`).join("")}
        ${mobEntry()}
      </div>
    </div>
    <div class="modal-foot kit-foot">
      <div class="kit-icons">${[...kit.items, ...kit.blocks].map(node => `<img src="${textureFor(node)}" alt="${node.name}">`).join("›")}</div>
      <div><b>生存示例 · 星辉灯</b><div class="modal-sub">2 件物品、1 个发光方块和 4 个配方，可逐项编辑</div></div>
      <button class="btn primary" data-act="add-starlight">添加整套</button>
    </div>
  </div>`;
}
function playerGuide() {
  const { meta = {}, target = {}, recipes = [], blocks = [] } = state.spec;
  const lines = [`${meta.modName}  v${meta.version}`, meta.description || "",
    `Minecraft Java ${target.mc} · ${target.loader} ${target.loaderVersion} · Java ${target.javaMajor}`];
  if (target.loader === "fabric") lines.push("安装对应游戏版本的 Fabric Loader，将 Fabric API 和本模组 JAR 放入游戏实例的 mods 文件夹。");
  if (meta.author) lines.push("作者  " + meta.author);
  if (meta.license) lines.push("许可证  " + meta.license);
  const dragons = collection("mob").filter(hasElementPowers);
  if (dragons.length) lines.push("", "巢穴与结契", ...dragons.map(dragonGuide),
    "空手右键查看孵化进度或骑乘，潜行右键切换跟随和等候。按 W 朝视线方向飞行，松开悬停。",
    "给满血成年伙伴喂食会得到龙鳞，每只间隔 5 分钟。合成呼风铃后右键召回附近 64 格内已结契、未拴住且无人骑乘的伙伴。",
    "呼风铃合成图案", "空 | 任意一种龙鳞 | 空", "铜锭 | 紫水晶碎片 | 铜锭", "空 | 铜锭 | 空");
  if (recipes.length) lines.push("", "制作方法");
  for (const r of recipes) {
    const counts = new Map();
    for (const id of materials(r)) counts.set(id, (counts.get(id) ?? 0) + 1);
    const parts = [...counts].map(([id, n]) => materialLabel(id) + (n > 1 ? " × " + n : ""));
    lines.push(`${recipeTypes[r.type]}  ${parts.join(" + ")} → ${materialLabel(r.result?.item)} × ${r.result?.count ?? 1}`);
    if (r.type === "shaped") for (const row of r.pattern ?? []) {
      lines.push("  " + [...row].map(ch => ch === " " ? "空" : materialLabel(r.key?.[ch])).join(" | "));
    }
    if (isCooking(r.type)) lines.push("  用时约 " + (r.cookingtime ?? cookingTypes[r.type][1]) / 20 + " 秒");
  }
  if (blocks.length) lines.push("", "方块");
  for (const b of blocks) {
    const tool = [...TOOLS, ["hoe","锄"]].find(([key]) => key === blockTool(b))?.[1] ?? "";
    const condition = b.requiresTool ? `${tool}（${toolLevels[b.toolLevel ?? "any"]}）` : "可徒手采集";
    lines.push(`${b.name} · ${condition} · 掉落 ${materialLabel(b.dropItem || b.id)}${b.light ? " · 亮度 " + b.light : ""}`);
  }
  return lines.join("\n");
}
function renderPublishModal() {
  const snapshot = workflowSnapshot();
  const target = currentTarget();
  const generated = !state.dirty && state.workflowStatus.generatedSnapshot === snapshot;
  const artifact = generated && state.workflowStatus.builtSnapshot === snapshot ? state.workflowArtifact : null;
  const meta = state.spec.meta ?? {};
  const errors = state.diags.filter((d) => d.level === "error").length;
  const checks = [
    ["构建目标已选择", targetSelectable(target), `${target.loader} · Minecraft ${target.mc}`],
    ["工程已打开", Boolean(state.project), state.project ?? "先创建或打开工程"],
    ["内容已生成", generated, generated ? "已生成当前工程文件" : "内容有修改时，请重新生成文件"],
    ["检查通过", generated && state.lintReady && errors === 0, state.lintReady ? `${errors} 个错误 · ${state.diags.filter(d => d.level === "warn").length} 条建议` : "尚未完成检查"],
    ["JAR 资源校验", Boolean(artifact?.ok), artifact?.path ?? "请先构建当前版本"],
    ["客户端加载记录", generated && state.workflowStatus.testedSnapshot === snapshot, "请另在新存档中确认合成、配方书、掉落和外观"],
    ["发布信息", Boolean(meta.description && meta.author && meta.license), "可在工程设置中填写作者、简介和许可证"]
  ];
  const ready = checks.every(([, ok]) => ok);
  const line = (label, ok, detail) => `<div class="keep-item"><span><span style="color:${ok ? "var(--accent)" : "var(--fg-3)"};margin-right:7px">${ok ? "✓" : "○"}</span>${label}<small style="display:block;color:var(--fg-3);margin:4px 0 0 20px;overflow-wrap:anywhere">${esc(detail)}</small></span><span class="size">${ok ? "完成" : "待办"}</span></div>`;
  return `<div class="modal" style="width:min(760px,100%)">
    <div class="modal-head">
      <div><div class="modal-title">发布前检查</div><div class="modal-sub">${ready ? "制作流程已完成，可以整理发布资料。" : "跟随清单补齐步骤，准备一个可供玩家安装的版本。"}</div></div>
      <div class="spacer" style="flex:1"></div>
      <button class="btn ghost" data-act="close-modal" aria-label="关闭">✕</button>
    </div>
    <div class="modal-body">
      <div class="keep-list">${checks.map(([label, ok, detail]) => line(label, ok, detail)).join("")}</div>
      <div class="material-chips" style="margin-top:10px">
        ${artifact?.path ? '<button class="btn primary" data-act="workflow-reveal-artifact">打开 JAR 所在文件夹</button>' : ""}
        <button class="btn" data-act="open-settings">工程设置</button>
      </div>
      ${state.project ? `<details class="release-guide"><summary>玩家指南 · 安装与制作方法</summary>
        <pre>${esc(playerGuide())}</pre><button class="btn" data-act="copy-guide">复制玩家指南</button></details>` : ""}
      <div class="modal-note" style="margin-top:12px;line-height:1.7">
        上传前准备：模组名称与简介、封面和截图、版本说明；标注 Minecraft 版本、加载器、Java 要求及依赖；选好许可证与发布渠道，并确认贴图、音效和代码都有分发权限。建议先在干净的游戏实例中安装生成的 JAR。
      </div>
      <div class="modal-note" style="margin-top:8px;color:var(--fg-3);line-height:1.6">工作台会在本机生成 JAR。发布页面由你登录平台后手动上传和提交审核。</div>
    </div>
    <div class="modal-foot">
      <a class="btn" href="https://modrinth.com/dashboard" target="_blank" rel="noopener noreferrer">打开 Modrinth</a>
      <a class="btn" href="https://authors.curseforge.com/" target="_blank" rel="noopener noreferrer">打开 CurseForge</a>
      <span class="spacer"></span>
      <button class="btn ghost" data-act="close-modal">关闭</button>
    </div>
  </div>`;
}
function renderModal() {
  const root = el("modalRoot");
  if (!state.modal) {
    root.hidden = true;
    root.innerHTML = "";
    return;
  }
  root.hidden = false;
  if (state.modal === "planner") {
    root.innerHTML = plannerDialog(state,esc);
    if(state.planner.busy) root.querySelectorAll("[data-plan]").forEach(n=>n.disabled=true);
    return;
  }
  if (state.modal === "mob-picker") {
    root.innerHTML = mobPicker(state.spec.target);
    return;
  }
  if (state.modal === "review") {
    root.innerHTML = renderReview();
    return;
  }
  root.innerHTML = state.modal === "conflict" ? renderConflictModal() : state.modal === "jdks" ? renderJdkModal() : state.modal === "settings" ? renderSettingsModal() : state.modal === "restore" ? renderRestoreModal() : state.modal === "new-content" ? renderNewContentModal() : state.modal === "pixel-editor" ? renderPixelEditorModal() : state.modal === "publish" ? renderPublishModal() : renderTargetsModal();
}
function render() {
  renderTopbar();
  renderWorkflow();
  renderRail();
  renderEditor();
  renderInspector();
  renderConsole();
  renderModal();
  drawPixelCanvas();
  // 指标只读面板：首屏拉一次，之后由「刷新」与生成/开工程后主动触发
  if (!state.metricsReady && !state.metricsBusy) {
    state.metricsBusy = true;
    refreshMetrics();
  }
}
var handlers = {
  ...plannerHandlers(state,render,renderModal,workflowSnapshot),
  "choose-material"(t) { editMatrix(t, "pick"); },
  "erase-material"(t) { editMatrix(t, "pick"); },
  "recipe-slot"(t) { editMatrix(t, "slot"); },
  "clear-materials"(t) { editMatrix(t, "clear"); },
  "append-material"(t) { editMatrix(t, "add"); },
  "workflow-step"(t, e) {
    const action = handlers[t.dataset.action];
    if (action) action(t, e);
  },
  "workflow-content"() {
    if (!state.project) {
      handlers["open-project"]();
      return;
    }
    const count = (state.spec.items ?? []).length + (state.spec.blocks ?? []).length + (state.spec.mobs ?? []).length;
    if (count === 0) {
      handlers["add-item"]();
      return;
    }
    state.mode = "form";
    render();
    el("editor")?.scrollTo?.({ top: 0, behavior: "smooth" });
  },
  "repair-recipes"() {
    if(state.modal!=="review" || state.checking || state.saving || state.generating || state.build.running) return;
    const {recipes,changes}=recipeRepairs(state.spec,new Set(state.vanilla));
    if(!changes.length) return;
    state.spec.recipes=recipes;
    state.dirty=true;
    render();
    refreshLint();
  },
  "check-project"() {
    if (!state.project) {
      appendConsoleLine("请先完成第 2 步：创建或打开工程。", "dim");
      handlers["open-project"]();
      return;
    }
    refreshLint();
    showReview();
  },
  "open-publish"() {
    state.modal = "publish";
    render();
  },
  async "copy-guide"(t) {
    try {
      await navigator.clipboard.writeText(playerGuide());
      t.textContent = "已复制";
    } catch { t.textContent = "请选中上方文字复制"; }
  },
  "workflow-reveal-artifact"() {
    const artifact = state.workflowArtifact;
    if (!artifact?.path || state.dirty || state.workflowStatus.builtSnapshot !== workflowSnapshot()) return;
    window.modwork?.build?.reveal?.(artifact.path).catch((e) => appendConsoleLine(`打开目录失败：${e?.message ?? e}`, "err"));
  },
  select(t) {
    state.selection = { kind: t.dataset.kind, id: t.dataset.id };
    state.mode = "form";
    render();
  },
  mode(t) {
    state.mode = t.dataset.mode;
    render();
  },
  "add-item"() {
    state.modal = "new-content";
    render();
  },
  "create-mob"(t) {
    if (!state.project) return handlers["open-project"]();
    const choice = t.dataset.template;
    let node;
    if (choice === "plain") {
      const used = new Set([...collection("item"),...collection("block"),...collection("mob")]
        .flatMap(n=>[n.id,...registeredItems(n)]));
      let n = 1;
      while (used.has("new_mob_"+n) || used.has("new_mob_"+n+"_spawn_egg")) n++;
      node = {kind:"mob", id:"new_mob_"+n, name:"新生物", maxHealth:20, movementSpeed:0.25, width:0.8, height:1.8, color:"#709a62"};
      state.spec.mobs.push(node);
    } else if (choice === "dragon") {
      const reason = elementConflict(state.spec);
      if (reason) return window.alert(reason);
      [node] = addDragonKit(state.spec);
    }
    if (!node) return;
    state.selection = { kind:"mob", id:node.id };
    state.mode = "form";
    state.dirty = true;
    state.modal = null;
    render();
  },
  "add-starlight"() {
    if (!state.project) return handlers["open-project"]();
    if (!addStarlightKit(state.spec)) {
      window.alert("工程中已有同名物品或配方。请先查看已有内容，或另建工程。");
      return;
    }
    state.selection = { kind: "item", id: "star_dust" };
    state.recipeOpen[state.spec.recipes.length - 4] = true;
    state.mode = "form";
    state.dirty = true;
    state.modal = null;
    render();
  },
  "open-pixel-studio"() {
    const node = selected();
    if (!node || !["item","block"].includes(node.kind)) return;
    const baseColor = /^#[0-9a-fA-F]{6}$/.test(node.color) ? node.color : "#709a62";
    state.pixelEditor = {
      itemId: node.id,
      kind: node.kind,
      pixels: Array.isArray(node.texturePixels) && node.texturePixels.length === 256 ? node.texturePixels.slice() : isGear(node) ? gearIcon(node) : Array(256).fill(null),
      color: baseColor,
      tool: "pencil",
      undo: [],
      redo: [],
      drawing: false,
      error: "",
      importName: ""
    };
    state.modal = "pixel-editor";
    render();
  },
  "pixel-tool"(t) {
    if (!state.pixelEditor) return;
    state.pixelEditor.tool = t.dataset.tool;
    render();
  },
  "pixel-color"(t) {
    if (!state.pixelEditor) return;
    state.pixelEditor.color = t.dataset.color;
    render();
  },
  "pixel-undo"() {
    const editor = state.pixelEditor;
    if (!editor?.undo.length) return;
    editor.redo.push(editor.pixels.slice());
    editor.pixels = editor.undo.pop();
    render();
  },
  "pixel-redo"() {
    const editor = state.pixelEditor;
    if (!editor?.redo.length) return;
    editor.undo.push(editor.pixels.slice());
    editor.pixels = editor.redo.pop();
    render();
  },
  "pixel-clear"() {
    const editor = state.pixelEditor;
    if (!editor) return;
    pixelSnapshot(editor);
    editor.pixels = Array(256).fill(null);
    editor.error = "";
    render();
  },
  "pixel-import"() {
    el("pixelImageInput")?.click();
  },
  "pixel-reset"() {
    const item = pixelEditorItem();
    if (item) {
      delete item.texturePixels;
      item.texture = "seed";
      state.dirty = true;
    }
    state.pixelEditor = null;
    state.modal = null;
    render();
  },
  "pixel-save"() {
    const item = pixelEditorItem();
    const editor = state.pixelEditor;
    if (!item || !editor) return;
    item.texturePixels = editor.pixels.slice();
    state.dirty = true;
    state.pixelEditor = null;
    state.modal = null;
    render();
  },
  "create-content"(t) {
    const type = t.dataset.type;
    if (type === "mob") {
      state.modal = "mob-picker";
      renderModal();
      return;
    }
    const used = new Set([
      ...(state.spec.items ?? []).map((n) => n.id),
      ...(state.spec.blocks ?? []).map((n) => n.id),
      ...collection("mob").flatMap(n => [n.id,...registeredItems(n)])
    ]);
    const prefix = isGear({type}) ? "new_"+type : type === "block" ? "new_block" : type === "weapon" ? "new_weapon" : type === "food" ? "new_food" : "new_item";
    let n = 1;
    while (used.has(`${prefix}_${n}`)) n++;
    const id = `${prefix}_${n}`;
    state.modal = null;
    if (type === "block") {
      state.spec.blocks.push({ kind: "block", id, name: "新方块", model: "cube_all", hardness: 1.5, tool: "pickaxe", color: "#80915e" });
      state.selection = { kind: "block", id };
    } else {
      const row = { kind: "item", id, type: type === "weapon" || type === "food" ? type : "item", name: type === "weapon" ? "新武器" : type === "food" ? "新食物" : "新物品", maxStack: type === "weapon" ? 1 : 64, rarity: "common", tab: `${nsOf()}:main`, color: type === "weapon" ? "#a9a6b8" : type === "food" ? "#d49a55" : "#5f8f6a", shape: type === "weapon" ? "sword" : type === "food" ? "food" : "gem" };
      if (type === "weapon") Object.assign(row, { attackDamage: 3, attackSpeed: -2.4 });
      if (type === "food") Object.assign(row, { nutrition: 4, saturation: 0.6 });
      if(isGear({type})) Object.assign(row,{type,name:type==="armor"?"新盔甲":"新工具",equipment:type==="armor"?"helmet":"pickaxe",tier:"iron",maxStack:1,color:"#4db7a5"});
      state.spec.items.push(row);
      state.selection = { kind: "item", id };
    }
    state.dirty = true;
    render();
  },
  "add-block"() {
    state.modal = "new-content";
    render();
  },
  "add-recipe"(t) {
    const node = selected();
    if (!node || node.kind === "recipe") return;
    const spawn = t?.closest('[data-output-role="spawn"]') && hasElementPowers(node);
    const list = (state.spec.recipes ??= []);
    const stem = `${node.id.slice(0, 48)}_recipe`;
    let n = 1;
    let id = `${stem}_${n}`;
    while (list.some((r) => r.id === id)) {
      n++;
      const suffix = `_${n}`;
      id = `${stem.slice(0, 64 - suffix.length)}${suffix}`;
    }
    list.push({
      kind: "recipe",
      id,
      type: "shapeless",
      ingredients: [],
      result: { item: spawn ? node.id + "_spawn_egg" : recipeOutputId(node), count: 1 }
    });
    state.recipeOpen[list.length - 1] = true;
    state.dirty = true;
    render();
  },
  "delete-item-recipe"(t) {
    const index = Number(t.dataset.recipeIndex);
    const list = state.spec.recipes ?? [];
    if (!Number.isInteger(index) || !list[index]) return;
    if (!window.confirm(`删除配方「${list[index].id}」？`)) return;
    list.splice(index, 1);
    const open = {};
    list.forEach((_, nextIndex) => {
      const oldIndex = nextIndex >= index ? nextIndex + 1 : nextIndex;
      if (state.recipeOpen[oldIndex]) open[nextIndex] = true;
    });
    state.recipeOpen = open;
    state.dirty = true;
    render();
  },
  "delete-node"() {
    const node = selected();
    if (!node) return;
    const label = node.kind === "recipe" ? "配方" : node.kind === "block" ? "方块" : node.kind === "mob" ? "生物" : "物品";
    const ownerOutput = ["item", "block", "mob"].includes(node.kind) ? recipeOutputId(node) : null;
    const outputs = ownerOutput ? registeredItems(node) : [];
    const owns = value => outputs.some(id => value === id || value === nsOf() + ":" + id);
    const attachedRecipes = outputs.flatMap(recipesForOutput);
    const usedBy = ["item", "block", "mob"].includes(node.kind)
      ? (state.spec.recipes ?? []).filter((r) => {
        const refs = r.type === "shaped" ? Object.values(r.key ?? {}) : (r.ingredients ?? []);
        return !attachedRecipes.some(({ recipe }) => recipe === r) && refs.some(owns);
      })
      : [];
    const attachedNote = attachedRecipes.length > 0 ? `\n\n同时移除属于它的 ${attachedRecipes.length} 个配方。` : "";
    const droppedBy = collection("block").filter(b => b !== node && owns(b.dropItem));
    const warn = (usedBy.length > 0 ? `\n\n${usedBy.map((r) => r.id).join("、")} 的配方引用了它，删除后需要修改。` : "") +
      (droppedBy.length ? `\n${droppedBy.map(b => b.name).join("、")} 的掉落物引用了它，删除后需要修改。` : "");
    if (!window.confirm(`从规格里删除${label}「${node.id}」？\n\n磁盘上的已生成文件会在下次生成时按策略处理。${attachedNote}${warn}`)) return;
    const list = collection(node.kind);
    const idx = list.findIndex((n) => n.id === node.id);
    if (idx < 0) return;
    list.splice(idx, 1);
    if (ownerOutput) for (const table of Object.values(state.spec.lang ?? {})) {
      delete table[englishKey(node)];
      if (node.kind === "mob") delete table[`item.${nsOf()}.${node.id}_spawn_egg`];
      if (hasElementPowers(node)) {
        delete table[`item.${nsOf()}.${node.id}_scale`];
        for (const suffix of ["_egg", "_roost"]) delete table[`block.${nsOf()}.${node.id}${suffix}`];
      }
    }
    if (ownerOutput) state.spec.recipes = (state.spec.recipes ?? []).filter((r) => !owns(r.result?.item));
    state.recipeOpen = {};
    const fallbackKind = node.kind === "recipe" ? "item" : node.kind;
    const next = list[idx] ?? list[idx - 1] ?? ["item", "block", "mob", "recipe"].map(collection).flat().find(Boolean) ?? null;
    state.selection = next ? { kind: next.kind, id: next.id } : { kind: fallbackKind, id: "" };
    state.dirty = true;
    render();
  },
  async generate() {
    if (state.generating || state.build.running) return false;
    if (!state.project) { handlers["open-project"](); return false; }
    const snapshot = workflowSnapshot();
    const spec = structuredClone(state.spec);
    state.generating = true;
    state.consoleOpen = true;
    state.consoleTab = "build";
    state.consoleLines = [{ t: "正在保存内容并生成模组文件…", c: "task" }];
    state.build = { running: false, result: null };
    state.workflowArtifact = null;
    state.workflowStatus = { generatedSnapshot: null, builtSnapshot: null, testedSnapshot: null, runningSnapshot: null };
    state.generationDiags = [];
    state.lintReady = false;
    render();
    try {
      const saved = await window.modwork.project.save(spec);
      if (!saved?.ok) throw new Error(saved?.error ?? "工程保存失败");
      const r = await window.modwork.demo();
      if (r?.error) throw new Error(r.error);
      const blocked = r.outcomes.filter(o => o.action === "conflict" || o.code === "UNMANAGED_COLLISION");
      const generation = [...(saved.diagnostics ?? []), ...r.diagnostics];
      for (const o of blocked) generation.push({ level: "error", code: o.code, rel: o.rel,
        message: "文件未更新，请先处理同名或手动修改的文件" });
      const failed = generation.some(d => d.level === "error") || r.conflicts.length > 0;
      const current = snapshot === workflowSnapshot();
      state.generationDiags = current ? generation : [];
      state.consoleLines = [
        { t: (failed ? "生成未完成" : "文件已生成") + " · " + r.root, c: failed ? "err" : "ok" },
        ...r.outcomes.map(o => ({ t: "  " + o.action + "  " + o.rel, c: o.action === "conflict" ? "err" : "dim" })),
        ...generation.map(d => ({ t: d.message, c: d.level === "error" ? "err" : "dim" }))
      ];
      state.dirty = !current || failed;
      if (current && !failed) state.workflowStatus.generatedSnapshot = snapshot;
      if (!current) appendConsoleLine("生成时内容已更改，请重新生成。", "dim");
      state.conflictList = r.conflicts;
      state.conflictIndex = 0;
      if (r.conflicts.length) state.modal = "conflict";
      render();
      refreshBackups();
      refreshTemplates();
      refreshKept();
      refreshMetrics();
      const passed = await refreshLint();
      if (current && snapshot === workflowSnapshot() && !passed && !state.modal) showReview();
      return current && !failed && passed && snapshot === workflowSnapshot();
    } catch (err) {
      state.consoleLines = [{ t: "生成失败 · " + (err?.message ?? err), c: "err" }];
      return false;
    } finally {
      state.generating = false;
      render();
    }
  },
  "open-project"(t) {
    if (!window.modwork?.project || state.generating || state.build.running || state.saving) return;
    if (state.dirty && !window.confirm("还有未保存的编辑。切换工程会丢失这些编辑，继续吗？")) return;
    window.modwork.project.open(t?.dataset?.example).then((r) => {
      if (r?.error) window.alert(r.error);
      if (!r || !r.ok || r.canceled) return;
      state.modal = null;
      state.mode = "form";
      state.project = r.path;
      adoptSpec(r.spec);
      state.consoleLines = [
        { t: `\u5DF2\u6253\u5F00\u5DE5\u7A0B\uFF1A${r.path}`, c: "ok" },
        { t: `\u89C4\u683C ${r.created ? "\u5DF2\u521B\u5EFA" : "\u5DF2\u8BFB\u53D6"}\uFF1A${r.spec.meta.modId} \xB7 ${r.spec.target.mc}`, c: "dim" }
      ];
      render();
      refreshLint();
      refreshBackups();
      refreshTemplates();
      refreshKept();
      refreshMetrics();
    }).catch((e) => {
      appendConsoleLine(`打开工程失败：${e?.message ?? e}`, "err");
    });
  },
  async run() {
    if (!await prepareAction()) return;
    const buildSnapshot = workflowSnapshot();
    state.consoleOpen = true;
    state.consoleTab = "build";
    if (!window.modwork?.isDesktop || !window.modwork.build) {
      render();
      return;
    }
    state.consoleLines = [];
    state.workflowStatus.builtSnapshot = null;
    state.workflowStatus.testedSnapshot = null;
    state.workflowArtifact = null;
    state.build = { running: true, mode: "build", result: null, lastRun: state.build.lastRun };
    render();
    window.modwork.build.start().then((r) => {
      state.build = { running: false, mode: null, result: r, lastRun: state.build.lastRun };
      if (r?.ok && r?.artifact?.ok && workflowSnapshot() === buildSnapshot && !state.dirty) {
        state.workflowStatus.builtSnapshot = buildSnapshot;
        state.workflowArtifact = r.artifact;
      }
      if (r && r.error) appendConsoleLine(`\u6784\u5EFA\u672A\u542F\u52A8\uFF1A${r.error}`, "dim");
      render();
      refreshLint();
    }).catch((err) => {
      state.build = { running: false, mode: null, result: { ok: false, seconds: null }, lastRun: state.build.lastRun };
      appendConsoleLine(`\u6784\u5EFA\u51FA\u9519\uFF1A${err && err.message}`, "err");
      render();
    });
  },
  /** 试玩：起客户端。IPC 会立刻返回 started，真正的结束在 onEnded 里收。 */
  async "run-client"() {
    if (!await prepareAction()) return;
    state.consoleOpen = true;
    state.consoleTab = "build";
    if (!window.modwork?.isDesktop || !window.modwork.run) {
      render();
      return;
    }
    state.workflowStatus.testedSnapshot = null;
    state.workflowStatus.runningSnapshot = workflowSnapshot();
    state.consoleLines = [];
    state.build = { running: true, mode: "run", result: null, lastRun: state.build.lastRun };
    render();
    window.modwork.run.start().then((r) => {
      if (r && r.ok === false) {
        state.workflowStatus.runningSnapshot = null;
        state.build = { running: false, mode: null, result: r, lastRun: state.build.lastRun };
        appendConsoleLine(`\u8FD0\u884C\u672A\u542F\u52A8\uFF1A${r.error || "\u672A\u77E5\u539F\u56E0"}`, "err");
        render();
      }
    }).catch((err) => {
      state.workflowStatus.runningSnapshot = null;
      state.build = { running: false, mode: null, result: { ok: false }, lastRun: state.build.lastRun };
      appendConsoleLine(`\u8FD0\u884C\u51FA\u9519\uFF1A${err && err.message}`, "err");
      render();
    });
  },
  async "stop-build"() {
    if (!window.modwork?.build) return;
    const wasRun = state.build.mode === "run";
    await window.modwork.build.stop();
    appendConsoleLine(wasRun ? "\u5DF2\u8BF7\u6C42\u505C\u6B62\u5BA2\u6237\u7AEF\u2026" : "\u5DF2\u8BF7\u6C42\u505C\u6B62\u6784\u5EFA\u2026", "dim");
  },
  "toggle-console"() {
    state.consoleOpen = !state.consoleOpen;
    render();
  },
  "console-tab"(t) {
    state.consoleTab = t.dataset.tab;
    render();
  },
  "clear-log"() {
    // 只清展示层，不动 state.build.result —— 否则产物面板会一起消失
    state.consoleLines = [];
    render();
  },
  "export-log"() {
    const text = (state.consoleLines ?? []).map((l) => l.t).join("\n");
    if (!text.trim()) {
      appendConsoleLine("控制台是空的，没有可导出的内容", "dim");
      return;
    }
    if (window.modwork?.build?.exportLog) {
      window.modwork.build.exportLog(text).then((r) => {
        if (r?.ok) appendConsoleLine(`日志已导出到 ${r.file}`, "dim");
        else if (r && r.ok === false && r.canceled !== true) appendConsoleLine(`导出失败：${r.error ?? "未知原因"}`, "err");
      }).catch((e) => appendConsoleLine(`导出失败：${e?.message ?? e}`, "err"));
      return;
    }
    navigator.clipboard?.writeText(text).then(() => appendConsoleLine("日志已复制到剪贴板", "dim"));
  },
  "reveal-artifact"() {
    const art = state.workflowArtifact;
    if (!art?.path || state.dirty || state.workflowStatus.builtSnapshot !== workflowSnapshot()) return;
    window.modwork?.build?.reveal?.(art.path).catch((e) => appendConsoleLine(`打开目录失败：${e?.message ?? e}`, "err"));
  },
  "copy-artifact"() {
    const art = state.workflowArtifact;
    if (!art?.path || state.dirty || state.workflowStatus.builtSnapshot !== workflowSnapshot()) return;
    navigator.clipboard?.writeText(art.path).then(() => appendConsoleLine(`已复制：${art.path}`, "dim"));
  },
  "open-targets"() {
    state.modal = "targets";
    state.targetPickerLoader = null;
    state.minecraftInstall = null;
    state.minecraftStatusError = null;
    state.minecraftVersions = null;
    render();
    const api = window.modwork?.minecraft;
    if (api?.status) {
      api.status(targets.map((t) => t.mc)).then((r) => {
        if (!r?.ok) throw new Error(r?.error ?? "读取游戏文件状态失败");
        state.minecraftVersions = r.versions ?? {};
        state.minecraftStatusError = null;
        if (state.modal === "targets") render();
      }).catch((err) => {
        state.minecraftStatusError = err?.message ?? String(err);
        if (state.modal === "targets") render();
      });
    }
  },
  "pick-target-loader"(t) {
    state.targetPickerLoader = t.dataset.loader;
    render();
  },
  "target-back"() {
    state.targetPickerLoader = null;
    render();
  },
  "open-jdks"() {
    state.modal = "jdks";
    render();
  },
  "open-settings"() {
    if (state.build.running || state.generating || state.saving || !state.spec.meta) return;
    state.settings = structuredClone({ meta: state.spec.meta, target: state.spec.target });
    state.modal = "settings";
    render();
  },
  async "save-settings"() {
    if (state.saving || !state.settings) return;
    const next = { ...state.spec, ...state.settings };
    const oldNs = state.spec.meta.modId;
    if (next.meta.modId !== oldNs) {
      const rename = ref => ref?.startsWith(oldNs + ":") ? next.meta.modId + ref.slice(oldNs.length) : ref;
      next.recipes = structuredClone(state.spec.recipes);
      next.blocks = structuredClone(state.spec.blocks);
      for (const r of next.recipes) {
        if (r.result) r.result.item = rename(r.result.item);
        if (r.ingredients) r.ingredients = r.ingredients.map(rename);
        if (r.key) for (const key of Object.keys(r.key)) r.key[key] = rename(r.key[key]);
      }
      for (const b of next.blocks) if (b.dropItem) b.dropItem = rename(b.dropItem);
    }
    state.saving = true;
    try {
      const r = await window.modwork.project.save(next);
      if (!r?.ok) throw new Error(r?.error ?? "保存工程失败");
      const selection = state.selection;
      adoptSpec(r.spec);
      state.selection = selection;
      state.modal = null;
      state.settings = null;
      appendConsoleLine("工程设置已保存，构建时将重新生成文件。", "ok");
    } catch (err) {
      window.alert(err?.message ?? String(err));
    } finally {
      state.saving = false;
      render();
    }
  },
  "rescan-jdk"() {
    if (!window.modwork?.isDesktop) return;
    window.modwork.env().then((env) => {
      state.env = env;
      render();
    });
  },
  "install-jdk"() {
    if (!window.modwork?.installJdk || state.jdkInstall?.running) return;
    state.jdkInstall = { running: true, percent: null, receivedMb: undefined, totalMb: undefined, error: null, home: null };
    render();
    window.modwork.installJdk().then((r) => {
      if (r?.ok) {
        state.env = r.env;
        state.jdkInstall = { running: false, percent: 100, home: r.jdk.home, error: null };
        appendConsoleLine(`Java ${r.jdk.major} 已安装到工作台：${r.jdk.home}`, "ok");
      } else {
        state.jdkInstall = { running: false, error: r?.error ?? "未知错误", home: null };
        appendConsoleLine(`Java 安装失败：${r?.error ?? "未知错误"}`, "err");
      }
      render();
    }).catch((e) => {
      state.jdkInstall = { running: false, error: e?.message ?? String(e), home: null };
      appendConsoleLine(`Java 安装失败：${e?.message ?? e}`, "err");
      render();
    });
  },
  "ask-restore"(t) {
    state.restoreTarget = t.dataset.id;
    state.modal = "restore";
    render();
  },
  "do-restore"(t) {
    state.modal = null;
    if (!window.modwork?.backup) {
      render();
      return;
    }
    state.consoleOpen = true;
    state.consoleTab = "build";
    appendConsoleLine(`> \u56DE\u6EDA\uFF1A${t.dataset.id}`, "task");
    window.modwork.backup.restore(t.dataset.id).then((r) => {
      if (!r || !r.ok) {
        appendConsoleLine(`  \u56DE\u6EDA\u5931\u8D25\uFF1A${(r && (r.error || r.code)) || "\u672A\u77E5\u539F\u56E0"}`, "err");
      } else {
        appendConsoleLine(`  \u6062\u590D ${r.restored} \u4E2A\u6587\u4EF6 \xB7 ${r.bytesRestored} \u5B57\u8282`, "ok");
        if (r.skipped && r.skipped.length > 0) {
          appendConsoleLine(`  \u8DF3\u8FC7 ${r.skipped.length} \u4E2A\uFF08\u751F\u6210\u4E4B\u540E\u4F60\u624B\u6539\u8FC7\uFF09\uFF1A${r.skipped.map((s) => s.rel).join("\u3001")}`, "dim");
        }
        if (r.manifestInvalidated) appendConsoleLine("  \u6E05\u5355\u5DF2\u540C\u6B65\u5230\u56DE\u6EDA\u540E\u7684\u5185\u5BB9", "dim");
        appendConsoleLine("  \u56DE\u6EDA\u672C\u8EAB\u4E5F\u8BB0\u4E86\u4E00\u4EFD\u5FEB\u7167\uFF0C\u53EF\u4EE5\u518D\u56DE\u6EDA\u56DE\u53BB", "dim");
        state.workflowStatus = {};
        state.workflowArtifact = null;
        state.build.result = null;
        state.generationDiags = [];
        state.backups = r.items ?? state.backups;
      }
      state.backupsReady = true;
      render();
      refreshLint();
    }).catch((err) => {
      appendConsoleLine(`  \u56DE\u6EDA\u51FA\u9519\uFF1A${err && err.message}`, "err");
      render();
    });
  },
  "prune-backups"() {
    if (!window.modwork?.backup) return;
    window.modwork.backup.prune().then((r) => {
      if (r && r.ok) {
        state.backups = r.items ?? state.backups;
        appendConsoleLine(`\u5DF2\u6E05\u7406 ${(r.removed ?? []).length} \u4EFD\u65E7\u5907\u4EFD`, "dim");
      }
      render();
    }).catch((e) => {
      appendConsoleLine(`清理备份失败：${e?.message ?? e}`, "err");
    });
  },
  "metrics-refresh"() {
    state.metricsReady = false;
    renderInspector();
    refreshMetrics();
  },
  "metrics-snapshot"() {
    if (!window.modwork?.metrics) return;
    state.consoleOpen = true;
    state.consoleTab = "build";
    appendConsoleLine("> \u5BFC\u51FA\u6307\u6807\u5FEB\u7167", "task");
    window.modwork.metrics.snapshot({ days: state.metricsDays }).then((r) => {
      if (!r || !r.ok) {
        appendConsoleLine(`  \u5931\u8D25\uFF1A${(r && (r.error || r.reason)) || "\u672A\u77E5\u539F\u56E0"}`, "err");
        render();
        return;
      }
      appendConsoleLine(`  \u5DF2\u5199\u5165 ${r.file}`, "ok");
      for (const line of String(r.report ?? "").split("\n").filter((l) => l.trim() !== "")) {
        appendConsoleLine(`  ${line}`, "dim");
      }
      render();
    }).catch((err) => {
      appendConsoleLine(`  \u5BFC\u51FA\u51FA\u9519\uFF1A${err && err.message}`, "err");
      render();
    });
  },
  "install-template"() {
    if (!window.modwork?.template) return;
    const run = (allowUnsigned) => {
      state.consoleOpen = true;
      state.consoleTab = "build";
      appendConsoleLine(`> \u5B89\u88C5\u6A21\u677F\u5305${allowUnsigned ? "\uFF08\u672A\u7B7E\u540D\uFF09" : ""}`, "task");
      window.modwork.template.install({ allowUnsigned }).then((r) => {
        if (!r) {
          render();
          return;
        }
        if (r.canceled) {
          appendConsoleLine("  \u5DF2\u53D6\u6D88", "dim");
          render();
          return;
        }
        if (!r.ok) {
          appendConsoleLine(`  \u62D2\u7EDD\uFF1A${r.error || r.code || "\u672A\u77E5\u539F\u56E0"}`, "err");
          render();
          if (r.needsUnsigned && window.confirm("\u8FD9\u4E2A\u6A21\u677F\u5305\u6CA1\u6709\u53EF\u4FE1\u7B7E\u540D\u3002\n\u4ECD\u7136\u5B89\u88C5\u5417\uFF08\u53EA\u80FD\u7528\u4E8E\u672C\u5730\u5F00\u53D1\uFF0C\u4E0D\u80FD\u8FDB\u53EF\u4FE1\u751F\u6210\u8DEF\u5F84\uFF09\uFF1F")) {
            run(true);
          }
          return;
        }
        state.templates = r.items ?? state.templates;
        state.templatesReady = true;
        appendConsoleLine(
          `  \u5DF2\u5B89\u88C5 ${r.entry.id}@${r.entry.version} \xB7 ${r.entry.files} \u4E2A\u6587\u4EF6 \xB7 ${r.entry.bytes} \u5B57\u8282${r.entry.verified ? "" : " \xB7 \u672A\u7B7E\u540D"}`,
          "ok"
        );
        render();
      }).catch((err) => {
        appendConsoleLine(`  \u5B89\u88C5\u51FA\u9519\uFF1A${err && err.message}`, "err");
        render();
      });
    };
    run(false);
  },
  "uninstall-template"(t) {
    if (!window.modwork?.template) return;
    const id = t.dataset.id;
    const version = t.dataset.version;
    if (!window.confirm(`\u5378\u8F7D\u6A21\u677F ${id}@${version}\uFF1F\n\u6A21\u677F\u6587\u4EF6\u4F1A\u88AB\u5220\u9664\uFF0C\u5DF2\u751F\u6210\u7684\u9879\u76EE\u4E0D\u53D7\u5F71\u54CD\u3002`)) return;
    window.modwork.template.remove({ id, version }).then((r) => {
      if (r && r.ok) {
        state.templates = r.items ?? state.templates;
        appendConsoleLine(`\u5DF2\u5378\u8F7D ${id}@${version}`, "dim");
      }
      render();
    }).catch((e) => {
      appendConsoleLine(`卸载模板失败：${e?.message ?? e}`, "err");
      render();
    });
  },
  "select-target-version"(t) {
    const hit = targets.find((x) => x.id === t.dataset.id);
    if (!hit) return;
    // 不可构建的目标点了没有任何意义：broken 的失败原因已经写在卡片上
    if (!targetSelectable(hit)) {
      appendConsoleLine(`目标 ${hit.id} 当前${LEVEL_LABEL[hit.level] ?? hit.level}，不能选：${hit.note}`, "warn");
      render();
      return;
    }
    const api = window.modwork?.minecraft;
    if (!api?.ensureVersion) {
      state.minecraftInstall = { mc: hit.mc, running: false, error: "桌面端下载接口未就绪，请重启工作台后重试。" };
      render();
      return;
    }
    state.minecraftInstall = { mc: hit.mc, phase: "check", running: true, percent: null, error: null };
    render();
    api.ensureVersion(hit.mc).then((r) => {
      if (!r?.ok) {
        state.minecraftInstall = { mc: hit.mc, running: false, error: r?.error ?? "未知错误" };
        appendConsoleLine(`Minecraft ${hit.mc} 本体准备失败：${r?.error ?? "未知错误"}`, "err");
        render();
        return;
      }
      state.minecraftVersions = {
        ...(state.minecraftVersions ?? {}),
        [hit.mc]: { available: true, size: r.size ?? null }
      };
      const stillChoosing = state.modal === "targets" && state.targetPickerLoader === hit.loader;
      if (stillChoosing) {
        // 目标写回规格；后续生成与构建都以 spec.target 为准。
        setSelectedTarget(hit);
        state.materialVersion = null;
        appendConsoleLine(
          r.alreadyPresent
            ? `Minecraft ${hit.mc} 本体文件已就绪，已选中 ${hit.loader}。`
            : `Minecraft ${hit.mc} 本体下载并校验完成，已选中 ${hit.loader}。`,
          "ok"
        );
      } else {
        appendConsoleLine(`Minecraft ${hit.mc} 本体已准备好；重新打开目标选择即可选中。`, "ok");
      }
      state.minecraftInstall = null;
      render();
    }).catch((err) => {
      state.minecraftInstall = { mc: hit.mc, running: false, error: err?.message ?? String(err) };
      appendConsoleLine(`Minecraft ${hit.mc} 本体准备失败：${err?.message ?? err}`, "err");
      render();
    });
  },
  diag(t) {
    const order = { error: 0, warn: 1, info: 2 };
    const d = [...state.diags].sort((a, b) => order[a.level] - order[b.level])[Number(t.dataset.i)];
    if (d && d.anchor) {
      state.modal = null;
      state.selection = { ...d.anchor };
      state.mode = "form";
      if (Number.isInteger(d.recipeIndex)) state.recipeOpen[d.recipeIndex] = true;
      requestAnimationFrame(() => {
        const card = document.querySelector(`[data-recipe-details="${d.recipeIndex}"]`);
        if (card) card.scrollIntoView({ block: "center" });
        else el("editor").scrollTop = 0;
      });
    } else if (d && d.conflict) {
      state.modal = "conflict";
    }
    render();
  },
  fix(t) {
    state.diags = state.diags.filter((d) => d.code !== t.dataset.code);
    render();
  },
  "close-modal"() {
    if(state.modal==="planner" && state.planner?.engine==="local" && state.planner.busy==="plan")
      void window.modwork.assistant.cancel();
    if (state.modal === "pixel-editor") state.pixelEditor = null;
    state.modal = null;
    render();
  },
  "conflict-accept"() {
    // 「用生成的覆盖」= 主动放弃本地改动。后端没有「无视差异强写」的通道，
    // 正确做法是把该文件的清单记录删掉，下次生成就会走 create 重新写入。
    const cur = (state.conflictList ?? [])[state.conflictIndex ?? 0];
    if (!cur) {
      state.modal = null;
      render();
      return;
    }
    const doDrop = window.modwork?.project?.dropRecord;
    if (!doDrop) {
      appendConsoleLine("这个版本还不支持丢弃记录，请手动删掉 .modwork/managed/<target>.json 里该文件的条目后再生成", "err");
      return;
    }
    doDrop(cur.rel).then((r) => {
      if (r?.ok) {
        appendConsoleLine(`已丢弃 ${cur.rel} 的写入记录，重新点「生成」会用新内容覆盖`, "dim");
        state.conflictList = state.conflictList.filter((c) => c.rel !== cur.rel);
        state.conflictIndex = 0;
        if (state.conflictList.length === 0) state.modal = null;
        render();
      } else {
        appendConsoleLine(`丢弃记录失败：${r?.error ?? "未知原因"}`, "err");
      }
    }).catch((e) => appendConsoleLine(`丢弃记录失败：${e?.message ?? e}`, "err"));
  },
  "conflict-keep"() {
    // 「保留我的」= 把磁盘现状记成新基线（不是覆盖写入，也不丢改动）
    const cur = (state.conflictList ?? [])[state.conflictIndex ?? 0];
    if (!cur) {
      state.modal = null;
      render();
      return;
    }
    const adopt = window.modwork?.project?.adoptFile;
    if (!adopt) {
      appendConsoleLine("这个版本还不支持承认现状，请手动改回文件或删掉清单记录", "err");
      return;
    }
    adopt(cur.rel).then((r) => {
      if (r?.ok) {
        appendConsoleLine(`已把 ${cur.rel} 的现状记为新基线，下次生成不会再报同一个冲突`, "dim");
        state.conflictList = state.conflictList.filter((c) => c.rel !== cur.rel);
        state.conflictIndex = 0;
        if (state.conflictList.length === 0) state.modal = null;
        render();
        refreshLint();
      } else {
        appendConsoleLine(`承认现状失败：${r?.error ?? "未知原因"}`, "err");
      }
    }).catch((e) => appendConsoleLine(`承认现状失败：${e?.message ?? e}`, "err"));
  },
  "conflict-pick"(t) {
    state.conflictIndex = Number(t.dataset.i) || 0;
    render();
  },
  noop() {
  }
};
if (window.modwork?.onJdkProgress) {
  window.modwork.onJdkProgress((progress) => {
    if (progress?.phase === "start") {
      state.jdkInstall = { ...state.jdkInstall, running: true, percent: null, error: null };
    } else if (progress?.phase === "download") {
      const received = Number(progress.received) || 0;
      const total = Number(progress.total) || 0;
      state.jdkInstall = {
        ...state.jdkInstall,
        running: true,
        percent: total > 0 ? Math.min(99, Math.floor(received / total * 100)) : null,
        receivedMb: Math.floor(received / 1024 / 1024),
        totalMb: total > 0 ? Math.ceil(total / 1024 / 1024) : undefined,
        error: null
      };
    } else if (progress?.phase === "error") {
      state.jdkInstall = { running: false, error: progress.error ?? "下载失败", home: null };
    } else if (progress?.phase === "complete") {
      state.jdkInstall = { running: false, percent: 100, home: progress.home ?? null, error: null };
      window.modwork.env().then((env) => {
        state.env = env;
        if (state.modal === "jdks") render();
      });
    }
    if (state.modal === "jdks") render();
  });
}
if (window.modwork?.minecraft?.onProgress) {
  window.modwork.minecraft.onProgress((progress) => {
    if (!progress || state.minecraftInstall?.mc !== progress.version) return;
    const received = Number(progress.received) || 0;
    const total = Number(progress.total) || 0;
    state.minecraftInstall = {
      ...state.minecraftInstall,
      phase: progress.phase ?? state.minecraftInstall.phase,
      percent: total > 0 ? Math.min(99, Math.floor(received / total * 100)) : null,
      receivedMb: received > 0 ? Math.floor(received / 1024 / 1024) : undefined,
      totalMb: total > 0 ? Math.ceil(total / 1024 / 1024) : undefined,
    };
    if (state.modal === "targets") render();
  });
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const fn = handlers[t.dataset.act];
  if (!fn) return;
  e.stopPropagation();
  fn(t, e);
});
document.addEventListener("toggle", (e) => {
  const details = e.target?.closest?.("details[data-recipe-details]");
  if (!details) return;
  state.recipeOpen[Number(details.dataset.recipeDetails)] = details.open;
}, true);
document.addEventListener("input", (e) => {
  if (state.modal==="planner" && e.target.dataset.plan) {
    const key=e.target.dataset.plan;
    state.planner[key]=e.target.value;
    if(key!=="query") {
      state.planner.plan=null;
      el("modalRoot").querySelector("[data-preview]")?.remove();
      el("modalRoot").querySelector('[data-act="plan-apply"]').disabled=true;
    } else {
      state.planner.apiResult="";
      el("modalRoot").querySelector(".planner pre").textContent="点击查询查看当前成员。";
    }
    return;
  }
  if (e.target.id === "pixelColorPicker" && state.pixelEditor) {
    state.pixelEditor.color = e.target.value;
    const label = e.target.parentElement?.querySelector("span");
    if (label) label.textContent = e.target.value.toUpperCase();
    return;
  }
  const metaInput = e.target.closest("[data-scope]");
  if (metaInput) {
    const bucket = metaInput.dataset.scope === "target" ? state.settings.target : state.settings.meta;
    const key2 = metaInput.dataset.key;
    bucket[key2] = key2 === "javaMajor" ? Number(metaInput.value) : metaInput.value;
    return;
  }
  // 配方字段走独立属性：它要动数组/嵌套对象，不能像 data-bind 那样直接 node[key]=value
  const recInput = e.target.closest("[data-recipe]");
  if (recInput) {
    const index = recInput.dataset.recipeIndex === undefined ? null : Number(recInput.dataset.recipeIndex);
    const rnode = index === null ? selected() : (state.spec.recipes ?? [])[index];
    if (!rnode || (index === null && rnode.kind !== "recipe")) return;
    const path = recInput.dataset.recipe;
    if (applyRecipeField(rnode, path, recInput.value)) {
      recInput.setAttribute("aria-invalid", "false");
      state.dirty = true;
      if (path === "type" || path === "unlock" || path === "resultItem") {
        if (index !== null) state.recipeOpen[index] = true;
        renderEditor();
      } else {
        const card = recInput.closest(".recipe-card");
        if (path === "id" && card) card.querySelector(".recipe-card-name").textContent = rnode.id;
        if (path === "resultCount" && card) card.querySelector(".recipe-yield").textContent = "× " + rnode.result.count;
      }
    } else if (path === "type") recInput.value = rnode.type;
    else recInput.setAttribute("aria-invalid", "true");
    return;
  }
  const input = e.target.closest("[data-bind]");
  if (!input) return;
  const node = selected();
  if (!node) return;
  const key = input.dataset.bind;
  const raw = input.value;
  if (node.kind === "mob" && key === "mobElement") {
    const reason = setMobElement(state.spec, node, raw);
    if (reason) {
      input.value = hasElementPowers(node) ? node.element : "plain";
      window.alert(reason);
      return;
    }
    state.recipeOpen = {};
    state.dirty = true;
    render();
    return;
  }
  if (key === "english") {
    const code = englishKey(node);
    const table = ((state.spec.lang ??= {}).en_us ??= {});
    if (raw.trim()) table[code] = raw.trim();
    else delete table[code];
    if (node.kind === "mob") {
      const egg = `item.${nsOf()}.${node.id}_spawn_egg`;
      if (raw.trim()) table[egg] = raw.trim() + " Spawn Egg";
      else delete table[egg];
    }
    state.dirty = true;
    return;
  }
  if (node.kind === "block" && (key === "tool" || key === "harvest")) {
    if (key === "tool") node.tool = raw;
    if (key === "harvest" || raw === "none") {
      node.requiresTool = key === "harvest" && raw !== "free";
      node.toolLevel = node.requiresTool ? raw : "any";
    }
    state.dirty = true;
    renderEditor();
    return;
  }
  const numeric = {
    ...(hasElementPowers(node) ? dragonStats : {}),
    durability:[0,99999,0],
    maxStack: [1, 64, 0], hardness: [0, 100, 1], light: [0, 15, 0],
    nutrition: [1, 20, 0], saturation: [0, 5, 1],
    attackDamage: [0, 100, 1], attackSpeed: [-4, 4, 1],
    maxHealth: [1, 1024, 0], movementSpeed: [0.01, 2, 2],
    width: [0.1, 16, 1], height: [0.1, 16, 1]
  }[key];
  if (numeric) {
    // 数值输入必须夹取：空串 Number("") === 0、字母是 NaN，
    // 这些值一旦进 spec 就会写出 NaN 或者 -1 的硬度，后端只能再兜一层。
    const num = Number(raw);
    const [min, max, precision] = numeric;
    if (raw === "" || raw === null || !Number.isFinite(num) || num < min || num > max) {
      input.setAttribute("aria-invalid", "true");
      return;
    }
    input.setAttribute("aria-invalid", "false");
    const scale = 10 ** precision;
    node[key] = Math.round(num * scale) / scale;
    if (key === "nestChance") {
      const habitat = document.querySelector("[data-mob-habitat]");
      if (habitat) habitat.textContent = node[key] ? habitat.dataset.home + "可以找到巢穴。" : "野外巢穴已关闭。";
    }
    state.dirty = true;
    return;
  } else if (key === "id") {
    const outputs = registeredItems(node, raw);
    const collision = (collection("mob").some(hasElementPowers) && outputs.includes("sky_chime")) ||
      [...collection("item"), ...collection("block"), ...collection("mob")].some(n =>
      n !== node && registeredItems(n).some(id => outputs.includes(id)));
    if (!ID_RE.test(raw) || collision) {
      input.title = collision ? "该 ID 已被使用" : "请使用 2–64 位小写字母、数字或下划线，以字母开头";
      input.setAttribute("aria-invalid", "true");
      return;
    }
    input.title = "";
    input.setAttribute("aria-invalid", "false");
    const old = node.id;
    renameRecipeRefs(node, old, raw);
    node.id = raw;
    renameLangKey(node, old, raw);
    if (node.kind === "item" || node.kind === "block" || node.kind === "mob") {
      for (const section of document.querySelectorAll("[data-output-role]")) {
        const id = section.dataset.outputRole === "spawn" ? node.id + "_spawn_egg" : recipeOutputId(node);
        section.querySelectorAll("[data-recipe-fixed-output]").forEach(output => { output.textContent = nsOf()+":"+id; });
        section.querySelectorAll("[data-recipe-owner-output]").forEach(output => { output.textContent = "产物："+nsOf()+":"+id; });
      }
    }
    if (state.selection.id === old) state.selection.id = raw;
    state.diags.forEach((d) => {
      if (d.anchor && d.anchor.id === old) d.anchor.id = raw;
    });
    state.dirty = true;
    renderRail();
    renderInspector();
    return;
  } else {
    state.dirty = true;
    node[key] = key === "dropItem" ? raw.trim() : raw;
    if (key === "name") syncLangName(node);
    if (key === "color") {
      if (node.kind === "mob") {
        const icon = document.querySelector(".dragon-summary svg");
        if (icon) icon.outerHTML = portrait(node);
      }
      renderRail();
      renderInspector();
    }
  }
});
document.addEventListener("input", e => {
  if (!e.target.matches("[data-bind],[data-recipe]")) return;
  if (state.dirty) {
    renderTopbar();
    renderWorkflow();
    renderRail();
    renderInspector();
    if (el("console").querySelector(".artifact-chip")) renderConsole();
  }
});
document.addEventListener("focusout", e => {
  if (!e.target.matches('[aria-invalid="true"][data-bind], [aria-invalid="true"][data-recipe]')) return;
  const input = e.target;
  const r = state.spec.recipes?.[Number(input.dataset.recipeIndex)];
  const field = input.dataset.recipe;
  input.value = field ? ({ id:r?.id, time:r?.cookingtime, xp:r?.experience, resultCount:r?.result?.count }[field] ?? "") :
    (selected()?.[input.dataset.bind] ?? input.defaultValue);
  input.setAttribute("aria-invalid","false");
});
document.addEventListener("change", (e) => {
  if (e.target.id !== "pixelImageInput") return;
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) importPixelImage(file);
});
document.addEventListener("pointerdown", (e) => {
  const point = pixelPoint(e);
  const editor = state.pixelEditor;
  if (!point || !editor) return;
  if (e.button !== 0) return;
  e.preventDefault();
  if (editor.tool === "picker") {
    const cell = editor.pixels[point.y * 16 + point.x];
    if (cell) {
      editor.color = `#${cell.slice(1, 7)}`;
      const picker = el("pixelColorPicker");
      if (picker) picker.value = editor.color;
      const label = picker?.parentElement?.querySelector("span");
      if (label) label.textContent = editor.color.toUpperCase();
    }
    return;
  }
  if (editor.tool === "fill") {
    const before = editor.pixels.slice();
    if (pixelFill(editor, point.x, point.y)) {
      if (editor.undo.length >= 50) editor.undo.shift();
      editor.undo.push(before);
      editor.redo = [];
    }
    const root = el("modalRoot");
    if (root) root.innerHTML = renderPixelEditorModal();
    drawPixelCanvas();
    return;
  }
  editor.drawing = true;
  editor.lastPoint = { x: point.x, y: point.y };
  editor.paintSnapshot = editor.pixels.slice();
  editor.paintChanged = pixelWrite(editor, point.x, point.y, editor.tool === "eraser" ? null : editor.color.toLowerCase() + "ff");
  point.canvas.setPointerCapture?.(e.pointerId);
  drawPixelCanvas();
});
document.addEventListener("pointermove", (e) => {
  const editor = state.pixelEditor;
  const point = pixelPoint(e);
  if (!editor?.drawing || !point) return;
  e.preventDefault();
  const from = editor.lastPoint ?? point;
  const dx = point.x - from.x, dy = point.y - from.y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let s = 1; s <= steps; s++) {
    const x = Math.round(from.x + dx * s / steps);
    const y = Math.round(from.y + dy * s / steps);
    editor.paintChanged = pixelWrite(editor, x, y, editor.tool === "eraser" ? null : editor.color.toLowerCase() + "ff") || editor.paintChanged;
  }
  editor.lastPoint = { x: point.x, y: point.y };
  drawPixelCanvas();
});
const stopPixelDrawing = () => {
  const editor = state.pixelEditor;
  if (!editor?.drawing) return;
  editor.drawing = false;
  if (editor.paintChanged) {
    if (editor.undo.length >= 50) editor.undo.shift();
    editor.undo.push(editor.paintSnapshot);
    editor.redo = [];
  }
  editor.paintSnapshot = null;
  editor.paintChanged = false;
  const root = el("modalRoot");
  if (root && state.modal === "pixel-editor") {
    root.innerHTML = renderPixelEditorModal();
    drawPixelCanvas();
  }
};
document.addEventListener("pointerup", stopPixelDrawing);
document.addEventListener("pointercancel", stopPixelDrawing);
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.hasAttribute?.("data-brush") && e.target.closest("[data-matrix]")?.querySelector('[data-act="append-material"]')) {
    e.preventDefault();
    editMatrix(e.target, "add");
    return;
  }
  if (e.key === "Escape" && state.modal) {
    if(state.modal==="planner") return handlers["close-modal"]();
    if (state.modal === "pixel-editor") state.pixelEditor = null;
    state.modal = null;
    render();
  }
});
render();
if (window.modwork && window.modwork.isDesktop) {
  window.modwork.info().then((info) => {
    state.info = info;
    render();
  }).catch((e) => {
    appendConsoleLine(`读取应用信息失败：${e?.message ?? e}`, "err");
  });
  window.modwork.env().then((env) => {
    state.env = env;
    render();
  }).catch((err) => {
    state.env = { ok: false, required: 25, jdks: [], error: String(err && err.message) };
    render();
  });
  if (window.modwork.build) {
    window.modwork.build.onLine(({ text, kind }) => appendConsoleLine(text, kind));
  }
  if (window.modwork.run && window.modwork.run.onEnded) {
    // runClient 是长驻任务：开始是一次 IPC，结束只能靠事件回来
    window.modwork.run.onEnded((r) => {
      state.build = { running: false, mode: null, result: r, lastRun: r };
      if (r?.ok && r.modLoaded && r.resourcesLoaded && !r.runtimeIssue && !state.dirty && state.workflowStatus.runningSnapshot === workflowSnapshot()) {
        state.workflowStatus.testedSnapshot = state.workflowStatus.runningSnapshot;
      }
      state.workflowStatus.runningSnapshot = null;
      if (r?.cancelled) appendConsoleLine("试玩已停止。", "dim");
      else if (r?.ok) appendConsoleLine("客户端已正常退出，模组和资源加载成功。", "ok");
      else appendConsoleLine(r?.error || "试玩未完成，请查看上方诊断和日志。", "err");
      render();
    });
  }
  if (window.modwork.project) {
    window.modwork.project.current().then((r) => {
      if (r?.error) appendConsoleLine("启动时打开工程失败 · " + r.error + " 可通过「打开 / 新建工程」选择其他目录。", "err");
      if (r && r.ok && r.spec) {
        state.project = r.path;
        adoptSpec(r.spec);
        render();
      }
      refreshLint();
      refreshBackups();
      refreshTemplates();
      refreshKept();
      refreshMetrics();
    }).catch((e) => {
      appendConsoleLine(`读取工程失败：${e?.message ?? e}`, "err");
      // stack 也打出来：这类错误多半是渲染期崩的，只留 message 定位不到行号
      if (e?.stack) appendConsoleLine(String(e.stack).split("\n").slice(0, 6).join(" | "), "err");
      refreshLint();
      refreshBackups();
      refreshTemplates();
      refreshKept();
      refreshMetrics();
    });
  } else {
    refreshLint();
    refreshBackups();
    refreshTemplates();
    refreshKept();
    refreshMetrics();
  }
}
