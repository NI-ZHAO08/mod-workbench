// generate.ts — 生成主流程：决策落地、幂等、清单、dryRun、路径越界
// 方案 v2.1 第 1.4 节（幂等 5 条）+ 第 11 节回归清单里的「文件策略 8 项」「幂等与事务 6 项」。
// 这是集成测试：真的建目录、真的写文件、真的读回清单。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { emitContent, runGenerate, scaffold, sha256, toContentSpec, toScaffoldSpec } from '../src/index.ts';

const NOW = '2026-12-10T00:00:00.000Z';
const MARK = (kind, id) => `    // @gen:${kind} ${id}`;
const TEMPLATE = ['class ModItems {', MARK('start', 'items'), MARK('end', 'items'), '}', ''].join('\n');

async function sandbox() {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-gen-'));
  const root = path.join(box, 'proj');
  const work = path.join(root, '.modwork');
  await fs.mkdir(root, { recursive: true });
  let seq = 0;
  const run = (over = {}) =>
    runGenerate({
      root,
      workRoot: '.modwork',
      targetId: 'demo',
      now: () => NOW,
      txid: () => `tx-${++seq}`,
      ...over,
    });
  return {
    root,
    work,
    run,
    manifestFile: path.join(work, 'managed', 'demo.json'),
    readManifestText: () => fs.readFile(path.join(work, 'managed', 'demo.json'), 'utf8'),
    read: (rel) => fs.readFile(path.join(root, rel), 'utf8'),
    exists: async (rel) => {
      try {
        await fs.stat(path.join(root, rel));
        return true;
      } catch {
        return false;
      }
    },
    done: () => fs.rm(box, { recursive: true, force: true }),
  };
}

const owned = (rel, content) => ({ rel, policy: 'owned', owner: 'test', content });
const seed = (rel, content) => ({ rel, policy: 'seed', owner: 'test', content });

test('首次生成：全部 create，文件落地，清单记录 sha256', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('a.txt', 'A'), owned('b.txt', 'B')] });
    assert.equal(r.committed, true);
    assert.equal(r.manifestChanged, true);
    assert.deepEqual(r.outcomes.map((o) => o.action), ['create', 'create']);
    assert.equal(await s.read('a.txt'), 'A');
    assert.equal(await s.read('b.txt'), 'B');
    const m = JSON.parse(await s.readManifestText());
    assert.equal(m.records['a.txt'].sha256AfterWrite, sha256('A'));
    assert.equal(m.records['a.txt'].policy, 'owned');
    assert.equal(m.records['a.txt'].lastContentChangeAt, NOW);
  } finally {
    await s.done();
  }
});

test('连续两次生成：动作是 unchanged，清单字节零差异（§1.4.3 + §11）', async () => {
  const s = await sandbox();
  try {
    const entries = [owned('a.txt', 'A')];
    await s.run({ entries });
    const before = await s.readManifestText();
    const beforeStat = await fs.stat(s.manifestFile);

    // 第二次连 now 都换掉：证明「没有 Operation 就不写清单」，而不是靠时间戳巧合
    const r = await s.run({ entries, now: () => '2027-01-01T00:00:00.000Z' });
    assert.equal(r.committed, false);
    assert.equal(r.manifestChanged, false);
    assert.equal(r.outcomes[0].action, 'unchanged');

    const after = await s.readManifestText();
    assert.equal(after, before, '清单必须逐字节一致');
    const afterStat = await fs.stat(s.manifestFile);
    assert.equal(afterStat.mtimeMs, beforeStat.mtimeMs, '清单连 mtime 都不该变');
  } finally {
    await s.done();
  }
});

test('内容变化：动作 update，清单同步新 sha256', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    const r = await s.run({ entries: [owned('a.txt', 'A2')] });
    assert.equal(r.outcomes[0].action, 'update');
    assert.equal(await s.read('a.txt'), 'A2');
    const m = JSON.parse(await s.readManifestText());
    assert.equal(m.records['a.txt'].sha256AfterWrite, sha256('A2'));
  } finally {
    await s.done();
  }
});

test('用户改了 owned 文件：USER_EDIT_CONFLICT，绝不覆盖', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    await fs.writeFile(path.join(s.root, 'a.txt'), '用户手改的内容');
    const r = await s.run({ entries: [owned('a.txt', 'A')] });
    assert.equal(r.outcomes[0].action, 'conflict');
    assert.equal(r.outcomes[0].code, 'USER_EDIT_CONFLICT');
    assert.equal(await s.read('a.txt'), '用户手改的内容');
    const warn = r.diagnostics.find((d) => d.code === 'USER_EDIT_CONFLICT');
    assert.equal(warn?.level, 'warn');
  } finally {
    await s.done();
  }
});

test('清单丢失：同名文件存在但不在清单里 → UNMANAGED_COLLISION，不覆盖', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    await fs.rm(s.manifestFile, { force: true });
    await fs.writeFile(path.join(s.root, 'a.txt'), '别动我');
    const r = await s.run({ entries: [owned('a.txt', 'A')] });
    assert.equal(r.outcomes[0].action, 'skip');
    assert.equal(r.outcomes[0].code, 'UNMANAGED_COLLISION');
    assert.equal(await s.read('a.txt'), '别动我');
  } finally {
    await s.done();
  }
});

test('从计划里移除 owned 文件：trash 掉、清单删记录、trash 目录不残留', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A'), owned('keep.txt', 'K')] });
    const r = await s.run({ entries: [owned('keep.txt', 'K')] });
    assert.equal(r.outcomes.find((o) => o.rel === 'a.txt').action, 'trash');
    assert.equal(await s.exists('a.txt'), false);
    assert.equal(await s.exists('keep.txt'), true);
    const m = JSON.parse(await s.readManifestText());
    assert.equal(m.records['a.txt'], undefined);
    const trash = await fs.readdir(path.join(s.work, 'trash')).catch(() => []);
    assert.deepEqual(trash, [], 'trash 目录必须清空');
  } finally {
    await s.done();
  }
});

test('seed 文件变成孤儿：保留并报 SEED_ORPHAN_KEPT（§8.2 要求可追溯）', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [seed('t.png', 'PNG')] });
    const r = await s.run({ entries: [] });
    const o = r.outcomes.find((x) => x.rel === 't.png');
    assert.equal(o.action, 'skip');
    assert.equal(o.code, 'SEED_ORPHAN_KEPT');
    assert.equal(await s.read('t.png'), 'PNG', '占位资产不许自动删');
    const info = r.diagnostics.find((d) => d.code === 'SEED_ORPHAN_KEPT');
    assert.equal(info?.level, 'info');
  } finally {
    await s.done();
  }
});

test('merge 文件：二次生成只换区域体，区域外用户代码原样保留', async () => {
  const s = await sandbox();
  try {
    const first = { rel: 'ModItems.java', policy: 'merge', owner: 'items', content: TEMPLATE, regions: { items: 'A' } };
    await s.run({ entries: [first] });
    const withUserCode = (await s.read('ModItems.java')).replace('class ModItems {', 'class ModItems {\n  // 用户自己加的方法');
    await fs.writeFile(path.join(s.root, 'ModItems.java'), withUserCode);

    const r = await s.run({ entries: [{ ...first, regions: { items: 'B' } }] });
    assert.equal(r.outcomes[0].action, 'merge');
    const after = await s.read('ModItems.java');
    assert.ok(after.includes('用户自己加的方法'), '区域外必须保留');
    assert.ok(after.includes('B'), '区域体要更新');
    assert.ok(!after.includes('\nA\n'), '旧的区域体要消失');
  } finally {
    await s.done();
  }
});

test('用户改了区域体内部：REGION_EDIT_CONFLICT，不覆盖', async () => {
  const s = await sandbox();
  try {
    const entry = { rel: 'ModItems.java', policy: 'merge', owner: 'items', content: TEMPLATE, regions: { items: 'A' } };
    await s.run({ entries: [entry] });
    const hacked = (await s.read('ModItems.java')).replace('    A', '    HACKED');
    await fs.writeFile(path.join(s.root, 'ModItems.java'), hacked);

    const r = await s.run({ entries: [{ ...entry, regions: { items: 'C' } }] });
    assert.equal(r.outcomes[0].action, 'conflict');
    assert.equal(r.outcomes[0].code, 'REGION_EDIT_CONFLICT');
    assert.ok((await s.read('ModItems.java')).includes('HACKED'));
    assert.equal(r.diagnostics.find((d) => d.code === 'REGION_EDIT_CONFLICT')?.level, 'warn');
  } finally {
    await s.done();
  }
});

test('从计划里移除 merge 文件：只清空区域，文件本身保留（§1.2 第 12 行）', async () => {
  const s = await sandbox();
  try {
    const entry = { rel: 'ModItems.java', policy: 'merge', owner: 'items', content: TEMPLATE, regions: { items: 'A' } };
    await s.run({ entries: [entry] });
    const r = await s.run({ entries: [] });
    assert.equal(r.outcomes[0].action, 'keep');
    assert.equal(r.outcomes[0].code, undefined);
    assert.ok(r.diagnostics.some((d) => d.code === 'REGION_CLEARED'));
    const text = await s.read('ModItems.java');
    assert.ok(text.includes('class ModItems {'), '文件本身必须保留');
    assert.ok(!text.includes('\n    A\n'), '区域体要清空');
  } finally {
    await s.done();
  }
});

test('dryRun：不写文件、不写清单，只报 DRY_RUN', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('a.txt', 'A')], dryRun: true });
    assert.equal(r.committed, false);
    assert.equal(r.manifestChanged, false);
    assert.equal(await s.exists('a.txt'), false);
    assert.equal(await s.exists('.modwork/managed/demo.json'), false);
    assert.ok(r.diagnostics.some((d) => d.code === 'DRY_RUN'));
  } finally {
    await s.done();
  }
});

test('路径越界：../ 一律 skip PATH_ESCAPE，diagnostics 报 error', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('../outside.txt', 'X')] });
    assert.equal(r.outcomes[0].action, 'skip');
    assert.equal(r.outcomes[0].code, 'PATH_ESCAPE');
    assert.equal(r.diagnostics.find((d) => d.code === 'PATH_ESCAPE')?.level, 'error');
    assert.equal(await s.exists('../outside.txt'), false);
  } finally {
    await s.done();
  }
});

test('Golden：真实 spec 的 FilePlan 顺序与关键字节（§10.4 第一条）', async () => {
  const spec = {
    mc: '1.21.11',
    modId: 'demo',
    modName: '演示模组',
    version: '0.1.0',
    javaPackage: 'com.example.demo',
    items: [
      { id: 'ruby', name: '红宝石', maxStackSize: 64, rarity: 'common' },
      { id: 'raw_ruby', name: '粗红宝石', maxStackSize: 64, rarity: 'common' },
    ],
    blocks: [{ id: 'ruby_block', name: '红宝石块' }],
    recipes: [
      { id: 'ruby_block', type: 'shaped', pattern: ['RRR', 'RRR', 'RRR'], key: { R: 'ruby' }, result: { item: 'ruby_block', count: 1 } },
    ],
    lang: { zh_cn: { 'item.demo.ruby': '红宝石' } },
  };
  const { entries } = emitContent(spec);
  assert.deepEqual(entries.map((e) => e.rel), [
    'src/main/resources/assets/demo/items/ruby.json',
    'src/main/resources/assets/demo/models/item/ruby.json',
    'src/main/resources/assets/demo/textures/item/ruby.png',
    'src/main/resources/assets/demo/items/raw_ruby.json',
    'src/main/resources/assets/demo/models/item/raw_ruby.json',
    'src/main/resources/assets/demo/textures/item/raw_ruby.png',
    'src/main/resources/assets/demo/blockstates/ruby_block.json',
    'src/main/resources/assets/demo/models/block/ruby_block.json',
    'src/main/resources/assets/demo/models/item/ruby_block.json',
    'src/main/resources/assets/demo/items/ruby_block.json',
    'src/main/resources/assets/demo/textures/block/ruby_block.png',
    'src/main/resources/data/demo/loot_table/blocks/ruby_block.json',
    'src/main/java/com/example/demo/registry/ModBlocks.java',
    'src/main/java/com/example/demo/registry/ModItems.java',
    'src/main/java/com/example/demo/registry/ModItemGroups.java',
    'src/main/resources/assets/demo/lang/zh_cn.json',
    'src/main/resources/assets/demo/lang/en_us.json',
    'src/main/resources/data/demo/recipe/ruby_block.json',
    'src/main/resources/data/demo/advancement/recipes/ruby_block.json',
  ]);
  assert.deepEqual(entries.map((e) => e.policy), [
    'owned', 'owned', 'seed', 'owned', 'owned', 'seed',
    'owned', 'owned', 'owned', 'owned', 'seed', 'owned',
    'merge', 'merge', 'merge', 'owned', 'owned', 'owned', 'owned',
  ]);
  assert.ok(emitContent(spec).diagnostics.some(d => d.code === 'PACK_META_SKIPPED'));
  assert.deepEqual(JSON.parse(entries.at(-1).content).rewards.recipes,['demo:ruby_block']);
  const java = entries.find((e) => e.rel.endsWith('ModItems.java'));
  // 骨架也进区域：老工程 merge 时区域外永远是旧代码，注册行不能引用区域外不存在的 helper
  assert.deepEqual(Object.keys(java.regions), ['items-imports', 'items']);
  assert.ok(java.regions['items-imports'].includes('import net.minecraft.resources.ResourceKey;'));
  // helper 与注册行同区：区域外只留类声明，老工程合并时才不会引用不存在的 helper
  assert.ok(java.regions.items.includes('private static ResourceKey<Item> itemKey('));
  assert.ok(java.regions.items.includes('private static Item register('));
  assert.ok(java.regions.items.includes('.setId(itemKey("ruby"))'));
  assert.ok(java.regions.items.includes('Item RUBY = register("ruby"'));
  assert.ok(java.regions.items.includes('Item RAW_RUBY = register("raw_ruby"'));

  // 自建物品栏页签走 Fabric API 的 FabricItemGroup（直接 Registry.register 原版
  // CreativeModeTab 会撞 "Registry is already frozen"），页签标题进语言表
  const groups = entries.find((e) => e.rel.endsWith('ModItemGroups.java'));
  assert.ok(groups, '应该生成 ModItemGroups.java');
  assert.deepEqual(Object.keys(groups.regions), ['icon', 'entries']);
  assert.ok(groups.regions.icon.includes('.icon(() -> new ItemStack(ModItems.RUBY))'));
  assert.ok(groups.regions.entries.includes('entries.accept(ModItems.RUBY);'));
  assert.ok(groups.regions.entries.includes('entries.accept(ModBlocks.RUBY_BLOCK);'));
  const zh = entries.find((e) => e.rel.endsWith('lang/zh_cn.json'));
  assert.equal(JSON.parse(zh.content)['itemGroup.demo.main'], spec.modName);
});

test('真实链路：scaffold 连续两次，业务文件与清单逐字节零差异（§1.4 / §11）', async () => {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-scaffold-'));
  const root = path.join(box, 'proj');
  const spec = {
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
  const content = {
    items: [{ id: 'ruby', name: '红宝石', maxStackSize: 64, rarity: 'common' }],
    blocks: [],
    recipes: [],
    lang: { zh_cn: { 'item.demo.ruby': '红宝石' } },
  };
  let seq = 0;
  const txid = () => `sc-${++seq}`;
  try {
    const first = await scaffold({ root, spec, content, now: () => NOW, txid });
    assert.equal(first.committed, true, '首次必须真写');

    const manifestFile = path.join(root, '.modwork', 'managed', 'fabric-1.21.11.json');
    const manifestBefore = await fs.readFile(manifestFile, 'utf8');
    const rels = [...new Set(first.outcomes.map((o) => o.rel))];
    const snapshot = async () => {
      const out = {};
      for (const rel of rels) {
        out[rel] = await fs.readFile(path.join(root, rel)).then(sha256).catch(() => '(missing)');
      }
      return out;
    };
    const before = await snapshot();

    const second = await scaffold({ root, spec, content, now: () => NOW, txid });
    assert.equal(second.committed, false, '第二次不该有任何写入');
    const moved = second.outcomes.filter(
      (o) => o.action !== 'unchanged' && !(o.action === 'skip' && o.code === 'SEED_KEPT'),
    );
    assert.deepEqual(moved, [], '除 seed 的 SEED_KEPT 外不许有动作');
    assert.deepEqual(await snapshot(), before, '业务文件零差异');
    assert.equal(await fs.readFile(manifestFile, 'utf8'), manifestBefore, '清单零差异');
  } finally {
    await fs.rm(box, { recursive: true, force: true });
  }
});

test('裸 FilePlan（merge 只给区域、没有整文件模板）→ MERGE_TEMPLATE_MISSING，不凭空造 Java 文件', async () => {
  const s = await sandbox();
  try {
    const { entries } = emitContent({
      mc: '1.21.11',
      modId: 'demo',
      modName: '演示模组',
      version: '0.1.0',
      javaPackage: 'com.example.demo',
      items: [{ id: 'ruby', name: '红宝石', maxStackSize: 64, rarity: 'common' }],
      blocks: [],
      recipes: [],
      lang: {},
    });
    const r = await s.run({ entries });
    const java = r.outcomes.find((o) => o.rel.endsWith('ModItems.java'));
    assert.equal(java.action, 'skip');
    assert.equal(java.code, 'MERGE_TEMPLATE_MISSING');
    assert.equal(await s.exists('src/main/java/com/example/demo/registry/ModItems.java'), false);
    assert.equal(r.diagnostics.find((d) => d.code === 'MERGE_TEMPLATE_MISSING')?.level, 'error');
  } finally {
    await s.done();
  }
});

test('工程目录还不存在：自动建出来，不抛 realpath ENOENT（§11 四）', async () => {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-newroot-'));
  try {
    const root = path.join(box, 'a', 'b', 'proj');
    const r = await runGenerate({
      root,
      workRoot: '.modwork',
      targetId: 'demo',
      entries: [owned('a.txt', 'A')],
      now: () => NOW,
      txid: () => 't1',
    });
    assert.equal(r.committed, true);
    assert.equal(await fs.readFile(path.join(root, 'a.txt'), 'utf8'), 'A');
  } finally {
    await fs.rm(box, { recursive: true, force: true });
  }
});
