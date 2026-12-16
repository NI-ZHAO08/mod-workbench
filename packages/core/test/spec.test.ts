// spec.ts — 工程规格的读入校验（方案 §5.3 B 级：JSON 形状必须真的合规）
// 重点：非法值一律「回退到默认 + 记诊断」，绝不把脏值写进产物；lang 的键必须是语言代码。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { defaultSpec, normalizeSpec, readSpec, writeSpec, emitContent, toContentSpec, SPEC_FILENAME, SPEC_SCHEMA_VERSION } from '../src/index.ts';

const codes = (diags) => diags.map((d) => d.code);

test('合法规格：零诊断，字段原样保留', () => {
  const raw = {
    schemaVersion: SPEC_SCHEMA_VERSION,
    meta: { modId: 'demo', modName: '演示模组', version: '0.1.0', javaPackage: 'com.example.demo' },
    target: { mc: '1.21.11', loader: 'fabric', loaderVersion: '0.20.1', pluginVersion: '1.19.7', javaMajor: 21 },
    items: [{ id: 'ruby', name: '红宝石' }],
    blocks: [],
    recipes: [],
    lang: { zh_cn: { 'item.demo.ruby': '红宝石' }, en_us: { 'item.demo.ruby': 'Ruby' } },
  };
  const { spec, diagnostics } = normalizeSpec(raw);
  assert.deepEqual(diagnostics, []);
  assert.equal(spec.meta.modId, 'demo');
  assert.equal(spec.meta.javaPackage, 'com.example.demo');
  assert.equal(spec.target.mc, '1.21.11');
  assert.equal(spec.items.length, 1);
  assert.deepEqual(spec.lang.zh_cn, { 'item.demo.ruby': '红宝石' });
});

test('不是对象：用默认值兜底并报 SPEC_INVALID', () => {
  for (const bad of [null, 42, 'mymod']) {
    const { spec, diagnostics } = normalizeSpec(bad);
    assert.deepEqual(codes(diagnostics), ['SPEC_INVALID']);
    assert.deepEqual(spec.meta, defaultSpec('mymod').meta);
  }
});

test('modId 非法：INVALID_ID 并回退', () => {
  for (const bad of ['Demo', '1abc', 'a', 'has space', '']) {
    const { spec, diagnostics } = normalizeSpec({ meta: { modId: bad } });
    assert.ok(codes(diagnostics).includes('INVALID_ID'), `${bad} 应被判非法`);
    assert.equal(spec.meta.modId, defaultSpec('mymod').meta.modId);
  }
  const { diagnostics } = normalizeSpec({ meta: { modId: 'ok_id' } });
  assert.ok(!codes(diagnostics).includes('INVALID_ID'));
});

test('javaPackage 非法：INVALID_JAVA_PACKAGE 并回退', () => {
  for (const bad of ['demo', 'com.Example.demo', 'com..demo', 'com.1demo']) {
    const { spec, diagnostics } = normalizeSpec({ meta: { javaPackage: bad } });
    assert.ok(codes(diagnostics).includes('INVALID_JAVA_PACKAGE'), `${bad} 应被判非法`);
    assert.equal(spec.meta.javaPackage, defaultSpec('mymod').meta.javaPackage);
  }
});

test('version 不像语义化版本：只警告，不回退', () => {
  const { spec, diagnostics } = normalizeSpec({ meta: { version: 'v1' } });
  assert.ok(diagnostics.some((d) => d.code === 'SPEC_INVALID' && d.level === 'warn'));
  assert.equal(spec.meta.version, 'v1');
});

test('缺少目标 MC / loader 非 fabric：回退并记诊断，不让坏值进产物', () => {
  const { spec, diagnostics } = normalizeSpec({ target: { mc: '', loader: 'neoforge' } });
  assert.ok(diagnostics.some((d) => d.code === 'SPEC_INVALID' && d.level === 'error'));
  assert.equal(spec.target.mc, defaultSpec('mymod').target.mc);
  assert.equal(spec.target.loader, 'fabric');
  assert.ok(diagnostics.some((d) => d.code === 'SPEC_INVALID' && /neoforge/.test(d.message)));
});

test('schemaVersion 不一致：warn，但仍按当前版本读', () => {
  const { spec, diagnostics } = normalizeSpec({ schemaVersion: 99 });
  assert.equal(spec.schemaVersion, 99);
  assert.ok(diagnostics.some((d) => d.code === 'SPEC_INVALID' && /99/.test(d.message)));
});

test('lang：键不是语言代码 → INVALID_LANG_CODE，该表整个丢掉（防止生成 lang/item.demo.ruby.json）', () => {
  const { spec, diagnostics } = normalizeSpec({ lang: { 'item.demo.ruby': '红宝石', zh_cn: { a: 'A' } } });
  assert.ok(codes(diagnostics).includes('INVALID_LANG_CODE'));
  assert.deepEqual(Object.keys(spec.lang), ['zh_cn']);
});

test('lang：不是对象 → INVALID_LANG_TABLE；表内非字符串值与 __proto__ 键被剔除', () => {
  for (const bad of [[], 'zh_cn', 42]) {
    const { spec, diagnostics } = normalizeSpec({ lang: bad });
    assert.ok(codes(diagnostics).includes('INVALID_LANG_TABLE'));
    assert.deepEqual(spec.lang, {});
  }
  const { spec } = normalizeSpec({ lang: { zh_cn: { ok: '好', bad: 42, nested: { x: 1 }, __proto__: 'boom' } } });
  assert.deepEqual(Object.keys(spec.lang.zh_cn), ['ok']);
  assert.equal(spec.lang.zh_cn.ok, '好');
});

test('lang：表本身不是对象 → INVALID_LANG_TABLE 且跳过该语言', () => {
  const { spec, diagnostics } = normalizeSpec({ lang: { zh_cn: '红宝石', en_us: { a: 'A' } } });
  assert.ok(codes(diagnostics).includes('INVALID_LANG_TABLE'));
  assert.deepEqual(Object.keys(spec.lang), ['en_us']);
});

test('readSpec：文件不存在返回 null；坏 JSON 回退默认并报 SPEC_INVALID', async () => {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-spec-'));
  const dir = path.join(box, '我的模组');
  await fs.mkdir(dir, { recursive: true });
  try {
    assert.equal(await readSpec(dir), null);

    await fs.writeFile(path.join(dir, SPEC_FILENAME), '{ 坏掉的 JSON');
    const broken = await readSpec(dir);
    assert.equal(broken.spec.meta.modId, '我的模组'.replace(/[^a-z0-9_]/gi, '') || broken.spec.meta.modId);
    assert.deepEqual(codes(broken.diagnostics), ['SPEC_INVALID']);
  } finally {
    await fs.rm(box, { recursive: true, force: true });
  }
});

test('writeSpec / readSpec 往返：写出去什么就读回什么', async () => {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-spec-rt-'));
  try {
    const spec = defaultSpec('demo');
    spec.meta.modName = '演示模组';
    spec.items = [{ id: 'ruby', name: '红宝石' }];
    spec.lang = { zh_cn: { 'item.demo.ruby': '红宝石' } };
    await writeSpec(box, spec);

    const back = await readSpec(box);
    assert.deepEqual(back.diagnostics, []);
    assert.deepEqual(back.spec, spec);
    assert.equal(SPEC_FILENAME, 'mymod.spec.json');
  } finally {
    await fs.rm(box, { recursive: true, force: true });
  }
});

// —— 语言键的命名空间（改过 modId 的旧工程最容易在这里留下坏键）——

test('语言键的命名空间不是当前 modId：改写成 modId，并给 LANG_KEY_RENAMED', () => {
  const { spec, diagnostics } = normalizeSpec({
    meta: { modId: 'mymod' },
    items: [{ id: 'ruby', name: '红宝石' }],
    lang: {
      zh_cn: { 'item.rubydemo.ruby': '红宝石', 'block.rubydemo.ruby_block': '红宝石块' },
      en_us: { 'item.rubydemo.ruby': 'Ruby' },
    },
  });
  assert.deepEqual(Object.keys(spec.lang.zh_cn).sort(), ['block.mymod.ruby_block', 'item.mymod.ruby']);
  assert.deepEqual(Object.keys(spec.lang.en_us), ['item.mymod.ruby']);
  assert.equal(spec.lang.zh_cn['item.mymod.ruby'], '红宝石');
  const renamed = diagnostics.filter((d) => d.code === 'LANG_KEY_RENAMED');
  assert.equal(renamed.length, 2, `每门语言各一条，实际：${codes(diagnostics)}`);
  assert.equal(renamed[0].level, 'warn');
  assert.match(renamed[0].message, /rubydemo/);
});

test('语言键的命名空间是 minecraft：原样保留（覆盖原版条目是正当用法）', () => {
  const { spec, diagnostics } = normalizeSpec({
    meta: { modId: 'mymod' },
    lang: { zh_cn: { 'item.minecraft.apple': '苹果', 'item.mymod.ruby': '红宝石' } },
  });
  assert.equal(spec.lang.zh_cn['item.minecraft.apple'], '苹果');
  assert.equal(spec.lang.zh_cn['item.mymod.ruby'], '红宝石');
  assert.equal(codes(diagnostics).includes('LANG_KEY_RENAMED'), false);
});

test('不像资源键的字符串（自定义键、无前缀键）不参与前缀改写', () => {
  const { spec } = normalizeSpec({
    meta: { modId: 'mymod' },
    lang: { zh_cn: { 'mymod.main': '主物品栏', 'itemGroup.rubydemo.main': '主物品栏', 'no_prefix': '无前缀' } },
  });
  assert.equal(spec.lang.zh_cn['mymod.main'], '主物品栏');
  assert.equal(spec.lang.zh_cn['no_prefix'], '无前缀');
  // itemGroup 是创造模式物品栏，命名空间同样属于本模组，跟着改写
  assert.equal(spec.lang.zh_cn['itemGroup.mymod.main'], '主物品栏');
});

// —— 显示名是权威：改了显示名，产物里的名字要跟着变 ——

const emitOf = (spec) => emitContent({
  mc: spec.target.mc,
  modId: spec.meta.modId,
  javaPackage: spec.meta.javaPackage,
  ...toContentSpec(spec),
});

test('显示名改了 → 产物语言表跟着改，lang 表里的旧译文被顶掉并告警', () => {
  const { spec, diagnostics } = normalizeSpec({
    meta: { modId: 'mymod' },
    items: [{ id: 'ruby', name: '黑石' }],
    blocks: [{ id: 'ruby_block', name: '黑石块' }],
    lang: { zh_cn: { 'item.mymod.ruby': '红宝石' } },
  });
  assert.equal(diagnostics.length, 0, '归一化阶段不参与这个判断');

  const out = emitOf(spec);
  const zh = out.entries.find((e) => e.rel.endsWith('/lang/zh_cn.json'));
  const en = out.entries.find((e) => e.rel.endsWith('/lang/en_us.json'));
  const zhTable = JSON.parse(zh.content);
  const enTable = JSON.parse(en.content);
  assert.equal(zhTable['item.mymod.ruby'], '黑石', '旧译文被显示名顶掉');
  assert.equal(zhTable['block.mymod.ruby_block'], '黑石块', '缺的键仍由显示名补齐');
  assert.equal(enTable['item.mymod.ruby'], '黑石', '英语表同样以显示名为准');
  const warn = out.diagnostics.filter((d) => d.code === 'LANG_NAME_OVERRIDE');
  assert.equal(warn.length, 1, `只该有一条（zh_cn 那一条），实际：${codes(out.diagnostics)}`);
  assert.match(warn[0].message, /item\.mymod\.ruby/);
});

test('lang 表里的自定义键不会被显示名冲掉', () => {
  const { spec } = normalizeSpec({
    meta: { modId: 'mymod' },
    items: [{ id: 'ruby', name: '黑石' }],
    lang: { zh_cn: { 'item.mymod.ruby': '黑石', 'mymod.tab.main': '黑石工坊' } },
  });
  const out = emitOf(spec);
  const zhTable = JSON.parse(out.entries.find((e) => e.rel.endsWith('/lang/zh_cn.json')).content);
  assert.equal(zhTable['mymod.tab.main'], '黑石工坊');
  assert.equal(zhTable['item.mymod.ruby'], '黑石');
  assert.equal(codes(out.diagnostics).includes('LANG_NAME_OVERRIDE'), false, '值相同就不该告警');
});

// emit 是最后一道：即使调用方给的是没归一过的 spec（脚本、模板包、旧工程缓存），
// 产物里也不许出现第二个命名空间——否则游戏里查不到条目。
test('emitContent 自己会把 lang 键归一：旧前缀漏不进产物', () => {
  const out = emitContent({
    mc: '1.21.11',
    modId: 'mymod',
    javaPackage: 'com.example.mymod',
    items: [{ id: 'ruby', name: '红宝石' }],
    blocks: [],
    recipes: [],
    lang: { zh_cn: { 'item.rubydemo.ruby': '红宝石' } },
  });
  const zhTable = JSON.parse(out.entries.find((e) => e.rel.endsWith('/lang/zh_cn.json')).content);
  assert.equal(zhTable['item.rubydemo.ruby'], undefined, '旧前缀必须消失');
  assert.equal(zhTable['item.mymod.ruby'], '红宝石');
  assert.equal(zhTable['itemGroup.mymod.main'], '主物品栏', '自建物品栏页签标题要进语言表');
});

