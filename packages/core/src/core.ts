// @modwork/core —— 由 0.1.0 发行包 app.asar 内的 esbuild bundle 反编译恢复。
// 逻辑逐字保留；模块边界见下方 "// packages/core/src/*.ts" 注释，后续按边界拆分。
import * as __path from "node:path";
import * as __fs from "node:fs";
import * as __fsp from "node:fs/promises";
import * as __crypto from "node:crypto";
import * as __zlib from "node:zlib";
import * as __stream from "node:stream";
import * as __sp from "node:stream/promises";
import * as __cp from "node:child_process";
import { blockTool, fullId, inspectGameplay, recipeAdvancement, recipeData } from "./gameplay.js";
import { isDragon, hasElementPowers } from "./dragon-kit.js";
import { emitDragons } from "./dragons.js";
import {armorHelper, gearIcon, gearProperties, gearResources, isGear} from "./equipment.js";

export {
  BACKUP_KEEP_DAYS,
  BACKUP_KEEP_RUNS,
  BACKUP_MIN_KEEP,
  ARTIFACT_REL,
  DEFAULT_GRADLE_MIRRORS,
  GenError,
  PROFILES,
  RESOURCE_ROOT,
  SPEC_FILENAME,
  SPEC_SCHEMA_VERSION,
  VERIFIED_PACK_VERSIONS,
  WRAPPER_FILES,
  MANIFEST_SCHEMA_VERSION,
  adoptiumUrl,
  appendAudit,
  appendAuditBatch,
  applyTxn,
  archiveTxn,
  auditPath,
  auditRecord,
  deleteBackup,
  listBackups,
  loadManifest,
  migrateManifestData,
  pruneBackups,
  pruneAudit,
  readAudit,
  reconcileManifest,
  readBackupMeta,
  restoreBackup,
  registerManifestMigration,
  renderPlanReport,
  summarizePlan,
  beginTxn,
  buildPackMeta,
  comboKey,
  commitTxn,
  comparePackVersion,
  crc32,
  createJail,
  dataDir,
  decide,
  defaultPolicy,
  defaultScanRoots,
  defaultSpec,
  detectEol,
  diagnoseJdks,
  detectJdks,
  dropBase,
  comboOfSpec,
  defineEmitter,
  emitContent,
  emitContentWith,
  emitPackMeta,
  emitWith,
  emitterSupport,
  fabricEmitter,
  getEmitter,
  listEmitters,
  registerEmitter,
  unregisterEmitter,
  validateEmitEntries,
  emptyManifest,
  ensureDir,
  ensureGradle,
  ensureGradleWrapper,
  ensureJdk,
  extractZip,
  findCachedJdk,
  findGradle,
  forgetBase,
  formatPackVersion,
  generateTexture,
  gradleCommand,
  gradleDistributionUrl,
  hasWrapper,
  homesFromPath,
  inspectGradleHome,
  jdkSources,
  launcherIn,
  lintPlan,
  lintProject,
  listRegions,
  listTunaJdks,
  listZip,
  loadState,
  majorOf,
  manifestsEqual,
  mergeEntries,
  mergeFile,
  normalizeSpec,
  langKeyForMod,
  packVersionsFor,
  packVersionsFromVersionJson,
  packagePath,
  parseArtifactJson,
  parseGradleLine,
  parseMc,
  parsePackVersionBlock,
  parseReleaseFile,
  pathExists,
  paths,
  pickJdk,
  planEntriesFor,
  planMerge,
  profileFor,
  readArtifact,
  readBase,
  readEntry,
  readGradleVersion,
  readJarMeta,
  readJdk,
  readManifest,
  readPngSize,
  readSpec,
  readTextOrNull,
  recoverTxn,
  regionBody,
  regionDoc,
  regionsToClear,
  removeRecord,
  render,
  renderBlock,
  rollbackTxn,
  runGenerate,
  safeRelPath,
  satisfiesRange,
  saveState,
  scaffold,
  scanKeptAssets,
  installTemplate,
  listInstalledTemplates,
  templateLockSummary,
  loadInstalledTemplate,
  uninstallTemplate,
  assertTemplateTrusted,
  signTemplatePayload,
  verifyTemplateSignature,
  validateTemplatePack,
  templatePackDigest,
  templateVars,
  renderTemplateText,
  entriesFromTemplatePack,
  emitterFromTemplate,
  emitFromInstalledTemplate,
  registerTemplateEmitter,
  targetIdFor,
  scaffoldVars,
  scanPending,
  scanRegions,
  sha256,
  sortDiagnostics,
  startGradle,
  stripRegions,
  summarize,
  supportLevel,
  toContentSpec,
  toPackVersion,
  toScaffoldSpec,
  tunaDir,
  upsertRecord,
  verifyArtifact,
  workspacePaths,
  writeBase,
  writeManifestAtomic,
  writeSpec,
  writeTextAtomic,
  collectMetrics,
  metricsDayList,
  metricsRates,
  renderMetricsReport,
  writeMetricsSnapshot
};

// packages/core/src/errors.ts
var GenError = class extends Error {
  code;
  detail;
  constructor(code, detail = "") {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "GenError";
    this.code = code;
    this.detail = detail;
  }
};

// packages/core/src/hash.ts
function sha256(data) {
  const h = (0, __crypto.createHash)("sha256");
  h.update(typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data));
  return h.digest("hex");
}

// packages/core/src/regions.ts
var MARK = /^([ \t]*)(?:\/\/|#)\s*@gen:(start|end)\s+([A-Za-z0-9_.-]+)[ \t]*$/;
var MARKLIKE = /^[ \t]*(?:\/\/|#)\s*@gen:/;
var NAME = /^[a-z][a-z0-9_.-]{0,63}$/;
function detectEol(src) {
  const crlf = src.split("\r\n").length - 1;
  const totalLf = src.split("\n").length - 1;
  const loneLf = totalLf - crlf;
  if (crlf > 0 && loneLf > 0) throw new GenError("MIXED_EOL", `CRLF=${crlf} LF=${loneLf}`);
  return crlf > 0 ? "\r\n" : "\n";
}
function scanRegions(src) {
  const eol = detectEol(src);
  const lines = src.split(/\r?\n/);
  const regions = /* @__PURE__ */ new Map();
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const m = MARK.exec(lines[i]);
    if (!m) {
      if (MARKLIKE.test(lines[i])) throw new GenError("REGION_BAD_NAME", lines[i].trim());
      continue;
    }
    const indent = m[1];
    const kind = m[2];
    const id = m[3];
    if (!NAME.test(id)) throw new GenError("REGION_BAD_NAME", id);
    if (kind === "start") {
      if (open !== null) throw new GenError("REGION_NESTED", `${open.id} > ${id}`);
      open = { id, line: i, indent };
    } else {
      if (open === null) throw new GenError("REGION_UNMATCHED_END", id);
      if (open.id !== id) throw new GenError("REGION_CROSSED", `${open.id} / ${id}`);
      const list = regions.get(id) ?? [];
      list.push({ startLine: open.line, endLine: i, indent: open.indent });
      regions.set(id, list);
      open = null;
    }
  }
  if (open !== null) throw new GenError("REGION_UNMATCHED_START", open.id);
  return { eol, lines, regions };
}
function regionBody(scan, region) {
  return scan.lines.slice(region.startLine + 1, region.endLine).join(scan.eol);
}
function listRegions(src) {
  return [...scanRegions(src).regions.keys()];
}
function mergeFile(src, blocks) {
  const scan = scanRegions(src);
  const ids = Object.keys(blocks);
  for (const id of ids) {
    const hits = scan.regions.get(id);
    if (!hits) throw new GenError("REGION_MISSING", id);
    if (hits.length > 1) throw new GenError("REGION_DUPLICATED", id);
  }
  const ordered = ids.map((id) => ({ id, r: scan.regions.get(id)[0] })).sort((a, b) => b.r.startLine - a.r.startLine);
  let out = scan.lines;
  for (const { id, r } of ordered) {
    const body = blocks[id] === "" ? [] : blocks[id].split(/\r?\n/).map((line) => line.trim() ? r.indent + line : "");
    out = [...out.slice(0, r.startLine + 1), ...body, ...out.slice(r.endLine)];
  }
  return out.join(scan.eol);
}
function stripRegions(src) {
  const scan = scanRegions(src);
  const all = [...scan.regions.values()].flat().sort((a, b) => b.startLine - a.startLine);
  let out = scan.lines;
  for (const r of all) {
    out = [...out.slice(0, r.startLine + 1), ...out.slice(r.endLine)];
  }
  return out.join(scan.eol);
}
function renderBlock(region, indent, lines) {
  const body = lines.map((l) => l.trim() ? indent + l : "").join("\n");
  return `${indent}// @gen:start ${region}
${body}
${indent}// @gen:end ${region}`;
}

// packages/core/src/merge3.ts
function planMerge(input) {
  const currentScan = scanRegions(input.current);
  let baseScan = null;
  if (input.base !== null) {
    try {
      baseScan = scanRegions(input.base);
    } catch (err) {
      if (err instanceof GenError) baseScan = null;
      else throw err;
    }
  }
  const outsideChanged = baseScan !== null ? stripRegions(input.base) !== stripRegions(input.current) : false;
  const conflicts = [];
  for (const [id, next] of Object.entries(input.next)) {
    const hits = currentScan.regions.get(id);
    if (!hits) return { kind: "recreate", reason: "REGION_MISSING", outsideChanged };
    if (hits.length > 1) return { kind: "recreate", reason: "REGION_DUPLICATED", outsideChanged };
    const currentBody = regionBody(currentScan, hits[0]);
    if (baseScan !== null) {
      const baseHit = baseScan.regions.get(id)?.[0];
      if (baseHit) {
        const baseBody = regionBody(baseScan, baseHit);
        if (currentBody !== baseBody) {
          conflicts.push({ region: id, base: baseBody, current: currentBody, next });
        }
        continue;
      }
      conflicts.push({ region: id, base: null, current: currentBody, next });
      continue;
    }
    const expected = input.expectedRegionSha?.[id];
    if (expected === void 0) {
      return { kind: "recreate", reason: "REGION_MISSING", outsideChanged };
    }
    if (sha256(currentBody) !== expected) {
      conflicts.push({ region: id, base: null, current: currentBody, next });
    }
  }
  if (conflicts.length > 0) return { kind: "conflict", conflicts, outsideChanged };
  return { kind: "apply", outsideChanged };
}

// packages/core/src/decide.ts
// 每个返回值都带 matrixRow —— 方案 §1.2 决策矩阵的行号（1..14，0 = 矩阵未覆盖的内部短路）。
// 审计日志的 matrixRow 字段直接取它，可据此回答「这条决策走了矩阵哪一行」。
function decide(i) {
  if (i.pathEscaped) return { op: "skip", code: "PATH_ESCAPE", matrixRow: 14 };
  const sameAsWritten = i.diskSha256 !== void 0 && i.diskSha256 === i.record?.sha256AfterWrite;
  if (i.planned) {
    if (!i.onDisk) return { op: "create", matrixRow: 1 };
    if (!i.record) {
      if (i.policy === "merge" && i.regionState === "ok") return { op: "merge", matrixRow: 6 };
      return { op: "skip", code: "UNMANAGED_COLLISION", matrixRow: 2 };
    }
    if (i.policy === "seed") return { op: "skip", code: "SEED_KEPT", matrixRow: 5 };
    if (i.policy === "owned") {
      return sameAsWritten ? { op: "update", matrixRow: 3 } : { op: "conflict", code: "USER_EDIT_CONFLICT", matrixRow: 4 };
    }
    const state = i.regionState ?? "broken";
    if (state === "ok") return { op: "merge", matrixRow: 6 };
    if (state === "edited") return { op: "conflict", code: "REGION_EDIT_CONFLICT", matrixRow: 7 };
    return { op: "conflict", code: "REGION_STRUCTURE_BROKEN", matrixRow: 8 };
  }
  if (!i.onDisk) return { op: "skip", code: "NOTHING", matrixRow: 0 };
  if (!i.record) return { op: "skip", code: "UNMANAGED_FILE", matrixRow: 13 };
  if (i.policy === "seed") return { op: "skip", code: "SEED_ORPHAN_KEPT", matrixRow: 11 };
  if (i.policy === "merge") return { op: "keep", matrixRow: 12 };
  return sameAsWritten ? { op: "trash", matrixRow: 9 } : { op: "skip", code: "ORPHAN_USER_EDITED", matrixRow: 10 };
}
function regionsToClear(record) {
  if (!record || record.policy !== "merge" || !record.regions) return [];
  return Object.keys(record.regions);
}

// packages/core/src/manifest.ts
function emptyManifest(at) {
  return { schemaVersion: 1, lastContentChangeAt: at, records: {} };
}
async function readManifest(file) {
  try {
    const raw = await (0, __fsp.readFile)(file, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed.schemaVersion !== 1) throw new Error(`unsupported manifest schema ${parsed.schemaVersion}`);
    return parsed;
  } catch (err) {
    const code = err.code;
    if (code === "ENOENT") return null;
    throw err;
  }
}
async function writeManifestAtomic(file, m) {
  await (0, __fsp.mkdir)(__path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await (0, __fsp.writeFile)(tmp, `${JSON.stringify(m, null, 2)}
`, "utf8");
  await (0, __fsp.rename)(tmp, file);
}
function stableRecords(m) {
  const keys = Object.keys(m.records).sort();
  return JSON.stringify(keys.map((k) => [k, m.records[k]]));
}
function manifestsEqual(a, b) {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  if (a.lastContentChangeAt !== b.lastContentChangeAt) return false;
  return stableRecords(a) === stableRecords(b);
}
function stableRegions(rec) {
  const r = rec.regions ?? {};
  return JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]));
}
function contentEqual(a, b) {
  return a.owner === b.owner && a.policy === b.policy && a.sha256AfterWrite === b.sha256AfterWrite && stableRegions(a) === stableRegions(b);
}
function upsertRecord(m, rel, rec) {
  const prev = m.records[rel];
  if (prev && contentEqual(prev, rec)) return false;
  m.records[rel] = rec;
  m.lastContentChangeAt = rec.lastContentChangeAt;
  return true;
}
function removeRecord(m, rel, at) {
  if (!(rel in m.records)) return false;
  delete m.records[rel];
  m.lastContentChangeAt = at;
  return true;
}

// packages/core/src/audit.ts
// 企业级差距清单 P0-1：审计日志。append-only JSONL，按天分文件，与 txid 关联。
// 只追加不改写 —— 崩溃恢复后可以拿 txn/<txid>/state.json 与 audit 对账。
var AUDIT_KEEP_DAYS = 30;
function auditDateKey(iso) {
  return iso.slice(0, 10);
}
function auditPath(work, iso) {
  return __path.join(work, "audit", `${auditDateKey(iso)}.jsonl`);
}
function auditRecord(input) {
  return {
    ts: input.ts,
    txid: input.txid,
    actor: input.actor ?? "local-user",
    op: input.op,
    file: input.file ?? null,
    matrixRow: input.matrixRow ?? 0,
    action: input.action,
    diag: input.diag ?? null,
    beforeSha: input.beforeSha ?? null,
    afterSha: input.afterSha ?? null,
    resolution: input.resolution ?? null
  };
}
async function appendAuditBatch(work, recs) {
  if (recs.length === 0) return [];
  const byDate = new Map();
  for (const r of recs) {
    const k = auditDateKey(r.ts);
    if (!byDate.has(k)) byDate.set(k, []);
    byDate.get(k).push(r);
  }
  const written = [];
  for (const [k, list] of byDate) {
    const file = __path.join(work, "audit", `${k}.jsonl`);
    await ensureDir(__path.dirname(file));
    await (0, __fsp.appendFile)(file, `${list.map((r) => JSON.stringify(r)).join("\n")}\n`, "utf8");
    written.push(file);
  }
  return written;
}
function appendAudit(work, rec) {
  return appendAuditBatch(work, [rec]);
}
async function readAudit(work, iso) {
  try {
    const raw = await (0, __fsp.readFile)(auditPath(work, iso), "utf8");
    return raw.split("\n").filter((l) => l.trim() !== "").map((l) => JSON.parse(l));
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

// packages/core/src/metrics.ts
// 企业级差距清单 P2-2：结构化指标。
// 事实来源只有两处：audit/*.jsonl（只追加，记「每次生成动了什么」）与 managed/*.json
// （清单，记「每个工程现在有什么」）。这里只做只读汇总，不另记一套事件 —— 否则审计与
// 指标迟早对不上，对不上时又不知道该信哪个。
var METRICS_SCHEMA = 1;
var METRICS_DEFAULT_DAYS = 7;
var METRICS_TOP_DIAGS = 8;
var METRICS_MAX_RUNS = 50;
function metricsDayList(days, untilIso) {
  const n = Math.max(1, Math.min(365, Number(days) || METRICS_DEFAULT_DAYS));
  const end = untilIso ? new Date(untilIso) : /* @__PURE__ */ new Date();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    out.push(new Date(end.getTime() - i * 864e5).toISOString().slice(0, 10));
  }
  return out;
}
function metricsRates(totals) {
  const t = totals.files || 0;
  const r = (n) => (t === 0 ? 0 : Math.round(n / t * 1e4) / 1e4);
  return {
    write: r(totals.create + totals.update),
    skip: r(totals.skip),
    unchanged: r(totals.unchanged),
    conflict: r(totals.conflict),
    readOnly: r(totals.readOnly)
  };
}
async function collectMetrics(work, opts = {}) {
  const days = metricsDayList(opts.days, opts.until);
  const actions = { create: 0, update: 0, unchanged: 0, skip: 0, keep: 0, conflict: 0, trash: 0, other: 0 };
  const diags = /* @__PURE__ */ new Map();
  const rows = /* @__PURE__ */ new Map();
  const runs = /* @__PURE__ */ new Map();
  let files = 0;
  let badLines = 0;
  let readOnly = 0;
  const sources = [];
  for (const day of days) {
    const p = __path.join(work, "audit", `${day}.jsonl`);
    let raw;
    try {
      raw = await (0, __fsp.readFile)(p, "utf8");
    } catch (err) {
      if (err.code === "ENOENT") continue;
      throw err;
    }
    sources.push(day);
    for (const line of raw.split("\n")) {
      if (line.trim() === "") continue;
      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        badLines++;
        continue;
      }
      files++;
      if (Object.prototype.hasOwnProperty.call(actions, rec.action)) actions[rec.action]++;
      else actions.other++;
      if (rec.diag) diags.set(rec.diag, (diags.get(rec.diag) || 0) + 1);
      if (rec.matrixRow) rows.set(rec.matrixRow, (rows.get(rec.matrixRow) || 0) + 1);
      if (rec.resolution === "readonly") readOnly++;
      const key = rec.txid || "(no-txid)";
      let run = runs.get(key);
      if (!run) {
        run = {
          txid: key,
          ops: /* @__PURE__ */ new Set(),
          files: 0,
          create: 0,
          update: 0,
          unchanged: 0,
          skip: 0,
          conflict: 0,
          readOnly: 0,
          firstAt: rec.ts ?? null,
          lastAt: rec.ts ?? null
        };
        runs.set(key, run);
      }
      run.files++;
      if (Object.prototype.hasOwnProperty.call(run, rec.action)) run[rec.action]++;
      if (rec.resolution === "readonly") run.readOnly++;
      if (rec.ts && (run.firstAt === null || rec.ts < run.firstAt)) run.firstAt = rec.ts;
      if (rec.ts && (run.lastAt === null || rec.ts > run.lastAt)) run.lastAt = rec.ts;
      if (rec.op) run.ops.add(rec.op);
    }
  }
  const totals = { files, runs: runs.size, ...actions, readOnly };
  const topOf = (map, make) => [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, METRICS_TOP_DIAGS).map(make);
  const byDiag = topOf(diags, ([code, count]) => ({ code, count }));
  const byMatrixRow = topOf(rows, ([row, count]) => ({ row, count }));
  const perRun = [...runs.values()].sort((a, b) => (a.lastAt ?? "") < (b.lastAt ?? "") ? 1 : (a.lastAt ?? "") > (b.lastAt ?? "") ? -1 : 0).slice(0, METRICS_MAX_RUNS).map((r) => ({
    txid: r.txid,
    ops: [...r.ops],
    files: r.files,
    create: r.create,
    update: r.update,
    unchanged: r.unchanged,
    skip: r.skip,
    conflict: r.conflict,
    readOnly: r.readOnly,
    firstAt: r.firstAt,
    lastAt: r.lastAt
  }));
  const targets = [];
  const managedDir = __path.join(work, "managed");
  let mEntries = [];
  try {
    mEntries = await (0, __fsp.readdir)(managedDir, { withFileTypes: true });
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  for (const e of mEntries) {
    if (!e.isFile() || !e.name.endsWith(".json")) continue;
    const targetId = e.name.replace(/\.json$/, "");
    try {
      const doc = await readManifest(__path.join(managedDir, e.name));
      const byPolicy = { owned: 0, merge: 0, seed: 0, placeholder: 0 };
      let regions = 0;
      for (const rec of Object.values(doc.records || {})) {
        const pol = rec.policy || "owned";
        byPolicy[pol] = (byPolicy[pol] || 0) + 1;
        if (rec.regions) regions += Object.keys(rec.regions).length;
      }
      targets.push({ targetId, schemaVersion: doc.schemaVersion, files: Object.keys(doc.records || {}).length, byPolicy, regions });
    } catch {
      targets.push({ targetId, broken: true });
    }
  }
  targets.sort((a, b) => (a.targetId < b.targetId ? -1 : 1));
  let backups = { count: 0, bytes: 0, unreadable: 0 };
  try {
    const list = await listBackups(work);
    backups = { count: list.length, bytes: list.reduce((s, b) => s + (b.bytesTotal || 0), 0), unreadable: 0 };
  } catch {
    backups = { count: 0, bytes: 0, unreadable: 1 };
  }
  let templates = { total: 0, ok: 0, damaged: 0, verified: 0, unsigned: 0 };
  try {
    const sum = await templateLockSummary(work);
    templates = {
      total: sum.total,
      ok: sum.ok,
      damaged: sum.damaged,
      verified: sum.items.filter((i) => i.ok && i.verified).length,
      unsigned: sum.items.filter((i) => i.ok && !i.verified).length
    };
  } catch {
    // 模板仓库坏了不影响运行指标，最多是这块数字为 0
  }
  return {
    schema: METRICS_SCHEMA,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    window: { days: days.length, from: days[0] ?? null, to: days[days.length - 1] ?? null, sources, files, badLines },
    totals,
    rates: metricsRates(totals),
    byAction: actions,
    byDiag,
    byMatrixRow,
    perRun,
    targets,
    templates,
    backups
  };
}
function renderMetricsReport(m) {
  const pct = (n) => `${(n * 100).toFixed(1)}%`;
  const lines = [];
  lines.push(`窗口 ${m.window.from ?? "-"} → ${m.window.to ?? "-"}（${m.window.days} 天 / ${m.window.files} 条记录 / ${m.totals.runs} 次运行${m.window.badLines ? ` / ${m.window.badLines} 条坏行` : ""}）`);
  lines.push(`动作 create ${m.byAction.create} · update ${m.byAction.update} · unchanged ${m.byAction.unchanged} · skip ${m.byAction.skip} · conflict ${m.byAction.conflict}`);
  lines.push(`比率 写入 ${pct(m.rates.write)} · 跳过 ${pct(m.rates.skip)} · 未变 ${pct(m.rates.unchanged)} · 冲突 ${pct(m.rates.conflict)} · 只读 ${pct(m.rates.readOnly)}`);
  if (m.byDiag.length > 0) lines.push(`跳过与提示 ${m.byDiag.map((d) => `${d.code} ${d.count}`).join(" · ")}`);
  for (const t of m.targets) {
    if (t.broken) {
      lines.push(`清单 ${t.targetId}：损坏（读不出来，按只读处理）`);
      continue;
    }
    const pol = Object.entries(t.byPolicy).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v}`).join(" / ");
    lines.push(`清单 ${t.targetId}：${t.files} 文件（${pol || "空"}）${t.regions ? ` · 区域 ${t.regions}` : ""}`);
  }
  lines.push(`模板 ${m.templates.total}（已签名 ${m.templates.verified} / 未签名 ${m.templates.unsigned} / 损坏 ${m.templates.damaged}）· 备份 ${m.backups.count} 份 ${m.backups.bytes} 字节`);
  return lines.join("\n");
}
async function writeMetricsSnapshot(work, m) {
  const dir = __path.join(work, "metrics");
  await ensureDir(dir);
  const file = __path.join(dir, "last.json");
  const tmp = `${file}.tmp`;
  await (0, __fsp.writeFile)(tmp, `${JSON.stringify(m, null, 2)}
`, "utf8");
  await (0, __fsp.rename)(tmp, file);
  return file;
}
async function pruneAudit(work, nowIso, keepDays = AUDIT_KEEP_DAYS) {
  let names;
  try {
    names = await (0, __fsp.readdir)(__path.join(work, "audit"));
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  const cutoff = Date.parse(`${nowIso.slice(0, 10)}T00:00:00Z`) - keepDays * 864e5;
  const removed = [];
  for (const n of names) {
    const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(n);
    if (!m) continue;
    if (Date.parse(`${m[1]}T00:00:00Z`) < cutoff) {
      await (0, __fsp.rm)(__path.join(work, "audit", n), { force: true });
      removed.push(n);
    }
  }
  return removed;
}

// packages/core/src/migrate.ts
// 企业级差距清单 P0-2：清单 schemaVersion 迁移链。
// 规则：读到的版本低于当前 → 逐级升级（每步独立可测）；高于当前 → 只读，不猜；迁移失败 → 只读。
var MANIFEST_SCHEMA_VERSION = 1;
var MANIFEST_MIGRATIONS = /* @__PURE__ */ new Map();
function registerManifestMigration(from, fn) {
  MANIFEST_MIGRATIONS.set(from, fn);
}
// v0 → v1：早期清单没有 schemaVersion，records 里可能缺 policy / regions。
function manifestMigrate0to1(raw, ctx) {
  const records = {};
  const src = raw && typeof raw === "object" && raw.records && typeof raw.records === "object" ? raw.records : {};
  for (const [rel, rec0] of Object.entries(src)) {
    const rec = rec0 && typeof rec0 === "object" ? rec0 : {};
    let policy = rec.policy === "seed" || rec.policy === "merge" || rec.policy === "owned" ? rec.policy : "owned";
    const hasRegions = rec.regions && typeof rec.regions === "object" && Object.keys(rec.regions).length > 0;
    // v0 的清单没有 policy 字段，但带 regions 的记录只可能是 merge 策略 —— 从数据反推，
    // 否则会把 merge 文件误判成 owned，下次生成直接当「用户改过」报冲突。
    if (hasRegions && policy === "owned") policy = "merge";
    const out = {
      owner: typeof rec.owner === "string" ? rec.owner : "unknown",
      policy,
      sha256AfterWrite: typeof rec.sha256AfterWrite === "string" ? rec.sha256AfterWrite : sha256(""),
      lastContentChangeAt: typeof rec.lastContentChangeAt === "string" ? rec.lastContentChangeAt : ctx.now
    };
    if (policy === "merge" || hasRegions) {
      out.regions = rec.regions && typeof rec.regions === "object" ? rec.regions : {};
    }
    records[rel] = out;
  }
  return {
    schemaVersion: 1,
    lastContentChangeAt: typeof raw.lastContentChangeAt === "string" ? raw.lastContentChangeAt : ctx.now,
    records
  };
}
registerManifestMigration(0, manifestMigrate0to1);
function manifestVersionOf(raw) {
  return typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0;
}
// 把任意版本的清单数据升到 [MANIFEST_SCHEMA_VERSION]，返回新对象（不改入参）。
function migrateManifestData(raw, ctx) {
  let cur = raw;
  let guard = 0;
  while (manifestVersionOf(cur) < MANIFEST_SCHEMA_VERSION) {
    const from = manifestVersionOf(cur);
    const fn = MANIFEST_MIGRATIONS.get(from);
    if (!fn) throw new GenError("MANIFEST_MIGRATION_MISSING", `no migration from schema ${from}`);
    cur = fn(cur, ctx);
    guard += 1;
    if (guard > 32) throw new GenError("MANIFEST_MIGRATION_LOOP", "migration chain did not converge");
  }
  if (manifestVersionOf(cur) !== MANIFEST_SCHEMA_VERSION) {
    throw new GenError("MANIFEST_MIGRATION_OVERSHOOT", `migrated to ${manifestVersionOf(cur)}`);
  }
  return cur;
}
// 读清单 + 迁移 + 备份 + 审计。readOnly=true 表示「清单不可信，只能看不能写」。
async function loadManifest(file, work, ctx) {
  let raw;
  try {
    raw = JSON.parse(await (0, __fsp.readFile)(file, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return { manifest: emptyManifest(ctx.now), readOnly: false, migratedFrom: null };
    return { manifest: null, readOnly: true, reason: "MANIFEST_CORRUPT", migratedFrom: null, error: err.message };
  }
  const from = manifestVersionOf(raw);
  if (from === MANIFEST_SCHEMA_VERSION) return { manifest: raw, readOnly: false, migratedFrom: null };
  if (from > MANIFEST_SCHEMA_VERSION) {
    return { manifest: null, readOnly: true, reason: "MANIFEST_FUTURE_SCHEMA", migratedFrom: from };
  }
  let migrated;
  try {
    migrated = migrateManifestData(raw, { now: ctx.now });
  } catch (err) {
    return { manifest: null, readOnly: true, reason: err.code ?? "MANIFEST_MIGRATION_FAILED", migratedFrom: from, error: err.message };
  }
  const stamp = ctx.now.replace(/[:.]/g, "-");
  const backupDir = __path.join(work, "backup", `migrate-${stamp}`);
  await ensureDir(backupDir);
  const backupFile = __path.join(backupDir, __path.basename(file));
  await (0, __fsp.writeFile)(backupFile, `${JSON.stringify(raw, null, 2)}\n`, "utf8");
  await writeManifestAtomic(file, migrated);
  await appendAudit(work, auditRecord({
    ts: ctx.now,
    txid: `migrate-${stamp}`,
    op: "migrate",
    file: __path.basename(file),
    action: "migrated",
    diag: `schema v${from} -> v${MANIFEST_SCHEMA_VERSION}`,
    afterSha: sha256(JSON.stringify(migrated)),
    resolution: "auto"
  }));
  return { manifest: migrated, readOnly: false, migratedFrom: from, backupFile };
}

// packages/core/src/resource-profile.ts
function parseMc(mc) {
  return { parts: mc.split(/[.-]/).map(Number) };
}
function compareMc(a, b) {
  const pa = a.split(/[.-]/).map(Number);
  const pb = b.split(/[.-]/).map(Number);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
var PROFILES = [
  {
    id: "r-legacy",
    from: "0",
    toExclusive: "1.21",
    itemDefinition: "none",
    packMeta: "legacy",
    dataDirStyle: "plural",
    notes: ["\u7269\u54C1\u53EA\u9760 models/item/<id>.json", "\u6570\u636E\u5305\u76EE\u5F55\u7528\u590D\u6570\uFF1Arecipes/\u3001loot_tables/"]
  },
  {
    id: "r-datadir",
    from: "1.21",
    toExclusive: "1.21.4",
    itemDefinition: "none",
    packMeta: "legacy",
    dataDirStyle: "singular",
    notes: ["\u6570\u636E\u5305\u76EE\u5F55\u6539\u5355\u6570\uFF1Arecipe/\u3001loot_table/", "\u7269\u54C1\u6E32\u67D3\u4ECD\u53EA\u9760 models/item"]
  },
  {
    id: "r-items",
    from: "1.21.4",
    toExclusive: "1.21.9",
    itemDefinition: "items_json",
    packMeta: "legacy",
    dataDirStyle: "singular",
    notes: ["\u5F15\u5165 Client Items\uFF1A\u5FC5\u987B\u6709 assets/<ns>/items/<id>.json"]
  },
  {
    id: "r-ranged",
    from: "1.21.9",
    toExclusive: "99",
    itemDefinition: "items_json",
    packMeta: "ranged",
    dataDirStyle: "singular",
    notes: ["pack.mcmeta \u6539\u7528 min_format/max_format\uFF0C\u4E14\u4E0D\u63A5\u53D7 supported_formats"]
  }
];
function profileFor(mc) {
  for (const p of PROFILES) {
    if (compareMc(mc, p.from) >= 0 && compareMc(mc, p.toExclusive) < 0) return p;
  }
  return PROFILES[PROFILES.length - 1];
}
function dataDir(profile, kind) {
  return profile.dataDirStyle === "singular" ? kind : `${kind}s`;
}
var RESOURCE_ROOT = "src/main/resources";
var paths = {
  itemDefinition: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/items/${id}.json`,
  itemModel: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/models/item/${id}.json`,
  blockState: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/blockstates/${id}.json`,
  blockModel: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/models/block/${id}.json`,
  itemTexture: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/textures/item/${id}.png`,
  blockTexture: (ns, id) => `${RESOURCE_ROOT}/assets/${ns}/textures/block/${id}.png`,
  lang: (ns, code) => `${RESOURCE_ROOT}/assets/${ns}/lang/${code}.json`,
  recipe: (ns, profile, id) => `${RESOURCE_ROOT}/data/${ns}/${dataDir(profile, "recipe")}/${id}.json`,
  recipeUnlock: (ns, profile, id) => `${RESOURCE_ROOT}/data/${ns}/${dataDir(profile, "advancement")}/recipes/${id}.json`,
  lootTable: (ns, profile, id) => `${RESOURCE_ROOT}/data/${ns}/${dataDir(profile, "loot_table")}/blocks/${id}.json`,
  packMeta: () => `${RESOURCE_ROOT}/pack.mcmeta`
};

// packages/core/src/packversion.ts
function nat(v) {
  return typeof v === "number" && Number.isInteger(v) && v >= 0;
}
function toPackVersion(v) {
  if (nat(v)) return { major: v, minor: 0 };
  if (typeof v === "string") {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(v);
    if (!m) throw new GenError("PACK_VERSION_INVALID", `string ${JSON.stringify(v)}`);
    return { major: Number(m[1]), minor: m[2] === void 0 ? 0 : Number(m[2]) };
  }
  if (Array.isArray(v)) {
    if (v.length !== 1 && v.length !== 2) {
      throw new GenError("PACK_VERSION_INVALID", `array length ${v.length}`);
    }
    for (const el of v) {
      if (!nat(el)) throw new GenError("PACK_VERSION_INVALID", `array element ${JSON.stringify(el)}`);
    }
    return { major: v[0], minor: v.length === 2 ? v[1] : 0 };
  }
  if (v !== null && typeof v === "object") {
    const o = v;
    if (!nat(o.major)) throw new GenError("PACK_VERSION_INVALID", "object without valid major");
    if (o.minor !== void 0 && !nat(o.minor)) {
      throw new GenError("PACK_VERSION_INVALID", `object with invalid minor ${JSON.stringify(o.minor)}`);
    }
    return { major: o.major, minor: o.minor === void 0 ? 0 : o.minor };
  }
  throw new GenError("PACK_VERSION_INVALID", `unsupported shape ${typeof v}`);
}
function formatPackVersion(v) {
  return `${v.major}.${v.minor}`;
}
function comparePackVersion(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  return a.minor - b.minor;
}
function buildPackMeta(style, v, description) {
  if (style === "ranged") {
    const tuple = [v.major, v.minor];
    return { pack: { description, min_format: tuple, max_format: tuple } };
  }
  return { pack: { description, pack_format: v.major } };
}
function parsePackVersionBlock(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw;
  if ("resource_major" in o || "data_major" in o) {
    const rv = { major: Number(o.resource_major ?? 0), minor: Number(o.resource_minor ?? 0) };
    const dv = { major: Number(o.data_major ?? 0), minor: Number(o.data_minor ?? 0) };
    if (!nat(rv.major) || !nat(dv.major)) return null;
    return { resource: rv, data: dv };
  }
  if ("resource" in o || "data" in o) {
    try {
      return {
        resource: toPackVersion(o.resource ?? 0),
        data: toPackVersion(o.data ?? 0)
      };
    } catch {
      return null;
    }
  }
  return null;
}
var VERIFIED_PACK_VERSIONS = {
  // 2026-12-10 从 minecraft-client.jar 的 version.json 实测
  "1.21.11": { resource: { major: 75, minor: 0 }, data: { major: 94, minor: 1 } }
};
function packVersionsFor(mc) {
  return VERIFIED_PACK_VERSIONS[mc] ?? null;
}
function loaderManagesPack(mc) {
  const major = packVersionsFor(mc)?.resource.major;
  return major > 64 && major < 82;
}
function emitPackMeta(mc, description, versions = packVersionsFor(mc)) {
  if (!versions) return null;
  const style = profileFor(mc).packMeta;
  const meta = buildPackMeta(style, versions.resource, description);
  return {
    rel: `${RESOURCE_ROOT}/pack.mcmeta`,
    content: `${JSON.stringify(meta, null, 2)}
`,
    style,
    versions
  };
}
function packVersionsFromVersionJson(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const o = raw;
  return parsePackVersionBlock(o.pack_version);
}

// packages/core/src/support.ts
var DIR = /^(>=|<=|>|<|=)?\s*(\S+)$/;
var VER = /^\d+(\.\d+)*$/;
function parseVer(v) {
  if (!VER.test(v)) throw new Error(`bad mc version: ${v}`);
  return v.split(".").map(Number);
}
function compareMc2(a, b) {
  const pa = parseVer(a);
  const pb = parseVer(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
function satisfiesRange(mc, range) {
  const parts = range.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => {
    const m = DIR.exec(part);
    if (!m) return false;
    const op = m[1] ?? "=";
    const target = m[2];
    // 区间里出现畸形版本号（如 `!!`）时降级为不匹配，不让 compareMc2 抛穿调用方。
    // 反编译自发行版 core.cjs 时这里会抛普通 Error，属于必须修掉的真实缺陷。
    if (!VER.test(target)) return false;
    const c = compareMc2(mc, target);
    switch (op) {
      case ">=":
        return c >= 0;
      case "<=":
        return c <= 0;
      case ">":
        return c > 0;
      case "<":
        return c < 0;
      default:
        return c === 0;
    }
  });
}
function sameCombo(a, b) {
  return a.mc === b.mc && a.loader === b.loader && a.loaderVersion === b.loaderVersion && a.plugin === b.plugin && a.pluginVersion === b.pluginVersion && a.gradle === b.gradle && a.java === b.java && a.mappings === b.mappings;
}
function supportLevel(pack, combo) {
  const hit = pack.testedTargets.find((t) => sameCombo(t, combo));
  if (hit) return hit.status === "passed" ? "supported" : "broken";
  if (satisfiesRange(combo.mc, pack.supportedRange)) return "experimental";
  return "unsupported";
}
function comboKey(c) {
  return [
    c.mc,
    c.loader,
    c.loaderVersion,
    c.plugin,
    c.pluginVersion,
    c.gradle,
    String(c.java),
    c.mappings
  ].join("|");
}
function defaultPolicy(ext, role) {
  if (role === "registry" || role === "scaffold") return "merge";
  if (role === "asset") return "seed";
  return "owned";
}

// packages/core/src/paths.ts
async function createJail(rootDir) {
  // 方案 §11「四」：路径检查不能因为工程目录还没建就抛 realpath ENOENT。
  // 首次 scaffold 时 root 尚不存在是常态，这里按「剩余段视为待创建」的同一原则先把 root 建出来。
  await (0, __fsp.mkdir)(rootDir, { recursive: true });
  const root = await (0, __fsp.realpath)(rootDir);
  return {
    root,
    async resolve(rel) {
      if (typeof rel !== "string" || rel.trim() === "") throw new GenError("PATH_ESCAPE", "empty path");
      if (__path.isAbsolute(rel)) throw new GenError("PATH_ESCAPE", rel);
      const norm = rel.replace(/\\/g, "/");
      const segs = norm.split("/").filter((s) => s !== "" && s !== ".");
      if (segs.length === 0) throw new GenError("PATH_ESCAPE", rel);
      if (segs.includes("..")) throw new GenError("PATH_ESCAPE", rel);
      let cur = root;
      for (let i = 0; i < segs.length; i++) {
        cur = __path.join(cur, segs[i]);
        try {
          const st = await (0, __fsp.lstat)(cur);
          if (st.isSymbolicLink()) {
            throw new GenError("PATH_ESCAPE", `symlink at ${segs.slice(0, i + 1).join("/")}`);
          }
        } catch (err) {
          if (err instanceof GenError) throw err;
          if (err.code === "ENOENT") break;
          throw err;
        }
      }
      const abs = __path.resolve(root, segs.join("/"));
      const back = __path.relative(root, abs);
      if (back.startsWith("..") || __path.isAbsolute(back)) {
        throw new GenError("PATH_ESCAPE", rel);
      }
      return abs;
    }
  };
}

// packages/core/src/txn.ts
var dir = (work, txid) => __path.join(work, "txn", txid);
var trashDir = (work, txid) => __path.join(work, "trash", txid);
var statePath = (work, txid) => __path.join(dir(work, txid), "state.json");
// 方案 §1.4 第 5 条：txn/ 与 trash/ 在提交或回滚后必须一并清理，不留空目录。
async function cleanTxn(work, txid) {
  await (0, __fsp.rm)(dir(work, txid), { recursive: true, force: true });
  await (0, __fsp.rm)(trashDir(work, txid), { recursive: true, force: true });
}
async function readBytesOr(file) {
  try {
    return await (0, __fsp.readFile)(file);
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}
async function fileSha(file) {
  const buf = await readBytesOr(file);
  return buf === null ? null : sha256(buf);
}
async function saveState(work, doc) {
  const file = statePath(work, doc.txid);
  await (0, __fsp.mkdir)(__path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await (0, __fsp.writeFile)(tmp, `${JSON.stringify(doc, null, 2)}
`, "utf8");
  await (0, __fsp.rename)(tmp, file);
}
async function loadState(work, txid) {
  const raw = await (0, __fsp.readFile)(statePath(work, txid), "utf8");
  return JSON.parse(raw);
}
async function beginTxn(work, root, txid, planned) {
  const base = dir(work, txid);
  await (0, __fsp.mkdir)(__path.join(base, "new"), { recursive: true });
  await (0, __fsp.mkdir)(__path.join(base, "bak"), { recursive: true });
  const ops = [];
  for (let i = 0; i < planned.length; i++) {
    const p = planned[i];
    const abs = __path.join(root, p.rel);
    if (p.kind === "trash") {
      const before2 = await fileSha(abs);
      if (before2 === null) throw new Error(`trash target missing: ${p.rel}`);
      await (0, __fsp.copyFile)(abs, __path.join(base, "bak", String(i)));
      ops.push({ i, kind: "trash", rel: p.rel, beforeSha: before2, afterSha: null, done: false });
      continue;
    }
    if (p.content === void 0) throw new Error(`content required for ${p.kind}: ${p.rel}`);
    const after = sha256(p.content);
    let before = null;
    if (p.kind === "update") {
      before = await fileSha(abs);
      if (before === null) throw new Error(`update target missing: ${p.rel}`);
      await (0, __fsp.copyFile)(abs, __path.join(base, "bak", String(i)));
    }
    await (0, __fsp.writeFile)(__path.join(base, "new", String(i)), p.content);
    ops.push({ i, kind: p.kind, rel: p.rel, beforeSha: before, afterSha: after, done: false });
  }
  const doc = { txid, state: "prepared", ops, startedAt: (/* @__PURE__ */ new Date()).toISOString() };
  await saveState(work, doc);
  return doc;
}
async function applyTxn(work, root, doc) {
  doc.state = "applying";
  await saveState(work, doc);
  for (const op of doc.ops) {
    if (op.done) continue;
    const abs = __path.join(root, op.rel);
    const disk = await fileSha(abs);
    if (op.kind === "trash") {
      if (disk !== null) {
        const dest = __path.join(trashDir(work, doc.txid), String(op.i));
        await (0, __fsp.mkdir)(__path.dirname(dest), { recursive: true });
        await (0, __fsp.rename)(abs, dest);
      }
    } else if (disk !== op.afterSha) {
      await (0, __fsp.mkdir)(__path.dirname(abs), { recursive: true });
      await (0, __fsp.copyFile)(__path.join(dir(work, doc.txid), "new", String(op.i)), abs);
    }
    op.done = true;
    await saveState(work, doc);
  }
  return doc;
}
async function commitTxn(work, doc, opts) {
  doc.state = "committed";
  await saveState(work, doc);
  // 企业级 P1-3：先把 bak/ 与 trash/ 归档成可回滚快照，再清理事务现场。
  // opts.archive === false 时保留旧的「提交即抹掉」行为（崩溃恢复路径用，现场太复杂不适合再归档）。
  if (!opts || opts.archive !== false) {
    try {
      doc.archive = await archiveTxn(work, doc, opts ?? {});
    } catch (err) {
      // 归档失败不能让已经落盘的业务文件回滚 —— 只记录原因，由调用方决定是否提示
      doc.archiveWarning = err instanceof Error ? err.message : String(err);
    }
  }
  await cleanTxn(work, doc.txid);
  if (doc.archive) {
    try {
      doc.pruned = await pruneBackups(work, opts?.prune);
    } catch (err) {
      doc.pruneWarning = err instanceof Error ? err.message : String(err);
    }
  }
  return doc;
}
async function rollbackTxn(work, root, doc) {
  doc.state = "rolling_back";
  await saveState(work, doc);
  for (const op of [...doc.ops].reverse()) {
    if (!op.done) continue;
    const abs = __path.join(root, op.rel);
    if (op.kind === "create") {
      await (0, __fsp.rm)(abs, { force: true });
    } else if (op.kind === "update") {
      await (0, __fsp.mkdir)(__path.dirname(abs), { recursive: true });
      await (0, __fsp.copyFile)(__path.join(dir(work, doc.txid), "bak", String(op.i)), abs);
    } else {
      const src = __path.join(trashDir(work, doc.txid), String(op.i));
      await (0, __fsp.mkdir)(__path.dirname(abs), { recursive: true });
      await (0, __fsp.rename)(src, abs);
    }
    op.done = false;
    await saveState(work, doc);
  }
  doc.state = "rolled_back";
  await saveState(work, doc);
  await cleanTxn(work, doc.txid);
  return doc;
}
function opState(op, disk) {
  if (op.kind === "trash") {
    if (disk === null) return "done";
    if (disk === op.beforeSha) return "pending";
    return "unknown";
  }
  if (disk === op.afterSha) return "done";
  if (disk === op.beforeSha) return "pending";
  return "unknown";
}
async function recoverTxn(work, root, txid) {
  const doc = await loadState(work, txid);
  if (doc.state === "prepared") {
    await cleanTxn(work, txid);
    return { txid, action: "discarded" };
  }
  if (doc.state === "committed") {
    await cleanTxn(work, txid);
    return { txid, action: "discarded" };
  }
  if (doc.state === "rolling_back") {
    await rollbackTxn(work, root, doc);
    return { txid, action: "rolled_back" };
  }
  if (doc.state === "rolled_back") {
    await cleanTxn(work, txid);
    return { txid, action: "discarded" };
  }
  if (doc.state !== "applying") {
    throw new GenError("TXN_UNKNOWN_STATE", String(doc.state));
  }
  const unknown = [];
  for (const op of doc.ops) {
    const disk = await fileSha(__path.join(root, op.rel));
    const s = opState(op, disk);
    if (s === "unknown") unknown.push(op.rel);
    op.done = s === "done";
  }
  if (unknown.length > 0) {
    await saveState(work, doc);
    return { txid, action: "readonly", unknown };
  }
  if (doc.ops.every((o) => o.done)) {
    await commitTxn(work, doc);
    return { txid, action: "completed" };
  }
  if (doc.ops.every((o) => !o.done)) {
    await rollbackTxn(work, root, doc);
    return { txid, action: "rolled_back" };
  }
  await applyTxn(work, root, doc);
  await commitTxn(work, doc);
  return { txid, action: "completed" };
}
async function scanPending(work) {
  try {
    const entries = await (0, __fsp.readdir)(__path.join(work, "txn"), { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

// packages/core/src/backup.ts
// 企业级 P1-3：备份与回滚。
// 设计要点（为什么不是「把 trash 留着」那么简単）：
// ① 提交时把 bak/ 与 trash/ 归档成 <work>/backup/<txid>/，被覆盖和被删的原始字节都在里面；
// ② 归档失败绝不影响已落盘的业务文件 —— 只写 doc.archiveWarning，不抛；
// ③ 回滚走同一条事务通道（新 txid），因此一次回滚本身也可以被下一次回滚撤销；
// ④ 回滚后把受影响的清单记录摘掉，让下一次生成按「无记录」重新判断，
//    绝不留下「清单说文件是 X、磁盘是 Y」的假一致（这是最容易被忽略的一致性坑）。
var BACKUP_SCHEMA_VERSION = 1;
var BACKUP_KEEP_RUNS = 20;
var BACKUP_KEEP_DAYS = 7;
var BACKUP_MIN_KEEP = 3;
var BACKUP_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
function backupRoot(work) {
  return __path.join(work, "backup");
}
function backupDirOf(work, id) {
  return __path.join(backupRoot(work), id);
}
function backupMetaPath(work, id) {
  return __path.join(backupDirOf(work, id), "meta.json");
}
function assertBackupId(id) {
  if (typeof id !== "string" || !BACKUP_ID_RE.test(id) || id.includes("..")) {
    throw new GenError("BACKUP_INVALID_ID", `备份 id 不合规：${id}`);
  }
  return id;
}
function assertBackupRel(rel) {
  if (typeof rel !== "string" || rel.trim() === "") throw new GenError("BACKUP_CORRUPT", "备份里有空的 rel");
  var norm = rel.replace(/\\/g, "/").trim();
  if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) throw new GenError("BACKUP_CORRUPT", `备份里的 rel 不是相对路径：${rel}`);
  var segs = norm.split("/").filter((s) => s !== "" && s !== ".");
  if (segs.length === 0 || segs.includes("..")) throw new GenError("BACKUP_CORRUPT", `备份里的 rel 越界：${rel}`);
  return segs.join("/");
}
function backupStamp() {
  return (/* @__PURE__ */ new Date()).toISOString().replace(/\D/g, "").slice(0, 14);
}
async function archiveTxn(work, doc, opts) {
  var o = opts ?? {};
  var id = assertBackupId(doc.txid);
  var dest = backupDirOf(work, id);
  await ensureDir(__path.join(dest, "files"));
  var files = [];
  var counts = { create: 0, update: 0, trash: 0 };
  var bytesTotal = 0;
  for (const op of doc.ops) {
    counts[op.kind] = (counts[op.kind] ?? 0) + 1;
    var item = { rel: op.rel, action: op.kind, afterSha: op.afterSha ?? null };
    var src = null;
    if (op.kind === "update") src = __path.join(dir(work, id), "bak", String(op.i));
    else if (op.kind === "trash") src = __path.join(trashDir(work, id), String(op.i));
    if (src) {
      var buf = await readBytesOr(src);
      if (buf) {
        await (0, __fsp.writeFile)(__path.join(dest, "files", String(op.i)), buf);
        item.backup = String(op.i);
        item.sha256 = sha256(buf);
        item.bytes = buf.length;
        bytesTotal += buf.length;
      }
    }
    files.push(item);
  }
  var meta = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    id,
    at: typeof o.at === "string" ? o.at : (/* @__PURE__ */ new Date()).toISOString(),
    targetId: typeof o.targetId === "string" ? o.targetId : null,
    summary: typeof o.summary === "string" ? o.summary : "",
    counts,
    fileCount: files.length,
    bytesTotal,
    files
  };
  var file = backupMetaPath(work, id);
  var tmp = `${file}.tmp`;
  await (0, __fsp.writeFile)(tmp, `${JSON.stringify(meta, null, 2)}
`, "utf8");
  await (0, __fsp.rename)(tmp, file);
  return { id, at: meta.at, fileCount: meta.fileCount, bytesTotal, counts };
}
async function readBackupMeta(work, id) {
  var raw = await readTextOrNull(backupMetaPath(work, assertBackupId(id)));
  if (raw === null) throw new GenError("BACKUP_NOT_FOUND", `备份 ${id} 不存在（可能已被保留策略清理）`);
  var meta;
  try {
    meta = JSON.parse(raw);
  } catch {
    throw new GenError("BACKUP_CORRUPT", `备份 ${id} 的 meta.json 不是合法 JSON`);
  }
  if (!meta || meta.schemaVersion !== BACKUP_SCHEMA_VERSION || !Array.isArray(meta.files)) {
    throw new GenError("BACKUP_CORRUPT", `备份 ${id} 的 meta.json 结构不对`);
  }
  return meta;
}
async function listBackups(work) {
  var root = backupRoot(work);
  var entries;
  try {
    entries = await __fsp.readdir(root, { withFileTypes: true });
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  var out = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    try {
      out.push(await readBackupMeta(work, e.name));
    } catch {
      // 坏掉/半截的备份目录直接跳过，不让它影响列表
    }
  }
  out.sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
  return out;
}
async function deleteBackup(work, id) {
  var dirPath = backupDirOf(work, assertBackupId(id));
  // force:true 让「目录不存在」也当成功，这里要区分，否则 UI 无法判断是不是真的删掉了
  try {
    await (0, __fsp.lstat)(dirPath);
  } catch {
    return false;
  }
  await (0, __fsp.rm)(dirPath, { recursive: true, force: true });
  return true;
}
async function pruneBackups(work, opts) {
  var o = opts ?? {};
  var keepRuns = Number.isInteger(o.keepRuns) ? o.keepRuns : BACKUP_KEEP_RUNS;
  var keepDays = typeof o.keepDays === "number" ? o.keepDays : BACKUP_KEEP_DAYS;
  var minKeep = Number.isInteger(o.minKeep) ? o.minKeep : BACKUP_MIN_KEEP;
  var all = await listBackups(work);
  var now = Date.now();
  var removed = [];
  for (var i = 0; i < all.length; i++) {
    if (i < minKeep) continue;
    var tooMany = i >= keepRuns;
    var at = Date.parse(all[i].at);
    var tooOld = Number.isFinite(at) && now - at > keepDays * 864e5;
    if (!tooMany && !tooOld) continue;
    await (0, __fsp.rm)(backupDirOf(work, all[i].id), { recursive: true, force: true });
    removed.push(all[i].id);
  }
  return removed;
}
// 回滚之后清单必须跟着磁盘走，否则下次生成会拿旧 sha 去比对新内容：轻则误判
// USER_EDIT_CONFLICT，重则直接判 unchanged 而不写。办法不是把记录删掉 ——
// 那会让文件变成「有主却无记录」，decide 只能在 UNMANAGED_FILE 上永久跳过 ——
// 而是把记录的 sha 与区域快照改写成回滚后的实际内容，让「回滚后的样子」成为新基线。
async function reconcileManifest(work, root, targetId, rels) {
  if (typeof targetId !== "string" || targetId === "") return false;
  var file = __path.join(work, "managed", `${targetId}.json`);
  var manifest;
  try {
    manifest = await readManifest(file);
  } catch {
    return false;
  }
  if (!manifest) return false;
  var at = (/* @__PURE__ */ new Date()).toISOString();
  var changed = false;
  for (const rel of rels) {
    var prev = manifest.records[rel];
    var buf = await readBytesOr(__path.join(root, rel));
    if (buf === null) {
      // 回滚把这个文件删掉了 → 记录也得跟着消失
      if (removeRecord(manifest, rel, at)) changed = true;
      continue;
    }
    // 没有旧记录的文件保持「无主」：给它补一条 owned 会害得下次生成直接覆盖用户文件
    if (!prev) continue;
    var bufSha = sha256(buf);
    if (prev.sha256AfterWrite === bufSha) continue;
    var next = { ...prev, sha256AfterWrite: bufSha, lastContentChangeAt: at };
    if (prev.policy === "merge") {
      var keys = Object.keys(prev.regions ?? {});
      if (keys.length > 0) next.regions = regionRecordOf(buf.toString("utf8"), keys);
    }
    if (upsertRecord(manifest, rel, next)) changed = true;
  }
  if (changed) await writeManifestAtomic(file, manifest);
  return changed;
}
async function restoreBackup(work, root, id, opts) {
  var meta = await readBackupMeta(work, id);
  var targetId = typeof opts?.targetId === "string" ? opts.targetId : meta.targetId;
  var txid = `restore-${assertBackupId(id)}-${backupStamp()}`;
  var planned = [];
  var skipped = [];
  let bytesRestored = 0;
  for (const f of meta.files) {
    var rel = assertBackupRel(f.rel);
    var abs = __path.join(root, rel);
    var diskSha = await fileSha(abs);
    if (f.action === "create") {
      // 当时是新建出来的 → 回滚要删掉它；但用户后来改过就不能默默删
      if (diskSha === null) continue;
      if (f.afterSha && diskSha !== f.afterSha) {
        skipped.push({ rel, reason: "USER_EDITED_SINCE" });
        continue;
      }
      planned.push({ kind: "trash", rel });
      continue;
    }
    if (!f.backup) {
      skipped.push({ rel, reason: "BACKUP_FILE_MISSING" });
      continue;
    }
    var buf = await readBytesOr(__path.join(backupDirOf(work, assertBackupId(id)), "files", String(f.backup)));
    if (!buf) {
      skipped.push({ rel, reason: "BACKUP_FILE_MISSING" });
      continue;
    }
    bytesRestored += buf.length;
    planned.push({ kind: diskSha === null ? "create" : "update", rel, content: buf });
  }
  if (planned.length === 0) {
    return { ok: true, id, txid: null, restored: 0, bytesRestored: 0, skipped, manifestInvalidated: false };
  }
  var doc = await beginTxn(work, root, txid, planned);
  try {
    await applyTxn(work, root, doc);
    await commitTxn(work, doc, { summary: `restore ${id}`, targetId, prune: opts?.prune });
  } catch (err) {
    await rollbackTxn(work, root, doc);
    throw err;
  }
  var manifestReconciled = await reconcileManifest(work, root, targetId, planned.map((p) => p.rel));
  return { ok: true, id, txid, restored: planned.length, bytesRestored, skipped, manifestInvalidated: manifestReconciled };
}

// packages/core/src/kept-assets.ts
// 「保留资产」扫描：清单里 policy=seed、但对应 id 已经不在当前 spec 的 items/blocks 里，
// 而文件仍留在磁盘上的条目——这就是方案 §8.2 说的 SEED_ORPHAN_KEPT：
// 占位贴图只生成一次、之后归用户，删掉声明也不能默默删用户的文件，但必须逐条列出来。
// 只读，不写盘，不改清单。
var KEPT_SEED_RE = /^src\/main\/resources\/assets\/([a-z0-9_.-]+)\/(?:textures|models)\/(?:item|block)\/(.+)\.(png|json)$/;

async function scanKeptAssets(work, root, targetId, ids) {
  const declared = new Set(ids ?? []);
  const manifest = await readManifest(__path.join(work, "managed", `${targetId}.json`));
  if (!manifest || !manifest.records) return [];
  const out = [];
  for (const rel of Object.keys(manifest.records)) {
    const rec = manifest.records[rel];
    if (rec.policy !== "seed") continue;
    const m = KEPT_SEED_RE.exec(rel);
    if (!m) continue;
    // 还在 spec 里的东西不算「保留资产」，那是正常在用的占位
    if (declared.has(m[2])) continue;
    let st;
    try {
      st = await __fsp.stat(__path.join(root, rel));
    } catch {
      // 磁盘上已经没了（用户自己删的），不算保留
      continue;
    }
    out.push({
      rel,
      id: m[2],
      material: m[3] === "png" ? "texture" : "model",
      bytes: st.size,
      keptAt: new Date(st.mtimeMs).toISOString()
    });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// packages/core/src/store.ts
function workspacePaths(root, workRoot, targetId) {
  const work = __path.join(root, workRoot);
  return {
    root,
    work,
    manifest: __path.join(work, "managed", `${targetId}.json`),
    baseDir: __path.join(work, "base", targetId),
    txnRoot: __path.join(work, "txn"),
    trashRoot: __path.join(work, "trash"),
    lock: __path.join(work, "lock")
  };
}
async function ensureDir(dir2) {
  await (0, __fsp.mkdir)(dir2, { recursive: true });
}
async function readTextOrNull(file) {
  try {
    return await (0, __fsp.readFile)(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}
async function pathExists(p) {
  try {
    await (0, __fsp.stat)(p);
    return true;
  } catch {
    return false;
  }
}
async function writeTextAtomic(file, content) {
  await (0, __fsp.mkdir)(__path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await (0, __fsp.writeFile)(tmp, content, "utf8");
  await (0, __fsp.rename)(tmp, file);
}
async function readBase(baseDir, rel) {
  return readTextOrNull(__path.join(baseDir, rel));
}
async function writeBase(baseDir, rel, content) {
  await writeTextAtomic(__path.join(baseDir, rel), content);
}
async function dropBase(baseDir, rel) {
  await (0, __fsp.rm)(__path.join(baseDir, rel), { force: true });
}

// packages/core/src/generate.ts
function regionRecordOf(content, regionIds) {
  const out = {};
  if (typeof content !== "string") {
    for (const id of regionIds) out[id] = { generatedSha256: sha256(""), lineCount: 0 };
    return out;
  }
  const scan = scanRegions(content);
  for (const id of regionIds) {
    const r = scan.regions.get(id)?.[0];
    out[id] = r ? { generatedSha256: sha256(regionBody(scan, r)), lineCount: r.endLine - r.startLine - 1 } : { generatedSha256: sha256(""), lineCount: 0 };
  }
  return out;
}
async function runGenerate(opts) {
  const paths2 = workspacePaths(opts.root, opts.workRoot ?? ".modwork", opts.targetId);
  const jail = await createJail(opts.root);
  const nowStr = opts.now();
  const txid = opts.txid();
  const loaded = await loadManifest(paths2.manifest, paths2.work, { now: nowStr });
  const prev = loaded.manifest ?? emptyManifest(nowStr);
  const readOnly = loaded.readOnly;
  const next = structuredClone(prev);
  const outcomes = [];
  const conflicts = [];
  const diagnostics = [];
  const planned = [];
  const baseWrites = [];
  const baseDrops = [];
  const plannedRels = new Set(opts.entries.map((e) => e.rel));
  const push = (rel, policy, action, code, extra) => {
    outcomes.push({
      rel,
      policy,
      action,
      code,
      matrixRow: extra?.matrixRow ?? 0,
      beforeSha: extra?.beforeSha ?? null,
      afterSha: extra?.afterSha ?? null
    });
  };
  if (readOnly) {
    diagnostics.push({
      level: "error",
      code: loaded.reason ?? "MANIFEST_READONLY",
      rel: null,
      message: `清单不可信（${loaded.reason ?? "未知"}），本次以只读方式处理：不写任何文件、不改清单`
    });
  }
  for (const entry of opts.entries) {
    let abs;
    try {
      abs = await jail.resolve(entry.rel);
    } catch (err) {
      if (err instanceof GenError) {
        push(entry.rel, entry.policy, "skip", "PATH_ESCAPE", { matrixRow: 14 });
        diagnostics.push({ level: "error", code: "PATH_ESCAPE", rel: entry.rel, message: "路径越界，已拒绝写入" });
        continue;
      }
      throw err;
    }
    const disk = entry.policy === "merge" ? await readTextOrNull(abs) : await readBytesOr(abs);
    const onDisk = disk !== null;
    const diskSha = onDisk ? sha256(disk) : null;
    const record = prev.records[entry.rel];
    let content;
    let regionState;
    if (entry.policy === "merge") {
      if (!onDisk) {
        regionState = "absent";
        content = entry.content;
        if (typeof content === "string" && entry.regions && Object.keys(entry.regions).length > 0) {
          content = mergeFile(content, entry.regions);
        }
      } else {
        const baseText = await readBase(paths2.baseDir, entry.rel);
        const adopting = record === void 0 && baseText === null;
        try {
          const decision = planMerge({
            base: adopting ? disk : baseText,
            current: disk,
            next: entry.regions ?? {},
            expectedRegionSha: record?.regions ? Object.fromEntries(Object.entries(record.regions).map(([k, v]) => [k, v.generatedSha256])) : void 0
          });
          if (decision.kind === "apply") {
            regionState = "ok";
            content = mergeFile(disk, entry.regions ?? {});
          } else if (decision.kind === "conflict") {
            regionState = "edited";
            for (const c of decision.conflicts) {
              conflicts.push({ rel: entry.rel, region: c.region, base: c.base, current: c.current, next: c.next });
            }
          } else {
            regionState = "broken";
          }
        } catch (err) {
          if (!(err instanceof GenError)) throw err;
          regionState = "broken";
          diagnostics.push({
            level: "error",
            code: err.code,
            rel: entry.rel,
            message: `标记结构损坏（${err.code}），需要人工确认重建`
          });
        }
      }
    } else {
      content = entry.content;
    }
    const action = decide({
      planned: true,
      policy: entry.policy,
      onDisk,
      record,
      diskSha256: onDisk ? sha256(disk) : void 0,
      regionState
    });
    const row = action.matrixRow;
    if (record !== void 0 && content !== void 0 && (content === disk || (Buffer.isBuffer(disk) && diskSha === sha256(content)))) {
      push(entry.rel, entry.policy, "unchanged", void 0, { matrixRow: row, beforeSha: diskSha, afterSha: diskSha });
      continue;
    }
    if (action.op === "create" || action.op === "update") {
      if (content === void 0) {
        if (entry.policy === "merge") {
          // 方案 §1.5：merge 目标不存在时必须能拿到整文件模板（由 scaffold/mergeEntries 提供），
          // 拿不到就跳过并报明确错误码，绝不凭空造一个没有类壳的 Java 文件。
          push(entry.rel, entry.policy, "skip", "MERGE_TEMPLATE_MISSING", { matrixRow: row, beforeSha: diskSha });
          diagnostics.push({
            level: "error",
            code: "MERGE_TEMPLATE_MISSING",
            rel: entry.rel,
            message: "合并目标不存在且没有整文件模板，请先 scaffold 再生成"
          });
          continue;
        }
        throw new Error(`内部错误：${entry.rel} 缺少内容`);
      }
      if (readOnly) {
        push(entry.rel, entry.policy, "skip", "MANIFEST_READONLY", { matrixRow: row, beforeSha: diskSha, afterSha: sha256(content) });
        continue;
      }
      planned.push({ kind: action.op, rel: entry.rel, content });
      if (entry.policy === "merge") baseWrites.push({ rel: entry.rel, content });
      push(entry.rel, entry.policy, action.op, void 0, { matrixRow: row, beforeSha: diskSha, afterSha: sha256(content) });
    } else if (action.op === "merge") {
      if (content === void 0) throw new Error(`内部错误：${entry.rel} 合并结果为空`);
      if (readOnly) {
        push(entry.rel, entry.policy, "skip", "MANIFEST_READONLY", { matrixRow: row, beforeSha: diskSha, afterSha: sha256(content) });
        continue;
      }
      planned.push({ kind: "update", rel: entry.rel, content });
      baseWrites.push({ rel: entry.rel, content });
      push(entry.rel, entry.policy, "merge", void 0, { matrixRow: row, beforeSha: diskSha, afterSha: sha256(content) });
    } else if (action.op === "conflict") {
      push(entry.rel, entry.policy, "conflict", action.code, { matrixRow: row, beforeSha: diskSha });
      if (action.code === "USER_EDIT_CONFLICT") {
        diagnostics.push({
          level: "warn",
          code: action.code,
          rel: entry.rel,
          message: "文件被手动改过，本次跳过；确认后才覆盖"
        });
      } else if (action.code === "REGION_EDIT_CONFLICT") {
        diagnostics.push({
          level: "warn",
          code: action.code,
          rel: entry.rel,
          message: "标记区域内被手动改过，本次跳过"
        });
      } else {
        diagnostics.push({
          level: "error",
          code: action.code,
          rel: entry.rel,
          message: "标记缺失或重复，需要重建整个文件"
        });
      }
    } else if (action.op === "skip") {
      push(entry.rel, entry.policy, "skip", action.code, { matrixRow: row, beforeSha: diskSha });
      if (action.code === "UNMANAGED_COLLISION") {
        diagnostics.push({
          level: "warn",
          code: action.code,
          rel: entry.rel,
          message: "同名文件已存在且不在托管清单里，不会覆盖"
        });
      }
    }
  }
  for (const [rel, record] of Object.entries(prev.records)) {
    if (plannedRels.has(rel)) continue;
    let abs;
    try {
      abs = await jail.resolve(rel);
    } catch {
      push(rel, record.policy, "skip", "PATH_ESCAPE", { matrixRow: 14 });
      continue;
    }
    const disk = record.policy === "merge" ? await readTextOrNull(abs) : await readBytesOr(abs);
    const onDisk = disk !== null;
    const diskSha = onDisk ? sha256(disk) : null;
    const action = decide({
      planned: false,
      policy: record.policy,
      onDisk,
      record,
      diskSha256: onDisk ? sha256(disk) : void 0
    });
    const row = action.matrixRow;
    if (action.op === "trash") {
      if (readOnly) {
        push(rel, record.policy, "skip", "MANIFEST_READONLY", { matrixRow: row, beforeSha: diskSha });
        continue;
      }
      planned.push({ kind: "trash", rel });
      removeRecord(next, rel, nowStr);
      baseDrops.push(rel);
      push(rel, record.policy, "trash", void 0, { matrixRow: row, beforeSha: diskSha });
    } else if (action.op === "keep" && onDisk) {
      const regionIds = Object.keys(record.regions ?? {});
      if (regionIds.length === 0) {
        push(rel, record.policy, "keep", void 0, { matrixRow: row, beforeSha: diskSha });
        continue;
      }
      const empty = Object.fromEntries(regionIds.map((id) => [id, ""]));
      try {
        const cleared = mergeFile(disk, empty);
        if (readOnly) {
          push(rel, record.policy, "skip", "MANIFEST_READONLY", { matrixRow: row, beforeSha: diskSha, afterSha: sha256(cleared) });
          continue;
        }
        planned.push({ kind: "update", rel, content: cleared });
        baseWrites.push({ rel, content: cleared });
        diagnostics.push({ level: "info", code: "REGION_CLEARED", rel, message: "已清空生成区域，文件本身保留" });
        push(rel, record.policy, "keep", void 0, { matrixRow: row, beforeSha: diskSha, afterSha: sha256(cleared) });
      } catch (err) {
        if (!(err instanceof GenError)) throw err;
        diagnostics.push({ level: "warn", code: err.code, rel, message: "标记结构异常，跳过区域清理" });
      }
    } else if (action.op === "skip") {
      push(rel, record.policy, "skip", action.code, { matrixRow: row, beforeSha: diskSha });
      if (action.code === "SEED_ORPHAN_KEPT" || action.code === "ORPHAN_USER_EDITED") {
        diagnostics.push({
          level: "info",
          code: action.code,
          rel,
          message: action.code === "SEED_ORPHAN_KEPT" ? "占位资产已保留，需要你手动确认" : "孤立文件被手动改过，保留不删"
        });
      }
    } else if (action.op === "keep") {
      push(rel, record.policy, "keep", void 0, { matrixRow: row, beforeSha: diskSha });
    }
  }
  let committed = false;
  if (planned.length > 0 && !opts.dryRun && !readOnly) {
    const doc = await beginTxn(paths2.work, opts.root, txid, planned);
    try {
      await applyTxn(paths2.work, opts.root, doc);
      // 传 targetId 是为了回滚时能定位到这一份清单（<work>/managed/<targetId>.json）
      await commitTxn(paths2.work, doc, { summary: `generate ${opts.targetId ?? "workspace"}`, targetId: opts.targetId });
      if (doc.archiveWarning) {
        diagnostics.push({ level: "warn", code: "BACKUP_ARCHIVE_FAILED", message: doc.archiveWarning });
      }
      committed = true;
    } catch (err) {
      await rollbackTxn(paths2.work, opts.root, doc);
      throw err;
    }
  }
  if (committed) {
    for (const op of planned) {
      if (op.kind === "trash") continue;
      const entry = opts.entries.find((e) => e.rel === op.rel);
      const record = prev.records[op.rel];
      const content = op.content ?? "";
      const rec = {
        owner: entry?.owner ?? record?.owner ?? "unknown",
        policy: entry?.policy ?? record?.policy ?? "owned",
        sha256AfterWrite: sha256(content),
        lastContentChangeAt: nowStr
      };
      if (rec.policy === "merge") {
        rec.regions = regionRecordOf(content, Object.keys(entry?.regions ?? record?.regions ?? {}));
      }
      upsertRecord(next, op.rel, rec);
    }
    for (const w of baseWrites) await writeBase(paths2.baseDir, w.rel, w.content);
    for (const rel of baseDrops) await dropBase(paths2.baseDir, rel);
    await writeManifestAtomic(paths2.manifest, next);
  }
  const manifestChanged = committed;
  const plan = planned.map((p) => ({ kind: p.kind, rel: p.rel }));
  if (opts.dryRun && planned.length > 0) {
    diagnostics.push({ level: "info", code: "DRY_RUN", message: `预览：本次将改动 ${planned.length} 个文件` });
  }
  if (!opts.noAudit) {
    const recs = outcomes.map((o) => auditRecord({
      ts: nowStr,
      txid,
      actor: opts.actor ?? "local-user",
      op: opts.dryRun ? "dry-run" : "generate",
      file: o.rel,
      matrixRow: o.matrixRow,
      action: o.action,
      diag: o.code ?? null,
      beforeSha: o.beforeSha,
      afterSha: o.afterSha,
      resolution: opts.dryRun ? "dry_run" : readOnly ? "readonly" : committed ? "applied" : o.action === "conflict" ? "user_skipped" : null
    }));
    // 审计是旁路：写不进去也不能让已经落盘的业务改动被当成失败。
    try {
      await appendAuditBatch(paths2.work, recs);
    } catch (err) {
      diagnostics.push({ level: "warn", code: "AUDIT_WRITE_FAILED", message: String((err && err.message) || err) });
    }
  }
  return {
    outcomes,
    conflicts,
    committed,
    manifest: next,
    manifestChanged,
    diagnostics,
    plan,
    txid,
    readOnly,
    readOnlyReason: readOnly ? loaded.reason ?? "MANIFEST_READONLY" : null,
    migratedFrom: loaded.migratedFrom ?? null
  };
}
// 企业级差距清单 P0-3：变更预览报告。决策与执行本来就分离，这里只做「把 Operation[] 说成人话」。
function summarizePlan(result) {
  const counts = { create: 0, update: 0, merge: 0, keep: 0, trash: 0, skip: 0, conflict: 0, unchanged: 0 };
  for (const o of result.outcomes) {
    if (o.action in counts) counts[o.action] += 1;
  }
  const byRow = {};
  for (const o of result.outcomes) {
    const k = String(o.matrixRow);
    byRow[k] = (byRow[k] ?? 0) + 1;
  }
  return {
    counts,
    byRow,
    changes: result.plan.length,
    conflicts: result.conflicts.length,
    committed: result.committed,
    rows: result.outcomes.map((o) => ({ rel: o.rel, matrixRow: o.matrixRow, action: o.action, code: o.code ?? null }))
  };
}
function renderPlanReport(result, meta) {
  const s = summarizePlan(result);
  const lines = [];
  lines.push(`# 变更预览${meta?.targetId ? ` · ${meta.targetId}` : ""}`);
  lines.push("");
  lines.push(`- 时间：${meta?.now ?? ""}`);
  lines.push(`- 事务：${result.txid}`);
  lines.push(`- 模式：${result.readOnly ? `只读（${result.readOnlyReason}）` : result.committed ? "已落地" : "预览（未写盘）"}`);
  lines.push(`- 将改动：${s.changes} 个文件`);
  lines.push("");
  lines.push("| 动作 | 数量 |");
  lines.push("|---|---|");
  for (const k of ["create", "update", "merge", "trash", "keep", "skip", "conflict", "unchanged"]) {
    if (s.counts[k] > 0) lines.push(`| ${k} | ${s.counts[k]} |`);
  }
  lines.push("");
  if (result.plan.length > 0) {
    lines.push("## 将写入 / 删除");
    lines.push("");
    lines.push("| 动作 | 路径 |");
    lines.push("|---|---|");
    for (const p of result.plan) lines.push(`| ${p.kind} | ${p.rel} |`);
    lines.push("");
  }
  if (result.conflicts.length > 0) {
    lines.push("## 冲突");
    lines.push("");
    lines.push("| 文件 | 区域 |");
    lines.push("|---|---|");
    for (const c of result.conflicts) lines.push(`| ${c.rel} | ${c.region} |`);
    lines.push("");
  }
  if (result.diagnostics.length > 0) {
    lines.push("## 诊断");
    lines.push("");
    for (const d of result.diagnostics) lines.push(`- [${d.level}] ${d.code}${d.rel ? ` · ${d.rel}` : ""}：${d.message}`);
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
async function forgetBase(root, workRoot, targetId, rel) {
  const paths2 = workspacePaths(root, workRoot, targetId);
  await dropBase(paths2.baseDir, rel);
  await (0, __fsp.rm)(__path.join(paths2.baseDir, rel), { force: true });
}

// packages/core/src/png.ts
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 4294967295;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}
var clamp255 = (n) => Math.max(0, Math.min(255, Math.round(n)));
function generateTexture(size, color, seed = 1, height = size) {
  const rand = rng(seed);
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === height - 1;
      const noise = edge ? -70 : Math.floor(rand() * 34) - 17;
      const o = 1 + x * 4;
      row[o] = clamp255(color.r + noise);
      row[o + 1] = clamp255(color.g + noise);
      row[o + 2] = clamp255(color.b + noise);
      row[o + 3] = 255;
    }
    rows.push(row);
  }
  const highlights = Math.max(3, Math.floor(Math.min(size, height) / 3));
  for (let i = 0; i < highlights; i++) {
    const x = 2 + Math.floor(rand() * Math.max(1, size - 4));
    const y = 2 + Math.floor(rand() * Math.max(1, height - 4));
    const o = 1 + x * 4;
    rows[y][o] = clamp255(color.r + 60);
    rows[y][o + 1] = clamp255(color.g + 60);
    rows[y][o + 2] = clamp255(color.b + 60);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", (0, __zlib.deflateSync)(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
function pixelRGBA(value) {
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/.test(value)) return null;
  const hex = value.slice(1);
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
    hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) : 255
  ];
}
function validPixelTexture(pixels, size = 16) {
  return Array.isArray(pixels) && pixels.length === size * size && pixels.every((value) => value === null || pixelRGBA(value) !== null);
}
function generatePixelTexture(pixels, size = 16, height = size) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      const rgba = pixelRGBA(pixels[y * size + x]) ?? [0, 0, 0, 0];
      const offset = 1 + x * 4;
      row[offset] = rgba[0];
      row[offset + 1] = rgba[1];
      row[offset + 2] = rgba[2];
      row[offset + 3] = rgba[3];
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", (0, __zlib.deflateSync)(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
function generateSpawnEggTexture(size, color, seed = 1) {
  const rand = rng(seed);
  const rows = [];
  const dots = Array.from({ length: 10 }, () => ({
    x: 4 + Math.floor(rand() * Math.max(1, size - 8)),
    y: 4 + Math.floor(rand() * Math.max(1, size - 8))
  }));
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    for (let x = 0; x < size; x++) {
      const nx = (x - (size - 1) / 2) / (size * 0.38);
      const ny = (y - (size - 1) / 2) / (size * 0.47);
      const inside = nx * nx + ny * ny <= 1;
      const spot = dots.some((p) => p.x === x && p.y === y);
      const o = 1 + x * 4;
      const shell = inside && !spot;
      row[o] = shell ? 235 : spot ? color.r : 0;
      row[o + 1] = shell ? 235 : spot ? color.g : 0;
      row[o + 2] = shell ? 225 : spot ? color.b : 0;
      row[o + 3] = inside ? 255 : 0;
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", (0, __zlib.deflateSync)(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
function readPngSize(buf) {
  if (buf.length < 24) throw new Error("\u4E0D\u662F PNG\uFF1A\u592A\u77ED");
  const sig = [137, 80, 78, 71];
  for (let i = 0; i < 4; i++) if (buf[i] !== sig[i]) throw new Error("\u4E0D\u662F PNG\uFF1A\u7B7E\u540D\u4E0D\u5BF9");
  if (buf.toString("ascii", 12, 16) !== "IHDR") throw new Error("\u4E0D\u662F PNG\uFF1A\u7F3A IHDR");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// packages/core/src/content.ts
var ID_RE = /^[a-z][a-z0-9_]{1,63}$/;
function colorFor(item) {
  if (Array.isArray(item.color) && item.color.length >= 3) return { r: item.color[0], g: item.color[1], b: item.color[2] };
  if (typeof item.color === "string" && /^#[0-9a-fA-F]{6}$/.test(item.color)) {
    const hex = Number.parseInt(item.color.slice(1), 16);
    return { r: hex >> 16 & 255, g: hex >> 8 & 255, b: hex & 255 };
  }
  let h = 0;
  for (const ch of item.id) h = h * 31 + ch.charCodeAt(0) >>> 0;
  return { r: 90 + h % 120, g: 60 + (h >> 8) % 140, b: 80 + (h >> 16) % 120 };
}
function emitContent(spec) {
  const entries = [];
  const diagnostics = inspectGameplay(spec);
  if (diagnostics.some(d => d.level === "error")) return { entries, diagnostics };
  const profile = profileFor(spec.mc);
  const ns = spec.modId;
  const items = spec.items ?? [];
  const mobs = spec.mobs ?? [];
  /* 注册类的「骨架」也要跟着模板升级（1.21.2 给 Item / Block 的 Properties 加了 id），
     所以 import 与 register 辅助方法都放进区域里 —— 区域外只留类声明。
     否则老工程 merge 时区域外永远是旧代码，新生成的注册行会引用不存在的 helper。 */
  const itemImports = [
    "import net.minecraft.core.Registry;",
    "import net.minecraft.core.registries.BuiltInRegistries;",
    "import net.minecraft.core.registries.Registries;",
    "import net.minecraft.resources.Identifier;",
    "import net.minecraft.resources.ResourceKey;",
    "import net.minecraft.world.item.Item;"
  ];
  if (mobs.length > 0) {
    itemImports.push("import java.util.function.Function;");
    itemImports.push("import net.minecraft.world.item.SpawnEggItem;");
  }
  if (items.some(item => item.type === "weapon" || item.type === "tool")) itemImports.push("import net.minecraft.world.item.ToolMaterial;");
  const hasArmor = items.some(i=>i.type==="armor");
  if(hasArmor) itemImports.push("import net.minecraft.world.item.equipment.*;");
  if (items.some((item) => item.type === "food")) itemImports.push("import net.minecraft.world.food.FoodProperties;");
  const humanoids = mobs.filter(m => !isDragon(m));
  const dragons = mobs.filter(hasElementPowers);
  if (humanoids.some(m => !hasElementPowers(m))) itemImports.push(`import ${spec.javaPackage}.registry.ModEntities;`);
  const itemImportsText = itemImports.join("\n");
  const registryLines = [
    "/** MC 1.21.2 \u8D77 Item.Properties \u5FC5\u987B\u5E26 id\uFF1A\u7F3A\u4E86\u6784\u9020\u65F6\u629B `This registry can't create intrusive holders`\uFF0C\u7F16\u8BD1\u671F\u770B\u4E0D\u51FA\u6765\u3002 */",
    "private static ResourceKey<Item> itemKey(String id) {",
    `    return ResourceKey.create(Registries.ITEM, Identifier.fromNamespaceAndPath("${ns}", id));`,
    "}",
    "",
    "private static Item register(String id, Item item) {",
    "    return Registry.register(BuiltInRegistries.ITEM, itemKey(id), item);",
    "}",
    ""
  ];
  if (mobs.length > 0) registryLines.push(
    "private static Item register(String id, Function<Item.Properties, Item> factory, Item.Properties properties) {",
    "    return Registry.register(BuiltInRegistries.ITEM, itemKey(id), factory.apply(properties));",
    "}",
    ""
  );
  if (hasArmor) registryLines.push(armorHelper(ns));
  const langDefault = {};
  /** \u521B\u9020\u6A21\u5F0F\u7269\u54C1\u680F\u91CC\u201C\u4E3B\u7269\u54C1\u680F\u201D\u9875\u7B7E\u8981\u663E\u793A\u7684\u4E1C\u897F */
  const groupEntries = [];
  // Match the deployed Fabric workaround while keeping standalone pack metadata generation intact.
  const useLoaderPack = loaderManagesPack(spec.mc);
  const packMeta = useLoaderPack ? null : emitPackMeta(spec.mc, `${spec.modId} \u7684\u8D44\u6E90`);
  if (packMeta) {
    entries.push({
      rel: packMeta.rel,
      policy: "owned",
      owner: "content.pack",
      content: packMeta.content
    });
  } else {
    diagnostics.push({
      level: "info",
      code: useLoaderPack ? "PACK_META_SKIPPED" : "PACK_VERSION_UNKNOWN",
      message: useLoaderPack ? "由 Fabric 管理资源包，跳过 pack.mcmeta" : `未知版本 ${spec.mc}，跳过 pack.mcmeta`
    });
  }
  for (const item of items) {
    if (!ID_RE.test(item.id)) {
      diagnostics.push({
        level: "error",
        code: "INVALID_ID",
        rel: item.id,
        message: `\u7269\u54C1\u6807\u8BC6 ${item.id} \u4E0D\u5408\u89C4\uFF1A\u53EA\u5141\u8BB8\u5C0F\u5199\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u4E0B\u5212\u7EBF\uFF0C\u4E14\u4EE5\u5B57\u6BCD\u5F00\u5934`
      });
      continue;
    }
    if (profile.itemDefinition === "items_json") {
      entries.push({
        rel: paths.itemDefinition(ns, item.id),
        policy: "owned",
        owner: "content.items",
        content: `${JSON.stringify({ model: { type: "minecraft:model", model: `${ns}:item/${item.id}` } }, null, 2)}
`
      });
    }
    entries.push({
      rel: paths.itemModel(ns, item.id),
      policy: "owned",
      owner: "content.items",
      content: `${JSON.stringify(
        { parent: item.type === "weapon" || item.type === "tool" ? "minecraft:item/handheld" : "minecraft:item/generated", textures: { layer0: `${ns}:item/${item.id}` } },
        null,
        2
      )}
`
    });
    const hasPixelTexture = validPixelTexture(item.texturePixels);
    if (item.texturePixels !== void 0 && item.texturePixels !== null && !hasPixelTexture) {
      diagnostics.push({
        level: "error",
        code: "INVALID_TEXTURE_PIXELS",
        rel: item.id,
        message: `物品 ${item.id} 的自定义贴图必须包含 256 个透明或十六进制颜色像素`
      });
    }
    if (hasPixelTexture) {
      entries.push({
        rel: paths.itemTexture(ns, item.id),
        policy: "owned",
        owner: "content.items",
        content: generatePixelTexture(item.texturePixels)
      });
    } else if (isGear(item)) {
      entries.push({rel:paths.itemTexture(ns,item.id),policy:"owned",owner:"content.items",content:generatePixelTexture(gearIcon(item))});
    } else if (item.texture !== "none" && item.texture !== false) {
      entries.push({
        rel: paths.itemTexture(ns, item.id),
        policy: "seed",
        owner: "content.items",
        // 直接给 PNG 字节，事务层负责二进制安全落盘
        content: generateTexture(16, colorFor(item), item.id.length)
      });
    }
    /* MC 1.21.2 起 Item.Properties 必须带 id：没设的话 Item 构造里
       createIntrusiveHolder 会抛 "This registry can't create intrusive holders"，
       而且只有真跑客户端才暴露，编译期完全正常。 */
    const f = (value, fallback) => {
      const n = Number(value);
      return `${Number.isFinite(n) ? String(n) : String(fallback)}f`;
    };
    const maxStack = Math.max(1, Math.min(64, Math.round(Number(item.maxStack) || 64)));
    let properties = `new Item.Properties().stacksTo(${maxStack}).setId(itemKey("${item.id}"))`;
    if (isGear(item)) {
      properties = gearProperties(item);
    } else if (item.type === "weapon") {
      properties = `new Item.Properties().sword(ToolMaterial.DIAMOND, ${f(item.attackDamage, 3)}, ${f(item.attackSpeed, -2.4)}).setId(itemKey("${item.id}"))`;
    } else if (item.type === "food") {
      const nutrition = Math.max(1, Math.min(20, Math.round(Number(item.nutrition) || 4)));
      properties = `new Item.Properties().food(new FoodProperties.Builder().nutrition(${nutrition}).saturationModifier(${f(item.saturation, 0.6)}).build()).stacksTo(${maxStack}).setId(itemKey("${item.id}"))`;
    }
    if (["uncommon", "rare", "epic"].includes(item.rarity)) {
      properties += `.rarity(net.minecraft.world.item.Rarity.${item.rarity.toUpperCase()})`;
    }
    registryLines.push(`public static final Item ${item.id.toUpperCase()} = register("${item.id}", new Item(${properties}));`);
    groupEntries.push(`entries.accept(ModItems.${item.id.toUpperCase()});`);
    langDefault[`item.${ns}.${item.id}`] = item.name;
  }
  entries.push(...gearResources(items,ns,generatePixelTexture));
  const blocks = spec.blocks ?? [];
  const blockImports = [
    "import net.minecraft.core.Registry;",
    "import net.minecraft.core.registries.BuiltInRegistries;",
    "import net.minecraft.core.registries.Registries;",
    "import net.minecraft.resources.Identifier;",
    "import net.minecraft.resources.ResourceKey;",
    "import net.minecraft.world.item.BlockItem;",
    "import net.minecraft.world.item.Item;",
    "import net.minecraft.world.level.block.Block;",
    "import net.minecraft.world.level.block.state.BlockBehaviour;"
  ].join("\n");
  const blockRegistry = [
    "/** MC 1.21.2 \u8D77 Block \u4E0E Item \u7684 Properties \u90FD\u8981 id\uFF1A\u7F3A\u4E86\u5206\u522B\u5728 effectiveDrops() \u4E0E\u6784\u9020\u91CC\u629B\u5F02\u5E38\u3002 */",
    "private static ResourceKey<Block> blockKey(String id) {",
    `    return ResourceKey.create(Registries.BLOCK, Identifier.fromNamespaceAndPath("${ns}", id));`,
    "}",
    "",
    "private static ResourceKey<Item> itemKey(String id) {",
    `    return ResourceKey.create(Registries.ITEM, Identifier.fromNamespaceAndPath("${ns}", id));`,
    "}",
    "",
    "private static Block register(String id, Block block) {",
    "    Registry.register(BuiltInRegistries.BLOCK, blockKey(id), block);",
    "    Registry.register(BuiltInRegistries.ITEM, itemKey(id), new BlockItem(block, new Item.Properties().setId(itemKey(id)).useBlockDescriptionPrefix()));",
    "    return block;",
    "}",
    ""
  ];
  const miningTags = new Map();
  const tagBlock = (tag, id) => {
    if (!miningTags.has(tag)) miningTags.set(tag, []);
    miningTags.get(tag).push(`${ns}:${id}`);
  };
  for (const block of blocks) {
    if (!ID_RE.test(block.id)) {
      diagnostics.push({
        level: "error",
        code: "INVALID_ID",
        rel: block.id,
        message: `\u65B9\u5757\u6807\u8BC6 ${block.id} \u4E0D\u5408\u89C4\uFF1A\u53EA\u5141\u8BB8\u5C0F\u5199\u5B57\u6BCD\u3001\u6570\u5B57\u3001\u4E0B\u5212\u7EBF\uFF0C\u4E14\u4EE5\u5B57\u6BCD\u5F00\u5934`
      });
      continue;
    }
    entries.push({
      rel: paths.blockState(ns, block.id),
      policy: "owned",
      owner: "content.blocks",
      content: `${JSON.stringify({ variants: { "": { model: `${ns}:block/${block.id}` } } }, null, 2)}
`
    });
    entries.push({
      rel: paths.blockModel(ns, block.id),
      policy: "owned",
      owner: "content.blocks",
      content: `${JSON.stringify(
        { parent: "minecraft:block/cube_all", textures: { all: `${ns}:block/${block.id}` } },
        null,
        2
      )}
`
    });
    entries.push({
      rel: paths.itemModel(ns, block.id),
      policy: "owned",
      owner: "content.blocks",
      content: `${JSON.stringify({ parent: `${ns}:block/${block.id}` }, null, 2)}
`
    });
    if (profile.itemDefinition === "items_json") {
      entries.push({
        rel: paths.itemDefinition(ns, block.id),
        policy: "owned",
        owner: "content.blocks",
        content: `${JSON.stringify(
          { model: { type: "minecraft:model", model: `${ns}:item/${block.id}` } },
          null,
          2
        )}
`
      });
    }
    if (block.texturePixels != null && !validPixelTexture(block.texturePixels)) {
      diagnostics.push({ level: "error", code: "INVALID_TEXTURE_PIXELS", rel: block.id, message: "方块贴图需要 16×16 像素" });
    } else if (block.texturePixels != null) {
      entries.push({ rel: paths.blockTexture(ns, block.id), policy: "owned", owner: "content.blocks",
        content: generatePixelTexture(block.texturePixels) });
    } else if (block.texture !== false) {
      entries.push({
        rel: paths.blockTexture(ns, block.id),
        policy: "seed",
        owner: "content.blocks",
        content: generateTexture(16, colorFor({ id: block.id, name: block.name, color: block.color }), block.id.length + 7)
      });
    }
    entries.push({
      rel: paths.lootTable(ns, profile, block.id),
      policy: "owned",
      owner: "content.blocks",
      content: `${JSON.stringify(
        {
          type: "minecraft:block",
          pools: [
            {
              rolls: 1,
              entries: [{ type: "minecraft:item", name: fullId(ns, block.dropItem || block.id) }],
              conditions: [{ condition: "minecraft:survives_explosion" }]
            }
          ]
        },
        null,
        2
      )}
`
    });
    const strength = block.hardness ?? 3;
    /* 同理，BlockBehaviour.Properties 也必须 setId：
       缺 id 时 effectiveDrops() 里 requireNonNull 直接 NPE: "Block id not set"。 */
    const propsBase = `BlockBehaviour.Properties.of().setId(blockKey("${block.id}"))`;
    const tool = blockTool(block);
    if (tool !== "none") tagBlock("mineable/" + tool, block.id);
    if (block.requiresTool && block.toolLevel && block.toolLevel !== "any") tagBlock("needs_" + block.toolLevel + "_tool", block.id);
    let props = `${propsBase}.strength(${strength}f)`;
    if (block.requiresTool) props += ".requiresCorrectToolForDrops()";
    if (block.light > 0) props += `.lightLevel(state -> ${block.light})`;
    blockRegistry.push(
      `public static final Block ${block.id.toUpperCase()} = register("${block.id}", new Block(${props}));`
    );
    groupEntries.push(`entries.accept(ModBlocks.${block.id.toUpperCase()});`);
    langDefault[`block.${ns}.${block.id}`] = block.name;
  }
  for (const [tag, values] of miningTags) {
    entries.push({
      rel: `${RESOURCE_ROOT}/data/minecraft/tags/${dataDir(profile, "block")}/${tag}.json`,
      owner: "content.blocks", policy: "owned",
      content: JSON.stringify({ replace: false, values }, null, 2) + "\n"
    });
  }
  if (blocks.length > 0) {
    entries.push({
      rel: `src/main/java/${spec.javaPackage.split(".").join("/")}/registry/ModBlocks.java`,
      policy: "merge",
      owner: "content.blocks",
      regions: { "blocks-imports": blockImports, blocks: blockRegistry.join("\n") }
    });
  }
  /* \u81EA\u5B9A\u4E49\u9875\u7B7E\u5FC5\u987B\u8D70 Fabric API \u7684 FabricItemGroup\uFF1A\u76F4\u63A5 Registry.register \u4E00\u4E2A
      \u539F\u7248 CreativeModeTab \u4F1A\u649E "Registry is already frozen"\u3002fabric-api \u4ECE 0.9.0 \u8D77\u5DF2\u7ECF
      \u5728\u4F9D\u8D56\u91CC\uFF08Item \u6784\u9020\u5FC5\u987B\u5E26\u5B83\uFF09\uFF0C\u6240\u4EE5\u4E0D\u518D\u6709\u989D\u5916\u5F15\u5165\u6210\u672C\u3002 */
  const mobEntries = emitMobContent({ ...spec, mobs: humanoids }, ns, profile, diagnostics, groupEntries, langDefault, registryLines);
  entries.push(...mobEntries);
  if (dragons.length) entries.push(...emitDragons({ spec, dragons, ns, groupEntries, langDefault, registryLines, generatePixelTexture }));
  if (items.length > 0 || mobs.length > 0) {
    entries.push({
      rel: `src/main/java/${spec.javaPackage.split(".").join("/")}/registry/ModItems.java`,
      policy: "merge",
      owner: "content.items",
      regions: { "items-imports": itemImportsText, items: registryLines.join("\n") }
    });
  }
  if (items.length > 0 || blocks.length > 0 || mobs.length > 0) {
    const iconRef = items.length > 0
      ? `ModItems.${items[0].id.toUpperCase()}`
      : blocks.length > 0 ? `ModBlocks.${blocks[0].id.toUpperCase()}` : `ModItems.${String(mobs[0].id).toUpperCase()}_SPAWN_EGG`;
    entries.push({
      rel: `src/main/java/${spec.javaPackage.split(".").join("/")}/registry/ModItemGroups.java`,
      policy: "merge",
      owner: "content.itemgroups",
      regions: {
        icon: `.icon(() -> new ItemStack(${iconRef}))`,
        entries: groupEntries.join("\n")
      }
    });
  }
  langDefault[`itemGroup.${ns}.main`] = spec.modName || "主物品栏";
  const langTables = {
    zh_cn: { ...langDefault },
    en_us: { ...langDefault }
  };
  for (const d of dragons) {
    const name = spec.lang?.en_us?.[`entity.${ns}.${d.id}`] ?? d.name;
    langTables.en_us[`item.${ns}.sky_chime`] = "Wind Chime";
    langTables.en_us[`item.${ns}.${d.id}_scale`] = name + " Scale";
    langTables.en_us[`block.${ns}.${d.id}_egg`] = name + " Egg";
    langTables.en_us[`block.${ns}.${d.id}_roost`] = name + " Roost";
  }
  for (const [code, rawTable] of Object.entries(spec.lang ?? {})) {
    /* 最后一道兜底：把表里的键按当前 modId 归一。normalizeSpec 已经做过一次，
       但 emit 可能被直接调用（模板包、脚本、旧工程缓存），这里再做一遍是幂等的。 */
    const table = {};
    for (const [k, v] of Object.entries(rawTable)) table[langKeyForMod(k, ns)] = v;
    // 游戏内名称只更新简体中文。其他语言优先采用工程中单独填写的译名。
    const fromName = {};
    const overridden = [];
    for (const [k, v] of Object.entries(langDefault)) {
      if (code !== "zh_cn") continue;
      if (!(k in table)) continue;
      fromName[k] = v;
      if (table[k] !== v) overridden.push(k);
    }
    if (overridden.length > 0) {
      diagnostics.push({
        level: "warn",
        code: "LANG_NAME_OVERRIDE",
        message: `${code} \u91CC\u6709 ${overridden.length} \u4E2A\u952E\u7684\u8BD1\u6587\u4E0E\u663E\u793A\u540D\u4E0D\u4E00\u81F4\uFF0C\u6309\u663E\u793A\u540D\u5199\uFF08${overridden.slice(0, 3).join(", ")}${overridden.length > 3 ? " \u2026" : ""}\uFF09`
      });
    }
    langTables[code] = { ...langTables[code] ?? {}, ...table, ...fromName };
  }
  for (const [code, table] of Object.entries(langTables)) {
    if (Object.keys(table).length === 0) continue;
    entries.push({
      rel: paths.lang(ns, code),
      policy: "owned",
      owner: "content.lang",
      content: `${JSON.stringify(table, null, 2)}
`
    });
  }
  for (const r of spec.recipes ?? []) {
    const emitJson = (rel, data) => entries.push({
      rel, policy: "owned", owner: "content.recipes", content: JSON.stringify(data, null, 2) + "\n"
    });
    emitJson(paths.recipe(ns, profile, r.id), recipeData(r, ns, spec.mc));
    if (r.unlock !== false) emitJson(paths.recipeUnlock(ns, profile, r.id), recipeAdvancement(r, ns));
  }
  return { entries, diagnostics };
}

function emitMobContent(spec, ns, profile, diagnostics, groupEntries, langDefault, itemRegistryLines) {
  const mobs = spec.mobs ?? [];
  if (mobs.length === 0) return [];
  const entries = [];
  const javaPath = spec.javaPackage.split(".").join("/");
  const entityFields = [];
  const rendererRegistrations = [];
  const seen = new Set();
  const jnum = (value, fallback, min, max, suffix) => {
    const n = Number(value);
    return String(Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback) + suffix;
  };
  for (const mob of mobs) {
    if (!ID_RE.test(mob.id) || seen.has(mob.id)) {
      diagnostics.push({
        level: "error",
        code: "INVALID_ID",
        rel: mob.id,
        message: "生物标识无效或重复：只允许小写字母、数字、下划线，且以字母开头"
      });
      continue;
    }
    const id = mob.id;
    const field = id.toUpperCase();
    const eggId = id + "_spawn_egg";
    seen.add(id);
    if ((spec.items ?? []).some((item) => item.id === eggId) || (spec.blocks ?? []).some((block) => block.id === eggId)) {
      diagnostics.push({ level: "error", code: "DUPLICATE_ID", rel: id, message: "生成蛋标识 " + eggId + " 已被物品或方块占用" });
      continue;
    }
    const elemental = hasElementPowers(mob);
    const entityClass = elemental ? "SkyDragon" : "ModMobEntity";
    const entityRef = elemental ? "DragonRegistry.TYPE_" + field : "ModEntities." + field;
    if (!elemental) entityFields.push("    public static final EntityType<ModMobEntity> " + field + " = register(\"" + id + "\", " +
      jnum(mob.width, 0.8, 0.1, 16, "f") + ", " + jnum(mob.height, 1.8, 0.1, 16, "f") + ", " +
      jnum(mob.maxHealth, 20, 1, 1024, "D") + ", " + jnum(mob.movementSpeed, 0.25, 0.01, 2, "D") + ");");
    rendererRegistrations.push("        EntityRendererRegistry.register(" + entityRef + ", ModMob" + field + "Renderer::new);");
    itemRegistryLines.push("public static final Item " + field + "_SPAWN_EGG = register(\"" + eggId +
      "\", SpawnEggItem::new, new Item.Properties().spawnEgg(" + entityRef + ").setId(itemKey(\"" + eggId + "\")));");
    groupEntries.push("entries.accept(ModItems." + field + "_SPAWN_EGG);");
    langDefault["item." + ns + "." + eggId] = String(mob.name ?? id) + " 生成蛋";
    langDefault["entity." + ns + "." + id] = String(mob.name ?? id);
    entries.push({
      rel: paths.itemModel(ns, eggId),
      policy: "owned",
      owner: "content.mobs",
      content: JSON.stringify({ parent: "minecraft:item/generated", textures: { layer0: ns + ":item/" + eggId } }, null, 2) + "\n"
    });
    if (profile.itemDefinition === "items_json") {
      entries.push({
        rel: paths.itemDefinition(ns, eggId),
        policy: "owned",
        owner: "content.mobs",
        content: JSON.stringify({ model: { type: "minecraft:model", model: ns + ":item/" + eggId } }, null, 2) + "\n"
      });
    }
    entries.push({ rel: paths.itemTexture(ns, eggId), policy: "seed", owner: "content.mobs", content: generateSpawnEggTexture(16, colorFor(mob), id.length + 31) });
    entries.push({ rel: "src/main/resources/assets/" + ns + "/textures/entity/" + id + ".png", policy: "seed", owner: "content.mobs", content: generateTexture(64, colorFor(mob), id.length + 17, 32) });
    const rendererName = "ModMob" + field + "Renderer";
    entries.push({
      rel: "src/main/java/" + javaPath + "/client/" + rendererName + ".java",
      policy: "owned",
      owner: "content.mobs",
      content: [
        "package " + spec.javaPackage + ".client;",
        "",
        "import " + spec.javaPackage + ".entity." + entityClass + ";",
        ...(elemental ? ["import com.mojang.blaze3d.vertex.PoseStack;"] : []),
        "import net.minecraft.client.renderer.entity.EntityRendererProvider;",
        "import net.minecraft.client.renderer.entity.MobRenderer;",
        "import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;",
        "import net.minecraft.resources.Identifier;",
        "",
        "public final class " + rendererName + " extends MobRenderer<" + entityClass + ", LivingEntityRenderState, ModMobModel> {",
        "    private static final Identifier TEXTURE = Identifier.fromNamespaceAndPath(\"" + ns + "\", \"textures/entity/" + id + ".png\");",
        "    public " + rendererName + "(EntityRendererProvider.Context context) {",
        "        super(context, new ModMobModel(context.bakeLayer(ModMobModel.LAYER)), 0.4f);",
        "    }",
        "    @Override",
        "    public LivingEntityRenderState createRenderState() { return new LivingEntityRenderState(); }",
        ...(elemental ? [
          "    @Override protected void scale(LivingEntityRenderState state, PoseStack pose) {",
          "        if (state.isBaby) pose.scale(0.5f,0.5f,0.5f);",
          "    }"
        ] : []),
        "    @Override",
        "    public Identifier getTextureLocation(LivingEntityRenderState state) { return TEXTURE; }",
        "}",
        ""
      ].join("\n")
    });
  }
  if (rendererRegistrations.length === 0) return entries;
  const entitySource = [
    "package " + spec.javaPackage + ".entity;",
    "",
    "import net.minecraft.world.entity.EntityType;",
    "import net.minecraft.world.entity.PathfinderMob;",
    "import net.minecraft.world.entity.ai.attributes.AttributeSupplier;",
    "import net.minecraft.world.entity.ai.attributes.Attributes;",
    "import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;",
    "import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;",
    "import net.minecraft.world.entity.ai.goal.RandomStrollGoal;",
    "import net.minecraft.world.entity.player.Player;",
    "import net.minecraft.world.level.Level;",
    "",
    "public final class ModMobEntity extends PathfinderMob {",
    "    public ModMobEntity(EntityType<? extends ModMobEntity> type, Level level) { super(type, level); }",
    "    public static AttributeSupplier.Builder createAttributes(double health, double speed) {",
    "        return PathfinderMob.createMobAttributes().add(Attributes.MAX_HEALTH, health).add(Attributes.MOVEMENT_SPEED, speed);",
    "    }",
    "    @Override",
    "    protected void registerGoals() {",
    "        this.goalSelector.addGoal(0, new RandomStrollGoal(this, 1.0));",
    "        this.goalSelector.addGoal(1, new LookAtPlayerGoal(this, Player.class, 8.0F));",
    "        this.goalSelector.addGoal(2, new RandomLookAroundGoal(this));",
    "    }",
    "}",
    ""
  ].join("\n");
  entries.push({ rel: "src/main/java/" + javaPath + "/entity/ModMobEntity.java", policy: "owned", owner: "content.mobs", content: entitySource });
  const entityRegistry = [
    "package " + spec.javaPackage + ".registry;",
    "",
    "import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;",
    "import net.minecraft.core.Registry;",
    "import net.minecraft.core.registries.BuiltInRegistries;",
    "import net.minecraft.core.registries.Registries;",
    "import net.minecraft.resources.Identifier;",
    "import net.minecraft.resources.ResourceKey;",
    "import net.minecraft.world.entity.EntityType;",
    "import net.minecraft.world.entity.MobCategory;",
    "import " + spec.javaPackage + ".entity.ModMobEntity;",
    "",
    "public final class ModEntities {",
    "    private ModEntities() {}",
    ...entityFields,
    "    private static EntityType<ModMobEntity> register(String id, float width, float height, double health, double speed) {",
    "        ResourceKey<EntityType<?>> key = ResourceKey.create(Registries.ENTITY_TYPE, Identifier.fromNamespaceAndPath(\"" + ns + "\", id));",
    "        EntityType<ModMobEntity> type = Registry.register(BuiltInRegistries.ENTITY_TYPE, key,",
    "            EntityType.Builder.<ModMobEntity>of(ModMobEntity::new, MobCategory.CREATURE).sized(width, height).build(key));",
    "        FabricDefaultAttributeRegistry.register(type, ModMobEntity.createAttributes(health, speed));",
    "        return type;",
    "    }",
    "    public static void init() {}",
    "}",
    ""
  ].join("\n");
  entries.push({ rel: "src/main/java/" + javaPath + "/registry/ModEntities.java", policy: "owned", owner: "content.mobs", content: entityRegistry });
  const modelSource = [
    "package " + spec.javaPackage + ".client;",
    "",
    "import net.minecraft.client.model.EntityModel;",
    "import net.minecraft.client.model.geom.ModelLayerLocation;",
    "import net.minecraft.client.model.geom.ModelPart;",
    "import net.minecraft.client.model.geom.PartPose;",
    "import net.minecraft.client.model.geom.builders.CubeListBuilder;",
    "import net.minecraft.client.model.geom.builders.LayerDefinition;",
    "import net.minecraft.client.model.geom.builders.MeshDefinition;",
    "import net.minecraft.client.model.geom.builders.PartDefinition;",
    "import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;",
    "import net.minecraft.resources.Identifier;",
    "import net.minecraft.util.Mth;",
    "",
    "public final class ModMobModel extends EntityModel<LivingEntityRenderState> {",
    "    public static final ModelLayerLocation LAYER = new ModelLayerLocation(Identifier.fromNamespaceAndPath(\"" + ns + "\", \"default_mob\"), \"main\");",
    "    private final ModelPart head, leftArm, rightArm, leftLeg, rightLeg;",
    "    public ModMobModel(ModelPart root) {",
    "        super(root);",
    "        this.head = root.getChild(\"head\");",
    "        this.leftArm = root.getChild(\"left_arm\");",
    "        this.rightArm = root.getChild(\"right_arm\");",
    "        this.leftLeg = root.getChild(\"left_leg\");",
    "        this.rightLeg = root.getChild(\"right_leg\");",
    "    }",
    "    public static LayerDefinition getTexturedModelData() {",
    "        MeshDefinition mesh = new MeshDefinition();",
    "        PartDefinition root = mesh.getRoot();",
    "        root.addOrReplaceChild(\"head\", CubeListBuilder.create().texOffs(0, 0).addBox(-4, -8, -4, 8, 8, 8), PartPose.offset(0, 6, 0));",
    "        root.addOrReplaceChild(\"body\", CubeListBuilder.create().texOffs(16, 16).addBox(-4, -6, -2, 8, 12, 4), PartPose.offset(0, 12, 0));",
    "        root.addOrReplaceChild(\"left_arm\", CubeListBuilder.create().texOffs(40, 16).addBox(-1, -2, -2, 4, 12, 4), PartPose.offset(-5, 10, 0));",
    "        root.addOrReplaceChild(\"right_arm\", CubeListBuilder.create().texOffs(40, 16).addBox(-3, -2, -2, 4, 12, 4), PartPose.offset(5, 10, 0));",
    "        root.addOrReplaceChild(\"left_leg\", CubeListBuilder.create().texOffs(0, 16).addBox(-2, 0, -2, 4, 12, 4), PartPose.offset(-2, 18, 0));",
    "        root.addOrReplaceChild(\"right_leg\", CubeListBuilder.create().texOffs(0, 16).addBox(-2, 0, -2, 4, 12, 4), PartPose.offset(2, 18, 0));",
    "        return LayerDefinition.create(mesh, 64, 32);",
    "    }",
    "    @Override",
    "    public void setupAnim(LivingEntityRenderState state) {",
    "        super.setupAnim(state);",
    "        this.head.xRot = state.xRot * Mth.DEG_TO_RAD;",
    "        this.head.yRot = state.yRot * Mth.DEG_TO_RAD;",
    "        float swing = state.walkAnimationPos * 0.6662f;",
    "        float amount = state.walkAnimationSpeed;",
    "        this.leftArm.xRot = Mth.cos(swing + Mth.PI) * amount;",
    "        this.rightArm.xRot = Mth.cos(swing) * amount;",
    "        this.leftLeg.xRot = Mth.cos(swing) * 1.4f * amount;",
    "        this.rightLeg.xRot = Mth.cos(swing + Mth.PI) * 1.4f * amount;",
    "    }",
    "}",
    ""
  ].join("\n");
  entries.push({ rel: "src/main/java/" + javaPath + "/client/ModMobModel.java", policy: "owned", owner: "content.mobs", content: modelSource });
  const clientSource = [
    "package " + spec.javaPackage + ".client;",
    "",
    "import net.fabricmc.api.ClientModInitializer;",
    "import net.fabricmc.fabric.api.client.rendering.v1.EntityModelLayerRegistry;",
    "import net.fabricmc.fabric.api.client.rendering.v1.EntityRendererRegistry;",
    "import " + spec.javaPackage + ".registry.ModEntities;",
    ...(mobs.some(hasElementPowers) ? ["import " + spec.javaPackage + ".registry.DragonRegistry;"] : []),
    "",
    "public final class ModEntitiesClient implements ClientModInitializer {",
    "    @Override",
    "    public void onInitializeClient() {",
    "        EntityModelLayerRegistry.registerModelLayer(ModMobModel.LAYER, ModMobModel::getTexturedModelData);",
    ...rendererRegistrations,
    "    }",
    "}",
    ""
  ].join("\n");
  entries.push({ rel: "src/main/java/" + javaPath + "/client/ModEntitiesClient.java", policy: "owned", owner: "content.mobs", content: clientSource });
  return entries;
}

// packages/core/src/emitter-spi.ts
// Emitter SPI v1（冻结）：模板发射层对外的唯一契约。
// 冻结理由：方案 §4 要求模板可插拔，而 UI / IPC / 生成流水线已经直接消费 emitContent
// 的返回形状。把形状固化成公开契约之后，新增 loader 模板只需 registerEmitter()，
// generate / txn / manifest 一行都不用改。
// 稳定性分级：A 级（工作台内部接口）。字段只增不减；新增字段必须可选并带默认值。
var EMITTER_ID_RE = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
var EMITTER_REGION_RE = /^[a-z][a-z0-9_.-]{0,63}$/;
var EMITTER_POLICY_SET = new Set(["owned", "seed", "merge"]);
var EMITTER_LEVEL_SET = new Set(["info", "warn", "error"]);
var EMITTER_STATUS_SET = new Set(["passed", "failed"]);
// 实测能构建通过的 Gradle 版本（见 CHANGELOG「里程碑真实构建」）。spec.target 没写
// gradle 时用它补齐，否则 supportLevel 会因为缺字段永远判成 experimental。
var EMITTER_GRADLE_DEFAULT = "9.9.3";
function failEmitter(code, message) {
  var err = new GenError(code, message);
  err.emitter = true;
  throw err;
}
function normalizeEmitRel(rel) {
  if (typeof rel !== "string" || rel.trim() === "") failEmitter("EMITTER_INVALID", "emit entry 缺少 rel");
  var norm = rel.replace(/\\/g, "/").trim();
  if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) failEmitter("EMITTER_INVALID", `emit entry 的 rel 必须是相对路径：${rel}`);
  var segs = norm.split("/").filter((s) => s !== "" && s !== ".");
  if (segs.length === 0 || segs.includes("..")) failEmitter("EMITTER_INVALID", `emit entry 的 rel 不能越界：${rel}`);
  return segs.join("/");
}
function validateEmitEntries(entries, label) {
  var who = typeof label === "string" && label !== "" ? label : "emitter";
  if (!Array.isArray(entries)) failEmitter("EMITTER_INVALID", `${who} 必须返回 entries 数组`);
  var seen = /* @__PURE__ */ new Map();
  var out = [];
  for (const raw of entries) {
    if (!raw || typeof raw !== "object") failEmitter("EMITTER_INVALID", `${who} 里有不是对象的 entry`);
    var rel = normalizeEmitRel(raw.rel);
    if (seen.has(rel)) failEmitter("EMITTER_DUPLICATE_REL", `${who} 重复声明了同一个文件：${rel}`);
    seen.set(rel, true);
    var policy = raw.policy;
    if (!EMITTER_POLICY_SET.has(policy)) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 策略非法：${policy}`);
    var owner = typeof raw.owner === "string" && raw.owner !== "" ? raw.owner : who;
    if (policy === "merge") {
      var regions = raw.regions;
      if (!regions || typeof regions !== "object" || Array.isArray(regions)) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 是 merge，但没给 regions`);
      var names = Object.keys(regions);
      if (names.length === 0) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 的 regions 是空的`);
      var frozen = {};
      for (const name of names) {
        if (!EMITTER_REGION_RE.test(name)) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 区域名 ${name} 不合规`);
        if (typeof regions[name] !== "string") failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 区域 ${name} 的内容必须是字符串`);
        frozen[name] = regions[name];
      }
      out.push({ rel, policy, owner, regions: frozen });
      continue;
    }
    if (raw.regions) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 不是 merge，却带了 regions`);
    var content = raw.content;
    var isText = typeof content === "string";
    var isBinary = !isText && content != null && (content instanceof Uint8Array || ArrayBuffer.isView(content));
    if (!isText && !isBinary) failEmitter("EMITTER_INVALID", `${who} 的 ${rel} 缺少 content`);
    out.push({ rel, policy, owner, content });
  }
  return out;
}
function defineEmitter(def) {
  if (!def || typeof def !== "object") failEmitter("EMITTER_INVALID", "emitter 定义必须是对象");
  var id = def.id;
  if (typeof id !== "string" || !EMITTER_ID_RE.test(id)) failEmitter("EMITTER_INVALID", `emitter id 不合规（小写字母开头，可含 . 与 -）：${id}`);
  if (typeof def.emit !== "function") failEmitter("EMITTER_INVALID", `emitter ${id} 缺少 emit(ctx)`);
  var range = typeof def.supportedRange === "string" && def.supportedRange.trim() !== "" ? def.supportedRange.trim() : ">=0.0.0";
  var targets = def.testedTargets ?? [];
  if (!Array.isArray(targets)) failEmitter("EMITTER_INVALID", `emitter ${id} 的 testedTargets 必须是数组`);
  var frozenTargets = targets.map((t, i) => {
    if (!t || typeof t !== "object") failEmitter("EMITTER_INVALID", `emitter ${id} 的 testedTargets[${i}] 不是对象`);
    var miss = ["mc", "loader", "loaderVersion", "plugin", "pluginVersion", "gradle", "java", "mappings"].filter((k) => t[k] === void 0 || t[k] === null || t[k] === "");
    if (miss.length > 0) failEmitter("EMITTER_INVALID", `emitter ${id} 的 testedTargets[${i}] 缺字段：${miss.join(", ")}`);
    if (!EMITTER_STATUS_SET.has(t.status)) failEmitter("EMITTER_INVALID", `emitter ${id} 的 testedTargets[${i}].status 只能是 passed / failed`);
    return Object.freeze({
      mc: String(t.mc),
      loader: String(t.loader),
      loaderVersion: String(t.loaderVersion),
      plugin: String(t.plugin),
      pluginVersion: String(t.pluginVersion),
      gradle: String(t.gradle),
      java: Number(t.java),
      mappings: String(t.mappings),
      status: t.status,
      note: typeof t.note === "string" ? t.note : ""
    });
  });
  return Object.freeze({
    id,
    label: typeof def.label === "string" ? def.label : id,
    version: Number.isInteger(def.version) ? def.version : 1,
    supportedRange: range,
    testedTargets: Object.freeze(frozenTargets),
    emit: def.emit
  });
}
var EMITTERS = /* @__PURE__ */ new Map();
function registerEmitter(def) {
  var emitter = defineEmitter(def);
  if (EMITTERS.has(emitter.id)) failEmitter("EMITTER_EXISTS", `emitter ${emitter.id} 已经注册过了`);
  EMITTERS.set(emitter.id, emitter);
  return emitter;
}
function unregisterEmitter(id) {
  return EMITTERS.delete(id);
}
function getEmitter(id) {
  var emitter = EMITTERS.get(id);
  if (!emitter) failEmitter("EMITTER_NOT_FOUND", `没有注册名为 ${id} 的 emitter`);
  return emitter;
}
function listEmitters() {
  return [...EMITTERS.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
function emitterSupport(id, combo) {
  return supportLevel(getEmitter(id), combo);
}
// spec.target 与 support 七元组的字段名并不一致（javaMajor / plugin / gradle / mappings 缺省），
// 而且工程 spec 有两种形态：spec 文件里的 { meta, target } 与流水线内部消费的扁平 spec。
// 这里做唯一一处适配，避免每个调用点各自造 combo 导致判定口径分叉。
function comboOfSpec(spec) {
  var s = spec && typeof spec === "object" ? spec : {};
  var t = s.target && typeof s.target === "object" ? s.target : {};
  return {
    mc: String(t.mc ?? s.mc ?? ""),
    loader: String(t.loader ?? s.loader ?? "fabric"),
    loaderVersion: String(t.loaderVersion ?? s.loaderVersion ?? ""),
    plugin: String(t.plugin ?? s.plugin ?? "fabric-loom"),
    pluginVersion: String(t.pluginVersion ?? s.pluginVersion ?? ""),
    gradle: String(t.gradle ?? s.gradle ?? EMITTER_GRADLE_DEFAULT),
    java: Number(t.javaMajor ?? t.java ?? s.javaMajor ?? 21),
    mappings: String(t.mappings ?? s.mappings ?? "mojang")
  };
}
function emitWith(emitterId, ctx) {
  var emitter = getEmitter(emitterId);
  var out = emitter.emit(ctx ?? {});
  if (out && typeof out.then === "function") failEmitter("EMITTER_INVALID", `emitter ${emitterId} 必须同步返回结果（v1 契约不接受 async）`);
  if (!out || typeof out !== "object") failEmitter("EMITTER_INVALID", `emitter ${emitterId} 没有返回 { entries, diagnostics }`);
  var entries = validateEmitEntries(out.entries, emitterId);
  var diagnostics = out.diagnostics ?? [];
  if (!Array.isArray(diagnostics)) failEmitter("EMITTER_INVALID", `emitter ${emitterId} 的 diagnostics 必须是数组`);
  for (const d of diagnostics) {
    if (!d || typeof d !== "object" || !EMITTER_LEVEL_SET.has(d.level) || typeof d.code !== "string") {
      failEmitter("EMITTER_INVALID", `emitter ${emitterId} 的诊断项形状不对（要 { level, code, message }）`);
    }
  }
  return { emitter: emitter.id, entries, diagnostics };
}
// 首个内置 emitter：把现有 Fabric 模板发射逻辑挂上契约，产出与直接调 emitContent 逐字节一致。
var fabricEmitter = registerEmitter({
  id: "fabric",
  label: "Fabric（1.21 / 26.x）",
  version: 1,
  supportedRange: ">=1.21",
  testedTargets: [
    {
      mc: "1.21.11",
      loader: "fabric",
      loaderVersion: "0.20.1",
      plugin: "fabric-loom",
      pluginVersion: "1.19.7",
      gradle: "9.9.3",
      java: 25,
      mappings: "mojang",
      status: "passed",
      note: "里程碑真实构建 BUILD SUCCESSFUL（Temurin 25 + Gradle 9.9.3 + Loom 1.19.7）"
    },
    {
      mc: "1.21.11",
      loader: "fabric",
      loaderVersion: "0.20.1",
      plugin: "fabric-loom",
      pluginVersion: "1.19.7",
      gradle: "9.9.3",
      java: 21,
      mappings: "mojang",
      status: "failed",
      note: "Loom 1.19.7 要求 JVM ≥ 25，用 21 会在配置阶段直接失败"
    }
  ],
  emit: (ctx) => emitContent(ctx.spec)
});
function emitContentWith(spec, emitterId) {
  return emitWith(emitterId ?? "fabric", { spec });
}

// packages/core/src/template-store.ts
var TEMPLATE_SCHEMA = 1;
var TEMPLATE_LOCK_FILE = "template.lock.json";
var TEMPLATE_PACK_FILE = "pack.json";
var TEMPLATE_ID_RE = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;
var TEMPLATE_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
var TEMPLATE_SHA_RE = /^[0-9a-f]{64}$/;
function failTemplate(code, message, details) {
  throw new GenError(code, message, details);
}
function templateRoot(work) {
  return __path.join(work, "templates");
}
function templateLockPath(work) {
  return __path.join(work, "template.lock.json");
}
function templateDir(work, id, version) {
  return __path.join(templateRoot(work), id, version);
}
function compareVersionText(a, b) {
  const pa = String(a).split(/[.-]/).map((s) => Number.parseInt(s, 10) || 0);
  const pb = String(b).split(/[.-]/).map((s) => Number.parseInt(s, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}
function canonicalPackPayload(meta) {
  // 签名载荷必须是稳定字符串：字段顺序固定、数组按原序、不含空白差异，
  // 否则「重新格式化 pack.json」就会让签名失效。
  return JSON.stringify({
    schema: meta.schema,
    id: meta.id,
    label: meta.label,
    version: meta.version,
    emitter: meta.emitter,
    supportedRange: meta.supportedRange,
    testedTargets: (meta.testedTargets || []).map((t) => ({
      mc: t.mc,
      loader: t.loader,
      loaderVersion: t.loaderVersion,
      plugin: t.plugin,
      pluginVersion: t.pluginVersion,
      gradle: t.gradle,
      java: t.java,
      mappings: t.mappings,
      status: t.status
    })),
    files: (meta.files || []).map((f) => ({ rel: f.rel, sha256: f.sha256, bytes: f.bytes }))
  });
}
function templatePackDigest(meta) {
  return sha256(Buffer.from(canonicalPackPayload(meta), "utf8"));
}
function signTemplatePayload(meta, privateKeyPem) {
  const key = (0, __crypto.createPrivateKey)(privateKeyPem);
  return (0, __crypto.sign)(null, Buffer.from(canonicalPackPayload(meta), "utf8"), key).toString("base64");
}
function verifyTemplateSignature(meta, publicKeys) {
  if (!meta.signature) return { ok: false, reason: "UNSIGNED", keyId: null };
  const keys = (publicKeys || []).filter(Boolean);
  if (keys.length === 0) {
    failTemplate("TEMPLATE_UNTRUSTED_KEY", "，没有配置可信公钥", { id: meta.id });
  }
  // signature 允许两种写法：裸 base64 字符串，或 { keyId, sig } 对象。
  const sigText =
    typeof meta.signature === "string"
      ? meta.signature
      : meta.signature && typeof meta.signature === "object"
        ? meta.signature.sig
        : "";
  if (typeof sigText !== "string" || sigText.trim() === "") {
    failTemplate("TEMPLATE_BAD_SIGNATURE", "，signature 里没有 sig 字符串", { id: meta.id });
  }
  const declaredKeyId =
    typeof meta.signature === "object" && meta.signature ? String(meta.signature.keyId || "") : "";
  const data = Buffer.from(canonicalPackPayload(meta), "utf8");
  const sig = Buffer.from(sigText, "base64");
  // 先试 pack.json 里声明的 keyId，再退回全部可信公钥。
  const ordered = declaredKeyId
    ? [...keys].sort((a, b) => {
        const ida = typeof a === "string" ? "inline" : a.id || "inline";
        const idb = typeof b === "string" ? "inline" : b.id || "inline";
        return (ida === declaredKeyId ? 0 : 1) - (idb === declaredKeyId ? 0 : 1);
      })
    : keys;
  for (const item of ordered) {
    const pem = typeof item === "string" ? item : item.pem;
    const keyId = typeof item === "string" ? "inline" : item.id || "inline";
    let key;
    try {
      key = (0, __crypto.createPublicKey)(pem);
    } catch {
      continue;
    }
    try {
      if ((0, __crypto.verify)(null, data, key, sig)) return { ok: true, reason: null, keyId };
    } catch {
      continue;
    }
  }
  failTemplate("TEMPLATE_BAD_SIGNATURE", "，没有任何可信公钥能验证该签名", { id: meta.id, version: meta.version });
}
function validateTemplatePack(meta) {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
    failTemplate("TEMPLATE_INVALID", "pack.json，不是一个对象");
  }
  if (meta.schema !== TEMPLATE_SCHEMA) {
    failTemplate("TEMPLATE_INVALID", `，schema 必须是 ${TEMPLATE_SCHEMA}，实际 ${String(meta.schema)}`);
  }
  if (!TEMPLATE_ID_RE.test(String(meta.id || ""))) {
    failTemplate("TEMPLATE_INVALID", `，模板 id 非法：${String(meta.id)}`);
  }
  if (!TEMPLATE_VERSION_RE.test(String(meta.version || ""))) {
    failTemplate("TEMPLATE_INVALID", `，版本号必须是 x.y.z：${String(meta.version)}`);
  }
  if (!TEMPLATE_ID_RE.test(String(meta.emitter || ""))) {
    failTemplate("TEMPLATE_INVALID", `，emitter id 非法：${String(meta.emitter)}`);
  }
  if (typeof meta.supportedRange !== "string" || meta.supportedRange.trim() === "") {
    failTemplate("TEMPLATE_INVALID", "，supportedRange 不能为空");
  }
  if (!Array.isArray(meta.testedTargets) || meta.testedTargets.length === 0) {
    failTemplate("TEMPLATE_INVALID", "，testedTargets 至少一条（在哪套组合上真跑通过）");
  }
  for (const t of meta.testedTargets) {
    if (!t || typeof t.mc !== "string" || typeof t.java !== "number") {
      failTemplate("TEMPLATE_INVALID", "，testedTargets 条目缺 mc/java");
    }
    if (t.status !== "passed" && t.status !== "failed") {
      failTemplate("TEMPLATE_INVALID", `，testedTargets.status 只能是 passed/failed：${String(t.status)}`);
    }
  }
  if (meta.signature !== void 0 && meta.signature !== null) {
    const s = meta.signature;
    const okString = typeof s === "string" && s.trim() !== "";
    const okObject = typeof s === "object" && typeof s.sig === "string" && s.sig.trim() !== "";
    if (!okString && !okObject) {
      failTemplate("TEMPLATE_INVALID", "，signature 必须是 base64 字符串或 { keyId, sig }");
    }
  }
  if (!Array.isArray(meta.files) || meta.files.length === 0) {
    failTemplate("TEMPLATE_INVALID", "，files 不能为空");
  }
  const seen = /* @__PURE__ */ new Set();
  for (const f of meta.files) {
    if (!f || typeof f.rel !== "string" || f.rel.trim() === "") {
      failTemplate("TEMPLATE_INVALID", "，files 条目缺 rel");
    }
    if (__path.isAbsolute(f.rel) || f.rel.split(/[\\/]/).includes("..")) {
      failTemplate("TEMPLATE_INVALID", `，files.rel 越界：${f.rel}`);
    }
    if (seen.has(f.rel)) failTemplate("TEMPLATE_INVALID", `，files.rel 重复：${f.rel}`);
    seen.add(f.rel);
    if (!TEMPLATE_SHA_RE.test(String(f.sha256 || ""))) {
      failTemplate("TEMPLATE_INVALID", `，files.sha256 必须是 64 位小写 hex：${f.rel}`);
    }
    if (!Number.isInteger(f.bytes) || f.bytes < 0) {
      failTemplate("TEMPLATE_INVALID", `，files.bytes 必须是非负整数：${f.rel}`);
    }
  }
  return meta;
}
async function readTemplateLock(work) {
  const p = templateLockPath(work);
  let raw;
  try {
    raw = JSON.parse(await (0, __fsp.readFile)(p, "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return { schema: TEMPLATE_SCHEMA, entries: [] };
    failTemplate("TEMPLATE_LOCK_CORRUPT", `，${TEMPLATE_LOCK_FILE} 不是合法 JSON：${err.message}`);
  }
  if (!raw || raw.schema !== TEMPLATE_SCHEMA || !Array.isArray(raw.entries)) {
    failTemplate("TEMPLATE_LOCK_CORRUPT", `，${TEMPLATE_LOCK_FILE} 结构不符（schema=${String(raw && raw.schema)}）`);
  }
  for (const e of raw.entries) {
    if (!e || typeof e.id !== "string" || typeof e.version !== "string" || typeof e.digest !== "string") {
      failTemplate("TEMPLATE_LOCK_CORRUPT", `，${TEMPLATE_LOCK_FILE} 有条目缺 id/version/digest`);
    }
  }
  return { schema: TEMPLATE_SCHEMA, entries: raw.entries };
}
async function writeTemplateLock(work, lock) {
  const p = templateLockPath(work);
  const tmp = `${p}.tmp-${process.pid}`;
  await (0, __fsp.mkdir)(__path.dirname(p), { recursive: true });
  await (0, __fsp.writeFile)(tmp, `${JSON.stringify(lock, null, 2)}
`, "utf8");
  await (0, __fsp.rename)(tmp, p);
}
async function installTemplate(work, srcDir, opts = {}) {
  const src = await createJail(srcDir);
  const packAbs = __path.join(src.root, TEMPLATE_PACK_FILE);
  let raw;
  try {
    raw = JSON.parse(await (0, __fsp.readFile)(packAbs, "utf8"));
  } catch (err) {
    failTemplate("TEMPLATE_INVALID", `，读不到 ${TEMPLATE_PACK_FILE}：${err.message}`);
  }
  const meta = validateTemplatePack(raw);
  let totalBytes = 0;
  for (const f of meta.files) {
    const abs = await src.resolve(f.rel);
    const buf = await (0, __fsp.readFile)(abs);
    if (buf.length !== f.bytes) {
      failTemplate("TEMPLATE_HASH_MISMATCH", `，${f.rel} 长度 ${buf.length} ≠ 清单 ${f.bytes}`);
    }
    const got = sha256(buf);
    if (got !== f.sha256) {
      failTemplate("TEMPLATE_HASH_MISMATCH", `，${f.rel} 哈希不符：${got}`);
    }
    totalBytes += buf.length;
  }
  let verified = false;
  let keyId = null;
  if (meta.signature) {
    const v = verifyTemplateSignature(meta, opts.publicKeys);
    verified = true;
    keyId = v.keyId;
  } else if (!opts.allowUnsigned) {
    failTemplate("TEMPLATE_UNSIGNED", `，${meta.id}@${meta.version} 没有签名，且未允许未签名模板`);
  }
  const destRoot = await createJail(templateRoot(work));
  const stagingName = __path.posix.join(meta.id, `.staging-${process.pid}-${Date.now()}`);
  const stagingAbs = await destRoot.resolve(stagingName);
  await (0, __fsp.mkdir)(stagingAbs, { recursive: true });
  try {
    for (const f of meta.files) {
      const from = await src.resolve(f.rel);
      const to = __path.join(stagingAbs, ...f.rel.replace(/\\/g, "/").split("/"));
      await (0, __fsp.mkdir)(__path.dirname(to), { recursive: true });
      await (0, __fsp.copyFile)(from, to);
    }
    await (0, __fsp.writeFile)(__path.join(stagingAbs, TEMPLATE_PACK_FILE), `${JSON.stringify(meta, null, 2)}
`, "utf8");
    const finalAbs = await destRoot.resolve(__path.posix.join(meta.id, meta.version));
    await (0, __fsp.rm)(finalAbs, { recursive: true, force: true });
    await (0, __fsp.rename)(stagingAbs, finalAbs);
  } catch (err) {
    await (0, __fsp.rm)(stagingAbs, { recursive: true, force: true }).catch(() => {
    });
    throw err;
  }
  const digest = templatePackDigest(meta);
  const entry = {
    id: meta.id,
    version: meta.version,
    digest,
    source: typeof opts.source === "string" ? opts.source : null,
    verified,
    keyId,
    files: meta.files.length,
    bytes: totalBytes,
    installedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const lock = await readTemplateLock(work);
  lock.entries = lock.entries.filter((e) => !(e.id === entry.id && e.version === entry.version));
  lock.entries.push(entry);
  await writeTemplateLock(work, lock);
  return entry;
}
async function listInstalledTemplates(work) {
  const lock = await readTemplateLock(work);
  const out = [];
  for (const entry of lock.entries) {
    const item = { ...entry, ok: false, reason: null, error: null, meta: null };
    try {
      const dir = templateDir(work, entry.id, entry.version);
      let raw;
      try {
        raw = JSON.parse(await (0, __fsp.readFile)(__path.join(dir, TEMPLATE_PACK_FILE), "utf8"));
      } catch (err) {
        item.reason = err.code === "ENOENT" ? "TEMPLATE_MISSING" : "TEMPLATE_INVALID";
        item.error = err.message;
        out.push(item);
        continue;
      }
      const meta = validateTemplatePack(raw);
      const digest = templatePackDigest(meta);
      if (digest !== entry.digest) {
        item.reason = "TEMPLATE_TAMPERED";
        item.error = `，pack.json 摘要 ${digest} ≠ 锁内 ${entry.digest}`;
        out.push(item);
        continue;
      }
      item.ok = true;
      item.meta = meta;
    } catch (err) {
      item.reason = err.code || "TEMPLATE_INVALID";
      item.error = err.message;
    }
    out.push(item);
  }
  return out;
}
async function templateLockSummary(work) {
  const items = await listInstalledTemplates(work);
  return {
    total: items.length,
    ok: items.filter((i) => i.ok).length,
    damaged: items.filter((i) => !i.ok).length,
    items: items.map((i) => ({
      id: i.id,
      version: i.version,
      ok: i.ok,
      reason: i.reason,
      verified: i.verified,
      files: i.files,
      bytes: i.bytes,
      installedAt: i.installedAt
    }))
  };
}
async function loadInstalledTemplate(work, id, version) {
  if (!TEMPLATE_ID_RE.test(String(id || ""))) {
    failTemplate("TEMPLATE_INVALID", `，模板 id 非法：${String(id)}`);
  }
  const items = await listInstalledTemplates(work);
  const candidates = items.filter((i) => i.id === id && (version ? i.version === version : true));
  if (candidates.length === 0) {
    failTemplate("TEMPLATE_MISSING", `，未安装模板 ${id}${version ? `@${version}` : ""}`);
  }
  const usable = candidates.filter((i) => i.ok);
  if (usable.length === 0) {
    failTemplate(candidates[0].reason || "TEMPLATE_TAMPERED", `，模板 ${id} 已损坏：${candidates[0].error || ""}`);
  }
  usable.sort((a, b) => compareVersionText(b.version, a.version));
  const pick = usable[0];
  return {
    id: pick.id,
    version: pick.version,
    dir: templateDir(work, pick.id, pick.version),
    meta: pick.meta,
    entry: pick
  };
}
async function uninstallTemplate(work, id, version) {
  if (!TEMPLATE_ID_RE.test(String(id || ""))) {
    failTemplate("TEMPLATE_INVALID", `，模板 id 非法：${String(id)}`);
  }
  const lock = await readTemplateLock(work);
  const hit = lock.entries.filter((e) => e.id === id && (version ? e.version === version : true));
  if (hit.length === 0) return 0;
  const root = await createJail(templateRoot(work));
  for (const e of hit) {
    const abs = await root.resolve(__path.posix.join(e.id, e.version));
    await (0, __fsp.rm)(abs, { recursive: true, force: true });
  }
  lock.entries = lock.entries.filter((e) => !hit.includes(e));
  await writeTemplateLock(work, lock);
  return hit.length;
}
async function assertTemplateTrusted(work, id, version) {
  const loaded = await loadInstalledTemplate(work, id, version);
  if (!loaded.entry.verified) {
    failTemplate("TEMPLATE_UNTRUSTED", `，模板 ${id}@${loaded.version} 未经签名校验，拒绝用于生成`);
  }
  return loaded;
}

// packages/core/src/template-emitter.ts
// 模板包 → Emitter 的桥：模板作者只要交出「文件 + 占位符」，就能顶上一整块生成逻辑。
// 契约边界：模板文件只能是 owned / seed，merge 需要区域快照（那是生成器的内部能力），
// 模板作者手写 merge 只会制造冲突，这里直接拒绝。
var TEMPLATE_VAR_RE = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;
var TEMPLATE_BINARY_EXT = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".ogg", ".nbt", ".bin", ".zip", ".jar"]);
function templateVars(spec) {
  var s = spec && typeof spec === "object" ? spec : {};
  var t = s.target && typeof s.target === "object" ? s.target : {};
  var meta = s.meta && typeof s.meta === "object" ? s.meta : {};
  return {
    modId: String(s.modId ?? meta.modId ?? ""),
    modName: String(s.modName ?? s.name ?? meta.name ?? s.modId ?? meta.modId ?? ""),
    mc: String(t.mc ?? s.mc ?? ""),
    javaPackage: String(s.javaPackage ?? meta.javaPackage ?? ""),
    loader: String(t.loader ?? s.loader ?? "fabric"),
    loaderVersion: String(t.loaderVersion ?? s.loaderVersion ?? ""),
    pluginVersion: String(t.pluginVersion ?? s.pluginVersion ?? ""),
    javaMajor: String(t.javaMajor ?? t.java ?? s.javaMajor ?? 21),
    gradle: String(t.gradle ?? s.gradle ?? EMITTER_GRADLE_DEFAULT),
    mappings: String(t.mappings ?? s.mappings ?? "mojang"),
    targetId: String(s.targetId ?? `${String(t.loader ?? s.loader ?? "fabric")}-${String(t.mc ?? s.mc ?? "")}`)
  };
}
function renderTemplateText(text, vars) {
  return String(text).replace(TEMPLATE_VAR_RE, (m, key) => Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : m);
}
function templatePolicyOf(file, rel) {
  var p = file && typeof file.policy === "string" ? file.policy : "owned";
  if (!EMITTER_POLICY_SET.has(p)) {
    failEmitter("EMITTER_INVALID", `模板 ${rel} 的 policy 非法：${p}`);
  }
  if (p === "merge") {
    failEmitter("EMITTER_INVALID", `模板 ${rel} 声明为 merge，但模板包不支持区域快照，请改用 seed`);
  }
  return p;
}
async function entriesFromTemplatePack(loaded, spec) {
  var vars = templateVars(spec);
  var jail = await createJail(loaded.dir);
  var entries = [];
  for (const f of loaded.meta.files) {
    var abs = await jail.resolve(f.rel);
    var buf = await (0, __fsp.readFile)(abs);
    var ext = __path.extname(f.rel).toLowerCase();
    entries.push({
      rel: f.rel,
      policy: templatePolicyOf(f, f.rel),
      owner: `template:${loaded.id}@${loaded.version}`,
      content: TEMPLATE_BINARY_EXT.has(ext) ? new Uint8Array(buf) : renderTemplateText(buf.toString("utf8"), vars)
    });
  }
  return validateEmitEntries(entries, `模板 ${loaded.id}@${loaded.version}`);
}
function emitterFromTemplate(loaded) {
  return defineEmitter({
    id: `template-${loaded.id}`,
    label: `${loaded.meta.label}（模板包）`,
    version: 1,
    supportedRange: loaded.meta.supportedRange,
    testedTargets: loaded.meta.testedTargets,
    emit(ctx) {
      var spec = ctx && ctx.spec ? ctx.spec : ctx;
      var vars = templateVars(spec);
      var out = [];
      for (const f of loaded.meta.files) {
        var abs = __path.join(loaded.dir, ...f.rel.replace(/\\/g, "/").split("/"));
        var buf = (0, __fs.readFileSync)(abs);
        var ext = __path.extname(f.rel).toLowerCase();
        out.push({
          rel: f.rel,
          policy: templatePolicyOf(f, f.rel),
          owner: `template:${loaded.id}@${loaded.version}`,
          content: TEMPLATE_BINARY_EXT.has(ext) ? new Uint8Array(buf) : renderTemplateText(buf.toString("utf8"), vars)
        });
      }
      return out;
    }
  });
}
async function emitFromInstalledTemplate(work, id, spec, version) {
  var loaded = await assertTemplateTrusted(work, id, version);
  return { loaded, entries: await entriesFromTemplatePack(loaded, spec) };
}
async function registerTemplateEmitter(work, id, opts = {}) {
  var loaded = opts.requireSignature === false ? await loadInstalledTemplate(work, id) : await assertTemplateTrusted(work, id);
  var emitter = emitterFromTemplate(loaded);
  if (EMITTERS.has(emitter.id)) {
    if (!opts.replace) failEmitter("EMITTER_EXISTS", `emitter ${emitter.id} 已经注册过了`);
    EMITTERS.delete(emitter.id);
  }
  registerEmitter(emitter);
  return emitter;
}

// packages/core/src/templates/index.ts
function render(text, vars) {
  return text.replace(
    /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g,
    (_, key) => key in vars ? String(vars[key]) : `{{${key}}}`
  );
}
function pascal(name) {
  return name.split(/[_\-\s]+/).filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join("");
}
function packagePath(javaPackage) {
  return javaPackage.split(".").join("/");
}
// Fabric API 与 Minecraft 版本强绑定（形如 0.141.7+1.21.11），无法跨版本复用。
// 只登记实测过的组合：没登记的版本不生成依赖，避免解析到不存在的坐标把构建搞崩。
const FABRIC_API_VERSIONS = {
  "1.21.11": "0.141.7+1.21.11"
};
function fabricApiVersionFor(mc) {
  return FABRIC_API_VERSIONS[mc] ?? null;
}
function scaffoldVars(spec) {
  return {
    modId: spec.modId,
    modName: spec.modName,
    version: spec.version,
    javaPackage: spec.javaPackage,
    javaPath: packagePath(spec.javaPackage),
    modClass: `${pascal(spec.modId)}Mod`,
    mc: spec.mc,
    loaderVersion: spec.loaderVersion,
    pluginVersion: spec.pluginVersion,
    javaMajor: spec.javaMajor,
    hasMobs: Boolean(spec.hasMobs),
    hasDragons: Boolean(spec.hasDragons),
    fabricApiVersion: fabricApiVersionFor(spec.mc) ?? ""
  };
}
function regionDoc(regions, prefix = "//") {
  const blocks = Object.entries(regions).map(
    ([id, body]) => `${prefix} @gen:start ${id}
${body}
${prefix} @gen:end ${id}`
  );
  return `${blocks.join("\n\n")}
`;
}

// packages/core/src/templates/fabric26.ts
function regionBlock(id, body, indent = "") {
  const lines = body === "" ? [] : body.split("\n").map((l) => l ? indent + l : l);
  const head = `${indent}// @gen:start ${id}`;
  const tail = `${indent}// @gen:end ${id}`;
  return [head, ...lines, tail].join("\n");
}
function fabric26Files(spec) {
  const v = scaffoldVars(spec);
  const r = (s) => render(s, v);
  const propertiesRegions = {
    modwork: [
      `minecraft_version={{mc}}`,
      `loader_version={{loaderVersion}}`,
      `mod_version={{version}}`,
      `maven_group={{javaPackage}}`,
      `archives_base_name={{modId}}`,
      `java_version={{javaMajor}}`,
      // 物品注册要用 Fabric API 的注册扩展（见 build.gradle.kts 里的注释），
      // 版本与 MC 强绑定，只对登记过的组合生成
      ...(v.fabricApiVersion ? [`fabric_api_version=${v.fabricApiVersion}`] : []),
      // 国内直连 maven.fabricmc.net 常年慢：Gradle 默认 30s 超时会把正常下载误判成失败（实测 12 分钟下不完 fabric-api）
      "systemProp.org.gradle.internal.http.connectionTimeout=120000",
      "systemProp.org.gradle.internal.http.socketTimeout=300000",
      "systemProp.org.gradle.internal.repository.max.tentatives=5"
    ].join("\n"),
    user: [
      "org.gradle.jvmargs=-Xmx3G",
      "org.gradle.parallel=true",
      "org.gradle.caching=true",
      "# Loom \u4E0E configuration cache \u81F3\u4ECA\u4E0D\u7A33\uFF0C\u9ED8\u8BA4\u5173\u95ED",
      "org.gradle.configuration-cache=false"
    ].join("\n")
  };
  return [
    {
      rel: "settings.gradle.kts",
      policy: "owned",
      owner: "scaffold",
      content: r(`pluginManagement {
    repositories {
        maven("https://maven.fabricmc.net/") { name = "Fabric" }
        mavenCentral()
        gradlePluginPortal()
    }
}

plugins {
    // \u76EE\u6807\u7248\u672C\u8981\u6C42\u7684 JDK \u672C\u673A\u6CA1\u6709\u65F6\uFF0C\u7531 Gradle \u81EA\u52A8\u4E0B\u8F7D\u5BF9\u5E94 toolchain
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

rootProject.name = "{{modId}}"
`)
    },
    {
      rel: "gradle.properties",
      policy: "merge",
      owner: "scaffold",
      regions: {
        modwork: r(propertiesRegions.modwork),
        user: propertiesRegions.user
      },
      content: regionDoc(
        { modwork: r(propertiesRegions.modwork), user: propertiesRegions.user },
        "#"
      )
    },
    ...(() => {
      const pluginsRegion = r('id("fabric-loom") version "{{pluginVersion}}"');
      const modworkRegion = r(
        [
          "java {",
          "    toolchain {",
          "        languageVersion = JavaLanguageVersion.of({{javaMajor}})",
          "    }",
          "}",
          "",
          "repositories {",
          "    mavenCentral()",
          '    maven("https://maven.fabricmc.net/") { name = "Fabric" }',
          "}",
          "",
          "// \u7248\u672C\u7EDF\u4E00\u7531 gradle.properties \u63D0\u4F9B\uFF0C\u65B9\u4FBF\u5207\u6362\u76EE\u6807",
          'val mcVersion = project.property("minecraft_version") as String',
          'val loaderVersion = project.property("loader_version") as String',
          ...(v.fabricApiVersion
            ? ['val fabricApiVersion = project.property("fabric_api_version") as String']
            : []),
          "",
          "dependencies {",
          '    minecraft("com.mojang:minecraft:$mcVersion")',
          "    // 26.x \u8D77 Yarn \u4E0D\u518D\u8DDF\u8FDB\uFF0C\u7EDF\u4E00\u7528 Mojang \u5B98\u65B9\u6620\u5C04",
          "    mappings(loom.officialMojangMappings())",
          '    modImplementation("net.fabricmc:fabric-loader:$loaderVersion")',
          ...(v.fabricApiVersion
            ? [
                "    // 1.21.2 \u8D77 Item/Block \u6784\u9020\u51FD\u6570\u4F1A\u5411\u5DF2\u51BB\u7ED3\u7684\u539F\u7248\u6CE8\u518C\u8868\u63D2\u5165 intrusive holder\uFF0C",
                "    // \u53EA\u6709 loader \u65F6\u5FC5\u7136\u629B IllegalStateException\uFF0C\u7269\u54C1/\u65B9\u5757\u6CE8\u518C\u4E0D\u8FDB\u53BB",
                '    modImplementation("net.fabricmc.fabric-api:fabric-api:$fabricApiVersion")'
              ]
            : []),
          "}",
          "",
          "// \u9996\u6B21\u8BD5\u73A9\u9700\u8981\u4E0B\u8F7D Minecraft \u8D44\u6E90\uFF0C\u9650\u5236\u5E76\u53D1\uFF0C\u907F\u514D\u4EE3\u7406\u6392\u961F",
          'tasks.withType<net.fabricmc.loom.task.DownloadAssetsTask>().configureEach {',
          "    downloadThreads.set(8)",
          "}",
          "",
          "// \u2500\u2500 \u673A\u5668\u53EF\u8BFB\u7684\u4EA7\u7269\u4FE1\u606F \u2500\u2500",
          "// \u5DE5\u4F5C\u53F0\u9760\u8FD9\u4E2A\u6587\u4EF6\u5B9A\u4F4D\u6B63\u5F0F\u4EA7\u7269\uFF1A\u4E0D\u89E3\u6790\u65E5\u5FD7\u3001\u4E0D\u770B\u6587\u4EF6\u65F6\u95F4\u3002",
          'tasks.register("modworkArtifact") {',
          '    group = "modwork"',
          '    description = "\u8F93\u51FA\u673A\u5668\u53EF\u8BFB\u7684\u4EA7\u7269\u4FE1\u606F"',
          "    // UP-TO-DATE \u65F6\u4E5F\u5FC5\u987B\u91CD\u8DD1\uFF0C\u5426\u5219 artifact.json \u4F1A\u8FC7\u671F",
          "    outputs.upToDateWhen { false }",
          "    doLast {",
          '        val modId = project.property("archives_base_name") as String',
          '        val modVersion = project.property("mod_version") as String',
          '        val jar = tasks.named<net.fabricmc.loom.task.RemapJarTask>("remapJar")',
          "            .flatMap { it.archiveFile }.get().asFile",
          '        val outDir = layout.buildDirectory.dir("modwork").get().asFile',
          "        outDir.mkdirs()",
          "        val rel = jar.relativeTo(projectDir).invariantSeparatorsPath",
          '        File(outDir, "artifact.json").writeText(',
          '            """{"task":"remapJar","path":"$rel","modId":"$modId","version":"$modVersion"}"""',
          "        )",
          "    }",
          "}",
          "",
          'tasks.named("build") { finalizedBy("modworkArtifact") }'
        ].join("\n")
      );
      return [
        {
          rel: "build.gradle.kts",
          policy: "merge",
          owner: "scaffold",
          regions: { plugins: pluginsRegion, modwork: modworkRegion },
          // 为什么不做成 gradle/modwork.gradle.kts + apply(from=) 的三文件拆法：
          // Kotlin DSL 的 apply(from=) 脚本拿不到插件生成的类型安全访问器，
          // java {} / minecraft() / loom 在那边全部解析不了，实测直接编译失败。
          // 单文件 + 区域合并同样能保护用户改动，且不会引入这个缺陷。
          content: [
            "plugins {",
            regionBlock("plugins", pluginsRegion, "    "),
            "}",
            "",
            regionBlock("modwork", modworkRegion),
            "",
            "// \u2500\u2500 \u4EE5\u4E0B\u5F52\u4F60\uFF0C\u751F\u6210\u5668\u4E0D\u4F1A\u78B0 \u2500\u2500",
            "// \u52A0\u4F9D\u8D56\u793A\u4F8B\uFF1A",
            "// dependencies {",
            '//     modImplementation("net.fabricmc.fabric-api:fabric-api:0.92.0+1.21")',
            "// }",
            ""
          ].join("\n")
        }
      ];
    })(),
    {
      rel: "src/main/resources/fabric.mod.json",
      policy: "owned",
      owner: "scaffold",
      content: JSON.stringify({
        schemaVersion: 1, id: v.modId, version: v.version, name: v.modName,
        description: spec.description ?? "",
        authors: String(spec.author ?? "").split(/[,，]/).map(s => s.trim()).filter(Boolean),
        ...(spec.license?.trim() ? { license: spec.license.trim() } : {}),
        environment: "*",
        entrypoints: {
          main: [v.javaPackage + "." + v.modClass,
            ...["ModItems", "ModBlocks", "ModItemGroups", ...(v.hasMobs ? ["ModEntities"] : []), ...(v.hasDragons ? ["DragonRegistry"] : [])]
              .map(name => v.javaPackage + ".registry." + name + "::init")],
          ...(v.hasMobs || v.hasDragons ? { client: [
            ...(v.hasMobs ? [v.javaPackage + ".client.ModEntitiesClient"] : []),
            ...(v.hasDragons ? [v.javaPackage + ".client.SkyDragonClient"] : [])
          ] } : {})
        },
        depends: {
          fabricloader: ">=" + v.loaderVersion, minecraft: v.mc, java: ">=" + v.javaMajor,
          ...(v.fabricApiVersion ? { "fabric-api": "*" } : {})
        }
      }, null, 2) + "\n"
    },
    {
      rel: "src/main/java/{{javaPath}}/{{modClass}}.java".replace("{{javaPath}}", String(v.javaPath)).replace("{{modClass}}", String(v.modClass)),
      policy: "seed",
      owner: "scaffold",
      content: r(`package {{javaPackage}};

import net.fabricmc.api.ModInitializer;

/**
 * \u6A21\u7EC4\u5165\u53E3\u3002\u8FD9\u4E2A\u6587\u4EF6\u751F\u6210\u4E4B\u540E\u5F52\u4F60\uFF0C\u5DE5\u4F5C\u53F0\u4E0D\u4F1A\u518D\u52A8\u5B83\u3002
 */
public final class {{modClass}} implements ModInitializer {

    public static final String MOD_ID = "{{modId}}";

    @Override
    public void onInitialize() {
        // \u5728\u8FD9\u91CC\u521D\u59CB\u5316\u5185\u5BB9\uFF1B\u6CE8\u518C\u4EE3\u7801\u5EFA\u8BAE\u653E\u5230 registry \u5305\u4E0B
    }
}
`)
    },
    {
      rel: `src/main/java/${v.javaPath}/registry/ModItems.java`,
      policy: "merge",
      owner: "scaffold",
      regions: { "items-imports": "", items: "" },
      content: r(`package {{javaPackage}}.registry;

// @gen:start items-imports
// @gen:end items-imports

/**
 * \u7269\u54C1\u6CE8\u518C\u8868\u3002\u6807\u8BB0\u533A\u57DF\u7531\u5DE5\u4F5C\u53F0\u751F\u6210\uFF0C\u533A\u57DF\u5916\u968F\u4FBF\u5199\u3002
 *
 * fabric.mod.json \u7528 \`\u7C7B\u540D::init\` \u7684\u5F62\u5F0F\u628A\u5B83\u767B\u8BB0\u6210\u5165\u53E3\u70B9\uFF1AFabric \u76F4\u63A5\u8C03\u9759\u6001\u65B9\u6CD5\uFF0C
 * \u4E0D\u53CD\u5C04\u5B9E\u4F8B\u5316\uFF0C\u6240\u4EE5\u79C1\u6709\u6784\u9020\u4E0D\u5F71\u54CD\uFF08\u7528\u7C7B\u540D\u5F53\u5165\u53E3\u65F6\u5FC5\u987B\u6709 public \u65E0\u53C2\u6784\u9020\uFF09\u3002
 * \u9759\u6001\u5B57\u6BB5\u5728\u7C7B\u52A0\u8F7D\u65F6\u5DF2\u5B8C\u6210\u6CE8\u518C\uFF0Cinit \u91CC\u4E0D\u9700\u8981\u505A\u4E8B\u3002
 *
 * import \u4E0E register \u8F85\u52A9\u65B9\u6CD5\u4E5F\u5728\u533A\u57DF\u91CC\uFF1A\u5B83\u4EEC\u8DDF\u7740 MC \u7248\u672C\u53D8\uFF08\u4F8B\u5982 1.21.2 \u7ED9
 * Item.Properties \u52A0\u4E86 id\uFF09\uFF0C\u653E\u5728\u533A\u57DF\u5916\u7684\u8BDD\u8001\u5DE5\u7A0B\u6C38\u8FDC\u5408\u4E0D\u4E0A\u65B0\u751F\u6210\u7684\u6CE8\u518C\u884C\u3002
 */
public final class ModItems {

    private ModItems() {
    }

    /** \u5165\u53E3\u65B9\u6CD5\uFF08fabric.mod.json \u5199 ModItems::init\uFF09\u3002 */
    public static void init() {
    }

    // @gen:start items
    // @gen:end items
}
`)
    },
    {
      rel: `src/main/java/${v.javaPath}/registry/ModBlocks.java`,
      policy: "merge",
      owner: "scaffold",
      regions: { "blocks-imports": "", blocks: "" },
      content: r(`package {{javaPackage}}.registry;

// @gen:start blocks-imports
// @gen:end blocks-imports

/**
 * \u65B9\u5757\u6CE8\u518C\u8868\u3002\u65B9\u5757\u548C\u5B83\u7684\u65B9\u5757\u7269\u54C1\u5FC5\u987B\u6210\u5BF9\u6CE8\u518C\uFF0C
 * \u5C11\u4E86\u540E\u8005\u65B9\u5757\u5728\u7269\u54C1\u680F\u91CC\u5C31\u4E0D\u5B58\u5728\u3002\u6807\u8BB0\u533A\u57DF\u7531\u5DE5\u4F5C\u53F0\u751F\u6210\u3002
 *
 * \u5165\u53E3\u5F62\u5F0F\u4E0E import \u7B56\u7565\u540C ModItems\u3002
 */
public final class ModBlocks {

    private ModBlocks() {
    }

    /** \u5165\u53E3\u65B9\u6CD5\uFF08fabric.mod.json \u5199 ModBlocks::init\uFF09\u3002 */
    public static void init() {
    }

    // @gen:start blocks
    // @gen:end blocks
}
`)
    },
    {
      rel: `src/main/java/${v.javaPath}/registry/ModItemGroups.java`,
      policy: "merge",
      owner: "scaffold",
      regions: { icon: "", entries: "" },
      content: r(`package {{javaPackage}}.registry;

import net.fabricmc.fabric.api.itemgroup.v1.FabricItemGroup;
import net.fabricmc.fabric.api.itemgroup.v1.ItemGroupEvents;
import net.minecraft.core.Registry;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.ItemStack;

/**
 * \u521B\u9020\u6A21\u5F0F\u7269\u54C1\u680F\u91CC\u81EA\u5DF1\u7684\u9875\u7B7E\u3002
 *
 * \u4E0D\u80FD\u76F4\u63A5 Registry.register \u4E00\u4E2A\u539F\u7248 CreativeModeTab\uFF1A\u5165\u53E3\u70B9\u88AB\u8C03\u7528\u65F6
 * \u539F\u7248\u6CE8\u518C\u8868\u5DF2\u7ECF freeze\uFF0C\u4F1A\u629B "Registry is already frozen"\u3002
 * Fabric API \u7684 FabricItemGroup \u8D70\u7684\u662F\u5B83\u81EA\u5DF1\u7684\u5EF6\u8FDF\u6CE8\u518C\u901A\u9053\uFF0C
 * \u6240\u4EE5\u8FD9\u4E2A\u9875\u7B7E\u80FD\u5728 onInitialize \u91CC\u5B89\u5168\u5EFA\u51FA\u6765\u3002
 *
 * ItemGroupEvents.modifyEntriesEvent \u8981\u7684\u662F ResourceKey \u800C\u4E0D\u662F\u9875\u7B7E\u5B9E\u4F8B\uFF0C
 * \u6240\u4EE5\u5148\u628A key \u63D0\u51FA\u6765\u5355\u72EC\u5B58\u4E00\u4EFD\u3002
 *
 * \u5165\u53E3\u5F62\u5F0F\u4E0E ModItems \u76F8\u540C\uFF1Afabric.mod.json \u5199 ModItemGroups::init\uFF0C
 * Fabric \u76F4\u63A5\u8C03\u9759\u6001\u65B9\u6CD5\uFF0C\u4E0D\u53CD\u5C04\u5B9E\u4F8B\u5316\u3002\u5199\u6210 implements ModInitializer
 * \u53CD\u800C\u4F1A\u62A5 "Could not find ...::init"\u3002
 *
 * icon \u4E0E entries \u4E24\u4E2A\u533A\u57DF\u7531\u5DE5\u4F5C\u53F0\u751F\u6210\uFF0C\u533A\u57DF\u5916\u968F\u4FBF\u5199\u3002
 */
public final class ModItemGroups {

    public static final ResourceKey<CreativeModeTab> MAIN_KEY = ResourceKey.create(
        Registries.CREATIVE_MODE_TAB,
        Identifier.fromNamespaceAndPath("{{modId}}", "main")
    );

    public static final CreativeModeTab MAIN = Registry.register(
        BuiltInRegistries.CREATIVE_MODE_TAB,
        MAIN_KEY,
        FabricItemGroup.builder()
            // @gen:start icon
            // @gen:end icon
            .title(Component.translatable("itemGroup.{{modId}}.main"))
            .build()
    );

    private ModItemGroups() {
    }

    /** \u5165\u53E3\u65B9\u6CD5\uFF08fabric.mod.json \u5199 ModItemGroups::init\uFF09\u3002 */
    public static void init() {
        ItemGroupEvents.modifyEntriesEvent(MAIN_KEY).register(entries -> {
            // @gen:start entries
            // @gen:end entries
        });
    }
}
`)
    },
    {
      rel: ".gitignore",
      policy: "seed",
      owner: "scaffold",
      content: `# Gradle
.gradle/
build/

# \u5DE5\u4F5C\u53F0\u72B6\u6001
.modwork/

# IDE
.idea/
*.iml
.vscode/
`
    }
  ];
}

// packages/core/src/scaffold.ts
function planEntriesFor(spec) {
  const files = spec.loader === "fabric" ? fabric26Files(spec) : [];
  return files.map((f) => ({
    rel: f.rel,
    policy: f.policy,
    owner: f.owner,
    content: f.content,
    regions: f.regions
  }));
}
function mergeEntries(base, extra) {
  const map = new Map(base.map((e) => [e.rel, { ...e }]));
  for (const e of extra) {
    const prev = map.get(e.rel);
    if (!prev) {
      map.set(e.rel, { ...e });
      continue;
    }
    map.set(e.rel, {
      ...prev,
      ...e,
      // 模板给的是空区域，内容生成器给的是真实内容；后者优先
      regions: { ...prev.regions ?? {}, ...e.regions ?? {} },
      content: e.content ?? prev.content
    });
  }
  return [...map.values()];
}
// 目标标识只在这里拼：清单、base、备份、事务 meta 全靠它对齐，别处不要自己拼字符串
function targetIdFor(spec) {
  const loader = spec.loader === "fabric" ? "fabric" : "neoforge";
  return `${loader}-${spec.mc}`;
}
async function scaffold(opts) {
  if (opts.spec.loader !== "fabric") {
    return { committed: false, outcomes: [], conflicts: [], plan: [], manifestChanged: false,
      diagnostics: [{ level: "error", code: "TARGET_TEMPLATE", message: "当前 Java 生成模板仅支持 Fabric，工程已保留原目标。" }] };
  }
  const base = planEntriesFor(opts.spec);
  const content = opts.content ? emitContent({
    modId: opts.spec.modId,
    modName: opts.spec.modName,
    mc: opts.spec.mc,
    javaPackage: opts.spec.javaPackage,
    ...opts.content
  }) : { entries: [], diagnostics: [] };
  if (content.diagnostics.some(d => d.level === "error")) {
    return { committed: false, outcomes: [], conflicts: [], diagnostics: content.diagnostics, plan: [], manifestChanged: false };
  }
  const result = await runGenerate({
    root: opts.root,
    targetId: targetIdFor(opts.spec),
    entries: mergeEntries(base, content.entries),
    now: opts.now,
    txid: opts.txid,
    dryRun: opts.dryRun
  });
  result.diagnostics.push(...content.diagnostics);
  return result;
}

// packages/core/src/jdk.ts
function majorOf(version) {
  const parts = version.split(/[._+-]/).filter(Boolean);
  if (parts[0] === "1" && parts.length > 1) return Number(parts[1]) || 0;
  return Number(parts[0]) || 0;
}
function parseReleaseFile(text) {
  const m = /JAVA_VERSION\s*=\s*"([^"]+)"/.exec(text);
  return m ? m[1] : null;
}
async function readJdk(home, source) {
  const release = await readTextOrNull(__path.join(home, "release"));
  let version = release ? parseReleaseFile(release) : null;
  if (version === null) {
    const exe = process.platform === "win32" ? "java.exe" : "java";
    if (!await pathExists(__path.join(home, "bin", exe))) return null;
    return null;
  }
  const major = majorOf(version);
  if (major === 0) return null;
  return { home: __path.resolve(home), version, major, source };
}
function defaultScanRoots(env = process.env) {
  if (process.platform === "win32") {
    const pf = env["ProgramFiles"] ?? "C:\\Program Files";
    const local = env["LOCALAPPDATA"] ?? "";
    return [
      __path.join(pf, "Java"),
      __path.join(pf, "Eclipse Adoptium"),
      __path.join(pf, "Microsoft"),
      __path.join(pf, "Amazon Corretto"),
      __path.join(pf, "Zulu"),
      __path.join(pf, "BellSoft"),
      __path.join(pf, "RedHat"),
      local ? __path.join(local, "Programs", "Eclipse Adoptium") : "",
      env["USERPROFILE"] ? __path.join(env["USERPROFILE"], ".jdks") : ""
    ].filter(Boolean);
  }
  return ["/usr/lib/jvm", "/Library/Java/JavaVirtualMachines", "/opt/java"];
}
function homesFromPath(env = process.env) {
  const out = [];
  for (const entry of (env.PATH ?? env.Path ?? "").split(__path.delimiter)) {
    if (!entry) continue;
    if (__path.basename(entry).toLowerCase() !== "bin") continue;
    out.push(__path.dirname(entry));
  }
  return out;
}
async function detectJdks(opts = {}) {
  const env = opts.env ?? process.env;
  const found = /* @__PURE__ */ new Map();
  const remember = (c) => {
    if (!c) return;
    const key = c.home.toLowerCase();
    const prev = found.get(key);
    if (!prev || c.major > prev.major) found.set(key, c);
  };
  if (env.JAVA_HOME) remember(await readJdk(env.JAVA_HOME, "JAVA_HOME"));
  for (const h of opts.extraHomes ?? []) remember(await readJdk(h, "\u624B\u52A8\u6307\u5B9A"));
  for (const h of homesFromPath(env)) remember(await readJdk(h, "PATH"));
  const parents = [...opts.extraParents ?? [], ...defaultScanRoots(env)];
  for (const parent of parents) {
    let entries;
    try {
      entries = await (0, __fsp.readdir)(parent);
    } catch {
      continue;
    }
    for (const name of entries) {
      const home = __path.join(parent, name);
      remember(await readJdk(home, parent));
    }
  }
  return [...found.values()].sort((a, b) => b.major - a.major || a.home.localeCompare(b.home));
}
async function diagnoseJdks(opts = {}) {
  const env = opts.env ?? process.env;
  const found = await detectJdks(opts);
  const invalid = [];
  const seen = new Set(found.map((c) => c.home.toLowerCase()));
  const probes = [];
  if (env.JAVA_HOME) probes.push([env.JAVA_HOME, "JAVA_HOME"]);
  for (const h of opts.extraHomes ?? []) probes.push([h, "\u624B\u52A8\u6307\u5B9A"]);
  for (const h of homesFromPath(env)) probes.push([h, "PATH"]);
  for (const [home, source] of probes) {
    const abs = __path.resolve(home);
    if (seen.has(abs.toLowerCase())) continue;
    const stat = await __fsp.stat(abs).catch(() => null);
    if (!stat || !stat.isDirectory()) {
      invalid.push({ home: abs, source, reason: "\u8DEF\u5F84\u4E0D\u5B58\u5728\uFF08JAVA_HOME \u6216 PATH \u91CC\u7684\u6761\u76EE\u5DF2\u5931\u6548\uFF09" });
      continue;
    }
    const exe = process.platform === "win32" ? "java.exe" : "java";
    const hasBin = await pathExists(__path.join(abs, "bin", exe));
    invalid.push({
      home: abs,
      source,
      reason: hasBin
        ? "\u6709 bin/java \u4F46\u6CA1\u6709 release \u6587\u4EF6\uFF0C\u8BFB\u4E0D\u51FA\u7248\u672C\uFF08\u5E38\u89C1\u4E8E\u624B\u5DE5\u89E3\u538B\u7684 JDK\uFF09"
        : "\u4E0D\u662F JDK \u76EE\u5F55\uFF08\u7F3A bin/java\uFF09"
    });
  }
  return { found, invalid };
}
function pickJdk(candidates, requiredMajor) {
  const exact = candidates.filter((c) => c.major === requiredMajor);
  if (exact.length > 0) return exact[0];
  const higher = candidates.filter((c) => c.major > requiredMajor);
  return higher.length > 0 ? higher[higher.length - 1] : null;
}

// packages/core/src/jdk-dist.ts

// packages/core/src/unzip.ts
var SIG_EOCD = 101010256;
var SIG_CD = 33639248;
var SIG_LOCAL = 67324752;
function listZip(buf) {
  let eocd = -1;
  const stop = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= stop; i--) {
    if (buf.readUInt32LE(i) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("\u4E0D\u662F\u6709\u6548\u7684 zip\uFF1A\u627E\u4E0D\u5230\u4E2D\u592E\u76EE\u5F55\u7ED3\u5C3E");
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== SIG_CD) throw new Error(`\u4E2D\u592E\u76EE\u5F55\u9879 ${i} \u7B7E\u540D\u4E0D\u5339\u914D`);
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    entries.push({ name, method, compressedSize, size, localOffset, isDirectory: name.endsWith("/") });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function readEntry(buf, entry) {
  const p = entry.localOffset;
  if (buf.readUInt32LE(p) !== SIG_LOCAL) throw new Error(`\u672C\u5730\u5934\u7B7E\u540D\u4E0D\u5339\u914D\uFF1A${entry.name}`);
  const nameLen = buf.readUInt16LE(p + 26);
  const extraLen = buf.readUInt16LE(p + 28);
  const start = p + 30 + nameLen + extraLen;
  const data = buf.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return Buffer.from(data);
  if (entry.method === 8) return (0, __zlib.inflateRawSync)(data);
  throw new Error(`\u4E0D\u652F\u6301\u7684\u538B\u7F29\u65B9\u5F0F ${entry.method}\uFF1A${entry.name}`);
}
function safeRelPath(name) {
  const norm = name.replace(/\\/g, "/");
  if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) throw new Error(`\u62D2\u7EDD\u7EDD\u5BF9\u8DEF\u5F84\uFF1A${name}`);
  const segs = norm.split("/").filter((s) => s !== "" && s !== ".");
  if (segs.includes("..")) throw new Error(`\u62D2\u7EDD\u76EE\u5F55\u7A7F\u8D8A\uFF1A${name}`);
  return segs.join("/");
}
async function extractZip(buf, destDir, opts = {}) {
  const entries = listZip(buf);
  const files = [];
  let dirs = 0;
  for (const entry of entries) {
    let rel = safeRelPath(entry.name);
    if (opts.stripTopLevel) {
      const i = rel.indexOf("/");
      if (i < 0) continue;
      rel = rel.slice(i + 1);
      if (!rel) continue;
    }
    if (!rel) continue;
    const abs = __path.join(destDir, rel);
    if (entry.isDirectory) {
      await (0, __fsp.mkdir)(abs, { recursive: true });
      dirs++;
      continue;
    }
    await (0, __fsp.mkdir)(__path.dirname(abs), { recursive: true });
    await (0, __fsp.writeFile)(abs, readEntry(buf, entry));
    files.push(rel);
  }
  return { files, dirs };
}

// packages/core/src/jdk-dist.ts
function adoptiumUrl(major, os = process.platform, arch = process.arch) {
  const o = os === "win32" ? "windows" : os === "darwin" ? "mac" : "linux";
  const a = arch === "arm64" ? "aarch64" : "x64";
  return `https://api.adoptium.net/v3/binary/latest/${major}/ga/${o}/${a}/jdk/hotspot/normal/eclipse`;
}
function tunaDir(major, os = process.platform, arch = process.arch) {
  const o = os === "win32" ? "windows" : os === "darwin" ? "mac" : "linux";
  const a = arch === "arm64" ? "aarch64" : "x64";
  return `https://mirrors.tuna.tsinghua.edu.cn/Adoptium/${major}/jdk/${a}/${o}/`;
}
async function listTunaJdks(major, os, arch) {
  const dir2 = tunaDir(major, os, arch);
  const res = await fetch(dir2, { signal: AbortSignal.timeout(15e3) });
  if (!res.ok) return [];
  const html = await res.text();
  return [...html.matchAll(/href="([^"]+\.zip)"/g)].map((m) => dir2 + m[1]).sort().reverse();
}
async function jdkSources(major, os, arch) {
  const fromMirror = await listTunaJdks(major, os, arch).catch(() => []);
  return [...fromMirror, adoptiumUrl(major, os, arch)];
}
async function defaultDownload(url, dest, onProgress) {
  const ctrl = new AbortController();
  let received = 0;
  let lastAt = Date.now();
  let stalled = false;
  const headerTimer = setTimeout(() => ctrl.abort(), 3e4);
  const watchdog = setInterval(() => {
    if (Date.now() - lastAt > 45e3) {
      stalled = true;
      ctrl.abort();
    }
  }, 5e3);
  try {
    let res;
    try {
      res = await fetch(url, { redirect: "follow", signal: ctrl.signal });
    } finally {
      clearTimeout(headerTimer);
    }
    if (!res.ok || !res.body) throw new Error(`\u4E0B\u8F7D JDK \u5931\u8D25\uFF1AHTTP ${res.status}`);
    const total = Number(res.headers.get("content-length") ?? "") || null;
    const stream = __stream.Readable.fromWeb(res.body);
    stream.on("data", (c) => {
      received += c.length;
      lastAt = Date.now();
      onProgress?.({ received, total });
    });
    await (0, __sp.pipeline)(stream, (0, __fs.createWriteStream)(dest));
  } finally {
    clearInterval(watchdog);
  }
  if (stalled) throw new Error(`\u4E0B\u8F7D\u505C\u6EDE\u8D85\u8FC7 45 \u79D2\u5DF2\u4E2D\u6B62\uFF08\u5DF2\u6536 ${received} \u5B57\u8282\uFF09`);
}
async function findCachedJdk(cacheDir, major) {
  let names;
  try {
    names = await (0, __fsp.readdir)(cacheDir);
  } catch {
    return null;
  }
  for (const name of names) {
    if (!name.startsWith(`jdk-${major}`)) continue;
    const hit = await readJdk(__path.join(cacheDir, name), "\u7F13\u5B58");
    if (hit && hit.major === major) return hit;
  }
  return null;
}
async function ensureJdk(opts) {
  const cached = await findCachedJdk(opts.cacheDir, opts.major);
  if (cached) return cached;
  await (0, __fsp.mkdir)(opts.cacheDir, { recursive: true });
  const home = __path.join(opts.cacheDir, `jdk-${opts.major}`);
  const zipPath = __path.join(opts.cacheDir, `jdk-${opts.major}.zip`);
  const staging = __path.join(opts.cacheDir, `jdk-${opts.major}.staging`);
  await (0, __fsp.rm)(zipPath, { force: true });
  const sources = opts.urls ?? (opts.url ? [opts.url] : await jdkSources(opts.major));
  if (sources.length === 0) throw new Error(`\u6CA1\u6709\u53EF\u7528\u7684 JDK ${opts.major} \u4E0B\u8F7D\u6E90`);
  const failures = [];
  for (const url of sources) {
    try {
      if (opts.download) await opts.download(url, zipPath);
      else await defaultDownload(url, zipPath, opts.onProgress);
      const buf = await (0, __fsp.readFile)(zipPath);
      if (buf.length < 1024 * 1024) {
        throw new Error(`\u53EA\u4E0B\u5230 ${buf.length} \u5B57\u8282`);
      }
      await (0, __fsp.rm)(staging, { recursive: true, force: true });
      await extractZip(buf, staging, { stripTopLevel: true });
      const staged = await readJdk(staging, "\u7F13\u5B58");
      if (!staged || staged.major !== opts.major) {
        throw new Error(`\u89E3\u538B\u540E\u7248\u672C\u4E0D\u7B26\uFF08\u671F\u671B ${opts.major}\uFF0C\u5B9E\u9645 ${staged ? staged.major : "\u8BFB\u4E0D\u5230"}\uFF09`);
      }
      await (0, __fsp.rm)(home, { recursive: true, force: true });
      await (0, __fsp.rename)(staging, home);
      const jdk = await readJdk(home, "\u7F13\u5B58");
      if (!jdk) throw new Error("\u5B89\u88C5\u540E\u8BFB\u4E0D\u5230\u7248\u672C\u4FE1\u606F");
      return jdk;
    } catch (err) {
      failures.push(`${url} \u2192 ${err instanceof Error ? err.message : String(err)}`);
      await (0, __fsp.rm)(zipPath, { force: true });
      await (0, __fsp.rm)(staging, { recursive: true, force: true });
    }
  }
  throw new Error(`JDK ${opts.major} \u5168\u90E8\u4E0B\u8F7D\u6E90\u90FD\u5931\u8D25\uFF1A
  ${failures.join("\n  ")}`);
}

// packages/core/src/build.ts

// packages/core/src/gradle.ts
var TASK = /^> Task (:?\S+?)(?:\s+(UP-TO-DATE|FROM-CACHE|NO-SOURCE|SKIPPED|FAILED))?\s*$/;
var BUILD = /^BUILD (SUCCESSFUL|FAILED) in\s+(?:(\d+)m\s*)?(\d+(?:\.\d+)?)(ms|s)\s*$/;
var JAVAC = /^(?<file>.+?\.java):(?<line>\d+)(?::(?<col>\d+))?:\s*(?<level>error|warning|错误|警告)[:：]\s*(?<msg>.*)$/;
var KOTLIN_OLD = /^(?<file>[^\s:]+\.kt):(?<line>\d+):(?<col>\d+):\s*(?<msg>.*)$/;
var KOTLIN_NEW = /^e:\s*(?<file>[^\s:]+\.kt):\s*\((?<line>\d+),\s*(?<col>\d+)\):\s*(?<msg>.*)$/;
function parseGradleLine(raw) {
  const line = raw.replace(/\r$/, "").trimEnd();
  const task = TASK.exec(line);
  if (task) {
    const rawState = task[2];
    const state = rawState === "UP-TO-DATE" ? "up-to-date" : rawState === "FROM-CACHE" ? "from-cache" : rawState === "NO-SOURCE" ? "no-source" : rawState === "SKIPPED" ? "skipped" : rawState === "FAILED" ? "failed" : "executed";
    return { kind: "task", task: task[1], state };
  }
  const build = BUILD.exec(line);
  if (build) {
    const minutes = build[2] ? Number(build[2]) : 0;
    const seconds = minutes * 60 + Number(build[3]) / (build[4] === 'ms' ? 1000 : 1);
    return { kind: "build", ok: build[1] === "SUCCESSFUL", seconds };
  }
  const kn = KOTLIN_NEW.exec(line);
  if (kn?.groups) {
    return {
      kind: "compile-error",
      file: kn.groups.file,
      line: Number(kn.groups.line),
      col: Number(kn.groups.col),
      message: kn.groups.msg
    };
  }
  const ko = KOTLIN_OLD.exec(line);
  if (ko?.groups) {
    return {
      kind: "compile-error",
      file: ko.groups.file,
      line: Number(ko.groups.line),
      col: Number(ko.groups.col),
      message: ko.groups.msg
    };
  }
  const jc = JAVAC.exec(line);
  if (jc?.groups && /^(error|错误)$/.test(jc.groups.level)) {
    return {
      kind: "compile-error",
      file: jc.groups.file,
      line: Number(jc.groups.line),
      ...(jc.groups.col ? {col:Number(jc.groups.col)} : {}),
      message: `${jc.groups.level}: ${jc.groups.msg}`
    };
  }
  if (/^FAILURE: Build failed with an exception\./.test(line)) {
    return { kind: "failure", message: line };
  }
  return { kind: "log", text: raw };
}
function gradleCommand(input, env = process.env) {
  const isWin = process.platform === "win32";
  const tail = ["--console=plain", "--stacktrace", ...input.offline ? ["--offline"] : [], ...input.extraArgs ?? []];
  const childEnv = {
    ...env,
    JAVA_HOME: input.javaHome,
    GRADLE_USER_HOME: input.gradleUserHome,
    PATH: [__path.join(input.javaHome, "bin"), env.PATH ?? ""].filter(Boolean).join(__path.delimiter)
  };
  if (isWin) {
    return {
      command: env.ComSpec ?? "cmd.exe",
      args: ["/d", "/s", "/c", "gradlew.bat", ...input.tasks, ...tail],
      env: childEnv
    };
  }
  return { command: "./gradlew", args: [...input.tasks, ...tail], env: childEnv };
}

// packages/core/src/build.ts
function parseHttpProxy(value) {
  if (!value) return null;
  try {
    const proxy = new URL(String(value));
    if (!["http:", "https:"].includes(proxy.protocol) || !proxy.hostname || proxy.username || proxy.password) return null;
    return {
      host: proxy.hostname,
      port: proxy.port || (proxy.protocol === "https:" ? "443" : "80")
    };
  } catch {
    return null;
  }
}
function applyJvmProxyFromEnvironment(env) {
  const httpProxy = parseHttpProxy(env.HTTP_PROXY ?? env.http_proxy);
  const httpsProxy = parseHttpProxy(env.HTTPS_PROXY ?? env.https_proxy) ?? httpProxy;
  const existing = `${env.JAVA_TOOL_OPTIONS ?? ""} ${env.GRADLE_OPTS ?? ""}`;
  const additions = [];
  for (const [scheme, proxy] of [["http", httpProxy ?? httpsProxy], ["https", httpsProxy]]) {
    if (!proxy || new RegExp(`(?:^|\\s)-D${scheme}\\.proxyHost=`).test(existing)) continue;
    additions.push(`-D${scheme}.proxyHost=${proxy.host}`, `-D${scheme}.proxyPort=${proxy.port}`);
  }
  if (additions.length > 0) {
    env.JAVA_TOOL_OPTIONS = [String(env.JAVA_TOOL_OPTIONS ?? "").trim(), ...additions].filter(Boolean).join(" ");
  }
  return env;
}
function buildEnv(opts) {
  const env = {
    ...process.env,
    ...opts.env,
    JAVA_HOME: opts.javaHome,
    PATH: [__path.join(opts.javaHome, "bin"), process.env.PATH ?? ""].filter(Boolean).join(__path.delimiter)
  };
  if (opts.gradleUserHome) env.GRADLE_USER_HOME = opts.gradleUserHome;
  return applyJvmProxyFromEnvironment(env);
}
function windowsBatchArgs(command, args) {
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const script = quote(command);
  const tail = args.map((arg) => {
    const value = String(arg);
    return /[\s"&|<>^()%!]/.test(value) ? quote(value) : value;
  }).join(" ");
  // cmd /s /c needs the extra outer quote pair to preserve the quoted .bat path.
  return ["/d", "/s", "/c", `"${script}${tail ? ` ${tail}` : ""}"`];
}
function startGradle(opts) {
  const isWin = process.platform === "win32";
  const needsShell = isWin && /\.(bat|cmd)$/i.test(opts.command);
  const command = needsShell ? process.env.ComSpec ?? "cmd.exe" : opts.command;
  const args = needsShell ? windowsBatchArgs(opts.command, opts.args) : opts.args;
  const child = (0, __cp.spawn)(command, args, {
    cwd: opts.cwd,
    env: buildEnv(opts),
    windowsVerbatimArguments: needsShell,
    // POSIX 下用独立进程组，才能一次杀掉 Gradle 派生出来的 davici/编译进程
    detached: !isWin,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const events = [];
  // Keep separate decoders and partial lines for stdout and stderr.
  const publish = (line) => {
    opts.onLine?.(line);
    const event = parseGradleLine(line);
    if (event.kind !== 'log') events.push(event);
    opts.onEvent?.(event);
  };
  for (const stream of [child.stdout, child.stderr]) {
    let tail = '';
    stream?.setEncoding('utf8');
    stream?.on('data', chunk => {
      const lines = (tail + chunk).split(/\r?\n/);
      tail = lines.pop() ?? '';
      for (const line of lines) publish(line);
    });
    stream?.on('end', () => { if (tail) publish(tail); });
  }
  const done = new Promise((resolve) => {
    child.on("close", (code) => {
      resolve({ code: code ?? -1, events });
    });
    child.on("error", err => { publish(err.message); resolve({ code: -1, events }); });
  });
  const stop = async (graceMs = 5e3) => {
    const pid = child.pid;
    if (pid === void 0 || child.exitCode !== null) return;
    if (isWin) {
      await new Promise((r) => {
        (0, __cp.spawn)("taskkill", ["/PID", String(pid), "/T"], { windowsHide: true }).on("close", () => r());
      });
      await new Promise((r) => setTimeout(r, graceMs));
      if (child.exitCode === null) {
        await new Promise((r) => {
          (0, __cp.spawn)("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true }).on("close", () => r());
        });
      }
      return;
    }
    try {
      process.kill(-pid, "SIGTERM");
    } catch {
    }
    await new Promise((r) => setTimeout(r, graceMs));
    if (child.exitCode === null) {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
      }
    }
  };
  return { pid: child.pid, done, stop };
}
function summarize(code, events) {
  let seconds = null;
  let executed = 0;
  let upToDate = 0;
  const errors = [];
  const failedTasks = [];
  for (const e of events) {
    if (e.kind === "build") seconds = e.seconds;
    else if (e.kind === "task") {
      if (e.state === "executed") executed++;
      else if (e.state === "up-to-date" || e.state === "from-cache") upToDate++;
      if (e.state === "failed") failedTasks.push(e.task);
    } else if (e.kind === "compile-error") {
      errors.push({ file: e.file, line: e.line, col: e.col, message: e.message });
    }
  }
  return { ok: code === 0, code, tasksExecuted: executed, tasksUpToDate: upToDate, seconds, errors, failedTasks };
}

// packages/core/src/artifact.ts
var ARTIFACT_REL = "build/modwork/artifact.json";
function parseArtifactJson(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("artifact.json \u4E0D\u662F\u5408\u6CD5 JSON");
  }
  const o = raw;
  for (const key of ["task", "path", "modId", "version"]) {
    if (typeof o[key] !== "string" || !o[key].trim()) {
      throw new Error(`artifact.json \u7F3A\u5C11\u5B57\u6BB5 ${key}`);
    }
  }
  return {
    task: o.task,
    path: o.path,
    modId: o.modId,
    version: o.version
  };
}
async function readArtifact(projectDir) {
  const file = __path.join(projectDir, ARTIFACT_REL);
  if (!await pathExists(file)) return null;
  return parseArtifactJson(await (0, __fsp.readFile)(file, "utf8"));
}
function readJarMeta(buf) {
  const entries = listZip(buf);
  const fabric = entries.find((e) => e.name === "fabric.mod.json");
  if (fabric) {
    const json = JSON.parse(readEntry(buf, fabric).toString("utf8"));
    if (typeof json.id === "string" && typeof json.version === "string") {
      return { modId: json.id, version: json.version, source: "fabric.mod.json" };
    }
  }
  const forge = entries.find((e) => /^META-INF\/[^/]+mods\.toml$/.test(e.name));
  if (forge) {
    const toml = readEntry(buf, forge).toString("utf8");
    const id = /modId\s*=\s*"([^"]+)"/.exec(toml)?.[1];
    const version = /version\s*=\s*"([^"]+)"/.exec(toml)?.[1];
    if (id && version) return { modId: id, version, source: forge.name };
  }
  return null;
}
async function verifyArtifact(projectDir, expect = {}) {
  const diagnostics = [];
  const artifact = await readArtifact(projectDir);
  if (!artifact) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_MISSING",
      message: "\u6CA1\u6709 artifact.json\uFF0C\u6784\u5EFA\u4EFB\u52A1\u53EF\u80FD\u6CA1\u5E26 modworkArtifact",
      rel: ARTIFACT_REL
    });
    return { ok: false, artifact: null, meta: null, sizeBytes: 0, diagnostics };
  }
  const abs = __path.resolve(projectDir, artifact.path);
  const rel = __path.relative(projectDir, abs);
  if (rel.startsWith("..") || __path.isAbsolute(rel)) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_ESCAPE",
      message: "artifact.json \u6307\u5230\u4E86\u5DE5\u7A0B\u76EE\u5F55\u4E4B\u5916",
      rel: artifact.path
    });
    return { ok: false, artifact, meta: null, sizeBytes: 0, diagnostics };
  }
  let sizeBytes = 0;
  try {
    sizeBytes = (await (0, __fsp.stat)(abs)).size;
  } catch {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_NOT_FOUND",
      message: "artifact.json \u6307\u5411\u7684 jar \u4E0D\u5B58\u5728",
      rel: artifact.path
    });
    return { ok: false, artifact, meta: null, sizeBytes: 0, diagnostics };
  }
  if (sizeBytes === 0) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_EMPTY",
      message: "\u4EA7\u7269\u662F\u7A7A\u6587\u4EF6",
      rel: artifact.path
    });
    return { ok: false, artifact, meta: null, sizeBytes, diagnostics };
  }
  let meta = null;
  try {
    const jar = await (0, __fsp.readFile)(abs);
    meta = readJarMeta(jar);
    if (expect.spec) {
      const config = toScaffoldSpec(expect.spec);
      const plan = emitContent({ ...config, ...toContentSpec(expect.spec) });
      const contents = new Map(listZip(jar).map(entry => [entry.name, entry]));
      for (const entry of plan.entries) {
        if (!entry.rel.startsWith(RESOURCE_ROOT + "/")) continue;
        const name = entry.rel.slice(RESOURCE_ROOT.length + 1);
        const packaged = contents.get(name);
        if (!packaged || !packaged.size) {
          diagnostics.push({ level: "error", code: "ARTIFACT_RESOURCE", rel: name, message: "JAR 缺少资源 " + name });
        } else if (entry.policy === "owned" && (name.endsWith(".json") || name.endsWith(".png")) &&
                   sha256(readEntry(jar, packaged)) !== sha256(entry.content)) {
          diagnostics.push({ level: "error", code: "ARTIFACT_RESOURCE", rel: name, message: "JAR 与工程规格不一致，请重新生成 " + name });
        }
      }
      const entryClass = packagePath(config.javaPackage) + "/" + scaffoldVars(config).modClass + ".class";
      if (!contents.has(entryClass)) diagnostics.push({ level: "error", code: "ARTIFACT_ENTRY", message: "缺少模组入口 " + entryClass });
    }
  } catch (err) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_UNREADABLE",
      message: `\u4EA7\u7269\u4E0D\u662F\u53EF\u8BFB\u7684 jar\uFF1A${err instanceof Error ? err.message : String(err)}`,
      rel: artifact.path
    });
    return { ok: false, artifact, meta: null, sizeBytes, diagnostics };
  }
  if (!meta) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_NO_META",
      message: "jar \u91CC\u65E2\u6CA1\u6709 fabric.mod.json \u4E5F\u6CA1\u6709 mods.toml",
      rel: artifact.path
    });
    return { ok: false, artifact, meta: null, sizeBytes, diagnostics };
  }
  if (artifact.modId !== meta.modId) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_META_MISMATCH",
      message: `artifact.json \u8BB0\u7684\u6A21\u7EC4\u6807\u8BC6\u662F ${artifact.modId}\uFF0Cjar \u91CC\u662F ${meta.modId}`,
      rel: artifact.path
    });
  }
  if (expect.modId && meta.modId !== expect.modId) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_ID_MISMATCH",
      message: `\u4EA7\u7269\u91CC\u7684\u6A21\u7EC4\u6807\u8BC6\u662F ${meta.modId}\uFF0C\u671F\u671B ${expect.modId}`,
      rel: artifact.path
    });
  }
  if (expect.version && meta.version !== expect.version) {
    diagnostics.push({
      level: "error",
      code: "ARTIFACT_VERSION_MISMATCH",
      message: `\u4EA7\u7269\u7248\u672C ${meta.version}\uFF0C\u671F\u671B ${expect.version}`,
      rel: artifact.path
    });
  }
  return { ok: diagnostics.length === 0, artifact, meta, sizeBytes, diagnostics };
}

// packages/core/src/lint.ts
var REGISTRY_PRIORITY = {
  MISSING_MODEL: 0,
  MISSING_TEXTURE: 1,
  ID_CONFLICT: 2,
  PACK_FORMAT: 3,
  LANG_MISSING: 4
};
function sortDiagnostics(diags) {
  return [...diags].sort(
    (a, b) => (REGISTRY_PRIORITY[a.code] ?? 9) - (REGISTRY_PRIORITY[b.code] ?? 9)
  );
}
async function walk(root, rel = "") {
  const abs = __path.join(root, rel);
  let entries;
  try {
    entries = await (0, __fsp.readdir)(abs, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    const childRel = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await walk(root, childRel));
    else out.push(childRel);
  }
  return out;
}
async function readJson(root, rel) {
  try {
    return JSON.parse(await (0, __fsp.readFile)(__path.join(root, rel), "utf8"));
  } catch {
    return null;
  }
}
function resolveModelTextures(name, models, seen = /* @__PURE__ */ new Set()) {
  if (seen.has(name)) return [];
  seen.add(name);
  const m = models.get(name);
  if (!m) return [];
  const merged = {};
  if (m.parent && !m.parent.startsWith("minecraft:")) {
    const parentName = m.parent.replace(/^[^:]+:/, "");
    const parentModel = models.get(parentName);
    if (parentModel) {
      for (const [k, v] of Object.entries(parentModel.textures ?? {})) merged[k] = v;
    }
  }
  for (const [k, v] of Object.entries(m.textures ?? {})) merged[k] = v;
  const resolve = (value, depth = 0) => {
    if (!value.startsWith("#") || depth > 8) return value;
    const next = merged[value.slice(1)];
    return next === void 0 ? value : resolve(next, depth + 1);
  };
  return Object.values(merged).map((v) => resolve(v));
}
async function lintProject(root, opts) {
  const diagnostics = [];
  const ns = opts.modId;
  const profile = profileFor(opts.mc);
  const resRoot = "src/main/resources";
  const files = new Set(await walk(root, resRoot));
  const P = resRoot;
  const models = /* @__PURE__ */ new Map();
  const modelPrefix = `${P}/assets/${ns}/models/`;
  for (const rel of files) {
    if (!rel.startsWith(modelPrefix) || !rel.endsWith(".json")) continue;
    const name = rel.slice(modelPrefix.length, -".json".length);
    const json = await readJson(root, rel);
    if (json) models.set(name, json);
  }
  for (const [name] of models) {
    const rel = `${modelPrefix}${name}.json`;
    for (const tex of resolveModelTextures(name, models)) {
      if (!tex.includes(":")) continue;
      const [texNs, texPath] = tex.split(":");
      if (texNs !== ns) continue;
      const texRel = `${P}/assets/${ns}/textures/${texPath}.png`;
      if (!files.has(texRel)) {
        diagnostics.push({
          level: "error",
          code: "MISSING_TEXTURE",
          rel,
          message: `\u6A21\u578B\u5F15\u7528\u7684\u8D34\u56FE\u4E0D\u5B58\u5728\uFF1A${texRel}`
        });
      }
    }
  }
  if (profile.itemDefinition === "items_json") {
    for (const rel of files) {
      if (!rel.startsWith(`${P}/assets/${ns}/models/item/`) || !rel.endsWith(".json")) continue;
      const id = rel.slice(`${P}/assets/${ns}/models/item/`.length, -".json".length);
      const defRel = `${P}/assets/${ns}/items/${id}.json`;
      if (!files.has(defRel)) {
        diagnostics.push({
          level: "error",
          code: "MISSING_MODEL",
          rel,
          message: `\u7F3A\u5C11\u7269\u54C1\u5B9A\u4E49 ${defRel}\uFF081.21.4 \u8D77\u5FC5\u9700\uFF0C\u5426\u5219\u7269\u54C1\u4E0D\u663E\u793A\uFF09`
        });
      }
    }
  }
  for (const rel of files) {
    if (!rel.startsWith(`${P}/assets/${ns}/items/`) || !rel.endsWith(".json")) continue;
    const json = await readJson(root, rel);
    const target = json?.model?.model;
    if (!target) {
      diagnostics.push({ level: "error", code: "MISSING_MODEL", rel, message: "\u7269\u54C1\u5B9A\u4E49\u91CC\u6CA1\u6709 model.model" });
      continue;
    }
    const [tNs, tPath] = target.split(":");
    if (tNs !== ns) continue;
    if (!files.has(`${P}/assets/${ns}/models/${tPath}.json`)) {
      diagnostics.push({
        level: "error",
        code: "MISSING_MODEL",
        rel,
        message: `\u7269\u54C1\u5B9A\u4E49\u6307\u5411\u7684\u6A21\u578B\u4E0D\u5B58\u5728\uFF1A${target}`
      });
    }
  }
  const itemIds = /* @__PURE__ */ new Set();
  for (const rel of files) {
    if (rel.startsWith(`${P}/assets/${ns}/models/item/`) && rel.endsWith(".json")) {
      itemIds.add(rel.slice(`${P}/assets/${ns}/models/item/`.length, -".json".length));
    }
  }
  const blockIds = /* @__PURE__ */ new Set();
  for (const rel of files) {
    if (rel.startsWith(`${P}/assets/${ns}/blockstates/`) && rel.endsWith(".json")) {
      blockIds.add(rel.slice(`${P}/assets/${ns}/blockstates/`.length, -".json".length));
    }
  }
  for (const lang of opts.langs ?? ["zh_cn", "en_us"]) {
    const rel = paths.lang(ns, lang);
    const table = await readJson(root, rel) ?? {};
    const blockItemIds = new Set([...itemIds].filter((id) => blockIds.has(id)));
    const missing = [];
    for (const id of itemIds) {
      if (blockItemIds.has(id)) continue;
      if (!(`item.${ns}.${id}` in table)) missing.push(`item.${ns}.${id}`);
    }
    for (const id of blockIds) if (!(`block.${ns}.${id}` in table)) missing.push(`block.${ns}.${id}`);
    if (missing.length > 0) {
      diagnostics.push({
        level: "warn",
        code: "LANG_MISSING",
        rel,
        message: `${lang} \u7F3A\u5C11 ${missing.length} \u4E2A\u663E\u793A\u540D\uFF1A${missing.slice(0, 3).join(", ")}${missing.length > 3 ? " \u2026" : ""}`
      });
    }
    const stray = Object.keys(table).filter((k) => {
      const m = LANG_NS_KEY_RE.exec(k);
      if (!m) return false;
      return m[2] !== ns && m[2] !== "minecraft";
    });
    if (stray.length > 0) {
      diagnostics.push({
        level: "error",
        code: "LANG_PREFIX",
        rel,
        message: `${lang} \u6709 ${stray.length} \u4E2A\u952E\u7684\u547D\u540D\u7A7A\u95F4\u4E0D\u662F ${ns}\uFF1A${stray.slice(0, 3).join(", ")}${stray.length > 3 ? " \u2026" : ""}`
      });
    }
  }
  const packRel = `${P}/pack.mcmeta`;
  const expected = emitPackMeta(opts.mc, "x");
  if (expected && (files.has(packRel) || !loaderManagesPack(opts.mc))) {
    const actual = await readJson(root, packRel);
    if (!actual?.pack) {
      diagnostics.push({ level: "warn", code: "PACK_FORMAT", rel: packRel, message: "\u7F3A\u5C11 pack.mcmeta" });
    } else {
      const want = JSON.parse(expected.content).pack;
      const styleOk = expected.style === "ranged" ? Array.isArray(actual.pack.min_format) : typeof actual.pack.pack_format === "number";
      if (!styleOk) {
        diagnostics.push({
          level: "warn",
          code: "PACK_FORMAT",
          rel: packRel,
          message: expected.style === "ranged" ? "\u76EE\u6807\u7248\u672C\u8981\u6C42 min_format/max_format\uFF0C\u5F53\u524D\u4E0D\u662F\u8FD9\u79CD\u5199\u6CD5" : "\u76EE\u6807\u7248\u672C\u53EA\u8BA4 pack_format \u5355\u503C"
        });
      } else if (JSON.stringify(actual.pack.min_format ?? actual.pack.pack_format) !== JSON.stringify(want.min_format ?? want.pack_format)) {
        diagnostics.push({
          level: "warn",
          code: "PACK_FORMAT",
          rel: packRel,
          message: `\u5305\u683C\u5F0F\u53F7\u4E0E ${opts.mc} \u4E0D\u7B26\uFF0C\u671F\u671B ${JSON.stringify(want.min_format ?? want.pack_format)}`
        });
      }
    }
  } else if (!packVersionsFor(opts.mc)) {
    if (!await pathExists(__path.join(root, packRel))) {
      diagnostics.push({
        level: "info",
        code: "PACK_FORMAT",
        rel: packRel,
        message: `\u6CA1\u6709 ${opts.mc} \u7684\u5DF2\u9A8C\u8BC1\u5305\u7248\u672C\u53F7\uFF0C\u53EA\u68C0\u67E5\u4E86\u6587\u4EF6\u662F\u5426\u5B58\u5728`
      });
    }
  }
  return sortDiagnostics(diagnostics);
}
function lintPlan(entries, modId) {
  const diagnostics = [];
  const seen = /* @__PURE__ */ new Map();
  for (const e of entries) {
    const m = /assets\/[^/]+\/(items|blockstates)\/(.+)\.json$/.exec(e.rel);
    if (!m) continue;
    const [, kind, id] = m;
    const registry = kind === "items" ? "\u7269\u54C1\u5B9A\u4E49" : "\u65B9\u5757\u72B6\u6001";
    const key = `${registry}:${id}`;
    if (seen.has(key)) {
      diagnostics.push({
        level: "error",
        code: "ID_CONFLICT",
        rel: e.rel,
        message: `${registry} ${modId}:${id} \u88AB\u91CD\u590D\u58F0\u660E`
      });
    }
    seen.set(key, e.rel);
  }
  return diagnostics;
}

// packages/core/src/spec.ts
var SPEC_FILENAME = "mymod.spec.json";
var SPEC_SCHEMA_VERSION = 1;
function defaultSpec(dirName = "mymod") {
  const modId = /^[a-z][a-z0-9_]{1,63}$/.test(dirName) ? dirName : "mymod";
  return {
    schemaVersion: SPEC_SCHEMA_VERSION,
    meta: {
      modId,
      modName: modId,
      version: "0.1.0",
      javaPackage: `com.example.${modId.replace(/_/g, "")}`
    },
    // 实测能构建通过的组合，不是随手填的
    target: {
      mc: "1.21.11",
      loader: "fabric",
      loaderVersion: "0.20.1",
      pluginVersion: "1.19.7",
      javaMajor: 21
    },
    items: [],
    blocks: [],
    mobs: [],
    recipes: [],
    lang: {}
  };
}
var ID_RE2 = /^[a-z][a-z0-9_]{1,63}$/;
var PKG_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
var VER_RE = /^\d+\.\d+\.\d+/;
// 方案 §5.3 B 级：lang 属于「资源 JSON 结构」，键必须真的是语言代码。
// 否则 {"item.demo.ruby":"红宝石"} 这种常见误用会生成 lang/item.demo.ruby.json 这样的垃圾文件。
var LANG_CODE_RE = /^[a-z]{2,3}(_[a-z]{2,8})?$/;
/* 语言键的命名空间段：`item.<ns>.<id>`、`block.<ns>.<id>` …… 只处理常见类型。
   `minecraft` 前缀放过——那是「覆盖原版条目」的正当用法。 */
const LANG_NS_KEY_RE = /^(item|block|itemGroup|entity|effect|enchantment|biome|fluid)\.([a-z0-9_-]+)\.([a-z0-9_./-]+)$/;
function langKeyForMod(key, modId) {
  if (typeof key !== "string" || typeof modId !== "string" || !modId) return key;
  const m = LANG_NS_KEY_RE.exec(key);
  if (!m) return key;
  const ns = m[2];
  if (ns === modId || ns === "minecraft") return key;
  return `${m[1]}.${modId}.${m[3]}`;
}
function normalizeLang(raw, diagnostics, modId) {
  const out = {};
  if (raw === void 0 || raw === null) return out;
  if (typeof raw !== "object" || Array.isArray(raw)) {
    diagnostics.push({ level: "error", code: "INVALID_LANG_TABLE", message: "\u8BED\u8A00\u8868\u5FC5\u987B\u662F\u3008\u8BED\u8A00\u4EE3\u7801: { \u7FFB\u8BD1\u952E: \u8BD1\u6587 }\u3009\u5BF9\u8C61\uFF0C\u5DF2\u5FFD\u7565" });
    return out;
  }
  for (const [code, table] of Object.entries(raw)) {
    if (!LANG_CODE_RE.test(code)) {
      diagnostics.push({ level: "error", code: "INVALID_LANG_CODE", message: `\u8BED\u8A00\u4EE3\u7801 ${code} \u4E0D\u5408\u89C4\uFF08\u5E94\u5F62\u5982 zh_cn / en_us\uFF09\uFF0C\u8BE5\u8868\u5DF2\u5FFD\u7565` });
      continue;
    }
    if (!table || typeof table !== "object" || Array.isArray(table)) {
      diagnostics.push({ level: "error", code: "INVALID_LANG_TABLE", message: `\u8BED\u8A00 ${code} \u7684\u5185\u5BB9\u5FC5\u987B\u662F\u3008\u7FFB\u8BD1\u952E: \u8BD1\u6587\u3009\u5BF9\u8C61\uFF0C\u5DF2\u5FFD\u7565` });
      continue;
    }
    const clean = {};
    const renamed = /* @__PURE__ */ new Set();
    for (const [k, v] of Object.entries(table)) {
      if (typeof v !== "string" || k === "__proto__") continue;
      const fixed = langKeyForMod(k, modId);
      if (fixed !== k) renamed.add(k);
      clean[fixed] = v;
    }
    if (renamed.size > 0) {
      const noneFirst = [...renamed].slice(0, 3).map((k) => `\u300C${k}\u300D`).join("\u3001");
      diagnostics.push({
        level: "warn",
        code: "LANG_KEY_RENAMED",
        message: `\u8BED\u8A00 ${code} \u91CC\u6709 ${renamed.size} \u4E2A\u952E\u7684\u547D\u540D\u7A7A\u95F4\u4E0D\u662F ${modId}\uFF08${noneFirst}${renamed.size > 3 ? " \u7B49" : ""}\uFF09\uFF0C\u5DF2\u6539\u5199\u4E3A ${modId}`
      });
    }
    out[code] = clean;
  }
  return out;
}
function normalizeSpec(raw) {
  const diagnostics = [];
  const base = defaultSpec();
  if (raw === null || typeof raw !== "object") {
    diagnostics.push({ level: "error", code: "SPEC_INVALID", message: "\u89C4\u683C\u4E0D\u662F\u5BF9\u8C61\uFF0C\u5DF2\u7528\u9ED8\u8BA4\u503C" });
    return { spec: base, diagnostics };
  }
  const o = raw;
  const meta = { ...base.meta, ...o.meta };
  const target = { ...base.target, ...o.target };
  if (!ID_RE2.test(meta.modId)) {
    diagnostics.push({ level: "error", code: "INVALID_ID", message: `\u6A21\u7EC4\u6807\u8BC6 ${meta.modId} \u4E0D\u5408\u89C4\uFF0C\u5DF2\u56DE\u9000` });
    meta.modId = base.meta.modId;
  }
  if (!PKG_RE.test(meta.javaPackage)) {
    diagnostics.push({
      level: "error",
      code: "INVALID_JAVA_PACKAGE",
      message: `Java \u5305\u540D ${meta.javaPackage} \u4E0D\u5408\u89C4\uFF0C\u5DF2\u56DE\u9000`
    });
    meta.javaPackage = base.meta.javaPackage;
  }
  if (!VER_RE.test(meta.version)) {
    diagnostics.push({ level: "warn", code: "SPEC_INVALID", message: `\u7248\u672C\u53F7 ${meta.version} \u4E0D\u50CF\u8BED\u4E49\u5316\u7248\u672C` });
  }
  if (!target.mc) {
    diagnostics.push({ level: "error", code: "SPEC_INVALID", message: "\u7F3A\u5C11\u76EE\u6807 MC \u7248\u672C\uFF0C\u5DF2\u56DE\u9000" });
    if (target.loader !== base.target.loader) diagnostics.push({level:"error",code:"SPEC_INVALID",message:"缺少版本，不能使用 " + target.loader});
    Object.assign(target, base.target);
  }
  if (target.loader !== "fabric") diagnostics.push({ level: "warn", code: "TARGET_TEMPLATE",
    message: "本工程使用 " + target.loader + "，当前生成模板仅适用于 Fabric。请切换目标后生成。" });
  const arr = (v) => Array.isArray(v) ? v : [];
  const spec = {
    schemaVersion: Number(o.schemaVersion ?? SPEC_SCHEMA_VERSION),
    meta,
    target,
    items: arr(o.items),
    blocks: arr(o.blocks),
    mobs: arr(o.mobs),
    recipes: arr(o.recipes),
    lang: normalizeLang(o.lang, diagnostics, meta.modId)
  };
  if (spec.schemaVersion !== SPEC_SCHEMA_VERSION) {
    diagnostics.push({
      level: "warn",
      code: "SPEC_INVALID",
      message: `\u89C4\u683C\u7248\u672C ${spec.schemaVersion} \u4E0E\u5F53\u524D ${SPEC_SCHEMA_VERSION} \u4E0D\u4E00\u81F4`
    });
  }
  return { spec, diagnostics };
}
async function readSpec(dir2) {
  const file = __path.join(dir2, SPEC_FILENAME);
  let text;
  try { text = await __fsp.readFile(file, "utf8"); }
  catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
  let raw;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch (err) {
    return {spec:defaultSpec(__path.basename(dir2)), diagnostics:[{
      level:"error", code:"SPEC_INVALID", message:"工程 JSON 损坏，已保留原文件。" + err.message
    }]};
  }
  const parsed=normalizeSpec(raw);
  const validObject = value => !!value && typeof value==='object' && !Array.isArray(value);
  const invalid = !validObject(raw) || !validObject(raw.meta) || typeof raw.meta.modId!=='string' ||
    ['items','blocks','mobs','recipes'].some(key=>raw[key]!==undefined &&
      (!Array.isArray(raw[key]) || raw[key].some(entry=>!validObject(entry) || typeof entry.id!=='string')));
  if (invalid || parsed.spec.schemaVersion!==SPEC_SCHEMA_VERSION) {
    parsed.diagnostics.unshift({level:"error",code:"SPEC_INVALID",
      message:invalid?"工程内容结构损坏，已保留原文件。":"工程格式版本不受支持，已保留原文件。"});
    return parsed;
  }
  return {...parsed, revision:sha256(text)};
}
async function writeSpec(dir2, spec, expected) {
  const file = __path.join(dir2, SPEC_FILENAME);
  const next = JSON.stringify(spec, null, 2) + "\n";
  const current = await readSpec(dir2);
  if (expected !== undefined && (current?.revision ?? null) !== expected)
    throw new Error("工程文件在外部发生了变化，请重新打开工程。");
  if (current && !current.revision) throw new Error("工程文件损坏，已阻止覆盖。");
  if (current && current.revision === sha256(next)) return current.revision;
  if (current) {
    const prev = await __fsp.readFile(file,"utf8");
    if (sha256(prev) !== current.revision) throw new Error("工程已变更，请重新打开。");
    await writeTextAtomic(__path.join(dir2,".modwork","previous-spec.json"),prev);
  }
  await writeTextAtomic(file,next);
  return sha256(next);
}
function toScaffoldSpec(spec) {
  return {
    modId: spec.meta.modId,
    modName: spec.meta.modName,
    description: spec.meta.description,
    author: spec.meta.author,
    license: spec.meta.license,
    version: spec.meta.version,
    javaPackage: spec.meta.javaPackage,
    mc: spec.target.mc,
    loader: spec.target.loader,
    loaderVersion: spec.target.loaderVersion,
    pluginVersion: spec.target.pluginVersion,
    javaMajor: spec.target.javaMajor,
    hasMobs: (spec.mobs ?? []).some(m => !isDragon(m)),
    hasDragons: (spec.mobs ?? []).some(hasElementPowers)
  };
}
function toContentSpec(spec) {
  return {
    items: spec.items,
    blocks: spec.blocks,
    mobs: spec.mobs,
    recipes: spec.recipes,
    lang: spec.lang
  };
}

// packages/core/src/gradle-dist.ts
function gradleDistributionUrl(version, base = "https://services.gradle.org/distributions") {
  return `${base}/gradle-${version}-bin.zip`;
}
var DEFAULT_GRADLE_MIRRORS = [
  "https://mirrors.cloud.tencent.com/gradle",
  "https://mirrors.huaweicloud.com/gradle",
  "https://services.gradle.org/distributions"
];
function launcherIn(home) {
  return __path.join(home, "bin", process.platform === "win32" ? "gradle.bat" : "gradle");
}
async function readGradleVersion(home) {
  const m = /^gradle-(\d+\.\d+(?:\.\d+)?)$/.exec(__path.basename(home));
  if (m) return m[1];
  try {
    const lib = await (0, __fsp.readdir)(__path.join(home, "lib"));
    const hit = lib.find((f) => /^gradle-launcher-[\d.]+\.jar$/.test(f));
    return hit ? hit.replace(/^gradle-launcher-/, "").replace(/\.jar$/, "") : null;
  } catch {
    return null;
  }
}
async function inspectGradleHome(home, source) {
  if (!await pathExists(launcherIn(home))) return null;
  const version = await readGradleVersion(home);
  if (!version) return null;
  return { home: __path.resolve(home), launcher: launcherIn(home), version, source };
}
async function findGradle(opts = {}) {
  const env = opts.env ?? process.env;
  if (env.GRADLE_HOME) {
    const hit = await inspectGradleHome(env.GRADLE_HOME, "GRADLE_HOME");
    if (hit) return hit;
  }
  for (const entry of (env.PATH ?? env.Path ?? "").split(__path.delimiter)) {
    if (!entry || __path.basename(entry).toLowerCase() !== "bin") continue;
    const home = __path.dirname(entry);
    const hit = await inspectGradleHome(home, "PATH");
    if (hit) return hit;
  }
  if (opts.cacheDir) {
    try {
      for (const name of await (0, __fsp.readdir)(opts.cacheDir)) {
        if (!name.startsWith("gradle-")) continue;
        const hit = await inspectGradleHome(__path.join(opts.cacheDir, name), "\u7F13\u5B58");
        if (hit) return hit;
      }
    } catch {
    }
  }
  return null;
}
async function defaultDownload2(url, dest, onProgress) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3e4);
  let res;
  try {
    res = await fetch(url, { redirect: "follow", signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length") ?? "") || null;
  let received = 0;
  const stream = __stream.Readable.fromWeb(res.body);
  stream.on("data", (chunk2) => {
    received += chunk2.length;
    onProgress?.({ received, total });
  });
  await (0, __sp.pipeline)(stream, (0, __fs.createWriteStream)(dest));
}
async function downloadFromAny(urls, dest, opts) {
  const errors = [];
  for (const url of urls) {
    try {
      if (opts.download) await opts.download(url, dest);
      else await defaultDownload2(url, dest, opts.onProgress);
      return url;
    } catch (err) {
      errors.push(`${url} \u2192 ${err instanceof Error ? err.message : String(err)}`);
      await (0, __fsp.rm)(dest, { force: true });
    }
  }
  throw new Error(`\u6240\u6709\u4E0B\u8F7D\u6E90\u90FD\u5931\u8D25\uFF1A
  ${errors.join("\n  ")}`);
}
async function ensureGradle(opts) {
  const home = __path.join(opts.cacheDir, `gradle-${opts.version}`);
  const existing = await inspectGradleHome(home, "\u7F13\u5B58");
  if (existing && existing.version === String(opts.version)) return existing;
  // A previous interrupted extraction can leave only part of the distribution.
  // Reuse a completed recovery directory if another process had to install beside it.
  try {
    for (const name of await (0, __fsp.readdir)(opts.cacheDir)) {
      if (!name.startsWith(`gradle-${opts.version}-recovered-`)) continue;
      const recovered = await inspectGradleHome(__path.join(opts.cacheDir, name), "\u7F13\u5B58\u4FEE\u590D");
      if (recovered && recovered.version === String(opts.version)) return recovered;
    }
  } catch {
  }
  await (0, __fsp.mkdir)(opts.cacheDir, { recursive: true });
  const attempt = `${process.pid}-${Date.now()}`;
  const zipPath = __path.join(opts.cacheDir, `gradle-${opts.version}-${attempt}-bin.zip`);
  const staging = __path.join(opts.cacheDir, `gradle-${opts.version}.staging-${attempt}`);
  const bases = opts.baseUrls ?? DEFAULT_GRADLE_MIRRORS;
  const urls = bases.map((b) => gradleDistributionUrl(opts.version, b));
  try {
    const used = await downloadFromAny(urls, zipPath, opts);
    if (!opts.download) console.log(`  \u4E0B\u8F7D\u6E90\uFF1A${used}`);
    const buf = await import("node:fs/promises").then((fs) => fs.readFile(zipPath));
    await extractZip(buf, staging, { stripTopLevel: true });
    const staged = await inspectGradleHome(staging, "\u4E0B\u8F7D\u89E3\u538B");
    if (!staged || staged.version !== String(opts.version)) {
      throw new Error(`Gradle ${opts.version} \u89E3\u538B\u4E0D\u5B8C\u6574\u6216\u7248\u672C\u4E0D\u5339\u914D`);
    }

    // Another app instance may have finished the same install while this one
    // downloaded. Prefer that complete copy instead of touching files in use.
    const completed = await inspectGradleHome(home, "\u7F13\u5B58");
    if (completed && completed.version === String(opts.version)) return completed;

    let installHome = home;
    const staleHome = `${home}-incomplete-${attempt}`;
    try {
      // Rename the incomplete cache instead of recursively deleting it: rm can
      // delete some jars and then fail halfway when Windows has one open.
      await (0, __fsp.rename)(home, staleHome);
    } catch (err) {
      const code = err && err.code;
      if (code !== "ENOENT") {
        if (!["EBUSY", "EPERM", "EACCES", "ENOTEMPTY", "EEXIST"].includes(code)) throw err;
        // Windows can keep jars open in an older Gradle daemon. Preserve that
        // directory and install a separate, fully checked distribution.
        installHome = `${home}-recovered-${attempt}`;
      }
    }
    await (0, __fsp.rename)(staging, installHome);
    const installed = await inspectGradleHome(installHome, "\u7F13\u5B58");
    if (!installed || installed.version !== String(opts.version)) {
      throw new Error(`Gradle ${opts.version} \u5B89\u88C5\u540E\u9A8C\u8BC1\u5931\u8D25`);
    }
    return installed;
  } finally {
    await (0, __fsp.rm)(zipPath, { force: true });
    await (0, __fsp.rm)(staging, { recursive: true, force: true });
  }
}
var WRAPPER_FILES = [
  "gradlew",
  "gradlew.bat",
  "gradle/wrapper/gradle-wrapper.jar",
  "gradle/wrapper/gradle-wrapper.properties"
];
async function ensureGradleWrapper(opts) {
  await (0, __fsp.mkdir)(opts.workDir, { recursive: true });
  await (0, __fsp.writeFile)(
    __path.join(opts.workDir, "settings.gradle.kts"),
    'rootProject.name = "wrapper-bootstrap"\n',
    "utf8"
  );
  await (0, __fsp.writeFile)(__path.join(opts.workDir, "build.gradle.kts"), "// \u5F15\u5BFC\u5DE5\u7A0B\uFF0C\u53EA\u7528\u6765\u751F\u6210 wrapper\n", "utf8");
  const env = {
    ...process.env,
    JAVA_HOME: opts.javaHome,
    PATH: [__path.join(opts.javaHome, "bin"), process.env.PATH ?? ""].filter(Boolean).join(__path.delimiter)
  };
  const distributionUrl = opts.distributionUrl ?? gradleDistributionUrl(opts.version);
  const code = await opts.run(
    opts.launcher,
    [
      "wrapper",
      "--gradle-distribution-url",
      distributionUrl,
      "--distribution-type",
      "bin",
      "--no-validate-url",
      "--console=plain"
    ],
    { cwd: opts.workDir, env }
  );
  if (code !== 0) throw new Error(`\u751F\u6210 wrapper \u5931\u8D25\uFF0Cgradle \u9000\u51FA\u7801 ${code}`);
  const copied = [];
  for (const rel of WRAPPER_FILES) {
    const from = __path.join(opts.workDir, rel);
    if (!await pathExists(from)) continue;
    const to = __path.join(opts.projectDir, rel);
    await (0, __fsp.mkdir)(__path.dirname(to), { recursive: true });
    await (0, __fsp.copyFile)(from, to);
    copied.push(rel);
  }
  if (copied.length !== WRAPPER_FILES.length) {
    throw new Error(`wrapper \u4E0D\u5B8C\u6574\uFF0C\u53EA\u62FF\u5230\uFF1A${copied.join(", ") || "\u65E0"}`);
  }
  if (process.platform !== "win32") {
    const { chmod } = await import("node:fs/promises");
    await chmod(__path.join(opts.projectDir, "gradlew"), 493).catch(() => {
    });
  }
  const propsPath = __path.join(opts.projectDir, "gradle/wrapper/gradle-wrapper.properties");
  const props = await (await import("node:fs/promises")).readFile(propsPath, "utf8");
  const patched = props.replace(/networkTimeout=\d+/, "networkTimeout=60000");
  if (patched !== props) await (0, __fsp.writeFile)(propsPath, patched, "utf8");
  return copied;
}
async function hasWrapper(projectDir) {
  for (const rel of WRAPPER_FILES) {
    if (!await pathExists(__path.join(projectDir, rel))) return false;
    const s = await (0, __fsp.stat)(__path.join(projectDir, rel));
    if (s.size === 0) return false;
  }
  return true;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BACKUP_KEEP_DAYS,
  BACKUP_KEEP_RUNS,
  BACKUP_MIN_KEEP,
  ARTIFACT_REL,
  DEFAULT_GRADLE_MIRRORS,
  GenError,
  PROFILES,
  RESOURCE_ROOT,
  SPEC_FILENAME,
  SPEC_SCHEMA_VERSION,
  VERIFIED_PACK_VERSIONS,
  WRAPPER_FILES,
  MANIFEST_SCHEMA_VERSION,
  adoptiumUrl,
  appendAudit,
  appendAuditBatch,
  applyTxn,
  archiveTxn,
  auditPath,
  auditRecord,
  deleteBackup,
  listBackups,
  loadManifest,
  migrateManifestData,
  pruneBackups,
  pruneAudit,
  readAudit,
  readBackupMeta,
  restoreBackup,
  registerManifestMigration,
  renderPlanReport,
  summarizePlan,
  beginTxn,
  buildPackMeta,
  comboKey,
  commitTxn,
  comparePackVersion,
  crc32,
  createJail,
  dataDir,
  decide,
  defaultPolicy,
  defaultScanRoots,
  defaultSpec,
  detectEol,
  detectJdks,
  dropBase,
  comboOfSpec,
  defineEmitter,
  emitContent,
  emitContentWith,
  emitPackMeta,
  emitWith,
  emitterSupport,
  fabricEmitter,
  getEmitter,
  listEmitters,
  registerEmitter,
  unregisterEmitter,
  validateEmitEntries,
  emptyManifest,
  ensureDir,
  ensureGradle,
  ensureGradleWrapper,
  ensureJdk,
  extractZip,
  findCachedJdk,
  findGradle,
  forgetBase,
  formatPackVersion,
  generateTexture,
  gradleCommand,
  gradleDistributionUrl,
  hasWrapper,
  homesFromPath,
  inspectGradleHome,
  jdkSources,
  launcherIn,
  lintPlan,
  lintProject,
  listRegions,
  listTunaJdks,
  listZip,
  loadState,
  majorOf,
  manifestsEqual,
  mergeEntries,
  mergeFile,
  normalizeSpec,
  packVersionsFor,
  packVersionsFromVersionJson,
  packagePath,
  parseArtifactJson,
  parseGradleLine,
  parseMc,
  parsePackVersionBlock,
  parseReleaseFile,
  pathExists,
  paths,
  pickJdk,
  planEntriesFor,
  planMerge,
  profileFor,
  readArtifact,
  readBase,
  readEntry,
  readGradleVersion,
  readJarMeta,
  readJdk,
  readManifest,
  readPngSize,
  readSpec,
  readTextOrNull,
  recoverTxn,
  regionBody,
  regionDoc,
  regionsToClear,
  removeRecord,
  render,
  renderBlock,
  rollbackTxn,
  runGenerate,
  safeRelPath,
  satisfiesRange,
  saveState,
  scaffold,
  scanKeptAssets,
  installTemplate,
  listInstalledTemplates,
  templateLockSummary,
  loadInstalledTemplate,
  uninstallTemplate,
  assertTemplateTrusted,
  signTemplatePayload,
  verifyTemplateSignature,
  validateTemplatePack,
  templatePackDigest,
  templateVars,
  renderTemplateText,
  entriesFromTemplatePack,
  emitterFromTemplate,
  emitFromInstalledTemplate,
  registerTemplateEmitter,
  targetIdFor,
  scaffoldVars,
  scanPending,
  scanRegions,
  sha256,
  sortDiagnostics,
  startGradle,
  stripRegions,
  summarize,
  supportLevel,
  toContentSpec,
  toPackVersion,
  toScaffoldSpec,
  tunaDir,
  upsertRecord,
  verifyArtifact,
  workspacePaths,
  writeBase,
  writeManifestAtomic,
  writeSpec,
  writeTextAtomic
});
