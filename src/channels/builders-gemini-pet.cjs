// Ch28: Obsidian Prism Plus Gemini-chan 720p Desktop Pet Channel Builder (adapted from Chenxuan-Xie/antigravity-gemini-pet, MIT)
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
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

const GEMINI_PET_REMOVE_EXPRESSION = `(() => {
  try { (window.__agyGeminiPetCleanup || globalThis.__agyGeminiPetCleanup)?.(); } catch {}
  for (const id of ['agy-gemini-pet-root', 'agy-gemini-pet-menu', 'agy-gemini-pet-fx', 'agy-gemini-pet-particles', 'agy-gemini-pet-style']) {
    try { document.getElementById?.(id)?.remove?.(); } catch {}
  }
  for (const k of ['__agyGeminiPet', '__agyGeminiPetCleanup', '__agyPetAssetBase']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

function createGeminiPetChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableGeminiPet(cfg = null) {
    const resolved = cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig();
    return resolved?.geminiPetEnabled !== false;
  }

  function readCompiledGeminiPetAssets(opts = null) {
    const clientRel = 'vendor/gemini-pet/pet-widget.js';
    const clientPath = path.join(rootDir, 'vendor', 'gemini-pet', 'pet-widget.js');
    if (!fs.existsSync(clientPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = getFileSig(clientPath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache?.getChannelMemCache?.('geminiPet');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }

    const fileEntries = [{ rel: clientRel, fullPath: clientPath }];
    const compileFn = () => {
      const raw = fs.readFileSync(clientPath, 'utf8');
      let minRuntime = raw;
      try {
        const candidate = minifySingleSource(raw, { allowMemberProps: false });
        if (candidate) {
          new vm.Script(candidate, { filename: 'gemini-pet-min.js' });
          minRuntime = candidate;
        }
      } catch {
        minRuntime = raw;
      }
      const codeHash = computeHash(minRuntime);
      return { minRuntime, codeHash };
    };

    if (!bundleCache || typeof bundleCache.resolveChannelAssetsWithDiskCache !== 'function') {
      const assets = compileFn();
      bundleCache?.setChannelMemCache?.('geminiPet', { sig, ...assets });
      return assets;
    }

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'geminiPet',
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

  function buildGeminiPetExpression(config = null, serverMetaOrOpts = null, maybeOpts = null) {
    const isServerMeta = Boolean(
      serverMetaOrOpts &&
        typeof serverMetaOrOpts === 'object' &&
        ('assetBaseUrl' in serverMetaOrOpts || 'port' in serverMetaOrOpts)
    );
    const serverMeta = isServerMeta ? serverMetaOrOpts : null;
    const opts = isServerMeta ? maybeOpts : serverMetaOrOpts;
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (!shouldEnableGeminiPet(cfg)) {
      return GEMINI_PET_REMOVE_EXPRESSION;
    }
    const { minRuntime, codeHash } = readCompiledGeminiPetAssets(opts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const assetBaseUrl =
      serverMeta && typeof serverMeta.assetBaseUrl === 'string' && serverMeta.assetBaseUrl.trim()
        ? serverMeta.assetBaseUrl.trim()
        : '';
    const effectiveHash = assetBaseUrl ? computeHash(`${codeHash}|${assetBaseUrl}`) : codeHash;
    const bootCfgJson = serializeJsonForEval({
      geminiPetEnabled: cfg.geminiPetEnabled !== false,
      assetBaseUrl,
    });
    const hashJson = serializeJsonForEval(effectiveHash);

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
    const assetBase = typeof bootCfg.assetBaseUrl === 'string' ? bootCfg.assetBaseUrl : '';
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const effectiveCfg = getLiveCfg() || bootCfg;
      if (effectiveCfg && effectiveCfg.geminiPetEnabled === false) {
        try { (window.__agyGeminiPetCleanup || globalThis.__agyGeminiPetCleanup)?.(); } catch {}
        return { ok: true, status: 'off' };
      }
      const existing = window.__agyGeminiPet || globalThis.__agyGeminiPet;
      if (existing && existing.__prismCodeHash === targetHash && (!assetBase || existing.__prismAssetBase === assetBase)) {
        return { ok: true, reused: true, codeHash: targetHash };
      }

      try { (window.__agyGeminiPetCleanup || globalThis.__agyGeminiPetCleanup)?.(); } catch {}
      if (assetBase) {
        try { window.__agyPetAssetBase = assetBase; } catch {}
        try { globalThis.__agyPetAssetBase = assetBase; } catch {}
      }
      ;${minRuntime};

      const mounted = window.__agyGeminiPet || globalThis.__agyGeminiPet;
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        mounted.__prismAssetBase = assetBase;
      }
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'geminiPet', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, effectiveHash);
  }

  return {
    shouldEnableGeminiPet,
    buildGeminiPetExpression,
    GEMINI_PET_REMOVE_EXPRESSION,
  };
}

module.exports = {
  GEMINI_PET_REMOVE_EXPRESSION,
  createGeminiPetChannelBuilder,
};
