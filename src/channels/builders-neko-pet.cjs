// Ch26: Obsidian Prism Plus Floating Neko Pet Channel Builder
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

const NEKO_PET_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismNekoPet || globalThis.__agPrismNekoPet)?.destroy?.(); } catch {}
  try { document.getElementById?.('opp-neko-pet-root')?.remove?.(); } catch {}
  try { document.getElementById?.('opp-neko-pet-style')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.opp-neko-particle')?.forEach?.((el) => el.remove?.()); } catch {}
  for (const k of ['__agPrismNekoPet', '__agPrismNekoPetFactory', '__agPrismNekoPetBootCfg', '__agPrismNekoPetDisableAutoBoot']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

function createNekoPetChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableNekoPet(cfg = null) {
    const resolved = cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig();
    return resolved?.nekoPetEnabled !== false;
  }

  function readCompiledNekoPetAssets(opts = null) {
    const clientRel = 'src/plus/neko-pet-client.js';
    const clientPath = path.join(rootDir, 'src', 'plus', 'neko-pet-client.js');
    if (!fs.existsSync(clientPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = getFileSig(clientPath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache?.getChannelMemCache?.('nekoPet');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }

    const fileEntries = [{ rel: clientRel, fullPath: clientPath }];
    const compileFn = () => {
      const minRuntime = minifySingleSource(fs.readFileSync(clientPath, 'utf8'), { allowMemberProps: false });
      const codeHash = computeHash(minRuntime);
      return { minRuntime, codeHash };
    };

    if (!bundleCache || typeof bundleCache.resolveChannelAssetsWithDiskCache !== 'function') {
      const assets = compileFn();
      bundleCache?.setChannelMemCache?.('nekoPet', { sig, ...assets });
      return assets;
    }

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'nekoPet',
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

  function buildNekoPetExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (!shouldEnableNekoPet(cfg)) {
      return NEKO_PET_REMOVE_EXPRESSION;
    }
    const { minRuntime, codeHash } = readCompiledNekoPetAssets(opts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const bootCfgJson = serializeJsonForEval({ nekoPetEnabled: cfg.nekoPetEnabled !== false });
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
      if (effectiveCfg && effectiveCfg.nekoPetEnabled === false) {
        try { (window.__agPrismNekoPet || globalThis.__agPrismNekoPet)?.destroy?.(); } catch {}
        return { ok: true, status: 'off' };
      }
      const existing = window.__agPrismNekoPet || globalThis.__agPrismNekoPet;
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      try { existing?.destroy?.(); } catch {}
      try { window.__agPrismNekoPetDisableAutoBoot = true; globalThis.__agPrismNekoPetDisableAutoBoot = true; } catch {}
      ;${minRuntime};
      try { delete window.__agPrismNekoPetDisableAutoBoot; delete globalThis.__agPrismNekoPetDisableAutoBoot; } catch {}

      let mounted = window.__agPrismNekoPet || globalThis.__agPrismNekoPet;
      const factory = window.__agPrismNekoPetFactory || globalThis.__agPrismNekoPetFactory;
      if (!mounted && typeof factory === 'function') {
        try {
          mounted = factory(effectiveCfg);
        } catch {}
      }
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismNekoPet = mounted; } catch {}
        try { globalThis.__agPrismNekoPet = mounted; } catch {}
      }
      if (typeof factory === 'function') {
        try { window.__agPrismNekoPetFactory = factory; } catch {}
        try { globalThis.__agPrismNekoPetFactory = factory; } catch {}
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
    return { ok: false, status: 'error', channel: 'nekoPet', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  return {
    shouldEnableNekoPet,
    buildNekoPetExpression,
    NEKO_PET_REMOVE_EXPRESSION,
  };
}

module.exports = {
  NEKO_PET_REMOVE_EXPRESSION,
  createNekoPetChannelBuilder,
};
