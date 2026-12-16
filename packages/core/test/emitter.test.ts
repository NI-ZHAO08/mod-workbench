// emitter.test.ts —— Emitter SPI v1 契约（packages/core/src/emitter-spi.ts）
//   ① 保真红线：内置 fabric emitter 的产出与直接调 emitContent 逐字节一致
//   ② 契约校验：emitter id / emit / testedTargets / entries（路径、regions、content）
//   ③ 注册表语义：重复注册、未知 id、注销后可重注册
//   ④ 支持矩阵：passed→supported、failed→broken、范围内→experimental、范围外→unsupported
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  comboOfSpec,
  defaultSpec,
  defineEmitter,
  emitContent,
  emitContentWith,
  emitWith,
  emitterSupport,
  fabricEmitter,
  getEmitter,
  listEmitters,
  registerEmitter,
  unregisterEmitter,
  validateEmitEntries
} from '../src/core.ts';

const flat = (extra = {}) => ({
  modId: 'mymod',
  mc: '1.21.11',
  javaPackage: 'com.example.mymod',
  items: [
    { id: 'ruby', name: 'Ruby' },
    { id: 'raw_ruby', name: 'Raw Ruby' }
  ],
  blocks: [{ id: 'ruby_block', name: 'Block' }],
  recipes: [
    {
      id: 'ruby_block',
      type: 'shaped',
      pattern: ['##', '##'],
      key: { '#': 'ruby' },
      result: { item: 'ruby_block', count: 1 }
    }
  ],
  lang: { zh_cn: { 'item.mymod.ruby': '红宝石' } },
  ...extra
});

const snap = (result) =>
  result.entries.map((e) => ({
    rel: e.rel,
    policy: e.policy,
    owner: e.owner,
    regions: e.regions ?? null,
    // 贴图是 Uint8Array，只比长度与前两字节，避免把整张 PNG 塞进断言消息
    content:
      e.content instanceof Uint8Array
        ? `BIN:${e.content.length}:${[...e.content.subarray(0, 2)].join(',')}`
        : e.content
  }));

const FULL_TARGET = {
  mc: '1.21.11',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  pluginVersion: '1.19.7',
  javaMajor: 25
};

test('fabric emitter 已注册且元数据自洽', () => {
  assert.deepEqual(
    listEmitters().map((e) => e.id),
    ['fabric']
  );
  assert.equal(fabricEmitter.id, 'fabric');
  assert.equal(fabricEmitter.version, 1);
  assert.equal(fabricEmitter.supportedRange, '>=1.21');
  assert.equal(fabricEmitter.testedTargets.length, 2);
  assert.ok(fabricEmitter.testedTargets.every((t) => t.status === 'passed' || t.status === 'failed'));
  assert.ok(Object.isFrozen(fabricEmitter));
  assert.ok(Object.isFrozen(fabricEmitter.testedTargets));
  assert.equal(getEmitter('fabric'), fabricEmitter);
});

test('fabric emitter 产出与 emitContent 逐字节一致', () => {
  const spec = flat();
  const direct = emitContent(spec);
  const viaSpi = emitContentWith(spec);
  assert.deepEqual(snap(viaSpi), snap(direct));
  assert.equal(viaSpi.emitter, 'fabric');
  assert.equal(emitWith('fabric', { spec }).entries.length, direct.entries.length);
  // 二进制贴图必须原样保留，不能被契约校验降级成文本
  const tex = direct.entries.filter((e) => e.content instanceof Uint8Array);
  assert.ok(tex.length > 0, '样例工程应当产出占位贴图');
  assert.ok(viaSpi.entries.some((e) => e.content instanceof Uint8Array));
});

test('支持矩阵四态都从 testedTargets 真实推出', () => {
  const combo = comboOfSpec(FULL_TARGET);
  assert.equal(combo.plugin, 'fabric-loom');
  assert.equal(combo.gradle, '9.9.3');
  assert.equal(combo.java, 25);
  assert.equal(emitterSupport('fabric', combo), 'supported');
  assert.equal(emitterSupport('fabric', { ...combo, java: 21 }), 'broken');
  assert.equal(emitterSupport('fabric', { ...combo, mc: '1.22' }), 'experimental');
  assert.equal(emitterSupport('fabric', { ...combo, mc: '1.20.1' }), 'unsupported');
});

test('comboOfSpec 兼容 spec 文件形态与扁平形态', () => {
  const fromFile = comboOfSpec({ target: { mc: '1.21.11', loaderVersion: '0.20.1', pluginVersion: '1.19.7', javaMajor: 25 } });
  const fromFlat = comboOfSpec(FULL_TARGET);
  assert.deepEqual(fromFile, fromFlat);
  // 缺字段时用缺省值补齐，不能让 combo 里出现 undefined 导致矩阵永远判 experimental
  const bare = comboOfSpec({ mc: '1.21.11' });
  assert.equal(bare.gradle, '9.9.3');
  assert.equal(bare.java, 21);
  assert.equal(bare.mappings, 'mojang');
  assert.equal(typeof comboOfSpec(defaultSpec('mymod')).mc, 'string');
  assert.equal(comboOfSpec(defaultSpec('mymod')).mc, '1.21.11');
});

test('defineEmitter 拦下不合规定义', () => {
  const cases = [
    ['非对象', null],
    ['id 大写', { id: 'Bad', emit() {} }],
    ['id 空', { id: '', emit() {} }],
    ['缺 emit', { id: 'ok1' }],
    ['emit 不是函数', { id: 'ok2', emit: 'nope' }],
    ['testedTargets 不是数组', { id: 'ok3', emit() {}, testedTargets: {} }],
    ['testedTargets 缺字段', { id: 'ok4', emit() {}, testedTargets: [{ mc: '1.21.11' }] }],
    [
      'status 非法',
      {
        id: 'ok5',
        emit() {},
        testedTargets: [
          { mc: '1.21.11', loader: 'fabric', loaderVersion: '1', plugin: 'p', pluginVersion: '1', gradle: '9', java: 21, mappings: 'm', status: 'maybe' }
        ]
      }
    ]
  ];
  for (const [name, def] of cases) {
    assert.throws(
      () => defineEmitter(def),
      (err) => err.code === 'EMITTER_INVALID',
      `${name} 应当被拦下`
    );
  }
});

test('注册表：重复注册 / 未知 id / 注销后可重注册', () => {
  assert.throws(
    () => registerEmitter({ id: 'fabric', emit: () => ({ entries: [] }) }),
    (err) => err.code === 'EMITTER_EXISTS'
  );
  assert.throws(
    () => getEmitter('forge'),
    (err) => err.code === 'EMITTER_NOT_FOUND'
  );
  const neo = registerEmitter({
    id: 'neo-forge',
    label: 'NeoForge',
    supportedRange: '>=1.21',
    emit: () => ({ entries: [{ rel: 'a.txt', policy: 'owned', content: 'hi' }], diagnostics: [] })
  });
  assert.equal(neo.label, 'NeoForge');
  assert.deepEqual(
    listEmitters().map((e) => e.id),
    ['fabric', 'neo-forge']
  );
  assert.equal(emitWith('neo-forge', {}).entries[0].owner, 'neo-forge');
  assert.equal(unregisterEmitter('neo-forge'), true);
  assert.equal(unregisterEmitter('neo-forge'), false);
  assert.deepEqual(
    listEmitters().map((e) => e.id),
    ['fabric']
  );
});

test('validateEmitEntries 拦下危险/歧义条目', () => {
  const cases = [
    ['不是数组', 'x'],
    ['缺 rel', [{ policy: 'owned', content: 'x' }]],
    ['空 rel', [{ rel: '  ', policy: 'owned', content: 'x' }]],
    ['越界 rel', [{ rel: '../escape.txt', policy: 'owned', content: 'x' }]],
    ['绝对 rel', [{ rel: '/etc/passwd', policy: 'owned', content: 'x' }]],
    ['盘符 rel', [{ rel: 'C:/Windows/x.txt', policy: 'owned', content: 'x' }]],
    ['policy 非法', [{ rel: 'a.json', policy: 'whatever', content: 'x' }]],
    ['缺 content', [{ rel: 'a.json', policy: 'owned' }]],
    ['merge 没 regions', [{ rel: 'a.json', policy: 'merge', content: 'x' }]],
    ['merge 空 regions', [{ rel: 'a.json', policy: 'merge', regions: {} }]],
    ['区域名非法', [{ rel: 'a.json', policy: 'merge', regions: { 'Bad Name': 'x' } }]],
    ['区域内容非字符串', [{ rel: 'a.json', policy: 'merge', regions: { items: 1 } }]],
    ['非 merge 带 regions', [{ rel: 'a.json', policy: 'owned', content: 'x', regions: { items: 'y' } }]]
  ];
  for (const [name, entries] of cases) {
    assert.throws(
      () => validateEmitEntries(entries, 'tx'),
      (err) => err.code === 'EMITTER_INVALID',
      `${name} 应当被拦下`
    );
  }
  // 同一个文件被声明两次是冲突，不是「后写覆盖」
  assert.throws(
    () =>
      validateEmitEntries(
        [
          { rel: 'a.json', policy: 'owned', content: 'x' },
          { rel: './a.json', policy: 'owned', content: 'y' }
        ],
        'tx'
      ),
    (err) => err.code === 'EMITTER_DUPLICATE_REL'
  );
});

test('validateEmitEntries 规范化路径并补 owner', () => {
  const out = validateEmitEntries(
    [
      { rel: 'assets\\mymod\\items\\ruby.json', policy: 'owned', content: '{}' },
      { rel: './src/main/resources/pack.mcmeta', policy: 'owned', content: '{}' },
      { rel: 'registry/ModItems.java', policy: 'merge', regions: { items: 'A' } }
    ],
    'tx'
  );
  assert.deepEqual(
    out.map((e) => e.rel),
    ['assets/mymod/items/ruby.json', 'src/main/resources/pack.mcmeta', 'registry/ModItems.java']
  );
  assert.equal(out[0].owner, 'tx');
  assert.deepEqual(out[2].regions, { items: 'A' });
  assert.equal(out[2].content, undefined);
  // 不修改调用方传进来的数组
  assert.equal(Object.isFrozen(out[2].regions), false);
});

test('emitWith 校验 emitter 返回形状（含 async 拒绝与诊断项形状）', () => {
  registerEmitter({
    id: 'no-entries',
    emit: () => ({ diagnostics: [] })
  });
  assert.throws(
    () => emitWith('no-entries', {}),
    (err) => err.code === 'EMITTER_INVALID'
  );

  registerEmitter({
    id: 'async-emitter',
    emit: async () => ({ entries: [] })
  });
  assert.throws(
    () => emitWith('async-emitter', {}),
    (err) => err.code === 'EMITTER_INVALID'
  );

  registerEmitter({
    id: 'bad-diag',
    emit: () => ({ entries: [], diagnostics: [{ level: 'fatal', code: 'X' }] })
  });
  assert.throws(
    () => emitWith('bad-diag', {}),
    (err) => err.code === 'EMITTER_INVALID'
  );

  registerEmitter({
    id: 'ok-diag',
    emit: () => ({ entries: [], diagnostics: [{ level: 'warn', code: 'SOMETHING', message: 'x' }] })
  });
  const out = emitWith('ok-diag', {});
  assert.equal(out.emitter, 'ok-diag');
  assert.equal(out.diagnostics.length, 1);
  assert.equal(out.diagnostics[0].level, 'warn');

  for (const id of ['no-entries', 'async-emitter', 'bad-diag', 'ok-diag']) unregisterEmitter(id);
  assert.deepEqual(
    listEmitters().map((e) => e.id),
    ['fabric']
  );
});
