// Obsidian Prism Plus — 12-Region Liquid Glass & Host Control Glassification Engine
// Ported & adapted from azwosile/agy-wallpaper-prism (v2.4.2, MIT) for Deep Space Obsidian & Crystal Light.
(function (root, factory) {
  const api = factory(root);
  if (root) {
    try {
      root.__agPrismGlass12Engine = api;
    } catch {}
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const STYLE_ID = 'opp-glass-12-css';
  const STAGE_ID = 'opp-glass-stage';

  const REGION_IDS = Object.freeze([
    'topbar',
    'wco',
    'sidebar',
    'workspace',
    'card',
    'userBubble',
    'assistantBubble',
    'codeBlock',
    'controls',
    'composer',
    'rightPane',
    'popover',
  ]);

  const REGION_META = Object.freeze({
    topbar: Object.freeze({ id: 'topbar', label: '顶栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 }),
    wco: Object.freeze({ id: 'wco', label: '窗口控制区', group: 'frame', minOpacity: 0, maxOpacity: 0.98 }),
    sidebar: Object.freeze({ id: 'sidebar', label: '左侧边栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 }),
    rightPane: Object.freeze({ id: 'rightPane', label: '右侧边栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 }),
    workspace: Object.freeze({ id: 'workspace', label: '主对话画布', group: 'frame', minOpacity: 0, maxOpacity: 0.98 }),
    composer: Object.freeze({ id: 'composer', label: '输入框', group: 'chat', minOpacity: 0, maxOpacity: 0.98 }),
    userBubble: Object.freeze({ id: 'userBubble', label: '用户气泡', group: 'chat', minOpacity: 0, maxOpacity: 0.98 }),
    assistantBubble: Object.freeze({ id: 'assistantBubble', label: 'AI回复与任务卡', group: 'chat', minOpacity: 0, maxOpacity: 0.98 }),
    codeBlock: Object.freeze({ id: 'codeBlock', label: '代码块与表格', group: 'chat', minOpacity: 0, maxOpacity: 0.98 }),
    card: Object.freeze({ id: 'card', label: '功能卡片', group: 'controls', minOpacity: 0, maxOpacity: 0.98 }),
    controls: Object.freeze({ id: 'controls', label: '按钮与控件', group: 'controls', minOpacity: 0, maxOpacity: 0.98 }),
    popover: Object.freeze({ id: 'popover', label: '浮窗与菜单', group: 'controls', minOpacity: 0.50, maxOpacity: 0.99 }),
  });

  const GLASS_STYLES = Object.freeze(['none', 'frosted', 'crystal', 'tinted', 'solid']);
  const ZERO_BLUR_BY_DEFAULT_REGIONS = Object.freeze([
    'card',
    'userBubble',
    'assistantBubble',
    'codeBlock',
    'controls',
  ]);
  const ZERO_BLUR_BY_DEFAULT_MAP = Object.freeze({
    card: 1,
    userBubble: 1,
    assistantBubble: 1,
    codeBlock: 1,
    controls: 1,
  });

  const BORDER_STYLES = Object.freeze(['full', 'bottom', 'none']);
  const SIDEBAR_LIST_STYLES = Object.freeze(['capsule', 'underline', 'accordion', 'tree']);
  const LAYOUT_MODES = Object.freeze(['islands', 'flush']);

  const SCENE_PRESETS = Object.freeze({
    crisp: Object.freeze({
      id: 'crisp',
      label: '清透无雾',
      patch: Object.freeze({
        preset: 'crisp',
        glassOpacity: 0.76,
        glassBlur: 0,
        borders: 'on',
        shadows: true,
        glassSurfaces: true,
      }),
    }),
    crystal: Object.freeze({
      id: 'crystal',
      label: '通透流光',
      patch: Object.freeze({
        preset: 'crystal',
        glassOpacity: 0.64,
        glassBlur: 18,
        borders: 'on',
        shadows: true,
        glassSurfaces: true,
      }),
    }),
    islands: Object.freeze({
      id: 'islands',
      label: '浮岛画境',
      patch: Object.freeze({
        preset: 'islands',
        glassOpacity: 0.72,
        glassBlur: 16,
        borders: 'on',
        shadows: true,
        glassSurfaces: true,
        layoutMode: 'islands',
      }),
    }),
    focus: Object.freeze({
      id: 'focus',
      label: '沉静柔焦',
      patch: Object.freeze({
        preset: 'focus',
        glassOpacity: 0.88,
        glassBlur: 20,
        borders: 'subtle',
        shadows: false,
        glassSurfaces: true,
      }),
    }),
    eco: Object.freeze({
      id: 'eco',
      label: '极简省电',
      patch: Object.freeze({
        preset: 'eco',
        glassOpacity: 0.94,
        glassBlur: 0,
        borders: 'subtle',
        shadows: false,
        glassSurfaces: false,
      }),
    }),
  });

  const PALETTES = Object.freeze({
    dark: Object.freeze({
      pt: '235, 244, 255',
      shade: '12, 16, 24',
      base: '14, 18, 28',
      tint1: '20, 27, 40',
      tint2: '30, 40, 58',
      popover: '16, 20, 30',
      fg: '#EFF6FF',
      fg2: '#CBD5E1',
      muted: '#94A3B8',
      faint: '#64748B',
      accent: '#38BDF8',
      accentFg: '#082F49',
      accentBorder: 'rgba(56, 189, 248, 0.42)',
      floor: '#080C14',
    }),
    light: Object.freeze({
      pt: '15, 23, 42',
      shade: '232, 238, 247',
      base: '244, 248, 255',
      tint1: '255, 255, 255',
      tint2: '226, 234, 246',
      popover: '250, 252, 255',
      fg: '#0F172A',
      fg2: '#334155',
      muted: '#475569',
      faint: '#64748B',
      accent: '#2563EB',
      accentFg: '#FFFFFF',
      accentBorder: 'rgba(37, 99, 235, 0.36)',
      floor: '#EEF3FA',
    }),
  });

  const SIBLING_EXCLUDE =
    ':not(#gemini-neko-pet-root):not(#gemini-neko-observer-modal):not(#gemini-neko-stats-bar)' +
    ':not(#gemini-neko-bubble):not(#gemini-neko-dock):not(#gemini-neko-daily-modal)' +
    ':not(#hagemi-pet-host):not(#opp-launcher-btn):not(#opp-weather-btn)' +
    ':not(#opp-settings-backdrop):not(#opp-hakimi-stage):not(#opp-hakimi-restore):not(#opp-glass-stage)' +
    ':not(#agy-gemini-pet-root):not(#agy-gemini-pet-menu):not(#agy-gemini-pet-fx):not(#agy-gemini-pet-particles)' +
    ':not(#ag-prism-pulse-bar):not(#ag-pulse-status-bar):not(#ag-context-meter)' +
    ':not(#ag-usage-monitor-capsule):not(#ag-usage-monitor-portal)' +
    ':not(.settings-modal-backdrop):not(.settings-modal-container):not([data-testid="modal-backdrop"])' +
    ':not([data-testid="media-modal"]):not(.agy-dialog):not([role="dialog"]):not([role="alertdialog"])' +
    ':not([role="menu"]):not([role="listbox"]):not([role="tooltip"])';

  const DIALOG_DESCENDANT_EXCLUDE =
    ':not(.settings-modal-backdrop *):not(.settings-modal-container *):not(.agy-dialog *)' +
    ':not([role="dialog"] *):not([role="alertdialog"] *):not([role="menu"] *):not([role="listbox"] *)' +
    ':not([data-radix-popper-content-wrapper] *):not(.agy-popover *):not(#opp-settings-backdrop *)';

  const NOT_HOLE = ':not([data-has-browser-hole="true"]):not(:has([data-has-browser-hole="true"]))';

  function clamp(v, lo, hi) {
    const n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return Math.min(hi, Math.max(lo, n));
  }

  function num(v, dflt) {
    const n = Number(v);
    return Number.isFinite(n) ? n : dflt;
  }

  function isPlainObj(v) {
    return Boolean(v && typeof v === 'object' && !Array.isArray(v));
  }

  function hasOwn(obj, key) {
    return Boolean(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
  }

  function oneOf(v, list, fallback) {
    return list.indexOf(v) >= 0 ? v : fallback;
  }

  function parseRgbTriplet(str) {
    const m = String(str || '').match(/([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
    if (!m) return [14, 18, 28];
    return [
      clamp(Math.round(Number(m[1])), 0, 255),
      clamp(Math.round(Number(m[2])), 0, 255),
      clamp(Math.round(Number(m[3])), 0, 255),
    ];
  }

  function hexToRgb(hex) {
    let s = String(hex || '').trim().replace(/^#/, '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    if (!/^[0-9a-f]{6}$/i.test(s)) return null;
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }

  function mixRgb(a, b, weightB) {
    const w = clamp(weightB, 0, 1);
    return [
      Math.round(a[0] * (1 - w) + b[0] * w),
      Math.round(a[1] * (1 - w) + b[1] * w),
      Math.round(a[2] * (1 - w) + b[2] * w),
    ];
  }

  function rgbaStr(rgb, alpha) {
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + clamp(alpha, 0, 1).toFixed(3) + ')';
  }

  function relLum(rgb) {
    const rs = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255].map((c) =>
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    );
    return 0.2126 * rs[0] + 0.7152 * rs[1] + 0.0722 * rs[2];
  }

  function contrastRatio(rgbA, rgbB) {
    const l1 = relLum(rgbA);
    const l2 = relLum(rgbB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function enforceContrastFloorRgb(rgb, fgRgb, isLight, minRatio) {
    const target = minRatio || 4.5;
    if (contrastRatio(rgb, fgRgb) >= target) return rgb;
    const anchor = isLight ? [255, 255, 255] : [0, 0, 0];
    let lo = 0;
    let hi = 1;
    let best = anchor;
    for (let step = 0; step < 12; step += 1) {
      const mid = (lo + hi) * 0.5;
      const cand = mixRgb(rgb, anchor, mid);
      if (contrastRatio(cand, fgRgb) >= target) {
        best = cand;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return best;
  }

  function applyToneShiftRgb(rgb, tone, isLight) {
    const t = clamp(Math.round(num(tone, 0)), -100, 100);
    if (t === 0) return rgb;
    if (!isLight) {
      return t < 0
        ? mixRgb(rgb, [0, 0, 0], Math.abs(t) / 100)
        : mixRgb(rgb, [92, 98, 114], (t / 100) * 0.85);
    }
    return t < 0
      ? mixRgb(rgb, [176, 186, 202], (Math.abs(t) / 100) * 0.85)
      : mixRgb(rgb, [255, 255, 255], t / 100);
  }

  function sanitizeGlassStyle(v) {
    if (v === null || v === undefined || v === '' || v === 'auto') return null;
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase();
    if (!s || s === 'auto') return null;
    return oneOf(s, GLASS_STYLES, null);
  }

  function nullableUnitOpacity(v, min, max) {
    if (v === null || v === undefined || v === '' || v === 'auto') return null;
    const s = typeof v === 'string' ? v.trim() : null;
    if (s === '' || s === 'auto') return null;
    let n = s !== null ? Number(s) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    if (n >= 2) n = n / 100;
    return Math.round(clamp(n, min, max) * 1000) / 1000;
  }

  function nullableNum(v, min, max, decimals) {
    if (v === null || v === undefined || v === '' || v === 'auto') return null;
    const s = typeof v === 'string' ? v.trim() : null;
    if (s === '' || s === 'auto') return null;
    const n = s !== null ? Number(s) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    const c = clamp(n, min, max);
    const f = Math.pow(10, decimals || 0);
    return Math.round(c * f) / f;
  }

  function sanitizeRadiusSetting(v) {
    if (v === null || v === undefined || v === '' || v === 'auto') return 'auto';
    const s = String(v).trim().toLowerCase();
    if (s === 'auto' || s === 'native') return s;
    const n = Number(s);
    if (!Number.isFinite(n)) return 'auto';
    return Math.round(clamp(n, 0, 28));
  }

  function createDefaultRegionEntry(id) {
    const out = {
      style: null,
      opacity: null,
      blur: null,
      saturation: null,
      tone: 0,
      borderOpacity: null,
      elevation: null,
      borderStyle: null,
      radius: null,
    };
    if (id === 'sidebar') out.listStyle = 'capsule';
    return out;
  }

  function createDefaultRegions() {
    const out = {};
    for (let i = 0; i < REGION_IDS.length; i += 1) {
      out[REGION_IDS[i]] = createDefaultRegionEntry(REGION_IDS[i]);
    }
    return out;
  }

  function createDefaultGlass12Config() {
    return {
      enabled: true,
      preset: 'islands',
      layoutMode: 'islands',
      sidebarListStyle: 'capsule',
      glassSurfaces: true,
      borders: 'on',
      shadows: true,
      glassOpacity: 0.72,
      glassBlur: 16,
      leftCornerRadius: 'auto',
      rightCornerRadius: 'auto',
      regions: createDefaultRegions(),
    };
  }

  function sanitizeRegionEntry(id, raw) {
    const meta = REGION_META[id] || { minOpacity: 0, maxOpacity: 0.98 };
    const r = isPlainObj(raw) ? raw : {};
    const entry = {
      style: sanitizeGlassStyle(r.style),
      opacity: nullableUnitOpacity(r.opacity, meta.minOpacity, meta.maxOpacity),
      blur: nullableNum(r.blur, 0, 64, 0),
      saturation: nullableNum(r.saturation, 50, 220, 0),
      tone: clamp(Math.round(num(r.tone, 0)), -100, 100),
      borderOpacity: nullableUnitOpacity(r.borderOpacity, 0, 1),
      elevation: nullableNum(r.elevation, 0, 2, 2),
      borderStyle: r.borderStyle ? oneOf(String(r.borderStyle).trim().toLowerCase(), BORDER_STYLES, null) : null,
      radius: nullableNum(r.radius, 0, 28, 0),
    };
    if (id === 'sidebar') {
      entry.listStyle = oneOf(r.listStyle, SIDEBAR_LIST_STYLES, 'capsule');
    }
    return entry;
  }

  function sanitizeGlass12Config(raw, globalCfg) {
    const gCfg = isPlainObj(globalCfg) ? globalCfg : {};
    const src = isPlainObj(raw) ? raw : {};
    const def = createDefaultGlass12Config();

    const preset = hasOwn(src, 'preset') && SCENE_PRESETS[src.preset] ? src.preset : def.preset;
    const enabled =
      typeof src.enabled === 'boolean'
        ? src.enabled
        : gCfg.sidebarLiquidGlass !== false && gCfg.sidebarLiquidGlass !== 'off';
    const layoutMode = oneOf(src.layoutMode, LAYOUT_MODES, def.layoutMode);
    const glassSurfaces = typeof src.glassSurfaces === 'boolean' ? src.glassSurfaces : def.glassSurfaces;
    const borders = oneOf(src.borders, ['on', 'subtle', 'off'], def.borders);
    const shadows = typeof src.shadows === 'boolean' ? src.shadows : def.shadows;
    const glassOpacity = nullableUnitOpacity(src.glassOpacity, 0.15, 0.98) ?? def.glassOpacity;
    const glassBlur = nullableNum(src.glassBlur, 0, 64, 0) ?? def.glassBlur;

    const rawRegions = isPlainObj(src.regions) ? src.regions : {};
    const regions = {};
    for (let i = 0; i < REGION_IDS.length; i += 1) {
      const id = REGION_IDS[i];
      regions[id] = sanitizeRegionEntry(id, rawRegions[id]);
    }

    const sidebarListStyle = oneOf(
      src.sidebarListStyle || regions.sidebar.listStyle,
      SIDEBAR_LIST_STYLES,
      'capsule'
    );
    regions.sidebar.listStyle = sidebarListStyle;

    let leftCornerRadius = sanitizeRadiusSetting(src.leftCornerRadius);
    if (regions.sidebar.radius !== null) leftCornerRadius = regions.sidebar.radius;
    else if (typeof leftCornerRadius === 'number') regions.sidebar.radius = leftCornerRadius;

    let rightCornerRadius = sanitizeRadiusSetting(src.rightCornerRadius);
    if (regions.rightPane.radius !== null) rightCornerRadius = regions.rightPane.radius;
    else if (typeof rightCornerRadius === 'number') regions.rightPane.radius = rightCornerRadius;

    return {
      enabled,
      preset,
      layoutMode,
      sidebarListStyle,
      glassSurfaces,
      borders,
      shadows,
      glassOpacity,
      glassBlur,
      leftCornerRadius,
      rightCornerRadius,
      cornerStyle: oneOf(gCfg.cornerStyle, ['sharp', 'balanced', 'soft'], 'balanced'),
      contrastFloor: src.contrastFloor !== false,
      glassFidelity: nullableNum(src.glassFidelity, 0, 100, 0) ?? 92,
      chatGlassFidelity: nullableNum(src.chatGlassFidelity, 0, 100, 0) ?? 90,
      workspacePad: 8,
      islandGap: 8,
      regions,
    };
  }

  function compactGlass12Config(cfg) {
    const clean = sanitizeGlass12Config(cfg);
    const def = createDefaultGlass12Config();
    const out = {};
    if (clean.enabled !== def.enabled) out.enabled = clean.enabled;
    if (clean.preset !== def.preset) out.preset = clean.preset;
    if (clean.layoutMode !== def.layoutMode) out.layoutMode = clean.layoutMode;
    if (clean.sidebarListStyle !== def.sidebarListStyle) out.sidebarListStyle = clean.sidebarListStyle;
    if (clean.glassSurfaces !== def.glassSurfaces) out.glassSurfaces = clean.glassSurfaces;
    if (clean.borders !== def.borders) out.borders = clean.borders;
    if (clean.shadows !== def.shadows) out.shadows = clean.shadows;
    if (clean.glassOpacity !== def.glassOpacity) out.glassOpacity = clean.glassOpacity;
    if (clean.glassBlur !== def.glassBlur) out.glassBlur = clean.glassBlur;
    if (clean.leftCornerRadius !== def.leftCornerRadius) out.leftCornerRadius = clean.leftCornerRadius;
    if (clean.rightCornerRadius !== def.rightCornerRadius) out.rightCornerRadius = clean.rightCornerRadius;

    const regOut = {};
    let hasReg = false;
    for (let i = 0; i < REGION_IDS.length; i += 1) {
      const id = REGION_IDS[i];
      const r = clean.regions[id];
      const d = createDefaultRegionEntry(id);
      const patch = {};
      let any = false;
      for (const k of ['style', 'opacity', 'blur', 'saturation', 'tone', 'borderOpacity', 'elevation', 'borderStyle', 'radius']) {
        if (r[k] !== d[k]) {
          patch[k] = r[k];
          any = true;
        }
      }
      if (any) {
        regOut[id] = patch;
        hasReg = true;
      }
    }
    if (hasReg) out.regions = regOut;
    return out;
  }

  function parseGlass12ConfigJson(rawStr, globalCfg) {
    if (typeof rawStr !== 'string' || !rawStr.trim()) {
      return sanitizeGlass12Config({}, globalCfg);
    }
    try {
      const parsed = JSON.parse(rawStr);
      if (!isPlainObj(parsed)) return sanitizeGlass12Config({}, globalCfg);
      return sanitizeGlass12Config(parsed, globalCfg);
    } catch {
      return sanitizeGlass12Config({}, globalCfg);
    }
  }

  function applyScenePreset(cfg, presetId) {
    const base = sanitizeGlass12Config(cfg);
    const p = SCENE_PRESETS[presetId];
    if (!p) return base;
    return sanitizeGlass12Config({ ...base, ...p.patch });
  }

  // ── Optical Token Compiler (agy-wallpaper-prism parity) ───────────────────────
  function normFidelity(raw, fallback) {
    const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
    if (typeof n !== 'number' || !Number.isFinite(n)) return fallback / 100;
    return clamp(n > 0 && n < 1 ? n : n / 100, 0, 1);
  }

  function resolveRegionEffectiveStyle(comp, entry, cfg) {
    const c = cfg && typeof cfg === 'object' ? cfg : {};
    const ent = entry && typeof entry === 'object' ? entry : (c.regions && c.regions[comp]) || null;
    const explicit = ent ? sanitizeGlassStyle(ent.style) : null;
    if (explicit !== null) return explicit;
    if (ZERO_BLUR_BY_DEFAULT_MAP[comp]) return 'none';
    return null;
  }

  function applyStyleAlphaModifier(baseAlpha, effStyle, light, contrastMin, bounds, isCodeBlock, contrastFloor) {
    if (effStyle === 'solid') {
      return isCodeBlock && contrastFloor ? 1 : light ? 0.97 : 0.96;
    }
    if (effStyle === 'crystal') {
      const floor = contrastFloor ? Math.max(bounds.minOpacity, contrastMin) : bounds.minOpacity;
      return clamp(baseAlpha * 0.78, floor, bounds.maxOpacity);
    }
    if (effStyle === 'tinted') {
      return clamp(baseAlpha * 0.88, bounds.minOpacity, bounds.maxOpacity);
    }
    return baseAlpha;
  }

  function resolveComponentDefaultAlpha(comp, cfg, isLight, effStyleOverride) {
    const c = cfg && typeof cfg === 'object' ? cfg : {};
    const light = typeof isLight === 'string' ? isLight === 'light' : Boolean(isLight);
    const entry = (c.regions && c.regions[comp]) || null;
    const effStyle = effStyleOverride !== undefined ? effStyleOverride : resolveRegionEffectiveStyle(comp, entry, c);
    const meta = REGION_META[comp] || { minOpacity: 0, maxOpacity: 0.98 };
    const bounds = { minOpacity: meta.minOpacity, maxOpacity: meta.maxOpacity };
    const contrastFloor = c.contrastFloor !== false;

    if (comp === 'popover') {
      const basePop = light ? 0.95 : 0.94;
      const popAlpha = applyStyleAlphaModifier(basePop, effStyle, light, 0.5, bounds, false, contrastFloor);
      return Math.round(clamp(popAlpha, bounds.minOpacity, bounds.maxOpacity) * 1000) / 1000;
    }

    const g = clamp(num(c.glassOpacity, 0.72), 0.15, 0.98);
    const glassFid = normFidelity(c.glassFidelity, 92);
    const chatFid = normFidelity(c.chatGlassFidelity, 90);
    const layoutMode = c.layoutMode === 'flush' ? 'flush' : 'islands';

    if (comp === 'assistantBubble') {
      if (effStyle === 'none') return 0;
      const rawAsstA = light ? clamp(g * 0.46, 0.22, 0.88) : clamp(g * 0.34, 0.18, 0.84);
      const baseAsstA = Math.max(rawAsstA, (light ? 0.28 : 0.18) * chatFid, 0.18);
      if (effStyle === 'solid') return light ? 0.97 : 0.96;
      if (effStyle === 'crystal') return Math.round(clamp(Math.max(baseAsstA, 0.24) * 0.78, 0.18, bounds.maxOpacity) * 1000) / 1000;
      if (effStyle === 'tinted') return Math.round(clamp(Math.max(baseAsstA, 0.22) * 0.88, 0.16, bounds.maxOpacity) * 1000) / 1000;
      if (c.glassSurfaces === false && effStyle !== 'frosted' && effStyle !== 'crystal') return 1;
      return Math.round(clamp(baseAsstA, 0.18, bounds.maxOpacity) * 1000) / 1000;
    }

    if (c.glassSurfaces === false && effStyle !== 'frosted' && effStyle !== 'crystal') return 1;

    let alpha;
    let contrastMin = 0.2;
    if (comp === 'wco') {
      const tbOp = c.regions && c.regions.topbar ? c.regions.topbar.opacity : null;
      if (effStyle === null && tbOp !== null && tbOp !== undefined && Number.isFinite(Number(tbOp))) {
        return Math.round(clamp(Number(tbOp), 0, 0.98) * 1000) / 1000;
      }
      if (effStyle === null) {
        return resolveComponentDefaultAlpha('topbar', c, light, resolveRegionEffectiveStyle('topbar', null, c));
      }
      alpha = tbOp !== null && tbOp !== undefined && Number.isFinite(Number(tbOp))
        ? clamp(Number(tbOp), 0, 0.98)
        : Math.max(g, (contrastFloor ? (light ? 0.48 : 0.36) : 0.15) * glassFid);
      contrastMin = 0.24;
    } else if (comp === 'topbar' || comp === 'sidebar') {
      const minSbFloor = contrastFloor ? (light ? 0.48 : 0.36) : 0.15;
      alpha = Math.max(g, minSbFloor * glassFid);
      contrastMin = 0.24;
    } else if (comp === 'workspace' || comp === 'rightPane') {
      const rawChatA =
        layoutMode === 'flush' && !light
          ? clamp(g * 0.24, 0, 0.82)
          : light
            ? clamp(g * 0.62, 0.28, 0.92)
            : clamp(g * 0.42, 0.08, 0.88);
      const minChatFloor = light ? 0.42 : 0.16;
      alpha = Math.max(rawChatA, minChatFloor * chatFid);
      contrastMin = light ? 0.28 : 0.12;
    } else if (comp === 'composer') {
      const rawCompA = light ? clamp(g * 0.94, 0.65, 0.99) : clamp(g * 0.92, 0.48, 0.98);
      const minCompFloor = light ? 0.72 : 0.58;
      alpha = Math.max(rawCompA, minCompFloor * glassFid);
      contrastMin = light ? 0.42 : 0.32;
    } else if (comp === 'card') {
      const rawCardA = light ? clamp(g * 0.86, 0.50, 0.98) : clamp(g * 0.78, 0.32, 0.96);
      const minCardFloor = light ? 0.62 : 0.48;
      alpha = Math.max(rawCardA, minCardFloor * glassFid);
      contrastMin = light ? 0.42 : 0.32;
    } else if (comp === 'userBubble') {
      const rawUbA = light ? clamp(g * 0.95, 0.48, 0.98) : clamp(g * 0.82, 0.34, 0.96);
      const minUbFloor = contrastFloor ? (light ? 0.60 : 0.48) : 0.25;
      alpha = Math.max(rawUbA, minUbFloor * glassFid);
      contrastMin = light ? 0.42 : 0.34;
    } else if (comp === 'codeBlock') {
      const minEd = contrastFloor ? (light ? 0.84 : 0.72) : (light ? 0.52 : 0.38);
      const rawEdA = light ? clamp(g * 0.96, 0.55, 0.99) : clamp(g * 0.92, 0.45, 0.98);
      alpha = Math.max(rawEdA, minEd * (contrastFloor ? 1 : glassFid));
      contrastMin = light ? 0.52 : 0.44;
    } else if (comp === 'controls') {
      const rawCtlA = light ? clamp(g * 0.64, 0.34, 0.84) : clamp(g * 0.48, 0.26, 0.78);
      const minCtlFloor = contrastFloor ? (light ? 0.44 : 0.32) : 0.18;
      alpha = Math.max(rawCtlA, minCtlFloor * glassFid);
      contrastMin = light ? 0.26 : 0.18;
    } else {
      alpha = g;
    }

    alpha = applyStyleAlphaModifier(alpha, effStyle, light, contrastMin, bounds, comp === 'codeBlock', contrastFloor);
    return Math.round(clamp(alpha, 0, 1) * 1000) / 1000;
  }

  function resolveEffectiveRegionBlur(entry, effStyle, defaultPx, globalGlassOn) {
    const explicitStyle = entry ? sanitizeGlassStyle(entry.style) : null;
    if (explicitStyle === 'none' || explicitStyle === 'tinted' || explicitStyle === 'solid') return 0;
    if (!globalGlassOn && explicitStyle !== 'frosted' && explicitStyle !== 'crystal') return 0;
    if (explicitStyle === null && (effStyle === 'none' || effStyle === 'tinted' || effStyle === 'solid')) {
      const hasExplicitPosBlur = Boolean(entry && entry.blur !== null && entry.blur !== undefined && Number(entry.blur) > 0);
      if (!hasExplicitPosBlur) return 0;
    }
    let fallbackPx = defaultPx;
    if (effStyle === 'frosted') fallbackPx = defaultPx > 0 ? defaultPx : 16;
    else if (effStyle === 'crystal') fallbackPx = defaultPx > 0 ? Math.max(10, Math.round(defaultPx * 0.75)) : 12;
    const raw = entry && entry.blur !== null && entry.blur !== undefined
      ? clamp(Math.round(Number(entry.blur)), 0, 64)
      : clamp(Math.round(Number(fallbackPx) || 0), 0, 64);
    return raw > 0 ? raw : 0;
  }

  function softKneeBlur(px) {
    const r = Math.round(clamp(px, 0, 64));
    if (r <= 0) return { r: 0, satBoost: 0 };
    if (r <= 28) return { r, satBoost: 0 };
    const gpuR = Math.min(32, Math.round(28 + (4 * (r - 28)) / (r - 28 + 12)));
    const satBoost = Math.round(Math.min(18, (r - 28) * 0.5));
    return { r: gpuR, satBoost };
  }

  function buildBackdrop(px, light, isNested, customSat, effStyle) {
    const rawR = Math.round(clamp(px, 0, 64));
    if (rawR <= 0) return 'none';
    const sk = softKneeBlur(rawR);
    let sat;
    if (customSat !== null && customSat !== undefined && customSat !== '' && Number.isFinite(Number(customSat))) {
      sat = Math.round(clamp(Number(customSat), 50, 220));
    } else if (effStyle === 'crystal') {
      sat = light ? 165 : 150;
    } else {
      sat = isNested
        ? Math.round(100 + Math.min(15, rawR * 0.25) + sk.satBoost * 0.4)
        : light
          ? Math.round(125 + Math.min(65, rawR * 1.45) + sk.satBoost)
          : Math.round(115 + Math.min(65, rawR * 1.35) + sk.satBoost);
    }
    return 'blur(' + sk.r + 'px) saturate(' + sat + '%)';
  }

  function computeBorderFactor(alpha, bScale, overrideBorderOp) {
    if (overrideBorderOp !== null && overrideBorderOp !== undefined) {
      return clamp(Number(overrideBorderOp), 0, 1);
    }
    if (bScale <= 0 || alpha <= 0.005) return 0;
    return bScale * Math.pow(clamp(alpha / 0.80, 0, 1), 0.90);
  }

  function computeShadowFactor(alpha, shadowsOn, elevation) {
    const a = Number(alpha);
    if (!Number.isFinite(a) || a <= 0.01) return 0;
    if (elevation !== null && elevation !== undefined && elevation !== '') {
      let el = Number(elevation);
      if (!Number.isFinite(el)) return shadowsOn ? Math.pow(clamp(a / 0.65, 0, 1), 1.15) : 0;
      el = clamp(el, 0, 2);
      if (el <= 0.001) return 0;
      return Math.pow(clamp(Math.max(a, 0.35) / 0.65, 0, 1), 1.15) * el;
    }
    if (!shadowsOn) return 0;
    return Math.pow(clamp(a / 0.65, 0, 1), 1.15);
  }

  function resolveBorderWidths(borderStyle) {
    if (borderStyle === 'none') return { top: '0px', right: '0px', bottom: '0px', left: '0px' };
    if (borderStyle === 'bottom') return { top: '0px', right: '0px', bottom: '1px', left: '0px' };
    return { top: '1px', right: '1px', bottom: '1px', left: '1px' };
  }

  function buildRegionEdgeTokens(opts) {
    const effStyle = opts.effStyle || null;
    const styleBfScale = effStyle === 'tinted' ? 0.85 : effStyle === 'solid' ? 0.90 : 1;
    let bf = opts.borderStyle === 'none'
      ? 0
      : computeBorderFactor(opts.alpha, opts.bScale * styleBfScale, opts.overrideBorderOp);
    if (effStyle === 'crystal' && opts.borderStyle !== 'none' && opts.bScale > 0 && (opts.overrideBorderOp === null || opts.overrideBorderOp === undefined) && bf > 0) {
      bf = Math.min(1, bf * 1.35 + 0.08);
    }
    const shadowsActive = opts.isPopover ? Boolean(opts.shadowsOn) : (opts.layoutMode !== 'flush' && Boolean(opts.shadowsOn));
    const sf = computeShadowFactor(opts.alpha, shadowsActive, opts.elevation);
    const specMult = effStyle === 'crystal' ? 1.45 : effStyle === 'tinted' ? 0.40 : effStyle === 'solid' ? 0 : 1;
    const sheenMult = effStyle === 'crystal' ? 1.45 : effStyle === 'tinted' ? 0.40 : effStyle === 'solid' ? 0 : 1;
    const border = bf <= 0.001 ? 'transparent' : rgbaStr(opts.ptRgb, opts.baseBorderA * bf);
    const specular = bf <= 0.001 || specMult <= 0
      ? 'transparent'
      : rgbaStr([255, 255, 255], clamp((opts.isLight ? 0.88 : 0.14) * bf * specMult, 0, 1));
    const sheen = bf <= 0.001 || sheenMult <= 0
      ? 'none'
      : opts.isLight
        ? 'linear-gradient(172deg, rgba(255, 255, 255, ' + clamp(0.68 * bf * sheenMult, 0, 0.96).toFixed(3) + ') 0%, rgba(255, 255, 255, 0) 42%)'
        : 'linear-gradient(172deg, rgba(255, 255, 255, ' + clamp(0.085 * bf * sheenMult, 0, 0.28).toFixed(3) + ') 0%, rgba(56, 189, 248, ' + clamp(0.035 * bf * sheenMult, 0, 0.16).toFixed(3) + ') 44%, rgba(255, 255, 255, 0) 72%)';
    let shadow = 'none';
    if (sf > 0.001) {
      if (opts.isPopover) {
        shadow = opts.isLight
          ? '0 28px 64px -18px rgba(15, 23, 42, ' + clamp(0.28 * sf, 0, 0.72).toFixed(3) + '), 0 2px 8px rgba(15, 23, 42, ' + clamp(0.10 * sf, 0, 0.36).toFixed(3) + ')'
          : '0 28px 64px -14px rgba(0, 0, 0, ' + clamp(0.64 * sf, 0, 0.88).toFixed(3) + '), 0 2px 8px rgba(0, 0, 0, ' + clamp(0.30 * sf, 0, 0.56).toFixed(3) + ')';
      } else {
        shadow = opts.isLight
          ? '0 10px 28px -10px rgba(15, 23, 42, ' + clamp(0.14 * sf, 0, 0.42).toFixed(3) + '), 0 2px 6px rgba(15, 23, 42, ' + clamp(0.06 * sf, 0, 0.24).toFixed(3) + ')'
          : '0 12px 32px -10px rgba(0, 0, 0, ' + clamp(0.50 * sf, 0, 0.82).toFixed(3) + '), 0 2px 8px rgba(0, 0, 0, ' + clamp(0.24 * sf, 0, 0.48).toFixed(3) + ')';
      }
    }
    const boxShadowParts = [];
    if (bf > 0.001 && specMult > 0) boxShadowParts.push('inset 0 1px 0 ' + specular);
    if (sf > 0.001) boxShadowParts.push(shadow);
    return {
      bf,
      sf,
      border,
      specular,
      sheen,
      shadow,
      boxShadow: boxShadowParts.length ? boxShadowParts.join(', ') : 'none',
      widths: resolveBorderWidths(opts.borderStyle),
    };
  }

  function resolveRadii(cornerStyle) {
    if (cornerStyle === 'sharp') return { island: 8, card: 10, ctl: 6, xs: 4 };
    if (cornerStyle === 'soft') return { island: 16, card: 20, ctl: 10, xs: 6 };
    return { island: 12, card: 16, ctl: 8, xs: 5 };
  }

  function detectThemeLight(doc, globalCfg, themeHint) {
    if (themeHint === 'light') return true;
    if (themeHint === 'dark') return false;
    if (doc) {
      const root = doc.documentElement;
      const body = doc.body;
      const rootTheme = String(root?.getAttribute?.('data-ag-cs-theme') || root?.getAttribute?.('data-theme') || '').toLowerCase();
      if (rootTheme.includes('light')) return true;
      if (rootTheme.includes('dark')) return false;
      const hasCls = (el, list) => Boolean(el && el.classList && list.some((c) => el.classList.contains(c)));
      if (hasCls(body, ['light', 'theme-light', 'light-theme', 'vscode-light'])) return true;
      if (hasCls(body, ['dark', 'theme-dark', 'dark-theme', 'vscode-dark'])) return false;
    }
    const ov = globalCfg && globalCfg.themeOverride;
    if (ov === 'light') return true;
    if (ov === 'dark') return false;
    return false;
  }

  function computeSkinTokens(glassCfg, globalCfg, themeHint, targetDoc) {
    const cfg = sanitizeGlass12Config(glassCfg, globalCfg);
    const isLight = detectThemeLight(targetDoc || (G && G.document), globalCfg, themeHint);
    const S = isLight ? PALETTES.light : PALETTES.dark;
    const R = resolveRadii(cfg.cornerStyle);

    const ptRgb = parseRgbTriplet(S.pt);
    const shadeRgb = parseRgbTriplet(S.shade);
    const baseRgb = parseRgbTriplet(S.base);
    const tint1Rgb = parseRgbTriplet(S.tint1);
    const tint2Rgb = parseRgbTriplet(S.tint2);
    const popRgb = parseRgbTriplet(S.popover);
    const fgRgb = hexToRgb(S.fg) || (isLight ? [15, 23, 42] : [239, 246, 255]);
    const accRgb = hexToRgb(S.accent) || (isLight ? [37, 99, 235] : [56, 189, 248]);
    const wallTintRgb = isLight ? [219, 234, 254] : [14, 32, 56];

    const regions = cfg.regions;
    const glassEnabledFlag = Boolean(cfg.glassSurfaces);
    const solidChrome = !glassEnabledFlag;
    const contrastFloor = cfg.contrastFloor !== false;

    const effStyles = {};
    for (let i = 0; i < REGION_IDS.length; i += 1) {
      const rid = REGION_IDS[i];
      effStyles[rid] = resolveRegionEffectiveStyle(rid, regions[rid], cfg);
    }

    const wcoEntry = regions.wco;
    const wcoIsAuto =
      wcoEntry.opacity === null &&
      Number(wcoEntry.tone || 0) === 0 &&
      wcoEntry.blur === null &&
      wcoEntry.borderOpacity === null &&
      wcoEntry.borderStyle === null &&
      wcoEntry.radius === null &&
      wcoEntry.style === null &&
      wcoEntry.saturation === null &&
      wcoEntry.elevation === null;
    const effWcoStyle = wcoIsAuto ? effStyles.topbar : effStyles.wco;

    function buildSurface(comp, entry, effStyle, defaultRgb, wallMix) {
      const defAlpha = resolveComponentDefaultAlpha(comp, cfg, isLight, effStyle);
      const shifted = applyToneShiftRgb(defaultRgb, entry.tone, isLight);
      const hasTone = Number(entry.tone || 0) !== 0;
      const preMixRgb = hasTone && contrastFloor ? enforceContrastFloorRgb(shifted, fgRgb, isLight, 4.5) : shifted;
      const mixed = mixRgb(preMixRgb, wallTintRgb, effStyle === 'tinted' ? Math.max(wallMix, 0.16) : wallMix);
      const finalRgb = (hasTone || effStyle === 'tinted') && contrastFloor
        ? enforceContrastFloorRgb(mixed, fgRgb, isLight, 4.5)
        : mixed;
      const meta = REGION_META[comp] || { minOpacity: 0, maxOpacity: 0.98 };
      const hasCustomOp = entry.opacity !== null && entry.opacity !== undefined;
      const isSolid = comp !== 'popover' && !(comp === 'assistantBubble' && effStyle === 'none') && effStyle !== 'frosted' && effStyle !== 'crystal' && solidChrome;
      const alpha = isSolid
        ? 1
        : hasCustomOp
          ? clamp(entry.opacity, meta.minOpacity, meta.maxOpacity)
          : clamp(defAlpha, 0, 1);
      return {
        rgb: finalRgb,
        preMixRgb,
        alpha,
        rgba: rgbaStr(finalRgb, alpha),
        hasCustomOp,
      };
    }

    const sbBaseRgb = shadeRgb;
    const topbarRes = buildSurface('topbar', regions.topbar, effStyles.topbar, sbBaseRgb, 0.08);
    const wcoRes = wcoIsAuto ? topbarRes : buildSurface('wco', wcoEntry, effWcoStyle, sbBaseRgb, 0.08);
    const sbRes = buildSurface('sidebar', regions.sidebar, effStyles.sidebar, sbBaseRgb, 0.08);
    const wsRes = buildSurface('workspace', regions.workspace, effStyles.workspace, baseRgb, 0.06);
    const rightPaneRes = buildSurface('rightPane', regions.rightPane, effStyles.rightPane, baseRgb, 0.08);
    const compRes = buildSurface('composer', regions.composer, effStyles.composer, tint1Rgb, 0.08);
    const cardRes = buildSurface('card', regions.card, effStyles.card, tint1Rgb, 0.08);
    const userBubbleRes = buildSurface('userBubble', regions.userBubble, effStyles.userBubble, tint1Rgb, 0.10);
    const assistantRes = buildSurface('assistantBubble', regions.assistantBubble, effStyles.assistantBubble, baseRgb, 0.06);
    const codeBlockRes = buildSurface('codeBlock', regions.codeBlock, effStyles.codeBlock, effStyles.codeBlock === 'solid' ? tint1Rgb : baseRgb, 0.05);
    const ctrlRes = buildSurface('controls', regions.controls, effStyles.controls, tint2Rgb, 0.08);
    const popRes = buildSurface('popover', regions.popover, effStyles.popover, popRgb, 0.04);

    const sbSolid = solidChrome && effStyles.sidebar !== 'frosted' && effStyles.sidebar !== 'crystal';
    const deepSbRgb = isLight ? mixRgb(sbBaseRgb, [215, 224, 238], 0.35) : mixRgb(sbBaseRgb, [5, 8, 14], 0.50);
    const deepSbAlpha = sbSolid
      ? 1
      : sbRes.hasCustomOp
        ? (sbRes.alpha <= 0.005 ? 0 : clamp(sbRes.alpha + 0.12, 0, 0.96))
        : clamp(Math.max(cfg.glassOpacity + 0.10, isLight ? 0.80 : 0.72), 0.35, 0.96);
    const stickySbAlpha = sbSolid
      ? 1
      : sbRes.hasCustomOp
        ? (sbRes.alpha <= 0.005 ? 0 : clamp(sbRes.alpha + 0.14, 0, 0.96))
        : isLight ? 0.90 : 0.84;

    const rawBlurMd = cfg.glassBlur;
    const rawBlurLg = rawBlurMd > 0 ? Math.min(64, rawBlurMd + 4) : 0;
    const rawBlurXl = rawBlurMd > 0 ? Math.min(64, rawBlurMd + 6) : 0;

    const topbarBlurPx = resolveEffectiveRegionBlur(regions.topbar, effStyles.topbar, rawBlurMd, glassEnabledFlag);
    const wcoBlurPx = wcoIsAuto ? topbarBlurPx : resolveEffectiveRegionBlur(wcoEntry, effWcoStyle, topbarBlurPx, glassEnabledFlag);
    const sbBlurPx = resolveEffectiveRegionBlur(regions.sidebar, effStyles.sidebar, rawBlurMd, glassEnabledFlag);
    const wsBlurPx = resolveEffectiveRegionBlur(regions.workspace, effStyles.workspace, rawBlurMd, glassEnabledFlag);
    const rightPaneBlurPx = resolveEffectiveRegionBlur(regions.rightPane, effStyles.rightPane, rawBlurMd, glassEnabledFlag);
    const compBlurPx = resolveEffectiveRegionBlur(regions.composer, effStyles.composer, rawBlurLg, glassEnabledFlag);
    const cardBlurPx = resolveEffectiveRegionBlur(regions.card, effStyles.card, 0, glassEnabledFlag);
    const userBubbleBlurPx = resolveEffectiveRegionBlur(regions.userBubble, effStyles.userBubble, 0, glassEnabledFlag);
    const assistantBlurPx = resolveEffectiveRegionBlur(regions.assistantBubble, effStyles.assistantBubble, 0, glassEnabledFlag);
    const codeBlurPx = resolveEffectiveRegionBlur(regions.codeBlock, effStyles.codeBlock, 0, glassEnabledFlag);
    const ctrlBlurPx = resolveEffectiveRegionBlur(regions.controls, effStyles.controls, 0, glassEnabledFlag);
    const popBlurPx = resolveEffectiveRegionBlur(regions.popover, effStyles.popover, rawBlurXl, glassEnabledFlag);

    const topbarBackdropCss = topbarRes.alpha >= 0.98 ? 'none' : buildBackdrop(topbarBlurPx, isLight, false, regions.topbar.saturation, effStyles.topbar);
    const wcoBackdropCss = wcoRes.alpha >= 0.98 ? 'none' : buildBackdrop(wcoBlurPx, isLight, false, wcoIsAuto ? regions.topbar.saturation : wcoEntry.saturation, effWcoStyle);
    const sbBackdropCss = sbRes.alpha >= 0.98 ? 'none' : buildBackdrop(sbBlurPx, isLight, false, regions.sidebar.saturation, effStyles.sidebar);
    const wsBackdropCss = wsRes.alpha >= 0.98 ? 'none' : buildBackdrop(wsBlurPx, isLight, false, regions.workspace.saturation, effStyles.workspace);
    const rightPaneBackdropCss = rightPaneRes.alpha >= 0.98 ? 'none' : buildBackdrop(rightPaneBlurPx, isLight, false, regions.rightPane.saturation, effStyles.rightPane);
    const compBackdropCss = compRes.alpha >= 0.98 ? 'none' : buildBackdrop(compBlurPx, isLight, true, regions.composer.saturation, effStyles.composer);
    const cardBackdropCss = cardRes.alpha >= 0.98 ? 'none' : buildBackdrop(cardBlurPx, isLight, true, regions.card.saturation, effStyles.card);
    const userBubbleBackdropCss = userBubbleRes.alpha >= 0.98 ? 'none' : buildBackdrop(userBubbleBlurPx, isLight, true, regions.userBubble.saturation, effStyles.userBubble);
    const assistantBackdropCss = assistantRes.alpha >= 0.98 ? 'none' : buildBackdrop(assistantBlurPx, isLight, true, regions.assistantBubble.saturation, effStyles.assistantBubble);
    const codeBackdropCss = codeBlockRes.alpha >= 0.98 ? 'none' : buildBackdrop(codeBlurPx, isLight, true, regions.codeBlock.saturation, effStyles.codeBlock);
    const ctrlBackdropCss = ctrlRes.alpha >= 0.98 ? 'none' : buildBackdrop(ctrlBlurPx, isLight, true, regions.controls.saturation, effStyles.controls);
    const popBackdropCss = popRes.alpha >= 0.98 ? 'none' : buildBackdrop(popBlurPx, isLight, false, regions.popover.saturation, effStyles.popover);

    const bScale = cfg.borders === 'off' ? 0 : cfg.borders === 'subtle' ? 0.5 : 1;
    const shadowsOn = Boolean(cfg.shadows);
    const islandBaseA = isLight ? 0.13 : 0.125;
    const cardBaseA = isLight ? 0.115 : 0.095;
    const popBaseA = isLight ? 0.16 : 0.145;

    const mkEdge = (entry, surfRes, effStyle, baseA, isPopover) =>
      buildRegionEdgeTokens({
        alpha: surfRes.alpha,
        bScale,
        shadowsOn,
        isLight,
        ptRgb,
        baseBorderA: baseA,
        overrideBorderOp: entry.borderOpacity,
        borderStyle: entry.borderStyle,
        isPopover: Boolean(isPopover),
        layoutMode: cfg.layoutMode,
        effStyle,
        elevation: entry.elevation,
      });

    const topbarEdge = mkEdge(regions.topbar, topbarRes, effStyles.topbar, islandBaseA, false);
    const wcoEdge = wcoIsAuto ? topbarEdge : mkEdge(wcoEntry, wcoRes, effWcoStyle, islandBaseA, false);
    const sbEdge = mkEdge(regions.sidebar, sbRes, effStyles.sidebar, islandBaseA, false);
    const wsEdge = mkEdge(regions.workspace, wsRes, effStyles.workspace, islandBaseA, false);
    const rightPaneEdge = mkEdge(regions.rightPane, rightPaneRes, effStyles.rightPane, islandBaseA, false);
    const compEdge = mkEdge(regions.composer, compRes, effStyles.composer, cardBaseA, false);
    const cardEdge = mkEdge(regions.card, cardRes, effStyles.card, cardBaseA, false);
    const userBubbleEdge = mkEdge(regions.userBubble, userBubbleRes, effStyles.userBubble, cardBaseA, false);
    const assistantEdgeEntry = assistantRes.alpha <= 0.01 && regions.assistantBubble.borderStyle === null
      ? { borderOpacity: regions.assistantBubble.borderOpacity, borderStyle: 'none', elevation: regions.assistantBubble.elevation }
      : regions.assistantBubble;
    const assistantEdge = mkEdge(assistantEdgeEntry, assistantRes, effStyles.assistantBubble, cardBaseA, false);
    const codeBlockEdge = mkEdge(regions.codeBlock, codeBlockRes, effStyles.codeBlock, cardBaseA, false);
    const ctrlEdge = mkEdge(regions.controls, ctrlRes, effStyles.controls, cardBaseA, false);
    const popEdge = mkEdge(regions.popover, popRes, effStyles.popover, popBaseA, true);

    const turnCardAlpha = solidChrome
      ? 1
      : assistantRes.hasCustomOp || effStyles.assistantBubble === 'solid'
        ? assistantRes.alpha
        : effStyles.assistantBubble === 'frosted' || effStyles.assistantBubble === 'crystal'
          ? Math.max(assistantRes.alpha, isLight ? 0.56 : 0.44)
          : clamp(cfg.glassOpacity * (isLight ? 0.80 : 0.64), isLight ? 0.52 : 0.42, 0.88);
    const surfTurnCard = rgbaStr(tint1Rgb, turnCardAlpha);
    const turnCardEdge = mkEdge(regions.assistantBubble, { alpha: turnCardAlpha }, effStyles.assistantBubble, cardBaseA, false);

    const resolveRad = (entry, fallback) =>
      entry && entry.radius !== null && entry.radius !== undefined
        ? clamp(Math.round(Number(entry.radius)), 0, 28) + 'px'
        : fallback;

    const leftRad = cfg.leftCornerRadius === 'native' ? '0px' : resolveRad(regions.sidebar, R.island + 'px');
    const rightRad = cfg.rightCornerRadius === 'native' ? '0px' : resolveRad(regions.rightPane, R.island + 'px');
    const topbarRad = resolveRad(regions.topbar, (cfg.layoutMode === 'flush' ? R.ctl : Math.min(16, R.island)) + 'px');
    const wcoRad = wcoIsAuto ? topbarRad : resolveRad(wcoEntry, topbarRad);
    const workspaceRad = resolveRad(regions.workspace, R.island + 'px');
    const composerRad = resolveRad(regions.composer, R.card + 'px');
    const cardRad = resolveRad(regions.card, R.card + 'px');
    const userBubbleRad = resolveRad(regions.userBubble, (cfg.cornerStyle === 'sharp' ? 10 : cfg.cornerStyle === 'soft' ? 22 : 20) + 'px');
    const assistantBubbleRad = resolveRad(regions.assistantBubble, R.card + 'px');
    const codeBlockRad = resolveRad(regions.codeBlock, (cfg.cornerStyle === 'sharp' ? 6 : cfg.cornerStyle === 'soft' ? 14 : 12) + 'px');
    const ctrlRad = resolveRad(regions.controls, R.ctl + 'px');
    const ctrlPillRad = resolveRad(regions.controls, cfg.cornerStyle === 'sharp' ? R.ctl + 'px' : '9999px');
    const popoverRad = resolveRad(regions.popover, R.card + 'px');

    const accRgbStr = accRgb.join(', ');
    const ctrlActiveRgb = mixRgb(ctrlRes.rgb, accRgb, isLight ? 0.18 : 0.22);
    const ctrlActiveAlpha = solidChrome ? 1 : isLight ? 0.82 : 0.74;
    const selectedRgb = mixRgb(tint2Rgb, accRgb, isLight ? 0.22 : 0.28);

    const vars = {
      '--prism-pt-rgb': S.pt,
      '--prism-shade-rgb': S.shade,
      '--prism-sidebar-rgb': sbRes.preMixRgb.join(', '),
      '--prism-sidebar-deep-rgb': deepSbRgb.join(', '),
      '--prism-base-rgb': S.base,
      '--prism-tint-1-rgb': S.tint1,
      '--prism-tint-2-rgb': S.tint2,
      '--prism-popover-rgb': S.popover,
      '--prism-fg': S.fg,
      '--prism-fg-2': S.fg2,
      '--prism-fg-muted': S.muted,
      '--prism-fg-faint': S.faint,
      '--prism-accent': S.accent,
      '--prism-accent-rgb': accRgbStr,
      '--prism-accent-fg': S.accentFg,
      '--prism-accent-soft': 'rgba(' + accRgbStr + ', ' + (isLight ? '0.12' : '0.16') + ')',
      '--prism-accent-border': S.accentBorder,
      '--prism-native-floor': S.floor,
      '--prism-surface-topbar': topbarRes.rgba,
      '--prism-surface-wco': wcoRes.rgba,
      '--prism-surface-sidebar': sbRes.rgba,
      '--prism-surface-sidebar-deep': rgbaStr(deepSbRgb, deepSbAlpha),
      '--prism-surface-sticky-sidebar': rgbaStr(deepSbRgb, stickySbAlpha),
      '--prism-surface-chat': wsRes.rgba,
      '--prism-surface-right-pane': rightPaneRes.rgba,
      '--prism-surface-right-pane-strip': rgbaStr(rightPaneRes.rgb, clamp(rightPaneRes.alpha + (isLight ? 0.08 : 0.06), 0.14, 0.96)),
      '--prism-surface-composer': compRes.rgba,
      '--prism-surface-card': cardRes.rgba,
      '--prism-surface-bubble-user': userBubbleRes.rgba,
      '--prism-surface-bubble-assistant': assistantRes.rgba,
      '--prism-surface-turn-card': surfTurnCard,
      '--prism-surface-code-block': codeBlockRes.rgba,
      '--prism-surface-control': ctrlRes.rgba,
      '--prism-surface-control-hover': rgbaStr(ptRgb, isLight ? 0.075 : 0.095),
      '--prism-surface-control-active': rgbaStr(ctrlActiveRgb, ctrlActiveAlpha),
      '--prism-surface-selected': rgbaStr(selectedRgb, isLight ? 0.22 : 0.24),
      '--prism-surface-popover': popRes.rgba,
      '--prism-secondary-bg': rgbaStr(tint2Rgb, isLight ? 0.78 : 0.72),
      '--prism-sidebar-muted': 'rgba(' + S.pt + ', ' + (isLight ? '0.075' : '0.082') + ')',
      '--prism-sidebar-tree-guide': sbEdge.bf <= 0.001 ? 'transparent' : rgbaStr(ptRgb, (isLight ? 0.14 : 0.12) * sbEdge.bf),
      '--prism-topbar-backdrop': topbarBackdropCss,
      '--prism-wco-backdrop': wcoBackdropCss,
      '--prism-sidebar-backdrop': sbBackdropCss,
      '--prism-sticky-backdrop': stickySbAlpha >= 0.88 || cfg.sidebarListStyle !== 'capsule' ? 'none' : sbBackdropCss,
      '--prism-chat-backdrop': wsBackdropCss,
      '--prism-right-pane-backdrop': rightPaneBackdropCss,
      '--prism-composer-backdrop': compBackdropCss,
      '--prism-card-backdrop': cardBackdropCss,
      '--prism-bubble-user-backdrop': userBubbleBackdropCss,
      '--prism-bubble-assistant-backdrop': assistantBackdropCss,
      '--prism-code-backdrop': codeBackdropCss,
      '--prism-control-backdrop': ctrlBackdropCss,
      '--prism-popover-backdrop': popBackdropCss,
      '--prism-border-hairline': rgbaStr(ptRgb, (isLight ? 0.10 : 0.085) * Math.max(sbEdge.bf, wsEdge.bf)),
      '--prism-border-sash': rgbaStr(ptRgb, (isLight ? 0.10 : 0.085) * Math.max(sbEdge.bf, wsEdge.bf)),
      '--prism-border-island': sbEdge.border,
      '--prism-shadow-island': sbEdge.shadow,
      '--prism-sheen': topbarEdge.sheen,
      '--prism-scroll-thumb': rgbaStr(ptRgb, isLight ? 0.24 : 0.22),
      '--prism-scroll-thumb-hover': rgbaStr(ptRgb, isLight ? 0.42 : 0.38),
      '--prism-workspace-pad': (cfg.layoutMode === 'islands' ? cfg.workspacePad : 0) + 'px',
      '--prism-island-gap': (cfg.layoutMode === 'islands' ? cfg.islandGap : 0) + 'px',
      '--prism-r-island': R.island + 'px',
      '--prism-r-ctl': R.ctl + 'px',
      '--prism-r-xs': R.xs + 'px',
      '--prism-r-topbar-pill': topbarRad,
      '--prism-r-wco': wcoRad,
      '--prism-r-left-island': leftRad,
      '--prism-r-right-island': rightRad,
      '--prism-r-workspace': workspaceRad,
      '--prism-r-composer': composerRad,
      '--prism-r-card': cardRad,
      '--prism-r-bubble-user': userBubbleRad,
      '--prism-r-bubble-assistant': assistantBubbleRad,
      '--prism-r-code-block': codeBlockRad,
      '--prism-r-control': ctrlRad,
      '--prism-r-control-pill': ctrlPillRad,
      '--prism-r-popover': popoverRad,
    };

    const edgeMap = {
      topbar: topbarEdge,
      wco: wcoEdge,
      sidebar: sbEdge,
      workspace: wsEdge,
      'right-pane': rightPaneEdge,
      composer: compEdge,
      card: cardEdge,
      'bubble-user': userBubbleEdge,
      'bubble-assistant': assistantEdge,
      'turn-card': turnCardEdge,
      'code-block': codeBlockEdge,
      control: ctrlEdge,
      popover: popEdge,
    };
    for (const [k, edge] of Object.entries(edgeMap)) {
      vars['--prism-border-' + k] = edge.border;
      vars['--prism-specular-' + k] = edge.specular;
      vars['--prism-sheen-' + k] = edge.sheen;
      vars['--prism-shadow-' + k] = edge.shadow;
      vars['--prism-box-shadow-' + k] = edge.boxShadow;
      vars['--prism-bw-' + k + '-top'] = edge.widths.top;
      vars['--prism-bw-' + k + '-right'] = edge.widths.right;
      vars['--prism-bw-' + k + '-bottom'] = edge.widths.bottom;
      vars['--prism-bw-' + k + '-left'] = edge.widths.left;
    }

    return {
      isLight,
      wcoIsAuto,
      layoutMode: cfg.layoutMode,
      sidebarListStyle: cfg.sidebarListStyle,
      assistantBlurActive: Boolean(assistantBlurPx > 0 && assistantRes.alpha < 0.98 && assistantBackdropCss !== 'none'),
      blurPx: {
        topbar: topbarBlurPx,
        wco: wcoBlurPx,
        sidebar: sbBlurPx,
        workspace: wsBlurPx,
        rightPane: rightPaneBlurPx,
        composer: compBlurPx,
        card: cardBlurPx,
        userBubble: userBubbleBlurPx,
        assistantBubble: assistantBlurPx,
        codeBlock: codeBlurPx,
        controls: ctrlBlurPx,
        popover: popBlurPx,
      },
      alphas: {
        topbar: topbarRes.alpha,
        wco: wcoRes.alpha,
        sidebar: sbRes.alpha,
        workspace: wsRes.alpha,
        rightPane: rightPaneRes.alpha,
        composer: compRes.alpha,
        card: cardRes.alpha,
        userBubble: userBubbleRes.alpha,
        assistantBubble: assistantRes.alpha,
        codeBlock: codeBlockRes.alpha,
        controls: ctrlRes.alpha,
        popover: popRes.alpha,
      },
      vars,
    };
  }

  // ── Full 12-Region CSS Builder ─────────────────────────────────────────────
  function buildGlass12Css(glassCfg, globalCfg, precomputedTok) {
    const cfg = sanitizeGlass12Config(glassCfg, globalCfg);
    if (!cfg.enabled) return '';
    const tok = precomputedTok || computeSkinTokens(cfg, globalCfg);
    const isLight = tok.isLight;
    const G12 = 'html[data-opp-glass12="1"]';
    const G12_HI = `${G12}:not(#_opp)`;
    const G12_NON_HOST = `${G12_HI}[data-ag-cs-style]:not([data-ag-cs-palette="host"])`;

    const varLines = Object.entries(tok.vars).map(([k, v]) => `  ${k}: ${v};`).join('\n');
    const out = [];

    // 0. Scoped Optical CSS Custom Properties + Ambient Deep Space Stage
    out.push(`${G12} {\n${varLines}\n  background-color: var(--prism-native-floor) !important;\n  background-image: none !important;\n}`);
    out.push(
      `${G12_HI}:not([data-has-browser-hole="true"]) body,\n${G12_HI}[data-ag-cs-style]:is([data-ag-cs-palette="obsidian"], [data-ag-cs-palette="warm"]) > body:not([data-has-browser-hole="true"]) {\n  isolation: isolate;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n}`,
      `${G12} #root, ${G12} .monaco-workbench { position: relative; z-index: 1; }`,
      `#${STAGE_ID} {\n  position: fixed !important;\n  inset: 0 !important;\n  z-index: 0 !important;\n  pointer-events: none !important;\n  overflow: hidden !important;\n  user-select: none !important;\n  -webkit-user-select: none !important;\n  contain: layout style paint;\n  background-color: ${isLight ? '#eef3fa' : '#080c14'} !important;\n  background-image: ${isLight
        ? 'radial-gradient(68% 54% at 12% 16%, rgba(56, 189, 248, 0.24), transparent 70%), radial-gradient(60% 56% at 88% 84%, rgba(20, 184, 166, 0.18), transparent 72%), radial-gradient(52% 48% at 52% 38%, rgba(37, 99, 235, 0.14), transparent 74%), linear-gradient(155deg, #f4f8ff 0%, #e7effb 52%, #edf5ff 100%)'
        : 'radial-gradient(68% 54% at 12% 16%, rgba(56, 189, 248, 0.22), transparent 70%), radial-gradient(58% 54% at 88% 84%, rgba(45, 212, 191, 0.16), transparent 72%), radial-gradient(50% 44% at 50% 42%, rgba(59, 130, 246, 0.14), transparent 74%), linear-gradient(155deg, #070b12 0%, #0b1322 50%, #09101c 100%)'} !important;\n}`,
      `#${STAGE_ID} * { pointer-events: none !important; }`,
      `${G12}[data-opp-has-hole="1"] #${STAGE_ID},\nhtml[data-has-browser-hole="true"] #${STAGE_ID} { display: none !important; }`,
      `html[data-has-browser-hole="true"],\nhtml[data-has-browser-hole="true"] body,\nbody[data-has-browser-hole="true"],\n${G12} [data-has-browser-hole="true"]${SIBLING_EXCLUDE} {\n  background-color: transparent !important;\n  background-image: none !important;\n}`
    );

    // 1. Hollow Outer Layout Wrappers (beats style.css Ch1 opaque shell/home/conv-seat rules)
    const hollowTargets = [
      `#root${NOT_HOLE}`,
      `#root > div${SIBLING_EXCLUDE}${NOT_HOLE}`,
      `.agy-shell${NOT_HOLE}`,
      `.agy-inset-shell${NOT_HOLE}`,
      `.agy-sheet:not([data-browser-occluder])${NOT_HOLE}`,
      `[data-ag-cs-home-sheet="1"]${NOT_HOLE}`,
      `[data-ag-cs-conv-seat="1"]${NOT_HOLE}`,
      `.agy-home${NOT_HOLE}`,
      `[data-testid="window-controls-reserve"]${NOT_HOLE}`,
      `div:has(> [data-testid="toggle-aux-sidebar"])${NOT_HOLE}`,
      `.agy-shell :is(div, aside).bg-sidebar:not(.surface-opaque):not(.sticky):not([style*="sticky"]):not([data-sidebar-section-drop-id]):not([data-testid="project-header"]):not([data-project-card]):not([role="menu"]):not([role="dialog"]):not([role="listbox"])${NOT_HOLE}`,
    ];
    out.push(
      `${G12_HI},\n${G12_NON_HOST},\n${G12_HI} :is(.agy-shell, .agy-inset-shell)${NOT_HOLE} {\n  --shell-canvas: transparent !important;\n}`,
      hollowTargets.map((s) => `${G12_HI} ${s}`).join(',\n') +
      `,\n${G12_NON_HOST} :is(.agy-shell, .agy-inset-shell, .agy-sheet:not([data-browser-occluder]), [data-ag-cs-home-sheet="1"], [data-ag-cs-conv-seat="1"], .agy-home, [data-testid="window-controls-reserve"], div:has(> [data-testid="toggle-aux-sidebar"]))${NOT_HOLE}` +
      ` {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n}`
    );

    // 2. Topbar & WCO (preserving -webkit-app-region: no-drag !important on #opp-topbar-group / #opp-launcher-btn / #opp-weather-btn)
    out.push(
      `${G12} [data-testid="title-menu-bar"]${NOT_HOLE},\n${G12} .monaco-workbench .part.titlebar${NOT_HOLE} {\n  position: relative !important;\n  isolation: isolate;\n  overflow: visible !important;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n  border-radius: var(--prism-r-topbar-pill) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-topbar) !important;\n  border-width: var(--prism-bw-topbar-top) var(--prism-bw-topbar-right) var(--prism-bw-topbar-bottom) var(--prism-bw-topbar-left) !important;\n  box-shadow: var(--prism-box-shadow-topbar) !important;\n  -webkit-app-region: drag;\n}`,
      `${G12}[data-opp-g12-tb="1"] [data-testid="pane-titlebar-toolbar"]${NOT_HOLE} {\n  position: relative !important;\n  isolation: isolate;\n  overflow: visible !important;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n  border: 0 !important;\n  box-shadow: none !important;\n}`,
      `${G12} [data-testid="title-menu-bar"]${NOT_HOLE}::before,\n${G12} .monaco-workbench .part.titlebar${NOT_HOLE}::before,\n${G12}[data-opp-g12-tb="1"] [data-testid="pane-titlebar-toolbar"]${NOT_HOLE}::before {\n  content: "" !important;\n  position: absolute !important;\n  inset: 0 !important;\n  z-index: -1 !important;\n  border-radius: inherit !important;\n  pointer-events: none !important;\n  background-color: var(--prism-surface-topbar) !important;\n  background-image: var(--prism-sheen-topbar) !important;\n  backdrop-filter: var(--prism-topbar-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-topbar-backdrop) !important;\n  box-shadow: inset 0 1px 0 var(--prism-specular-topbar) !important;\n}`,
      `${G12}[data-opp-g12-tb="1"] [data-testid="pane-titlebar-toolbar"]${NOT_HOLE}::before {\n  border-radius: var(--prism-r-topbar-pill) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-topbar) !important;\n  border-width: var(--prism-bw-topbar-top) var(--prism-bw-topbar-right) var(--prism-bw-topbar-bottom) var(--prism-bw-topbar-left) !important;\n  box-shadow: var(--prism-box-shadow-topbar) !important;\n}`,
      `${G12}[data-opp-g12-tb="1"][data-opp-g12-wco="1"] [data-testid="pane-titlebar-toolbar"]:has([data-testid="toggle-aux-sidebar"]):not([data-opp-g12-no-wco-pad="1"])${NOT_HOLE}::before {\n  right: 98px !important;\n}`,
      `${G12} #opp-topbar-group, ${G12} #opp-topbar-group *, ${G12} #opp-launcher-btn, ${G12} #opp-launcher-btn *, ${G12} #opp-weather-btn, ${G12} #opp-weather-btn *,\n${G12} [data-testid="title-menu-bar"] :is(button, a, input, [role="button"], [role="menuitem"], [role="tab"], [data-testid="title-menu-bar-item"]),\n${G12} [data-testid="pane-titlebar-toolbar"] :is(button, a, [role="button"]),\n${G12} [data-testid="custom-window-controls"] :is(button, [role="button"]) {\n  -webkit-app-region: no-drag !important;\n  app-region: no-drag !important;\n}`,
      `${G12} :is(.window-controls-container, [data-testid="window-controls"], .monaco-workbench .part.titlebar > .titlebar-container > .titlebar-right .window-controls-container)${NOT_HOLE} {\n  position: relative !important;\n  isolation: isolate;\n  background-color: var(--prism-surface-wco) !important;\n  background-image: var(--prism-sheen-wco) !important;\n  backdrop-filter: var(--prism-wco-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-wco-backdrop) !important;\n  border-radius: var(--prism-r-wco) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-wco) !important;\n  border-width: var(--prism-bw-wco-top) var(--prism-bw-wco-right) var(--prism-bw-wco-bottom) var(--prism-bw-wco-left) !important;\n  box-shadow: var(--prism-box-shadow-wco) !important;\n  -webkit-app-region: no-drag;\n}`,
      tok.wcoIsAuto
        ? `${G12} [data-testid="custom-window-controls"]${NOT_HOLE} {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n  border: 0 !important;\n  border-radius: 0 !important;\n  box-shadow: none !important;\n  -webkit-app-region: no-drag;\n}`
        : `${G12} [data-testid="custom-window-controls"]${NOT_HOLE} {\n  background-color: var(--prism-surface-wco) !important;\n  background-image: var(--prism-sheen-wco) !important;\n  backdrop-filter: var(--prism-wco-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-wco-backdrop) !important;\n  border-radius: var(--prism-r-wco) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-wco) !important;\n  border-width: var(--prism-bw-wco-top) var(--prism-bw-wco-right) var(--prism-bw-wco-bottom) var(--prism-bw-wco-left) !important;\n  box-shadow: var(--prism-box-shadow-wco) !important;\n  -webkit-app-region: no-drag;\n}`
    );

    // 3. Left Sidebar ::before Carrier + Sticky Headers + Project Cards + 4 List Styles
    const SB_CARRIERS = [
      `[data-testid="sidebar-split"] > div:first-child${NOT_HOLE}`,
      `.agy-sidebar:not([data-testid="sidebar-split"] > div:first-child *)${NOT_HOLE}`,
      `aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *):not(.agy-sidebar *):not([data-testid="sidebar-split"] > div:first-child *)${NOT_HOLE}`,
      `.monaco-workbench .part.activitybar${NOT_HOLE}`,
      `.monaco-workbench .part.sidebar${NOT_HOLE}`,
    ];
    const LEFT_SB_SCOPE = ':is([data-testid="sidebar-split"] > div:first-child, .agy-sidebar, aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *))';
    // Zero-specificity dialog/popover descendant guard (agy-wallpaper-prism v2.4.4 Issue #22)
    const STICKY_DIALOG_EXCLUDE = `:where(${DIALOG_DESCENDANT_EXCLUDE}):not(:where([aria-modal="true"] *, [data-radix-dialog-content] *, [data-base-ui-portal] *, dialog *))`;
    const SB_STICKY = `${LEFT_SB_SCOPE} :is([data-testid="section-header"], [data-testid="pinned-section-header"], [data-testid="coordinator-section-header"], .ag-prism-ag-header, [data-sidebar-section-drop-id]:is(.bg-sidebar, :has([data-testid="section-header"])), [data-index][style*="sticky"], [style*="position: sticky"], [style*="position:sticky"]):not(:has([data-testid="project-header"])):not(:has([data-project-card]))${STICKY_DIALOG_EXCLUDE}`;
    const SB_PROJ = ':is(button[data-testid="project-header"], [data-project-card="true"], .ag-prism-ag-folder-head)';
    const SB_STYLE = (s) => `${G12}[data-prism-sidebar-style="${s}"]`;

    out.push(
      SB_CARRIERS.map((s) => `${G12} ${s}`).join(',\n') +
      ` {\n  position: relative !important;\n  isolation: isolate;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      SB_CARRIERS.map((s) => `${G12} ${s}::before`).join(',\n') +
      ` {\n  content: "" !important;\n  position: absolute !important;\n  inset: 0 !important;\n  z-index: -1 !important;\n  border-radius: inherit !important;\n  pointer-events: none !important;\n  contain: layout style paint;\n  transform: translateZ(0);\n  background-color: var(--prism-surface-sidebar) !important;\n  background-image: var(--prism-sheen-sidebar) !important;\n  backdrop-filter: var(--prism-sidebar-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-sidebar-backdrop) !important;\n  box-shadow: inset 0 1px 0 var(--prism-specular-sidebar) !important;\n}`,
      `${G12} ${LEFT_SB_SCOPE} :is(.bg-sidebar, [data-testid="conversation-list-sidebar"])${NOT_HOLE} {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n}`,
      `${G12} ${SB_STICKY} {\n  position: relative;\n  isolation: isolate;\n  background-color: transparent !important;\n  border-radius: var(--prism-r-ctl) !important;\n}`,
      `${G12} ${SB_STICKY}::before {\n  content: "";\n  position: absolute;\n  inset: 0;\n  z-index: -1;\n  border-radius: var(--prism-r-ctl) !important;\n  pointer-events: none;\n  background-color: var(--prism-surface-sticky-sidebar) !important;\n  background-image: var(--prism-sheen-sidebar) !important;\n  backdrop-filter: var(--prism-sticky-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-sticky-backdrop) !important;\n  border: 1px solid var(--prism-border-sidebar) !important;\n}`,
      `${G12} ${SB_PROJ} {\n  position: relative !important;\n  isolation: isolate;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  border-radius: var(--prism-r-ctl) !important;\n}`,
      `${G12} ${SB_PROJ}::before {\n  content: "";\n  position: absolute;\n  inset: 0;\n  z-index: -1;\n  border-radius: inherit;\n  pointer-events: none;\n  background-color: var(--prism-surface-sidebar-deep) !important;\n  background-image: var(--prism-sheen-sidebar) !important;\n  border: 1px solid var(--prism-border-sidebar) !important;\n}`,
      `${G12} ${LEFT_SB_SCOPE} :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row):hover:not([data-selected="true"]) {\n  background-color: var(--prism-sidebar-muted) !important;\n  border-radius: var(--prism-r-ctl) !important;\n}`,
      `${G12} ${LEFT_SB_SCOPE} :is([data-testid="conversation-row-sidebar"], .agy-sidebar-row)[data-selected="true"] {\n  background-color: var(--prism-surface-selected, var(--prism-accent-soft)) !important;\n  border-radius: var(--prism-r-ctl) !important;\n}`
    );

    // Sidebar 4 List Styles (capsule | underline | accordion | tree)
    out.push(
      `${SB_STYLE('capsule')} ${SB_STICKY} {\n  padding-bottom: 3px !important;\n  box-sizing: border-box !important;\n}`,
      `${SB_STYLE('capsule')} ${SB_STICKY}::before {\n  inset: 0 0 3px 0;\n}`,
      `${SB_STYLE('underline')} ${SB_STICKY}::before,\n${SB_STYLE('underline')} ${SB_PROJ}::before {\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  border: none !important;\n  border-bottom: 1px solid var(--prism-border-sidebar) !important;\n  border-radius: 0px !important;\n}`,
      `${SB_STYLE('accordion')} ${SB_STICKY}::before,\n${SB_STYLE('accordion')} ${SB_PROJ}::before {\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  border: none !important;\n  box-shadow: none !important;\n}`,
      `${SB_STYLE('accordion')} ${SB_PROJ}::after {\n  content: ""; position: absolute; right: 10px; top: 50%; width: 6px; height: 6px;\n  border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;\n  opacity: 0.55; pointer-events: none; transform: translateY(-60%) rotate(-45deg);\n}`,
      `${SB_STYLE('accordion')} ${SB_PROJ}[aria-expanded="true"]::after { transform: translateY(-70%) rotate(45deg); opacity: 0.9; border-color: var(--prism-accent); }`,
      `${SB_STYLE('tree')} ${SB_STICKY}::before,\n${SB_STYLE('tree')} ${SB_PROJ}::before {\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  border: none !important;\n  border-radius: 4px !important;\n}`,
      `${SB_STYLE('tree')} ${SB_STICKY}::before { border-bottom: 1px solid var(--prism-border-sidebar) !important; border-radius: 0px !important; }`,
      `${SB_STYLE('tree')} ${SB_PROJ}::after {\n  content: ""; order: -1; flex-shrink: 0; width: 5px; height: 5px; margin: 0 6px 0 2px;\n  border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;\n  opacity: 0.6; pointer-events: none; transform: rotate(-45deg);\n}`,
      `${SB_STYLE('tree')} ${SB_PROJ}[aria-expanded="true"]::after { transform: rotate(45deg); opacity: 0.9; }`
    );

    // 4. Right Pane ::before Carrier + Hollow Bodies + [data-ag-vtabs-strip="1"] High-Specificity Glass Rail
    const RP_CARRIERS = [
      `[data-testid="aux-pane-split"] > :is(div, aside, section):last-child:not(:first-child):not([hidden]):not([aria-hidden="true"])${NOT_HOLE}`,
      `[data-ag-vtabs-host]:not([data-testid="aux-pane-split"] > :last-child *)${NOT_HOLE}`,
      `.monaco-workbench .part.auxiliarybar${NOT_HOLE}`,
    ];
    out.push(
      RP_CARRIERS.map((s) => `${G12} ${s}`).join(',\n') +
      ` {\n  position: relative !important;\n  isolation: isolate;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      RP_CARRIERS.map((s) => `${G12} ${s}::before`).join(',\n') +
      ` {\n  content: "" !important;\n  position: absolute !important;\n  inset: 0 !important;\n  z-index: -1 !important;\n  border-radius: inherit !important;\n  pointer-events: none !important;\n  contain: layout style paint;\n  transform: translateZ(0);\n  background-color: var(--prism-surface-right-pane) !important;\n  background-image: var(--prism-sheen-right-pane) !important;\n  backdrop-filter: var(--prism-right-pane-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-right-pane-backdrop) !important;\n  box-shadow: inset 0 1px 0 var(--prism-specular-right-pane) !important;\n}`,
      `${G12} :is([data-testid="aux-pane-split"] > :last-child, [data-ag-vtabs-host]) :is([data-side-panel-body], [data-side-panel-strip], [data-ag-vtabs-body], [data-ag-vtabs-body-slot])${NOT_HOLE} {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n}`,
      `${G12}[data-ag-cs-style][data-ag-cs-side-panel-vertical-tabs="on"] [data-ag-vtabs-strip="1"]:not([data-has-browser-hole="true"]),\n${G12_HI} :is([data-ag-vtabs-host], [data-testid="aux-pane-split"]) [data-ag-vtabs-strip="1"]:not([data-has-browser-hole="true"]) {\n  background-color: var(--prism-surface-right-pane-strip, var(--prism-surface-right-pane)) !important;\n  background-image: var(--prism-sheen-right-pane) !important;\n  border-left: 1px solid var(--prism-border-right-pane) !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n  box-shadow: inset 1px 0 0 var(--prism-specular-right-pane) !important;\n}`
    );

    // 5. Workspace ::before Carrier + Hollow conversation-view / header
    const WS_CARRIERS = [
      `[data-testid="aux-pane-split"] > :is(div, main, section):first-child${NOT_HOLE}`,
      `.agy-shell > main${NOT_HOLE}`,
    ];
    out.push(
      WS_CARRIERS.map((s) => `${G12} ${s}`).join(',\n') +
      ` {\n  position: relative !important;\n  isolation: isolate;\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      WS_CARRIERS.map((s) => `${G12} ${s}::before`).join(',\n') +
      ` {\n  content: "" !important;\n  position: absolute !important;\n  inset: 0 !important;\n  z-index: -1 !important;\n  border-radius: inherit !important;\n  pointer-events: none !important;\n  contain: layout style paint;\n  transform: translateZ(0);\n  background-color: var(--prism-surface-chat) !important;\n  background-image: var(--prism-sheen-workspace) !important;\n  backdrop-filter: var(--prism-chat-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-chat-backdrop) !important;\n  box-shadow: inset 0 1px 0 var(--prism-specular-workspace) !important;\n}`,
      `${G12_HI} :is([data-testid="conversation-view"], [data-main-content-header])${NOT_HOLE} {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      `${G12_HI} [data-testid="conversation-view"]${NOT_HOLE}::before {\n  background: none !important;\n  opacity: 0 !important;\n}`
    );

    // Islands vs Flush Framing
    if (cfg.layoutMode === 'islands') {
      out.push(
        `${G12_HI}[data-prism-layout="islands"] .agy-shell {\n  padding: var(--prism-workspace-pad) !important;\n  gap: var(--prism-island-gap) !important;\n  box-sizing: border-box !important;\n}`,
        `${G12_HI}[data-prism-layout="islands"] :is([data-testid="sidebar-split"], [data-testid="aux-pane-split"], [data-testid="aux-pane-split"][data-ag-cs-aux-dual="1"]) > div:nth-child(2):not([data-sash-handle]) {\n  width: var(--prism-island-gap) !important;\n  background: transparent !important;\n  border: none !important;\n}`,
        `${G12_HI}[data-prism-layout="islands"] :is([data-testid="sidebar-split"] > div:first-child, .agy-sidebar, aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *))${NOT_HOLE} {\n  border-radius: var(--prism-r-left-island) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-sidebar) !important;\n  border-width: var(--prism-bw-sidebar-top) var(--prism-bw-sidebar-right) var(--prism-bw-sidebar-bottom) var(--prism-bw-sidebar-left) !important;\n  box-shadow: var(--prism-box-shadow-sidebar) !important;\n}`,
        `${G12_HI}[data-prism-layout="islands"] :is([data-testid="aux-pane-split"] > :is(div, main, section):first-child, .agy-shell > main)${NOT_HOLE} {\n  border-radius: var(--prism-r-workspace) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-workspace) !important;\n  border-width: var(--prism-bw-workspace-top) var(--prism-bw-workspace-right) var(--prism-bw-workspace-bottom) var(--prism-bw-workspace-left) !important;\n  box-shadow: var(--prism-box-shadow-workspace) !important;\n}`,
        `${G12_HI}[data-prism-layout="islands"] :is([data-testid="aux-pane-split"] > :is(div, aside, section):last-child:not(:first-child):not([hidden]):not([aria-hidden="true"]), [data-ag-vtabs-host]:not([data-testid="aux-pane-split"] > :last-child *))${NOT_HOLE} {\n  border-radius: var(--prism-r-right-island) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-right-pane) !important;\n  border-width: var(--prism-bw-right-pane-top) var(--prism-bw-right-pane-right) var(--prism-bw-right-pane-bottom) var(--prism-bw-right-pane-left) !important;\n  box-shadow: var(--prism-box-shadow-right-pane) !important;\n}`,
        `${G12_HI}[data-prism-layout="islands"] [data-ag-vtabs-strip="1"]:not([data-has-browser-hole="true"]) {\n  border-top-right-radius: var(--prism-r-right-island) !important;\n  border-bottom-right-radius: var(--prism-r-right-island) !important;\n}`
      );
    } else {
      out.push(
        `${G12_HI}[data-prism-layout="flush"] :is([data-testid="sidebar-split"], [data-testid="aux-pane-split"], [data-testid="aux-pane-split"][data-ag-cs-aux-dual="1"]) > div:nth-child(2):not([data-sash-handle]) {\n  width: 1px !important;\n  background-color: var(--prism-border-sash) !important;\n}`,
        `${G12_HI}[data-prism-layout="flush"] :is([data-testid="sidebar-split"] > div:first-child, .agy-sidebar, aside[data-side-panel-body]:not(.agy-sheet *):not([data-testid="aux-pane-split"] *))${NOT_HOLE} {\n  border-right: var(--prism-bw-sidebar-right, 1px) solid var(--prism-border-sidebar) !important;\n  border-radius: 0px !important;\n}`,
        `${G12_HI}[data-prism-layout="flush"] :is([data-testid="aux-pane-split"] > :is(div, aside, section):last-child:not(:first-child):not([hidden]):not([aria-hidden="true"]), [data-ag-vtabs-host]:not([data-testid="aux-pane-split"] > :last-child *))${NOT_HOLE} {\n  border-left: var(--prism-bw-right-pane-left, 1px) solid var(--prism-border-right-pane) !important;\n  border-radius: 0px !important;\n}`
      );
    }

    // 6. Composer (single-carrier .surface-composer-card compatible with Ch1 & Hakimi pet dock overflow: visible)
    out.push(
      `${G12_HI} :is([data-testid="agent-input-box"], #antigravity\\.agentSidePanelInputBox) {\n  overflow: visible !important;\n}`,
      `${G12_HI} .surface-composer-card {\n  overflow: visible !important;\n  background-color: var(--prism-surface-composer) !important;\n  background-image: var(--prism-sheen-composer) !important;\n  backdrop-filter: var(--prism-composer-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-composer-backdrop) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-composer, var(--prism-border-card)) !important;\n  border-width: var(--prism-bw-composer-top) var(--prism-bw-composer-right) var(--prism-bw-composer-bottom) var(--prism-bw-composer-left) !important;\n  border-radius: var(--prism-r-composer) !important;\n  box-shadow: var(--prism-box-shadow-composer) !important;\n}`
    );

    // 7. Card
    out.push(
      `${G12} :is([data-testid="customization-card"], .agy-spotlight-card, [data-testid="marketplace-bundles-banner"], .agy-takeover-card, .surface-opaque.bg-background, .agy-callout, [data-testid="ask-question-option"], [data-testid="step-plan"])${SIBLING_EXCLUDE} {\n  background-color: var(--prism-surface-card) !important;\n  background-image: var(--prism-sheen-card) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-card) !important;\n  border-width: var(--prism-bw-card-top) var(--prism-bw-card-right) var(--prism-bw-card-bottom) var(--prism-bw-card-left) !important;\n  border-radius: var(--prism-r-card) !important;\n  backdrop-filter: var(--prism-card-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-card-backdrop) !important;\n  box-shadow: var(--prism-box-shadow-card) !important;\n}`
    );

    // 8. User Bubble
    out.push(
      `${G12_HI} :is([data-testid="user-message-bubble"], .agy-user-bubble, .msg-user) {\n  background-color: var(--prism-surface-bubble-user) !important;\n  background-image: var(--prism-sheen-bubble-user, none) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-bubble-user) !important;\n  border-width: var(--prism-bw-bubble-user-top) var(--prism-bw-bubble-user-right) var(--prism-bw-bubble-user-bottom) var(--prism-bw-bubble-user-left) !important;\n  border-radius: var(--prism-r-bubble-user) !important;\n  backdrop-filter: var(--prism-bubble-user-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-bubble-user-backdrop) !important;\n  box-shadow: var(--prism-box-shadow-bubble-user) !important;\n}`,
      `${G12_HI} .agy-user-bubble-header {\n  background-color: transparent !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`
    );

    // 9. Assistant Bubble + Nested CodeBlock Blur Suppression
    out.push(
      `${G12_HI} :is([data-testid="planner-response-text"], .msg-agent) {\n  background-color: var(--prism-surface-bubble-assistant) !important;\n  background-image: var(--prism-sheen-bubble-assistant, none) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-bubble-assistant, transparent) !important;\n  border-width: var(--prism-bw-bubble-assistant-top) var(--prism-bw-bubble-assistant-right) var(--prism-bw-bubble-assistant-bottom) var(--prism-bw-bubble-assistant-left) !important;\n  border-radius: var(--prism-r-bubble-assistant) !important;\n  backdrop-filter: var(--prism-bubble-assistant-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-bubble-assistant-backdrop) !important;\n  box-shadow: var(--prism-box-shadow-bubble-assistant) !important;\n}`,
      `${G12_HI} :is([data-testid="artifact-card"], .artifact-card, [data-testid="changed-files-card-header"], .files-changed-header) {\n  background-color: var(--prism-surface-turn-card) !important;\n  background-image: var(--prism-sheen-turn-card, none) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-turn-card) !important;\n  border-width: var(--prism-bw-turn-card-top) var(--prism-bw-turn-card-right) var(--prism-bw-turn-card-bottom) var(--prism-bw-turn-card-left) !important;\n  border-radius: var(--prism-r-bubble-assistant) !important;\n  backdrop-filter: var(--prism-bubble-assistant-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-bubble-assistant-backdrop) !important;\n  box-shadow: var(--prism-box-shadow-turn-card) !important;\n}`
    );
    if (tok.assistantBlurActive) {
      out.push(
        `${G12_HI} :is([data-testid="planner-response-text"], .msg-agent) {\n  --prism-code-backdrop: none !important;\n}`,
        `${G12_HI} :is([data-testid="planner-response-text"], .msg-agent) :is(pre, .code-block, .md-code-block, pre > div.rounded-xl.border, pre > div:has(:is([data-testid="code-block-preview-toggle"], [data-testid="markdown-code-block-preview"]))) {\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`
      );
    }

    // 10. Code Block & Markdown Tables (single-frame <pre> hollowing; inline code stays zero-blur)
    out.push(
      `${G12_HI} pre:has(> div.rounded-xl.border),\n${G12_HI} pre:has(> div :is([data-testid="code-block-preview-toggle"], [data-testid="markdown-code-block-preview"])) {\n  background: transparent !important;\n  background-color: transparent !important;\n  background-image: none !important;\n  border: none !important;\n  box-shadow: none !important;\n  padding: 0 !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      `${G12_HI} pre:not(:has(> div.rounded-xl.border)):not(:has(> div :is([data-testid="code-block-preview-toggle"], [data-testid="markdown-code-block-preview"]))),\n${G12_HI} pre > div.rounded-xl.border,\n${G12_HI} pre > div:has(:is([data-testid="code-block-preview-toggle"], [data-testid="markdown-code-block-preview"])),\n${G12_HI} :is(.code-block, .md-code-block):not(:has(> div.rounded-xl.border)):not(:has(> div :is([data-testid="code-block-preview-toggle"], [data-testid="markdown-code-block-preview"]))):not(pre > div *) {\n  background-color: var(--prism-surface-code-block) !important;\n  background-image: var(--prism-sheen-code-block, none) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-code-block) !important;\n  border-width: var(--prism-bw-code-block-top) var(--prism-bw-code-block-right) var(--prism-bw-code-block-bottom) var(--prism-bw-code-block-left) !important;\n  border-radius: var(--prism-r-code-block) !important;\n  box-shadow: var(--prism-box-shadow-code-block) !important;\n  backdrop-filter: var(--prism-code-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-code-backdrop) !important;\n}`,
      `${G12_HI} :is(.agy-md-table, .md-table-frame) {\n  background-color: var(--prism-surface-code-block) !important;\n  border: 1px solid var(--prism-border-code-block) !important;\n  border-radius: var(--prism-r-code-block) !important;\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`,
      `${G12_HI} :is(code:not(pre code), pre code, .md-code-block pre) {\n  backdrop-filter: none !important;\n  -webkit-backdrop-filter: none !important;\n}`
    );

    // 11. Controls
    const CTL_GUARD = `:not([data-opp-owned="1"]):not([data-opp-owned="1"] *)${DIALOG_DESCENDANT_EXCLUDE}`;
    out.push(
      `${G12} :is(.agy-button-secondary, .agy-button-outline, input.agy-field, textarea.agy-textarea, .agy-select-trigger, [data-slot="toggle-group"])${CTL_GUARD} {\n  background-color: var(--prism-surface-control) !important;\n  color: var(--prism-fg) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-control) !important;\n  border-width: var(--prism-bw-control-top) var(--prism-bw-control-right) var(--prism-bw-control-bottom) var(--prism-bw-control-left) !important;\n  border-radius: var(--prism-r-control) !important;\n  box-shadow: var(--prism-box-shadow-control) !important;\n  backdrop-filter: var(--prism-control-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-control-backdrop) !important;\n}`,
      `${G12} .agy-button-ghost${CTL_GUARD} {\n  background-color: transparent !important;\n  color: var(--prism-fg) !important;\n  border-radius: var(--prism-r-control) !important;\n}`,
      `${G12} .agy-button-primary${CTL_GUARD} {\n  background-color: var(--prism-accent) !important;\n  color: var(--prism-accent-fg) !important;\n  border-color: var(--prism-accent-border) !important;\n  border-radius: var(--prism-r-control) !important;\n}`,
      `${G12} .agy-aux-tab${CTL_GUARD} {\n  background-color: transparent !important;\n  color: var(--prism-fg-muted) !important;\n  border-radius: var(--prism-r-control) !important;\n}`,
      `${G12} .agy-aux-tab:is([aria-selected="true"], [data-selected="true"], [data-active="true"], .active)${CTL_GUARD} {\n  background-color: var(--prism-surface-control-active) !important;\n  color: var(--prism-fg) !important;\n  border-color: var(--prism-accent-border) !important;\n}`,
      `${G12} [data-testid="voice-live-pill"]${CTL_GUARD} {\n  background-color: var(--prism-accent) !important;\n  color: var(--prism-accent-fg) !important;\n  border: 1px solid var(--prism-accent-border) !important;\n  border-radius: var(--prism-r-control-pill) !important;\n}`,
      `${G12} [data-testid="overlay-scrollbar-thumb"] {\n  background-color: var(--prism-scroll-thumb) !important;\n  border-radius: 999px !important;\n}`
    );

    // 12. Popover & Menus
    const POP_SEL = [
      '.agy-dialog',
      '.settings-modal-container',
      '[role="dialog"]:not(#opp-settings-backdrop):not(#gemini-neko-observer-modal):not(#gemini-neko-daily-modal):not([data-testid="media-modal"])',
      '[role="menu"]:not([data-opp-owned="1"]):not(.agy-overlay [role="menu"])',
      '[data-testid="context-menu-popup"]',
      '[data-testid="context-menu-submenu-popup"]',
      '[data-testid="permissions-menu"]',
      '[data-testid="side-question-panel"]',
      '.agy-overlay:not([data-opp-owned="1"]):not([data-testid="model-selector-panel"])',
    ].map((s) => `${G12_HI} ${s}`).join(',\n');
    out.push(
      `${POP_SEL} {\n  background-color: var(--prism-surface-popover) !important;\n  background-image: var(--prism-sheen-popover) !important;\n  backdrop-filter: var(--prism-popover-backdrop) !important;\n  -webkit-backdrop-filter: var(--prism-popover-backdrop) !important;\n  border-style: solid !important;\n  border-color: var(--prism-border-popover) !important;\n  border-width: var(--prism-bw-popover-top) var(--prism-bw-popover-right) var(--prism-bw-popover-bottom) var(--prism-bw-popover-left) !important;\n  border-radius: var(--prism-r-popover) !important;\n  box-shadow: var(--prism-box-shadow-popover) !important;\n}`,
      `${G12_HI} :is(.agy-overlay:not([data-opp-owned="1"]):not([data-hover-card-popup]):not([data-testid="model-selector-panel"]), [data-testid="permissions-menu"], [data-testid="context-menu-popup"], [data-testid="context-menu-submenu-popup"])::before {\n  content: none !important;\n  display: none !important;\n}`
    );

    return out.join('\n');
  }

  // ── Controller Lifecycle ───────────────────────────────────────────────────
  function createGlass12Controller(opts = {}) {
    const doc = opts.doc || (G && G.document) || null;
    const win = opts.win || G || null;
    let destroyed = false;
    let curGlassCfg = createDefaultGlass12Config();
    let curGlobalCfg = {};
    let curTokens = computeSkinTokens(curGlassCfg, curGlobalCfg);
    let themeMo = null;
    let lastSig = '';

    const ensureStage = () => {
      if (!doc || destroyed) return null;
      let stage = doc.getElementById(STAGE_ID);
      if (!stage) {
        stage = doc.createElement('div');
        stage.id = STAGE_ID;
        stage.setAttribute('data-opp-owned', '1');
        stage.setAttribute('data-ag-no-i18n', '1');
        stage.setAttribute('data-ag-i18n-skip', '1');
        stage.setAttribute('aria-hidden', 'true');
        const host = doc.body || doc.documentElement;
        if (host) {
          if (host.firstChild && typeof host.insertBefore === 'function') {
            host.insertBefore(stage, host.firstChild);
          } else {
            host.appendChild(stage);
          }
        }
      }
      return stage;
    };

    const ensureStyleEl = () => {
      if (!doc || destroyed) return null;
      let st = doc.getElementById(STYLE_ID);
      if (!st) {
        st = doc.createElement('style');
        st.id = STYLE_ID;
        (doc.head || doc.documentElement).appendChild(st);
      }
      return st;
    };

    const syncThemeObserver = () => {
      if (destroyed || themeMo || !doc || !win || typeof win.MutationObserver !== 'function') return;
      try {
        themeMo = new win.MutationObserver(() => {
          if (destroyed || !curGlassCfg.enabled) return;
          const nextTok = computeSkinTokens(curGlassCfg, curGlobalCfg, null, doc);
          if (nextTok.isLight !== curTokens.isLight) {
            apply(curGlassCfg, curGlobalCfg);
          }
        });
        if (doc.documentElement) {
          themeMo.observe(doc.documentElement, {
            attributes: true,
            attributeFilter: ['data-ag-cs-theme', 'data-theme', 'class'],
          });
        }
        if (doc.body) {
          themeMo.observe(doc.body, {
            attributes: true,
            attributeFilter: ['data-theme', 'data-agy-theme', 'class'],
          });
        }
      } catch {}
    };

    const setRootFlag = (rootEl, name, on) => {
      if (!rootEl) return;
      if (on) {
        if (rootEl.getAttribute?.(name) !== '1') rootEl.setAttribute?.(name, '1');
      } else if (rootEl.hasAttribute?.(name)) {
        rootEl.removeAttribute?.(name);
      }
    };
    const syncRootLayoutFlags = () => {
      const rootEl = doc && doc.documentElement;
      if (!rootEl || !doc?.querySelector) return;
      setRootFlag(rootEl, 'data-opp-g12-tb', !doc.querySelector('[data-testid="title-menu-bar"]'));
      const hasWco = Boolean(doc.querySelector('[data-testid="custom-window-controls"]'));
      setRootFlag(rootEl, 'data-opp-g12-wco', hasWco);
      setRootFlag(rootEl, 'data-opp-has-hole', Boolean(doc.querySelector('[data-has-browser-hole="true"]')));
      if (hasWco && typeof doc.querySelectorAll === 'function') {
        const curWin = (doc && doc.defaultView) || win || G;
        const winW = Number(curWin?.innerWidth) || 0;
        const tbs = doc.querySelectorAll('[data-testid="pane-titlebar-toolbar"]');
        for (let i = 0; i < tbs.length; i += 1) {
          const tb = tbs[i];
          let notNextToWco = false;
          try {
            const r = tb.getBoundingClientRect?.();
            const cs = curWin?.getComputedStyle?.(tb);
            const pr = cs ? parseFloat(cs.paddingRight) || 0 : 0;
            if (r && r.width > 0 && winW > 0 && (winW - r.right > 140 || pr < 48)) {
              notNextToWco = true;
            }
          } catch {}
          setRootFlag(tb, 'data-opp-g12-no-wco-pad', notNextToWco);
        }
      }
    };

    function apply(glassCfg, globalCfg) {
      if (destroyed) return getState();
      curGlobalCfg = isPlainObj(globalCfg) ? { ...globalCfg } : {};
      curGlassCfg = sanitizeGlass12Config(glassCfg, curGlobalCfg);
      const rootEl = doc && doc.documentElement;

      if (!curGlassCfg.enabled) {
        lastSig = 'off';
        if (rootEl) {
          rootEl.removeAttribute?.('data-opp-glass12');
          rootEl.removeAttribute?.('data-prism-layout');
          rootEl.removeAttribute?.('data-prism-sidebar-style');
          rootEl.removeAttribute?.('data-opp-g12-tb');
          rootEl.removeAttribute?.('data-opp-g12-wco');
          rootEl.removeAttribute?.('data-opp-has-hole');
        }
        doc?.getElementById?.(STYLE_ID)?.remove?.();
        doc?.getElementById?.(STAGE_ID)?.remove?.();
        curTokens = computeSkinTokens(curGlassCfg, curGlobalCfg, null, doc);
        return getState();
      }

      curTokens = computeSkinTokens(curGlassCfg, curGlobalCfg, null, doc);
      const css = buildGlass12Css(curGlassCfg, curGlobalCfg, curTokens);
      const sig = `${curTokens.isLight ? 'L' : 'D'}:${css.length}:${JSON.stringify(curTokens.vars)}`;

      if (rootEl) {
        if (rootEl.getAttribute?.('data-opp-glass12') !== '1') rootEl.setAttribute('data-opp-glass12', '1');
        if (rootEl.getAttribute?.('data-prism-layout') !== curGlassCfg.layoutMode) rootEl.setAttribute('data-prism-layout', curGlassCfg.layoutMode);
        if (rootEl.getAttribute?.('data-prism-sidebar-style') !== curGlassCfg.sidebarListStyle) rootEl.setAttribute('data-prism-sidebar-style', curGlassCfg.sidebarListStyle);
      }
      syncRootLayoutFlags();

      ensureStage();
      const st = ensureStyleEl();
      if (st && (lastSig !== sig || st.textContent !== css)) {
        st.textContent = css;
        lastSig = sig;
      }
      syncThemeObserver();
      return getState();
    }

    function getState() {
      return {
        destroyed,
        enabled: Boolean(curGlassCfg.enabled),
        preset: curGlassCfg.preset,
        layoutMode: curGlassCfg.layoutMode,
        sidebarListStyle: curGlassCfg.sidebarListStyle,
        isLight: Boolean(curTokens.isLight),
        config: curGlassCfg,
        tokens: curTokens,
      };
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      try {
        themeMo?.disconnect?.();
      } catch {}
      themeMo = null;
      const rootEl = doc && doc.documentElement;
      if (rootEl) {
        rootEl.removeAttribute?.('data-opp-glass12');
        rootEl.removeAttribute?.('data-prism-layout');
        rootEl.removeAttribute?.('data-prism-sidebar-style');
        rootEl.removeAttribute?.('data-opp-g12-tb');
        rootEl.removeAttribute?.('data-opp-g12-wco');
        rootEl.removeAttribute?.('data-opp-has-hole');
      }
      doc?.getElementById?.(STYLE_ID)?.remove?.();
      doc?.getElementById?.(STAGE_ID)?.remove?.();
    }

    return {
      apply,
      syncLayoutFlags: syncRootLayoutFlags,
      getState,
      destroy,
    };
  }

  return {
    STYLE_ID,
    STAGE_ID,
    REGION_IDS,
    REGION_META,
    GLASS_STYLES,
    ZERO_BLUR_BY_DEFAULT_REGIONS,
    SIDEBAR_LIST_STYLES,
    BORDER_STYLES,
    LAYOUT_MODES,
    SCENE_PRESETS,
    PALETTES,
    SIBLING_EXCLUDE,
    NOT_HOLE,
    createDefaultRegionEntry,
    createDefaultRegions,
    createDefaultGlass12Config,
    sanitizeGlass12Config,
    compactGlass12Config,
    parseGlass12ConfigJson,
    applyScenePreset,
    applyToneShiftRgb,
    applyStyleAlphaModifier,
    resolveRegionEffectiveStyle,
    resolveComponentDefaultAlpha,
    resolveEffectiveRegionBlur,
    softKneeBlur,
    buildBackdrop,
    computeBorderFactor,
    computeShadowFactor,
    resolveBorderWidths,
    buildRegionEdgeTokens,
    computeSkinTokens,
    buildGlass12Css,
    createGlass12Controller,
  };
});
