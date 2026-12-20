import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

test('schema defaults, validators, and fresh install config', () => {
  const schema = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));

  assert.equal(schema.PRISM_PLUS_BINDING, '__agPrismPlusCall');
  assert.equal(schema.DEFAULT_CONFIG.palette, 'obsidian');
  assert.equal(schema.DEFAULT_CONFIG.hakimiPetMode, 'dynamic');
  assert.equal(schema.DEFAULT_CONFIG.weatherCity, '西安');
  assert.equal(schema.DEFAULT_CONFIG.weatherDay, 'today');
  assert.equal(schema.DEFAULT_CONFIG.modelCategoryTabs, true);
  assert.equal(schema.DEFAULT_CONFIG.inlineDiffEnabled, true);
  assert.equal(schema.DEFAULT_CONFIG.geminiPetEnabled, true);
  assert.equal(schema.DEFAULT_CONFIG.bookmarksEnabled, true);
  assert.equal(schema.DEFAULT_CONFIG.showWeather, true);
  assert.equal(schema.DEFAULT_CONFIG.hostLocalization, 'on');
  assert.equal(schema.DEFAULT_CONFIG.sidebarLiquidGlass, true);
  assert.equal(schema.DEFAULT_CONFIG.glass12Config, '');

  assert.equal(schema.validateConfigEntry('glass12Config', ''), true);
  assert.equal(schema.validateConfigEntry('glass12Config', '{"enabled":true,"preset":"crystal"}'), true);
  assert.equal(schema.validateConfigEntry('glass12Config', 'not-json'), false);
  assert.equal(schema.validateConfigEntry('glass12Config', '[]'), false);
  assert.equal(schema.validateConfigEntry('glass12Config', 'null'), false);
  assert.equal(schema.validateConfigEntry('glass12Config', '{"a":"x\ny"}'), false);
  assert.equal(schema.validateConfigEntry('glass12Config', 'x'.repeat(8193)), false);

  assert.equal(schema.validateConfigEntry('hakimiPetMode', 'kanagawa'), true);
  assert.equal(schema.validateConfigEntry('hakimiPetMode', 'invalid'), false);
  assert.equal(schema.validateConfigEntry('weatherDay', 'tomorrow'), true);
  assert.equal(schema.validateConfigEntry('weatherDay', 'nextweek'), false);
  assert.equal(schema.validateConfigEntry('weatherCity', '西安'), true);
  assert.equal(schema.validateConfigEntry('weatherCity', 'a\nb'), false);
  assert.equal(schema.validateConfigEntry('darkAuraStyle', 'prism'), true);
  assert.equal(schema.validateConfigEntry('darkAuraStyle', 'neon'), false);

  const reconciled = schema.reconcileConfigAliases({
    weatherCity: '  \n\t  ',
    inlineDiffEnabled: 'off',
    modelCategoryTabs: 'false',
    showWeather: 'on',
    darkAuraStyle: 'neon',
  });
  assert.equal(reconciled.weatherCity, '西安');
  assert.equal(reconciled.inlineDiffEnabled, false);
  assert.equal(reconciled.modelCategoryTabs, false);
  assert.equal(reconciled.showWeather, true);
  assert.equal(reconciled.darkAuraStyle, 'prism');

  const fresh = schema.createFreshInstallConfig();
  assert.equal(fresh.language, 'zh-CN');
  assert.equal(fresh.palette, 'obsidian');
  assert.equal(fresh.mascot, 'off');
  assert.equal(fresh.periodicModelPicker, 'off');
  assert.equal(fresh.sidebarStudio, 'off');
  assert.equal(fresh.homeLayout, 'classic');
  assert.equal(fresh.homeGlow, true);
  assert.equal(fresh.homeRipple, true);
  assert.equal(fresh.ripple, 'on');
  assert.equal(fresh.convRipple, 'medium');
  assert.equal(fresh.darkAuraStyle, 'prism');
  assert.equal(fresh.darkAura, 'balanced');
  assert.equal(fresh.sidebarRestyle, true);
  assert.equal(fresh.sidebarLiquidGlass, true);
  assert.equal(fresh.hostLocalization, 'on');
  assert.equal(fresh.sidebarNavFold, 'on');
  assert.equal(fresh.projectPartitions, 'on');
  assert.equal(fresh.sidePanelVerticalTabs, 'on');
  assert.equal(fresh.contextMenu, false);
  assert.equal(fresh.features.wallpaper, false);
  assert.equal(fresh.features.mascot, false);
  assert.equal(fresh.features.ai, true);
  assert.equal(fresh.geminiPetEnabled, true);
  assert.equal(fresh.bookmarksEnabled, true);
});

test('Ch1 bundle and all 11 kept channels compile cleanly with valid JS syntax', () => {
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));

  const ch1Expr = cdp.buildInjectExpression(null, { noDiskCache: true });
  assert.ok(ch1Expr.length > 50000, 'Ch1 expression should compile cleanly');
  assert.doesNotThrow(() => new vm.Script(ch1Expr, { filename: 'ch1.js' }));

  const ids = cdp.CHANNEL_REGISTRY.map((c) => c.id);
  assert.deepEqual(ids, [
    'omni',
    'hostI18n',
    'swarmI18n',
    'thought',
    'inlineDiff',
    'telemetry',
    'effortSlider',
    'workbenchEnhancer',
    'projectPartitions',
    'sidePanelVtabs',
    'prismPlus',
    'nekoPet',
    'bookmarks',
    'geminiPet',
  ]);

  const report = cdp.getChannelBudgetReport(
    {
      ...cdp.createFreshInstallConfig(),
      thoughtTranslate: 'ai',
      hostLocalization: 'on',
      omniModule: 'on',
      inlineDiffEnabled: true,
      telemetryModule: 'auto',
      effortSliderModule: 'auto',
    },
    { noDiskCache: true }
  );
  assert.equal(report.ok, true, `Over-budget channels: ${report.overBudgetChannels.join(', ')}`);

  // Task A regression guards: Ch5 deduplicated (no thought-settings-ui.js), Ch6 bootCfg slimmed (< 95%)
  const thoughtRep = report.channels.find((c) => c.id === 'thought');
  const inlineDiffRep = report.channels.find((c) => c.id === 'inlineDiff');
  assert.ok(thoughtRep && thoughtRep.bytes < 115 * 1024, `Ch5 thought should be ~100 KB after dedup, got ${thoughtRep?.bytes}`);
  assert.ok(inlineDiffRep && inlineDiffRep.bytes / inlineDiffRep.budgetBytes < 0.95, `Ch6 inlineDiff should be < 95%, got ${inlineDiffRep?.bytes}/${inlineDiffRep?.budgetBytes}`);
  const thoughtExpr = cdp.buildThoughtExpression({ ...cdp.createFreshInstallConfig(), thoughtTranslate: 'ai' }, { noDiskCache: true });
  assert.ok(!thoughtExpr.includes('__agPrismThoughtSettingsUi'), 'Ch5 thought must not bundle or mutate __agPrismThoughtSettingsUi');
  const inlineDiffExpr = cdp.buildInlineDiffInjectExpression({ ...cdp.createFreshInstallConfig(), inlineDiffEnabled: true }, { noDiskCache: true });
  assert.ok(!inlineDiffExpr.includes('weatherCity'), 'Ch6 inlineDiff bootCfg must not serialize full 97-key config.json');

  // Check each channel expression parses in V8
  for (const ch of cdp.CHANNEL_REGISTRY) {
    const expr = ch.build(
      {
        ...cdp.createFreshInstallConfig(),
        thoughtTranslate: 'ai',
        hostLocalization: 'on',
      },
      { noDiskCache: true }
    );
    assert.ok(expr && expr.length > 100, `Channel ${ch.id} returned empty expression`);
    assert.doesNotThrow(() => new vm.Script(expr, { filename: `${ch.id}.js` }));
  }

  // inlineDiff off -> 0B
  const offInlineDiff = cdp.buildInlineDiffInjectExpression({ inlineDiffEnabled: false }, { noDiskCache: true });
  assert.equal(offInlineDiff, '');

  // Verify PAGE_HEALTH_PROBE_EXPRESSION evaluates in a minimal DOM mock
  const probeExpr = cdp.buildPageHealthProbeExpression();
  assert.doesNotThrow(() => new vm.Script(probeExpr, { filename: 'probe.js' }));
  const sandbox = {
    window: {},
    globalThis: null,
    location: { href: 'http://localhost/' },
    document: {
      readyState: 'complete',
      title: 'Antigravity',
      documentElement: { getAttribute: () => '' },
      body: { classList: { contains: () => true } },
      querySelector: () => null,
      getElementById: () => null,
    },
  };
  sandbox.globalThis = sandbox;
  const probeResult = vm.runInNewContext(probeExpr, sandbox);
  assert.equal(probeResult.ready, true);
  assert.equal(probeResult.isHostDom, true);
  assert.equal(probeResult.hasPrismPlus, false);

  // Version consistency guard: ui-runtime.js & omni-client.js must match cdp.PLUGIN_VERSION (no hot-heal loop)
  const fs = require('node:fs');
  const runtimeSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  const omniSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'), 'utf8');
  assert.match(runtimeSrc, new RegExp(`const VERSION = '${cdp.PLUGIN_VERSION}'`));
  assert.match(omniSrc, new RegExp(`const VERSION = '${cdp.PLUGIN_VERSION}'`));
});

test('sidebar partitions header fallback, Ch18 inject/destroy wiring, and optDarkAuraNeon removal', () => {
  const fs = require('node:fs');
  const injectSrc = fs.readFileSync(path.join(ROOT_DIR, 'inject.js'), 'utf8');
  assert.match(injectSrc, /ch\.id === 'sidePanelVtabs'/);
  assert.match(injectSrc, /sidePanelVtabsScriptId:\s*null/);

  const runtimeSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  assert.match(runtimeSrc, /ProjectPartitions\|SidePanelVtabs\|HostI18n/);

  const partitionsClientSrc = fs.readFileSync(
    path.join(ROOT_DIR, 'vendor', 'project-partitions', 'partitions-client.js'),
    'utf8'
  );
  assert.match(
    partitionsClientSrc,
    /\[data-testid="section-header"\] \[data-testid="sidebar-add-project-button"\]/
  );

  const localesSrc = fs.readFileSync(path.join(ROOT_DIR, 'i18n-locales.js'), 'utf8');
  const trLocaleSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'i18n-tr-locale.js'), 'utf8');
  assert.ok(!localesSrc.includes('optDarkAuraNeon'), 'optDarkAuraNeon should be removed from i18n-locales.js');
  assert.ok(!trLocaleSrc.includes('optDarkAuraNeon'), 'optDarkAuraNeon should be removed from i18n-tr-locale.js');
});

test('Ch4 hostI18n detectLayer2ChromeZh skips prism-owned and neko-owned nodes so sidebars are never self-yielded', () => {
  const fs = require('node:fs');
  const runtimePath = path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-runtime.js');
  const revPath = path.join(ROOT_DIR, 'vendor', 'host-i18n', 'reverse-patterns.js');
  const dictPath = path.join(ROOT_DIR, 'vendor', 'host-i18n', 'zh-CN.json');
  const revSrc = fs.readFileSync(revPath, 'utf8');
  const runtimeSrc = fs.readFileSync(runtimePath, 'utf8');
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

  const mkNode = (tag, attrs = {}, text = '') => {
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      attrs: new Map(Object.entries(attrs)),
      children: [],
      childNodes: [],
      parentElement: null,
      parentNode: null,
      get id() { return this.attrs.get('id') || ''; },
      get className() { return this.attrs.get('class') || ''; },
      get firstChild() { return this.childNodes[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get childElementCount() { return this.children.length; },
      get nextSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.childNodes.indexOf(this);
        return idx >= 0 ? this.parentNode.childNodes[idx + 1] || null : null;
      },
      get nextElementSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.children.indexOf(this);
        return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
      },
      get previousElementSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.children.indexOf(this);
        return idx > 0 ? this.parentNode.children[idx - 1] || null : null;
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
      getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
      hasAttribute(k) { return this.attrs.has(k); },
      appendChild(c) {
        c.parentNode = this;
        if (c.nodeType === 1) {
          c.parentElement = this;
          this.children.push(c);
        }
        this.childNodes.push(c);
        return c;
      },
    };
    if (text) {
      node.appendChild({
        nodeType: 3,
        nodeValue: text,
        parentNode: node,
        parentElement: node,
        get nextSibling() {
          const idx = node.childNodes.indexOf(this);
          return idx >= 0 ? node.childNodes[idx + 1] || null : null;
        },
      });
    }
    return node;
  };

  const doc = {
    documentElement: mkNode('html'),
    body: mkNode('body'),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  doc.documentElement.appendChild(doc.body);

  // Owned UI elements with Chinese chrome anchor texts that MUST NOT cause self-yield
  const launcher = mkNode('button', { id: 'opp-launcher-btn', 'data-opp-owned': '1' }, '设置');
  const weather = mkNode('button', { id: 'opp-weather-btn', 'data-opp-owned': '1' }, '偏好设置');
  const backdrop = mkNode('div', { id: 'opp-settings-backdrop', 'data-opp-owned': '1' });
  backdrop.appendChild(mkNode('button', {}, '新建对话'));
  backdrop.appendChild(mkNode('button', {}, '扩展'));
  const oppOwnedCustom = mkNode('button', { 'data-opp-owned': '1' }, '终端');
  const vtabsOwned = mkNode('button', { 'data-ag-vtabs-owned': '1' }, '源代码管理');
  const nekoStats = mkNode('nav', { id: 'gemini-neko-stats-bar' });
  nekoStats.appendChild(mkNode('button', {}, '工作区'));
  const nekoPet = mkNode('div', { id: 'gemini-neko-pet-root', 'data-gemini-neko-owned': '1' });
  nekoPet.appendChild(mkNode('button', {}, '视图'));
  const nekoModal = mkNode('div', { id: 'gemini-neko-observer-modal' });
  nekoModal.appendChild(mkNode('button', {}, '窗口'));
  const nekoDaily = mkNode('div', { id: 'gemini-neko-daily-modal' });
  nekoDaily.appendChild(mkNode('button', {}, '项目列表'));
  const hakimiRestore = mkNode('button', { id: 'opp-hakimi-restore' }, '自动化');

  // Host left & right sidebar English chrome controls (without owned attributes)
  const leftSidebar = mkNode('aside', { 'data-testid': 'sidebar-split' });
  leftSidebar.appendChild(mkNode('button', {}, 'New Conversation'));
  leftSidebar.appendChild(mkNode('button', {}, 'Settings'));
  const rightStrip = mkNode('div', { 'data-ag-vtabs-host': '1' });
  const tabStrip = mkNode('div', { 'data-ag-vtabs-strip': '1' });
  tabStrip.appendChild(mkNode('button', {}, 'Files'));
  rightStrip.appendChild(tabStrip);
  rightStrip.appendChild(mkNode('div', { 'data-ag-vtabs-body': '1' }));

  for (const el of [launcher, weather, backdrop, oppOwnedCustom, vtabsOwned, nekoStats, nekoPet, nekoModal, nekoDaily, hakimiRestore, leftSidebar, rightStrip]) {
    doc.body.appendChild(el);
  }

  const sandbox = { window: null, globalThis: null, document: doc, localStorage: null, setTimeout, clearTimeout };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(revSrc, sandbox, { filename: 'reverse-patterns.js' });
  vm.runInNewContext(runtimeSrc, sandbox, { filename: 'host-i18n-runtime.js' });

  const l2 = sandbox.__agPrismHostI18nFactory.detectLayer2ChromeZh(doc);
  assert.equal(l2.hit, false, `Expected detectLayer2ChromeZh not to self-yield, got: ${JSON.stringify(l2)}`);
  assert.equal(l2.zhCount, 0);
  assert.equal(l2.anchorHits, 0);

  const ext = sandbox.__agPrismHostI18nFactory.detectExternalLocalization(sandbox, doc);
  assert.equal(ext.detected, false);

  // Verify mountHostI18n in 'auto' mode stays active (does not yield) and translates host sidebar controls
  const inst = sandbox.__agPrismHostI18nFactory.mountHostI18n({
    root: sandbox,
    doc,
    mode: 'auto',
    dict,
  });
  const st = inst.getStatus();
  assert.equal(st.active, true);
  assert.equal(st.yielded, false);
  assert.equal(st.status, 'active');
  assert.ok(st.translatedCount >= 2, `Expected host sidebars to be translated, got count=${st.translatedCount}`);
  inst.destroy();

  // Also ensure vtabs-controller.js never stamps data-ag-vtabs-owned or data-ag-no-i18n on host/strip/body
  const vtabsCtrlSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'side-panel-vtabs', 'vtabs-controller.js'), 'utf8');
  assert.ok(!/stamp\([^,]+,\s*['"]data-ag-(?:vtabs-owned|no-i18n)['"]/.test(vtabsCtrlSrc));
});

test('style.css removes hardcoded sidebar Liquid Glass rules and delegates to glass-12-engine.js & prismPlus', () => {
  const fs = require('node:fs');
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.ok(!css.includes('html[data-ag-cs-style][data-ag-cs-sidebar-glass="1"]'));

  const builderSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'builders-prism-plus.cjs'), 'utf8');
  assert.match(builderSrc, /src', 'glass', 'glass-12-engine\.js/);
  assert.match(builderSrc, /__agPrismGlass12/);
  assert.match(builderSrc, /opp-glass-12-css/);
  assert.match(builderSrc, /opp-glass-stage/);

  const i18nSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  assert.match(i18nSrc, /'opp-glass-stage':\s*1/);
});
