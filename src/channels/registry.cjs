// 声明式多通道微内核注册表（全仓 24 通道唯一真相源：CHANNEL_REGISTRY / 磁盘缓存格式 / 探针片段 / 打包清单 / 预算报表）
'use strict';

const fs = require('fs');
const path = require('path');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { defineSpec, resolveChannelLocaleSig, resolvePeriodicPickerMode } = require('./channel-spec.cjs');
const { buildPageHealthProbeExpression: buildHealthProbe } = require('./channel-health-probe.cjs');

const REPO_ROOT_DIR = path.resolve(__dirname, '..', '..');

// Ch7 Wallpaper L0 声明文件列表（settings-ui-i18n.js 存在时自动并入，未合并时优雅回退两文件确保单分支门禁全绿）
const WALLPAPER_L0_CANDIDATE_FILES = Object.freeze([
  'vendor/wallpaper/wallpaper-client.js',
  'vendor/wallpaper/settings-ui-i18n.js',
  'vendor/wallpaper/wallpaper-settings-ui.js',
]);
const WALLPAPER_CHANNEL_FILES = Object.freeze(
  WALLPAPER_L0_CANDIDATE_FILES.filter(
    (rel) => rel !== 'vendor/wallpaper/settings-ui-i18n.js' || fs.existsSync(path.join(REPO_ROOT_DIR, rel))
  )
);

// Ch8 3D 元素周期表模块文件清单（唯一声明源，打破 registry <-> builders-studio 环依赖）
const PERIODIC_PICKER_MODULE_FILES = Object.freeze([
  'pbr-grain-assets.js',
  'audio-fx.js',
  'model-catalog.js',
  'host-bridge.js',
  'orch-live-badge.js',
  'oled-cyber-screen.js',
  'keyboard-3d-gl.js',
  'bento-ui.js',
  'periodic-picker.js',
]);

// Ch8 低功耗 2D 标准元素周期表模块文件清单（默认模式，0 WebGL2 / 0 AudioContext）
const PERIODIC_PICKER_2D_MODULE_FILES = Object.freeze([
  'model-catalog.js',
  'host-bridge.js',
  'orch-live-badge.js',
  'periodic-2d-style.js',
  'periodic-2d-view.js',
  'periodic-2d-sync.js',
  'periodic-2d-picker.js',
]);

const PERIODIC_PICKER_ALL_MODULE_FILES = Object.freeze([
  ...new Set([...PERIODIC_PICKER_MODULE_FILES, ...PERIODIC_PICKER_2D_MODULE_FILES]),
]);

function shouldEnableSuggester(cfg) {
  const hidden = Array.isArray(cfg?.hiddenDockTabs) ? cfg.hiddenDockTabs : String(cfg?.hiddenDockTabs || '').split(',');
  return cfg?.features?.ai !== false && !hidden.includes('ai');
}

function shouldEnableWorkbenchEnhancer(cfg) {
  if (cfg?.workbenchEnhancer === 'off' || cfg?.workbenchEnhancer === false) return false;
  return !(
    cfg?.sidebarRestyle === false &&
    (cfg.sidebarNavFold === 'off' || cfg.sidebarNavFold === false) &&
    (cfg.scrollBottomMotion === 'instant' || cfg.scrollBottomMotion === 'off') &&
    ['off', 'subtle', 'minimal'].includes(cfg.motionLevel)
  );
}

const gExpr = (g) => `(window.${g} || globalThis.${g})`;
const stdProbe = (hasKey, hashKey, g, extra = '') => [
  `${hasKey}: Boolean(${gExpr(g)}${extra ? ` && ${extra.replace(/\$g/g, gExpr(g))}` : ''})`,
  `${hashKey}: String(${gExpr(g)}?.__prismCodeHash || '')`,
];

// 静态元数据清单（Obsidian Prism Plus 11 通道唯一真相源：Ch2/Ch4/Ch4.5/Ch5/Ch6/Ch13/Ch14/Ch15/Ch17/Ch18/Ch25）
const CHANNEL_STATIC_SPECS = Object.freeze([
  defineSpec({
    id: 'omni', cacheFormat: 'minCode', channelNumber: 2, order: 20, tier: 'core', topLevelPack: true,
    label: 'Omni File Viewer', configKeys: ['omniModule', 'linkTarget'],
    files: ['vendor/omni-viewer/omni-client.js'], mountGlobal: '__agPrismOmni', bindingConst: 'OMNI_BINDING',
    probeHashKey: '', probeExtraKeys: ['hasOmniBridge', 'hasOmniServerMeta'], hashMode: 'none', budgetBytes: 80 * 1024,
    probeLines: [
      "hasOmniBridge: Boolean(window.__agPrismOmniBridge && typeof window.__agPrismOmniBridge.call === 'function')",
      'hasOmniServerMeta: Boolean(window.__agPrismOmniServerMeta && window.__agPrismOmniServerMeta.baseUrl && window.__agPrismOmniServerMeta.token)',
      'hasOmni: Boolean(window.__agPrismOmni)',
      'omniMode',
    ],
    fieldOverrides: {
      hashField: '', hashSrcField: '', mountedField: '', sigField: 'lastOmniExpr', scriptSigField: 'lastOmniExpr',
      bindingAddedField: 'omniBindingAdded',
      probeHashField: '', cdpShouldFn: '', cdpBuildFn: 'buildOmniClientExpression', cdpRemoveConst: 'OMNI_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.omniModule !== 'off' && cfg?.omniModule !== false,
    cfgSig: (cfg) => (cfg?.omniModule === 'off' || cfg?.omniModule === false ? 'off' : String(cfg?.omniModule || 'on')),
  }),
  defineSpec({
    id: 'hostI18n', cacheFormat: 'runtimeAndDict', channelNumber: 4, order: 40, tier: 'i18n',
    label: 'Host UI Localization', configKeys: ['hostLocalization', 'language'],
    files: ['vendor/host-i18n/reverse-patterns.js', 'vendor/host-i18n/host-i18n-runtime.js', 'vendor/host-i18n/zh-CN.json'],
    mountGlobal: '__agPrismHostI18n', respectSkippedByLiveCfg: true, budgetBytes: 560 * 1024,
    probeLines: [
      'hasHostI18n: Boolean(window.__agPrismHostI18n)',
      "hostI18nMode: String(window.__agPrismHostI18n?.getStatus?.()?.mode || '')",
      "hostI18nCodeHash: String(window.__agPrismHostI18n?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      hashField: '', hashSrcField: '', cdpShouldFn: 'shouldEnableHostI18n',
      cdpBuildFn: 'buildHostI18nExpression', cdpRemoveConst: 'HOST_I18N_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => false,
    cfgSig: (cfg) => `${cfg?.hostLocalization || 'on'}:${cfg?.language || cfg?.lang || 'auto'}`,
  }),
  defineSpec({
    id: 'swarmI18n', cacheFormat: 'runtimeAndDict', channelNumber: 4.5, order: 45, tier: 'i18n',
    injectMode: 'oopif-swarm', precompileOnBoot: false,
    label: 'Swarm Board Localization', configKeys: ['hostLocalization', 'language'],
    files: ['vendor/host-i18n/swarm-i18n-runtime.js', 'vendor/host-i18n/swarm-zh-CN.json'],
    mountGlobal: '__agPrismSwarmI18n', probeKey: '', probeHashKey: '', probeExpr: '', budgetBytes: 48 * 1024,
    fieldOverrides: {
      hashSrcField: '', scriptField: '', mountedField: '', sigField: '', scriptSigField: '',
      probeHasField: '', probeHashField: '', cdpShouldFn: 'shouldEnableSwarmI18n',
      cdpBuildFn: 'buildSwarmI18nExpression', cdpRemoveConst: 'SWARM_I18N_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => false,
    cfgSig: (cfg) => `${cfg?.hostLocalization || 'on'}:${cfg?.language || cfg?.lang || 'auto'}`,
  }),
  defineSpec({
    id: 'thought', cacheFormat: 'minCode', channelNumber: 5, order: 50, tier: 'addon', topLevelPack: true,
    label: 'Thought Stream Translator', configKeys: ['thoughtTranslate', 'thoughtTrigger', 'thoughtView'],
    files: [
      'vendor/thought-translator/tool-step-verbs.js',
      'vendor/thought-translator/thought-client.js',
    ],
    mountGlobal: '__agPrismThought', bindingConst: 'THOUGHT_BINDING',
    probeHashKey: '', hashMode: 'sha256', budgetBytes: 160 * 1024,
    probeLines: [
      'hasThought: Boolean(window.__agPrismThought)',
    ],
    fieldOverrides: {
      bindingAddedField: 'thoughtBindingAdded',
      probeHashField: '', cdpShouldFn: 'shouldEnableThought',
      cdpBuildFn: 'buildThoughtExpression', cdpRemoveConst: 'THOUGHT_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => {
      const m = typeof cfg?.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : 'off';
      return Boolean(m && m !== 'off');
    },
    cfgSig: (cfg) => {
      const m = typeof cfg?.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : 'off';
      return m && m !== 'off' ? `1:${m}` : '';
    },
  }),
  defineSpec({
    id: 'inlineDiff', cacheFormat: 'minCode', channelNumber: 6, order: 60, tier: 'core', topLevelPack: true,
    label: 'Inline Diff Preview', configKeys: ['inlineDiffEnabled'],
    files: ['vendor/inline-diff/inline-diff-client.js'],
    mountGlobal: '__agPrismInlineDiff', bindingConst: 'INLINE_DIFF_BINDING',
    probeHashKey: '', tracksSkippedNonHost: true, budgetBytes: 56 * 1024,
    probeExpr: 'hasInlineDiff: Boolean(window.__agPrismInlineDiff && !window.__agPrismInlineDiff.getDebugState?.()?.destroyed)',
    fieldOverrides: {
      sigField: 'lastInlineDiffHash', scriptSigField: 'lastInlineDiffScriptHash',
      skippedField: 'inlineDiffSkipped', bindingAddedField: 'inlineDiffBindingAdded',
      probeHashField: '', cdpShouldFn: 'shouldEnableInlineDiff', cdpBuildFn: 'buildInlineDiffInjectExpression', cdpRemoveConst: 'INLINE_DIFF_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.inlineDiffEnabled !== false && cfg?.inlineDiffEnabled !== 'off',
    cfgSig: (cfg) => (cfg?.inlineDiffEnabled === false || cfg?.inlineDiffEnabled === 'off' ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'telemetry', channelNumber: 13, order: 130, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Capsule Footer Telemetry',
    configKeys: [
      'telemetryModule', 'telemetryQuotaMode', 'telemetryMetrics', 'telemetrySpeedCard', 'telemetryCardOrder',
      'capsuleDeckEnabled', 'capsuleShowCacheHit', 'capsuleShowSpeed', 'capsuleShowGitBranch', 'capsuleSpeedAnim',
      'capsuleShowBreakdown', 'capsuleShowTurnMetrics', 'capsuleCacheWarnMin', 'capsuleCacheColdMin',
      'capsuleContextWarnPct', 'capsuleContextCriticalPct', 'capsuleQueueWarnSec', 'language',
    ],
    files: ['vendor/capsule-deck/capsule-deck-client.js'],
    mountGlobal: '__agPrismTelemetry', respectSkippedByLiveCfg: true, budgetBytes: 144 * 1024,
    probeLines: [
      'hasTelemetry: Boolean((window.__agPrismTelemetry || globalThis.__agPrismTelemetry) && !(window.__agPrismTelemetry || globalThis.__agPrismTelemetry)?.getState?.()?.destroyed && (window.__agPrismCapsuleDeck || globalThis.__agPrismCapsuleDeck))',
      "telemetryCodeHash: String((window.__agPrismTelemetry || globalThis.__agPrismTelemetry)?.__prismCodeHash || '')",
    ],
    defaultShouldEnable: (cfg) => cfg?.capsuleDeckEnabled !== false && cfg?.telemetryModule !== 'off' && cfg?.telemetryModule !== false,
    cfgSig: (cfg) => (cfg?.capsuleDeckEnabled === false || cfg?.telemetryModule === 'off' || cfg?.telemetryModule === false ? 'off' : String(cfg?.telemetryModule || 'auto')),
  }),
  defineSpec({
    id: 'effortSlider', channelNumber: 14, order: 140, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Reasoning Effort Slider', configKeys: ['effortSliderModule', 'effortMemory'],
    files: ['crystal-prism-core.js', 'vendor/effort-slider/spark-effort-renderer.js', 'src/runtime/orch-crystal-panel.js', 'vendor/effort-slider/effort-i18n.js', 'vendor/effort-slider/upstream-client.js', 'vendor/effort-slider/slider-coexist.js'],
    mountGlobal: '__agPrismEffortSlider', respectSkippedByLiveCfg: true, budgetBytes: 168 * 1024,
    probeLines: stdProbe('hasEffortSlider', 'effortSliderCodeHash', '__agPrismEffortSlider'),
    defaultShouldEnable: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      return raw !== 'off' && raw !== false;
    },
    cfgSig: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      if (raw === 'off' || raw === false) return 'off';
      const mem = cfg?.effortMemory === 'off' || cfg?.effortMemory === false ? 'off' : 'on';
      return `${String(raw || 'auto')}:${mem}`;
    },
  }),
  defineSpec({
    id: 'workbenchEnhancer', channelNumber: 15, order: 150, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Workbench & Left Sidebar Enhancer',
    configKeys: ['workbenchEnhancer', 'sidebarRestyle', 'sidebar', 'sidebarLiquidGlass', 'sidebarCompact', 'sidebarNavFold', 'scrollBottomMotion', 'motionLevel'],
    files: ['host-workbench-enhancer.js', 'vendor/workbench/overlay-scrollbar-clip.js'],
    mountGlobal: '__agPrismHostEnhancer', respectSkippedByLiveCfg: true, budgetBytes: 128 * 1024,
    probeLines: stdProbe('hasWorkbenchEnhancer', 'workbenchEnhancerCodeHash', '__agPrismHostEnhancer'),
    defaultShouldEnable: shouldEnableWorkbenchEnhancer,
    cfgSig: (cfg) => (shouldEnableWorkbenchEnhancer(cfg) ? 'on' : 'off'),
  }),
  defineSpec({
    id: 'projectPartitions', channelNumber: 17, order: 170, tier: 'addon', topLevelPack: true,
    label: 'Project Partitions & Folder Auto-Groups',
    configKeys: ['projectPartitions', 'sidebarFolderGroups', 'language'],
    files: [
      'vendor/project-partitions/partitions-ui.js',
      'vendor/project-partitions/partitions-host.js',
      'vendor/project-partitions/partitions-client.js',
    ],
    mountGlobal: '__agPrismProjectPartitions', bindingConst: 'PARTITIONS_BINDING',
    respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 104 * 1024,
    probeLines: stdProbe('hasProjectPartitions', 'projectPartitionsCodeHash', '__agPrismProjectPartitions', "$g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: {
      skippedField: 'projectPartitionsSkipped',
      bindingAddedField: 'projectPartitionsBindingAdded',
      cdpShouldFn: 'shouldEnableProjectPartitions',
      cdpBuildFn: 'buildProjectPartitionsExpression',
      cdpRemoveConst: 'PROJECT_PARTITIONS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.sidebarFolderGroups !== false || cfg?.projectPartitions === 'on' || cfg?.projectPartitions === true,
    cfgSig: (cfg) => {
      const ag = cfg?.sidebarFolderGroups === false ? 'off' : 'on';
      const pp = cfg?.projectPartitions === 'on' || cfg?.projectPartitions === true ? 'on' : 'off';
      return `${ag}:${pp}`;
    },
  }),
  defineSpec({
    id: 'sidePanelVtabs', channelNumber: 18, order: 180, tier: 'addon', topLevelPack: true,
    label: 'Side Panel Vertical Tabs',
    configKeys: ['sidePanelVerticalTabs'],
    files: [
      'vendor/side-panel-vtabs/vtabs-constants.js',
      'vendor/side-panel-vtabs/vtabs-dom.js',
      'vendor/side-panel-vtabs/vtabs-fiber.js',
      'vendor/side-panel-vtabs/vtabs-sash.js',
      'vendor/side-panel-vtabs/vtabs-motion.js',
      'vendor/side-panel-vtabs/vtabs-controller.js',
      'vendor/side-panel-vtabs/vtabs-layout.css',
      'vendor/side-panel-vtabs/vtabs-theme.css',
    ],
    mountGlobal: '__agPrismSidePanelVtabs', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 128 * 1024,
    probeLines: stdProbe('hasSidePanelVtabs', 'sidePanelVtabsCodeHash', '__agPrismSidePanelVtabs', "!$g.getState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: {
      skippedField: 'sidePanelVtabsSkipped',
      cdpShouldFn: 'shouldEnableSidePanelVtabs',
      cdpBuildFn: 'buildSidePanelVtabsChannel',
      cdpRemoveConst: 'SIDE_PANEL_VTABS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true,
    cfgSig: (cfg) => (cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true ? 'on' : 'off'),
  }),
  defineSpec({
    id: 'prismPlus', channelNumber: 25, order: 250, tier: 'core', topLevelPack: true,
    label: 'Obsidian Prism Plus UI, Weather, Model Tabs & Hakimi',
    configKeys: [
      'language', 'palette', 'themeOverride', 'lightPreset', 'darkAuraStyle', 'darkAura',
      'motionLevel', 'ambientIntensity', 'homeGlow', 'homeRipple', 'convRipple', 'smoothCaret',
      'hostLocalization', 'telemetryModule', 'telemetryQuotaMode', 'capsuleDeckEnabled',
      'capsuleShowCacheHit', 'capsuleShowSpeed', 'capsuleShowGitBranch', 'capsuleSpeedAnim', 'capsuleShowBreakdown',
      'capsuleShowTurnMetrics', 'capsuleCacheWarnMin', 'capsuleCacheColdMin',
      'capsuleContextWarnPct', 'capsuleContextCriticalPct', 'capsuleQueueWarnSec',
      'effortSliderModule',
      'omniModule', 'inlineDiffEnabled', 'modelCategoryTabs', 'hakimiPetMode', 'nekoPetEnabled', 'geminiPetEnabled', 'bookmarksEnabled',
      'sidebarRestyle', 'sidebarLiquidGlass', 'sidebarCompact', 'sidebarNavFold', 'sidebarFolderGroups', 'projectPartitions', 'sidePanelVerticalTabs',
      'showWeather', 'weatherCity', 'weatherDay', 'thoughtTranslate', 'thoughtTrigger', 'thoughtView', 'glass12Config',
    ],
    files: ['vendor/thought-translator/thought-settings-ui.js', 'src/glass/glass-12-engine.js', 'src/plus/neko-settings-ui.js', 'src/plus/prism-plus-client.js'],
    mountGlobal: '__agPrismPlus', bindingConst: 'PRISM_PLUS_BINDING',
    tracksSkippedNonHost: true, budgetBytes: 264 * 1024,
    probeLines: [
      'hasPrismPlus: Boolean(window.__agPrismPlus && !window.__agPrismPlus.getState?.()?.destroyed)',
      "prismPlusCodeHash: String((window.__agPrismPlus || globalThis.__agPrismPlus)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      skippedField: 'prismPlusSkipped',
      bindingAddedField: 'prismPlusBindingAdded',
      cdpShouldFn: '',
      cdpBuildFn: 'buildPrismPlusExpression',
      cdpRemoveConst: 'PRISM_PLUS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => true,
    cfgSig: () => 'on',
  }),
  defineSpec({
    id: 'nekoPet', channelNumber: 26, order: 260, tier: 'addon', topLevelPack: true,
    label: 'Floating Neko Catgirl Widget & Bubbles',
    configKeys: ['nekoPetEnabled'],
    files: ['src/plus/neko-pet-client.js'],
    mountGlobal: '__agPrismNekoPet',
    respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 128 * 1024,
    probeLines: [
      'hasNekoPet: Boolean(window.__agPrismNekoPet && !window.__agPrismNekoPet.getState?.()?.destroyed)',
      "nekoPetCodeHash: String((window.__agPrismNekoPet || globalThis.__agPrismNekoPet)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      skippedField: 'nekoPetSkipped',
      cdpShouldFn: 'shouldEnableNekoPet',
      cdpBuildFn: 'buildNekoPetExpression',
      cdpRemoveConst: 'NEKO_PET_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.nekoPetEnabled !== false,
    cfgSig: (cfg) => (cfg?.nekoPetEnabled === false ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'bookmarks', channelNumber: 27, order: 270, tier: 'addon', topLevelPack: true,
    label: 'Conversation & Artifact Bookmarks Drawer',
    configKeys: ['bookmarksEnabled', 'language'],
    files: ['vendor/bookmarks/bookmarks-client.js'],
    mountGlobal: '__agPrismBookmarks',
    respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 96 * 1024,
    probeLines: [
      'hasBookmarks: Boolean(window.__agPrismBookmarks && !window.__agPrismBookmarks.getState?.()?.destroyed)',
      "bookmarksCodeHash: String((window.__agPrismBookmarks || globalThis.__agPrismBookmarks)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      skippedField: 'bookmarksSkipped',
      cdpShouldFn: 'shouldEnableBookmarks',
      cdpBuildFn: 'buildBookmarksExpression',
      cdpRemoveConst: 'BOOKMARKS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.bookmarksEnabled !== false,
    cfgSig: (cfg) => (cfg?.bookmarksEnabled === false ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'geminiPet', channelNumber: 28, order: 280, tier: 'addon', topLevelPack: true,
    label: 'Gemini-chan 720p Desktop Pet',
    configKeys: ['geminiPetEnabled'],
    files: ['vendor/gemini-pet/pet-widget.js'],
    mountGlobal: '__agyGeminiPet',
    respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 240 * 1024,
    probeLines: [
      'hasGeminiPet: Boolean(window.__agyGeminiPet)',
      "geminiPetCodeHash: String((window.__agyGeminiPet || globalThis.__agyGeminiPet)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      skippedField: 'geminiPetSkipped',
      cdpShouldFn: 'shouldEnableGeminiPet',
      cdpBuildFn: 'buildGeminiPetExpression',
      cdpRemoveConst: 'GEMINI_PET_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.geminiPetEnabled !== false,
    cfgSig: (cfg) => (cfg?.geminiPetEnabled === false ? 'off' : 'on'),
  }),
]);

// 从唯一真相源自动派生：磁盘缓存键清单、缓存格式映射、Runtime 下沉通道 ID 清单
const CHANNEL_CACHE_NAMES = Object.freeze(CHANNEL_STATIC_SPECS.map((s) => s.cacheKey));
const CHANNEL_CACHE_FORMAT_MAP = Object.freeze(
  Object.fromEntries(CHANNEL_STATIC_SPECS.map((s) => [s.cacheKey, s.cacheFormat]))
);
const RUNTIME_TIER_CHANNEL_IDS = Object.freeze(
  CHANNEL_STATIC_SPECS.filter((s) => s.tier === 'runtime').map((s) => s.id)
);

// 从 CHANNEL_REGISTRY 声明式 probeExpr 自动拼装整页健康探针表达式（零手工复制粘贴）
function buildPageHealthProbeExpression(specs = CHANNEL_STATIC_SPECS) {
  return buildHealthProbe(specs);
}

function createChannelRegistry({ builders, readConfig, teardownMap = null }) {
  const alwaysEnabled = () => true;
  const specMap = new Map(CHANNEL_STATIC_SPECS.map((s) => [s.id, s]));

  const bindEntry = (id, shouldEnable, build, buildForReport) => {
    const spec = specMap.get(id);
    const resolvedShouldEnable =
      typeof shouldEnable === 'function'
        ? shouldEnable
        : (cfg) => spec.defaultShouldEnable(cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig());
    const teardownExpr =
      (teardownMap && teardownMap[id]) ||
      (builders && spec.fields.cdpRemoveConst && builders[spec.fields.cdpRemoveConst]) ||
      '';
    return Object.freeze({
      ...spec,
      shouldEnable: resolvedShouldEnable,
      build,
      teardown: teardownExpr,
      _buildForReport: buildForReport || ((cfg, opts) => build(cfg, opts)),
    });
  };

  const CHANNEL_REGISTRY = Object.freeze([
    bindEntry(
      'omni',
      null,
      builders.buildOmniClientExpression,
      (_cfg, opts) => builders.buildOmniClientExpression(null, null, opts)
    ),
    bindEntry('hostI18n', builders.shouldEnableHostI18n, builders.buildHostI18nExpression, (cfg, opts) => builders.buildHostI18nExpression(cfg, null, opts)),
    bindEntry('swarmI18n', builders.shouldEnableSwarmI18n, builders.buildSwarmI18nExpression, (cfg, opts) => builders.buildSwarmI18nExpression(cfg, null, opts)),
    bindEntry('thought', builders.shouldEnableThought, builders.buildThoughtExpression),
    bindEntry('inlineDiff', builders.shouldEnableInlineDiff || alwaysEnabled, builders.buildInlineDiffInjectExpression),
    bindEntry('telemetry', builders.shouldEnableTelemetry, builders.buildTelemetryChannelExpression),
    bindEntry('effortSlider', builders.shouldEnableEffortSlider, builders.buildEffortSliderChannelExpression),
    bindEntry('workbenchEnhancer', builders.shouldEnableWorkbenchEnhancer, builders.buildWorkbenchEnhancerChannelExpression),
    bindEntry('projectPartitions', builders.shouldEnableProjectPartitions, builders.buildProjectPartitionsExpression),
    bindEntry('sidePanelVtabs', builders.shouldEnableSidePanelVtabs, builders.buildSidePanelVtabsChannel),
    bindEntry('prismPlus', alwaysEnabled, builders.buildPrismPlusExpression),
    bindEntry('nekoPet', builders.shouldEnableNekoPet, builders.buildNekoPetExpression),
    bindEntry('bookmarks', builders.shouldEnableBookmarks, builders.buildBookmarksExpression),
    bindEntry('geminiPet', builders.shouldEnableGeminiPet, builders.buildGeminiPetExpression, (cfg, opts) => builders.buildGeminiPetExpression(cfg, null, opts)),
  ]);

  const registryById = new Map(CHANNEL_REGISTRY.map((ch) => [ch.id, ch]));
  const findChannel = (id) => (typeof id === 'string' && id ? registryById.get(id) || null : null);
  const getChannelsByTier = (tier) => CHANNEL_REGISTRY.filter((ch) => ch.tier === tier);
  const getChannelsByInjectMode = (injectMode) => CHANNEL_REGISTRY.filter((ch) => ch.injectMode === injectMode);
  const getChannelDescriptors = () =>
    CHANNEL_REGISTRY.map((ch) => ({
      id: ch.id,
      cacheKey: ch.cacheKey,
      channelNumber: ch.channelNumber,
      order: ch.order,
      tier: ch.tier,
      injectMode: ch.injectMode,
      label: ch.label,
      mountGlobal: ch.mountGlobal,
      probeKey: ch.probeKey,
      configKeys: [...ch.configKeys],
      files: [...ch.files],
      budgetBytes: ch.budgetBytes,
      hasTeardown: typeof ch.teardown === 'string' && ch.teardown.length > 0,
    }));

  function getChannelBudgetReport(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const buildOpts = opts && typeof opts === 'object' ? opts : { noDiskCache: true };
    const channels = [];
    const overBudgetChannels = [];
    let totalBytes = 0;
    let totalBudgetBytes = 0;

    for (const ch of CHANNEL_REGISTRY) {
      const enabled = Boolean(ch.shouldEnable(cfg));
      const expr = enabled ? String(ch._buildForReport(cfg, buildOpts) || '') : '';
      const bytes = Buffer.byteLength(expr, 'utf8');
      const withinBudget = bytes <= ch.budgetBytes;
      totalBytes += bytes;
      totalBudgetBytes += ch.budgetBytes;
      if (!withinBudget) overBudgetChannels.push(ch.id);
      channels.push({
        id: ch.id,
        channelNumber: ch.channelNumber,
        label: ch.label,
        enabled,
        bytes,
        budgetBytes: ch.budgetBytes,
        withinBudget,
        files: [...ch.files],
        configKeys: [...ch.configKeys],
      });
    }

    return { ok: overBudgetChannels.length === 0, totalBytes, totalBudgetBytes, overBudgetChannels, channels };
  }

  return {
    CHANNEL_REGISTRY,
    CHANNEL_CACHE_NAMES,
    RUNTIME_TIER_CHANNEL_IDS,
    buildPageHealthProbeExpression,
    findChannel,
    getChannelsByTier,
    getChannelsByInjectMode,
    getChannelDescriptors,
    getChannelBudgetReport,
  };
}

module.exports = {
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  resolvePeriodicPickerMode,
  shouldEnableSuggester,
  shouldEnableWorkbenchEnhancer,
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
  buildPageHealthProbeExpression,
  createChannelRegistry,
};
