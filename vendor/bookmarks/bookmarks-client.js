// Obsidian Prism Plus — Ch27 Bookmarks Client Runtime (Zero-ASAR, Zero-innerHTML)
// Adapted from LNPANDY/agy-bookmarks (MIT): multi-entry bookmarking (messages, artifact cards,
// side-pane docs, text selection), 5-color tags & notes, Alt+B floating drawer, 2.8s anti-drift
// scroll stabilization lock, quote-to-composer, and Markdown/JSON export.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STYLE_ID = 'opp-bookmarks-style';
  const ROOT_ID = 'opp-bookmarks-root';
  const FAB_ID = 'opp-bookmarks-fab';
  const BACKDROP_ID = 'opp-bookmarks-backdrop';
  const DRAWER_ID = 'opp-bookmarks-drawer';
  const POPOVER_ID = 'opp-bookmarks-popover';
  const SELECTION_BAR_ID = 'opp-bookmarks-selection-bar';
  const TOAST_ID = 'opp-bookmarks-toast';
  const OWNED_ATTR = 'data-opp-bookmarks-owned';

  const HIGHLIGHT_MS = 1800;
  const SCROLL_LOCK_MAX_MS = 2800;
  const SCROLL_LOCK_QUIET_MS = 650;
  const SCROLL_DRIFT_PX = 16;
  const PENDING_JUMP_TTL_MS = 12000;
  const BRIDGE_MAX_RETRY = 20;
  const BRIDGE_RETRY_MS = 250;

  const COLORS = [
    { id: 'blue', hex: '#3b82f6', zh: '海蓝', en: 'Blue' },
    { id: 'amber', hex: '#f59e0b', zh: '琥珀', en: 'Amber' },
    { id: 'emerald', hex: '#10b981', zh: '翠绿', en: 'Emerald' },
    { id: 'rose', hex: '#f43f5e', zh: '玫红', en: 'Rose' },
    { id: 'violet', hex: '#8b5cf6', zh: '紫罗兰', en: 'Violet' },
  ];
  const COLOR_MAP = Object.create(null);
  for (let i = 0; i < COLORS.length; i += 1) COLOR_MAP[COLORS[i].id] = COLORS[i].hex;

  const BOOKMARKS_CSS = `
#${ROOT_ID}{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;-webkit-app-region:no-drag;app-region:no-drag}
#${ROOT_ID} *{box-sizing:border-box;-webkit-app-region:no-drag;app-region:no-drag}
.opp-bm-msg-btn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;margin-left:2px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground,#94a3b8);opacity:.6;cursor:pointer;transition:opacity .15s ease,background .15s ease,transform .12s ease,color .15s ease;flex-shrink:0;-webkit-app-region:no-drag}
.opp-bm-msg-btn:hover{opacity:1;background:rgba(148,163,184,.14)}
.opp-bm-msg-btn[data-opp-bm-saved="true"]{opacity:1}
.opp-bm-msg-btn:active{transform:scale(.92)}
.opp-bm-row-btn{margin-left:auto;flex-shrink:0}
.opp-bm-inline-actions{display:flex;justify-content:flex-end;align-items:center;margin-top:4px;gap:4px}
#${FAB_ID}{position:fixed;bottom:148px;right:18px;z-index:9928;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 11px;border-radius:999px;border:1px solid rgba(96,165,250,.28);background:rgba(14,18,28,.86);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#e8eef8;font-size:12px;font-weight:600;cursor:pointer;box-shadow:0 6px 20px rgba(2,6,23,.38);transition:opacity .18s ease,transform .15s ease,border-color .18s ease}
#${FAB_ID}.opp-bm-fab-empty{opacity:.68}
#${FAB_ID}:hover{opacity:1;transform:translateY(-1px);border-color:rgba(56,189,248,.6)}
.opp-bm-fab-badge{min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:rgba(56,189,248,.18);color:#38bdf8;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}
#${BACKDROP_ID}{position:fixed;inset:0;z-index:2147483399;background:rgba(2,6,23,.34);opacity:0;pointer-events:none;transition:opacity .18s ease}
#${BACKDROP_ID}.opp-bm-open{opacity:1;pointer-events:auto}
#${DRAWER_ID}{position:fixed;top:0;right:0;bottom:0;width:372px;max-width:92vw;z-index:2147483400;display:flex;flex-direction:column;background:rgba(12,16,26,.94);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);color:#e8eef8;border-left:1px solid rgba(96,165,250,.22);box-shadow:-10px 0 36px rgba(2,6,23,.48);transform:translateX(102%);transition:transform .22s cubic-bezier(.22,1,.36,1)}
#${DRAWER_ID}.opp-bm-open{transform:translateX(0)}
.opp-bm-drawer-header{display:flex;align-items:center;justify-content:space-between;padding:13px 14px 10px;border-bottom:1px solid rgba(148,163,184,.16)}
.opp-bm-drawer-title{display:inline-flex;align-items:center;gap:7px;font-size:13.5px;font-weight:700;color:#f1f5f9}
.opp-bm-drawer-actions{display:inline-flex;align-items:center;gap:5px}
.opp-bm-tabs{display:flex;gap:6px;padding:9px 14px 6px}
.opp-bm-tab{flex:1;padding:6px 8px;border-radius:8px;font-size:12px;font-weight:600;border:1px solid transparent;background:transparent;color:#94a3b8;cursor:pointer;transition:all .15s}
.opp-bm-tab.opp-bm-tab-active{background:rgba(56,189,248,.14);color:#38bdf8;border-color:rgba(56,189,248,.32)}
.opp-bm-filter-bar{padding:4px 14px 10px;display:flex;flex-direction:column;gap:8px}
.opp-bm-input,.opp-bm-textarea{width:100%;padding:7px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.24);background:rgba(15,23,42,.72);color:#f1f5f9;font-size:12.5px;outline:none;font-family:inherit}
.opp-bm-input:focus,.opp-bm-textarea:focus{border-color:#38bdf8}
.opp-bm-textarea{resize:vertical;min-height:52px}
.opp-bm-color-row{display:flex;align-items:center;gap:8px}
.opp-bm-color-dot{width:18px;height:18px;border-radius:999px;border:2px solid transparent;cursor:pointer;padding:0;transition:transform .14s ease,box-shadow .14s ease}
.opp-bm-color-dot:hover{transform:scale(1.14)}
.opp-bm-color-dot.opp-bm-selected{box-shadow:0 0 0 2px #0c101a,0 0 0 4px #e2e8f0}
.opp-bm-list{flex:1;overflow-y:auto;padding:4px 12px 16px;display:flex;flex-direction:column;gap:8px}
.opp-bm-card{position:relative;display:flex;border-radius:10px;overflow:hidden;border:1px solid rgba(148,163,184,.18);background:rgba(17,24,39,.72);transition:border-color .15s ease,transform .12s ease}
.opp-bm-card:hover{border-color:rgba(56,189,248,.48)}
.opp-bm-card-bar{width:4px;flex-shrink:0}
.opp-bm-card-body{flex:1;min-width:0;padding:9px 10px;cursor:pointer}
.opp-bm-card-meta{display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:11px;color:#94a3b8}
.opp-bm-role-badge{padding:1px 6px;border-radius:5px;font-weight:700;font-size:10px}
.opp-bm-role-user{background:rgba(59,130,246,.18);color:#60a5fa}
.opp-bm-role-ai{background:rgba(139,92,246,.18);color:#c4b5fd}
.opp-bm-role-artifact{background:rgba(16,185,129,.18);color:#34d399}
.opp-bm-kind-badge{padding:1px 6px;border-radius:5px;font-weight:700;font-size:10px;background:rgba(245,158,11,.18);color:#fbbf24}
.opp-bm-conv-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:120px}
.opp-bm-time{margin-left:auto;font-variant-numeric:tabular-nums}
.opp-bm-card-title{font-size:12.5px;font-weight:600;line-height:1.35;margin-bottom:3px;word-break:break-word;color:#f1f5f9}
.opp-bm-card-note{font-size:11.5px;color:#fbbf24;margin-bottom:3px;word-break:break-word}
.opp-bm-card-excerpt{font-size:11.5px;color:#94a3b8;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.opp-bm-card-actions{display:flex;flex-direction:column;justify-content:center;gap:2px;padding:6px 6px 6px 0}
.opp-bm-mini-btn{width:24px;height:24px;border-radius:6px;border:0;background:transparent;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.opp-bm-mini-btn:hover{background:rgba(148,163,184,.16);color:#f8fafc}
.opp-bm-mini-danger:hover{color:#fb7185}
.opp-bm-icon-btn{height:26px;min-width:26px;padding:0 7px;border-radius:7px;border:1px solid rgba(148,163,184,.24);background:rgba(15,23,42,.5);color:#e2e8f0;font-size:11.5px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px}
.opp-bm-icon-btn:hover{border-color:#38bdf8;color:#38bdf8}
.opp-bm-empty{text-align:center;padding:38px 16px;color:#94a3b8}
.opp-bm-empty-title{font-size:13.5px;font-weight:600;color:#e2e8f0;margin-bottom:6px}
.opp-bm-empty-desc{font-size:12px;line-height:1.5}
#${POPOVER_ID}{position:fixed;z-index:2147483402;width:292px;padding:12px 13px;border-radius:12px;background:rgba(14,18,28,.96);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);color:#f1f5f9;border:1px solid rgba(96,165,250,.28);box-shadow:0 16px 40px rgba(2,6,23,.5);display:flex;flex-direction:column;gap:7px}
.opp-bm-pop-header{display:flex;align-items:center;justify-content:space-between}
.opp-bm-pop-title{font-size:13px;font-weight:700}
.opp-bm-label{font-size:11px;color:#94a3b8;margin-top:2px}
.opp-bm-pop-actions{display:flex;justify-content:space-between;gap:8px;margin-top:6px}
.opp-bm-btn-primary{padding:6px 14px;border-radius:8px;border:0;font-size:12px;font-weight:600;background:#2563eb;color:#fff;cursor:pointer}
.opp-bm-btn-primary:hover{background:#3b82f6}
.opp-bm-btn-danger{padding:6px 10px;border-radius:8px;border:1px solid rgba(244,63,94,.38);background:rgba(244,63,94,.12);color:#fb7185;font-size:12px;font-weight:600;cursor:pointer}
#${SELECTION_BAR_ID}{position:fixed;z-index:2147483402;display:none;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;border:1px solid rgba(245,158,11,.5);background:rgba(14,18,28,.94);color:#f8fafc;box-shadow:0 8px 24px rgba(2,6,23,.42);cursor:pointer;font-size:12px;font-weight:600;transition:transform .12s ease,border-color .15s ease}
#${SELECTION_BAR_ID}:hover{transform:translateY(-1px);border-color:#f59e0b;color:#fbbf24}
#${TOAST_ID}{position:fixed;left:50%;bottom:26px;z-index:2147483404;transform:translate(-50%,10px);opacity:0;pointer-events:none;padding:8px 14px;border-radius:999px;font-size:12.5px;font-weight:600;background:rgba(14,18,28,.94);color:#f8fafc;border:1px solid rgba(96,165,250,.32);box-shadow:0 8px 24px rgba(2,6,23,.38);transition:opacity .18s ease,transform .18s ease}
#${TOAST_ID}.opp-bm-toast-visible{opacity:1;transform:translate(-50%,0)}
@keyframes oppBmPulse{0%{box-shadow:0 0 0 0 rgba(56,189,248,.55);background-color:rgba(56,189,248,.14)}50%{box-shadow:0 0 0 6px rgba(56,189,248,.22);background-color:rgba(56,189,248,.08)}100%{box-shadow:0 0 0 0 rgba(56,189,248,0);background-color:transparent}}
.opp-bm-highlight{border-radius:10px !important;outline:2px solid rgba(56,189,248,.82) !important;animation:oppBmPulse 1.8s ease-out !important}
html[data-ag-cs-theme="light"] #${FAB_ID}{background:rgba(248,250,252,.92);color:#0f172a;border-color:rgba(37,99,235,.22);box-shadow:0 6px 18px rgba(15,23,42,.12)}
html[data-ag-cs-theme="light"] .opp-bm-fab-badge{background:rgba(37,99,235,.12);color:#2563eb}
html[data-ag-cs-theme="light"] #${DRAWER_ID}{background:rgba(248,250,252,.95);color:#0f172a;border-left-color:rgba(15,23,42,.12);box-shadow:-10px 0 32px rgba(15,23,42,.14)}
html[data-ag-cs-theme="light"] .opp-bm-drawer-header{border-bottom-color:rgba(15,23,42,.1)}
html[data-ag-cs-theme="light"] .opp-bm-drawer-title,html[data-ag-cs-theme="light"] .opp-bm-card-title,html[data-ag-cs-theme="light"] .opp-bm-empty-title{color:#0f172a}
html[data-ag-cs-theme="light"] .opp-bm-tab{color:#64748b}
html[data-ag-cs-theme="light"] .opp-bm-tab.opp-bm-tab-active{background:rgba(37,99,235,.1);color:#2563eb;border-color:rgba(37,99,235,.25)}
html[data-ag-cs-theme="light"] .opp-bm-input,html[data-ag-cs-theme="light"] .opp-bm-textarea{background:#fff;color:#0f172a;border-color:rgba(15,23,42,.16)}
html[data-ag-cs-theme="light"] .opp-bm-color-dot.opp-bm-selected{box-shadow:0 0 0 2px #f8fafc,0 0 0 4px #0f172a}
html[data-ag-cs-theme="light"] .opp-bm-card{background:#fff;border-color:rgba(15,23,42,.12)}
html[data-ag-cs-theme="light"] .opp-bm-card:hover{border-color:#2563eb}
html[data-ag-cs-theme="light"] .opp-bm-card-meta,html[data-ag-cs-theme="light"] .opp-bm-card-excerpt,html[data-ag-cs-theme="light"] .opp-bm-empty,html[data-ag-cs-theme="light"] .opp-bm-label{color:#64748b}
html[data-ag-cs-theme="light"] .opp-bm-card-note{color:#b45309}
html[data-ag-cs-theme="light"] .opp-bm-icon-btn{background:#fff;color:#1e293b;border-color:rgba(15,23,42,.16)}
html[data-ag-cs-theme="light"] .opp-bm-icon-btn:hover{border-color:#2563eb;color:#2563eb}
html[data-ag-cs-theme="light"] .opp-bm-mini-btn:hover{background:rgba(15,23,42,.08);color:#0f172a}
html[data-ag-cs-theme="light"] #${POPOVER_ID},html[data-ag-cs-theme="light"] #${SELECTION_BAR_ID},html[data-ag-cs-theme="light"] #${TOAST_ID}{background:rgba(255,255,255,.97);color:#0f172a;border-color:rgba(15,23,42,.14);box-shadow:0 12px 30px rgba(15,23,42,.16)}
html[data-ag-cs-theme="light"] .opp-bm-btn-danger{color:#e11d48;background:rgba(225,29,72,.08);border-color:rgba(225,29,72,.3)}
`;

  function safeColor(c) {
    const low = typeof c === 'string' ? c.trim().toLowerCase() : '';
    if (COLOR_MAP[low]) return low;
    if (low === 'green') return 'emerald';
    if (low === 'purple') return 'violet';
    return 'amber';
  }

  function colorHex(c) {
    return COLOR_MAP[safeColor(c)] || '#f59e0b';
  }

  function normalizeFingerprint(text) {
    if (!text) return '';
    return String(text).replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
  }

  function fnv1aHash(str) {
    let hash = 0x811c9dc5;
    const input = String(str || '');
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function parseNonNegativeInt(raw) {
    if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0) return raw;
    if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
      const n = Number(raw.trim());
      if (Number.isInteger(n) && n >= 0) return n;
    }
    return null;
  }

  function findTurnIndexForStep(turns, stepIndex) {
    if (!Array.isArray(turns) || turns.length === 0 || stepIndex == null) return -1;
    let best = -1;
    for (let i = 0; i < turns.length; i += 1) {
      const turn = turns[i];
      if (!turn) continue;
      const start = parseNonNegativeInt(turn.startStepIndex);
      if (start === null) continue;
      if (start === stepIndex) return i;
      const end = parseNonNegativeInt(turn.endStepIndex);
      if (end !== null && stepIndex >= start && stepIndex <= end) return i;
      if (start <= stepIndex) best = i;
      else if (best >= 0) break;
    }
    return best;
  }

  function isStrongFingerprintMatch(fpA, fpB) {
    if (!fpA || !fpB) return false;
    if (fpA === fpB) return true;
    if (fpA.length >= 40 && fpB.length >= 40) {
      return fpA.indexOf(fpB) !== -1 || fpB.indexOf(fpA) !== -1;
    }
    return false;
  }

  function formatTime(isoOrTs) {
    if (!isoOrTs) return '';
    const d = new Date(isoOrTs);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  }

  function formatTitleFromUri(uri) {
    if (!uri || typeof uri !== 'string') return '';
    try {
      const clean = decodeURIComponent(uri.split('?')[0].split('#')[0]);
      const base = clean.split('/').pop() || clean;
      return base.replace(/\.(md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim() || base;
    } catch {
      return uri.split('/').pop() || uri;
    }
  }

  function mountBookmarks(initialCfg, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const win = options.win || (typeof window !== 'undefined' ? window : G);
    const doc = options.doc || (win && win.document) || G.document;
    const nowFn = typeof options.now === 'function' ? options.now : Date.now;
    if (!doc) return null;

    // Cleanly tear down previous instance
    try {
      const prev = win.__agPrismBookmarks || G.__agPrismBookmarks;
      if (prev && typeof prev.destroy === 'function') prev.destroy();
    } catch {}

    let hostCfg = initialCfg && typeof initialCfg === 'object' ? { ...initialCfg } : {};
    let destroyed = false;
    let hasBooted = false;
    let scanScheduled = false;
    let bridgeRetryCount = 0;
    let bridgeRetryTimer = null;
    let selectionTimer = null;
    let toastTimer = null;
    let activeJumpToken = 0;
    let activeScrollLockCleanup = null;
    let scrollLockActive = false;
    let pendingSelectionCtx = null;

    const cleanups = [];
    const observers = [];
    const timers = new Set();

    const state = {
      enabled: hostCfg.bookmarksEnabled !== false,
      bookmarks: [],
      drawerOpen: false,
      activeTab: 'current',
      searchQuery: '',
      colorFilter: '',
      editingId: null,
      pendingJump: null,
      pendingJumpBusy: false,
      lastUrl: '',
    };

    const ui = {
      root: null,
      fab: null,
      fabBadge: null,
      backdrop: null,
      drawer: null,
      drawerList: null,
      tabCurrent: null,
      tabAll: null,
      searchInput: null,
      colorRow: null,
      popover: null,
      selectionBar: null,
      toast: null,
    };

    function isZh() {
      const lang = String(hostCfg.language || hostCfg.lang || (win.navigator && win.navigator.language) || 'zh-CN').toLowerCase();
      return !lang || lang === 'auto' || lang.startsWith('zh');
    }
    function t(zhText, enText) {
      return isZh() ? zhText : enText;
    }

    function trackTimeout(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        if (!destroyed) fn();
      }, ms);
      timers.add(id);
      return id;
    }

    function clearTrackedTimeout(id) {
      if (id != null) {
        clearTimeout(id);
        timers.delete(id);
      }
    }

    function onEvent(target, type, fn, capture) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, capture);
      cleanups.push(() => {
        try { target.removeEventListener?.(type, fn, capture); } catch {}
      });
    }

    function el(tag, attrs, text) {
      const node = doc.createElement(tag);
      node.setAttribute(OWNED_ATTR, '1');
      if (attrs) {
        const keys = Object.keys(attrs);
        for (let i = 0; i < keys.length; i += 1) {
          const k = keys[i];
          const v = attrs[k];
          if (v == null) continue;
          if (k === 'className') node.className = v;
          else if (k === 'style' && typeof v === 'object') {
            for (const sk of Object.keys(v)) node.style[sk] = v[sk];
          } else {
            node.setAttribute(k, String(v));
          }
        }
      }
      if (text != null) node.textContent = String(text);
      return node;
    }

    function createSvg(paths, size, filled) {
      const sz = size || 15;
      const svg = doc.createElementNS ? doc.createElementNS(SVG_NS, 'svg') : doc.createElement('svg');
      svg.setAttribute(OWNED_ATTR, '1');
      svg.setAttribute('width', String(sz));
      svg.setAttribute('height', String(sz));
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', filled ? 'currentColor' : 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      const list = Array.isArray(paths) ? paths : [paths];
      for (let i = 0; i < list.length; i += 1) {
        const p = doc.createElementNS ? doc.createElementNS(SVG_NS, 'path') : doc.createElement('path');
        p.setAttribute('d', list[i]);
        svg.appendChild(p);
      }
      return svg;
    }

    function createBookmarkIcon(filled, size) {
      return createSvg('M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z', size || 15, filled);
    }

    function isInsideOwnedUi(node) {
      if (!node || typeof node.closest !== 'function') return false;
      return Boolean(node.closest(`[${OWNED_ATTR}="1"]`));
    }

    function isEditableTarget(target) {
      if (!target || target.nodeType !== 1) return false;
      const tag = String(target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (target.isContentEditable) return true;
      return typeof target.getAttribute === 'function' && target.getAttribute('contenteditable') === 'true';
    }

    function showToast(msg) {
      if (destroyed || !ui.root) return;
      if (!ui.toast) {
        ui.toast = el('div', { id: TOAST_ID, role: 'status' });
        ui.root.appendChild(ui.toast);
      }
      ui.toast.textContent = String(msg || '');
      ui.toast.classList.add('opp-bm-toast-visible');
      clearTrackedTimeout(toastTimer);
      toastTimer = trackTimeout(() => {
        if (ui.toast) ui.toast.classList.remove('opp-bm-toast-visible');
      }, 2400);
    }

    function copyText(text) {
      const str = String(text || '');
      if (win.navigator && win.navigator.clipboard && typeof win.navigator.clipboard.writeText === 'function') {
        return win.navigator.clipboard.writeText(str).then(() => true, () => fallbackCopy(str));
      }
      return Promise.resolve(fallbackCopy(str));
    }

    function fallbackCopy(str) {
      if (!doc || !doc.body) return false;
      try {
        const ta = el('textarea', { style: { position: 'fixed', opacity: '0', pointerEvents: 'none' } });
        ta.value = str;
        doc.body.appendChild(ta);
        if (typeof ta.select === 'function') ta.select();
        const ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
        ta.remove();
        return Boolean(ok);
      } catch {
        return false;
      }
    }

    // ---- Bridge RPC (Ch27 bookmarks-rpc over PRISM_PLUS_BINDING) ----
    function resolveBridge() {
      if (options.bridge && typeof options.bridge.call === 'function') return options.bridge;
      const b = (win && win.__agPrismPlusBridge) || G.__agPrismPlusBridge || null;
      return b && typeof b.call === 'function' ? b : null;
    }

    async function callBookmarksRpc(subAction, params, timeoutMs) {
      if (destroyed) return { ok: false, destroyed: true };
      const br = resolveBridge();
      if (!br) return { ok: false, offline: true, error: 'plus_bridge_offline' };
      try {
        const payload = Object.assign({}, params || {}, {
          action: 'bookmarks-rpc',
          subAction,
        });
        const res = await br.call(payload, timeoutMs || 10000);
        return res && typeof res === 'object' ? res : { ok: false };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

    function normalizeClientBookmark(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const anchor = raw.anchor && typeof raw.anchor === 'object' ? raw.anchor : {};
      const convId = String(raw.convId || raw.conversationId || 'local').trim() || 'local';
      const kind = raw.kind === 'artifact' || raw.kind === 'selection' ? raw.kind : 'message';
      const role = anchor.role || raw.role || (kind === 'artifact' ? 'artifact' : 'assistant');
      const excerpt = String(raw.excerpt || '').slice(0, 800);
      const quoteText = String(anchor.quoteText || raw.quoteText || '').slice(0, 600);
      const uri = String(anchor.uri || raw.uri || '').slice(0, 1024);
      const fp = normalizeFingerprint(anchor.fingerprint || raw.fingerprint || quoteText || excerpt || uri);
      return {
        id: String(raw.id || `local_${nowFn()}_${Math.random().toString(36).slice(2, 7)}`),
        convId,
        kind,
        title: String(raw.title || '').slice(0, 120),
        excerpt,
        tagColor: safeColor(raw.tagColor || raw.color),
        note: String(raw.note || '').slice(0, 600),
        anchor: {
          role,
          stepIndex: parseNonNegativeInt(anchor.stepIndex ?? raw.stepIndex),
          turnIndex: parseNonNegativeInt(anchor.turnIndex ?? raw.turnIndex),
          domIndex: parseNonNegativeInt(anchor.domIndex ?? raw.domIndex),
          scrollTop: parseNonNegativeInt(anchor.scrollTop ?? raw.scrollTop),
          uri,
          quoteText,
          fingerprint: fp,
          convTitle: String(anchor.convTitle || raw.convTitle || raw.conversationTitle || '').slice(0, 160),
          anchorKey: String(anchor.anchorKey || raw.anchorKey || ''),
        },
        createdAt: raw.createdAt || new Date(nowFn()).toISOString(),
        updatedAt: raw.updatedAt || new Date(nowFn()).toISOString(),
      };
    }

    function mergeLocalBookmark(bm) {
      if (!bm || !bm.id) return;
      const idx = state.bookmarks.findIndex((x) => x.id === bm.id);
      if (idx >= 0) state.bookmarks[idx] = bm;
      else state.bookmarks.unshift(bm);
    }

    async function refreshFromHost() {
      const res = await callBookmarksRpc('list', {});
      if (destroyed) return res;
      if (res && res.ok && Array.isArray(res.bookmarks)) {
        hasBooted = true;
        state.bookmarks = res.bookmarks.map(normalizeClientBookmark).filter(Boolean);
        syncAllButtons();
        renderDrawer();
        updateFabBadge();
        return res;
      }
      if (res && res.offline && bridgeRetryCount < BRIDGE_MAX_RETRY && !destroyed) {
        bridgeRetryCount += 1;
        clearTrackedTimeout(bridgeRetryTimer);
        bridgeRetryTimer = trackTimeout(() => { void refreshFromHost(); }, BRIDGE_RETRY_MS);
      }
      return res;
    }

    async function upsertBookmark(payload) {
      const res = await callBookmarksRpc('upsert', { bookmark: payload });
      let saved = null;
      if (res && res.ok && res.bookmark) {
        saved = normalizeClientBookmark(res.bookmark);
      } else if (res && res.offline) {
        const existing = payload.id ? state.bookmarks.find((b) => b.id === payload.id) : null;
        const merged = existing
          ? {
              ...existing,
              ...payload,
              tagColor: safeColor(payload.tagColor ?? existing.tagColor),
              anchor: { ...existing.anchor, ...(payload.anchor || {}) },
              createdAt: existing.createdAt,
              updatedAt: new Date(nowFn()).toISOString(),
            }
          : payload;
        saved = normalizeClientBookmark(merged);
      }
      if (saved) {
        mergeLocalBookmark(saved);
        syncAllButtons();
        renderDrawer();
        updateFabBadge();
      }
      return saved;
    }

    async function deleteBookmark(id) {
      if (!id) return false;
      const res = await callBookmarksRpc('delete', { id });
      if ((res && res.ok) || (res && res.offline)) {
        state.bookmarks = state.bookmarks.filter((b) => b.id !== id);
        syncAllButtons();
        renderDrawer();
        updateFabBadge();
        return true;
      }
      return false;
    }

    async function clearConversation(convId) {
      const target = convId || getActiveConversation().convId;
      if (!target) return 0;
      const res = await callBookmarksRpc('clear-conv', { convId: target });
      const before = state.bookmarks.length;
      if ((res && res.ok) || (res && res.offline)) {
        state.bookmarks = state.bookmarks.filter((b) => b.convId !== target);
        syncAllButtons();
        renderDrawer();
        updateFabBadge();
        return typeof res.removedCount === 'number' ? res.removedCount : (before - state.bookmarks.length);
      }
      return 0;
    }

    // ---- Active Conversation & React Fiber Helpers ----
    function getActiveConversation() {
      const pathname = String((win.location && win.location.pathname) || '');
      const m = /^\/c\/([a-zA-Z0-9][a-zA-Z0-9_-]{0,127})/.exec(pathname);
      const convId = m ? m[1] : '';
      let title = String(doc.title || '').replace(/\s*[-|–—]\s*Antigravity\s*$/i, '').trim();
      if (!title || /^antigravity$/i.test(title)) title = '';
      if (!title && convId && typeof doc.querySelectorAll === 'function') {
        const links = doc.querySelectorAll('a');
        for (let i = 0; i < links.length; i += 1) {
          const href = links[i].getAttribute('href') || '';
          if (href.indexOf(`/c/${convId}`) !== -1) {
            const txt = String(links[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (txt) { title = txt; break; }
          }
        }
      }
      return {
        convId,
        convTitle: title || convId || t('当前会话', 'Current Conversation'),
      };
    }

    function findReactFiber(domNode) {
      if (!domNode || typeof domNode !== 'object') return null;
      const keys = Object.keys(domNode);
      for (let i = 0; i < keys.length; i += 1) {
        if (keys[i].startsWith('__reactFiber$')) return domNode[keys[i]];
      }
      return null;
    }

    function findReactContextByPredicate(predicate) {
      if (!doc) return null;
      const roots = [];
      const sample =
        doc.querySelector('[data-testid="agent-response"]') ||
        doc.querySelector('[data-testid="user-input-step"]') ||
        doc.querySelector('[data-testid="conversation-view"]') ||
        doc.querySelector('[data-testid="aux-pane-split"]') ||
        doc.querySelector('main') ||
        doc.getElementById('root');
      if (sample) roots.push(sample);
      if (doc.body && doc.body.firstElementChild) roots.push(doc.body.firstElementChild);

      const visited = new Set();
      for (let r = 0; r < roots.length; r += 1) {
        const fiber = findReactFiber(roots[r]);
        if (!fiber) continue;
        let top = fiber;
        let up = 0;
        while (top && up < 200) {
          const v = top.memoizedProps && top.memoizedProps.value;
          if (v && predicate(v)) return v;
          if (!top.return) break;
          top = top.return;
          up += 1;
        }
        const q = [top];
        let scanned = 0;
        while (q.length > 0 && scanned < 2500) {
          const cur = q.shift();
          if (!cur || visited.has(cur)) continue;
          visited.add(cur);
          scanned += 1;
          const v = cur.memoizedProps && cur.memoizedProps.value;
          if (v && predicate(v)) return v;
          if (cur.child) q.push(cur.child);
          if (cur.sibling) q.push(cur.sibling);
        }
      }
      return null;
    }

    function readStepIndexFromDom(domNode, role) {
      if (!domNode || typeof domNode.getAttribute !== 'function') return null;
      const direct = parseNonNegativeInt(domNode.getAttribute('data-step-index'));
      if (direct !== null) return direct;
      if (typeof domNode.closest === 'function') {
        const anc = domNode.closest('[data-step-index]');
        if (anc) {
          const idx = parseNonNegativeInt(anc.getAttribute('data-step-index'));
          if (idx !== null) return idx;
        }
      }
      if (role === 'assistant' && typeof domNode.querySelectorAll === 'function') {
        const nodes = domNode.querySelectorAll('[data-step-index]');
        for (let i = nodes.length - 1; i >= 0; i -= 1) {
          const idx = parseNonNegativeInt(nodes[i].getAttribute('data-step-index'));
          if (idx !== null) return idx;
        }
      }
      return null;
    }

    function extractFiberIndices(domNode, role) {
      let stepIndex = readStepIndexFromDom(domNode, role);
      let turnIndex = null;
      let navTurns = null;
      let curEl = domNode;
      let domDepth = 0;
      while (curEl && domDepth < 4) {
        let fiber = findReactFiber(curEl);
        let fDepth = 0;
        while (fiber && fDepth < 45) {
          const p = fiber.memoizedProps;
          if (p && typeof p === 'object') {
            if (stepIndex === null) {
              const cands = [p.userStepIndex, p.stepIndex, p.startStepIndex, p.metadata && p.metadata.stepIndex, p.turn && p.turn.startStepIndex];
              for (let c = 0; c < cands.length; c += 1) {
                const parsed = parseNonNegativeInt(cands[c]);
                if (parsed !== null) { stepIndex = parsed; break; }
              }
            }
            if (turnIndex === null) {
              const tCands = [p.turnIndex, p.turn && p.turn.turnIndex, p.turn && p.turn.index];
              for (let tc = 0; tc < tCands.length; tc += 1) {
                const parsed = parseNonNegativeInt(tCands[tc]);
                if (parsed !== null) { turnIndex = parsed; break; }
              }
            }
            if (!navTurns && p.value && typeof p.value.jumpTo === 'function' && Array.isArray(p.value.turns)) {
              navTurns = p.value.turns;
            }
          }
          fiber = fiber.return;
          fDepth += 1;
        }
        curEl = curEl.parentElement;
        domDepth += 1;
      }
      if (turnIndex === null && stepIndex !== null && navTurns) {
        const resolved = findTurnIndexForStep(navTurns, stepIndex);
        if (resolved >= 0) turnIndex = resolved;
      }
      return { stepIndex, turnIndex };
    }

    function shouldSkipTextNode(node) {
      if (!node || node.nodeType !== 1) return false;
      const tag = String(node.tagName || '').toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'SVG' || tag === 'BUTTON') return true;
      if (typeof node.getAttribute === 'function') {
        if (node.getAttribute(OWNED_ATTR) === '1') return true;
        if (node.getAttribute('data-testid') === 'user-message-actions') return true;
      }
      return false;
    }

    function extractExcerpt(domNode) {
      if (!domNode) return '';
      const parts = [];
      const walk = (n) => {
        if (!n) return;
        if (n.nodeType === 3) {
          if (n.nodeValue) parts.push(n.nodeValue);
          return;
        }
        if (n.nodeType === 1) {
          if (shouldSkipTextNode(n)) return;
          const tag = String(n.tagName || '').toUpperCase();
          if (tag === 'BR') { parts.push('\n'); return; }
          const kids = n.childNodes || n.children || [];
          if (kids.length === 0 && typeof n._text === 'string' && n._text) {
            parts.push(n._text);
          } else {
            for (let i = 0; i < kids.length; i += 1) walk(kids[i]);
          }
          if (tag === 'P' || tag === 'DIV' || tag === 'LI' || tag === 'PRE' || /^H[1-6]$/.test(tag)) {
            parts.push('\n');
          }
        }
      };
      walk(domNode);
      if (parts.length === 0 && typeof domNode.textContent === 'string') {
        parts.push(domNode.textContent);
      }
      return parts.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600);
    }

    function defaultTitleFromExcerpt(excerpt, role) {
      const raw = String(excerpt || '').trim();
      if (raw) {
        const lines = raw.split(/\r?\n/);
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i].replace(/\s+/g, ' ').trim();
          if (line) return line.slice(0, 48);
        }
      }
      if (role === 'user') return t('用户消息', 'User message');
      if (role === 'artifact') return t('文档书签', 'Document');
      return t('AI 回答', 'AI response');
    }

    function extractMessageAnchor(domNode, role, domIndex) {
      const indices = extractFiberIndices(domNode, role);
      const excerpt = extractExcerpt(domNode);
      const fingerprint = normalizeFingerprint(excerpt);
      return {
        id: domNode.getAttribute?.('data-opp-bm-id') || '',
        role,
        stepIndex: indices.stepIndex,
        turnIndex: indices.turnIndex,
        domIndex,
        excerpt,
        fingerprint,
        fingerprintHash: fnv1aHash(`${role}:${fingerprint}`),
      };
    }

    function collectMessageNodes() {
      if (!doc || typeof doc.querySelectorAll !== 'function') return [];
      const out = [];
      const users = doc.querySelectorAll('[data-testid="user-input-step"]');
      let uIdx = 0;
      for (let i = 0; i < users.length; i += 1) {
        if (isInsideOwnedUi(users[i])) continue;
        out.push({ el: users[i], role: 'user', domIndex: uIdx, anchor: extractMessageAnchor(users[i], 'user', uIdx) });
        uIdx += 1;
      }
      const agents = doc.querySelectorAll('[data-testid="agent-response"]');
      let aIdx = 0;
      for (let j = 0; j < agents.length; j += 1) {
        if (isInsideOwnedUi(agents[j])) continue;
        out.push({ el: agents[j], role: 'assistant', domIndex: aIdx, anchor: extractMessageAnchor(agents[j], 'assistant', aIdx) });
        aIdx += 1;
      }
      return out;
    }

    function findBookmarkForAnchor(anchor, convId) {
      if (!anchor) return null;
      const cands = state.bookmarks.filter((b) => {
        if (b.kind === 'selection' || b.kind === 'artifact') return false;
        if (convId && b.convId && b.convId !== convId) return false;
        if (b.anchor?.role && anchor.role && b.anchor.role !== anchor.role) return false;
        return true;
      });
      if (anchor.id) {
        const byId = cands.find((b) => b.id === anchor.id);
        if (byId) return byId;
      }
      if (anchor.stepIndex != null) {
        const byStep = cands.find((b) => b.anchor?.stepIndex === anchor.stepIndex);
        if (byStep) return byStep;
      }
      if (anchor.fingerprint) {
        for (let i = 0; i < cands.length; i += 1) {
          const bf = normalizeFingerprint(cands[i].anchor?.fingerprint || cands[i].excerpt || '');
          if (bf && isStrongFingerprintMatch(anchor.fingerprint, bf)) return cands[i];
        }
      }
      for (let d = 0; d < cands.length; d += 1) {
        if (cands[d].anchor?.stepIndex == null && !cands[d].anchor?.fingerprint && cands[d].anchor?.domIndex === anchor.domIndex) {
          return cands[d];
        }
      }
      return null;
    }

    // ---- Native Action Row Locators (Simple Selectors per Handbook 7.3) ----
    function findUserActionRow(userEl) {
      if (!userEl) return null;
      const direct = userEl.querySelector('[data-testid="user-message-actions"]');
      if (direct && !isInsideOwnedUi(direct)) return direct;
      let cur = userEl.parentElement;
      for (let depth = 0; cur && depth < 3; depth += 1) {
        if (cur === doc.body) break;
        if (cur.querySelectorAll('[data-testid="user-input-step"]').length !== 1) break;
        const act = cur.querySelector('[data-testid="user-message-actions"]');
        if (act && !isInsideOwnedUi(act)) return act;
        cur = cur.parentElement;
      }
      return null;
    }

    function findAgentActionRow(agentEl) {
      const scopes = [agentEl];
      const turnContent = typeof agentEl.closest === 'function' ? agentEl.closest('[data-turn-content]') : null;
      if (turnContent && turnContent !== agentEl && turnContent.querySelectorAll('[data-testid="agent-response"]').length === 1) {
        scopes.push(turnContent);
      }
      let cur = agentEl.parentElement;
      for (let d = 0; cur && d < 4; d += 1) {
        if (cur === doc.body || cur === doc.documentElement) break;
        if (cur.querySelectorAll('[data-testid="agent-response"]').length === 1 && cur.querySelectorAll('[data-testid="user-input-step"]').length === 0) {
          if (scopes.indexOf(cur) === -1) scopes.push(cur);
        } else break;
        cur = cur.parentElement;
      }
      const labels = [
        'Bad response', 'Good response', 'Copy',
        '复制', '答得好', '答得不好', '赞', '踩', '好评', '差评', '复制回复',
      ];
      for (let s = 0; s < scopes.length; s += 1) {
        const btns = scopes[s].querySelectorAll('button');
        for (let b = 0; b < btns.length; b += 1) {
          const btn = btns[b];
          if (isInsideOwnedUi(btn)) continue;
          const al = String(btn.getAttribute('aria-label') || '').trim();
          const origAl = String(btn.getAttribute('data-agy-original-aria-label') || '').trim();
          if ((labels.indexOf(al) !== -1 || labels.indexOf(origAl) !== -1) && btn.parentElement) {
            return btn.parentElement;
          }
        }
      }
      return null;
    }

    function updateButtonVisual(btn, bookmark, isArtifact) {
      const saved = Boolean(bookmark);
      const color = saved ? safeColor(bookmark.tagColor) : '';
      const bmId = saved ? bookmark.id : '';
      const sig = `${saved ? '1' : '0'}|${bmId}|${color}|${saved ? bookmark.title : ''}|${saved ? bookmark.note : ''}|${isZh() ? 'z' : 'e'}`;
      if (btn._oppBmSig === sig) return;
      btn._oppBmSig = sig;
      btn.setAttribute('data-opp-bm-saved', saved ? 'true' : 'false');
      if (saved) {
        btn.setAttribute('data-opp-bm-color', color);
        btn.setAttribute('data-opp-bm-id', bmId);
        btn.style.color = colorHex(color);
        btn.setAttribute('aria-label', t('编辑书签', 'Edit bookmark'));
        btn.setAttribute('title', (bookmark.title || t('已收藏', 'Bookmarked')) + (bookmark.note ? ` · ${bookmark.note}` : ''));
      } else {
        const lbl = isArtifact ? t('收藏此文档', 'Bookmark document') : t('收藏此消息', 'Bookmark message');
        btn.removeAttribute('data-opp-bm-color');
        btn.removeAttribute('data-opp-bm-id');
        btn.style.color = '';
        btn.setAttribute('aria-label', lbl);
        btn.setAttribute('title', lbl);
      }
      btn.textContent = '';
      btn.appendChild(createBookmarkIcon(saved, 15));
    }

    function extractArtifactMeta(elNode) {
      if (!elNode) return { uri: '', title: '', excerpt: '' };
      let uri = elNode.getAttribute?.('data-uri') || elNode.getAttribute?.('href') || '';
      let title = elNode.getAttribute?.('data-title') || '';
      let excerpt = '';
      if (!uri && typeof elNode.querySelector === 'function') {
        const uChild = elNode.querySelector('[data-uri]');
        if (uChild) uri = uChild.getAttribute('data-uri') || '';
      }
      let fiber = findReactFiber(elNode);
      for (let d = 0; fiber && d < 24 && (!uri || !title || !excerpt); d += 1) {
        const p = fiber.memoizedProps;
        if (p && typeof p === 'object') {
          const snap = p.artifactSnapshot && typeof p.artifactSnapshot === 'object' ? p.artifactSnapshot : null;
          const tab = p.tab && typeof p.tab === 'object' ? p.tab : null;
          if (!uri) uri = String(p.uri || p.fileUri || p.artifactAbsoluteUri || snap?.artifactAbsoluteUri || tab?.uri || '').trim();
          if (!title) title = String(snap?.artifactName || p.artifactName || tab?.title || (typeof p.title === 'string' && p.title.length <= 120 ? p.title : '')).trim();
          if (!excerpt && typeof p.subtitle === 'string') excerpt = p.subtitle.trim().slice(0, 600);
        }
        fiber = fiber.return;
      }
      if (!title && uri) title = formatTitleFromUri(uri);
      return { uri, title, excerpt };
    }

    function findArtifactBookmark(uri, title, convId) {
      const cleanUri = String(uri || '').trim();
      const normTitle = normalizeFingerprint(title || '');
      return state.bookmarks.find((b) => {
        if (b.kind !== 'artifact') return false;
        if (convId && b.convId && b.convId !== convId) return false;
        if (cleanUri && b.anchor?.uri === cleanUri) return true;
        if (!cleanUri && normTitle && normalizeFingerprint(b.title || '') === normTitle) return true;
        return false;
      }) || null;
    }

    function findSidePaneContainer() {
      const split = doc.querySelector('[data-testid="aux-pane-split"]');
      if (split && split.children && split.children.length >= 3) return split.children[2];
      return null;
    }

    function findSidePaneScroller(rootEl) {
      if (!rootEl) return null;
      const list = [rootEl];
      if (typeof rootEl.querySelectorAll === 'function') {
        const divs = rootEl.querySelectorAll('div');
        for (let i = 0; i < divs.length && i < 50; i += 1) list.push(divs[i]);
      }
      for (let i = 0; i < list.length; i += 1) {
        const n = list[i];
        if (typeof n.scrollHeight === 'number' && typeof n.clientHeight === 'number' && n.scrollHeight > n.clientHeight + 20) {
          return n;
        }
      }
      return null;
    }

    function handleMsgBookmarkClick(ev) {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      const btn = ev.currentTarget || ev.target;
      const meta = btn && btn._oppBmMeta;
      if (!meta || !meta.msgEl) return;
      const conv = getActiveConversation();
      const anchor = extractMessageAnchor(meta.msgEl, meta.role, meta.domIndex);
      const existing = findBookmarkForAnchor(anchor, conv.convId);
      if (existing) {
        openEditPopover(btn, existing);
        return;
      }
      const payload = {
        convId: conv.convId || 'local',
        kind: 'message',
        title: defaultTitleFromExcerpt(anchor.excerpt, anchor.role),
        excerpt: anchor.excerpt,
        tagColor: 'amber',
        note: '',
        anchor: {
          role: anchor.role,
          stepIndex: anchor.stepIndex,
          turnIndex: anchor.turnIndex,
          domIndex: anchor.domIndex,
          fingerprint: anchor.fingerprint,
          convTitle: conv.convTitle,
        },
      };
      upsertBookmark(payload).then((saved) => {
        if (saved) {
          showToast(t('已添加书签', 'Bookmark saved'));
          openEditPopover(btn, saved);
        }
      });
    }

    function handleArtifactBookmarkClick(ev) {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      const btn = ev.currentTarget || ev.target;
      const meta = btn && btn._oppBmMeta;
      if (!meta) return;
      const info = typeof meta.resolve === 'function' ? meta.resolve() : meta;
      if (!info || (!info.uri && !info.title)) return;
      const conv = getActiveConversation();
      const existing = findArtifactBookmark(info.uri, info.title, conv.convId);
      if (existing) {
        openEditPopover(btn, existing);
        return;
      }
      const excerpt = (info.excerpt || info.title || formatTitleFromUri(info.uri)).slice(0, 600);
      const payload = {
        convId: conv.convId || 'local',
        kind: 'artifact',
        title: (info.title || formatTitleFromUri(info.uri) || t('文档书签', 'Document')).slice(0, 120),
        excerpt,
        tagColor: 'emerald',
        note: '',
        anchor: {
          role: 'artifact',
          uri: info.uri || '',
          scrollTop: typeof info.scrollTop === 'number' && info.scrollTop >= 0 ? Math.round(info.scrollTop) : null,
          fingerprint: normalizeFingerprint(info.uri || excerpt),
          convTitle: conv.convTitle,
        },
      };
      upsertBookmark(payload).then((saved) => {
        if (saved) {
          showToast(t('已收藏文档', 'Document bookmarked'));
          openEditPopover(btn, saved);
        }
      });
    }

    function mountArtifactButton(container, sourceKind, useSpanRole, resolveFn) {
      if (!container || isInsideOwnedUi(container)) return;
      const existingBtns = container.querySelectorAll('[data-opp-bm-artifact-btn="1"]');
      let btn = null;
      for (let i = 0; i < existingBtns.length; i += 1) {
        if (existingBtns[i].getAttribute('data-opp-bm-source') === sourceKind) {
          btn = existingBtns[i];
          break;
        }
      }
      const info = resolveFn();
      if (!info || (!info.uri && !info.title)) {
        if (btn) { btn._oppBmMeta = null; btn.remove(); }
        return;
      }
      const conv = getActiveConversation();
      const saved = findArtifactBookmark(info.uri, info.title, conv.convId);
      if (!btn) {
        btn = el(useSpanRole ? 'span' : 'button', {
          className: `opp-bm-msg-btn${useSpanRole ? ' opp-bm-row-btn' : ''}`,
          'data-opp-bm-artifact-btn': '1',
          'data-opp-bm-source': sourceKind,
          type: useSpanRole ? null : 'button',
          role: useSpanRole ? 'button' : null,
          tabindex: useSpanRole ? '0' : null,
        });
        btn.addEventListener('mousedown', (e) => { e.preventDefault?.(); e.stopPropagation?.(); });
        btn.addEventListener('click', handleArtifactBookmarkClick);
        if (useSpanRole) {
          btn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault?.();
              e.stopPropagation?.();
              handleArtifactBookmarkClick(e);
            }
          });
        }
        container.appendChild(btn);
      }
      btn._oppBmMeta = { resolve: resolveFn };
      updateButtonVisual(btn, saved, true);
    }

    function removeAllMountedButtons() {
      if (!doc || typeof doc.querySelectorAll !== 'function') return;
      for (const b of Array.from(doc.querySelectorAll('[data-opp-bm-btn="1"]'))) { b._oppBmMeta = null; b.remove(); }
      for (const b of Array.from(doc.querySelectorAll('[data-opp-bm-artifact-btn="1"]'))) { b._oppBmMeta = null; b.remove(); }
      for (const box of Array.from(doc.querySelectorAll('[data-opp-bm-inline="1"]'))) box.remove();
      for (const m of Array.from(doc.querySelectorAll('[data-opp-bm-id]'))) m.removeAttribute('data-opp-bm-id');
      hideSelectionBar();
    }

    function syncAllButtons() {
      if (destroyed || !doc) return;
      if (!state.enabled) {
        removeAllMountedButtons();
        return;
      }
      const conv = getActiveConversation();
      const messages = collectMessageNodes();
      for (let i = 0; i < messages.length; i += 1) {
        const item = messages[i];
        const msgEl = item.el;
        const bookmark = findBookmarkForAnchor(item.anchor, conv.convId);
        if (bookmark) msgEl.setAttribute('data-opp-bm-id', bookmark.id);
        else msgEl.removeAttribute('data-opp-bm-id');

        const nativeRow = item.role === 'user' ? findUserActionRow(msgEl) : findAgentActionRow(msgEl);
        let host = nativeRow;
        if (nativeRow) {
          for (const old of Array.from(msgEl.querySelectorAll('[data-opp-bm-inline="1"]'))) old.remove();
        } else {
          host = msgEl.querySelector('[data-opp-bm-inline="1"]');
          if (!host) {
            host = el('div', { className: 'opp-bm-inline-actions', 'data-opp-bm-inline': '1' });
            msgEl.appendChild(host);
          }
        }
        let btn = host.querySelector('[data-opp-bm-btn="1"]');
        if (!btn) {
          btn = el('button', { type: 'button', className: 'opp-bm-msg-btn', 'data-opp-bm-btn': '1' });
          btn.addEventListener('mousedown', (e) => { e.preventDefault?.(); e.stopPropagation?.(); });
          btn.addEventListener('click', handleMsgBookmarkClick);
          host.appendChild(btn);
        }
        btn._oppBmMeta = { msgEl, role: item.role, domIndex: item.domIndex };
        updateButtonVisual(btn, bookmark, false);
      }

      // Artifact cards
      const cards = doc.querySelectorAll('[data-testid="artifact-card"]');
      for (let i = 0; i < cards.length; i += 1) {
        const card = cards[i];
        if (isInsideOwnedUi(card)) continue;
        const host = card.querySelector('[data-testid="artifact-card-header"]') || card;
        mountArtifactButton(host, 'artifact-card', false, () => {
          const meta = extractArtifactMeta(card);
          if (!meta.title) meta.title = String(card.textContent || '').trim().split(/\r?\n/)[0].slice(0, 80);
          if (!meta.excerpt) meta.excerpt = extractExcerpt(card);
          return meta;
        });
      }

      // Artifact rows
      const rows = doc.querySelectorAll('[data-testid="artifact-row"]');
      for (let j = 0; j < rows.length; j += 1) {
        const row = rows[j];
        if (isInsideOwnedUi(row)) continue;
        const isBtnTag = String(row.tagName || '').toUpperCase() === 'BUTTON';
        mountArtifactButton(row, 'artifact-row', isBtnTag, () => {
          const meta = extractArtifactMeta(row);
          if (!meta.title) meta.title = String(row.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
          return meta;
        });
      }

      // Side pane document
      const refreshBtn = doc.querySelector('[data-testid="artifact-refresh"]');
      const artView = doc.querySelector('[data-testid="artifact-view"]');
      if (refreshBtn && refreshBtn.parentElement) {
        mountArtifactButton(refreshBtn.parentElement, 'side-pane', false, () => {
          const meta = extractArtifactMeta(artView || refreshBtn.parentElement);
          const content = doc.querySelector('[data-testid="commentable-content"]') || artView;
          if (content && !meta.excerpt) meta.excerpt = extractExcerpt(content);
          const scroller = findSidePaneScroller(artView || content);
          meta.scrollTop = scroller ? Math.round(scroller.scrollTop || 0) : 0;
          return meta;
        });
      }
    }

    // ---- Text Selection Quick Bookmark Bubble ----
    function hideSelectionBar() {
      pendingSelectionCtx = null;
      if (ui.selectionBar) ui.selectionBar.style.display = 'none';
    }

    function ensureSelectionBar() {
      if (ui.selectionBar && ui.selectionBar.isConnected) return ui.selectionBar;
      if (!ui.root) return null;
      const bar = el('button', {
        id: SELECTION_BAR_ID,
        type: 'button',
        'aria-label': t('收藏选中片段', 'Bookmark selection'),
      });
      bar.appendChild(createBookmarkIcon(true, 13));
      bar.appendChild(el('span', { 'data-opp-bm-sel-label': '1' }, t('收藏选中', 'Bookmark selection')));
      bar.addEventListener('mousedown', (e) => { e.preventDefault?.(); e.stopPropagation?.(); });
      bar.addEventListener('click', handleSelectionBookmarkClick);
      ui.root.appendChild(bar);
      ui.selectionBar = bar;
      return bar;
    }

    function extractSelectionContext() {
      if (!win || typeof win.getSelection !== 'function' || !doc) return null;
      const sel = win.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
      const cleaned = String(sel.toString() || '').replace(/\s+/g, ' ').trim();
      if (cleaned.length < 2 || cleaned.length > 600) return null;
      const range = sel.getRangeAt(0);
      if (!range) return null;
      const common = range.commonAncestorContainer;
      const anchorEl = common && common.nodeType === 1 ? common : common?.parentElement;
      if (!anchorEl || isInsideOwnedUi(anchorEl) || isEditableTarget(anchorEl)) return null;
      const rect = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null;
      const conv = getActiveConversation();

      const msgEl = typeof anchorEl.closest === 'function'
        ? (anchorEl.closest('[data-testid="agent-response"]') || anchorEl.closest('[data-testid="user-input-step"]'))
        : null;
      if (msgEl) {
        const role = msgEl.getAttribute('data-testid') === 'user-input-step' ? 'user' : 'assistant';
        const nodes = collectMessageNodes();
        const found = nodes.find((n) => n.el === msgEl);
        const domIndex = found ? found.domIndex : 0;
        const msgAnchor = extractMessageAnchor(msgEl, role, domIndex);
        return {
          rect,
          payload: {
            convId: conv.convId || 'local',
            kind: 'selection',
            title: cleaned.slice(0, 48),
            excerpt: cleaned,
            tagColor: 'amber',
            note: '',
            anchor: {
              role,
              quoteText: cleaned,
              stepIndex: msgAnchor.stepIndex,
              turnIndex: msgAnchor.turnIndex,
              domIndex,
              fingerprint: normalizeFingerprint(cleaned),
              convTitle: conv.convTitle,
            },
          },
        };
      }

      const artView = typeof anchorEl.closest === 'function'
        ? (anchorEl.closest('[data-testid="artifact-view"]') || anchorEl.closest('[data-testid="commentable-content"]'))
        : null;
      const sidePane = !artView ? findSidePaneContainer() : null;
      if (artView || (sidePane && typeof sidePane.contains === 'function' && sidePane.contains(anchorEl))) {
        const hostEl = artView || sidePane;
        const meta = extractArtifactMeta(hostEl);
        const scroller = findSidePaneScroller(hostEl);
        return {
          rect,
          payload: {
            convId: conv.convId || 'local',
            kind: 'selection',
            title: ((meta.title ? `${meta.title} · ` : '') + cleaned.slice(0, 40)).slice(0, 120),
            excerpt: cleaned,
            tagColor: 'violet',
            note: '',
            anchor: {
              role: 'artifact',
              uri: meta.uri || '',
              quoteText: cleaned,
              scrollTop: scroller ? Math.round(scroller.scrollTop || 0) : null,
              fingerprint: normalizeFingerprint(cleaned),
              convTitle: conv.convTitle,
            },
          },
        };
      }
      return null;
    }

    function updateSelectionBar() {
      if (destroyed || !state.enabled || ui.popover) {
        hideSelectionBar();
        return false;
      }
      const ctx = extractSelectionContext();
      if (!ctx || !ctx.rect || (ctx.rect.width === 0 && ctx.rect.height === 0)) {
        hideSelectionBar();
        return false;
      }
      const bar = ensureSelectionBar();
      if (!bar) return false;
      pendingSelectionCtx = ctx;
      const vw = win.innerWidth || 1200;
      const barW = 112;
      const left = Math.max(12, Math.min(vw - barW - 12, ctx.rect.left + ctx.rect.width / 2 - barW / 2));
      const top = ctx.rect.top - 36 < 12 ? ctx.rect.bottom + 8 : ctx.rect.top - 36;
      bar.style.left = `${Math.round(left)}px`;
      bar.style.top = `${Math.round(top)}px`;
      bar.style.display = 'inline-flex';
      return true;
    }

    function handleSelectionBookmarkClick(ev) {
      ev.preventDefault?.();
      ev.stopPropagation?.();
      const ctx = pendingSelectionCtx;
      if (!ctx || !ctx.payload) { hideSelectionBar(); return; }
      const virtualAnchor = ctx.rect ? { getBoundingClientRect: () => ctx.rect } : ui.selectionBar;
      hideSelectionBar();
      upsertBookmark(ctx.payload).then((saved) => {
        if (saved) {
          showToast(t('已收藏选中片段', 'Selection bookmarked'));
          openEditPopover(virtualAnchor, saved);
        }
      });
    }

    // ---- Quick Edit Popover ----
    function closePopover() {
      if (ui.popover) {
        ui.popover.remove();
        ui.popover = null;
      }
      state.editingId = null;
    }

    function isolateInputEvents(container) {
      const types = ['keydown', 'keypress', 'keyup', 'beforeinput', 'input'];
      for (let i = 0; i < types.length; i += 1) {
        const evType = types[i];
        container.addEventListener(evType, (e) => {
          if (evType === 'keydown' && (e.key === 'Escape' || isToggleShortcut(e))) return;
          e.stopPropagation?.();
        });
      }
    }

    function openEditPopover(anchorEl, bookmark) {
      closePopover();
      hideSelectionBar();
      if (destroyed || !ui.root || !bookmark) return;
      state.editingId = bookmark.id;
      let selectedColor = safeColor(bookmark.tagColor);

      const pop = el('div', { id: POPOVER_ID, role: 'dialog', 'aria-label': t('编辑书签', 'Edit bookmark') });
      isolateInputEvents(pop);

      const hdr = el('div', { className: 'opp-bm-pop-header' });
      hdr.appendChild(el('span', { className: 'opp-bm-pop-title' }, t('编辑书签', 'Edit Bookmark')));
      const closeBtn = el('button', { type: 'button', className: 'opp-bm-icon-btn', 'aria-label': t('关闭', 'Close') }, '×');
      closeBtn.addEventListener('click', closePopover);
      hdr.appendChild(closeBtn);
      pop.appendChild(hdr);

      pop.appendChild(el('label', { className: 'opp-bm-label' }, t('标题', 'Title')));
      const titleInput = el('input', {
        type: 'text',
        className: 'opp-bm-input',
        'data-opp-bm-field': 'title',
        maxlength: '120',
        placeholder: t('输入书签标题…', 'Bookmark title…'),
      });
      titleInput.value = bookmark.title || defaultTitleFromExcerpt(bookmark.excerpt, bookmark.anchor?.role);
      pop.appendChild(titleInput);

      pop.appendChild(el('label', { className: 'opp-bm-label' }, t('备注（可选）', 'Note (optional)')));
      const noteInput = el('textarea', {
        className: 'opp-bm-textarea',
        'data-opp-bm-field': 'note',
        rows: '2',
        maxlength: '600',
        placeholder: t('记录结论、待办或说明…', 'Add notes or context…'),
      });
      noteInput.value = bookmark.note || '';
      pop.appendChild(noteInput);

      pop.appendChild(el('label', { className: 'opp-bm-label' }, t('5 色标签', 'Color tag')));
      const colorRow = el('div', { className: 'opp-bm-color-row' });
      const colorBtns = [];
      for (let i = 0; i < COLORS.length; i += 1) {
        const c = COLORS[i];
        const dot = el('button', {
          type: 'button',
          className: `opp-bm-color-dot${selectedColor === c.id ? ' opp-bm-selected' : ''}`,
          'data-color': c.id,
          'aria-label': isZh() ? c.zh : c.en,
          title: isZh() ? c.zh : c.en,
          style: { backgroundColor: c.hex },
        });
        dot.addEventListener('click', () => {
          selectedColor = c.id;
          for (let j = 0; j < colorBtns.length; j += 1) {
            colorBtns[j].classList.toggle('opp-bm-selected', colorBtns[j].getAttribute('data-color') === selectedColor);
          }
        });
        colorBtns.push(dot);
        colorRow.appendChild(dot);
      }
      pop.appendChild(colorRow);

      const actions = el('div', { className: 'opp-bm-pop-actions' });
      const removeBtn = el('button', { type: 'button', className: 'opp-bm-btn-danger', 'data-opp-bm-action': 'remove' }, t('取消收藏', 'Remove'));
      removeBtn.addEventListener('click', () => {
        deleteBookmark(bookmark.id).then(() => {
          closePopover();
          showToast(t('已取消收藏', 'Bookmark removed'));
        });
      });

      const doSave = () => {
        const nextTitle = String(titleInput.value || '').trim() || defaultTitleFromExcerpt(bookmark.excerpt, bookmark.anchor?.role);
        const nextNote = String(noteInput.value || '').trim();
        upsertBookmark({
          ...bookmark,
          title: nextTitle,
          note: nextNote,
          tagColor: selectedColor,
        }).then(() => {
          closePopover();
          showToast(t('已保存书签', 'Bookmark updated'));
        });
      };

      const saveBtn = el('button', { type: 'button', className: 'opp-bm-btn-primary', 'data-opp-bm-action': 'save' }, t('保存', 'Save'));
      saveBtn.addEventListener('click', doSave);

      titleInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault?.(); doSave(); }
        else if (e.key === 'Escape') { e.preventDefault?.(); closePopover(); }
      });
      noteInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault?.(); doSave(); }
        else if (e.key === 'Escape') { e.preventDefault?.(); closePopover(); }
      });

      actions.appendChild(removeBtn);
      actions.appendChild(saveBtn);
      pop.appendChild(actions);
      ui.root.appendChild(pop);
      ui.popover = pop;

      const vw = win.innerWidth || 1200;
      const vh = win.innerHeight || 800;
      let left = Math.max(12, vw - 316);
      let top = 80;
      if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
        const rect = anchorEl.getBoundingClientRect();
        left = Math.max(12, Math.min(vw - 304, rect.left - 292 + rect.width));
        top = rect.bottom + 8 + 260 > vh - 12 ? Math.max(12, rect.top - 268) : rect.bottom + 8;
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    }

    // ---- Quote & Export Helpers ----
    function formatQuoteText(bm) {
      const bodyText = String(bm.anchor?.quoteText || bm.excerpt || '').trim();
      const role = bm.anchor?.role || (bm.kind === 'artifact' ? 'artifact' : 'assistant');
      const roleLabel = role === 'user' ? t('用户', 'User') : (role === 'artifact' ? t('文档', 'Doc') : 'AI');
      const title = bm.title || defaultTitleFromExcerpt(bodyText, role);
      const lines = [`> **[${roleLabel}] ${title}**`];
      if (bm.anchor?.uri) lines.push(`> \`${bm.anchor.uri}\``);
      if (bm.note) lines.push(`> _${String(bm.note).replace(/\r?\n/g, ' ')}_`);
      if (bodyText) {
        for (const l of bodyText.slice(0, 360).split(/\r?\n/)) lines.push(`> ${l}`);
      }
      lines.push('');
      return lines.join('\n');
    }

    function buildLocalExport(format, list) {
      const items = Array.isArray(list) ? list : [];
      if (format === 'json') {
        return `${JSON.stringify({ schemaVersion: 1, exportedAt: new Date(nowFn()).toISOString(), count: items.length, bookmarks: items }, null, 2)}\n`;
      }
      const lines = ['# Obsidian Prism Plus Bookmarks', ''];
      if (items.length === 0) {
        lines.push('_No bookmarks saved._', '');
        return lines.join('\n');
      }
      for (let i = 0; i < items.length; i += 1) {
        const bm = items[i];
        const role = bm.anchor?.role === 'user' ? 'User' : (bm.anchor?.role === 'artifact' ? 'Document' : 'Assistant');
        lines.push(`### ${i + 1}. [${safeColor(bm.tagColor)}] ${role} ${bm.title || defaultTitleFromExcerpt(bm.excerpt, bm.anchor?.role)}`, '');
        if (bm.anchor?.uri) lines.push(`- Source: \`${bm.anchor.uri}\``);
        if (bm.note) lines.push(`- Note: ${bm.note}`);
        const body = bm.anchor?.quoteText || bm.excerpt;
        if (body) {
          lines.push('');
          for (const l of String(body).split(/\r?\n/)) lines.push(`> ${l}`);
        }
        lines.push('');
      }
      return lines.join('\n');
    }

    async function exportBookmarks(format) {
      const fmt = format === 'json' ? 'json' : 'markdown';
      const conv = getActiveConversation();
      const params = {
        format: fmt,
        ...(state.activeTab === 'current' && conv.convId ? { convId: conv.convId } : {}),
        ...(state.colorFilter ? { tagColor: state.colorFilter } : {}),
        ...(state.searchQuery.trim() ? { query: state.searchQuery.trim() } : {}),
      };
      const res = await callBookmarksRpc('export', params);
      const content = res && res.ok && typeof res.content === 'string'
        ? res.content
        : buildLocalExport(fmt, getFilteredBookmarks());
      const copied = await copyText(content);
      showToast(fmt === 'json'
        ? t('已导出 JSON 到剪贴板', 'Exported JSON to clipboard')
        : t('已导出 Markdown 到剪贴板', 'Exported Markdown to clipboard'));
      return { ok: true, format: fmt, copied, content };
    }

    function findComposerInput() {
      if (!doc || typeof doc.querySelector !== 'function') return null;
      const isVisibleNode = (node) => {
        if (!node) return false;
        if (typeof node.getBoundingClientRect === 'function') {
          try {
            const r = node.getBoundingClientRect();
            if (r && (r.width > 0 || r.height > 0)) return true;
            // In non-layout test environments all rects are 0; fall back to offsetParent / style check
            if (node.style && node.style.display === 'none') return false;
            return true;
          } catch {}
        }
        return true;
      };
      const pickVisible = (selector) => {
        const list = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll(selector) : [];
        let fallback = null;
        for (let i = 0; i < list.length; i += 1) {
          const item = list[i];
          if (isInsideOwnedUi(item)) continue;
          if (!fallback) fallback = item;
          if (isVisibleNode(item)) return item;
        }
        return fallback;
      };
      const box = pickVisible('[data-testid="agent-input-box"]');
      if (box) {
        const innerEditable = box.querySelector?.('[contenteditable="true"]') || box.querySelector?.('textarea');
        return innerEditable || box;
      }
      return (
        pickVisible('[aria-label="Message input"]') ||
        pickVisible('[data-agy-original-aria-label="Message input"]') ||
        pickVisible('[contenteditable="true"]') ||
        pickVisible('textarea')
      );
    }

    function insertQuote(bookmarkOrText) {
      const quote = typeof bookmarkOrText === 'string'
        ? bookmarkOrText
        : (bookmarkOrText && typeof bookmarkOrText === 'object' ? formatQuoteText(bookmarkOrText) : '');
      if (!quote) return Promise.resolve({ ok: false, inserted: false });

      const input = findComposerInput();
      if (input) {
        try {
          if (typeof input.focus === 'function') input.focus();
          const tag = String(input.tagName || '').toUpperCase();
          if (tag === 'TEXTAREA' || tag === 'INPUT') {
            const prev = input.value || '';
            input.value = prev ? `${prev}\n${quote}` : quote;
            if (typeof input.dispatchEvent === 'function') {
              const ev = typeof win.Event === 'function' ? new win.Event('input', { bubbles: true }) : { type: 'input', bubbles: true };
              input.dispatchEvent(ev);
            }
            showToast(t('已引用到输入框', 'Quote inserted'));
            return Promise.resolve({ ok: true, inserted: true, method: 'textarea' });
          }

          // Collapse selection to end of contenteditable if browser supports it
          try {
            if (typeof win.getSelection === 'function' && typeof doc.createRange === 'function') {
              const sel = win.getSelection();
              const range = doc.createRange();
              range.selectNodeContents(input);
              range.collapse(false);
              sel.removeAllRanges();
              sel.addRange(range);
            }
          } catch {}

          // Lexical-safe paste event first
          if (typeof win.ClipboardEvent === 'function' && typeof win.DataTransfer === 'function') {
            const dt = new win.DataTransfer();
            dt.setData('text/plain', quote);
            const ev = new win.ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt });
            input.dispatchEvent(ev);
            if (ev.defaultPrevented) {
              showToast(t('已引用到输入框', 'Quote inserted'));
              return Promise.resolve({ ok: true, inserted: true, method: 'paste' });
            }
          }

          if (typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, quote)) {
            showToast(t('已引用到输入框', 'Quote inserted'));
            return Promise.resolve({ ok: true, inserted: true, method: 'execCommand' });
          }

          // Fallback for contenteditable/agent-input-box without execCommand (e.g. test DOM)
          if (input.getAttribute?.('contenteditable') === 'true' || input.getAttribute?.('data-testid') === 'agent-input-box') {
            const prevTxt = String(input.textContent || '');
            input.textContent = prevTxt ? `${prevTxt}\n${quote}` : quote;
            if (typeof input.dispatchEvent === 'function') {
              const ev = typeof win.Event === 'function' ? new win.Event('input', { bubbles: true }) : { type: 'input', bubbles: true };
              input.dispatchEvent(ev);
            }
            showToast(t('已引用到输入框', 'Quote inserted'));
            return Promise.resolve({ ok: true, inserted: true, method: 'contenteditable' });
          }
        } catch {}
      }

      return copyText(quote).then((copied) => {
        showToast(copied ? t('已复制引用到剪贴板', 'Quote copied to clipboard') : t('无法插入引用', 'Unable to insert quote'));
        return { ok: copied, inserted: false, copied, method: 'clipboard' };
      });
    }

    // ---- Jump & 2.8s Anti-Drift Scroll Stabilization Lock ----
    function cancelActiveScrollLock() {
      scrollLockActive = false;
      if (typeof activeScrollLockCleanup === 'function') {
        const fn = activeScrollLockCleanup;
        activeScrollLockCleanup = null;
        try { fn(); } catch {}
      }
    }

    function findConversationInternals() {
      const sample =
        doc.querySelector('[data-testid="agent-response"]') ||
        doc.querySelector('[data-testid="user-input-step"]') ||
        doc.querySelector('[data-testid="autoscroll-viewport"]');
      if (!sample) return { stopAutoScroll: null, pagination: null };
      let fiber = findReactFiber(sample);
      let stopAutoScroll = null;
      let pagination = null;
      for (let d = 0; fiber && d < 60 && (!stopAutoScroll || !pagination); d += 1) {
        const p = fiber.memoizedProps;
        if (p && typeof p === 'object') {
          if (!stopAutoScroll && typeof p.stopAutoScroll === 'function') stopAutoScroll = p.stopAutoScroll;
          if (!pagination && p.paginationRef?.current && typeof p.paginationRef.current.navigateTo === 'function') {
            pagination = p.paginationRef.current;
          }
        }
        fiber = fiber.return;
      }
      return { stopAutoScroll, pagination };
    }

    function stopNativeAutoScroll() {
      try { findConversationInternals().stopAutoScroll?.(); } catch {}
    }

    function findScrollViewport(targetEl) {
      const known = doc.querySelector('[data-testid="autoscroll-viewport"]');
      if (known) return known;
      for (let p = targetEl && targetEl.parentElement; p; p = p.parentElement) {
        if (typeof p.scrollHeight === 'number' && typeof p.clientHeight === 'number' && p.scrollHeight > p.clientHeight + 20) {
          return p;
        }
      }
      return null;
    }

    function applyHighlightPulse(targetEl) {
      if (!targetEl || !targetEl.classList) return;
      targetEl.classList.remove('opp-bm-highlight');
      void targetEl.offsetWidth;
      targetEl.classList.add('opp-bm-highlight');
      trackTimeout(() => {
        if (targetEl.classList) targetEl.classList.remove('opp-bm-highlight');
      }, HIGHLIGHT_MS);
    }

    function alignElementInViewport(targetEl, viewport) {
      if (!targetEl) return { aligned: false, drift: 0 };
      if (
        viewport &&
        typeof viewport.getBoundingClientRect === 'function' &&
        typeof targetEl.getBoundingClientRect === 'function' &&
        typeof viewport.scrollTop === 'number'
      ) {
        const vpRect = viewport.getBoundingClientRect();
        const elRect = targetEl.getBoundingClientRect();
        if (vpRect && elRect && vpRect.height > 0) {
          const desiredOffset = Math.max(72, Math.min(160, Math.round(vpRect.height * 0.24)));
          const drift = elRect.top - (vpRect.top + desiredOffset);
          if (Math.abs(drift) > 4) {
            const maxScroll = Math.max(0, (viewport.scrollHeight || 0) - (viewport.clientHeight || vpRect.height));
            viewport.scrollTop = Math.max(0, Math.min(maxScroll > 0 ? maxScroll : Infinity, viewport.scrollTop + drift));
          }
          return { aligned: true, drift };
        }
      }
      if (typeof targetEl.scrollIntoView === 'function') {
        try { targetEl.scrollIntoView({ behavior: 'auto', block: 'center' }); } catch { targetEl.scrollIntoView(); }
      }
      return { aligned: true, drift: 0 };
    }

    function locateMessageInDom(bm, allowDomFallback) {
      const nodes = collectMessageNodes();
      const targetRole = bm.anchor?.role || '';
      const roleFiltered = targetRole ? nodes.filter((n) => n.role === targetRole) : nodes;
      const pool = roleFiltered.length > 0 ? roleFiltered : nodes;

      if (bm.anchor?.stepIndex != null) {
        const hit = pool.find((n) => n.anchor.stepIndex === bm.anchor.stepIndex);
        if (hit) return { el: hit.el, strategy: 'stepIndex' };
      }
      const targetFp = normalizeFingerprint(bm.anchor?.fingerprint || bm.excerpt || '');
      if (targetFp) {
        const hit = pool.find((n) => n.anchor.fingerprint && isStrongFingerprintMatch(n.anchor.fingerprint, targetFp));
        if (hit) return { el: hit.el, strategy: 'fingerprint' };
      }
      if (bm.anchor?.turnIndex != null) {
        const hits = pool.filter((n) => n.anchor.turnIndex === bm.anchor.turnIndex);
        if (hits.length === 1) return { el: hits[0].el, strategy: 'turnIndex' };
      }
      if (allowDomFallback && bm.anchor?.stepIndex == null && !targetFp && typeof bm.anchor?.domIndex === 'number') {
        const hit = pool.find((n) => n.domIndex === bm.anchor.domIndex);
        if (hit) return { el: hit.el, strategy: 'domIndex' };
      }
      return null;
    }

    function lockScrollToTarget(bm, initialEl, token) {
      cancelActiveScrollLock();
      let targetEl = initialEl;
      let viewport = findScrollViewport(targetEl);

      stopNativeAutoScroll();
      alignElementInViewport(targetEl, viewport);
      applyHighlightPulse(targetEl);

      if (!viewport || typeof viewport.getBoundingClientRect !== 'function' || typeof targetEl.getBoundingClientRect !== 'function') {
        return;
      }

      const lockStart = nowFn();
      let lastCorrectionAt = lockStart;
      let rafId = null;
      let tickTimer = null;
      let released = false;
      scrollLockActive = true;
      const userEvents = ['wheel', 'pointerdown', 'touchstart'];

      const releaseLock = () => {
        if (released) return;
        released = true;
        scrollLockActive = false;
        if (activeScrollLockCleanup === releaseLock) activeScrollLockCleanup = null;
        if (rafId !== null && typeof win.cancelAnimationFrame === 'function') {
          try { win.cancelAnimationFrame(rafId); } catch {}
          rafId = null;
        }
        if (tickTimer !== null) {
          clearTimeout(tickTimer);
          timers.delete(tickTimer);
          tickTimer = null;
        }
        for (let i = 0; i < userEvents.length; i += 1) {
          try { viewport.removeEventListener?.(userEvents[i], onUserInteract, { passive: true }); } catch {}
        }
        try { win.removeEventListener?.('keydown', onUserKeyDown, true); } catch {}
      };

      const onUserInteract = () => releaseLock();
      const onUserKeyDown = (e) => {
        const k = e && e.key;
        if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'PageUp' || k === 'PageDown' || k === 'Home' || k === 'End' || k === ' ') {
          releaseLock();
        }
      };

      for (let i = 0; i < userEvents.length; i += 1) {
        try { viewport.addEventListener?.(userEvents[i], onUserInteract, { passive: true }); } catch {}
      }
      try { win.addEventListener?.('keydown', onUserKeyDown, true); } catch {}
      activeScrollLockCleanup = releaseLock;

      const scheduleNext = () => {
        if (released || destroyed) return;
        if (typeof win.requestAnimationFrame === 'function') {
          rafId = win.requestAnimationFrame(tick);
        } else {
          tickTimer = trackTimeout(tick, 40);
        }
      };

      const tick = () => {
        rafId = null;
        tickTimer = null;
        if (released || destroyed || token !== activeJumpToken) {
          releaseLock();
          return;
        }
        const now = nowFn();
        if (now - lockStart >= SCROLL_LOCK_MAX_MS || now - lastCorrectionAt >= SCROLL_LOCK_QUIET_MS) {
          releaseLock();
          return;
        }
        if (!targetEl || !targetEl.isConnected) {
          const reFound = locateMessageInDom(bm, false);
          if (reFound && reFound.el) {
            targetEl = reFound.el;
            viewport = findScrollViewport(targetEl) || viewport;
            applyHighlightPulse(targetEl);
          } else {
            scheduleNext();
            return;
          }
        }
        const vpRect = viewport.getBoundingClientRect();
        const elRect = targetEl.getBoundingClientRect();
        if (vpRect && elRect && vpRect.height > 0) {
          const desiredOffset = Math.max(72, Math.min(160, Math.round(vpRect.height * 0.24)));
          const drift = elRect.top - (vpRect.top + desiredOffset);
          if (Math.abs(drift) > SCROLL_DRIFT_PX) {
            stopNativeAutoScroll();
            const maxScroll = Math.max(0, (viewport.scrollHeight || 0) - (viewport.clientHeight || vpRect.height));
            viewport.scrollTop = Math.max(0, Math.min(maxScroll > 0 ? maxScroll : Infinity, viewport.scrollTop + drift));
            lastCorrectionAt = now;
          }
        }
        scheduleNext();
      };

      scheduleNext();
    }

    function tryVirtualListJump(bm) {
      stopNativeAutoScroll();
      const nav = findReactContextByPredicate((v) => typeof v.jumpTo === 'function' && Array.isArray(v.turns));
      let jumped = false;
      if (nav) {
        let targetIdx = -1;
        if (bm.anchor?.stepIndex != null) targetIdx = findTurnIndexForStep(nav.turns, bm.anchor.stepIndex);
        if (targetIdx < 0 && typeof bm.anchor?.turnIndex === 'number' && bm.anchor.turnIndex < nav.turns.length) {
          targetIdx = bm.anchor.turnIndex;
        }
        if (targetIdx >= 0) {
          try { nav.jumpTo(targetIdx); jumped = true; } catch {}
        }
      }
      if (!jumped && bm.anchor?.stepIndex != null) {
        try {
          const internals = findConversationInternals();
          if (internals.pagination) { internals.pagination.navigateTo(bm.anchor.stepIndex); jumped = true; }
        } catch {}
      }
      return jumped;
    }

    function findQuoteElement(container, quoteText) {
      if (!container || !quoteText || typeof container.querySelectorAll !== 'function') return null;
      const target = normalizeFingerprint(quoteText);
      if (target.length < 2) return null;
      const shortNeedle = target.slice(0, Math.min(48, target.length));
      const tags = ['p', 'li', 'pre', 'blockquote', 'div'];
      let best = null;
      let bestLen = Infinity;
      for (let ti = 0; ti < tags.length; ti += 1) {
        const nodes = container.querySelectorAll(tags[ti]);
        for (let i = 0; i < nodes.length; i += 1) {
          const n = nodes[i];
          if (isInsideOwnedUi(n)) continue;
          const txt = normalizeFingerprint(n.textContent || '');
          if (txt && (txt.indexOf(target) !== -1 || (shortNeedle.length >= 10 && txt.indexOf(shortNeedle) !== -1))) {
            if (txt.length < bestLen) { best = n; bestLen = txt.length; }
          }
        }
      }
      return best;
    }

    function navigateToConversation(convId) {
      const targetPath = `/c/${encodeURIComponent(convId)}`;
      const router = findReactContextByPredicate((v) => typeof v.navigate === 'function');
      if (router) {
        try { router.navigate(targetPath); return 'router'; } catch {}
      }
      const links = doc.querySelectorAll('a');
      for (let i = 0; i < links.length; i += 1) {
        const href = links[i].getAttribute('href') || '';
        if (href.indexOf(`/c/${convId}`) !== -1) {
          links[i].click?.();
          return 'sidebar';
        }
      }
      if (win.history && typeof win.history.pushState === 'function') {
        win.history.pushState({}, '', targetPath);
        if (typeof win.dispatchEvent === 'function' && typeof win.PopStateEvent === 'function') {
          win.dispatchEvent(new win.PopStateEvent('popstate'));
        }
        return 'history';
      }
      return 'none';
    }

    function openArtifactTarget(bm, token) {
      const uri = String(bm.anchor?.uri || '').trim();
      let opened = false;
      if (uri) {
        const ctx = findReactContextByPredicate((v) => Boolean(v?.stepHandler && typeof v.stepHandler.openFile === 'function'));
        if (ctx) {
          try { ctx.stepHandler.openFile(uri); opened = true; } catch {}
        }
      }
      if (!opened) {
        const cards = [...doc.querySelectorAll('[data-testid="artifact-card"]'), ...doc.querySelectorAll('[data-testid="artifact-row"]')];
        for (let i = 0; i < cards.length; i += 1) {
          const meta = extractArtifactMeta(cards[i]);
          if ((uri && meta.uri === uri) || (!uri && bm.title && normalizeFingerprint(meta.title || cards[i].textContent) === normalizeFingerprint(bm.title))) {
            try { cards[i].click?.(); opened = true; break; } catch {}
          }
        }
      }
      const content = doc.querySelector('[data-testid="commentable-content"]') || doc.querySelector('[data-testid="artifact-view"]') || findSidePaneContainer();
      if (content) {
        if (bm.anchor?.quoteText) {
          const qEl = findQuoteElement(content, bm.anchor.quoteText);
          if (qEl) {
            alignElementInViewport(qEl, findSidePaneScroller(content));
            applyHighlightPulse(qEl);
            return Promise.resolve({ ok: true, jumped: true, strategy: 'artifact+quote' });
          }
        }
        const scroller = findSidePaneScroller(content);
        if (scroller && typeof bm.anchor?.scrollTop === 'number' && bm.anchor.scrollTop > 0) {
          scroller.scrollTop = bm.anchor.scrollTop;
        }
        applyHighlightPulse(content);
        return Promise.resolve({ ok: true, jumped: true, strategy: opened ? 'artifact' : 'artifact-active' });
      }
      if (!opened) return Promise.resolve({ ok: false, jumped: false, reason: 'artifact_open_failed' });
      return Promise.resolve({ ok: true, jumped: true, strategy: 'artifact-opened' });
    }

    function waitForBookmarkInDom(bm, token, maxWaitMs) {
      const deadline = nowFn() + (maxWaitMs || 5500);
      return new Promise((resolve) => {
        const attempt = () => {
          if (destroyed || token !== activeJumpToken) { resolve(null); return; }
          const found = locateMessageInDom(bm, false);
          if (found && found.el) { resolve(found); return; }
          if (nowFn() >= deadline) { resolve(null); return; }
          trackTimeout(attempt, 120);
        };
        trackTimeout(attempt, 80);
      });
    }

    function jumpToBookmark(bookmarkOrId) {
      const bm = typeof bookmarkOrId === 'string'
        ? state.bookmarks.find((b) => b.id === bookmarkOrId)
        : bookmarkOrId;
      if (!bm) return Promise.resolve({ ok: false, jumped: false, reason: 'invalid_bookmark' });

      const activeConv = getActiveConversation();
      const isArtifact = bm.kind === 'artifact' || bm.anchor?.role === 'artifact' || (bm.kind === 'selection' && Boolean(bm.anchor?.uri));
      if (isArtifact) {
        activeJumpToken += 1;
        cancelActiveScrollLock();
        return openArtifactTarget(bm, activeJumpToken);
      }

      if (bm.convId && bm.convId !== 'local' && activeConv.convId && bm.convId !== activeConv.convId) {
        cancelActiveScrollLock();
        state.pendingJump = { bookmark: bm, expiresAt: nowFn() + PENDING_JUMP_TTL_MS };
        const method = navigateToConversation(bm.convId);
        showToast(t('正在切换会话…', 'Switching conversation…'));
        schedulePendingJumpPoll();
        return Promise.resolve({ ok: true, jumped: false, pending: true, strategy: `cross_conversation:${method}` });
      }

      activeJumpToken += 1;
      const token = activeJumpToken;
      cancelActiveScrollLock();
      stopNativeAutoScroll();

      const focusTarget = (elNode, baseStrategy) => {
        let finalEl = elNode;
        let suffix = '';
        if (bm.kind === 'selection' && bm.anchor?.quoteText) {
          const qEl = findQuoteElement(elNode, bm.anchor.quoteText);
          if (qEl) { finalEl = qEl; suffix = '+quote'; }
        }
        lockScrollToTarget(bm, finalEl, token);
        return { ok: true, jumped: true, strategy: baseStrategy + suffix };
      };

      const immediate = locateMessageInDom(bm, false);
      if (immediate && immediate.el) {
        return Promise.resolve(focusTarget(immediate.el, immediate.strategy));
      }

      if (tryVirtualListJump(bm)) {
        showToast(t('正在加载历史并锁定视口…', 'Loading history and locking scroll…'));
        return waitForBookmarkInDom(bm, token, 5500).then((loaded) => {
          if (destroyed || token !== activeJumpToken) return { ok: false, jumped: false, reason: 'cancelled' };
          if (loaded && loaded.el) return focusTarget(loaded.el, `nav+${loaded.strategy}`);
          return { ok: false, jumped: false, reason: 'not_found' };
        });
      }

      const fallback = locateMessageInDom(bm, true);
      if (fallback && fallback.el) {
        return Promise.resolve(focusTarget(fallback.el, fallback.strategy));
      }
      return Promise.resolve({ ok: false, jumped: false, reason: 'not_found' });
    }

    function schedulePendingJumpPoll() {
      if (!state.pendingJump || destroyed) return;
      trackTimeout(() => {
        if (!state.pendingJump || destroyed) return;
        checkPendingJump();
        if (state.pendingJump) schedulePendingJumpPoll();
      }, 250);
    }

    function checkPendingJump() {
      if (!state.pendingJump || state.pendingJumpBusy) return;
      if (nowFn() > state.pendingJump.expiresAt) { state.pendingJump = null; return; }
      const conv = getActiveConversation();
      if (conv.convId !== state.pendingJump.bookmark.convId) return;
      if (collectMessageNodes().length === 0) return;
      const target = state.pendingJump.bookmark;
      state.pendingJumpBusy = true;
      jumpToBookmark(target).then(
        (res) => { state.pendingJumpBusy = false; if (res && res.jumped) state.pendingJump = null; },
        () => { state.pendingJumpBusy = false; }
      );
    }

    // ---- Drawer & FAB Rendering ----
    function getFilteredBookmarks() {
      const conv = getActiveConversation();
      const q = state.searchQuery.trim().toLowerCase();
      const color = state.colorFilter;
      const currentOnly = state.activeTab === 'current';
      if (currentOnly && !conv.convId) return [];
      return state.bookmarks.filter((b) => {
        if (currentOnly && b.convId !== conv.convId) return false;
        if (color && safeColor(b.tagColor) !== color) return false;
        if (q) {
          const hay = [b.title, b.note, b.anchor?.quoteText, b.excerpt, b.anchor?.uri, b.anchor?.convTitle, b.convId]
            .filter(Boolean).join('\n').toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
    }

    function countCurrentConv() {
      const conv = getActiveConversation();
      if (!conv.convId) return 0;
      let c = 0;
      for (let i = 0; i < state.bookmarks.length; i += 1) {
        if (state.bookmarks[i].convId === conv.convId) c += 1;
      }
      return c;
    }

    function updateFabBadge() {
      if (!ui.fab || !ui.fabBadge) return;
      const count = countCurrentConv();
      const nextTxt = String(count);
      if (ui.fabBadge.textContent !== nextTxt) ui.fabBadge.textContent = nextTxt;
      const isEmpty = count === 0;
      if (ui.fab.classList.contains('opp-bm-fab-empty') !== isEmpty) {
        ui.fab.classList.toggle('opp-bm-fab-empty', isEmpty);
      }
    }

    function openDrawer() {
      if (destroyed || !state.enabled || !ui.drawer) return;
      state.drawerOpen = true;
      ui.drawer.classList.add('opp-bm-open');
      ui.backdrop?.classList.add('opp-bm-open');
      renderDrawer();
      void refreshFromHost();
    }

    function closeDrawer() {
      state.drawerOpen = false;
      ui.drawer?.classList.remove('opp-bm-open');
      ui.backdrop?.classList.remove('opp-bm-open');
    }

    function toggleDrawer() {
      if (state.drawerOpen) closeDrawer();
      else openDrawer();
    }

    function buildDrawerCard(bm) {
      const card = el('div', { className: 'opp-bm-card', 'data-opp-bm-card-id': bm.id });
      card.appendChild(el('div', { className: 'opp-bm-card-bar', style: { backgroundColor: colorHex(bm.tagColor) } }));

      const body = el('div', { className: 'opp-bm-card-body' });
      const meta = el('div', { className: 'opp-bm-card-meta' });
      const role = bm.anchor?.role || (bm.kind === 'artifact' ? 'artifact' : 'assistant');
      const roleCls = role === 'user' ? 'opp-bm-role-user' : (role === 'artifact' ? 'opp-bm-role-artifact' : 'opp-bm-role-ai');
      const roleTxt = role === 'user' ? t('我', 'Me') : (role === 'artifact' ? t('文档', 'Doc') : 'AI');
      meta.appendChild(el('span', { className: `opp-bm-role-badge ${roleCls}` }, roleTxt));
      if (bm.kind === 'selection') meta.appendChild(el('span', { className: 'opp-bm-kind-badge' }, t('划词', 'Snippet')));
      if (state.activeTab === 'all' && bm.anchor?.convTitle) {
        meta.appendChild(el('span', { className: 'opp-bm-conv-name' }, bm.anchor.convTitle));
      }
      meta.appendChild(el('span', { className: 'opp-bm-time' }, formatTime(bm.updatedAt || bm.createdAt)));
      body.appendChild(meta);

      body.appendChild(el('div', { className: 'opp-bm-card-title' }, bm.title || defaultTitleFromExcerpt(bm.excerpt, role)));
      if (bm.note) body.appendChild(el('div', { className: 'opp-bm-card-note' }, bm.note));
      if (bm.excerpt) body.appendChild(el('div', { className: 'opp-bm-card-excerpt' }, bm.excerpt));

      body.addEventListener('click', () => {
        jumpToBookmark(bm).then((res) => {
          if (res && (res.jumped || res.pending)) closeDrawer();
          else showToast(t('未在当前页面找到对应消息', 'Target message not found on page'));
        });
      });

      const actions = el('div', { className: 'opp-bm-card-actions' });
      const makeMini = (iconPaths, label, extraCls, onClick) => {
        const b = el('button', {
          type: 'button',
          className: `opp-bm-mini-btn${extraCls ? ` ${extraCls}` : ''}`,
          title: label,
          'aria-label': label,
        });
        b.appendChild(createSvg(iconPaths, 13, false));
        b.addEventListener('click', (e) => { e.stopPropagation?.(); onClick(b); });
        return b;
      };

      actions.appendChild(makeMini(['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z'], t('编辑', 'Edit'), '', (b) => openEditPopover(b, bm)));
      actions.appendChild(makeMini(['M3 21c3 0 7-1 7-8V5H4c-1.25 0-2 .75-2 2v4c0 1.25.75 2 2 2h1v1c0 1-1 2-2 2v4z', 'M15 21c3 0 7-1 7-8V5h-4c-1.25 0-2 .75-2 2v4c0 1.25.75 2 2 2h1v1c0 1-1 2-2 2v4z'], t('引用到输入框', 'Insert quote'), '', () => { void insertQuote(bm); }));
      actions.appendChild(makeMini(['M8 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-2', 'M16 4h2a2 2 0 0 1 2 2v6', 'M8 2h8v4H8z'], t('复制 Markdown', 'Copy Markdown'), '', () => {
        copyText(formatQuoteText(bm)).then(() => showToast(t('已复制 Markdown', 'Markdown copied')));
      }));
      actions.appendChild(makeMini(['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6'], t('删除', 'Delete'), 'opp-bm-mini-danger', () => {
        deleteBookmark(bm.id).then(() => showToast(t('已删除书签', 'Bookmark deleted')));
      }));

      card.appendChild(body);
      card.appendChild(actions);
      return card;
    }

    function renderDrawer() {
      if (!ui.drawerList) return;
      const curCount = countCurrentConv();
      const allCount = state.bookmarks.length;
      if (ui.tabCurrent) {
        ui.tabCurrent.textContent = `${t('当前会话', 'This Chat')} (${curCount})`;
        ui.tabCurrent.classList.toggle('opp-bm-tab-active', state.activeTab === 'current');
      }
      if (ui.tabAll) {
        ui.tabAll.textContent = `${t('全部会话', 'All Chats')} (${allCount})`;
        ui.tabAll.classList.toggle('opp-bm-tab-active', state.activeTab === 'all');
      }
      const list = getFilteredBookmarks();
      ui.drawerList.textContent = '';
      if (list.length === 0) {
        const empty = el('div', { className: 'opp-bm-empty' });
        empty.appendChild(el('div', { className: 'opp-bm-empty-title' },
          state.searchQuery || state.colorFilter ? t('没有匹配的书签', 'No matching bookmarks') : t('还没有收藏任何书签', 'No bookmarks yet')));
        empty.appendChild(el('div', { className: 'opp-bm-empty-desc' },
          t('点击消息/产物旁的书签图标，或划词选中文本即可一键收藏（Alt+B 呼出抽屉）', 'Click bookmark icons on messages/artifacts or select text to save (Alt+B toggles drawer)')));
        ui.drawerList.appendChild(empty);
        return;
      }
      for (let i = 0; i < list.length; i += 1) {
        ui.drawerList.appendChild(buildDrawerCard(list[i]));
      }
    }

    function injectStyles() {
      if (!doc || !doc.head) return;
      doc.getElementById(STYLE_ID)?.remove?.();
      const style = doc.createElement('style');
      style.id = STYLE_ID;
      style.setAttribute(OWNED_ATTR, '1');
      style.textContent = BOOKMARKS_CSS;
      doc.head.appendChild(style);
    }

    function mountUi() {
      if (!doc || !doc.body) return;
      doc.getElementById(ROOT_ID)?.remove?.();
      const rootEl = el('div', { id: ROOT_ID });

      const fab = el('button', {
        id: FAB_ID,
        type: 'button',
        className: 'opp-bm-fab-empty',
        title: t('打开书签抽屉 (Alt+B)', 'Open Bookmarks (Alt+B)'),
        'aria-label': t('打开书签抽屉', 'Open Bookmarks'),
      });
      fab.appendChild(createBookmarkIcon(false, 14));
      const badge = el('span', { className: 'opp-bm-fab-badge' }, '0');
      fab.appendChild(badge);
      fab.addEventListener('click', toggleDrawer);
      fab.addEventListener('contextmenu', (e) => { e.preventDefault?.(); e.stopPropagation?.(); openDrawer(); });
      rootEl.appendChild(fab);

      const backdrop = el('div', { id: BACKDROP_ID });
      backdrop.addEventListener('click', closeDrawer);
      rootEl.appendChild(backdrop);

      const drawer = el('aside', { id: DRAWER_ID, role: 'dialog', 'aria-label': t('书签列表', 'Bookmarks') });
      const header = el('div', { className: 'opp-bm-drawer-header' });
      const titleWrap = el('div', { className: 'opp-bm-drawer-title' });
      titleWrap.appendChild(createBookmarkIcon(true, 15));
      titleWrap.appendChild(el('span', null, t('对话书签', 'Bookmarks')));
      header.appendChild(titleWrap);

      const hActions = el('div', { className: 'opp-bm-drawer-actions' });
      const expMdBtn = el('button', { type: 'button', className: 'opp-bm-icon-btn', 'data-opp-bm-export': 'markdown', title: t('导出 Markdown', 'Export Markdown') }, 'MD');
      expMdBtn.addEventListener('click', () => { void exportBookmarks('markdown'); });
      const expJsonBtn = el('button', { type: 'button', className: 'opp-bm-icon-btn', 'data-opp-bm-export': 'json', title: t('导出 JSON', 'Export JSON') }, 'JSON');
      expJsonBtn.addEventListener('click', () => { void exportBookmarks('json'); });
      const closeBtn = el('button', { type: 'button', className: 'opp-bm-icon-btn', 'aria-label': t('关闭', 'Close') }, '×');
      closeBtn.addEventListener('click', closeDrawer);
      hActions.appendChild(expMdBtn);
      hActions.appendChild(expJsonBtn);
      hActions.appendChild(closeBtn);
      header.appendChild(hActions);
      drawer.appendChild(header);

      const tabs = el('div', { className: 'opp-bm-tabs' });
      const tabCurrent = el('button', { type: 'button', className: 'opp-bm-tab opp-bm-tab-active', 'data-opp-bm-tab': 'current' }, t('当前会话 (0)', 'This Chat (0)'));
      const tabAll = el('button', { type: 'button', className: 'opp-bm-tab', 'data-opp-bm-tab': 'all' }, t('全部会话 (0)', 'All Chats (0)'));
      tabCurrent.addEventListener('click', () => { state.activeTab = 'current'; renderDrawer(); });
      tabAll.addEventListener('click', () => { state.activeTab = 'all'; renderDrawer(); });
      tabs.appendChild(tabCurrent);
      tabs.appendChild(tabAll);
      drawer.appendChild(tabs);

      const filterBar = el('div', { className: 'opp-bm-filter-bar' });
      const searchInput = el('input', {
        type: 'search',
        className: 'opp-bm-input',
        'data-opp-bm-search': '1',
        placeholder: t('搜索标题、备注、摘要或会话…', 'Search title, note, excerpt, chat…'),
      });
      isolateInputEvents(searchInput);
      searchInput.addEventListener('input', () => { state.searchQuery = searchInput.value; renderDrawer(); });
      filterBar.appendChild(searchInput);

      const colorRow = el('div', { className: 'opp-bm-color-row' });
      const filterDots = [];
      for (let i = 0; i < COLORS.length; i += 1) {
        const c = COLORS[i];
        const dot = el('button', {
          type: 'button',
          className: 'opp-bm-color-dot',
          'data-color': c.id,
          title: isZh() ? c.zh : c.en,
          'aria-label': isZh() ? c.zh : c.en,
          style: { backgroundColor: c.hex },
        });
        dot.addEventListener('click', () => {
          state.colorFilter = state.colorFilter === c.id ? '' : c.id;
          for (let j = 0; j < filterDots.length; j += 1) {
            filterDots[j].classList.toggle('opp-bm-selected', filterDots[j].getAttribute('data-color') === state.colorFilter);
          }
          renderDrawer();
        });
        filterDots.push(dot);
        colorRow.appendChild(dot);
      }
      filterBar.appendChild(colorRow);
      drawer.appendChild(filterBar);

      const list = el('div', { className: 'opp-bm-list' });
      drawer.appendChild(list);
      rootEl.appendChild(drawer);
      doc.body.appendChild(rootEl);

      ui.root = rootEl;
      ui.fab = fab;
      ui.fabBadge = badge;
      ui.backdrop = backdrop;
      ui.drawer = drawer;
      ui.drawerList = list;
      ui.tabCurrent = tabCurrent;
      ui.tabAll = tabAll;
      ui.searchInput = searchInput;
      ui.colorRow = colorRow;
    }

    function isToggleShortcut(e) {
      const keyB = String(e.code || '') === 'KeyB' || String(e.key || '').toLowerCase() === 'b';
      if (!keyB) return false;
      return Boolean(e.altKey) && !e.ctrlKey && !e.metaKey && !e.shiftKey;
    }

    function scheduleScan() {
      if (scanScheduled || destroyed || doc.hidden) return;
      scanScheduled = true;
      trackTimeout(() => {
        scanScheduled = false;
        if (destroyed || doc.hidden) return;
        const href = String((win.location && (win.location.href || win.location.pathname)) || '');
        if (href !== state.lastUrl) {
          state.lastUrl = href;
          closePopover();
          updateFabBadge();
          if (state.drawerOpen) renderDrawer();
        }
        syncAllButtons();
        updateFabBadge();
        checkPendingJump();
      }, 220);
    }

    function setupListeners() {
      if (doc.body && typeof win.MutationObserver === 'function') {
        const bmNoiseSel = '#opp-capsule-strip, [id^="opp-capsule-pop-"], [data-opp-owned="1"], #opp-neko-pet-root, #agy-gemini-pet-root, #agy-gemini-pet-particles, #agy-gemini-pet-fx, #agy-gemini-pet-menu, #opp-hakimi-stage, #hagemi-pet-host, .ag-cs-ripple-host, [data-testid="model-selector-panel"], .ces-ag-section';
        const mo = new win.MutationObserver((mutations) => {
          if (destroyed || doc.hidden) return;
          for (let i = 0; i < mutations.length; i += 1) {
            const target = mutations[i].target;
            if (target && isInsideOwnedUi(target)) continue;
            const elNode = target?.closest ? target : target?.parentElement;
            if (elNode?.closest?.(bmNoiseSel)) continue;
            scheduleScan();
            break;
          }
        });
        mo.observe(doc.body, { childList: true, subtree: true });
        observers.push(mo);
      }

      onEvent(win, 'popstate', scheduleScan);
      onEvent(doc, 'keydown', (e) => {
        if (!state.enabled) return;
        if (e.key === 'Escape') {
          if (ui.popover) closePopover();
          else if (state.drawerOpen) closeDrawer();
          return;
        }
        if (state.drawerOpen && ui.searchInput && e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditableTarget(e.target)) {
          e.preventDefault?.();
          ui.searchInput.focus?.();
          return;
        }
        if (isToggleShortcut(e)) {
          const target = e.target;
          const inCodeOrTerminal = Boolean(target && typeof target.closest === 'function' && target.closest('.xterm, .monaco-editor'));
          if (!state.drawerOpen && (inCodeOrTerminal || (isEditableTarget(target) && !isInsideOwnedUi(target)))) {
            return;
          }
          e.preventDefault?.();
          e.stopPropagation?.();
          toggleDrawer();
        }
      });

      onEvent(doc, 'mousedown', (e) => {
        const target = e.target;
        if (ui.selectionBar && !ui.selectionBar.contains(target)) hideSelectionBar();
        if (ui.popover && !ui.popover.contains(target)) {
          if (target && typeof target.closest === 'function' && (target.closest('[data-opp-bm-btn="1"]') || target.closest('[data-opp-bm-artifact-btn="1"]'))) {
            return;
          }
          closePopover();
        }
      });

      const scheduleSel = () => {
        clearTrackedTimeout(selectionTimer);
        selectionTimer = trackTimeout(() => { selectionTimer = null; updateSelectionBar(); }, 80);
      };
      onEvent(doc, 'mouseup', scheduleSel);
      onEvent(doc, 'selectionchange', scheduleSel);
    }

    function applyEnabledState() {
      if (!state.enabled) {
        closePopover();
        closeDrawer();
        removeAllMountedButtons();
        if (ui.fab) ui.fab.style.display = 'none';
      } else {
        if (ui.fab) ui.fab.style.display = '';
        syncAllButtons();
        updateFabBadge();
      }
    }

    // Boot
    state.lastUrl = String((win.location && (win.location.href || win.location.pathname)) || '');
    injectStyles();
    mountUi();
    setupListeners();
    applyEnabledState();
    void refreshFromHost();

    const api = {
      sync(nextCfg) {
        if (destroyed) return;
        if (nextCfg && typeof nextCfg === 'object') {
          hostCfg = { ...hostCfg, ...nextCfg };
          state.enabled = hostCfg.bookmarksEnabled !== false;
        }
        applyEnabledState();
        if (state.drawerOpen) renderDrawer();
      },
      openDrawer,
      closeDrawer,
      toggleDrawer,
      refresh: refreshFromHost,
      scanNow() {
        if (destroyed) return;
        syncAllButtons();
        updateFabBadge();
        if (state.drawerOpen) renderDrawer();
      },
      updateSelectionBar,
      openEditPopover,
      upsertBookmark,
      deleteBookmark,
      clearConversation,
      jumpToBookmark,
      insertQuote,
      exportBookmarks,
      getActiveConversation,
      getState() {
        return {
          destroyed,
          hasBooted,
          mounted: Boolean(doc.getElementById(ROOT_ID)),
          enabled: state.enabled,
          drawerOpen: state.drawerOpen,
          activeTab: state.activeTab,
          searchQuery: state.searchQuery,
          colorFilter: state.colorFilter,
          convId: getActiveConversation().convId,
          scrollLockActive,
          bookmarks: state.bookmarks.slice(),
        };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        cancelActiveScrollLock();
        activeJumpToken += 1;
        clearTrackedTimeout(bridgeRetryTimer);
        clearTrackedTimeout(selectionTimer);
        clearTrackedTimeout(toastTimer);
        for (const id of timers) clearTimeout(id);
        timers.clear();
        for (let i = 0; i < observers.length; i += 1) {
          try { observers[i].disconnect(); } catch {}
        }
        observers.length = 0;
        while (cleanups.length) {
          const fn = cleanups.pop();
          try { fn(); } catch {}
        }
        hideSelectionBar();
        closePopover();
        removeAllMountedButtons();
        try { doc.getElementById(ROOT_ID)?.remove?.(); } catch {}
        try { doc.getElementById(STYLE_ID)?.remove?.(); } catch {}
        try {
          for (const owned of Array.from(doc.querySelectorAll?.(`[${OWNED_ATTR}="1"]`) || [])) {
            owned.remove?.();
          }
        } catch {}
        ui.root = null;
        ui.fab = null;
        ui.drawer = null;
        ui.selectionBar = null;
        ui.toast = null;
        try {
          if (win && win.__agPrismBookmarks === api) delete win.__agPrismBookmarks;
          if (G.__agPrismBookmarks === api) delete G.__agPrismBookmarks;
        } catch {}
      },
    };

    try { if (win) win.__agPrismBookmarks = api; } catch {}
    try { G.__agPrismBookmarks = api; } catch {}
    return api;
  }

  try { if (typeof window !== 'undefined') window.__agPrismBookmarksFactory = mountBookmarks; } catch {}
  G.__agPrismBookmarksFactory = mountBookmarks;

  const noAuto = (typeof window !== 'undefined' && window.__agPrismBookmarksDisableAutoBoot) || G.__agPrismBookmarksDisableAutoBoot;
  if (!noAuto && G.document && G.document.documentElement) {
    mountBookmarks(G.__agPrismBookmarksBootCfg || {});
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
