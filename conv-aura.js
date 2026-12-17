// Obsidian Prism — Conversation Horizon Aura Controller (.ag-cs-conv-aura-host)
(function (root) {
  'use strict';
  const M = Math, mx = M.max, mn = M.min, ab = M.abs, sn = M.sin, pw = M.pow, rd = M.round, PI = M.PI, G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;
  let U;
  const getD = () => (typeof document !== 'undefined' ? document : null), isF = (v) => typeof v === 'function', fx = (n) => +n.toFixed(4), clR = (v) => mx(.08, mn(.98, fx(v)));

  const CONV_AURA_HEIGHT_RATIO = 0.32, START_MS = 1150, COMP_MS = 1400, IDLE_MS = 1200, DEC_MS = 1600, DEC_CLR_MS = 400;
  const ERR_MS = 900, LONG_TH_MS = 15000, LONG_C_MS = 1200, FOC_MS = 600, LIFT_MS = 720;
  const scaleConvReach = (r) => clR(r / CONV_AURA_HEIGHT_RATIO);
  const clamp01 = (v, fb = 1) => { const n = Number(v); return Number.isFinite(n) ? mx(0, mn(1, n)) : fb; };
  const CONV_PERF_GLOW_SCALE = 0.5;
  function visEl(el, syncVis = false) {
    if (!el || el.hidden === true || el.isConnected === false || el.getAttribute?.('aria-hidden') === 'true') return false;
    const off = el.getAttribute?.('data-ag-offscreen'), st = el.style;
    if ((off != null && off !== '0' && off !== 'false') || (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0'))) return false;
    if (el.closest?.('[hidden], .hidden, [aria-hidden="true"], [data-ag-offscreen="1"]') || (G.__agDomBus || G.__agPrismDomBus)?.isSkipped?.(el)) return false;
    return !syncVis || !el.checkVisibility || !!(el.checkVisibility());
  }

  const mkSc = () => (isF(G.WeakMap) ? new WeakMap() : new Map()), runCache = mkSc(), decCache = mkSc();
  let cacheEpoch = 1, cachedErrorAt = -1;
  const seenErrorNodes = isF(G.WeakSet) ? new WeakSet() : null;
  const wantSyncVis = (a) => a === 'sync' || !!(a && typeof a === 'object' && a.syncVis === true);
  const readNowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  const RUNNING_SEL =
    '[data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="cancel-button"], [data-testid="agent-loading"], [data-testid="thinking-collapsible-trigger"][data-op-thought-state="streaming"]';
  const DECISION_SEL = '[data-testid="interaction-takeover-card"], [data-testid="side-question-panel"]';
  const SUBAGENT_SEL =
    '[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-content"], [data-testid="side-question-tab-conversation"]';
  const CV_SEL = '[data-testid="conversation-view"]';

  const oneCv = (d) => { const a = isF(d?.querySelectorAll) ? d.querySelectorAll(CV_SEL) : null; return !a || a.length <= 1; };
  function inSc(el, sc) {
    const d = getD();
    if (!el) return false;
    if (!sc || sc === d || el === sc || (isF(sc.contains) && sc.contains(el))) return true;
    const ow = el.closest?.(CV_SEL);
    return ow ? ow === sc : oneCv(d);
  }

  function qInd(sc, sel, sv) {
    for (const n of sc.querySelectorAll(sel)) if (!n.closest?.(SUBAGENT_SEL) && visEl(n, sv)) return n;
    const d = getD();
    if (sc !== d && isF(d?.querySelectorAll)) {
      const one = oneCv(d);
      for (const n of d.querySelectorAll(sel)) {
        if (n.closest?.(SUBAGENT_SEL)) continue;
        const ow = n.closest?.(CV_SEL);
        if ((ow ? ow === sc : one) && visEl(n, sv)) return n;
      }
    }
    return null;
  }

  function qCache(cache, sel, syncOpt, scopeEl) {
    const d = getD();
    if (!d) return false;
    const sc = isF(scopeEl?.querySelectorAll) ? scopeEl : d, sv = wantSyncVis(syncOpt), now = readNowMs(), cur = cache.get(sc);
    if (cur && cur.ep === cacheEpoch && cur.at >= 0 && ab(now - cur.at) < 200 && (!sv || cur.sync)) return cur.val;
    const ce = cur?.el;
    if (ce && ce.isConnected === true && typeof ce.nodeType === 'number' && isF(ce.matches) && ce.matches(sel) && !ce.closest?.(SUBAGENT_SEL) && inSc(ce, sc) && visEl(ce, sv)) {
      cur.ep = cacheEpoch; cur.val = true; cur.at = now; cur.sync = sv;
      return true;
    }
    const el = qInd(sc, sel, sv), val = !!el;
    cache.set(sc, { ep: cacheEpoch, val, at: now, el, sync: sv });
    return val;
  }

  function isConvRunning(syncOpt = false, scopeEl = null) { return qCache(runCache, RUNNING_SEL, syncOpt, scopeEl); }
  function isAwaitingDecision(syncOpt = false, scopeEl = null) { return qCache(decCache, DECISION_SEL, syncOpt, scopeEl); }

  function popErr(convView) {
    const d = getD();
    if (!seenErrorNodes || !d) return false;
    const now = readNowMs();
    if (cachedErrorAt >= 0 && ab(now - cachedErrorAt) < 240) return false;
    cachedErrorAt = now;
    const sc = convView || d;
    if (!isF(sc.querySelectorAll)) return false;
    let hit = false;
    for (const n of sc.querySelectorAll('.ag-cs-thinking-spark[data-state="error"], [data-testid="agent-error"], [role="alert"][data-error="true"]')) {
      if (!n.closest?.(SUBAGENT_SEL) && !seenErrorNodes.has(n) && visEl(n)) { seenErrorNodes.add(n); hit = true; }
    }
    return hit;
  }

  const OPTICS_BUF = { strength: 0, reach: 0.5, prism: 0, surge: 0, speed: 0, semantic: 'none', frameMs: 110 };
  const DRAW_EXTRA_BUF = { reach: 0.5, prism: 0, surge: 0, speed: 0, semantic: 'none', ambientIntensity: 1, still: false, spectrum: undefined, wpPalette: null, wpPaletteKey: '', conv: true };

  function fillOptics(out, strength, reach, prism, surge, speed, semantic, frameMs) {
    out.strength = strength; out.reach = reach; out.prism = prism; out.surge = surge;
    out.speed = speed; out.semantic = semantic; out.frameMs = frameMs;
    return out;
  }

  const DA_V = [.52, .68, .80, .24, .28, .265, .298], DA_B = [.40, .54, .66, .18, .24, .23, .26], DA_S = [.28, .38, .50, .12, .18, .195, .222], DA_FL = [0, .54, 0, 0, .24, 0, .22];
  const gDa = (d, a) => (d ? (a === 'vivid' ? DA_V : a === 'balanced' ? DA_B : DA_S) : 0);
  const sm01 = (a, b, x) => { const t = clamp01((x - a) / (b - a), 0); return t * t * (3 - 2 * t); };

  function computeConvAuraOptics(phase, phaseAt, now, dark, wasRunning, out = {}, da = 'subtle') {
    const dt = gDa(dark, da), d = dark;
    const iS = dt ? dt[0] : .42, rB = dt ? dt[1] : .56, pS = dt ? dt[2] : .68;
    const iP = dt ? dt[3] : .14, rP = dt ? dt[4] : .24, iR = dt ? dt[5] : .16, rR = dt ? dt[6] : .22;
    const prog = (ms) => { const v = (now - phaseAt) / ms; return v < 0 ? 0 : v > 1 ? 1 : v; };
    const ep = (ms, p2) => 1 - pw(1 - prog(ms), p2);
    const f = (s, r, p, u, v, m, ms) => fillOptics(out, s, scaleConvReach(r), p, u, v, m, ms);
    if (phase === 'start') {
      const p = prog(START_MS), s = sn(p * PI), c = p > .5 && wasRunning, eS = c ? rB : iS, eR = c ? rR : iR, eP = c ? rP : iP, sE = pw(p, 2.4), eV = wasRunning ? 1.45 : .72;
      return f(eS + (pS - eS) * s, eR + (.26 - eR) * s, eP + (.24 - eP) * s, fx(.5 * (1 - .32 * sE)), fx(1.95 - (1.95 - eV) * sE), 'none', 22);
    }
    if (phase === 'running') return f(rB + (d ? .035 : .045) * sn(now * .0021), rR, rP, .025 * (1 + sn(now * .0016)), 1.45, 'none', 32);
    if (phase === 'awaiting-decision') {
      const p = prog(DEC_MS), wv = p < 1 ? sn(p * PI * 2) * (1 - .35 * p) : 0, bH = d ? .22 : .42;
      return f(mx(.08, bH + (d ? .045 : .065) * wv), .18 + .025 * mx(0, wv), .16, p < 1 ? fx(.12 * wv) : 0, p < 1 ? .85 : 0, 'awaiting-decision', 36);
    }
    if (phase === 'decision-clear') { const e = ep(DEC_CLR_MS, 2); return f((d ? .22 : .42) * (1 - e), .18 - .04 * e, .14 * (1 - e), -.14 * (1 - e), .65 * (1 - e), 'awaiting-decision', 28); }
    if (phase === 'error-halted') { const e = ep(ERR_MS, 2.2); return f((d ? .26 : .46) * (1 - e), .21 - .09 * e, .18 * (1 - e), fx(-.44 * (1 - e)), .9 * (1 - .6 * e), 'error-halted', 28); }
    if (phase === 'long-task-complete') {
      const e = ep(LONG_C_MS, 2.05), sS = d ? .36 : .62, hS = d ? .16 : .3;
      return f(sS + (hS - sS) * e, .24 + (.17 - .24) * e, .22 + (.14 - .22) * e, fx(-.48 * (1 - e * .92)), 1.25 + (.55 - 1.25) * e, 'long-task-complete', 28);
    }
    if (phase === 'focus-fade') { const e = ep(FOC_MS, 2), hS = d ? .16 : .3; return f(hS + (iS - hS) * e, .17 + (.16 - .17) * e, .14 + (iP - .14) * e, 0, .55 + (.72 - .55) * e, 'none', 32); }
    if (phase === 'complete') { const e = ep(COMP_MS, 2.1), sS = d ? .38 : .7; return f(sS + (iS - sS) * e, .24 + (.16 - .24) * e, .26 + (iP - .26) * e, -.36 * (1 - e * .85), 1.45 + (.72 - 1.45) * e, 'none', 28); }
    return f(iS + (d ? .024 : .038) * sn(now * .0018), iR, iP, 0, .72, 'none', 110);
  }

  function drawG(glow, now, dark, still, opt, ambientIntensity = 1, spectrum = U, wp = null) {
    if (!glow) return;
    try {
      const e = DRAW_EXTRA_BUF;
      e.reach = opt.reach; e.prism = opt.prism; e.surge = opt.surge; e.speed = opt.speed;
      e.semantic = opt.semantic || 'none'; e.ambientIntensity = ambientIntensity;
      e.still = !!still; e.spectrum = spectrum != null ? spectrum : U;
      e.wpPalette = wp?.p || null; e.wpPaletteKey = wp?.k || ''; e.conv = false;
      if (still && isF(glow.drawStaticSnapshot)) { e.still = true; glow.drawStaticSnapshot(now, dark, opt.strength, e); return; }
      if (isF(glow.draw)) glow.draw(now, dark, opt.strength, e);
    } catch {}
  }

  function createConvAuraController({
    isDestroyed: isD,
    isHomeRippleEnabled: isHR,
    isMotionStandardOrUltra: isMS,
    isDarkTheme,
    getMinFrameGapMs,
    getAmbientIntensity,
    getSpectrumMode,
    isWindowFocused,
    extPane = false,
    rippleCore,
    setAttrIfChanged: setA,
    runGuardedMut,
  }) {
    let convAura = null, preferredView = null, overrideAmbient = null, overrideSpectrum = null;
    let externalAwaiting = null, externalErrorPending = false, wb = false;
    const WB = 'data-ag-cs-win-blur', PM_A = 'data-ag-cs-perf-mode', MO_A = 'data-ag-cs-motion';
    const PP_OPEN = 'data-ag-pp-open';
    const WA = 'live|bottom-aura|persona|mono|admire'.split('|').map((k) => 'data-ag-wp-' + k).concat('data-ag-prism-wp-peek');
    const WZ = { l: '', o: false, r: '', a: false, m: false, p: null, k: '', s: 1 };
    let wD = 1, wC = WZ;
    const getHtml = () => getD()?.documentElement || null;
    const ga = (k) => getHtml()?.getAttribute?.(k);
    const rw = () => G.__agPrismRippleWorker || null;
    const getPerfMode = () => String(getHtml()?.dataset?.agCsPerfMode || ga(PM_A) || '').trim().toLowerCase();
    const isPerf = (m = getPerfMode()) => m === 'performance' || m === 'eco';
    // Idle settles cleanly to 0fps across all tiers (including quality + ultra) to avoid background GPU spin.
    const isFullLive = () => false;
    const isAB = () => ga(WB) === '1';
    const isPpOpen = () => ga(PP_OPEN) === '1' && isPerf();
    const isH = () => !!(getD()?.hidden);
    const isP = () => !!(isH() || isAB() || wb || isPpOpen());
    const wpA = () => {
      const h = getHtml(), l = ga(WA[0]) || '';
      if (!l) return (wD = 0, wC = WZ);
      const o = ga(WA[1]) === '0' || ga(WA[4]) === '1' || ga(WA[5]) === '1';
      const r = (ga(WA[2]) || '').trim().toLowerCase(), ach = r === 'achromatic-silver' || ga(WA[3]) === '1';
      if (!wD && l === wC.l && o === wC.o && r === wC.r && ach === wC.a) return wC;
      wD = 0;
      const rd = (s, g) => s?.getPropertyValue ? (g = (k) => (s.getPropertyValue('--ag-wp-' + k) || s.getPropertyValue('--ag-wp-' + k + '-rgb') || '').trim(), [0,1,2,3].map((i) => g('glow-' + i) || g('prism-' + i)).filter(Boolean)) : [];
      let c = r === 'mono' ? [] : rd(h?.style);
      if (r !== 'mono' && !c.length && isF(G.getComputedStyle) && h) try { c = rd(getComputedStyle(h)); } catch {}
      const m = r === 'mono' || (ach && !c.length);
      return (wC = { l, o, r, a: ach, m, p: m ? { mono: 1 } : c.length ? { colors: c } : null, k: l + r + +m + c, s: ach || m ? .72 : .85 });
    };

    const normAmbientVal = (v, n) => (n = v == null || v === '' ? 1 : +v, !Number.isFinite(n) ? 1 : n <= 0 ? 0 : n > 1 ? M.min(1, n / 100) : n);
    const resolveAmbient = () => normAmbientVal(overrideAmbient !== null ? overrideAmbient : isF(getAmbientIntensity) ? getAmbientIntensity() : ga('data-ag-cs-ambient'));

    function resolveSpectrum() {
      const sp = overrideSpectrum ?? getSpectrumMode?.();
      return sp === 'neon' ? 'default' : sp;
    }

    function checkWindowFocused() {
      if (isF(isWindowFocused)) return !!(isWindowFocused());
      const d = getD();
      try { return isF(d?.hasFocus) ? !!(d.hasFocus()) : true; } catch { return true; }
    }

    function isVisConv(el) {
      if (!visEl(el)) return false;
      const w = typeof window !== 'undefined' ? window : G;
      if (isF(w?.getComputedStyle)) {
        try {
          const cs = w.getComputedStyle(el);
          if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
        } catch {}
      }
      if (isF(el.getBoundingClientRect)) {
        const r = el.getBoundingClientRect();
        if (r && (r.width <= 0 || r.height <= 0)) return false;
      }
      return true;
    }

    function hasVisibleHome(d) {
      if (!d) return false;
      const hs = isF(d.querySelectorAll) ? d.querySelectorAll('.agy-home') : [d.querySelector?.('.agy-home')].filter(Boolean);
      for (const h of hs) if (isVisConv(h)) return true;
      return false;
    }

    function isValidConvView(cv) {
      return !!(cv && cv.isConnected !== false && isVisConv(cv) && !cv.closest?.('.agy-home') && !cv.closest?.(SUBAGENT_SEL) && !cv.querySelector?.('.agy-home'));
    }

    function resolveConvViewTarget(target) {
      if (!target) return null;
      const cv = target.matches?.(CV_SEL) ? target : target.closest?.(CV_SEL);
      return isValidConvView(cv) ? cv : null;
    }

    function findConvAuraView() {
      const d = getD();
      if (!d || !isHR() || hasVisibleHome(d)) return null;
      if (isValidConvView(preferredView)) return preferredView;
      preferredView = null;
      const actCv = resolveConvViewTarget(d.activeElement);
      if (actCv) return actCv;
      if (convAura && isValidConvView(convAura.convView)) return convAura.convView;
      for (const cv of d.querySelectorAll(CV_SEL)) {
        if (isValidConvView(cv)) return cv;
      }
      return null;
    }

    const bindFW = (m, fn, o) => {
      try {
        if (typeof window !== 'undefined') { window[m]?.('focus', fn, o); window[m]?.('pointermove', fn, o); }
        getD()?.[m]?.('pointerenter', fn, o);
      } catch {}
    };

    function detFW(st) { if (st?.onUserReturn) { bindFW('removeEventListener', st.onUserReturn); st.onUserReturn = null; } }

    const setPh = (st, ph, t) => { st.phase = ph; st.phaseAt = t; setA(st.host, 'data-aura-phase', ph); };
    function attFW(st) {
      if (!st || st.onUserReturn) return;
      const onR = () => {
        detFW(st);
        if (!convAura || convAura !== st || !st.unfocusedHold) return;
        st.unfocusedHold = false; setPh(st, 'focus-fade', readNowMs()); wakeUp(st);
      };
      st.onUserReturn = onR;
      bindFW('addEventListener', onR, { once: true, passive: true });
    }

    function advancePhase(now = readNowMs()) {
      const a = convAura;
      if (!a || !a.host || !a.host.isConnected) return 'off';
      const sc = a.convView || null, rNow = isConvRunning(false, sc), sp = (p, t = now) => { a.phase = p; a.phaseAt = t; };
      const aNow = externalAwaiting !== null ? !!(externalAwaiting) : isAwaitingDecision(false, sc);
      const fErr = externalErrorPending || (!rNow && popErr(sc));
      if (externalErrorPending) externalErrorPending = false;

      const clrH = (r = false) => { a.unfocusedHold = a.decisionHolding = false; a.sleepReason = ''; a.wasRunning = r; };
      if (fErr) { detFW(a); clrH(); sp('error-halted'); }
      else if (aNow) { detFW(a); a.wasRunning = rNow; a.unfocusedHold = false; if (a.phase !== 'awaiting-decision') { a.decisionHolding = false; a.sleepReason = ''; sp('awaiting-decision'); } }
      else if (a.phase === 'awaiting-decision') { a.decisionHolding = false; a.sleepReason = ''; if (rNow) { a.wasRunning = true; a.runStartedAt = now; sp('start'); } else sp('decision-clear'); }
      else if (rNow && !a.wasRunning) { detFW(a); clrH(true); a.runStartedAt = now; if (a.phase !== 'start') sp('start'); }
      else if (!rNow && a.wasRunning) { a.wasRunning = false; a.sleepReason = ''; const dur = a.runStartedAt > 0 ? now - a.runStartedAt : 0; a.runStartedAt = 0; sp(dur >= LONG_TH_MS ? 'long-task-complete' : 'complete'); }

      const age = now - a.phaseAt, ap = a.phase;
      if (ap === 'start' && age >= START_MS) sp(a.wasRunning ? 'running' : 'idle');
      else if ((ap === 'complete' && age >= COMP_MS) || (ap === 'decision-clear' && age >= DEC_CLR_MS)) sp('idle', now - IDLE_MS);
      else if (ap === 'error-halted' && age >= ERR_MS) { a.pendingErrorClear = true; sp('idle', now - IDLE_MS); }
      else if ((ap === 'focus-fade' && age >= FOC_MS) || (ap === 'long-task-complete' && !a.unfocusedHold && age >= LONG_C_MS && (checkWindowFocused() || isP()))) sp('idle', now - IDLE_MS);

      if (a.host.getAttribute('data-aura-phase') !== a.phase) runGuardedMut(() => { a.host.setAttribute('data-aura-phase', a.phase); });
      return a.phase;
    }

    const stopTimers = (a) => {
      detFW(a);
      a?.abortStage?.();
      for (const k of ['timer', 'resizeTimer', 'recTimer']) if (a[k]) { clearTimeout(a[k]); a[k] = 0; }
      if (a.rafId && isF(G.cancelAnimationFrame)) { cancelAnimationFrame(a.rafId); a.rafId = 0; }
    };

    function unmount() {
      preferredView = null;
      if (!convAura) return;
      const a = convAura;
      stopTimers(a);
      a.ro?.disconnect();
      a.uW?.();
      try { a.glow?.dispose?.(); } catch {}
      a.host?.remove();
      convAura = null;
    }

    function park() {
      const a = convAura;
      if (!a) return;
      stopTimers(a);
      try { a.ro?.disconnect(); } catch {}
      a.host?.remove(); a.seatParent = a.convView = null; a.releaseBacking?.(); a.sleeping = a.parked = true;
    }

    function prime() {
      cacheEpoch += 1; cachedErrorAt = -1;
      if (isD() || !isHR()) return;
      const cv = findConvAuraView();
      if (!cv) return;
      isConvRunning(false, cv);
      if (externalAwaiting === null) isAwaitingDecision(false, cv);
    }

    function sync(preserveCache = false) {
      wD = 1;
      if (!preserveCache) { cacheEpoch += 1; cachedErrorAt = -1; }
      if (isD() || !isHR()) { unmount(); return; }
      const convView = findConvAuraView(), docRef = getD();
      const seatParent = convView ? convView.parentElement || convView : null;
      if (!convView || !seatParent || !docRef) {
        if (convAura) park();
        return;
      }

      const readSize = () => [seatParent.clientWidth || convView.clientWidth || 0, seatParent.clientHeight || convView.clientHeight || 0];
      const readPhase = () => {
        const r = isConvRunning(false, convView);
        const a = externalAwaiting !== null ? !!(externalAwaiting) : isAwaitingDecision(false, convView);
        return [r, a ? 'awaiting-decision' : r ? 'running' : 'idle'];
      };
      if (convAura) {
        const a = convAura;
        if (a.seatParent !== seatParent || a.convView !== convView || !a.host.isConnected || !a.canvas.isConnected) {
          const nowRe = readNowMs(), [runRe, phaseRe] = readPhase();
          const canDeferRelayout = !a.backingReleased && !!(a.ro) && a.width > 0 && a.height > 0 && isF(G.requestAnimationFrame) && !docRef.hidden;
          const [reW, reH] = canDeferRelayout ? [0, 0] : readSize();
          try { a.ro?.disconnect(); } catch {}
          a.seatParent = seatParent; a.convView = convView; a.parked = false;
          seatParent.insertBefore(a.host, seatParent.firstChild);
          try { a.ro?.observe(seatParent); } catch {}
          if (!canDeferRelayout) { if (reW > 0 && reH > 0 && a.applySize) a.applySize(reW, reH); else a.relayout?.(); }
          a.wasRunning = runRe; a.runStartedAt = runRe ? nowRe : 0; a.decisionHolding = a.unfocusedHold = false;
          a.sleepReason = ''; a.phase = phaseRe; a.phaseAt = phaseRe === 'idle' ? (nowRe - IDLE_MS) : nowRe;
          setA(a.host, 'data-aura-phase', phaseRe); a.wake(!canDeferRelayout);
          return;
        }
        const prevPhase = a.phase, nextPhase = advancePhase(readNowMs());
        if (!isAB() && checkWindowFocused()) wb = false;
        if (isH()) { a.releaseBacking?.(); return; }
        const act = isMS() && !isP();
        if (!a.sleeping && !act) { a.wake(true); return; }
        const nowSync = readNowMs();
        const idleSettledNow = nextPhase === 'idle' && (nowSync - a.phaseAt >= IDLE_MS);
        const longSettledNow = nextPhase === 'long-task-complete' && !a.unfocusedHold && (nowSync - a.phaseAt >= LONG_C_MS);
        const idleDrop = !a.sleeping && (idleSettledNow || longSettledNow);
        const shouldResume = act && a.sleeping && a.sleepReason !== 'settled' && a.sleepReason !== 'ambient-zero';
        if (nextPhase !== prevPhase || shouldResume || idleDrop || (!isH() && a.backingReleased)) {
          if (shouldResume && nextPhase === 'idle' && a.sleepReason === 'motion-still') a.phaseAt = nowSync;
          wakeUp(a);
        }
        return;
      }

      const initNow = readNowMs();
      const [initW, initH] = readSize();
      const [initRunning, initPhase] = readPhase();
      popErr(convView);

      const host = docRef.createElement('div');
      host.className = 'ag-cs-conv-aura-host';
      host.setAttribute('data-ag-no-i18n', '');
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('data-aura-phase', initPhase);
      for (const [k, v] of [['top', 'auto'], ['bottom', '0'], ['left', '0'], ['right', '0'], ['height', '32%']]) host.style.setProperty(k, v, 'important');

      const makeCanvas = (hidden) => {
        const cv = (getD() || docRef).createElement('canvas');
        cv.className = 'ag-cs-conv-glow';
        if (cv.style) { cv.style.imageRendering = 'auto'; if (hidden) cv.style.opacity = '0'; }
        return cv;
      };
      let glowCanvas = makeCanvas(false);
      host.appendChild(glowCanvas);
      seatParent.insertBefore(host, seatParent.firstChild);

      const N = () => {}, NOOP_GLOW = { mode: 'none', resize: N, clear: N, draw: N, drawStaticSnapshot: N, dispose: N };
      const state = {
        seatParent, convView, host, canvas: glowCanvas,
        width: -1, height: -1, dpr: 0, phase: initPhase, phaseAt: initNow,
        runStartedAt: initRunning ? initNow : 0, liftoffAt: 0,
        sleeping: false, sleepReason: '', backingReleased: false,
        decisionHolding: false, unfocusedHold: false, pendingErrorClear: false,
        onUserReturn: null, drawCount: 0, lastOptics: null, wasRunning: initRunning,
        glow: NOOP_GLOW, timer: 0, resizeTimer: 0, recTimer: 0, rafId: 0,
        ro: null, uW: null, wake: null, refreshTheme: null,
      };

      let frameWanted = false, drawnOnce = false, lastGpuDrawAt = 0, fImm = false;
      let bkRel = false, pendingW = 0, pendingH = 0, hasPendingResize = false, lastRoAt = -1;
      let gLost = false, recTries = 0, workerFailed = false, lastPerfKey = getPerfMode(), stageUp = null;

      const RESIZE_DEBOUNCE_MS = 120;
      const RESIZE_BURST_WINDOW_MS = 180;
      const isResizing = () => getHtml()?.getAttribute?.('data-ag-cs-resizing') === '1';
      const isWorkerGlow = () => state.glow?.mode === 'worker-webgl2';
      const hasCvBuf = () => {
        if (isWorkerGlow()) { const s = state.glow.getBufferSize?.(); return !!(s && s.width > 0 && s.height > 0); }
        return !!(glowCanvas && glowCanvas.width > 0 && glowCanvas.height > 0);
      };

      function swapCv() {
        const next = makeCanvas(false);
        if (glowCanvas?.replaceWith) glowCanvas.replaceWith(next);
        else if (glowCanvas?.parentNode?.replaceChild) glowCanvas.parentNode.replaceChild(next, glowCanvas);
        else { glowCanvas?.remove?.(); host.appendChild(next); }
        glowCanvas = state.canvas = next;
        return next;
      }

      function onLost(e) {
        e?.preventDefault?.();
        if (isD() || convAura !== state) return;
        gLost = true;
        if (glowCanvas?.style) glowCanvas.style.display = 'none';
        if (recTries >= 3 || state.recTimer) return;
        const run = () => { state.recTimer = 0; recoverLost(); };
        const tid = isF(G.setTimeout) ? setTimeout(run, 32) : 0;
        if (tid) state.recTimer = tid; else run();
      }

      const okBuf = () => state.width > 0 && state.height > 0 && hasCvBuf();
      const cDpr = (pm = getPerfMode()) => {
        if (!isF(rippleCore?.resolveHorizonDpr)) return isPerf(pm) ? CONV_PERF_GLOW_SCALE : pm === 'quality' ? 1 : .75;
        const raw = (typeof window !== 'undefined' && +window.devicePixelRatio) || 1;
        if (isPerf(pm)) return mx(.5, +(rippleCore.resolveHorizonDpr(raw, .72, getD()) * CONV_PERF_GLOW_SCALE).toFixed(3));
        if (pm === 'quality') return rippleCore.resolveHorizonDpr(raw, .9, getD());
        return mx(.75, rippleCore.resolveHorizonDpr(raw, .75, getD()));
      };
      const resyncGlow = () => { if (state.width > 0 && state.height > 0) { resizeGlow(state.width, state.height, state.dpr || cDpr()); wake(true); } };

      function clearStage(tok, dropGlow) {
        if (!tok) return;
        if (stageUp === tok) stageUp = null;
        if (tok.raf && isF(G.cancelAnimationFrame)) { cancelAnimationFrame(tok.raf); tok.raf = 0; }
        if (tok.tm) { clearTimeout(tok.tm); tok.tm = 0; }
        if (dropGlow) { try { tok.glow?.dispose?.(true); } catch {} try { tok.cv?.remove?.(); } catch {} }
      }
      const abortStage = () => clearStage(stageUp, true);
      state.abortStage = abortStage;

      function sizeGlowTarget(targetGlow, targetCv, w, h, dpr) {
        const sc = dpr < 0.5 ? dpr * 2 : 1;
        try { targetGlow?.resize?.(sc < 1 ? mx(1, rd(w * sc)) : w, sc < 1 ? mx(1, rd(h * sc)) : h, dpr < 0.5 ? 0.5 : dpr); } catch {}
        if (targetGlow?.mode !== 'worker-webgl2' && targetCv && (!targetCv.width || !targetCv.height)) {
          targetCv.width = mx(1, rd(w * dpr));
          targetCv.height = mx(1, rd(h * dpr));
        }
      }

      const onWorkerFail = () => {
        workerFailed = true;
        if (isD() || convAura !== state) return;
        try { state.glow?.dispose?.(); } catch {}
        mountGlow(0, 1); resyncGlow();
      };
      const baseManagedCfg = () => ({ rippleCore, doc: getD() || docRef, antialias: false, onContextLost: onLost });

      function upgradeToWorker() {
        if (isD() || convAura !== state || workerFailed || state.glow?.mode !== 'webgl2' || stageUp) return;
        const wm = rw();
        if (!wm?.mountManagedGlow) return;
        const amb = resolveAmbient(), wp = wpA();
        if (isH() || bkRel || state.width <= 0 || state.height <= 0 || amb <= 0 || wp.o) { mountGlow(0, 1); resyncGlow(); return; }
        const nextCv = makeCanvas(true);
        host.appendChild(nextCv);
        const stW = state.width, stH = state.height, stDpr = state.dpr || cDpr();
        const tok = { cv: nextCv, glow: null, raf: 0, tm: 0, committed: false };
        stageUp = tok;
        const commitStage = () => {
          if (tok.committed) return;
          if (stageUp !== tok || isD() || convAura !== state) return clearStage(tok, true);
          tok.committed = true; clearStage(tok, false);
          const oldGlow = state.glow, oldCv = glowCanvas;
          if (nextCv.style) nextCv.style.opacity = '';
          glowCanvas = state.canvas = nextCv; state.glow = tok.glow; gLost = false; drawnOnce = true;
          try { oldGlow?.dispose?.(true); } catch {}
          if (oldCv && oldCv !== nextCv) try { oldCv.remove?.(); } catch {}
          if (state.width !== stW || state.height !== stH || state.dpr !== stDpr) { resizeGlow(state.width, state.height, state.dpr || cDpr()); wake(true); }
          else if (state.sleeping) state.glow?.setPaused?.(true);
        };
        const ng = wm.mountManagedGlow({
          ...baseManagedCfg(), getCanvas: () => nextCv, swapCanvas: () => nextCv,
          prefer2D: false, allowWorker: true, onFirstFrame: commitStage,
          onFallbackDone: () => {
            if (stageUp === tok && !tok.committed) { workerFailed = true; return abortStage(); }
            if (state.glow === tok.glow) onWorkerFail();
          },
        });
        tok.glow = ng;
        if (!ng || ng.mode !== 'worker-webgl2') return clearStage(tok, true);
        sizeGlowTarget(ng, nextCv, stW, stH, stDpr);
        const nowUp = readNowMs(), dark = isDarkTheme(), sp = resolveSpectrum(), da = ga('data-ag-cs-dark-aura') || 'subtle';
        const curOpt = state.lastOptics || computeConvAuraOptics(state.phase, state.phaseAt, nowUp, dark, state.wasRunning, OPTICS_BUF, da);
        drawG(ng, nowUp, dark, true, curOpt, wp.l ? amb * wp.s : amb, wp.m ? 'mono' : sp, wp);
        if (!tok.committed && stageUp === tok) {
          if (!isF(ng.getStats)) {
            if (isF(G.requestAnimationFrame)) tok.raf = requestAnimationFrame(() => { tok.raf = 0; commitStage(); });
            else commitStage();
          } else if (isF(G.setTimeout)) tok.tm = setTimeout(() => { if (stageUp === tok && !tok.committed) abortStage(); }, 1500);
        }
      }

      function mountGlow(p2d, sw) {
        abortStage();
        if (sw) { try { state.glow?.dispose?.(true); } catch {} swapCv(); }
        const wm = rw();
        let g = null;
        if (wm?.mountManagedGlow) {
          g = wm.mountManagedGlow({
            ...baseManagedCfg(), getCanvas: () => glowCanvas, swapCanvas: swapCv,
            prefer2D: !!p2d, allowWorker: !workerFailed, onFallbackDone: onWorkerFail, onUpgradeReady: upgradeToWorker,
          });
        } else {
          const mk = (u) => {
            if (!rippleCore?.mountBrandHorizonGlow) return NOOP_GLOW;
            if (!u) { glowCanvas.addEventListener?.('webglcontextlost', onLost); return rippleCore.mountBrandHorizonGlow(glowCanvas, { width: 0, height: 0 }); }
            return rippleCore.mountBrandHorizonGlow(glowCanvas, { prefer2D: true, antialias: false, width: 0, height: 0, onContextLost: onLost });
          };
          g = mk(p2d);
          if (rippleCore?.mountBrandHorizonGlow && g?.mode === 'none' && !p2d && !isPerf()) { try { g.dispose?.(true); } catch {} swapCv(); g = mk(1); }
        }
        state.glow = g; gLost = false;
        if (glowCanvas?.style) glowCanvas.style.display = (!rippleCore?.mountBrandHorizonGlow || g?.mode !== 'none') ? '' : 'none';
      }

      function recoverLost() {
        if (isD() || convAura !== state || !gLost) return;
        if (isH()) return relB();
        gLost = false;
        const p2d = ++recTries >= 2;
        mountGlow(p2d, 1);
        if (state.width > 0 && state.height > 0 && state.glow?.mode !== 'none') {
          resizeGlow(state.width, state.height, state.dpr || cDpr());
        }
        drawnOnce = false;
        state.glow?.invalidate?.();
        wake(true);
      }

      mountGlow(0, 0);

      const clrT = (k) => { if (state[k]) { clearTimeout(state[k]); state[k] = 0; } };
      const clrRaf = () => { if (state.rafId && isF(G.cancelAnimationFrame)) { cancelAnimationFrame(state.rafId); state.rafId = 0; } };
      const clrPend = () => { hasPendingResize = false; pendingW = pendingH = 0; };

      function flushPendingResize() {
        state.resizeTimer = 0;
        if (isD() || convAura !== state) return;
        if (isH()) { clrPend(); return relB(); }
        if (isResizing()) { state.resizeTimer = setTimeout(flushPendingResize, RESIZE_DEBOUNCE_MS); return; }
        if (!hasPendingResize) return;
        const tw = pendingW, th = pendingH;
        clrPend();
        const prevW = state.width, prevH = state.height;
        if (tw > 0 && th > 0) applySize(tw, th);
        else layout(true);
        if (state.width !== prevW || state.height !== prevH) wake(true);
      }

      function relB(reason = 'hidden') {
        abortStage();
        clrT('resizeTimer');
        clrPend();
        slp(reason);
        if (bkRel && !hasCvBuf()) return;
        try { state.glow?.releaseBackingStore?.(); } catch {}
        if (!isWorkerGlow()) glowCanvas.width = glowCanvas.height = 0;
        bkRel = state.backingReleased = true;
        drawnOnce = false;
      }

      function resizeGlow(w, h, dpr) {
        if (w <= 0 || h <= 0) return;
        if (gLost || state.glow?.isContextLost?.()) mountGlow(recTries >= 2, 1);
        sizeGlowTarget(state.glow, glowCanvas, w, h, dpr);
      }

      function applySize(w, parentH) {
        if (isH()) return relB();
        const h = parentH > 0 ? mx(1, rd(parentH * CONV_AURA_HEIGHT_RATIO)) : 0;
        const pm = getPerfMode(), pmChg = pm !== lastPerfKey, dpr = cDpr(pm);
        lastPerfKey = pm;
        if (pmChg && rippleCore?.mountBrandHorizonGlow && (isPerf(pm) ? state.glow?.mode === '2d' : state.glow?.mode === 'none')) { mountGlow(0, 1); drawnOnce = false; }
        const need = bkRel || (w > 0 && h > 0 && !hasCvBuf());
        if (!need && w === state.width && h === state.height && dpr === state.dpr) return;
        state.width = w; state.height = h; state.dpr = dpr;
        bkRel = state.backingReleased = drawnOnce = false;
        resizeGlow(w, h, dpr);
      }

      function layout(forceRead = false) {
        if (isH()) return relB();
        const pmChanged = getPerfMode() !== lastPerfKey;
        if (!forceRead && !pmChanged && !bkRel && state.ro && state.width > 0 && state.height > 0) return;
        const sp = state.seatParent || seatParent, cv = state.convView || convView;
        const w = sp?.clientWidth || cv?.clientWidth || 0, parentH = sp?.clientHeight || cv?.clientHeight || 0;
        if (w > 0 && parentH > 0) applySize(w, parentH);
        else if (bkRel && state.width > 0 && state.height > 0) {
          bkRel = state.backingReleased = drawnOnce = false;
          resizeGlow(state.width, state.height, state.dpr || cDpr());
        } else if (!bkRel) applySize(w, parentH);
      }

      function enterAuraSleep(reason = 'settled') {
        clrT('timer'); clrRaf(); frameWanted = false;
        state.sleeping = true; state.sleepReason = reason;
        state.glow?.setPaused?.(true);
        setA(host, 'data-aura-sleep', '1');
      }
      const slp = enterAuraSleep;

      function drawNow(now) {
        state.rafId = 0;
        frameWanted = false;
        if (isD() || convAura !== state) return;
        if (isH()) { relB(); return; }
        if (rippleCore?.mountBrandHorizonGlow && state.glow?.mode === 'none') { slp('settled'); return; }

        const ambient = resolveAmbient(), w = wpA();
        if (ambient <= 0 || w.o) {
          if (hasCvBuf()) { try { state.glow?.clear?.(); } catch {} }
          state.lastOptics = fillOptics(OPTICS_BUF, 0, 0.08, 0, 0, 0, 'none', 0);
          if (w.o) relB('wp-off');
          else slp('ambient-zero');
          return;
        }

        const flow = isMS() && !isP();
        const lEl = state.liftoffAt > 0 ? now - state.liftoffAt : -1, inLift = flow && lEl >= 0 && lEl < LIFT_MS;
        if (state.liftoffAt > 0 && !inLift) state.liftoffAt = 0;
        const pBefore = state.phase, sc0 = state.convView || getD(), rRec = sc0 && runCache.get(sc0), dRec = sc0 && decCache.get(sc0);
        const hitT = (r) => !!(r && r.ep === cacheEpoch && r.at >= 0 && ab(now - r.at) < 200);
        const cacheHitRun = !!(pBefore === 'running' && !inLift && !fImm && !externalAwaiting && !externalErrorPending && hitT(rRec) && rRec.val && hitT(dRec) && !dRec.val && cachedErrorAt >= 0 && ab(now - cachedErrorAt) < 200);
        const phase = cacheHitRun ? 'running' : advancePhase(now), pChg = phase !== pBefore;
        const dark = isDarkTheme(), spectrum = resolveSpectrum(), da = ga('data-ag-cs-dark-aura') || 'subtle';
        const pal = String(ga('data-ag-cs-palette') || '').toLowerCase(), spDef = !spectrum || spectrum === 'follow' || spectrum === 'default';
        const isWarmD = dark && (spectrum === 'warm' || spectrum === 'claude' || (spDef && (pal === 'warm' || pal === 'claude')));
        const wS = isWarmD ? .9 : 1, wR = isWarmD ? .93 : 1;
        let opt = computeConvAuraOptics(phase, state.phaseAt, now, dark, state.wasRunning, OPTICS_BUF, da);
        if (ga('data-ag-cs-conv-ripple') === '1' && phase === 'idle' && !inLift && opt.semantic === 'none') {
          if (hasCvBuf()) { try { state.glow?.clear?.(); } catch {} }
          state.lastOptics = fillOptics(OPTICS_BUF, 0, scaleConvReach(.16), 0, 0, 0, 'none', 0);
          return slp('yielded');
        }
        if (isWarmD && opt.semantic === 'none') { opt.strength *= wS; opt.reach = clR(opt.reach * wR); }
        if (inLift) {
          const p = clamp01(lEl / LIFT_MS, 0), dt = gDa(dark, da) || DA_FL;
          if (dark) {
            const lc = p * p * (3 - 2 * p), eo = 1 - pw(1 - p, 2.35), bl = pw(sm01(.08, .96, p), 1.48);
            const fw = sn(p * PI) * (1 - .25 * p) * sm01(.02, .28, p), tStr = dt[1] * wS, tR = dt[6] * wR, s0 = mn(.11, tStr * .16), r0 = .086 * wR;
            opt = fillOptics(OPTICS_BUF, s0 + (tStr - s0) * (.42 * lc + .58 * eo) + .045 * fw, scaleConvReach(r0 + (tR - r0) * (.35 * lc + .65 * eo) + .018 * fw), .02 + (dt[4] - .02) * bl, fx(.12 * fw), .78 + .52 * eo, 'none', 16);
          } else {
            const ease = 1 - pw(1 - p, 2.25);
            opt = fillOptics(OPTICS_BUF, .78 + (dt[1] - .78) * ease, scaleConvReach(.28 + (dt[6] - .28) * ease), .45 + (dt[4] - .45) * ease, .28 * (1 - ease), 1.55 - .1 * ease, 'none', 16);
          }
        }
        const pEl = now - state.phaseAt;
        const gM = state.glow?.mode, isGpu = gM === 'webgl2' || gM === 'worker-webgl2';
        const sGpu = isGpu && isF(getMinFrameGapMs), rawPG = rw()?.getPerfMinGapMs?.(getD() || docRef) || 0;
        const pGap = mx(getPerfMode() === 'quality' ? 8.3 : 0, rawPG > 0 ? rawPG * 0.88 : (isPerf() ? 14.5 : 0)), minG = sGpu ? mx(pGap, Number(getMinFrameGapMs()) || 0) : pGap;
        const preSl = !inLift && (phase === 'idle' || phase === 'awaiting-decision' || phase === 'long-task-complete');
        const sAct = sGpu && !preSl, sPre = preSl, burst = inLift || phase === 'start';
        const sMs = sPre ? mx(33, minG) : sAct ? mx(16, minG) : (phase === 'idle' ? mx(160, opt.frameMs || 160) : opt.frameMs || 32);
        const bGap = mx(minG, inLift ? 16 : 20);
        const effG = sPre ? mx(31, sMs - 2) : sAct ? mx(14.5, minG) : burst ? bGap : mx(minG, mx(0, sMs - 2));

        const stDec = flow && phase === 'awaiting-decision' && pEl >= DEC_MS;
        const stErr = !!(state.pendingErrorClear) || (phase === 'error-halted' && pEl >= ERR_MS);
        const stLng = flow && phase === 'long-task-complete' && pEl >= LONG_C_MS;
        const stIdl = flow && phase === 'idle' && !inLift && pEl >= IDLE_MS;
        const byp = fImm || pChg || !drawnOnce || stDec || stErr || stLng || stIdl;
        fImm = false;
        if (!byp && flow && effG > 0 && lastGpuDrawAt > 0 && now - lastGpuDrawAt < effG) {
          if (!okBuf()) return slp('no-backing');
          if (sAct) return wake(false);
          clearTimeout(state.timer); state.timer = setTimeout(() => wake(false), mx(4, M.ceil(effG - (now - lastGpuDrawAt))));
          return;
        }
        lastGpuDrawAt = now; layout();
        const hasBuf = okBuf(), effAmb = w.l ? ambient * w.s : ambient, effSp = w.m ? 'mono' : spectrum;
        const paint = (o, st) => { if (!hasBuf) return; if (st) state.glow?.invalidate?.(); drawG(state.glow, now, dark, st, o, effAmb, effSp, w); state.drawCount += 1; drawnOnce = true; };
        if (stErr) {
          state.pendingErrorClear = false; if (hasCvBuf()) try { state.glow?.clear?.(); } catch {}
          setPh(state, 'idle', now - IDLE_MS);
          opt.strength = opt.surge = opt.speed = 0; state.lastOptics = opt;
          return enterAuraSleep();
        }
        const hold = (l, r, p, m, f) => { const o = fillOptics(OPTICS_BUF, l, scaleConvReach(r), p, 0, 0, m, 0); state.lastOptics = o; state[f] = true; paint(o, true); };
        if (stDec) { hold(dark ? .22 : .42, .18, .3, 'awaiting-decision', 'decisionHolding'); return slp(); }
        if (stLng) {
          if (!checkWindowFocused() && !isP()) { hold(dark ? .16 : .3, .17, .24, 'long-task-complete', 'unfocusedHold'); attFW(state); return slp('settled'); }
          setPh(state, 'idle', now - IDLE_MS);
          const iO = computeConvAuraOptics('idle', state.phaseAt, now, dark, false, OPTICS_BUF, da);
          state.lastOptics = iO; paint(iO, true); return slp('settled');
        }
        if (!hasBuf) { state.lastOptics = opt; return slp('no-backing'); }
        const still = !flow || stIdl;
        state.lastOptics = opt; paint(opt, still);
        if (isD() || !flow || stIdl) { slp(!flow ? (isP() ? 'hidden' : 'motion-still') : 'settled'); return; }
        state.sleeping = false; state.sleepReason = '';
        if (host.hasAttribute('data-aura-sleep')) host.removeAttribute('data-aura-sleep');
        const PD = { start: START_MS, complete: COMP_MS, 'awaiting-decision': DEC_MS, 'error-halted': ERR_MS, 'long-task-complete': LONG_C_MS, idle: IDLE_MS };
        let nextD = burst ? bGap : sMs;
        if (inLift) nextD = mn(nextD, mx(8, LIFT_MS - lEl + 4));
        else if (PD[phase]) nextD = mn(nextD, mx(phase === 'idle' ? 20 : 16, PD[phase] - pEl + 4));
        clearTimeout(state.timer);
        if (sAct) { wake(false); return; }
        state.timer = setTimeout(() => wake(false), nextD);
      }

      const drawImm = () => { fImm = true; drawNow(readNowMs()); };
      function wake(immediate = false) {
        clrT('timer');
        if (isD() || convAura !== state) return;
        if (isH()) return relB();
        if (bkRel) layout(true);
        if (isP()) {
          if (!drawnOnce && hasCvBuf()) drawImm();
          return slp('hidden');
        }
        if (!immediate && state.width >= 0 && !okBuf()) { layout(true); if (!okBuf()) return slp('no-backing'); }
        if (immediate) { clrRaf(); frameWanted = false; return drawImm(); }
        if (frameWanted) return;
        frameWanted = true;
        if (isF(G.requestAnimationFrame)) state.rafId = requestAnimationFrame(drawNow);
        else drawNow(readNowMs());
      }

      state.wake = wake;
      state.releaseBacking = relB;
      state.relayout = () => { if (!bkRel) state.width = state.height = -1; drawnOnce = false; layout(true); };
      state.refreshTheme = () => {
        wD = 1;
        state.glow?.invalidate?.();
        if (isH()) return relB();
        if (bkRel) layout(true);
        if (hasCvBuf() || state.decisionHolding || state.unfocusedHold || state.sleepReason === 'wp-off' || state.sleepReason === 'settled') drawImm();
        else wakeUp(state);
      };
      const onVis = () => {
        if (isH()) return relB();
        const r = bkRel, pChg = getPerfMode() !== lastPerfKey;
        if (r || pChg) { layout(true); state.glow?.invalidate?.(); }
        if (!isP()) {
          if (r || pChg || state.sleepReason === 'hidden') {
            if (state.phase === 'idle' && readNowMs() - state.phaseAt >= IDLE_MS) drawImm();
            else wakeUp(state);
          }
        }
        else { if (r && !drawnOnce && hasCvBuf()) drawImm(); slp('hidden'); }
      };
      const onBlur = () => { wb = true; slp('hidden'); };
      const onFocus = () => { wb = false; onVis(); };
      const onPaneAct = (ev) => {
        if (isD()) return;
        const cv = resolveConvViewTarget(ev?.target);
        if (cv && cv !== preferredView) { preferredView = cv; if (convAura && convAura.convView !== cv) sync(false); }
      };
      const capOpt = { capture: true, passive: true };
      docRef.addEventListener('visibilitychange', onVis);
      if (!extPane) {
        docRef.addEventListener('focusin', onPaneAct, capOpt);
        docRef.addEventListener('pointerdown', onPaneAct, capOpt);
      }
      const wRef = typeof window !== 'undefined' ? window : null;
      const onWp = () => {
        if (isD() || convAura !== state) return;
        const pK = wC.k, pO = wC.o; wD = 1;
        const nw = wpA();
        if (nw.k !== pK || nw.o !== pO) state.refreshTheme();
      };
      wRef?.addEventListener?.('blur', onBlur);
      wRef?.addEventListener?.('focus', onFocus);
      wRef?.addEventListener?.('ag-prism-wp-vars-updated', onWp);
      let bMo = null, unBus = null;
      const dBus = wRef && (wRef.__agDomBus || wRef.__agPrismDomBus), aF = [WB, PP_OPEN, PM_A, MO_A, ...WA];
      const onAttr = (rs) => { const pO = wC.o, pL = wC.l, pR = wC.r, pA = wC.a; wD = 1; if (!isAB() && checkWindowFocused()) wb = false; const w = wpA(); if (w.o !== pO || w.l !== pL || w.r !== pR || w.a !== pA || rs?.some?.((r) => WA.includes(r?.attributeName))) state.refreshTheme(); else onVis(); };
      if (dBus?.subscribe) {
        try { unBus = dBus.subscribe('conv-aura-root', onAttr, { priority: 'high', attributes: true, attributeFilter: aF, filter: (m) => m?.type === 'attributes' && m.target === getHtml() && aF.includes(m.attributeName), observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: aF } }); } catch { unBus = null; }
      }
      if (!unBus && isF(G.MutationObserver) && getHtml()) {
        try { bMo = new MutationObserver(onAttr); bMo.observe(getHtml(), { attributes: true, attributeFilter: aF }); } catch {}
      }
      state.uW = () => {
        const d = getD();
        if (d) {
          d.removeEventListener('visibilitychange', onVis);
          if (!extPane) { d.removeEventListener('focusin', onPaneAct, capOpt); d.removeEventListener('pointerdown', onPaneAct, capOpt); }
        }
        wRef?.removeEventListener?.('blur', onBlur); wRef?.removeEventListener?.('focus', onFocus);
        wRef?.removeEventListener?.('ag-prism-wp-vars-updated', onWp);
        unBus?.(); bMo?.disconnect();
      };
      if (isF(G.ResizeObserver)) {
        state.ro = new ResizeObserver((entries) => {
          if (isH()) return relB();
          const e0 = entries?.[0], bs = e0?.borderBoxSize, bb = Array.isArray(bs) ? bs[0] : bs, cr = e0?.contentRect;
          const rw = bb?.inlineSize > 0 ? bb.inlineSize : (cr?.width || 0), rh = bb?.blockSize > 0 ? bb.blockSize : (cr?.height || 0);
          const hasCr = rw > 0 && rh > 0, nextW = hasCr ? rd(rw) : 0, nextH = hasCr ? rd(rh) : 0, now = readNowMs();
          const defer = !bkRel && state.width > 0 && state.height > 0 && hasCvBuf() && (isResizing() || hasPendingResize || (lastRoAt >= 0 && now - lastRoAt <= RESIZE_BURST_WINDOW_MS));
          lastRoAt = now;
          if (defer) {
            hasPendingResize = true; pendingW = hasCr ? nextW : 0; pendingH = hasCr ? nextH : 0;
            clrT('resizeTimer'); state.resizeTimer = setTimeout(flushPendingResize, RESIZE_DEBOUNCE_MS);
            return;
          }
          clrT('resizeTimer'); clrPend();
          const prevW = state.width, prevH = state.height;
          if (hasCr) applySize(nextW, nextH); else layout(true);
          if (state.width !== prevW || state.height !== prevH) wake(true);
        });
        state.ro.observe(seatParent);
      }

      state.applySize = applySize;
      convAura = state;
      if (initW > 0 && initH > 0) applySize(initW, initH);
      else layout(true);
      wake(true);
    }

    function setActiveView(target = null) {
      const next = target ? resolveConvViewTarget(target) : null;
      preferredView = next;
      if (convAura && next && convAura.convView !== next) sync(false);
      return convAura?.convView || preferredView || null;
    }

    function getActiveView() {
      return convAura?.convView || (isValidConvView(preferredView) ? preferredView : null);
    }

    const prepT = (t) => {
      if (t) { const cv = resolveConvViewTarget(t); if (cv) preferredView = cv; }
      if (!convAura || (preferredView && convAura.convView !== preferredView)) sync();
    };

    const wakeUp = (a = convAura) => { if (a) { a.sleepReason = ''; a.wake(true); } };
    function triggerStart(target = null) {
      if (isD() || !isHR()) return;
      prepT(target);
      if (!convAura) return;
      const now = readNowMs();
      detFW(convAura);
      convAura.decisionHolding = convAura.unfocusedHold = false;
      if (!convAura.runStartedAt) convAura.runStartedAt = now;
      if (convAura.phase !== 'start' || now - convAura.phaseAt > 240) setPh(convAura, 'start', now);
      wakeUp();
    }

    function triggerLiftoffEbb(now = readNowMs(), target = null) {
      prepT(target);
      if (convAura) { convAura.liftoffAt = now; wakeUp(); }
    }

    function setAmbientIntensity(val) {
      overrideAmbient = val == null ? null : clamp01(val, 1);
      wakeUp();
    }

    function setSpectrumMode(mode) {
      overrideSpectrum = mode == null ? null : String(mode);
      convAura?.refreshTheme?.();
    }

    function setSemanticState(patch = {}) {
      if (!patch || typeof patch !== 'object') return;
      if ('awaitingDecision' in patch) externalAwaiting = patch.awaitingDecision === null ? null : !!(patch.awaitingDecision);
      if (patch.hasError === true) externalErrorPending = true;
      if (convAura) {
        const prev = convAura.phase, next = advancePhase(readNowMs());
        if (next !== prev || externalErrorPending) wakeUp();
      }
    }

    function triggerErrorHalted(now = readNowMs()) {
      externalErrorPending = true;
      if (!convAura) sync();
      if (convAura) { advancePhase(now); convAura.wake(true); }
    }

    function triggerLongTaskComplete(now = readNowMs()) {
      if (!convAura) sync();
      if (convAura) {
        detFW(convAura);
        convAura.wasRunning = convAura.decisionHolding = convAura.unfocusedHold = false;
        convAura.runStartedAt = 0;
        setPh(convAura, 'long-task-complete', now);
        wakeUp();
      }
    }

    return {
      prime, sync, unmount, setActiveView, getActiveView, triggerStart, triggerLiftoffEbb,
      advancePhase, setAmbientIntensity, setSpectrumMode, setSemanticState,
      triggerErrorHalted, triggerLongTaskComplete,
      refreshTheme: () => convAura?.refreshTheme?.(),
      wake: (im = false) => convAura?.wake?.(im),
      getInstance: () => convAura,
    };
  }

  G.__agPrismConvAura = {
    CONV_AURA_HEIGHT_RATIO, CONV_AURA_IDLE_SLEEP_MS: IDLE_MS, CONV_AURA_DECISION_BREATH_MS: DEC_MS,
    CONV_AURA_ERROR_MS: ERR_MS, CONV_AURA_LONG_TASK_THRESHOLD_MS: LONG_TH_MS, CONV_AURA_LONG_COMPLETE_MS: LONG_C_MS,
    CONV_AURA_LIFT_MS: LIFT_MS,
    isConvRunning, isAwaitingDecision, computeConvAuraOptics, createConvAuraController,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
