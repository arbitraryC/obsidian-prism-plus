// Ch1 Holiday Snow Enhancer (Antigravity 2.38.0): instance gBR cache, targeted snow rAF throttle & 0.9s shed FX
(function (G) {
  'use strict';
  const fn = (v) => typeof v === 'function';
  const isSnowRafCallback = (cb, c) => {
    let v = fn(cb) ? c?.get(cb) : false;
    if (v !== undefined) return v;
    try { const s = '' + cb; v = s.includes('hasActivePuffs') && s.includes('stepAndDraw'); } catch { v = false; }
    return c?.set(cb, v), v;
  };
  function mountHolidaySnowEnhancer(o = {}) {
    const W = o.root || window, D = o.doc || W.document, h = D.documentElement, R = Math.random, cT = W.clearTimeout || clearTimeout;
    const sn = new Map(), cc = new WeakMap(), sl = new Map();
    let dead, ep = 0, gOn, oR, oC, sq = 1e8, cv, sR, lS = 0;
    const susp = () => D.hidden || h?.getAttribute?.('data-ag-cs-motion') === 'off' || h?.getAttribute?.('data-ag-cs-perf-mode') === 'performance';
    const inv = () => { ep++; }, rF = (f) => oR.call(W, f), cF = (k) => oC.call(W, k);
    const run = (k, s) => { s.h = 0; s.r = rF((t) => { sl.delete(k); s.c(t); }); };
    function wR(cb) {
      if (!isSnowRafCallback(cb, cc)) return rF(cb);
      const k = ++sq, s = { c: cb, h: +!!susp() };
      sl.set(k, s);
      if (!s.h) s.t = (W.setTimeout || setTimeout)(() => { if (sl.has(k)) susp() ? (s.h = 1) : run(k, s); }, 34);
      return k;
    }
    function wC(k) {
      const s = sl.get(k);
      if (!s) return cF(k);
      sl.delete(k); cT(s.t); s.r && cF(s.r);
    }
    const guard = (on) => {
      if (on === gOn) return;
      gOn = on;
      for (const t of ['scroll', 'resize']) W[on ? 'addEventListener' : 'removeEventListener']?.(t, inv, { capture: true, passive: true });
      if (on) {
        if (fn(W.requestAnimationFrame) && fn(W.cancelAnimationFrame)) { oR = W.requestAnimationFrame; oC = W.cancelAnimationFrame; W.requestAnimationFrame = wR; W.cancelAnimationFrame = wC; }
      } else if (oR) {
        W.requestAnimationFrame === wR && (W.requestAnimationFrame = oR);
        W.cancelAnimationFrame === wC && (W.cancelAnimationFrame = oC);
        sl.forEach((s) => { cT(s.t); !s.r && rF(s.c); });
        sl.clear(); oR = oC = 0;
      }
    };
    const unwrap = (el, r) => { r.o?.disconnect(); r.w ? (el.getBoundingClientRect = r.f) : delete el.getBoundingClientRect; sn.delete(el); };
    const syncOverlays = () => {
      const nl = !dead && D.querySelectorAll?.('[data-testid="holiday-snow-overlay"]');
      if (!nl) return;
      const cur = new Set(nl);
      for (const [el, r] of sn) if (!cur.has(el) || el.isConnected === false) unwrap(el, r);
      for (const el of cur) {
        const g = el.getBoundingClientRect;
        if (sn.has(el) || !fn(g)) continue;
        const r = { f: g, w: Object.hasOwn(el, 'getBoundingClientRect') };
        el.getBoundingClientRect = function () { return r.b && r.e === ep ? r.b : ((r.e = ep), (r.b = r.f.call(this))); };
        if (fn(W.ResizeObserver)) (r.o = new W.ResizeObserver(inv)).observe(el);
        sn.set(el, r);
      }
      guard(sn.size > 0);
    };
    const clr = () => { sR && (cF(sR), sR = 0); cv && (cv.remove(), cv = 0); };
    const triggerShed = (sc) => {
      const now = (W.performance || Date).now();
      if (dead || susp() || now - lS < 350 || !sn.size || !oR) return false;
      let el;
      for (const e of sn.keys()) if ((el = e), e.parentElement?.contains?.(sc)) break;
      const sh = el.parentElement, w = sh ? el.getBoundingClientRect().width | 0 : 0, c = w >= 80 ? D.createElement('canvas') : 0, x = c?.getContext?.('2d');
      if (!x) return false;
      lS = now; clr();
      c.className = 'ag-cs-snow-shed-cv'; c.width = w; c.height = 96; x.fillStyle = '#b8d4fa';
      sh.appendChild(c); cv = c;
      const ps = [];
      for (let i = 36; i--; ) ps.push([R() * w, (R() - 0.5) * 44, R() * 28 - 8, 0.9 + R() * 1.4, 0.6 + R() * 0.32]);
      let st = 0, step = (ts) => {
        sR = 0;
        const t = (ts - (st ||= ts)) / 1e3;
        if (dead || susp() || t >= 0.92) return clr();
        x.clearRect(0, 0, w, 96);
        for (const p of ps) if (t < p[4]) { const f = 1 - t / p[4]; x.globalAlpha = f * f; x.beginPath(); x.arc(p[0] + p[1] * t, p[2] * t + 125 * t * t, p[3], 0, 6.3); x.fill(); }
        sR = rF(step);
      };
      sR = rF(step);
      return true;
    };
    const syncState = () => !dead && (susp() ? clr() : oR && sl.forEach((s, k) => s.h && run(k, s)));
    syncOverlays();
    return {
      syncState, syncOverlays, invalidateRects: inv, triggerShed,
      getStatus: () => { let n = 0; sl.forEach((s) => (n += s.h)); return { status: dead ? 'destroyed' : 'active', wrappedOverlays: sn.size, rafGuarded: !!oR, heldSlots: n, shedActive: !!cv }; },
      destroy: () => { if (!dead) { dead = 1; clr(); sn.forEach((r, e) => unwrap(e, r)); guard(0); } },
    };
  }
  const api = { isSnowRafCallback, mountHolidaySnowEnhancer };
  typeof module < 'u' && (module.exports = api);
  G.__agPrismSnowEnhancerFactory = api;
})(globalThis);
