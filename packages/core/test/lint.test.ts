// lint.ts — 工程自检（方案 §3 的「按 profile 校验资源」+ §11「合并与资源」相关项）
// 这里测的是「生成器自己吐出来的工程必须自洽」：刚 scaffold 完必须零诊断，
// 缺贴图/缺物品定义/老格式 pack.mcmeta 才会报。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { lintPlan, lintProject, scaffold } from '../src/index.ts';

const SPEC = {
  modId: 'demo',
  modName: '演示模组',
  version: '0.1.0',
  javaPackage: 'com.example.demo',
  mc: '1.21.11',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  pluginVersion: '1.19.7',
  javaMajor: 21,
};
const CONTENT = {
  items: [{ id: 'ruby', name: '红宝石', maxStackSize: 64, rarity: 'common' }],
  blocks: [{ id: 'ruby_block', name: '红宝石块' }],
  recipes: [{ id: 'ruby_block', type: 'shaped', pattern: ['RRR', 'RRR', 'RRR'], key: { R: 'ruby' }, result: { item: 'ruby_block', count: 1 } }],
  lang: { zh_cn: { 'item.demo.ruby': '红宝石' }, en_us: { 'item.demo.ruby': 'Ruby' } },
};
const RES = 'src/main/resources';

async function freshProject() {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-lint-'));
  const root = path.join(box, 'proj');
  await scaffold({ root, spec: SPEC, content: CONTENT, now: () => '2026-12-10T00:00:00.000Z', txid: () => 't1' });
  return { root, done: () => fs.rm(box, { recursive: true, force: true }) };
}

const lint = (root) => lintProject(root, { modId: 'demo', mc: '1.21.11' });
const codes = (diags) => diags.map((d) => d.code);

test('刚 scaffold 完的工程必须自洽：lint 零诊断', async () => {
  const p = await freshProject();
  try {
    const diags = await lint(p.root);
    assert.deepEqual(diags, [], `不该有诊断：${JSON.stringify(diags)}`);
  } finally {
    await p.done();
  }
});

test('模型引用的贴图不存在 → MISSING_TEXTURE', async () => {
  const p = await freshProject();
  try {
    await fs.rm(path.join(p.root, RES, 'assets/demo/textures/item/ruby.png'));
    const diags = await lint(p.root);
    assert.deepEqual(codes(diags), ['MISSING_TEXTURE']);
    assert.equal(diags[0].level, 'error');
    assert.match(diags[0].message, /ruby\.png/);
  } finally {
    await p.done();
  }
});

test('1.21.4+ 的 items/*.json 物品定义缺失 → MISSING_MODEL', async () => {
  const p = await freshProject();
  try {
    await fs.rm(path.join(p.root, RES, 'assets/demo/items/ruby.json'));
    const diags = await lint(p.root);
    assert.ok(codes(diags).includes('MISSING_MODEL'));
    assert.ok(diags.some((d) => d.code === 'MISSING_MODEL' && /items\/ruby\.json/.test(d.message)));
  } finally {
    await p.done();
  }
});

test('pack.mcmeta 用老 pack_format → PACK_FORMAT（warn，不拦）', async () => {
  const p = await freshProject();
  try {
    await fs.writeFile(path.join(p.root, RES, 'pack.mcmeta'), JSON.stringify({ pack: { description: 'x', pack_format: 15 } }));
    const diags = await lint(p.root);
    const pack = diags.find((d) => d.code === 'PACK_FORMAT');
    assert.ok(pack, '应报 PACK_FORMAT');
    assert.equal(pack.level, 'warn');
  } finally {
    await p.done();
  }
});

test('缺一门语言 → LANG_MISSING', async () => {
  const p = await freshProject();
  try {
    await fs.rm(path.join(p.root, RES, 'assets/demo/lang/en_us.json'));
    const diags = await lint(p.root);
    assert.ok(codes(diags).includes('LANG_MISSING'), `实际：${codes(diags)}`);
  } finally {
    await p.done();
  }
});

test('lintPlan：同一资源被两个 owner 声明 → ID_CONFLICT', () => {
  const dup = [
    { rel: `${RES}/assets/demo/items/ruby.json`, policy: 'owned', owner: 'items' },
    { rel: `${RES}/assets/demo/items/ruby.json`, policy: 'owned', owner: 'blocks' },
  ];
  const diags = lintPlan(dup, 'demo');
  assert.deepEqual(codes(diags), ['ID_CONFLICT']);
  assert.equal(diags[0].level, 'error');

  assert.deepEqual(lintPlan([dup[0]], 'demo'), []);
  assert.deepEqual(lintPlan([], 'demo'), []);
});

// 回归：foojay-resolver-convention 0.9.0 里硬引用了 Gradle 8 的 JvmVendorSpec.IBM_SEMERU，
// 在 Gradle 9.x（9.8.2 / 9.9.3 / 9.9.4 实测都验过）上会抛 NoSuchFieldError，整条构建链 0 个任务就失败。
// 这个坑只有真跑一次 gradle build 才会暴露，所以用测试锁死版本，别再退回去。
test('脚手架产物：foojay-resolver-convention 必须是 1.0.0（0.9.0 在 Gradle 9 上必崩）', async () => {
  const p = await freshProject();
  try {
    const text = await fs.readFile(path.join(p.root, 'settings.gradle.kts'), 'utf8');
    assert.match(text, /foojay-resolver-convention"\) version "1\.0\.0"/);
    assert.doesNotMatch(text, /"0\.9\.0"/);

    const props = await fs.readFile(path.join(p.root, 'gradle.properties'), 'utf8');
    assert.match(props, /^minecraft_version=1\.21\.11$/m);
    assert.match(props, /^loader_version=0\.20\.1$/m);
    assert.match(props, /^org\.gradle\.configuration-cache=false$/m);
  } finally {
    await p.done();
  }
});
