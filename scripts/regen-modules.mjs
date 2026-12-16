// 重新生成 packages/core/src/modules.json
// core.ts 是单文件，靠 `// packages/core/src/<name>.ts` 分节注释标记模块边界。
// 每次改动 core.ts 的行数后跑一次：node scripts/regen-modules.mjs
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const coreDir = path.join(here, "..", "packages", "core", "src");
const coreFile = path.join(coreDir, "core.ts");
const outFile = path.join(coreDir, "modules.json");

const lines = fs.readFileSync(coreFile, "utf8").split("\n");
const marks = [];
lines.forEach((line, i) => {
  const m = /^\/\/ packages\/core\/src\/(.+\.ts)$/.exec(line.trim());
  if (m) marks.push({ module: m[1], line: i + 1 });
});

const modules = marks.map((mark, i) => ({
  module: mark.module,
  line: mark.line,
  end: (i + 1 < marks.length ? marks[i + 1].line : lines.length) - 1,
}));

const prev = JSON.parse(fs.readFileSync(outFile, "utf8"));
const doc = {
  src: prev.src,
  out: prev.out,
  lines: lines.length,
  exports: prev.exports,
  modules,
};
fs.writeFileSync(outFile, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
console.log(`modules.json: ${modules.length} 个模块，core.ts ${lines.length} 行`);
for (const m of modules) console.log(`  ${m.module.padEnd(22)} ${m.line}–${m.end}`);
