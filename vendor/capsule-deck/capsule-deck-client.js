"use strict";
(function (root, factory) {
  var api = factory(root);
  try {
    if (typeof module === "object" && module && typeof module.exports === "object") {
      module.exports = api;
    }
  } catch (err) {}
  try {
    if (root && typeof root === "object") {
      root.__agPrismCapsuleDeck = api;
      root.__agPrismTelemetry = api;
    }
  } catch (err) {}
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function (globalRoot) {
  var STRIP_ID = "opp-capsule-strip";
  var POP_ID = "opp-capsule-pop";
  var POP_CTX_ID = "opp-capsule-pop-ctx";
  var POP_ALERT_ID = "opp-capsule-pop-alert";
  var POP_GIT_ID = "opp-capsule-pop-git";
  var STYLE_ID = "opp-capsule-style";
  var POP_Z_INDEX = 2147483500;
  var UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  var ERROR_KEYS = {
    quota_exhausted: ["额度耗尽", "Quota exhausted", "请求报告额度耗尽。可切换其他可用模型，或等待额度重置。", "Quota reached for this model. Switch models or wait for reset."],
    rate_limited: ["429 限流", "Rate limited", "本次模型请求受到频率限制，请稍后重试。", "Model requests are currently rate limited."],
    request_timeout: ["请求超时", "Timeout", "这次模型请求超时，本轮仍可能继续。", "The model request timed out."],
    network_error: ["断连", "Network error", "这次模型请求连接失败，请检查连接后重试。", "Network connection failed for this request."],
    auth_error: ["验证异常", "Auth error", "本次请求未通过验证或权限检查，请检查登录状态和账号权限。", "Authentication or permission check failed."],
    service_unavailable: ["服务繁忙", "Service busy", "模型服务暂不可用，可稍后重试或切换其他模型。", "Model service is temporarily unavailable."],
    unknown: ["未知原因", "Request error", "本次模型请求失败，但报告的信息不足以识别已知原因。", "The model request failed for an unspecified reason."],
  };

  function isZhLang(lang) {
    var s = String(lang || "").toLowerCase();
    if (s.startsWith("zh")) return true;
    if (s === "auto" || !s) {
      try {
        var nav = typeof navigator !== "undefined" ? String(navigator.language || "") : "";
        if (nav.toLowerCase().startsWith("zh")) return true;
      } catch (err) {}
      return true;
    }
    return false;
  }

  function clampNum(v, fallback, min, max) {
    var n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    if (typeof min === "number" && n < min) return min;
    if (typeof max === "number" && n > max) return max;
    return n;
  }

  function formatCompactTokens(n) {
    var num = Number(n);
    if (!Number.isFinite(num) || num <= 0) return "0";
    if (num >= 1000000) return (num / 1000000).toFixed(num >= 10000000 ? 1 : 2).replace(/\.0+$/, "") + "M";
    if (num >= 1000) return (num / 1000).toFixed(num >= 100000 ? 0 : 1).replace(/\.0$/, "") + "k";
    return String(Math.round(num));
  }

  function formatSec(n) {
    var num = Number(n);
    if (!Number.isFinite(num) || num < 0) return "—";
    return num.toFixed(1) + "s";
  }

  function formatAge(ageMs, zh) {
    if (!Number.isFinite(ageMs) || ageMs < 0) return "—";
    var sec = Math.floor(ageMs / 1000);
    if (sec < 60) return sec + (zh ? " 秒前" : "s ago");
    var min = Math.floor(sec / 60);
    if (min < 60) return min + (zh ? " 分钟前" : "m ago");
    return Math.floor(min / 60) + (zh ? " 小时前" : "h ago");
  }

  function normalizePrefs(cfg) {
    var c = cfg && typeof cfg === "object" ? cfg : {};
    return {
      enabled: c.capsuleDeckEnabled !== false && c.telemetryModule !== "off" && c.telemetryModule !== false,
      showCacheHit: c.capsuleShowCacheHit === true,
      showSpeed: c.capsuleShowSpeed !== false,
      showGitBranch: c.capsuleShowGitBranch !== false,
      speedAnim: c.capsuleSpeedAnim !== false,
      showBreakdown: c.capsuleShowBreakdown !== false,
      showTurnMetrics: c.capsuleShowTurnMetrics === true,
      cacheWarnMin: clampNum(c.capsuleCacheWarnMin, 3, 1, 60),
      cacheColdMin: clampNum(c.capsuleCacheColdMin, 4, 1, 120),
      contextWarnPct: clampNum(c.capsuleContextWarnPct, 75, 10, 99),
      contextCriticalPct: clampNum(c.capsuleContextCriticalPct, 90, 20, 100),
      queueWarnSec: Math.round(clampNum(c.capsuleQueueWarnSec, 30, 1, 999)),
      zh: isZhLang(c.language || c.lang),
    };
  }

  /**
   * Computes a pure view-model for Context Capsule & Error/First-Token Wait Alert Capsule.
   */
  function computeCapsuleViewModel(snapshot, cfg, nowMs, running) {
    var prefs = normalizePrefs(cfg);
    var now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
    var snap = snapshot && typeof snapshot === "object" ? snapshot : {};
    var found = Boolean(snap.found && (Number(snap.contextTokens) > 0 || Number(snap.maxContextTokens) > 0 || (snap.requestError && snap.requestError.kind !== "none") || snap.turnQueue));
    var tokens = Math.max(0, Number(snap.contextTokens) || 0);
    var limit = Math.max(0, Number(snap.maxContextTokens) || 0);
    var ratio = limit > 0 ? Math.min(1, tokens / limit) : 0;
    var pct = limit > 0 ? Math.round((tokens / limit) * 100) : 0;
    var cachedIn = Math.max(0, Number(snap.cachedIn) || 0);
    var uncachedIn = Math.max(0, Number(snap.uncachedIn) || 0);
    var cacheTotal = cachedIn + uncachedIn;
    var cacheHitPct = cacheTotal > 0 ? Math.round((cachedIn / cacheTotal) * 100) : null;
    var lastStepEpochMs = Number(snap.lastStepEpochMs) || 0;
    var cacheAgeMs = lastStepEpochMs > 0 && now >= lastStepEpochMs ? now - lastStepEpochMs : -1;
    var cacheAgeMin = cacheAgeMs >= 0 ? cacheAgeMs / 60000 : -1;
    var cacheState = "fresh";
    if (cacheAgeMin >= prefs.cacheColdMin) cacheState = "cold";
    else if (cacheAgeMin >= prefs.cacheWarnMin) cacheState = "warn";

    var errObj = snap.requestError && typeof snap.requestError === "object" ? snap.requestError : { kind: "none" };
    var errKind = String(errObj.kind || "none");
    var contextOverflow = errKind === "context_overflow";
    var contextTone = contextOverflow || pct >= prefs.contextCriticalPct ? "error" : pct >= prefs.contextWarnPct ? "warning" : "";

    var alert = { mode: "none", visible: false, label: "", heading: "", detail: "", diagnostic: "", queueCount: 0, liveWaitSec: 0 };
    if (ERROR_KEYS[errKind]) {
      var tuple = ERROR_KEYS[errKind];
      var lbl = prefs.zh ? tuple[0] : tuple[1];
      var det = prefs.zh ? tuple[2] : tuple[3];
      if (errKind === "rate_limited" && typeof errObj.retryAfterSec === "number" && Number.isFinite(errObj.retryAfterSec)) {
        det += (prefs.zh ? " 建议等待 " : " Retry in ") + Math.ceil(errObj.retryAfterSec) + "s";
      }
      alert = {
        mode: "error",
        visible: true,
        label: lbl,
        heading: lbl,
        detail: det,
        diagnostic: String(errObj.diagnostic || ""),
        queueCount: 0,
        liveWaitSec: 0,
      };
    } else if (snap.turnQueue && typeof snap.turnQueue === "object") {
      var tq = snap.turnQueue;
      var thr = prefs.queueWarnSec;
      var slowWaits = Array.isArray(tq.waits) ? tq.waits.filter(function (v) { return Number.isFinite(v) && v >= thr; }) : [];
      var canLiveWait = Boolean(
        !tq.turnTerminal &&
        !tq.hasActiveTool &&
        !tq.hasStreamingPlanner &&
        Number.isFinite(tq.waitingSinceMs) &&
        tq.waitingSinceMs > 0 &&
        (running || tq.hasPendingPlanner)
      );
      var liveWaitSec = canLiveWait ? Math.max(0, (now - tq.waitingSinceMs) / 1000) : 0;
      var liveExceeded = canLiveWait && liveWaitSec >= thr;
      var qCount = slowWaits.length + (liveExceeded ? 1 : 0);
      if (qCount > 0) {
        var liveInt = Math.floor(liveWaitSec);
        var mult = qCount > 1 ? "\u00d7" + qCount : "";
        var shortWord = prefs.zh ? "等待" : "Wait";
        var qLabel = liveExceeded ? shortWord + mult + " " + liveInt + "s" : shortWord + mult;
        var qHead = (prefs.zh ? "首字等待" : "First-token wait") + (mult ? " " + mult : "");
        var qDetail = prefs.zh
          ? "本轮有 " + qCount + " 段等待达到 " + thr + " 秒。" + (liveExceeded ? " 当前已等待约 " + liveInt + " 秒。" : "")
          : qCount + " wait segment(s) reached " + thr + "s." + (liveExceeded ? " Currently waiting " + liveInt + "s." : "");
        var waitsList = slowWaits.map(function (v) { return Math.round(v) + "s"; });
        if (liveExceeded) waitsList.push(liveInt + "s+");
        alert = {
          mode: "queue",
          visible: true,
          label: qLabel,
          heading: qHead,
          detail: qDetail,
          diagnostic: (prefs.zh ? "达阈记录: " : "Waits >= " + thr + "s: ") + waitsList.join(", "),
          queueCount: qCount,
          liveWaitSec: liveWaitSec,
        };
      }
    }

    var turn0 = Math.max(0, Number(snap.turn0Tokens) || 0);
    var thinkTok = Math.max(0, Number(snap.totalThinkingTokens) || 0);
    var outTok = Math.max(0, Number(snap.totalOutputTokens) || 0);
    var readTok = Math.max(0, tokens - turn0 - thinkTok - outTok);
    var tSpeed = snap.turnSpeed && typeof snap.turnSpeed === "object" ? snap.turnSpeed : null;
    var activeSpeed = (tSpeed && tSpeed.generation && tSpeed.generation.tps !== null) ? tSpeed.generation : (snap.generation || {});
    var tps = Number.isFinite(Number(activeSpeed.tps)) ? Number(activeSpeed.tps) : null;
    var speedTone = tps === null ? "idle" : tps >= 25 ? "fast" : tps >= 10 ? "mid" : "slow";
    var completedAtMs = Number(tSpeed && tSpeed.completedAtMs) || 0;
    var speedRecent = tps !== null && ((tSpeed && tSpeed.hasActiveStep) || (completedAtMs > 0 && now - completedAtMs <= 15000));

    return {
      prefs: prefs,
      found: found,
      tokens: tokens,
      limit: limit,
      ratio: ratio,
      pct: pct,
      contextLabel: limit > 0 ? pct + "%" : "--%",
      contextTone: contextTone,
      contextOverflow: contextOverflow,
      cacheHitPct: cacheHitPct,
      cacheAgeMs: cacheAgeMs,
      cacheState: cacheState,
      cachedIn: cachedIn,
      uncachedIn: uncachedIn,
      turn0: turn0,
      readTokens: readTok,
      thinkTokens: thinkTok,
      outputTokens: outTok,
      compactionCount: Math.max(0, Number(snap.compactionCount) || 0),
      tps: tps,
      speedLabel: tps !== null ? tps.toFixed(1) + " tok/s" : "—",
      speedTone: speedTone,
      speedHot: speedRecent,
      speedActive: Boolean(tSpeed && tSpeed.hasActiveStep),
      generation: activeSpeed,
      avgTps: Number.isFinite(Number(snap.avgTps)) ? Number(snap.avgTps) : null,
      tpsStdDev: Number.isFinite(Number(snap.tpsStdDev)) ? Number(snap.tpsStdDev) : null,
      measuredSpeedRequests: Math.max(0, Number(snap.measuredSpeedRequests) || 0),
      turnMetrics: snap.turnMetrics || null,
      alert: alert,
    };
  }

  var CAPSULE_CSS = [
    "@keyframes opp-cap-pulse{0%,100%{transform:scale(1);opacity:.92}50%{transform:scale(1.28);opacity:.55}}",
    "#" + STRIP_ID + "{position:relative;display:inline-flex;align-items:center;gap:2px;margin-left:4px;flex:0 0 auto;z-index:36;user-select:none;-webkit-user-select:none;font-size:12px;line-height:1;color:var(--muted-foreground,rgba(168,176,192,.78));font-family:var(--font-sans,system-ui,-apple-system,'Segoe UI',sans-serif)}",
    "#" + STRIP_ID + "[hidden]{display:none!important}",
    "#" + STRIP_ID + " .opp-cap-grp{position:relative;display:inline-flex;align-items:center}",
    "#" + STRIP_ID + " .opp-cap-grp[hidden]{display:none!important}",
    "#" + STRIP_ID + " .opp-cap-pill{position:relative;display:inline-flex;align-items:center;gap:5px;padding:3px 5px;border-radius:6px;border:none;background:transparent;color:inherit;font:inherit;line-height:1.2;cursor:pointer;white-space:nowrap;transition:background-color 120ms ease,color 120ms ease}",
    "#" + STRIP_ID + " .opp-cap-pill:hover,#" + STRIP_ID + " .opp-cap-pill[aria-expanded='true']{background:var(--secondary,rgba(128,128,128,.12));color:var(--foreground,#eef2f7)}",
    "#" + STRIP_ID + " .opp-cap-svg{width:14px;height:14px;flex:0 0 auto;color:var(--muted-foreground,rgba(168,176,192,.78));transition:color 240ms ease}",
    "#" + STRIP_ID + " .opp-cap-val{font-variant-numeric:tabular-nums}",
    "#" + STRIP_ID + " .opp-cap-cache{font-variant-numeric:tabular-nums;color:inherit}",
    "#" + STRIP_ID + " .opp-cap-cache::before{content:'\\00b7';margin-inline-end:5px;opacity:.55}",
    "#" + STRIP_ID + " .opp-cap-speed{display:inline-flex;align-items:center;gap:4px;font-variant-numeric:tabular-nums;transition:color 400ms ease}",
    "#" + STRIP_ID + " .opp-cap-speed::before{content:'\\00b7';margin-inline-end:1px;opacity:.55}",
    "#" + STRIP_ID + " .opp-cap-sdot{width:5px;height:5px;border-radius:999px;background:currentColor;flex:0 0 auto}",
    "#" + STRIP_ID + " .opp-cap-speed[data-hot='0']{opacity:.76}",
    "#" + STRIP_ID + " .opp-cap-speed[data-hot='1'][data-tone='fast']{color:#4ea84e}",
    "#" + STRIP_ID + " .opp-cap-speed[data-hot='1'][data-tone='mid']{color:#d4940a}",
    "#" + STRIP_ID + " .opp-cap-speed[data-hot='1'][data-tone='slow']{color:#e06c75}",
    "#" + STRIP_ID + " .opp-cap-sdot[data-anim='1'][data-active='1']{animation:opp-cap-pulse 1.3s ease-in-out infinite}",
    "#" + STRIP_ID + " .opp-cap-pill[data-cache-state='warn'] .opp-cap-svg{color:rgba(206,168,92,.88)}",
    "#" + STRIP_ID + " .opp-cap-pill[data-cache-state='cold'] .opp-cap-svg{color:#e06c75}",
    "#" + STRIP_ID + " .opp-cap-pill[data-context-tone='warning'] .opp-cap-val{color:#d4940a;font-weight:500}",
    "#" + STRIP_ID + " .opp-cap-pill[data-context-tone='error'] .opp-cap-val{color:#e06c75;font-weight:600}",
    "#" + STRIP_ID + " .opp-cap-compact-btn{gap:3px;padding:3px 6px;margin-left:1px}",
    "#" + STRIP_ID + " .opp-cap-compact-btn:hover{background:rgba(92,198,252,.13);color:#9be3ff}",
    "#" + STRIP_ID + " .opp-cap-compact-btn:hover .opp-cap-svg{color:#7dd3fc}",
    "#" + STRIP_ID + " .opp-cap-compact-btn .opp-cap-svg{width:12px;height:12px}",
    "#" + STRIP_ID + " .opp-cap-compact-btn[data-flash='ok'],#" + STRIP_ID + " .opp-cap-compact-btn[data-flash='ok'] .opp-cap-svg{color:#4ea84e}",
    "#" + STRIP_ID + " .opp-cap-compact-btn[data-flash='warn'],#" + STRIP_ID + " .opp-cap-compact-btn[data-flash='warn'] .opp-cap-svg{color:#d4940a}",
    "#" + STRIP_ID + " .opp-cap-compact-lbl{font-size:11px;font-weight:500;white-space:nowrap}",
    ".opp-cap-actions{display:flex;gap:6px;margin-top:7px;padding-top:7px;border-top:1px solid color-mix(in srgb,var(--foreground,#fff) 9%,transparent)}",
    ".opp-cap-act-btn{flex:1;height:24px;padding:0 7px;border-radius:6px;border:1px solid color-mix(in srgb,var(--foreground,#fff) 14%,transparent);background:color-mix(in srgb,var(--foreground,#fff) 5%,transparent);color:inherit;font-family:inherit;font-size:10.5px;font-weight:500;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:4px;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}",
    ".opp-cap-act-btn:hover{background:color-mix(in srgb,var(--foreground,#fff) 11%,transparent);border-color:color-mix(in srgb,var(--foreground,#fff) 24%,transparent)}",
    ".opp-cap-act-btn[data-primary='1']{background:rgba(92,198,252,.14);border-color:rgba(92,198,252,.32);color:#bae6fd}",
    ".opp-cap-act-btn[data-primary='1']:hover{background:rgba(92,198,252,.22);border-color:rgba(92,198,252,.48);color:#e0f2fe}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill{color:#e06c75}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill .opp-cap-svg{color:#e06c75}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill:hover,#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill[aria-expanded='true']{background:rgba(224,108,117,.12);color:#fca5a5}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill{color:#d4940a}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill .opp-cap-svg{color:#d4940a}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill:hover,#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill[aria-expanded='true']{background:rgba(212,148,10,.12);color:#fbbf24}",
    "#" + STRIP_ID + " .opp-cap-grp [data-alert-icon]{display:none}",
    "#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] [data-alert-icon='error'],#" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] [data-alert-icon='queue']{display:inline-block}",
    '.opp-cap-pop,.opp-cap-pop[data-opp-capsule-portal="1"],#' + STRIP_ID + " .opp-cap-pop{box-sizing:border-box;position:fixed;left:8px;bottom:8px;top:auto;right:auto;width:228px;padding:10px 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--foreground,#fff) 13%,transparent);background:var(--ag-cs-menu-bg,rgba(15,18,25,.96));backdrop-filter:blur(18px) saturate(145%);box-shadow:0 16px 38px -10px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.07);color:var(--foreground,#f4f4f6);font-family:var(--font-sans,system-ui,-apple-system,'Segoe UI',sans-serif);font-size:11.5px;line-height:1.45;z-index:" + POP_Z_INDEX + ";pointer-events:auto}",
    "#" + STRIP_ID + ' .opp-cap-pop:not([data-opp-capsule-portal="1"]){position:absolute;bottom:calc(100% + 8px);left:0}',
    "#" + STRIP_ID + " .opp-cap-grp[data-opp-el='grpAlert'] .opp-cap-pop,.opp-cap-pop[data-opp-el='alertPop'],#" + POP_ALERT_ID + "{width:240px}",
    '.opp-cap-pop[hidden],.opp-cap-pop[data-opp-capsule-portal="1"][hidden],#' + STRIP_ID + " .opp-cap-pop[hidden]{display:none!important}",
    ".opp-cap-cachebar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:7px;margin-bottom:7px;border-bottom:1px solid color-mix(in srgb,var(--foreground,#fff) 9%,transparent);font-size:11px;font-weight:500}",
    ".opp-cap-cache-l{display:inline-flex;align-items:center;gap:5px;min-width:0}",
    ".opp-cap-cachebar[data-state='fresh'] .opp-cap-cache-l{color:#4ea84e}",
    ".opp-cap-cachebar[data-state='warn'] .opp-cap-cache-l{color:#d4940a}",
    ".opp-cap-cachebar[data-state='cold'] .opp-cap-cache-l{color:#e06c75}",
    ".opp-cap-cache-age{font-size:10.5px;opacity:.7;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".opp-cap-summary{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:6px;font-size:11.5px}",
    ".opp-cap-pct strong{font-weight:600;font-size:12.5px;font-variant-numeric:tabular-nums}",
    ".opp-cap-frac{font-size:10.5px;opacity:.75;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".opp-cap-track{display:flex;width:100%;height:4px;border-radius:2px;overflow:hidden;background:rgba(255,255,255,.09);margin-bottom:9px}",
    ".opp-cap-seg{height:100%;transition:width .2s ease}",
    ".opp-cap-rows{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:8px}",
    ".opp-cap-col{display:grid;grid-template-columns:2.5px minmax(0,1fr);column-gap:5px;row-gap:1px;align-items:center;min-width:0}",
    ".opp-cap-bar{grid-row:1 / span 2;width:2.5px;height:100%;min-height:22px;border-radius:1.5px;display:block}",
    ".opp-cap-col-k{font-size:10px;line-height:1.2;color:var(--muted-foreground,rgba(186,196,214,.74));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".opp-cap-col-v{font-size:11px;line-height:1.25;font-weight:500;font-variant-numeric:tabular-nums;color:var(--foreground,#f8fafc);white-space:nowrap}",
    ".opp-cap-mono{font-variant-numeric:tabular-nums;color:var(--foreground,#f8fafc);font-weight:500}",
    ".opp-cap-foot{padding-top:7px;border-top:1px solid color-mix(in srgb,var(--foreground,#fff) 9%,transparent);display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--secondary-foreground,rgba(214,222,235,.82))}",
    ".opp-cap-foot-row{display:flex;align-items:center;justify-content:space-between;gap:8px}",
    ".opp-cap-turngrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding-top:4px;border-top:1px dashed color-mix(in srgb,var(--foreground,#fff) 8%,transparent);margin-top:2px}",
    ".opp-cap-turncell{display:flex;flex-direction:column;gap:1px;font-size:10px}",
    ".opp-cap-turncell span:first-child{opacity:.66}",
    ".opp-cap-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;font-weight:600}",
    ".opp-cap-diag{margin-top:6px;padding:6px 8px;border-radius:7px;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.08);font-family:var(--font-mono,ui-monospace,Consolas,monospace);font-size:10.5px;word-break:break-word;max-height:92px;overflow:auto;color:rgba(226,232,240,.86)}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + "{color:#475569}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-pill:hover,html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-pill[aria-expanded='true']{background:rgba(15,23,42,.08);color:#0f172a}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-compact-btn:hover{background:rgba(2,132,199,.12);color:#0284c7}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-compact-btn:hover .opp-cap-svg{color:#0284c7}",
    "html[data-ag-cs-theme='light'] .opp-cap-act-btn{background:rgba(15,23,42,.04);border-color:rgba(15,23,42,.14);color:#334155}",
    "html[data-ag-cs-theme='light'] .opp-cap-act-btn:hover{background:rgba(15,23,42,.09);color:#0f172a}",
    "html[data-ag-cs-theme='light'] .opp-cap-act-btn[data-primary='1']{background:rgba(2,132,199,.12);border-color:rgba(2,132,199,.32);color:#0369a1}",
    "html[data-ag-cs-theme='light'] .opp-cap-act-btn[data-primary='1']:hover{background:rgba(2,132,199,.20);border-color:rgba(2,132,199,.45);color:#0c4a6e}",
    "html[data-ag-cs-theme='light'] .opp-cap-pop,html[data-ag-cs-theme='light'] .opp-cap-pop[data-opp-capsule-portal=\"1\"],html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-pop{background:rgba(252,253,255,.97);border-color:rgba(15,23,42,.14);color:#0f172a;box-shadow:0 16px 38px -10px rgba(15,23,42,.22)}",
    "html[data-ag-cs-theme='light'] .opp-cap-track{background:rgba(15,23,42,.1)}",
    "html[data-ag-cs-theme='light'] .opp-cap-col-k{color:#64748b}",
    "html[data-ag-cs-theme='light'] .opp-cap-col-v,html[data-ag-cs-theme='light'] .opp-cap-mono{color:#0f172a}",
    "html[data-ag-cs-theme='light'] .opp-cap-diag{background:rgba(15,23,42,.06);border-color:rgba(15,23,42,.1);color:#334155}",
    "#" + STRIP_ID + " .opp-cap-git-name{max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--font-mono,ui-monospace,Consolas,monospace);font-size:11px}",
    ".opp-cap-pop[data-opp-el='gitPop'],#" + POP_GIT_ID + "{width:236px}",
    ".opp-cap-git-meta{font-size:10.5px;opacity:.72;word-break:break-all;margin-top:3px;font-family:var(--font-mono,ui-monospace,Consolas,monospace)}",
    ".opp-cap-git-badge{font-size:10px;padding:1px 6px;border-radius:99px;background:rgba(92,198,252,.16);color:#9be3ff;font-weight:500}",
    "html[data-ag-cs-theme='light'] .opp-cap-git-badge{background:rgba(2,132,199,.12);color:#0369a1}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill:hover,html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-grp[data-alert-mode='error'] .opp-cap-pill[aria-expanded='true']{background:rgba(220,38,38,.12);color:#b91c1c}",
    "html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill:hover,html[data-ag-cs-theme='light'] #" + STRIP_ID + " .opp-cap-grp[data-alert-mode='queue'] .opp-cap-pill[aria-expanded='true']{background:rgba(217,119,6,.12);color:#b45309}",
  ].join("\n");

  function findReactConversationId(el) {
    var cur = el;
    var hops = 0;
    while (cur && hops < 8) {
      try {
        var keys = Object.keys(cur);
        for (var i = 0; i < keys.length; i += 1) {
          if (keys[i].indexOf("__reactFiber$") === 0 || keys[i].indexOf("__reactInternalInstance$") === 0) {
            var fiber = cur[keys[i]];
            var depth = 0;
            while (fiber && depth < 120) {
              var props = fiber.memoizedProps;
              if (props && typeof props === "object") {
                if (typeof props.conversationId === "string" && UUID_RE.test(props.conversationId)) {
                  return props.conversationId.match(UUID_RE)[0];
                }
                if (props.value && typeof props.value.conversationId === "string" && UUID_RE.test(props.value.conversationId)) {
                  return props.value.conversationId.match(UUID_RE)[0];
                }
              }
              fiber = fiber.return;
              depth += 1;
            }
            break;
          }
        }
      } catch (err) {}
      cur = cur.parentElement;
      hops += 1;
    }
    return "";
  }

  function readConversationWorkspaceUri(footer, conversationId, win) {
    try {
      var cur = footer;
      var hops = 0;
      while (cur && hops < 4) {
        var keys = Object.keys(cur);
        for (var i = 0; i < keys.length; i += 1) {
          if (keys[i].indexOf("__reactFiber$") === 0 || keys[i].indexOf("__reactInternalInstance$") === 0) {
            var fiber = cur[keys[i]];
            for (var depth = 0; fiber && depth < 100; fiber = fiber.return, depth += 1) {
              var contexts = [fiber.memoizedProps && fiber.memoizedProps.value];
              for (var dep = fiber.dependencies && fiber.dependencies.firstContext; dep; dep = dep.next) {
                contexts.push(dep.memoizedValue);
              }
              for (var c = 0; c < contexts.length; c += 1) {
                var val = contexts[c];
                var st = val && val.getAgentStates && val.getAgentStates() && val.getAgentStates().get && conversationId
                  ? val.getAgentStates().get(conversationId)?.provider?.getState?.()
                  : null;
                if (!st || st.conversationId !== conversationId) continue;
                var slice = st.trajectorySlice;
                if (!slice || slice.conversationId !== conversationId) continue;
                var meta = slice.metadata || {};
                var uris = Array.isArray(meta.workspaceUris) ? meta.workspaceUris : [];
                var ws = Array.isArray(meta.workspaces) ? meta.workspaces : [];
                if (uris.length > 1 || ws.length > 1) return "";
                if (uris.length === 1 && typeof uris[0] === "string" && uris[0]) return uris[0];
                if (ws.length === 1) {
                  var w0 = ws[0];
                  var u0 = typeof w0 === "string" ? w0 : (w0 && (w0.uri || w0.workspaceFolderAbsoluteUri || w0.path)) || "";
                  if (u0) return u0;
                }
              }
            }
            break;
          }
        }
        cur = cur.parentElement;
        hops += 1;
      }
    } catch (err) {}
    try {
      var fallbackWs = win && win.__agWorkspaceRoot;
      if (typeof fallbackWs === "string" && fallbackWs.trim()) return fallbackWs.trim();
    } catch (err) {}
    return "";
  }

  function resolveActiveConversationId(doc, win, footerEl) {
    var w = win || (typeof window !== "undefined" ? window : null);
    var d = doc || (typeof document !== "undefined" ? document : null);
    if (!d) return "";
    var target = footerEl || d.querySelector('[data-testid="agent-input-box"]') || d.querySelector('[data-testid="model-selector-trigger"]');
    var fromFiber = findReactConversationId(target);
    if (fromFiber) return fromFiber;
    try {
      var st = w && (w.__agPrismProjectPartitions?.getStoreState?.() || w.__agStore?.getState?.());
      var sel = st && (st.selectedConversationId || st.activeConversationId || st.currentConversationId || st.trajectoryId);
      if (typeof sel === "string" && UUID_RE.test(sel)) return sel.match(UUID_RE)[0];
    } catch (err) {}
    try {
      var attrEl = d.querySelector("[data-conversation-id], [data-trajectory-id]");
      var av = attrEl && (attrEl.getAttribute("data-conversation-id") || attrEl.getAttribute("data-trajectory-id") || "");
      if (av && UUID_RE.test(av)) return av.match(UUID_RE)[0];
    } catch (err) {}
    try {
      var href = String((w && w.location && (w.location.hash + " " + w.location.search + " " + w.location.pathname)) || "");
      var um = href.match(UUID_RE);
      if (um) return um[0];
    } catch (err) {}
    return "";
  }

  function removeLegacyVial(doc) {
    if (!doc || !doc.querySelectorAll) return;
    var legacy = doc.querySelectorAll("#ag-prism-pulse-bar, #ag-pulse-status-bar, [data-ag-prism-pulse-bar], [data-ag-pulse-bar]");
    for (var i = 0; i < legacy.length; i += 1) {
      try { legacy[i].remove(); } catch (err) {}
    }
  }

  function setAttrIfChanged(el, key, value) {
    if (!el || !el.setAttribute) return;
    var next = String(value);
    if (el.getAttribute && el.getAttribute(key) === next) return;
    el.setAttribute(key, next);
  }

  function setHiddenIfChanged(el, next) {
    if (!el) return;
    var b = Boolean(next);
    if (Boolean(el.hidden) !== b) el.hidden = b;
  }

  function setTextIfChanged(el, next) {
    if (!el) return;
    var s = String(next == null ? "" : next);
    if (el.textContent !== s) el.textContent = s;
  }

  function setHtmlIfChanged(el, nextHtml) {
    if (!el) return;
    var h = String(nextHtml == null ? "" : nextHtml);
    if (el._oppHtml === h) return;
    el._oppHtml = h;
    el.innerHTML = h;
  }

  function removeAttrIfPresent(el, key) {
    if (!el || !el.removeAttribute) return;
    if (el.hasAttribute && !el.hasAttribute(key)) return;
    if (!el.hasAttribute && el.getAttribute && el.getAttribute(key) === null) return;
    el.removeAttribute(key);
  }

  function markNoTr(el) {
    if (!el || !el.setAttribute) return el;
    setAttrIfChanged(el, "data-opp-owned", "1");
    setAttrIfChanged(el, "data-ag-owned", "1");
    setAttrIfChanged(el, "data-ag-no-i18n", "1");
    setAttrIfChanged(el, "data-ag-i18n-skip", "1");
    setAttrIfChanged(el, "data-no-translate", "1");
    setAttrIfChanged(el, "translate", "no");
    try {
      if (el.classList && el.classList.add && (!el.classList.contains || !el.classList.contains("notranslate"))) {
        el.classList.add("notranslate");
      }
    } catch (err) {}
    return el;
  }

  function nodeContains(container, target) {
    if (!container || !target) return false;
    if (container === target) return true;
    if (typeof container.contains === "function") {
      try { return Boolean(container.contains(target)); } catch (err) {}
    }
    var cur = target;
    var hops = 0;
    while (cur && hops < 64) {
      if (cur === container) return true;
      cur = cur.parentElement || cur.parentNode || null;
      hops += 1;
    }
    return false;
  }

  function computePortalPosition(anchorRect, popWidth, popHeight, viewportWidth, viewportHeight) {
    var margin = 8;
    var gap = 8;
    var vw = Number.isFinite(Number(viewportWidth)) && Number(viewportWidth) > 0 ? Number(viewportWidth) : 1280;
    var vh = Number.isFinite(Number(viewportHeight)) && Number(viewportHeight) > 0 ? Number(viewportHeight) : 720;
    var pw = Number.isFinite(Number(popWidth)) && Number(popWidth) > 0 ? Number(popWidth) : 228;
    var ph = Number.isFinite(Number(popHeight)) && Number(popHeight) > 0 ? Number(popHeight) : 0;
    var anchorLeft = anchorRect && Number.isFinite(Number(anchorRect.left)) ? Number(anchorRect.left) : margin;
    var anchorTop = anchorRect && Number.isFinite(Number(anchorRect.top)) ? Number(anchorRect.top) : Math.max(margin + gap, vh - 48);
    var maxLeft = Math.max(margin, vw - pw - margin);
    var left = clampNum(anchorLeft, margin, margin, maxLeft);
    var bottom = Math.max(margin, vh - anchorTop + gap);
    if (ph > 0 && bottom + ph > vh - margin) {
      bottom = Math.max(margin, vh - ph - margin);
    }
    return {
      left: Math.round(left),
      bottom: Math.round(bottom),
    };
  }

  function mountCapsuleDeck(initialCfg, opts) {
    var doc = (opts && opts.document) || (typeof document !== "undefined" ? document : null);
    var win = (opts && opts.window) || (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    if (!doc) {
      return {
        getStatus: function () { return { mounted: false, mode: "headless" }; },
        getState: function () { return { cfg: currentCfg, view: lastView, conversationId: lastConvId }; },
        sync: function (nextCfg) { currentCfg = Object.assign({}, nextCfg || {}); },
        destroy: function () {},
      };
    }

    var currentCfg = Object.assign({}, initialCfg || {});
    var lastSnap = null;
    var lastView = null;
    var lastConvId = "";
    var lastGitUri = "";
    var lastGitBranch = null;
    var lastGitFetchedAt = 0;
    var gitInflight = false;
    var pinnedPop = ""; // "" | "ctx" | "alert" | "git"
    var hoverPop = "";
    var hoverCloseTimer = null;
    var compactFlashTimer = null;
    var compactInFlight = false;
    var compactPollLimit = Number.isFinite(Number(opts && opts.compactPollLimit)) ? Math.max(1, Number(opts.compactPollLimit)) : 20;
    var compactDelayMs = Number.isFinite(Number(opts && opts.compactDelayMs)) ? Math.max(0, Number(opts.compactDelayMs)) : 25;
    var compactVerifyMs = Number.isFinite(Number(opts && opts.compactVerifyMs)) ? Math.max(0, Number(opts.compactVerifyMs)) : 80;
    var portalCtxPop = null;
    var portalAlertPop = null;
    var portalGitPop = null;
    var instanceToken = "opp-cap-" + String(Date.now()) + "-" + String(Math.random()).slice(2, 8);
    var pollTimer = null;
    var observer = null;
    var inflight = false;
    var destroyed = false;
    var setTm = (win && win.setTimeout) || setTimeout;
    var clrTm = (win && win.clearTimeout) || clearTimeout;

    function cancelHoverClose() {
      if (hoverCloseTimer !== null) {
        try { clrTm(hoverCloseTimer); } catch (err) {}
        hoverCloseTimer = null;
      }
    }

    function enterHover(kind, strip) {
      cancelHoverClose();
      hoverPop = kind;
      updatePopVisibility(strip || (doc.getElementById ? doc.getElementById(STRIP_ID) : null));
    }

    function scheduleHoverLeave(kind, strip) {
      cancelHoverClose();
      hoverCloseTimer = setTm(function () {
        hoverCloseTimer = null;
        if (destroyed) return;
        if (hoverPop === kind) {
          hoverPop = "";
          updatePopVisibility(strip || (doc.getElementById ? doc.getElementById(STRIP_ID) : null));
        }
      }, 140);
    }

    function canPortalToBody() {
      return Boolean(doc && doc.body && typeof doc.body.appendChild === "function");
    }

    function isOwnCapsuleNode(node) {
      if (!node || node.nodeType !== 1) return false;
      if (node.id === STRIP_ID || node.id === POP_CTX_ID || node.id === POP_ALERT_ID || node.id === POP_GIT_ID || node.id === POP_ID || node.id === STYLE_ID) return true;
      if (node.getAttribute && node.getAttribute("data-opp-capsule-portal") === "1") return true;
      if (node.closest && (node.closest("#" + STRIP_ID) || node.closest('[data-opp-capsule-portal="1"]'))) return true;
      return false;
    }

    function bindPopEvents(pop, kind) {
      if (!pop || pop.__oppCapPopBound === instanceToken) return;
      pop.__oppCapPopBound = instanceToken;
      if (typeof pop.addEventListener === "function") {
        pop.addEventListener("mouseenter", function () {
          enterHover(kind);
        });
        pop.addEventListener("mouseleave", function () {
          scheduleHoverLeave(kind);
        });
        pop.addEventListener("click", function (ev) {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          var cur = ev && ev.target;
          var hops = 0;
          while (cur && hops < 6) {
            var act = cur.getAttribute && cur.getAttribute("data-opp-act");
            if (kind === "ctx" && act === "compact-now") {
              void triggerCompact("auto");
              return;
            }
            if (kind === "ctx" && act === "compact-guide") {
              void triggerCompact("guide");
              return;
            }
            if (kind === "git" && (act === "copy-branch" || act === "copy-path")) {
              var txt = act === "copy-branch" ? (lastGitBranch && (lastGitBranch.fullRef || lastGitBranch.ref) || "") : (lastGitBranch && lastGitBranch.path || "");
              var zh = normalizePrefs(currentCfg).zh;
              var btnRef = cur;
              var origLabel = act === "copy-branch" ? (zh ? "复制分支" : "Copy Branch") : (zh ? "复制目录" : "Copy Folder");
              if (!txt || !win || !win.navigator || !win.navigator.clipboard || typeof win.navigator.clipboard.writeText !== "function") {
                if (btnRef) btnRef.textContent = zh ? "无可复制项" : "Nothing to copy";
                setTm(function () { if (btnRef) btnRef.textContent = origLabel; }, 1200);
                return;
              }
              Promise.resolve(win.navigator.clipboard.writeText(txt)).then(function () {
                if (btnRef) btnRef.textContent = zh ? "已复制" : "Copied";
                setTm(function () { if (btnRef) btnRef.textContent = origLabel; }, 1200);
              }, function () {
                if (btnRef) btnRef.textContent = zh ? "复制失败" : "Copy failed";
                setTm(function () { if (btnRef) btnRef.textContent = origLabel; }, 1200);
              });
              return;
            }
            cur = cur.parentElement || null;
            hops += 1;
          }
        });
      }
    }

    function ensurePortalPop(kind, strip) {
      var isAlert = kind === "alert";
      var isGit = kind === "git";
      var popId = isAlert ? POP_ALERT_ID : (isGit ? POP_GIT_ID : POP_CTX_ID);
      var elAttr = isAlert ? "alertPop" : (isGit ? "gitPop" : "ctxPop");
      var grpAttr = isAlert ? "grpAlert" : (isGit ? "grpGit" : "grpCtx");
      var usePortal = canPortalToBody();

      var inlinePop = strip && strip.querySelector ? strip.querySelector('[data-opp-el="' + elAttr + '"]') : null;
      var existingById = doc.getElementById ? doc.getElementById(popId) : null;
      var pop = existingById || (isAlert ? portalAlertPop : (isGit ? portalGitPop : portalCtxPop)) || inlinePop;

      if (!pop) {
        pop = doc.createElement("div");
        pop.hidden = true;
      }
      if (inlinePop && inlinePop !== pop && inlinePop.remove) {
        try { inlinePop.remove(); } catch (err) {}
      }

      if (pop.id !== popId) pop.id = popId;
      if (pop.classList && typeof pop.classList.add === "function") {
        if (!pop.classList.contains || !pop.classList.contains("opp-cap-pop")) {
          pop.classList.add("opp-cap-pop");
        }
      } else if (pop.className !== "opp-cap-pop") {
        pop.className = "opp-cap-pop";
      }
      markNoTr(pop);
      setAttrIfChanged(pop, "data-opp-el", elAttr);
      setAttrIfChanged(pop, "data-opp-pop-kind", kind);

      if (usePortal) {
        setAttrIfChanged(pop, "data-opp-capsule-portal", "1");
        if (pop.parentElement !== doc.body) {
          doc.body.appendChild(pop);
        }
      } else {
        removeAttrIfPresent(pop, "data-opp-capsule-portal");
        var grp = strip && strip.querySelector ? strip.querySelector('[data-opp-el="' + grpAttr + '"]') : null;
        if (grp && pop.parentElement !== grp) {
          grp.appendChild(pop);
        }
      }

      bindPopEvents(pop, kind);
      if (isAlert) portalAlertPop = pop;
      else if (isGit) portalGitPop = pop;
      else portalCtxPop = pop;
      return pop;
    }

    function getPopEl(kind, strip) {
      var isAlert = kind === "alert";
      var isGit = kind === "git";
      var popId = isAlert ? POP_ALERT_ID : (isGit ? POP_GIT_ID : POP_CTX_ID);
      var elAttr = isAlert ? "alertPop" : (isGit ? "gitPop" : "ctxPop");
      var cached = isAlert ? portalAlertPop : (isGit ? portalGitPop : portalCtxPop);
      if (cached && cached.isConnected !== false) return cached;
      if (doc.getElementById) {
        var byId = doc.getElementById(popId);
        if (byId) return byId;
      }
      if (strip && strip.querySelector) {
        var inside = strip.querySelector('[data-opp-el="' + elAttr + '"]');
        if (inside) return inside;
      }
      return cached || null;
    }

    function removePortalPops() {
      var ids = [POP_CTX_ID, POP_ALERT_ID, POP_GIT_ID, POP_ID];
      for (var i = 0; i < ids.length; i += 1) {
        try {
          var n = doc.getElementById ? doc.getElementById(ids[i]) : null;
          if (n && n.remove) n.remove();
        } catch (err) {}
      }
      try {
        if (doc.querySelectorAll) {
          var portals = doc.querySelectorAll('[data-opp-capsule-portal="1"]');
          for (var j = 0; j < portals.length; j += 1) {
            if (portals[j] && portals[j].remove) portals[j].remove();
          }
        }
      } catch (err) {}
      portalCtxPop = null;
      portalAlertPop = null;
      portalGitPop = null;
    }

    function hideAllPops(strip) {
      var ctxPop = getPopEl("ctx", strip);
      var alertPop = getPopEl("alert", strip);
      var gitPop = getPopEl("git", strip);
      if (ctxPop) setHiddenIfChanged(ctxPop, true);
      if (alertPop) setHiddenIfChanged(alertPop, true);
      if (gitPop) setHiddenIfChanged(gitPop, true);
      if (strip) {
        var ctxPill = strip.querySelector ? strip.querySelector('[data-opp-el="ctxPill"]') : null;
        var alertPill = strip.querySelector ? strip.querySelector('[data-opp-el="alertPill"]') : null;
        var gitPill = strip.querySelector ? strip.querySelector('[data-opp-el="gitPill"]') : null;
        if (ctxPill) setAttrIfChanged(ctxPill, "aria-expanded", "false");
        if (alertPill) setAttrIfChanged(alertPill, "aria-expanded", "false");
        if (gitPill) setAttrIfChanged(gitPill, "aria-expanded", "false");
        setAttrIfChanged(strip, "data-opp-open", "0");
      }
    }

    function positionPop(kind, strip) {
      var pop = getPopEl(kind, strip);
      if (!pop || pop.hidden) return;
      if (!pop.getAttribute || pop.getAttribute("data-opp-capsule-portal") !== "1") return;
      var pillAttr = kind === "alert" ? "alertPill" : (kind === "git" ? "gitPill" : "ctxPill");
      var anchor = strip && strip.querySelector ? strip.querySelector('[data-opp-el="' + pillAttr + '"]') : null;
      if (!anchor) return;
      var anchorRect = typeof anchor.getBoundingClientRect === "function" ? anchor.getBoundingClientRect() : null;
      var defaultWidth = kind === "alert" ? 240 : (kind === "git" ? 236 : 228);
      var popWidth = defaultWidth;
      var popHeight = 0;
      if (typeof pop.getBoundingClientRect === "function") {
        try {
          var pr = pop.getBoundingClientRect();
          if (pr && Number.isFinite(pr.width) && pr.width > 0) popWidth = pr.width;
          if (pr && Number.isFinite(pr.height) && pr.height > 0) popHeight = pr.height;
        } catch (err) {}
      } else if (Number.isFinite(pop.offsetWidth) && pop.offsetWidth > 0) {
        popWidth = pop.offsetWidth;
      }
      var vw = Number(win && win.innerWidth) || Number(doc.documentElement && doc.documentElement.clientWidth) || 1280;
      var vh = Number(win && win.innerHeight) || Number(doc.documentElement && doc.documentElement.clientHeight) || 720;
      var pos = computePortalPosition(anchorRect, popWidth, popHeight, vw, vh);
      if (pop.style) {
        pop.style.position = "fixed";
        pop.style.zIndex = String(POP_Z_INDEX);
        pop.style.left = pos.left + "px";
        pop.style.bottom = pos.bottom + "px";
        pop.style.top = "auto";
        pop.style.right = "auto";
      }
    }

    function ensureStyle() {
      if (!doc.head) return;
      var s = doc.getElementById(STYLE_ID);
      if (!s) {
        s = doc.createElement("style");
        s.id = STYLE_ID;
        s.setAttribute("data-opp-owned", "1");
        doc.head.appendChild(s);
      }
      if (s.textContent !== CAPSULE_CSS) s.textContent = CAPSULE_CSS;
    }

    function createStrip() {
      var el = doc.getElementById(STRIP_ID);
      if (el) {
        ensurePortalPop("ctx", el);
        ensurePortalPop("alert", el);
        ensurePortalPop("git", el);
        return el;
      }
      el = markNoTr(doc.createElement("div"));
      el.id = STRIP_ID;
      el.innerHTML =
        '<div class="opp-cap-grp" data-opp-el="grpGit" hidden>' +
          '<button type="button" class="opp-cap-pill" data-opp-el="gitPill" aria-expanded="false">' +
            '<svg class="opp-cap-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></svg>' +
            '<span class="opp-cap-git-name" data-opp-k="gitLabel"></span>' +
          '</button>' +
        '</div>' +
        '<div class="opp-cap-grp" data-opp-el="grpCtx">' +
          '<button type="button" class="opp-cap-pill" data-opp-el="ctxPill" aria-expanded="false">' +
            '<svg class="opp-cap-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>' +
            '<span class="opp-cap-val" data-opp-k="ctxVal">--%</span>' +
            '<span class="opp-cap-cache" data-opp-el="cacheInline" hidden></span>' +
            '<span class="opp-cap-speed" data-opp-el="speedInline" hidden><span class="opp-cap-sdot" aria-hidden="true"></span><span data-opp-k="speedText">—</span></span>' +
          '</button>' +
        '</div>' +
        '<button type="button" class="opp-cap-pill opp-cap-compact-btn" data-opp-el="compactBtn" title="左键立即执行 /compact 压缩上下文 · 右键或 Shift+左键仅填入 /compact 前缀">' +
          '<svg class="opp-cap-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>' +
          '<span class="opp-cap-compact-lbl" data-opp-k="compactLabel">压缩</span>' +
        '</button>' +
        '<div class="opp-cap-grp" data-opp-el="grpAlert" data-alert-mode="none" hidden>' +
          '<button type="button" class="opp-cap-pill" data-opp-el="alertPill" aria-expanded="false">' +
            '<svg class="opp-cap-svg" data-alert-icon="error" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6"/><circle cx="12" cy="17" r=".7" fill="currentColor"/></svg>' +
            '<svg class="opp-cap-svg" data-alert-icon="queue" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>' +
            '<span class="opp-cap-val" data-opp-k="alertLabel"></span>' +
          '</button>' +
        '</div>';

      ensurePortalPop("ctx", el);
      ensurePortalPop("alert", el);
      ensurePortalPop("git", el);

      var gitGrp = el.querySelector('[data-opp-el="grpGit"]');
      var gitPill = el.querySelector('[data-opp-el="gitPill"]');
      var ctxGrp = el.querySelector('[data-opp-el="grpCtx"]');
      var alertGrp = el.querySelector('[data-opp-el="grpAlert"]');
      var compactBtn = el.querySelector('[data-opp-el="compactBtn"]');
      var ctxPill = el.querySelector('[data-opp-el="ctxPill"]');
      var alertPill = el.querySelector('[data-opp-el="alertPill"]');
      if (gitPill) {
        gitPill.addEventListener("click", function (ev) {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          cancelHoverClose();
          pinnedPop = pinnedPop === "git" ? "" : "git";
          if (!pinnedPop && hoverPop === "git") hoverPop = "";
          updatePopVisibility(el);
        });
      }
      if (gitGrp) {
        gitGrp.addEventListener("mouseenter", function () { enterHover("git", el); });
        gitGrp.addEventListener("mouseleave", function () { scheduleHoverLeave("git", el); });
      }
      if (compactBtn) {
        compactBtn.addEventListener("click", function (ev) {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          void triggerCompact(ev && ev.shiftKey ? "guide" : "auto");
        });
        compactBtn.addEventListener("contextmenu", function (ev) {
          if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          void triggerCompact("guide");
        });
      }
      if (ctxPill) {
        ctxPill.addEventListener("click", function (ev) {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          cancelHoverClose();
          pinnedPop = pinnedPop === "ctx" ? "" : "ctx";
          if (!pinnedPop && hoverPop === "ctx") hoverPop = "";
          updatePopVisibility(el);
        });
      }
      if (alertPill) {
        alertPill.addEventListener("click", function (ev) {
          if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
          cancelHoverClose();
          pinnedPop = pinnedPop === "alert" ? "" : "alert";
          if (!pinnedPop && hoverPop === "alert") hoverPop = "";
          updatePopVisibility(el);
        });
      }
      if (ctxGrp) {
        ctxGrp.addEventListener("mouseenter", function () { enterHover("ctx", el); });
        ctxGrp.addEventListener("mouseleave", function () { scheduleHoverLeave("ctx", el); });
      }
      if (alertGrp) {
        alertGrp.addEventListener("mouseenter", function () { enterHover("alert", el); });
        alertGrp.addEventListener("mouseleave", function () { scheduleHoverLeave("alert", el); });
      }
      return el;
    }

    function updatePopVisibility(strip) {
      if (!strip) {
        hideAllPops();
        return;
      }
      var activePop = strip.hidden ? "" : (pinnedPop || hoverPop);
      if (activePop === "alert") {
        var grpAlert = strip.querySelector ? strip.querySelector('[data-opp-el="grpAlert"]') : null;
        if (!grpAlert || grpAlert.hidden) activePop = "";
      } else if (activePop === "git") {
        var grpGit = strip.querySelector ? strip.querySelector('[data-opp-el="grpGit"]') : null;
        if (!grpGit || grpGit.hidden) activePop = "";
      }
      var ctxPop = getPopEl("ctx", strip);
      var alertPop = getPopEl("alert", strip);
      var gitPop = getPopEl("git", strip);
      var ctxPill = strip.querySelector('[data-opp-el="ctxPill"]');
      var alertPill = strip.querySelector('[data-opp-el="alertPill"]');
      var gitPill = strip.querySelector('[data-opp-el="gitPill"]');
      if (ctxPop) setHiddenIfChanged(ctxPop, activePop !== "ctx");
      if (alertPop) setHiddenIfChanged(alertPop, activePop !== "alert");
      if (gitPop) setHiddenIfChanged(gitPop, activePop !== "git");
      if (activePop === "ctx" && ctxPop && lastView) renderCtxPopHtml(ctxPop, lastView);
      if (ctxPill) setAttrIfChanged(ctxPill, "aria-expanded", String(activePop === "ctx"));
      if (alertPill) setAttrIfChanged(alertPill, "aria-expanded", String(activePop === "alert"));
      if (gitPill) setAttrIfChanged(gitPill, "aria-expanded", String(activePop === "git"));
      setAttrIfChanged(strip, "data-opp-open", activePop ? "1" : "0");
      if (activePop === "ctx") positionPop("ctx", strip);
      else if (activePop === "alert") positionPop("alert", strip);
      else if (activePop === "git") positionPop("git", strip);
    }

    function escapeHtml(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function cacheStatusSvg(state) {
      if (state === "cold") {
        return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>';
      }
      if (state === "warn") {
        return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>';
      }
      return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 15.5 9.5"/></svg>';
    }

    function renderCtxPopHtml(ctxPop, vm) {
      if (!ctxPop || !vm) return;
      var prefs = vm.prefs || normalizePrefs(currentCfg);
      var zh = prefs.zh;
      var limit = vm.limit > 0 ? vm.limit : Math.max(1, vm.tokens);
      var wT0 = vm.limit > 0 ? Math.min(100, (vm.turn0 / limit) * 100) : 0;
      var wRd = vm.limit > 0 ? Math.min(100 - wT0, (vm.readTokens / limit) * 100) : 0;
      var wTh = vm.limit > 0 ? Math.min(100 - wT0 - wRd, (vm.thinkTokens / limit) * 100) : 0;
      var wOut = vm.limit > 0 ? Math.min(100 - wT0 - wRd - wTh, (vm.outputTokens / limit) * 100) : 0;
      var cacheHead = vm.cacheHitPct !== null
        ? (zh ? "缓存命中 " : "Cache ") + vm.cacheHitPct + "%"
        : (zh ? "尚无缓存记录" : "No cache yet");
      var cacheAgeTxt = vm.cacheAgeMs >= 0 ? formatAge(vm.cacheAgeMs, zh) : "—";
      var compBadge = vm.compactionCount > 0 ? (vm.compactionCount + (zh ? " 压 · " : " comp · ")) : "";
      var breakdownHtml = prefs.showBreakdown
        ? '<div class="opp-cap-track">' +
            '<span class="opp-cap-seg" style="width:' + wT0.toFixed(1) + '%;background:#d4940a"></span>' +
            '<span class="opp-cap-seg" style="width:' + wRd.toFixed(1) + '%;background:#388bfd"></span>' +
            '<span class="opp-cap-seg" style="width:' + wTh.toFixed(1) + '%;background:#00b386"></span>' +
            '<span class="opp-cap-seg" style="width:' + wOut.toFixed(1) + '%;background:#e86a24"></span>' +
          '</div>' +
          '<div class="opp-cap-rows">' +
            '<div class="opp-cap-col"><i class="opp-cap-bar" style="background:#d4940a"></i><span class="opp-cap-col-k">' + (zh ? "首轮" : "Turn0") + '</span><span class="opp-cap-col-v">' + formatCompactTokens(vm.turn0) + '</span></div>' +
            '<div class="opp-cap-col"><i class="opp-cap-bar" style="background:#388bfd"></i><span class="opp-cap-col-k">' + (zh ? "读取" : "Read") + '</span><span class="opp-cap-col-v">' + formatCompactTokens(vm.readTokens) + '</span></div>' +
            '<div class="opp-cap-col"><i class="opp-cap-bar" style="background:#00b386"></i><span class="opp-cap-col-k">' + (zh ? "思考" : "Think") + '</span><span class="opp-cap-col-v">' + formatCompactTokens(vm.thinkTokens) + '</span></div>' +
            '<div class="opp-cap-col"><i class="opp-cap-bar" style="background:#e86a24"></i><span class="opp-cap-col-k">' + (zh ? "写入" : "Write") + '</span><span class="opp-cap-col-v">' + formatCompactTokens(vm.outputTokens) + '</span></div>' +
          '</div>'
        : "";
      var g = vm.generation || {};
      var ttftStr = formatSec(g.ttft);
      var durStr = formatSec(g.duration);
      var timingStr = ttftStr !== "—" && durStr !== "—" ? ttftStr + "–" + durStr : ttftStr;
      var avgStr = vm.avgTps !== null ? vm.avgTps.toFixed(1) + (vm.tpsStdDev !== null && vm.measuredSpeedRequests >= 2 ? " ± " + vm.tpsStdDev.toFixed(1) : "") + " tok/s" : "—";
      var turnHtml = "";
      if (prefs.showTurnMetrics && vm.turnMetrics) {
        var tm = vm.turnMetrics;
        turnHtml =
          '<div class="opp-cap-turngrid">' +
            '<div class="opp-cap-turncell"><span>' + (zh ? "请求" : "Req") + '</span><span class="opp-cap-mono">' + (tm.requestCount != null ? tm.requestCount : "—") + '</span></div>' +
            '<div class="opp-cap-turncell"><span>' + (zh ? "耗时" : "Dur") + '</span><span class="opp-cap-mono">' + formatSec(tm.duration) + '</span></div>' +
            '<div class="opp-cap-turncell"><span>' + (zh ? "命中" : "Cache") + '</span><span class="opp-cap-mono">' + (vm.cacheHitPct !== null ? vm.cacheHitPct + "%" : "—") + '</span></div>' +
            '<div class="opp-cap-turncell"><span>' + (zh ? "增量" : "Out") + '</span><span class="opp-cap-mono">' + formatCompactTokens(vm.outputTokens) + '</span></div>' +
          '</div>';
      }
      var nextCtxHtml =
        '<div class="opp-cap-cachebar" data-state="' + escapeHtml(vm.cacheState) + '">' +
          '<span class="opp-cap-cache-l">' + cacheStatusSvg(vm.cacheState) + '<span>' + escapeHtml(cacheHead) + '</span></span>' +
          '<span class="opp-cap-cache-age">' + escapeHtml(cacheAgeTxt) + '</span>' +
        '</div>' +
        '<div class="opp-cap-summary">' +
          '<span class="opp-cap-pct"><strong>' + escapeHtml(vm.contextLabel) + '</strong> ' + (zh ? "已用" : "used") + '</span>' +
          '<span class="opp-cap-frac">' + escapeHtml(compBadge) + formatCompactTokens(vm.tokens) + " / " + (vm.limit > 0 ? formatCompactTokens(vm.limit) : "--") + '</span>' +
        '</div>' +
        breakdownHtml +
        '<div class="opp-cap-foot">' +
          '<div class="opp-cap-foot-row"><span>TTFT–' + (zh ? "总耗时" : "Total") + '</span><span class="opp-cap-mono">' + escapeHtml(timingStr) + '</span></div>' +
          '<div class="opp-cap-foot-row"><span>' + (zh ? "速度" : "Speed") + '</span><span class="opp-cap-mono">' + escapeHtml(vm.speedLabel) + '</span></div>' +
          (vm.avgTps !== null ? '<div class="opp-cap-foot-row"><span>' + (zh ? "全对话平均" : "Conv avg") + '</span><span class="opp-cap-mono">' + escapeHtml(avgStr) + '</span></div>' : '') +
          turnHtml +
        '</div>' +
        '<div class="opp-cap-actions">' +
          '<button type="button" class="opp-cap-act-btn" data-primary="1" data-opp-act="compact-now" title="' + escapeHtml(zh ? "立即发送 /compact，将前面对话压缩为精简检查点" : "Send /compact immediately to summarize earlier turns") + '">' + (zh ? "⚡ 立即压缩" : "⚡ Compact Now") + '</button>' +
          '<button type="button" class="opp-cap-act-btn" data-opp-act="compact-guide" title="' + escapeHtml(zh ? "仅在输入框填入 /compact 前缀，方便补充保留重点后再发送" : "Insert '/compact ' into composer without sending") + '">' + (zh ? "✏️ 带重点填入" : "✏️ Prefill /compact") + '</button>' +
        '</div>';
      setHtmlIfChanged(ctxPop, nextCtxHtml);
    }

    function renderView(strip, vm, isHome) {
      var prefs = vm.prefs;
      if (!prefs.enabled || (isHome && !vm.found)) {
        setHiddenIfChanged(strip, true);
        cancelHoverClose();
        pinnedPop = "";
        hoverPop = "";
        hideAllPops(strip);
        return;
      }
      setHiddenIfChanged(strip, false);

      var ctxPill = strip.querySelector('[data-opp-el="ctxPill"]');
      var ctxVal = strip.querySelector('[data-opp-k="ctxVal"]');
      var compactBtn = strip.querySelector('[data-opp-el="compactBtn"]');
      var compactLbl = strip.querySelector('[data-opp-k="compactLabel"]');
      var cacheInline = strip.querySelector('[data-opp-el="cacheInline"]');
      var speedInline = strip.querySelector('[data-opp-el="speedInline"]');
      var speedDot = strip.querySelector(".opp-cap-sdot");
      var speedText = strip.querySelector('[data-opp-k="speedText"]');
      var ctxPop = ensurePortalPop("ctx", strip);

      if (ctxVal) setTextIfChanged(ctxVal, vm.contextLabel);
      if (compactBtn && compactFlashTimer === null) {
        setAttrIfChanged(
          compactBtn,
          "title",
          prefs.zh
            ? "左键立即执行 /compact 压缩上下文 · 右键或 Shift+左键仅填入 /compact 前缀"
            : "Click to run /compact · Right-click or Shift+Click to insert '/compact ' prefix"
        );
      }
      if (compactLbl && compactFlashTimer === null) {
        setTextIfChanged(compactLbl, prefs.zh ? "压缩" : "Compact");
      }
      if (ctxPill) {
        setAttrIfChanged(ctxPill, "data-cache-state", vm.cacheState);
        setAttrIfChanged(ctxPill, "data-context-tone", vm.contextTone);
      }
      if (cacheInline) {
        if (prefs.showCacheHit && vm.cacheHitPct !== null) {
          setHiddenIfChanged(cacheInline, false);
          setTextIfChanged(cacheInline, (prefs.zh ? "缓存 " : "Cache ") + vm.cacheHitPct + "%");
        } else {
          setHiddenIfChanged(cacheInline, true);
        }
      }
      if (speedInline && speedDot && speedText) {
        if (prefs.showSpeed && vm.tps !== null) {
          setHiddenIfChanged(speedInline, false);
          setTextIfChanged(speedText, vm.speedLabel);
          setAttrIfChanged(speedInline, "data-tone", vm.speedTone);
          setAttrIfChanged(speedInline, "data-hot", vm.speedHot ? "1" : "0");
          setAttrIfChanged(speedInline, "data-anim", prefs.speedAnim ? "1" : "0");
          setAttrIfChanged(speedInline, "data-active", vm.speedActive ? "1" : "0");
          setAttrIfChanged(speedDot, "data-tone", vm.speedTone);
          setAttrIfChanged(speedDot, "data-hot", vm.speedHot ? "1" : "0");
          setAttrIfChanged(speedDot, "data-anim", prefs.speedAnim ? "1" : "0");
          setAttrIfChanged(speedDot, "data-active", vm.speedActive ? "1" : "0");
        } else {
          setHiddenIfChanged(speedInline, true);
        }
      }

      if (ctxPop) {
        var ctxSnapKey = [
          vm.tokens, vm.limit, vm.cacheHitPct, vm.contextLabel, vm.speedLabel,
          vm.compactionCount, vm.cacheState, vm.turn0, vm.readTokens, vm.thinkTokens,
          vm.outputTokens, prefs.zh ? 1 : 0, prefs.showBreakdown ? 1 : 0, prefs.showTurnMetrics ? 1 : 0,
        ].join("|");
        if (ctxPop._oppSnapKey !== ctxSnapKey || !ctxPop.hidden || pinnedPop === "ctx" || hoverPop === "ctx") {
          ctxPop._oppSnapKey = ctxSnapKey;
          renderCtxPopHtml(ctxPop, vm);
        }
      }

      var grpAlert = strip.querySelector('[data-opp-el="grpAlert"]');
      var alertLabel = strip.querySelector('[data-opp-k="alertLabel"]');
      var alertPop = ensurePortalPop("alert", strip);
      if (grpAlert) {
        setHiddenIfChanged(grpAlert, !vm.alert.visible);
        setAttrIfChanged(grpAlert, "data-alert-mode", vm.alert.visible ? vm.alert.mode : "none");
      }
      if (!vm.alert.visible) {
        if (pinnedPop === "alert") pinnedPop = "";
        if (hoverPop === "alert") hoverPop = "";
      }
      if (alertLabel) setTextIfChanged(alertLabel, vm.alert.label || "");
      if (alertPop) {
        var nextAlertHtml =
          '<div class="opp-cap-head"><span>' + escapeHtml(vm.alert.heading) + '</span></div>' +
          '<div>' + escapeHtml(vm.alert.detail) + '</div>' +
          (vm.alert.diagnostic ? '<div class="opp-cap-diag">' + escapeHtml(vm.alert.diagnostic) + '</div>' : "");
        setHtmlIfChanged(alertPop, nextAlertHtml);
      }
      var grpGit = strip.querySelector('[data-opp-el="grpGit"]');
      var gitLabel = strip.querySelector('[data-opp-k="gitLabel"]');
      var gitPop = ensurePortalPop("git", strip);
      var showGit = Boolean(prefs.showGitBranch && lastGitBranch && lastGitBranch.found && lastGitBranch.ref);
      if (grpGit) setHiddenIfChanged(grpGit, !showGit);
      if (!showGit) {
        if (pinnedPop === "git") pinnedPop = "";
        if (hoverPop === "git") hoverPop = "";
      }
      if (gitLabel && showGit) setTextIfChanged(gitLabel, lastGitBranch.ref);
      if (gitPop && showGit) {
        var gZh = prefs.zh;
        var gHead = lastGitBranch.detached ? (gZh ? "游离 HEAD" : "Detached HEAD") : (gZh ? "分支" : "Branch");
        var gBadge = lastGitBranch.worktree ? '<span class="opp-cap-git-badge">Worktree</span>' : '';
        var nextGitHtml =
          '<div class="opp-cap-head"><span>' + escapeHtml(gHead + ": " + lastGitBranch.ref) + '</span>' + gBadge + '</div>' +
          '<div class="opp-cap-git-meta">' + escapeHtml(lastGitBranch.path || "") + '</div>' +
          '<div class="opp-cap-actions">' +
            '<button type="button" class="opp-cap-act-btn" data-primary="1" data-opp-act="copy-branch">' + (gZh ? "复制分支" : "Copy Branch") + '</button>' +
            '<button type="button" class="opp-cap-act-btn" data-opp-act="copy-path">' + (gZh ? "复制目录" : "Copy Folder") + '</button>' +
          '</div>';
        setHtmlIfChanged(gitPop, nextGitHtml);
      }

      updatePopVisibility(strip);
    }

    function resolveMountTarget(footer) {
      if (!footer) return null;
      var children = footer.children || [];
      for (var i = 0; i < children.length; i += 1) {
        var ch = children[i];
        if (ch && ch.id !== STRIP_ID && String(ch.tagName || "").toUpperCase() === "DIV") {
          return ch;
        }
      }
      var firstChild = footer.querySelector ? footer.querySelector("div:first-child") : null;
      if (firstChild && firstChild.id !== STRIP_ID) return firstChild;
      return footer;
    }

    function ensureMounted() {
      if (destroyed) return null;
      removeLegacyVial(doc);
      var prefs = normalizePrefs(currentCfg);
      if (!prefs.enabled) {
        var existing = doc.getElementById(STRIP_ID);
        if (existing && existing.remove) existing.remove();
        cancelHoverClose();
        pinnedPop = "";
        hoverPop = "";
        removePortalPops();
        return null;
      }
      ensureStyle();
      var footer = doc.querySelector(".agy-composer-footer");
      if (!footer) {
        var toolbar = doc.querySelector('[data-testid="input-box-bottom-toolbar"]');
        footer = toolbar && toolbar.parentElement ? toolbar.parentElement : null;
      }
      if (!footer) {
        cancelHoverClose();
        pinnedPop = "";
        hoverPop = "";
        hideAllPops(null);
        return null;
      }
      var mountTarget = resolveMountTarget(footer);
      var strip = createStrip();
      if (strip.parentElement !== mountTarget) {
        mountTarget.appendChild(strip);
      }
      ensurePortalPop("ctx", strip);
      ensurePortalPop("alert", strip);
      ensurePortalPop("git", strip);
      return strip;
    }

    function refresh(forceFetch) {
      if (destroyed) return;
      var strip = ensureMounted();
      var convId = resolveActiveConversationId(doc, win, strip ? strip.parentElement : null);
      if (convId !== lastConvId) {
        lastConvId = convId;
        forceFetch = true;
      }
      var isHome = Boolean(doc.querySelector(".agy-home"));
      var running = Boolean(doc.querySelector('[data-testid="input-cancel-button"]'));
      if (strip) {
        lastView = computeCapsuleViewModel(lastSnap, currentCfg, Date.now(), running);
        renderView(strip, lastView, isHome);
      }
      var bridge = win && win.__agPrismPlusBridge;
      if (forceFetch !== false && bridge && typeof bridge.call === "function" && convId && !inflight && !doc.hidden) {
        inflight = true;
        Promise.resolve(
          bridge.call(
            {
              action: "get-capsule-snapshot",
              conversationId: convId,
              prefs: {
                showTurnMetrics: Boolean(currentCfg.capsuleShowTurnMetrics),
              },
            },
            6000
          )
        )
          .then(function (res) {
            if (destroyed) return;
            if (res && res.ok) lastSnap = res;
            var s2 = ensureMounted();
            if (s2) {
              var h2 = Boolean(doc.querySelector(".agy-home"));
              var r2 = Boolean(doc.querySelector('[data-testid="input-cancel-button"]'));
              lastView = computeCapsuleViewModel(lastSnap, currentCfg, Date.now(), r2);
              renderView(s2, lastView, h2);
            }
          })
          .catch(function () {})
          .finally(function () {
            inflight = false;
          });
      }
      var gitPrefs = normalizePrefs(currentCfg);
      if (gitPrefs.showGitBranch && bridge && typeof bridge.call === "function" && !gitInflight && !doc.hidden) {
        var wsUri = readConversationWorkspaceUri(strip ? strip.parentElement : null, convId, win);
        if (!wsUri) {
          if (lastGitUri || lastGitBranch) {
            lastGitUri = "";
            lastGitBranch = null;
            if (strip && lastView) renderView(strip, lastView, isHome);
          }
        } else if (wsUri !== lastGitUri || Date.now() - lastGitFetchedAt > 8000 || forceFetch === true) {
          lastGitUri = wsUri;
          lastGitFetchedAt = Date.now();
          gitInflight = true;
          Promise.resolve(bridge.call({ action: "get-git-branch", workspaceUri: wsUri }, 4000))
            .then(function (gRes) {
              if (destroyed) return;
              lastGitBranch = gRes && gRes.ok ? gRes : null;
              var s3 = doc.getElementById(STRIP_ID);
              if (s3 && lastView) renderView(s3, lastView, Boolean(doc.querySelector(".agy-home")));
            })
            .catch(function () {})
            .finally(function () {
              gitInflight = false;
            });
        }
      }
    }

    function onDocClick(ev) {
      if (!pinnedPop && !hoverPop) return;
      var target = ev && ev.target;
      var strip = doc.getElementById(STRIP_ID);
      var ctxPop = getPopEl("ctx", strip);
      var alertPop = getPopEl("alert", strip);
      var gitPop = getPopEl("git", strip);
      if (target && (nodeContains(strip, target) || nodeContains(ctxPop, target) || nodeContains(alertPop, target) || nodeContains(gitPop, target))) {
        return;
      }
      cancelHoverClose();
      pinnedPop = "";
      hoverPop = "";
      updatePopVisibility(strip);
    }

    function onDocKeyDown(ev) {
      if (!ev || (ev.key !== "Escape" && ev.key !== "Esc" && ev.keyCode !== 27)) return;
      if (!pinnedPop && !hoverPop) return;
      cancelHoverClose();
      pinnedPop = "";
      hoverPop = "";
      updatePopVisibility(doc.getElementById(STRIP_ID));
    }

    function onViewportChange() {
      var activePop = pinnedPop || hoverPop;
      if (!activePop || destroyed) return;
      var strip = doc.getElementById(STRIP_ID);
      if (!strip || strip.hidden) return;
      positionPop(activePop, strip);
    }

    try { doc.addEventListener("click", onDocClick, true); } catch (err) {}
    try { doc.addEventListener("keydown", onDocKeyDown); } catch (err) {}
    try { doc.addEventListener("scroll", onViewportChange, true); } catch (err) {}
    try { if (win && typeof win.addEventListener === "function") win.addEventListener("resize", onViewportChange); } catch (err) {}
    try { if (win && win !== doc && typeof win.addEventListener === "function") win.addEventListener("scroll", onViewportChange, true); } catch (err) {}
    if (typeof MutationObserver === "function" && doc.body) {
      observer = new MutationObserver(function (recs) {
        var hasExternalMutation = false;
        for (var i = 0; i < recs.length; i += 1) {
          var rec = recs[i];
          var target = rec && rec.target;
          if (isOwnCapsuleNode(target)) continue;
          if (rec && rec.type === "childList") {
            var allOwn = true;
            var added = rec.addedNodes || [];
            var removed = rec.removedNodes || [];
            if (added.length === 0 && removed.length === 0) allOwn = false;
            for (var a = 0; a < added.length; a += 1) {
              if (!isOwnCapsuleNode(added[a])) { allOwn = false; break; }
            }
            if (allOwn) {
              for (var r = 0; r < removed.length; r += 1) {
                if (!isOwnCapsuleNode(removed[r])) { allOwn = false; break; }
              }
            }
            if (allOwn) continue;
          }
          hasExternalMutation = true;
          break;
        }
        if (hasExternalMutation) refresh(false);
      });
      try { observer.observe(doc.body, { childList: true, subtree: true }); } catch (err) {}
    }

    function waitMs(ms) {
      if (!ms || ms <= 0) return Promise.resolve();
      return new Promise(function (resolve) { setTm(resolve, ms); });
    }

    function isVisibleEl(el) {
      if (!el || el.hidden) return false;
      if (el.getAttribute && el.getAttribute("aria-hidden") === "true") return false;
      try {
        if (win && typeof win.getComputedStyle === "function") {
          var cs = win.getComputedStyle(el);
          if (cs && (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0")) return false;
        }
      } catch (err) {}
      if (typeof el.getBoundingClientRect === "function") {
        try {
          var r = el.getBoundingClientRect();
          if (r && (r.width === 0 || r.height === 0)) return false;
        } catch (err) {}
      }
      return true;
    }

    function findActiveComposer(strip) {
      var cur = strip || null;
      var hops = 0;
      while (cur && hops < 12) {
        if (cur.getAttribute) {
          var tid = cur.getAttribute("data-testid") || "";
          var cls = String(cur.className || "");
          if (tid === "agent-input-box" || cls.indexOf("surface-composer") >= 0) {
            return cur;
          }
        }
        cur = cur.parentElement || null;
        hops += 1;
      }
      var list = doc.querySelectorAll ? doc.querySelectorAll('.surface-composer,[data-testid="agent-input-box"]') : [];
      for (var i = 0; i < list.length; i += 1) {
        if (isVisibleEl(list[i])) return list[i];
      }
      return list[0] || null;
    }

    function findEditorEl(composer) {
      if (!composer || !composer.querySelector) return null;
      return (
        composer.querySelector("[data-lexical-editor]") ||
        composer.querySelector('[contenteditable="true"]') ||
        composer.querySelector("textarea") ||
        null
      );
    }

    function readEditorText(ed) {
      if (!ed) return "";
      var tag = String(ed.tagName || "").toUpperCase();
      var raw = tag === "TEXTAREA" || tag === "INPUT" ? ed.value : (ed.innerText != null ? ed.innerText : ed.textContent);
      return String(raw || "").replace(/\u200B/g, "").trim();
    }

    function isExcludedSlashNode(el, ed, strip) {
      if (!el) return true;
      if (isOwnCapsuleNode(el)) return true;
      if (strip && nodeContains(strip, el)) return true;
      if (ed && (el === ed || nodeContains(ed, el))) return true;
      return false;
    }

    function hasActiveCompactSlashChip(ed) {
      if (!ed) return false;
      try {
        var lex = ed.__lexicalEditor;
        if (lex && typeof lex.getEditorState === "function") {
          var es = lex.getEditorState();
          var foundInLex = false;
          if (es && typeof es.toJSON === "function") {
            try {
              var jsonState = es.toJSON();
              var jStack = jsonState && jsonState.root ? [jsonState.root] : [];
              while (jStack.length > 0 && !foundInLex) {
                var jn = jStack.pop();
                if (!jn || typeof jn !== "object") continue;
                var jt = String(jn.type || "");
                if (jt === "contextScopeItemMention" || jt === "beautifulMention" || /mention|slash/i.test(jt)) {
                  var jTrig = String(jn.trigger || "");
                  var jVal = String(jn.value || "").trim();
                  if ((jTrig === "/" || !jTrig) && /^\/?compact$/i.test(jVal)) {
                    foundInLex = true;
                    break;
                  }
                }
                if (Array.isArray(jn.children)) {
                  for (var jc = 0; jc < jn.children.length; jc += 1) jStack.push(jn.children[jc]);
                }
              }
            } catch (err) {}
          }
          if (!foundInLex && es && typeof es.read === "function") {
            es.read(function () {
              var root = null;
              if (typeof lex.getRootElement === "function" && lex._editorState && es._nodeMap && typeof es._nodeMap.values === "function") {
                var iter = es._nodeMap.values();
                var step = iter.next();
                while (!step.done) {
                  var n = step.value;
                  if (n) {
                    var nt = typeof n.getType === "function" ? String(n.getType() || "") : "";
                    if (nt === "contextScopeItemMention" || nt === "beautifulMention" || /mention|slash/i.test(nt)) {
                      var trig = typeof n.getTrigger === "function" ? String(n.getTrigger() || "") : String((n.__trigger) || "");
                      var val = typeof n.getValue === "function" ? String(n.getValue() || "").trim() : "";
                      var tc = typeof n.getTextContent === "function" ? String(n.getTextContent() || "").replace(/\u200B/g, "").trim() : "";
                      if ((trig === "/" || !trig) && (/^compact$/i.test(val) || /^\/?compact(?:\s|$)/i.test(tc))) {
                        foundInLex = true;
                        break;
                      }
                    }
                  }
                  step = iter.next();
                }
              } else if (es._nodeMap && typeof es._nodeMap.forEach === "function") {
                es._nodeMap.forEach(function (n) {
                  if (foundInLex || !n) return;
                  var nt = typeof n.getType === "function" ? String(n.getType() || "") : "";
                  if (nt === "contextScopeItemMention" || nt === "beautifulMention" || /mention|slash/i.test(nt)) {
                    var trig = typeof n.getTrigger === "function" ? String(n.getTrigger() || "") : String((n.__trigger) || "");
                    var val = typeof n.getValue === "function" ? String(n.getValue() || "").trim() : "";
                    var tc = typeof n.getTextContent === "function" ? String(n.getTextContent() || "").replace(/\u200B/g, "").trim() : "";
                    if ((trig === "/" || !trig) && (/^compact$/i.test(val) || /^\/?compact(?:\s|$)/i.test(tc))) {
                      foundInLex = true;
                    }
                  }
                });
              }
              return root;
            });
          }
          if (foundInLex) return true;
        }
      } catch (err) {}
      if (!ed.querySelectorAll) return false;
      var chips = ed.querySelectorAll('[data-lexical-slash-command],[data-slash-command],[data-lexical-beautiful-mention],[data-lexical-decorator="true"],[contenteditable="false"],.slash-command,span[data-command]');
      for (var i = 0; i < chips.length; i += 1) {
        var c = chips[i];
        var rawTxt = String((c.innerText != null ? c.innerText : c.textContent) || "").replace(/\u200B/g, "").replace(/\s*[×✕x]\s*$/i, "").trim();
        var firstLn = rawTxt.split(/\r?\n/)[0].trim();
        if (/^\/?compact(?:\s|$)/i.test(firstLn)) return true;
      }
      return false;
    }

    function scoreCompactOption(el, ed, strip, inKnownMenu) {
      if (!el || !isVisibleEl(el) || isExcludedSlashNode(el, ed, strip)) return null;
      if (typeof el.getBoundingClientRect === "function") {
        try {
          var r = el.getBoundingClientRect();
          if (r && (r.height > 120 || r.width < 48)) return null;
        } catch (err) {}
      }
      var raw = String((el.innerText != null ? el.innerText : el.textContent) || "").replace(/\u200B/g, "").trim();
      var norm = raw.replace(/\s+/g, " ").trim();
      if (!norm || norm.length > 260) return null;
      if (/(?:^|\s)\/(?:plan|goal|schedule|browser|teamwork|learn|boost|grill-me|automation|plugin)\b/i.test(norm)) {
        return null;
      }
      var firstLine = raw.split(/\r?\n/)[0].trim() || norm;
      var score = 0;
      if (/^\/compact$/i.test(firstLine)) score += 120;
      else if (/^\/compact(?:\s|$)/i.test(firstLine)) score += 105;
      else if (/^compact$/i.test(firstLine)) score += 85;
      else if (/^compact(?:\s|$)/i.test(firstLine)) score += 65;
      else if (/(?:^|\s)\/compact(?:\s|$)/i.test(norm)) score += 55;
      else return null;

      var role = el.getAttribute ? (el.getAttribute("role") || "") : "";
      var tag = String(el.tagName || "").toUpperCase();
      if (role === "option" || role === "menuitem" || (el.hasAttribute && el.hasAttribute("cmdk-item"))) score += 45;
      else if (tag === "BUTTON" || tag === "LI") score += 25;
      if (
        el.getAttribute &&
        (el.getAttribute("aria-selected") === "true" ||
          el.getAttribute("data-selected") === "true" ||
          el.hasAttribute("data-highlighted") ||
          el.getAttribute("data-active") === "true")
      ) {
        score += 30;
      }
      if (inKnownMenu) score += 25;
      return score >= 75 ? { el: el, score: score } : null;
    }

    function findSlashCompactMenuItem(composer, ed, strip) {
      if (!doc || !doc.querySelectorAll) return null;
      try {
        var activeId = (ed && ed.getAttribute && ed.getAttribute("aria-activedescendant")) || "";
        if (activeId && doc.getElementById) {
          var activeHit = scoreCompactOption(doc.getElementById(activeId), ed, strip, true);
          if (activeHit) return activeHit.el;
        }
      } catch (err) {}

      var best = null;
      function consider(el, inKnown) {
        var hit = scoreCompactOption(el, ed, strip, inKnown);
        if (hit && (!best || hit.score > best.score)) best = hit;
      }

      var ctrlAttr = ((ed && ed.getAttribute && (ed.getAttribute("aria-controls") || "")) || "") + " " + ((ed && ed.getAttribute && (ed.getAttribute("aria-owns") || "")) || "");
      var ctrlIds = ctrlAttr.split(/\s+/).filter(Boolean);
      for (var c = 0; c < ctrlIds.length; c += 1) {
        var box = doc.getElementById ? doc.getElementById(ctrlIds[c]) : null;
        if (!box || !isVisibleEl(box)) continue;
        var boxRows = box.querySelectorAll('[role="option"],[role="menuitem"],[cmdk-item],li,button');
        for (var br = 0; br < boxRows.length; br += 1) consider(boxRows[br], true);
      }
      if (best) return best.el;

      var menus = doc.querySelectorAll('[role="listbox"],[role="menu"],[cmdk-list]');
      for (var m = 0; m < menus.length; m += 1) {
        if (!isVisibleEl(menus[m]) || isExcludedSlashNode(menus[m], ed, strip)) continue;
        var items = menus[m].querySelectorAll('[role="option"],[role="menuitem"],[cmdk-item],li,button');
        for (var j = 0; j < items.length; j += 1) consider(items[j], true);
      }
      if (best) return best.el;

      var fallback = doc.querySelectorAll('[role="option"],[role="menuitem"],[cmdk-item]');
      for (var f = 0; f < fallback.length; f += 1) consider(fallback[f], false);
      return best ? best.el : null;
    }

    function placeCaretAtEnd(ed) {
      if (!ed || !win) return;
      try {
        var tag = String(ed.tagName || "").toUpperCase();
        if (tag === "TEXTAREA" || tag === "INPUT") {
          var len = String(ed.value || "").length;
          if (typeof ed.setSelectionRange === "function") ed.setSelectionRange(len, len);
          return;
        }
        if (typeof win.getSelection === "function" && typeof doc.createRange === "function") {
          var sel = win.getSelection();
          var range = doc.createRange();
          range.selectNodeContents(ed);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (err) {}
    }

    function writeTextToEditor(ed, text) {
      if (!ed) return;
      var tag = String(ed.tagName || "").toUpperCase();
      if (tag === "TEXTAREA" || tag === "INPUT") {
        try {
          var proto = tag === "TEXTAREA" ? (win && win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype) : (win && win.HTMLInputElement && win.HTMLInputElement.prototype);
          var desc = proto && Object.getOwnPropertyDescriptor(proto, "value");
          if (desc && typeof desc.set === "function") desc.set.call(ed, text);
          else ed.value = text;
        } catch (err) {
          ed.value = text;
        }
        try {
          var InputEvt = (win && win.Event) || (typeof Event === "function" ? Event : null);
          if (InputEvt && typeof ed.dispatchEvent === "function") ed.dispatchEvent(new InputEvt("input", { bubbles: true }));
        } catch (err) {}
        return;
      }
      var inserted = false;
      try {
        if (typeof doc.execCommand === "function") {
          if (win && typeof win.getSelection === "function" && typeof doc.createRange === "function") {
            var sel = win.getSelection();
            var range = doc.createRange();
            range.selectNodeContents(ed);
            sel.removeAllRanges();
            sel.addRange(range);
            doc.execCommand("delete", false, null);
          }
          inserted = Boolean(doc.execCommand("insertText", false, text));
        }
      } catch (err) {}
      if (!inserted) {
        ed.textContent = text;
        try {
          var Evt = (win && win.InputEvent) || (win && win.Event) || (typeof Event === "function" ? Event : null);
          if (Evt && typeof ed.dispatchEvent === "function") ed.dispatchEvent(new Evt("input", { bubbles: true, data: text }));
        } catch (err) {}
      }
      placeCaretAtEnd(ed);
    }

    function appendDraftAfterChip(ed, draft) {
      if (!ed || !draft) return;
      placeCaretAtEnd(ed);
      var suffix = " " + draft;
      try {
        if (typeof doc.execCommand === "function") {
          doc.execCommand("insertText", false, suffix);
          return;
        }
      } catch (err) {}
      try {
        var tn = doc.createTextNode ? doc.createTextNode(suffix) : null;
        if (tn && typeof ed.appendChild === "function") ed.appendChild(tn);
      } catch (err) {}
      placeCaretAtEnd(ed);
    }

    function dispatchMouseClick(el) {
      if (!el) return;
      var Evt = (win && win.MouseEvent) || null;
      if (Evt && typeof el.dispatchEvent === "function") {
        try {
          el.dispatchEvent(new Evt("mousedown", { bubbles: true, cancelable: true }));
          el.dispatchEvent(new Evt("mouseup", { bubbles: true, cancelable: true }));
        } catch (err) {}
      }
      if (typeof el.click === "function") {
        try { el.click(); } catch (err) {}
      } else if (Evt && typeof el.dispatchEvent === "function") {
        try { el.dispatchEvent(new Evt("click", { bubbles: true, cancelable: true })); } catch (err) {}
      }
    }

    function findSendButton(composer) {
      if (!composer || !composer.querySelector) return null;
      return (
        composer.querySelector('[data-testid="send-button"]') ||
        composer.querySelector('[data-testid="input-send-button"]') ||
        composer.querySelector('button[type="submit"]') ||
        null
      );
    }

    function dispatchEnterKey(ed) {
      if (!ed || typeof ed.dispatchEvent !== "function") return false;
      var Kb = (win && win.KeyboardEvent) || null;
      if (!Kb) return false;
      try {
        ed.dispatchEvent(new Kb("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        ed.dispatchEvent(new Kb("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
        return true;
      } catch (err) {}
      return false;
    }

    function selectSlashMenuItem(opt) {
      if (!opt) return;
      var inner = opt.querySelector
        ? (opt.querySelector('button,[role="button"],[data-hover-option-key],[tabindex]') || opt.firstElementChild || null)
        : null;
      if (inner && inner !== opt) {
        dispatchMouseClick(inner);
      } else {
        dispatchMouseClick(opt);
      }
    }

    function submitComposer(composer, ed) {
      var sendBtn = findSendButton(composer);
      if (sendBtn && isVisibleEl(sendBtn) && !sendBtn.disabled) {
        dispatchMouseClick(sendBtn);
        return true;
      }
      return dispatchEnterKey(ed);
    }

    function flashCompact(text, tone) {
      var strip = doc.getElementById ? doc.getElementById(STRIP_ID) : null;
      var btn = strip && strip.querySelector ? strip.querySelector('[data-opp-el="compactBtn"]') : null;
      var lbl = strip && strip.querySelector ? strip.querySelector('[data-opp-k="compactLabel"]') : null;
      if (!btn || !lbl) return;
      if (compactFlashTimer !== null) {
        try { clrTm(compactFlashTimer); } catch (err) {}
        compactFlashTimer = null;
      }
      btn.setAttribute("data-flash", tone || "ok");
      lbl.textContent = text;
      compactFlashTimer = setTm(function () {
        compactFlashTimer = null;
        if (destroyed) return;
        var s2 = doc.getElementById ? doc.getElementById(STRIP_ID) : null;
        var b2 = s2 && s2.querySelector ? s2.querySelector('[data-opp-el="compactBtn"]') : null;
        var l2 = s2 && s2.querySelector ? s2.querySelector('[data-opp-k="compactLabel"]') : null;
        if (b2 && b2.removeAttribute) b2.removeAttribute("data-flash");
        if (l2) l2.textContent = normalizePrefs(currentCfg).zh ? "压缩" : "Compact";
      }, 1500);
    }

    async function triggerCompact(mode) {
      var effMode = mode === "guide" ? "guide" : "auto";
      if (compactInFlight || destroyed) return { ok: false, outcome: "busy" };
      var zh = normalizePrefs(currentCfg).zh;
      var strip = doc.getElementById ? doc.getElementById(STRIP_ID) : null;
      cancelHoverClose();
      pinnedPop = "";
      hoverPop = "";
      hideAllPops(strip);

      var composer = findActiveComposer(strip);
      var ed = findEditorEl(composer);
      if (!composer || !ed) {
        flashCompact(zh ? "未找到输入框" : "No editor", "warn");
        return { ok: false, outcome: "no-editor" };
      }
      var rawCur = readEditorText(ed);
      var running = Boolean(doc.querySelector && doc.querySelector('[data-testid="input-cancel-button"], [data-testid="input-stop-button"], [data-testid="input-send-button-cancel-tooltip"]'));
      if (effMode !== "guide" && !running && !rawCur && !lastConvId && (!lastView || !lastView.found)) {
        flashCompact(zh ? "暂无记录" : "No data", "warn");
        return { ok: false, outcome: "no-data" };
      }

      compactInFlight = true;
      try {
        if (hasActiveCompactSlashChip(ed)) {
          if (effMode === "guide" || running) {
            placeCaretAtEnd(ed);
            flashCompact(zh ? "已填入" : "Inserted", "ok");
            return { ok: true, outcome: "reused-chip-filled" };
          }
          submitComposer(composer, ed);
          flashCompact(zh ? "已触发 /compact" : "Sent /compact", "ok");
          setTm(function () { if (!destroyed) refresh(true); }, 1600);
          return { ok: true, outcome: "reused-chip-sent" };
        }

        var savedDraft = rawCur.replace(/^\/compact\b\s*/i, "").trim();
        var shouldOnlyFill = effMode === "guide" || running || (effMode === "auto" && Boolean(savedDraft));
        try { if (typeof ed.focus === "function") ed.focus({ preventScroll: true }); } catch (err) { try { ed.focus(); } catch (e2) {} }
        await waitMs(compactDelayMs > 0 ? 15 : 0);

        var tag = String(ed.tagName || "").toUpperCase();
        if (tag === "TEXTAREA" || tag === "INPUT") {
          writeTextToEditor(ed, shouldOnlyFill && savedDraft ? "/compact " + savedDraft : "/compact");
        } else if (typeof doc.execCommand === "function") {
          if (rawCur) {
            try {
              if (win && typeof win.getSelection === "function" && typeof doc.createRange === "function") {
                var sel = win.getSelection();
                var r0 = doc.createRange();
                r0.selectNodeContents(ed);
                sel.removeAllRanges();
                sel.addRange(r0);
              }
              doc.execCommand("delete", false, null);
            } catch (err) {}
            await waitMs(compactDelayMs > 0 ? 15 : 0);
          }
          placeCaretAtEnd(ed);
          var Kb = (win && win.KeyboardEvent) || null;
          if (Kb && typeof ed.dispatchEvent === "function") {
            try { ed.dispatchEvent(new Kb("keydown", { key: "/", code: "Slash", keyCode: 191, which: 191, bubbles: true, cancelable: true })); } catch (err) {}
          }
          try { doc.execCommand("insertText", false, "/"); } catch (err) {}
          if (Kb && typeof ed.dispatchEvent === "function") {
            try { ed.dispatchEvent(new Kb("keyup", { key: "/", code: "Slash", keyCode: 191, which: 191, bubbles: true })); } catch (err) {}
          }
          await waitMs(compactDelayMs);
          try { doc.execCommand("insertText", false, "compact"); } catch (err) {}
          await waitMs(compactDelayMs > 0 ? 15 : 0);
          if (!/\/compact/i.test(readEditorText(ed))) {
            writeTextToEditor(ed, "/compact");
          }
        } else {
          writeTextToEditor(ed, "/compact");
        }

        var opt = null;
        for (var i = 0; i < compactPollLimit; i += 1) {
          opt = findSlashCompactMenuItem(composer, ed, strip);
          if (opt) break;
          await waitMs(compactDelayMs);
        }

        // Outcome 0: No native slash menu appeared — never blindly send plain text "/compact"
        if (!opt) {
          writeTextToEditor(ed, savedDraft ? "/compact " + savedDraft : "/compact");
          flashCompact(zh ? "请在菜单确认" : "Pick in menu", "warn");
          return { ok: false, outcome: "menu-not-found" };
        }

        selectSlashMenuItem(opt);
        await waitMs(compactVerifyMs);

        var optRetry = findSlashCompactMenuItem(composer, ed, strip);
        var menuStillOpen = Boolean(optRetry);
        if (menuStillOpen && !hasActiveCompactSlashChip(ed)) {
          opt = optRetry;
          // Fallback: Antigravity LexicalTypeaheadMenuPlugin handles KEY_ENTER_COMMAND on active option
          if (opt.getAttribute && opt.getAttribute("aria-selected") === "true") {
            dispatchEnterKey(ed);
          } else {
            dispatchMouseClick(opt);
          }
          await waitMs(compactVerifyMs);
          menuStillOpen = Boolean(findSlashCompactMenuItem(composer, ed, strip));
        }
        var textAfter = readEditorText(ed);
        var hasChipAfter = hasActiveCompactSlashChip(ed);

        // Outcome A: Clicking the menu option executed compaction directly
        if (!menuStillOpen && !textAfter && !hasChipAfter) {
          flashCompact(zh ? "已触发 /compact" : "Sent /compact", "ok");
          setTm(function () { if (!destroyed) refresh(true); }, 1600);
          setTm(function () { if (!destroyed) refresh(true); }, 4500);
          return { ok: true, outcome: "menu-executed" };
        }

        // Outcome B: Host converted /compact into a native slash-command chip
        if (hasChipAfter) {
          if (shouldOnlyFill) {
            if (savedDraft && textAfter.indexOf(savedDraft) < 0) appendDraftAfterChip(ed, savedDraft);
            else placeCaretAtEnd(ed);
            flashCompact(zh ? "已填入" : "Inserted", "ok");
            return { ok: true, outcome: "filled" };
          }
          var sendWaitMs = compactDelayMs > 0 ? Math.max(compactDelayMs, 25) : 0;
          for (var sw = 0; sw < 6; sw += 1) {
            var sb = findSendButton(composer);
            if (sb && isVisibleEl(sb) && !sb.disabled) break;
            await waitMs(sendWaitMs);
          }
          submitComposer(composer, ed);
          flashCompact(zh ? "已触发 /compact" : "Sent /compact", "ok");
          setTm(function () { if (!destroyed) refresh(true); }, 1600);
          setTm(function () { if (!destroyed) refresh(true); }, 4500);
          return { ok: true, outcome: "sent" };
        }

        // Outcome C: Selection did not convert /compact — refuse to send plain text
        writeTextToEditor(ed, savedDraft ? "/compact " + savedDraft : "/compact");
        flashCompact(zh ? "请在菜单确认" : "Pick in menu", "warn");
        return { ok: false, outcome: "unconverted-refused" };
      } finally {
        compactInFlight = false;
      }
    }

    var setIv = (win && win.setInterval) || setInterval;
    var clrIv = (win && win.clearInterval) || clearInterval;
    pollTimer = setIv(function () {
      if (!destroyed && !doc.hidden) refresh(true);
    }, 1800);
    refresh(true);

    var handle = {
      getStatus: function () {
        var el = doc.getElementById(STRIP_ID);
        return {
          mounted: Boolean(el && el.isConnected !== false),
          hidden: Boolean(!el || el.hidden),
          conversationId: lastConvId,
          alertMode: lastView && lastView.alert ? lastView.alert.mode : "none",
        };
      },
      getState: function () {
        return {
          destroyed: destroyed,
          cfg: currentCfg,
          conversationId: lastConvId,
          snapshot: lastSnap,
          gitBranch: lastGitBranch,
          view: lastView,
        };
      },
      sync: function (nextCfg) {
        currentCfg = Object.assign({}, nextCfg || {});
        refresh(true);
      },
      triggerCompact: triggerCompact,
      destroy: function () {
        destroyed = true;
        cancelHoverClose();
        if (compactFlashTimer !== null) { try { clrTm(compactFlashTimer); } catch (err) {} compactFlashTimer = null; }
        pinnedPop = "";
        hoverPop = "";
        if (pollTimer !== null) { clrIv(pollTimer); pollTimer = null; }
        if (observer) { try { observer.disconnect(); } catch (err) {} observer = null; }
        try { doc.removeEventListener("click", onDocClick, true); } catch (err) {}
        try { doc.removeEventListener("keydown", onDocKeyDown); } catch (err) {}
        try { doc.removeEventListener("scroll", onViewportChange, true); } catch (err) {}
        try { if (win && typeof win.removeEventListener === "function") win.removeEventListener("resize", onViewportChange); } catch (err) {}
        try { if (win && win !== doc && typeof win.removeEventListener === "function") win.removeEventListener("scroll", onViewportChange, true); } catch (err) {}
        try { doc.getElementById(STRIP_ID)?.remove?.(); } catch (err) {}
        removePortalPops();
        try { doc.getElementById(STYLE_ID)?.remove?.(); } catch (err) {}
        try { if (win && win.__agPrismTelemetry === handle) delete win.__agPrismTelemetry; } catch (err) {}
        try { if (globalRoot && globalRoot.__agPrismTelemetry === handle) delete globalRoot.__agPrismTelemetry; } catch (err) {}
      },
    };
    return handle;
  }

  return {
    STRIP_ID: STRIP_ID,
    POP_ID: POP_ID,
    POP_CTX_ID: POP_CTX_ID,
    POP_ALERT_ID: POP_ALERT_ID,
    POP_GIT_ID: POP_GIT_ID,
    STYLE_ID: STYLE_ID,
    POP_Z_INDEX: POP_Z_INDEX,
    computeCapsuleViewModel: computeCapsuleViewModel,
    computePortalPosition: computePortalPosition,
    mountCapsuleDeck: mountCapsuleDeck,
    mountTelemetryVial: mountCapsuleDeck,
  };
});
