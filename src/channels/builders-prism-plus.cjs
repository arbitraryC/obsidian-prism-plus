// Ch25: Obsidian Prism Plus Unified Launcher, Weather Capsule, Settings Modal, Categorized Model Tabs & Docked Hakimi Pet
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

const PRISM_PLUS_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismPlus || globalThis.__agPrismPlus)?.destroy?.(); } catch {}
  try { (window.__agPrismGlass12 || globalThis.__agPrismGlass12)?.destroy?.(); } catch {}
  try { (window.__agPrismPlusBridge || globalThis.__agPrismPlusBridge)?.dispose?.(); } catch {}
  try { document.getElementById?.('opp-plus-css')?.remove?.(); } catch {}
  try { document.getElementById?.('opp-refine-css')?.remove?.(); } catch {}
  try { document.getElementById?.('opp-glass-12-css')?.remove?.(); } catch {}
  try { document.getElementById?.('opp-neko-settings-css')?.remove?.(); } catch {}
  try { document.getElementById?.('opp-glass-stage')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-opp-glass12'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-prism-layout'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-prism-sidebar-style'); } catch {}
  try { document.querySelectorAll?.('#opp-topbar-group, #opp-launcher-btn, #opp-weather-btn, #opp-settings-backdrop, #opp-hakimi-stage, #opp-hakimi-restore, #opp-glass-stage, .opp-mp-tabs')?.forEach?.((el) => el.remove?.()); } catch {}
  try { document.querySelectorAll?.('[data-opp-cat-hidden]')?.forEach?.((el) => el.removeAttribute?.('data-opp-cat-hidden')); } catch {}
  for (const k of ['__agPrismPlus', '__agPrismPlusFactory', '__agPrismPlusBridge', '__agPrismPlusResolve', '__agPrismPlusBootCfg', '__agPrismPlusDisableAutoBoot', '__agPrismGlass12', '__agPrismGlass12Engine', '__agPrismNekoSettingsUi']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

function createPrismPlusChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnablePrismPlus() {
    return true;
  }

  function readCompiledPrismPlusAssets(opts = null) {
    const uiRel = 'vendor/thought-translator/thought-settings-ui.js';
    const glassRel = 'src/glass/glass-12-engine.js';
    const nekoUiRel = 'src/plus/neko-settings-ui.js';
    const clientRel = 'src/plus/prism-plus-client.js';
    const uiPath = path.join(rootDir, 'vendor', 'thought-translator', 'thought-settings-ui.js');
    const glassPath = path.join(rootDir, 'src', 'glass', 'glass-12-engine.js');
    const nekoUiPath = path.join(rootDir, 'src', 'plus', 'neko-settings-ui.js');
    const clientPath = path.join(rootDir, 'src', 'plus', 'prism-plus-client.js');
    if (!fs.existsSync(clientPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const hasUi = fs.existsSync(uiPath);
    const hasGlass = fs.existsSync(glassPath);
    const hasNekoUi = fs.existsSync(nekoUiPath);
    const sig = `${hasUi ? getFileSig(uiPath) : '0'}|${hasGlass ? getFileSig(glassPath) : '0'}|${hasNekoUi ? getFileSig(nekoUiPath) : '0'}|${getFileSig(clientPath)}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache?.getChannelMemCache?.('prismPlus');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }

    const fileEntries = [];
    if (hasUi) fileEntries.push({ rel: uiRel, fullPath: uiPath });
    if (hasGlass) fileEntries.push({ rel: glassRel, fullPath: glassPath });
    if (hasNekoUi) fileEntries.push({ rel: nekoUiRel, fullPath: nekoUiPath });
    fileEntries.push({ rel: clientRel, fullPath: clientPath });

    const compileFn = () => {
      const parts = [];
      if (hasUi) {
        parts.push(minifySingleSource(fs.readFileSync(uiPath, 'utf8'), { allowMemberProps: false }));
      }
      if (hasGlass) {
        parts.push(minifySingleSource(fs.readFileSync(glassPath, 'utf8'), { allowMemberProps: false }));
      }
      if (hasNekoUi) {
        parts.push(minifySingleSource(fs.readFileSync(nekoUiPath, 'utf8'), { allowMemberProps: false }));
      }
      parts.push(minifySingleSource(fs.readFileSync(clientPath, 'utf8'), { allowMemberProps: false }));
      const minRuntime = parts.join(';\n');
      const codeHash = computeHash(minRuntime);
      return { minRuntime, codeHash };
    };

    if (!bundleCache || typeof bundleCache.resolveChannelAssetsWithDiskCache !== 'function') {
      const assets = compileFn();
      bundleCache?.setChannelMemCache?.('prismPlus', { sig, ...assets });
      return assets;
    }

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'prismPlus',
      sig,
      fileEntries,
      opts,
      compileFn,
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minRuntime: entry.minRuntime,
        codeHash: entry.codeHash,
      }),
    });
  }

  function buildPrismPlusExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const { minRuntime, codeHash } = readCompiledPrismPlusAssets(opts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const getLiveCfg = () => {
      try {
        const st = window.__agPrism?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch {
        return null;
      }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const effectiveCfg = getLiveCfg() || bootCfg;
      const existing = window.__agPrismPlus || globalThis.__agPrismPlus;
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      try { existing?.destroy?.(); } catch {}
      try { window.__agPrismPlusDisableAutoBoot = true; globalThis.__agPrismPlusDisableAutoBoot = true; } catch {}
      ;${minRuntime};
      try { delete window.__agPrismPlusDisableAutoBoot; delete globalThis.__agPrismPlusDisableAutoBoot; } catch {}

      let mounted = window.__agPrismPlus || globalThis.__agPrismPlus;
      const factory = window.__agPrismPlusFactory || globalThis.__agPrismPlusFactory;
      if (!mounted && typeof factory === 'function') {
        try {
          mounted = factory(effectiveCfg);
        } catch {}
      }
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismPlus = mounted; } catch {}
        try { globalThis.__agPrismPlus = mounted; } catch {}
      }
      if (typeof factory === 'function') {
        try { window.__agPrismPlusFactory = factory; } catch {}
        try { globalThis.__agPrismPlusFactory = factory; } catch {}
      }
      try { mounted?.sync?.(effectiveCfg); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'prismPlus', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  return {
    shouldEnablePrismPlus,
    buildPrismPlusExpression,
    PRISM_PLUS_REMOVE_EXPRESSION,
  };
}

module.exports = {
  PRISM_PLUS_REMOVE_EXPRESSION,
  createPrismPlusChannelBuilder,
};
