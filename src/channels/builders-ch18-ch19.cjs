// Channel 18 (sidePanelVtabs) & Channel 19 (customAssets) on-demand builders (L1 CJS)
'use strict';

const fs = require('fs');
const path = require('path');
const { getFileSig, computeHash, sha256Text, serializeJsonForEval } = require('../utils/fs-safe.cjs');
const {
  CUSTOM_CSS_FILENAME, MAX_CUSTOM_CSS_BYTES, MEM_CACHE_MAX_ENTRIES, DEFAULT_CUSTOM_CSS_TEMPLATE,
  resolveCustomCssPath, sanitizeCustomCssContent, readCustomCssSafe, createDefaultCustomCssTemplate, readCustomCssMetadata,
} = require('../utils/custom-css-io.cjs');
const { reconcileConfigAliases, DEFAULT_CONFIG } = require('../config/schema.cjs');
const { resolveBundleCachePathOption, CHANNEL_CACHE_NAMES } = require('../compiler/cache-validate.cjs');
const { minifyCss, packCssJsExpr } = require('../compiler/css-pack.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const DEFAULT_ROOT_DIR = path.resolve(__dirname, '..', '..');
const SIDE_PANEL_VTABS_JS_FILES = Object.freeze([
  'vtabs-constants.js', 'vtabs-dom.js', 'vtabs-fiber.js', 'vtabs-sash.js', 'vtabs-motion.js', 'vtabs-controller.js',
]);
const SIDE_PANEL_VTABS_CSS_FILES = Object.freeze(['vtabs-layout.css', 'vtabs-theme.css']);
const CUSTOM_ASSETS_FILES = Object.freeze([
  'vendor/custom-assets/custom-assets-i18n.js', 'vendor/custom-assets/terminal-font-sync.js', 'vendor/custom-assets/custom-assets-client.js',
]);

const SIDE_PANEL_VTABS_ATTRS = Object.freeze([
  'data-ag-vtabs-host', 'data-ag-vtabs-body', 'data-ag-vtabs-body-slot', 'data-ag-vtabs-strip',
  'data-ag-vtabs-strip-slot', 'data-ag-vtabs-strip-wrap', 'data-ag-vtabs-list', 'data-ag-vtabs-wrap',
  'data-ag-vtabs-actions', 'data-ag-vtabs-tab', 'data-ag-vtabs-close', 'data-ag-vtabs-label',
  'data-ag-vtabs-meta', 'data-ag-vtabs-icon', 'data-ag-vtabs-no-icon', 'data-ag-vtabs-title',
  'data-ag-vtabs-flat', 'data-ag-vtabs-collapsed', 'data-ag-vtabs-auto-collapsed', 'data-ag-vtabs-dock-yield',
  'data-ag-vtabs-hole', 'data-ag-vtabs-dragging', 'data-ag-vtabs-cat', 'data-ag-vtabs-tone',
  'data-ag-vtabs-ord', 'data-ag-vtabs-active', 'data-ag-vtabs-gliding', 'data-ag-vtabs-caustic',
  'data-ag-vtabs-ready', 'data-ag-vtabs-top-inset', 'data-ag-vtabs-owned',
]);
const VTABS_SWEEP_SEL = SIDE_PANEL_VTABS_ATTRS.map((a) => `[${a}]`).join(', ');

const SIDE_PANEL_VTABS_CLEANUP_BODY = `
  try { (window.__agPrismSidePanelVtabsPending || globalThis.__agPrismSidePanelVtabsPending)?.(); } catch {}
  try { (window.__agPrismSidePanelVtabs || globalThis.__agPrismSidePanelVtabs)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-side-panel-vtabs-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-cs-vtabs-head, .ag-cs-vtabs-toggle, .ag-cs-vtabs-sash, .ag-cs-vtabs-glide-bar, .ag-cs-vtabs-ord, [data-ag-vtabs-owned="1"]')?.forEach?.((n) => n.remove?.()); } catch {}
  try { document.querySelectorAll?.('[data-ag-vtabs-title="1"]')?.forEach?.((el) => { el.removeAttribute?.('title'); el.removeAttribute?.('data-ag-vtabs-title'); }); } catch {}
  try { document.querySelectorAll?.('[data-ag-vtabs-host], [data-ag-vtabs-strip]')?.forEach?.((el) => { el.style?.removeProperty?.('--ag-vtabs-w'); el.style?.removeProperty?.('--ag-vtabs-top-inset'); }); } catch {}
  try { document.documentElement?.style?.removeProperty?.('--ag-vtabs-w'); document.documentElement?.style?.removeProperty?.('--ag-vtabs-top-inset'); document.documentElement?.removeAttribute?.('data-ag-cs-side-panel-vertical-tabs'); } catch {}
  try { document.querySelectorAll?.(${JSON.stringify(VTABS_SWEEP_SEL)})?.forEach?.((el) => { const ns = el.getAttributeNames?.(); if (Array.isArray(ns)) { for (let i = 0; i < ns.length; i++) if (ns[i].startsWith('data-ag-vtabs-')) el.removeAttribute?.(ns[i]); } else { ${JSON.stringify(SIDE_PANEL_VTABS_ATTRS)}.forEach((a) => el.removeAttribute?.(a)); } el.style?.removeProperty?.('--ag-vtabs-w'); el.style?.removeProperty?.('--ag-vtabs-top-inset'); }); } catch {}
  for (const k of ['__agPrismSidePanelVtabs', '__agPrismSidePanelVtabsCss', '__agPrismSidePanelVtabsPending']) { try { delete window[k]; } catch {} try { delete globalThis[k]; } catch {} }
`.trim();

const SIDE_PANEL_VTABS_REMOVE_EXPRESSION = `(() => {\n  ${SIDE_PANEL_VTABS_CLEANUP_BODY}\n  return { ok: true, status: 'off' };\n})()`;

const CUSTOM_ASSETS_CLEANUP_BODY = `
  try { (window.__agPrismCustomAssetsPending || globalThis.__agPrismCustomAssetsPending)?.(); } catch {}
  try { (window.__agPrismCustomAssets || globalThis.__agPrismCustomAssets)?.destroy?.(document); } catch {}
  try { (window.__agPrismTerminalFontSync || globalThis.__agPrismTerminalFontSync)?.dispose?.(document); } catch {}
  try { document.getElementById?.('ag-prism-ui-font-style')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-custom-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-user-custom-css')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-ui-font'); document.documentElement?.removeAttribute?.('data-ag-cs-terminal-font'); document.documentElement?.removeAttribute?.('data-ag-prism-custom-css'); } catch {}
  for (const k of ['__agPrismCustomAssets', '__agPrismCustomAssetsI18n', '__agPrismTerminalFontSync', '__agPrismCustomAssetsPending']) { try { delete window[k]; } catch {} try { delete globalThis[k]; } catch {} }
`.trim();

const CUSTOM_ASSETS_REMOVE_EXPRESSION = `(() => {\n  ${CUSTOM_ASSETS_CLEANUP_BODY}\n  return { ok: true, status: 'off' };\n})()`;

function setBoundedMap(map, key, value) {
  if (map.size >= MEM_CACHE_MAX_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

const OPT_KEYS = ['cachePath', 'noDiskCache', 'noCache', 'deferCacheWrite', 'rootDir', 'customCssRootDir'];
const CH19_CFG_KEYS = ['customCss', 'uiFont', 'uiFontCustom', 'terminalFont', 'terminalFontCustom', 'chatFont', 'chatFontCustom', 'codeFont', 'codeFontCustom', 'language', 'lang'];

function unwrapArgs(config, opts, cfgKeys) {
  if (!opts && config && typeof config === 'object' && OPT_KEYS.some((k) => k in config) && !cfgKeys.some((k) => k in config)) {
    return { resolvedCfg: null, resolvedOpts: config };
  }
  return { resolvedCfg: config, resolvedOpts: opts };
}

function createCh18Ch19ChannelBuilders({ rootDir = DEFAULT_ROOT_DIR, readConfig = () => ({ ...DEFAULT_CONFIG }), bundleCache = null } = {}) {
  const resolvedRootDir = path.resolve(String(rootDir || DEFAULT_ROOT_DIR));
  const vtabsMemCache = new Map();
  const customAssetsMemCache = new Map();

  function resolveCfg(config) {
    if (config && typeof config === 'object') return reconcileConfigAliases(config);
    return typeof readConfig === 'function' ? reconcileConfigAliases(readConfig()) : { ...DEFAULT_CONFIG };
  }

  function resolveEffectiveRoot(opts) {
    return opts && typeof opts.rootDir === 'string' && opts.rootDir.trim() ? path.resolve(opts.rootDir) : resolvedRootDir;
  }

  function resolveCompiledWithCache({ channelName, effectiveRoot, sig, fileEntries, extraTag, opts, memMap, compileFn }) {
    const noCache = Boolean(opts && opts.noCache);
    const canUseBundleCache = !noCache && Boolean(channelName) && CHANNEL_CACHE_NAMES.includes(channelName)
      && Boolean(bundleCache && typeof bundleCache.resolveChannelAssetsWithDiskCache === 'function')
      && effectiveRoot === resolvedRootDir;

    if (canUseBundleCache) {
      const cachePath = resolveBundleCachePathOption(opts);
      const curMem = typeof bundleCache.getChannelMemCache === 'function' ? bundleCache.getChannelMemCache(channelName) : null;
      if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;
      return bundleCache.resolveChannelAssetsWithDiskCache({
        channelName, sig, fileEntries, extraTag, opts, compileFn,
        toCacheEntry: (assets, sourceHash) => ({
          sourceHash, codeHash: assets.codeHash, minRuntime: assets.minRuntime,
          payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`), updatedAt: Date.now(),
        }),
        fromCacheEntry: (entry) => ({ minRuntime: entry.minRuntime, codeHash: entry.codeHash }),
      });
    }

    const memKey = `${effectiveRoot}\0${sig}`;
    if (!noCache && memMap.has(memKey)) return memMap.get(memKey);
    const compiled = compileFn();
    const result = { sig, minRuntime: compiled.minRuntime, codeHash: compiled.codeHash };
    if (!noCache && result.codeHash) setBoundedMap(memMap, memKey, result);
    return result;
  }

  function shouldEnableSidePanelVtabs(config = null) {
    const cfg = resolveCfg(config);
    return cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true;
  }

  function shouldEnableCustomAssets(config = null) {
    const cfg = resolveCfg(config);
    if (cfg?.customCss === 'on' || cfg?.customCss === true) return true;
    if (typeof cfg?.uiFont === 'string' && cfg.uiFont.trim() !== '' && cfg.uiFont.trim() !== 'default') return true;
    if (typeof cfg?.terminalFont === 'string' && cfg.terminalFont.trim() !== '' && cfg.terminalFont.trim() !== 'default') return true;
    return false;
  }

  function readCompiledSidePanelVtabsAssets(opts = null) {
    const effectiveRoot = resolveEffectiveRoot(opts);
    const baseDir = path.join(effectiveRoot, 'vendor', 'side-panel-vtabs');
    const jsEntries = SIDE_PANEL_VTABS_JS_FILES.map((name) => ({ name, rel: `vendor/side-panel-vtabs/${name}`, fullPath: path.join(baseDir, name) }));
    const cssEntries = SIDE_PANEL_VTABS_CSS_FILES.map((name) => ({ name, rel: `vendor/side-panel-vtabs/${name}`, fullPath: path.join(baseDir, name) }));
    const allEntries = [...jsEntries, ...cssEntries];
    if (allEntries.some((item) => !fs.existsSync(item.fullPath))) return { sig: '', minRuntime: '', codeHash: '' };

    return resolveCompiledWithCache({
      channelName: 'sidePanelVtabs', effectiveRoot,
      sig: allEntries.map((item) => `${item.name}:${getFileSig(item.fullPath)}`).join('|'),
      fileEntries: allEntries.map(({ rel, fullPath }) => ({ rel, fullPath })),
      extraTag: allEntries.map((item) => item.name).join(','),
      opts, memMap: vtabsMemCache,
      compileFn: () => {
        const jsParts = [];
        for (const item of jsEntries) {
          const minPart = minifySingleSource(fs.readFileSync(item.fullPath, 'utf8'), { allowMemberProps: false });
          if (minPart) jsParts.push(minPart);
        }
        const minCss = minifyCss(cssEntries.map((item) => fs.readFileSync(item.fullPath, 'utf8')).join('\n'));
        if (jsParts.length !== jsEntries.length || !minCss) return { minRuntime: '', codeHash: '' };
        const cssAssign = `globalThis.__agPrismSidePanelVtabsCss=window.__agPrismSidePanelVtabsCss=${packCssJsExpr(minCss, { flatten: false })};`;
        const bootTail = 'if(!(globalThis.__agPrismSidePanelVtabs||window.__agPrismSidePanelVtabs)&&typeof __vtabsNs.createSidePanelVerticalTabsController==="function"){const _c=__vtabsNs.createSidePanelVerticalTabsController({win:window,doc:document});window.__agPrismSidePanelVtabs=_c;globalThis.__agPrismSidePanelVtabs=_c;}';
        const minRuntime = `(()=>{const __vtabsNs={};const __vtabsInit=(fn)=>{if(typeof fn==="function")fn(__vtabsNs);};${cssAssign}${jsParts.join(';\n')};${bootTail}})()`;
        return { minRuntime, codeHash: computeHash(minRuntime) };
      },
    });
  }

  function buildSidePanelVtabsChannel(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapArgs(config, opts, ['sidePanelVerticalTabs']);
    const cfg = resolveCfg(resolvedCfg);
    if (!shouldEnableSidePanelVtabs(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledSidePanelVtabsAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    let liveCfg = null;
    try {
      const cur = (window.__agPrism || window.__agClaudeStyle)?.getState?.()?.cfg;
      if (cur && typeof cur === 'object') liveCfg = cur;
      const htmlOff = document.documentElement?.getAttribute?.('data-ag-cs-side-panel-vertical-tabs') === 'off';
      const hasLiveKey = Boolean(liveCfg && liveCfg.sidePanelVerticalTabs !== undefined);
      const liveOff = hasLiveKey ? (liveCfg.sidePanelVerticalTabs !== 'on' && liveCfg.sidePanelVerticalTabs !== true) : htmlOff;
      if (liveOff) {
        ${SIDE_PANEL_VTABS_CLEANUP_BODY}
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
    } catch {}
    const syncCfg = liveCfg && liveCfg.sidePanelVerticalTabs !== undefined ? liveCfg : Object.assign({}, liveCfg, { sidePanelVerticalTabs: 'on' });
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const existing = globalThis.__agPrismSidePanelVtabs || window.__agPrismSidePanelVtabs;
      if (existing && existing.__prismCodeHash === targetHash && !existing.getState?.()?.destroyed && existing.getStatus?.()?.status !== 'destroyed') {
        const reuseRes = existing.sync?.(syncCfg);
        if (reuseRes && reuseRes.ok === false) {
          return { ok: false, status: 'error', channel: 'sidePanelVtabs', reused: true, error: String(reuseRes.error || 'sync-failed') };
        }
        return { ok: true, reused: true, codeHash: targetHash };
      }
      try { existing?.destroy?.(); } catch {}
      ${minRuntime};
      const mod = globalThis.__agPrismSidePanelVtabs || window.__agPrismSidePanelVtabs;
      if (!mod || typeof mod !== 'object') {
        return { ok: false, status: 'error', channel: 'sidePanelVtabs', error: 'vtabs-runtime-init-failed' };
      }
      mod.__prismCodeHash = targetHash;
      window.__agPrismSidePanelVtabs = mod;
      globalThis.__agPrismSidePanelVtabs = mod;
      const syncRes = mod.sync?.(syncCfg);
      if (syncRes && syncRes.ok === false) {
        return { ok: false, status: 'error', channel: 'sidePanelVtabs', error: String(syncRes.error || 'sync-failed') };
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };
    if (needDomMarkerOnReady && typeof document.addEventListener === 'function') {
      let dead = 0;
      const cancelPending = () => {
        dead = 1;
        try { document.removeEventListener('DOMContentLoaded', onReady); } catch {}
        try { if (window.__agPrismSidePanelVtabsPending === cancelPending) delete window.__agPrismSidePanelVtabsPending; } catch {}
        try { if (globalThis.__agPrismSidePanelVtabsPending === cancelPending) delete globalThis.__agPrismSidePanelVtabsPending; } catch {}
      };
      const onReady = () => { if (dead) return; cancelPending(); try { mountOrReuse(); } catch {} };
      try { (window.__agPrismSidePanelVtabsPending || globalThis.__agPrismSidePanelVtabsPending)?.(); } catch {}
      try { window.__agPrismSidePanelVtabsPending = cancelPending; globalThis.__agPrismSidePanelVtabsPending = cancelPending; } catch {}
      document.addEventListener('DOMContentLoaded', onReady, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    const msg = String((err && err.message) || err).slice(0, 300);
    return { ok: false, status: 'error', channel: 'sidePanelVtabs', message: msg, error: msg, stack: String((err && err.stack) || '').slice(0, 600) };
  }
})()`, codeHash);
  }


  return {
    SIDE_PANEL_VTABS_JS_FILES, SIDE_PANEL_VTABS_CSS_FILES,
    SIDE_PANEL_VTABS_REMOVE_EXPRESSION, CUSTOM_ASSETS_REMOVE_EXPRESSION,
    shouldEnableSidePanelVtabs, buildSidePanelVtabsChannel,
    readCustomCssMetadata: (dir = resolvedRootDir) => readCustomCssMetadata(dir),
  };
}

const defaultBuilders = createCh18Ch19ChannelBuilders();

module.exports = {
  buildSidePanelVtabsChannel: defaultBuilders.buildSidePanelVtabsChannel,
  SIDE_PANEL_VTABS_REMOVE_EXPRESSION,
  CUSTOM_ASSETS_REMOVE_EXPRESSION,
  createCh18Ch19ChannelBuilders,
  SIDE_PANEL_VTABS_JS_FILES, SIDE_PANEL_VTABS_CSS_FILES,
  shouldEnableSidePanelVtabs: defaultBuilders.shouldEnableSidePanelVtabs,
  CUSTOM_CSS_FILENAME, MAX_CUSTOM_CSS_BYTES, DEFAULT_CUSTOM_CSS_TEMPLATE,
  resolveCustomCssPath, sanitizeCustomCssContent, readCustomCssSafe,
  createDefaultCustomCssTemplate, readCustomCssMetadata,
};
