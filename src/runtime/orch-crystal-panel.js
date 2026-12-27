// Ch14 Orchestrator Crystal Bar Panel Controller (offloaded from Ch1 model-glyph-crystal.js alongside crystal-prism-core.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;

  const createOrchCrystalPanelController = ({
    crystalPrismCore, getCrystalPrismCore, isDestroyed, isZh, isDarkTheme,
    motionReduced, getMinFrameGapMs, canMountRealCanvas, getLastPointerPos, setAttrIfChanged, getCfg,
    readButtonLabelWithoutGlyph, stripTranslatedEffortSuffix, syncModelMenuAttrs, clearPanelRowGlyphs,
  }) => {
    const resolveCrystalPrismCore = () =>
      (typeof getCrystalPrismCore === 'function' ? getCrystalPrismCore() : null) || crystalPrismCore || null;
    const resolveSparkEffort = () => G.__agPrismSparkEffort || null;
    const PRISM_ORCH_ICON =
      '<svg class="dk-orch-svg ico-prism" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M1.2 8H4.6"/><path d="M7.6 4.4L10.6 8L7.6 11.6L4.6 8Z"/>' +
      '<path class="ray ray-1" d="M11.6 4.8H14.8"/><path class="ray ray-2" d="M11.9 8H14.8"/><path class="ray ray-3" d="M11.6 11.2H14.8"/></svg>';
    const readActiveOrchModelName = (panel) => {
      try {
        const apiState = G.AntigravityCodexEffortSlider?.getOrchestratorState?.();
        const apiModel = apiState?.modelName || apiState?.activeModelName;
        if (apiModel) return String(apiModel).trim();
        const sub = qs(panel || docOf(), '[data-testid="model-selector-orchestrator-model"], [data-testid="model-selector-trigger"]');
        const txt = String(sub?.textContent || '').trim();
        if (txt) return txt;
      } catch {}
      return 'claude opus';
    };
    const mountStarOrbitOrchBar = (cv, { reduceMotion: initRm, getState, panel, button }) => {
      const spark = resolveSparkEffort();
      if (!spark || typeof spark.paintStarOrbitOrchestrator !== 'function' || !canMountRealCanvas(cv)) return null;
      const ctx = cv.getContext('2d', { alpha: true });
      if (!ctx) return null;
      let rm = Boolean(initRm), oPhase = 0, oClock = 0, animP = 0, target = 0, disposed = false, lastRgb = '';
      const applyButtonTheme = (pal) => {
        if (!button || !pal?.stops?.length) return;
        const hex = String(pal.stops[Math.min(1, pal.stops.length - 1)] || pal.accent || '').trim();
        if (!hex || hex[0] !== '#') return;
        const m = hex.slice(1).match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        if (!m) return;
        const rgb = `${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)}`;
        if (rgb !== lastRgb) {
          lastRgb = rgb;
          sp(button, '--orch-core-rgb', rgb);
          sp(button, '--orch-accent', hex);
        }
      };
      return {
        setReduceMotion: (next) => { rm = Boolean(next); if (rm) animP = target; },
        setActive: (next) => {
          target = next ? 1 : 0;
          if (rm) animP = target;
        },
        setPointerClient: () => {},
        wake: () => { if (!rm && target > 0 && animP < 0.08) animP = 0.08; },
        isMotionHot: () => !rm && !disposed && (target > 0 || animP > 0.005),
        isIdle: () => disposed || (rm && Math.abs(animP - target) <= 0.001) || (target === 0 && animP <= 0.005),
        dispose: () => {
          disposed = true;
          try { if (cv.width > 0) { ctx.setTransform?.(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); } } catch {}
        },
        step: (dtRaw) => {
          if (disposed) return;
          const dt = Math.min(0.05, Math.max(0.002, Number(dtRaw) || 0.016));
          const st = (typeof getState === 'function' ? getState() : null) || {};
          const red = Boolean(st.reduceMotion || rm);
          rm = red;
          const amb = typeof st.ambientIntensity === 'number' ? st.ambientIntensity : 1;
          const fillRatio = typeof st.fillRatio === 'number' && st.fillRatio >= 0 ? clamp01(st.fillRatio) : 0.85;
          const energy = Math.max(0.22, Math.min(1, fillRatio * (0.45 + 0.55 * amb)));
          const pal = spark.resolvePalette ? spark.resolvePalette(readActiveOrchModelName(panel)) : null;
          applyButtonTheme(pal);
          if (red) animP = target;
          else if (animP < target) animP = Math.min(target, animP + dt * 3.0);
          else if (animP > target) animP = Math.max(target, animP - dt * 3.8);
          const reach = spark.easeOutCubic ? spark.easeOutCubic(animP) : animP;
          if (!red && (target > 0 || animP > 0.005)) {
            oPhase += dt * (0.82 + energy * 1.95) * ((pal && pal.speedMul) || 1) * 0.88;
            oClock += dt * 0.9;
          }
          const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
          const w = Math.max(80, Math.round(cv.clientWidth || cv.parentElement?.clientWidth || 280));
          const h = Math.max(20, Math.round(cv.clientHeight || cv.parentElement?.clientHeight || 28));
          const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
          if (cv.width !== bw) cv.width = bw;
          if (cv.height !== bh) cv.height = bh;
          ctx.setTransform?.(dpr, 0, 0, dpr, 0, 0);
          spark.paintStarOrbitOrchestrator(ctx, {
            w, h,
            primaryPal: pal,
            reach,
            bgReveal: reach,
            oPhase,
            clock: oClock,
            energy,
            isLight: !st.isDark,
            motion: red ? 'quick' : 'full',
          });
        },
      };
    };

    let mPanel = null, mBar = null, mTrk = null, mCv = null, mInst = null,
      mRaf = 0, mMountRaf = 0, mLastMs = 0, mWasOrch = false, mHideLock = false,
      mWakeTrk = null, mWakeFn = null, mMountedAt = 0, mKnob = null, mKnobRect = null,
      mKnobRectAt = 0, mKnobFillSig = '', mTrkWidth = 0, mStepFillRatio = null;

    const K_IC = 'isConnected', K_PE = 'parentElement', K_CL = 'classList', A_AH = 'aria-hidden', A_OW = 'data-ag-owned',
      A_OC = 'data-orch-crystal-canvas', A_OA = 'data-ag-cs-orch-active', A_NI = 'data-ag-no-i18n',
      A_RH = 'data-row-hidden', A_MS = 'data-ces-model-selected', C_OT = 'ag-cs-orch-track';
    const isF = Number.isFinite, pF = parseFloat, nowMs = () => performance.now(), clamp01 = (v) => Math.max(0, Math.min(1, v));
    const ga = (e, k) => e?.getAttribute?.(k);
    const sa = (e, k, v = '') => e?.setAttribute?.(k, String(v));
    const sas = (e, a) => { for (const [k, v] of a) sa(e, k, v); };
    const ra = (e, k) => e?.removeAttribute?.(k);
    const ha = (e, k) => Boolean(e?.hasAttribute?.(k));
    const qs = (e, s) => e?.querySelector?.(s) || null;
    const qa = (e, s) => e?.querySelectorAll?.(s) || [];
    const sp = (e, k, v) => e?.style?.setProperty?.(k, v);
    const clHas = (e, c) => Boolean(e?.[K_CL]?.contains?.(c));
    const rc = (e) => e?.getBoundingClientRect?.() || null;
    const docOf = () => (typeof document !== 'undefined' ? document : null);
    const isHid = () => docOf()?.hidden;
    const rAF = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : 0);
    const cAF = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
    const mk = (tag, cls, txt) => {
      const e = docOf().createElement(tag);
      if (cls) e.className = cls;
      if (txt !== undefined) e.textContent = txt;
      return e;
    };
    const markNoTr = (el) => {
      if (!el) return el;
      const fn = G.AntigravityCodexEffortSlider?.markNoTranslate;
      if (fn) return fn(el);
      sas(el, [['data-ag-i18n-skip', '1'], ['data-ag-no-tr', '1'], ['data-no-translate', '1'], ['data-translate', 'no'], ['translate', 'no']]);
      el[K_CL]?.add?.('notranslate');
      return el;
    };

    const getRootHtml = () => docOf()?.documentElement || null;
    const resolveCrystalAccentMode = (dk) => {
      const h = getRootHtml(), t = ga(h, 'data-ag-cs-accent') || 'follow';
      if (/^(mono|cobalt|iris|amber)$/.test(t)) return t;
      const p = ga(h, 'data-ag-cs-palette') || 'obsidian';
      return p === 'warm' || p === 'claude' || (!dk && p === 'obsidian' && ga(h, 'data-ag-cs-light-preset') === 'alabaster') ? 'warm' : 'default';
    };
    const isEffortSliderOff = () => ga(getRootHtml(), 'data-ag-cs-effort-slider') === 'off' || getCfg?.()?.effortSliderModule === 'off';
    const readRootAmbientFloat = () => {
      const r = ga(getRootHtml(), 'data-ag-cs-ambient');
      if (G.__agPrismRipple?.parseAmbientScale) return G.__agPrismRipple.parseAmbientScale(r);
      if (r == null || r === '') return 1;
      const n = Number(r);
      return !isF(n) ? 1 : n <= 0 ? 0 : n > 1 ? Math.min(1, n / 100) : n;
    };
    const isPanelRowSelected = (r) => !r ? false : ga(r, 'data-selected') === 'true' || ga(r, 'aria-checked') === 'true' || ga(r, 'data-state') === 'checked' || (ha(r, A_MS) ? ga(r, A_MS) === 'true' : clHas(r, 'text-foreground') && !clHas(r, 'text-secondary-foreground'));

    const detachSliderWake = () => {
      if (mWakeTrk && mWakeFn) try { mWakeTrk.removeEventListener('pointerdown', mWakeFn); } catch {}
      mWakeTrk = mWakeFn = null;
    };

    const EFF_ROW_SEL = '.ces-ag-effort-row:not([data-testid="orchestrator-effort-bar"])';
    const ORCH_CV_SEL = 'canvas[data-orch-crystal-canvas="true"]';

    const clearSliderPrismOverlay = (p) => {
      detachSliderWake();
      if (!p) return;
      qa(p, '.ces-ag-effort-row[data-ag-orch-p]').forEach((r) => {
        ra(r, 'data-ag-orch-p');
        const t = qs(r, '.ces-track');
        if (t) {
          t[K_CL].remove(C_OT); qa(t, ORCH_CV_SEL).forEach((c) => c.remove());
          const k = qs(t, '.ces-knob'); k && (k.style.removeProperty('--knob-px'), k.style.removeProperty('--knob-py'));
        }
      });
    };

    const getCachedKnob = (trk) => {
      if (!trk || trk[K_IC] === false) return null;
      if (mKnob && mKnob[K_IC] !== false && (mKnob[K_PE] === trk || trk.contains?.(mKnob))) return mKnob;
      return (mKnob = qs(trk, '.ces-knob'));
    };

    const readTrackFillRatio = (t) => {
      if (!t) return 1;
      let w = t === mTrk && mTrkWidth > 4 ? mTrkWidth : 0;
      if (!(w > 4)) { w = t.clientWidth || rc(t)?.width || 220; if (t === mTrk && w > 4) mTrkWidth = w; }
      const s = t.style?.getPropertyValue?.('--ces-fill')?.trim() || '';
      if (s && w > 4) {
        const m = s.match(/calc\(\s*([0-9.]+)px\s*\+\s*\(100%\s*-\s*([0-9.]+)px\)\s*\*\s*([0-9.eE+-]+)\s*\)/);
        if (m) { const r = pF(m[1]), spv = pF(m[2]), pv = pF(m[3]); if (isF(r) && isF(spv) && isF(pv)) return clamp01((r + (w - spv) * pv) / w); }
        const px = pF(s); if (isF(px)) return clamp01(px / w);
      }
      const k = t === mTrk ? getCachedKnob(t) : qs(t, '.ces-knob');
      if (k && typeof k.offsetLeft === 'number' && k.offsetLeft > 0 && w > 4) return clamp01(k.offsetLeft / w);
      if (w > 4) { const mx = pF(ga(t, 'aria-valuemax')), nv = pF(ga(t, 'aria-valuenow')); if (isF(mx) && mx > 0 && isF(nv)) return clamp01((14 + (w - 28) * (nv / mx)) / w); }
      return 1;
    };

    let kpHot = false;
    const syncKnobPrismPointer = (cx, cy) => {
      const t = mHideLock ? mTrk : null, k = getCachedKnob(t);
      if (!k) { kpHot = false; mKnobRect = null; return; }
      const clr = () => { if (kpHot) { sp(k, '--knob-px', '-9999px'); sp(k, '--knob-py', '-9999px'); kpHot = false; } };
      if (motionReduced() || readRootAmbientFloat() <= 0.001 || !(cx > -1000 && cy > -1000)) { clr(); return; }
      const fs = t?.style?.getPropertyValue?.('--ces-fill') || '', nw = nowMs();
      let r = mKnobRect;
      if (!r || fs !== mKnobFillSig || nw - mKnobRectAt > 120) { r = rc(k); mKnobRect = r && r.width >= 4 ? r : null; mKnobRectAt = nw; mKnobFillSig = fs; }
      if (!r || r.width < 4) return;
      const lx = cx - r.left, ly = cy - r.top;
      if (Math.hypot(lx - r.width * 0.5, ly - r.height * 0.5) <= 56) { sp(k, '--knob-px', `${lx.toFixed(1)}px`); sp(k, '--knob-py', `${ly.toFixed(1)}px`); kpHot = true; } else clr();
    };

    const cancelMountRaf = () => { if (mMountRaf) { cAF(mMountRaf); mMountRaf = 0; } };
    const cancelStepRaf = () => { if (mRaf) { cAF(mRaf); mRaf = 0; } };
    const resetKnobCache = () => {
      mKnob = mKnobRect = null; mTrkWidth = mKnobRectAt = 0; mKnobFillSig = ''; mStepFillRatio = null;
    };

    const stopCrystalOnPanel = (p) => {
      detachSliderWake(); cancelMountRaf(); cancelStepRaf(); try { mInst?.dispose?.(); } catch {}
      if (p) { clearSliderPrismOverlay(p); ra(p, A_OA); }
      if (mBar?.[K_PE]) mBar.remove();
      mPanel = mBar = mTrk = mCv = mInst = null; mRaf = mMountRaf = mLastMs = mMountedAt = 0; resetKnobCache(); mWasOrch = mHideLock = false;
    };
    const teardownCrystalMount = () => {
      const p = mPanel?.[K_IC] ? mPanel : null;
      if (p) clearPanelRowGlyphs(p);
      stopCrystalOnPanel(p);
      clearPanelRowGlyphs();
      syncModelMenuAttrs(null);
    };

    const ORCH_LBL_RE = /\borchestrator\b|编排|调度器/i;
    const isOrchRowLbl = (e) => ORCH_LBL_RE.test(stripTranslatedEffortSuffix(readButtonLabelWithoutGlyph(e)));
    const detectPanelIsOrchestrator = (p, fb) => {
      const apiState = G.AntigravityCodexEffortSlider?.getOrchestratorState?.();
      if (apiState && typeof apiState.active === 'boolean' && apiState.available) return apiState.active;
      const cs = p && qs(p, `[${A_MS}="true"]`);
      if (cs) return ga(cs, 'data-testid') === 'model-selector-orchestrator' || Boolean(qs(cs, '[data-testid="model-selector-orchestrator"]')) || isOrchRowLbl(cs);
      if (fb && typeof fb.isOrchestrator === 'boolean') return fb.isOrchestrator;
      if (p) {
        let s = qs(p, `[data-selected="true"], [aria-checked="true"], [data-state="checked"], [${A_MS}="true"]`);
        if (!s) for (const r of qa(p, '[role="menuitem"], [role="option"], button')) if (isPanelRowSelected(r)) { s = r; break; }
        if (s) return isOrchRowLbl(s);
      }
      return false;
    };
    const detectOrchAvailable = (p, isO) => {
      if (isO) return true;
      const apiState = G.AntigravityCodexEffortSlider?.getOrchestratorState?.();
      if (apiState?.available) return true;
      return Boolean(p && qs(p, '[data-testid="model-selector-orchestrator"]'));
    };

    const cSt = { prismStrength: 1 };
    const stepCrystalLoop = (now) => {
      mRaf = 0; if (isDestroyed() || !mInst || !mPanel?.[K_IC]) return;
      const mg = Math.max(0, Number(getMinFrameGapMs()) || 0);
      if (mg > 0 && mLastMs > 0 && now - mLastMs < mg) { if (!motionReduced() && !isHid()) mRaf = rAF(stepCrystalLoop); return; }
      const dt = mLastMs > 0 ? Math.min(0.05, Math.max(0.002, (now - mLastMs) / 1000)) : 0.016; mLastMs = now;
      mStepFillRatio = -1;
      try { mInst.step(dt); } catch {} finally { mStepFillRatio = null; }
      if (!mInst.isIdle?.() && !isHid()) mRaf = rAF(stepCrystalLoop);
    };

    const syncModelSelectorPanel = (prim) => {
      const p = qs(docOf(), '[data-testid="model-selector-panel"]'); syncModelMenuAttrs(p);
      if (!p) { clearPanelRowGlyphs(); if (mPanel || mBar) teardownCrystalMount(); return; }
      if (mPanel && mPanel !== p) { teardownCrystalMount(); syncModelMenuAttrs(p); }
      clearPanelRowGlyphs(p);
      clearSliderPrismOverlay(p);
      if (isEffortSliderOff()) { qa(p, '[data-testid="orchestrator-effort-bar"]').forEach((b) => b.remove?.()); stopCrystalOnPanel(p); return; }
      const isO = detectPanelIsOrchestrator(p, prim);
      const hasOrch = detectOrchAvailable(p, isO);
      const cs = qs(p, '.ces-ag-section');
      if (cs) { if (ga(cs, 'data-effort-slot') !== 'true') sa(cs, 'data-effort-slot', 'true'); qs(cs, '[role="separator"]') ? setAttrIfChanged(cs, 'data-has-sep', '1') : ha(cs, 'data-has-sep') && ra(cs, 'data-has-sep'); }
      const slot = cs || p;
      const effortRow = qs(slot, EFF_ROW_SEL);
      let bar = qs(p, '[data-testid="orchestrator-effort-bar"]');
      if (!bar) {
        bar = markNoTr(mk('div', 'dk-orch-slot ag-cs-orch-row'));
        sas(bar, [['data-testid', 'orchestrator-effort-bar'], [A_NI, ''], [A_OW, '1'], ['data-orch-active', isO ? 'true' : 'false']]);
        const btn = markNoTr(mk('button', 'dk-orch-btn'));
        btn.type = 'button';
        sas(btn, [['data-style', 'theme3d'], ['data-shape', 'claude'], ['role', 'switch'], ['aria-checked', isO ? 'true' : 'false'], ['aria-label', 'Orchestrator']]);
        const cv = mk('canvas', 'ag-cs-orch-canvas dk-orch-canvas');
        sas(cv, [[A_OC, 'true'], [A_AH, 'true']]);
        const lbl = markNoTr(mk('span', 'dk-orch-label'));
        try { lbl.innerHTML = (resolveSparkEffort()?.PRISM_ORCH_ICON_SVG || PRISM_ORCH_ICON) + '<span>Orchestrator</span>'; }
        catch { lbl.textContent = 'Orchestrator'; }
        btn.appendChild(cv); btn.appendChild(lbl); bar.appendChild(btn);
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          let toggled = false;
          try {
            const res = G.AntigravityCodexEffortSlider?.toggleOrchestrator?.();
            toggled = res === true || Boolean(res?.ok);
          } catch {}
          if (!toggled) {
            const ms = qs(p, `[${A_MS}="true"]`);
            let curIsO;
            if (ms) {
              curIsO = ga(ms, 'data-testid') === 'model-selector-orchestrator' || Boolean(qs(ms, '[data-testid="model-selector-orchestrator"]')) || isOrchRowLbl(ms);
            } else {
              const selRow = Array.from(qa(p, '[role="menuitem"], [role="option"]')).find(isPanelRowSelected);
              curIsO = selRow ? isOrchRowLbl(selRow) : btn.getAttribute('aria-checked') === 'true';
            }
            const targetRow = curIsO
              ? qs(p, '[data-testid="model-selector-item"], [data-testid="model-selector-model-item"], [data-testid^="model-selector-item-"], [data-testid="model-selector-effort-group-row"]')
              : qs(p, '[data-testid="model-selector-orchestrator"]');
            targetRow?.click?.();
          }
          rAF(() => syncModelSelectorPanel(prim));
        });
        if (effortRow && effortRow[K_PE] === slot) slot.insertBefore(bar, effortRow);
        else slot.appendChild(bar);
      } else {
        if (bar[K_PE] !== slot) {
          if (effortRow && effortRow[K_PE] === slot) slot.insertBefore(bar, effortRow);
          else slot.appendChild(bar);
        } else if (effortRow && effortRow[K_PE] === slot && bar.nextElementSibling !== effortRow && bar.compareDocumentPosition && (bar.compareDocumentPosition(effortRow) & 2)) {
          slot.insertBefore(bar, effortRow);
        }
      }
      const btn = qs(bar, '.dk-orch-btn') || qs(bar, '[role="switch"]');
      const tC = qs(bar, ORCH_CV_SEL);
      if (btn) setAttrIfChanged(btn, 'aria-checked', isO ? 'true' : 'false');
      setAttrIfChanged(bar, 'data-orch-active', isO ? 'true' : 'false');
      if (mInst && mCv && mCv !== tC) { cancelMountRaf(); cancelStepRaf(); try { mInst.dispose?.(); } catch {} mInst = null; }
      mPanel = p; mBar = bar; mTrk = btn || bar; mCv = tC; mHideLock = false;
      isO ? setAttrIfChanged(p, A_OA, '1') : ra(p, A_OA);
      const sw = isO !== mWasOrch;
      mWasOrch = isO;
      const bS = String(!hasOrch);
      setAttrIfChanged(bar, A_RH, bS);
      setAttrIfChanged(bar, A_AH, bS);
      if (hasOrch) {
        const kick = () => {
          if (isDestroyed() || isEffortSliderOff() || mPanel !== p || !p[K_IC] || !mCv) return;
          const red = motionReduced(), amb = readRootAmbientFloat(), core = resolveCrystalPrismCore();
          const getOrchState = () => { const dk = isDarkTheme(); cSt.isDark = dk; cSt.ambientIntensity = readRootAmbientFloat(); cSt.accentTone = resolveCrystalAccentMode(dk); cSt.reduceMotion = motionReduced(); cSt.hideLock = false; cSt.fillRatio = 0.85; return cSt; };
          if (!mInst && canMountRealCanvas(mCv)) {
            try { mInst = mountStarOrbitOrchBar(mCv, { reduceMotion: red, getState: getOrchState, panel: p, button: btn }); } catch { mInst = null; }
            if (!mInst && core?.mountCrystalPrismBar) try { mInst = core.mountCrystalPrismBar(mCv, { reduceMotion: red, getState: getOrchState }); } catch { mInst = null; }
          }
          if (!mInst) return;
          mInst.setReduceMotion?.(red);
          mInst.setActive?.(isO);
          if (sw || !mMountedAt) { mMountedAt = nowMs(); if (isO && !red && amb > 0.001) mInst.wake?.(); }
          try { mInst.step(0.016); } catch {} finally { mStepFillRatio = null; }
          if (mInst.isIdle?.() || isHid()) cancelStepRaf(); else if (!mRaf) { mLastMs = nowMs(); mRaf = rAF(stepCrystalLoop); }
        };
        if (mInst) kick(); else if (!mMountRaf) { mMountRaf = rAF(() => { mMountRaf = 0; kick(); }); if (!mMountRaf) kick(); }
      } else { cancelMountRaf(); cancelStepRaf(); }
    };

    return {
      syncModelSelectorPanel,
      teardownCrystalMount,
      getActiveCrystalTrack: () => (mTrk && mWasOrch && mTrk[K_IC] !== false ? mTrk : null),
      setCrystalPointerClient: (x, y) => {
        syncKnobPrismPointer(x, y);
        if (mInst?.setPointerClient) {
          mInst.setPointerClient(x, y);
          if (!mRaf && mWasOrch && mPanel?.[K_IC] !== false && !motionReduced() && !isHid() && !mInst.isIdle?.()) { mLastMs = nowMs(); mRaf = rAF(stepCrystalLoop); }
        }
      },
    };
  };

  const api = { createOrchCrystalPanelController };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agOrchCrystalPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
