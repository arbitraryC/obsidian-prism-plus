// 通道 13（Telemetry / Capsule Context & Alert Footer）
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

const TELEMETRY_FILES = Object.freeze([
  'vendor/capsule-deck/capsule-deck-client.js',
]);

const TELEMETRY_CFG_KEYS = Object.freeze([
  'telemetryModule',
  'telemetryQuotaMode',
  'telemetryMetrics',
  'telemetrySpeedCard',
  'telemetryCardOrder',
  'capsuleDeckEnabled',
  'capsuleShowCacheHit',
  'capsuleShowSpeed',
  'capsuleShowGitBranch',
  'capsuleSpeedAnim',
  'capsuleShowBreakdown',
  'capsuleShowTurnMetrics',
  'capsuleCacheWarnMin',
  'capsuleCacheColdMin',
  'capsuleContextWarnPct',
  'capsuleContextCriticalPct',
  'capsuleQueueWarnSec',
  'language',
  'lang',
]);

function unwrapConfigAndOpts(config, opts, cfgKeys) {
  let resolvedCfg = config;
  let resolvedOpts = opts;
  if (
    !resolvedOpts &&
    config &&
    typeof config === 'object' &&
    ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
    !cfgKeys.some((k) => k in config)
  ) {
    resolvedOpts = config;
    resolvedCfg = null;
  }
  return { resolvedCfg, resolvedOpts };
}

function createTelemetryChannelBuilders({ rootDir, readConfig, bundleCache }) {
  function shouldEnableTelemetry(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (cfg.capsuleDeckEnabled === false) return false;
    return cfg.telemetryModule !== 'off' && cfg.telemetryModule !== false;
  }

  function readCompiledTelemetryAssets(opts = null) {
    const fileEntries = [];
    const sigParts = [];
    for (const rel of TELEMETRY_FILES) {
      const fullPath = path.join(rootDir, rel);
      if (!fs.existsSync(fullPath)) {
        return { sig: '', minRuntime: '', codeHash: '' };
      }
      fileEntries.push({ rel, fullPath });
      sigParts.push(getFileSig(fullPath));
    }
    const sig = sigParts.join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('telemetry');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'telemetry',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const chunks = fileEntries.map((entry) =>
          minifySingleSource(fs.readFileSync(entry.fullPath, 'utf8'), { allowMemberProps: false }),
        );
        const minRuntime = chunks.join(';\n');
        const codeHash = computeHash(minRuntime);
        return { minRuntime, codeHash };
      },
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

  function buildTelemetryChannelExpression(config = null, opts = null) {
    const { resolvedCfg, resolvedOpts } = unwrapConfigAndOpts(config, opts, TELEMETRY_CFG_KEYS);
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableTelemetry(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledTelemetryAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval(cfg);
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}
    const g = globalThis;
    const w = (typeof window !== 'undefined' && window) || g;
    const d = (typeof document !== 'undefined' && document) || null;
    const GK = ['__agPrismTelemetry', '__agPrismCapsuleDeck', '__agVialCore', '__agPrismCapsuleSkin', '__agCsPulseCardLayout', '__agCsTelemetrySpeedCard', '__agCsPulseVialBridge', '__agCsPulseBridgeInst'];
    const cleanupTelemetry = () => {
      try { (w.__agPrism || w.__agClaudeStyle)?.detachTelemetry?.(); } catch {}
      for (const k of GK) {
        try { (g[k] || w[k])?.destroy?.(); } catch {}
        try { delete w[k]; } catch {}
        try { delete g[k]; } catch {}
      }
      if (d) {
        try { d.querySelectorAll?.('#opp-capsule-strip,#opp-capsule-pop,#opp-capsule-style,#ag-prism-pulse-bar,#ag-pulse-status-bar,[data-ag-prism-pulse-bar],[data-ag-pulse-bar],[data-ag-prism-fallback="1"]')?.forEach?.((el) => el.remove?.()); } catch {}
      }
    };
    const getLiveCfg = () => {
      try {
        const st = (w.__agPrism || w.__agClaudeStyle)?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch { return null; }
    };

    const bootCfg = ${bootCfgJson};
    const targetHash = ${hashJson};
    const mountTelemetry = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(d?.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      if (liveCfg && (liveCfg.telemetryModule === 'off' || liveCfg.telemetryModule === false || liveCfg.capsuleDeckEnabled === false)) {
        cleanupTelemetry();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const existing = w.__agPrismTelemetry || g.__agPrismTelemetry;
      const hasDeck = Boolean(w.__agPrismCapsuleDeck || g.__agPrismCapsuleDeck);
      if (existing && !existing.getState?.()?.destroyed && existing.__prismCodeHash === targetHash && hasDeck && typeof existing.sync === 'function') {
        try { existing.sync(effectiveCfg); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupTelemetry();
      ;${minRuntime};

      const deck = g.__agPrismCapsuleDeck || w.__agPrismCapsuleDeck;
      if (deck) {
        try { w.__agPrismCapsuleDeck = deck; g.__agPrismCapsuleDeck = deck; } catch {}
      }
      const mounted = deck && typeof deck.mountCapsuleDeck === 'function'
        ? deck.mountCapsuleDeck(effectiveCfg, { window: w, document: d })
        : (w.__agPrismTelemetry || g.__agPrismTelemetry || deck);
      if (mounted && typeof mounted === 'object') {
        mounted.__prismCodeHash = targetHash;
        try { w.__agPrismTelemetry = mounted; } catch {}
        try { g.__agPrismTelemetry = mounted; } catch {}
      }
      try { mounted?.sync?.(effectiveCfg); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !d?.documentElement) && d && typeof d.addEventListener === 'function') {
      d.addEventListener('DOMContentLoaded', () => { try { mountTelemetry(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountTelemetry();
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
})()`, codeHash);
  }

  return {
    shouldEnableTelemetry,
    buildTelemetryChannelExpression,
  };
}

module.exports = {
  createTelemetryChannelBuilders,
  TELEMETRY_FILES,
  TELEMETRY_CFG_KEYS,
};
