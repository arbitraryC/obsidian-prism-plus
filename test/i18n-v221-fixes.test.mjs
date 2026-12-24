import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function loadHostI18nRuntime() {
  const src = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  const revSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'reverse-patterns.js'), 'utf8');
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const sandbox = { window: {}, globalThis: null, console, setTimeout, clearTimeout, Date, WeakMap, WeakSet, Set, Map };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(revSrc, sandbox);
  vm.runInNewContext(src, sandbox);
  return { factory: sandbox.__agPrismHostI18nFactory, dict };
}

test('host-i18n handles split Message from nodes and progressive -ing step verbs', () => {
  const { factory, dict } = loadHostI18nRuntime();
  const engine = factory.createHostI18nEngine(dict, { direction: 'forward' });

  assert.equal(engine.translateText('Message from Image 1 Editor ('), '消息来自 Image 1 Editor (');
  assert.equal(engine.translateText('Message from Image 1 Editor (image-generator)'), '来自 Image 1 Editor (image-generator) 的消息');
  assert.equal(engine.translateText('Message from'), '消息来自');

  assert.equal(engine.translateText('Editing edited_livestream_backgrounds.md'), '正在编辑 edited_livestream_backgrounds.md');
  assert.equal(engine.translateText('Reading src/app.js'), '正在读取 src/app.js');
  assert.equal(engine.translateText('Running npm test'), '正在运行 npm test');
  assert.equal(engine.translateText('Writing output.json'), '正在写入 output.json');
  assert.equal(engine.translateText('Searching foo'), '正在搜索 foo');
  assert.equal(engine.translateText('Analyzing bar.ts'), '正在分析 bar.ts');
  assert.equal(engine.translateText('Viewing index.html'), '正在查看 index.html');
  assert.equal(engine.translateText('Exploring src/'), '正在探索 src/');
  assert.equal(engine.translateText('Creating test.mjs'), '正在创建 test.mjs');
  assert.equal(engine.translateText('Updating config.json'), '正在更新 config.json');
  assert.equal(engine.translateText('Deleting old.js'), '正在删除 old.js');
  assert.equal(engine.translateText('Listing files'), '正在列出 files');
  assert.equal(engine.translateText('Checking status'), '正在检查 status');
  assert.equal(engine.translateText('Fetching metadata'), '正在获取 metadata');

  assert.equal(factory.isStepPlainTextAllowed('Editing edited_livestream_backgrounds.md'), true);
  assert.equal(factory.isStepPlainTextAllowed('Reading src/app.js'), true);
  assert.equal(factory.isStepPlainTextAllowed('Writing output.json'), true);
  assert.equal(factory.isStepPlainTextAllowed('Fetching metadata'), true);
});

test('host-i18n skips artifact-row titles like Edited Livestream Backgrounds', () => {
  const { factory, dict } = loadHostI18nRuntime();
  const makeEl = (tag, attrs = {}, parent = null) => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      className: attrs.class || '',
      attributes: { ...attrs },
      parentElement: parent,
      parentNode: parent,
      firstChild: null,
      firstElementChild: null,
      nextSibling: null,
      nextElementSibling: null,
      isConnected: true,
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); },
      setAttribute(k, v) { this.attributes[k] = String(v); },
      removeAttribute(k) { delete this.attributes[k]; },
      querySelectorAll() { return []; },
      querySelector() { return null; },
    };
    return el;
  };
  const body = makeEl('body');
  const docEl = makeEl('html');
  body.parentElement = docEl;
  body.parentNode = docEl;
  const artifactBtn = makeEl('button', { 'data-testid': 'artifact-row' }, body);
  const labelSpan = makeEl('span', { class: 'agy-hover-label' }, artifactBtn);
  const textNode = {
    nodeType: 3,
    nodeValue: 'Edited Livestream Backgrounds',
    parentElement: labelSpan,
    parentNode: labelSpan,
    isConnected: true,
    previousSibling: null,
    nextSibling: null,
  };
  labelSpan.firstChild = textNode;
  artifactBtn.firstChild = labelSpan;
  artifactBtn.firstElementChild = labelSpan;
  body.firstChild = artifactBtn;
  body.firstElementChild = artifactBtn;

  const doc = {
    documentElement: docEl,
    body,
    readyState: 'complete',
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    createTreeWalker() {
      const nodes = [artifactBtn, labelSpan, textNode];
      let idx = -1;
      return { nextNode() { idx += 1; return idx < nodes.length ? nodes[idx] : null; } };
    },
  };
  const win = { document: doc, MutationObserver: null, setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
  const handle = factory.mountHostI18n({ win, doc, dict, mode: 'on' });
  handle.scan();
  assert.equal(textNode.nodeValue, 'Edited Livestream Backgrounds');
  handle.destroy();
});

test('partitions-ui localizes relative time units with backward compatibility', () => {
  const src = fs.readFileSync(path.join(ROOT, 'vendor', 'project-partitions', 'partitions-ui.js'), 'utf8');
  const ctx = { window: {}, globalThis: null, Date, Math, Object, String, Number, Array, JSON, Set, Map, setTimeout };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(src, ctx);
  const ui = ctx.__agPrismProjectPartitionsUi;
  const now = Date.now();

  assert.equal(ui.formatRelativeTime(now - 5 * 60_000, ui.I18N['zh-CN']), '5分钟');
  assert.equal(ui.formatRelativeTime(now - 19 * 3600_000, ui.I18N['zh-CN']), '19小时');
  assert.equal(ui.formatRelativeTime(now - 13 * 86400_000, ui.I18N['zh-CN']), '13天');
  assert.equal(ui.formatRelativeTime(now - 10_000, ui.I18N['zh-CN']), '刚刚');

  assert.equal(ui.formatRelativeTime(now - 5 * 60_000, ui.I18N.en), '5m');
  assert.equal(ui.formatRelativeTime(now - 19 * 3600_000, ui.I18N.en), '19h');
  assert.equal(ui.formatRelativeTime(now - 13 * 86400_000, ui.I18N.en), '13d');

  // Backward compatibility: string arg defaults to m/h/d
  assert.equal(ui.formatRelativeTime(now - 19 * 3600_000, 'now'), '19h');
  assert.equal(ui.formatRelativeTime(now - 10_000, '刚刚'), '刚刚');
});

test('tool-step-verbs includes progressive -ing verbs across all locales', () => {
  const src = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'tool-step-verbs.js'), 'utf8');
  const ctx = { window: {}, globalThis: null };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.runInNewContext(src, ctx);
  const mod = ctx.__agPrismToolStepVerbs;
  assert.equal(mod.lookupStaticToolVerb('Editing', 'zh-CN'), '正在编辑');
  assert.equal(mod.lookupStaticToolVerb('Reading', 'zh-CN'), '正在读取');
  assert.equal(mod.lookupStaticToolVerb('Writing', 'zh-CN'), '正在写入');
  assert.equal(mod.lookupStaticToolVerb('Fetching', 'zh-CN'), '正在获取');
  assert.equal(mod.lookupStaticToolVerb('Editing', 'zh-TW'), '正在編輯');
  assert.equal(mod.lookupStaticToolVerb('Editing', 'ja'), '編集中');
});
