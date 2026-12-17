// Ch27: Obsidian Prism Plus Bookmarks Channel Builder (adapted from LNPANDY/agy-bookmarks, MIT)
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

const BOOKMARKS_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismBookmarks || globalThis.__agPrismBookmarks)?.destroy?.(); } catch {}
  for (const id of ['opp-bookmarks-root', 'opp-bookmarks-drawer', 'opp-bookmarks-fab', 'opp-bookmarks-backdrop', 'opp-bookmarks-popover', 'opp-bookmarks-selection-bar', 'opp-bookmarks-toast', 'opp-bookmarks-style']) {
    try { document.getElementById?.(id)?.remove?.(); } catch {}
  }
  try { document.querySelectorAll?.('[data-opp-bookmarks-owned="1"]')?.forEach?.((el) => el.remove?.()); } catch {}
  for (const k of ['__agPrismBookmarks', '__agPrismBookmarksFactory', '__agPrismBookmarksBootCfg', '__agPrismBookmarksDisableAutoBoot']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

function createBookmarksChannelBuilder({ rootDir, readConfig, bundleCache }) {
  function shouldEnableBookmarks(cfg = null) {
    const resolved = cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig();
    return resolved?.bookmarksEnabled !== false;
  }

  function readCompiledBookmarksAssets(opts = null) {
    const clientRel = 'vendor/bookmarks/bookmarks-client.js';
    const clientPath = path.join(rootDir, 'vendor', 'bookmarks', 'bookmarks-client.js');
    if (!fs.existsSync(clientPath)) {
      return { sig: '', minRuntime: '', codeHash: '' };
    }
    const sig = getFileSig(clientPath);
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache?.getChannelMemCache?.('bookmarks');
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
      bundleCache?.setChannelMemCache?.('bookmarks', { sig, ...assets });
      return assets;
    }

    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'bookmarks',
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

  function buildBookmarksExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (!shouldEnableBookmarks(cfg)) {
      return BOOKMARKS_REMOVE_EXPRESSION;
    }
    const { minRuntime, codeHash } = readCompiledBookmarksAssets(opts);
    if (!minRuntime || !codeHash) {
      return '';
    }
    const bootCfgJson = serializeJsonForEval({
      bookmarksEnabled: cfg.bookmarksEnabled !== false,
      language: cfg.language || cfg.lang || 'auto',
    });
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
      if (effectiveCfg && effectiveCfg.bookmarksEnabled === false) {
        try { (window.__agPrismBookmarks || globalThis.__agPrismBookmarks)?.destroy?.(); } catch {}
        return { ok: true, status: 'off' };
      }
      const existing = window.__agPrismBookmarks || globalThis.__agPrismBookmarks;
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      try { existing?.destroy?.(); } catch {}
      try { window.__agPrismBookmarksDisableAutoBoot = true; globalThis.__agPrismBookmarksDisableAutoBoot = true; } catch {}
      ;${minRuntime};
      try { delete window.__agPrismBookmarksDisableAutoBoot; delete globalThis.__agPrismBookmarksDisableAutoBoot; } catch {}

      let mounted = window.__agPrismBookmarks || globalThis.__agPrismBookmarks;
      const factory = window.__agPrismBookmarksFactory || globalThis.__agPrismBookmarksFactory;
      if (!mounted && typeof factory === 'function') {
        try {
          mounted = factory(effectiveCfg);
        } catch {}
      }
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { window.__agPrismBookmarks = mounted; } catch {}
        try { globalThis.__agPrismBookmarks = mounted; } catch {}
      }
      if (typeof factory === 'function') {
        try { window.__agPrismBookmarksFactory = factory; } catch {}
        try { globalThis.__agPrismBookmarksFactory = factory; } catch {}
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
    return { ok: false, status: 'error', channel: 'bookmarks', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  return {
    shouldEnableBookmarks,
    buildBookmarksExpression,
    BOOKMARKS_REMOVE_EXPRESSION,
  };
}

module.exports = {
  BOOKMARKS_REMOVE_EXPRESSION,
  createBookmarksChannelBuilder,
};
