// Obsidian Prism — Omni Thin Bridge Client (Ch2)
// Routes file:// links, context menus & unsupported-file fallbacks to Better Sidebar「文件工作台」,
// and keeps instant zero-latency in-page Mermaid zoom lightbox.

(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const W = root || (typeof window !== 'undefined' ? window : globalThis);
  if (W && W.document && !W.__agPrismOmniDisableAutoBoot) {
    try { W.__agPrismOmni?.destroy?.(); } catch (_) {}
    const instance = api.createOmniClient({ window: W, document: W.document });
    W.__agPrismOmni = instance;
    if (typeof globalThis !== 'undefined') globalThis.__agPrismOmni = instance;
    const initCfg = W.__agPrism?.getState?.()?.cfg || W.__agPrismOmniBootCfg || null;
    instance.sync(initCfg, W.__agPrismOmniServerMeta || null);
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const VERSION = '2.3.0';
  const STYLE_ID = 'ag-prism-omni-css';
  const HL_URL = 'ag-omni-url';
  const HL_PATH = 'ag-omni-path';
  const REMOTE_RE = /^(?:ssh-remote|wsl|dev-container|attached-container|tunnel|codespaces|remote)(?:\+|$|:)/i;
  const REMOTE_URL_RE = /(?:^|[?&#])(?:remoteAuthority|vscodeRemoteAuthority)=([^&#]+)|(?:vscode-remote:|ssh-remote\+|dev-container\+)/i;
  const REMOTE_TITLE_RE = /\[(?:SSH|WSL|Dev Container|Tunnel|Codespaces)(?::|\]|\s)/i;
  const UNSUPPORTED_SEL = '[data-testid="binary-file-no-preview"],[data-testid="artifact-pdf-no-preview"]';
  const BARE_TOKEN_RE = /(https?:\/\/[^\s<>"'`()\[\]{}，。；：、！？]+|(?:[A-Za-z]:\\|\/(?:Users|home|var|tmp|opt|etc)\/)[^\s<>"'`()\[\]{}，。；：、！？]+(?:#L?\d+(?:-L?\d+)?|:\d+(?:[:\-]\d+)?)?)/g;
  const MERMAID_ROLE_RE = /flowchart|sequence|state|class|er|gantt|pie|gitgraph|mindmap|timeline|journey|quadrant|diagram/i;

  const PREVIEW_KIND_BY_EXT = Object.freeze({
    mp4: 'video', webm: 'video', mov: 'video', mp3: 'audio', wav: 'audio', ogg: 'audio', flac: 'audio',
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'svg', bmp: 'image',
    tif: 'image', tiff: 'image', heic: 'image', psd: 'image', exr: 'image', hdr: 'image',
    pdf: 'pdf', html: 'html', htm: 'html', csv: 'table', tsv: 'table',
    xlsx: 'office', xlsm: 'office', xls: 'office', docx: 'office', pptx: 'office',
    ttf: 'font', otf: 'font', woff: 'font', woff2: 'font', mmd: 'mermaid', mermaid: 'mermaid',
  });
  const BLOCKED_EXT_RE = /\.(?:bat|cmd|ps1|psm1|psd1|vbs|vbe|wsf|wsh|ws|sct|hta|scr|pif|com|msi|msp|reg|lnk|url|scf|exe|dll|cpl|msc|jar|jse|js|cjs|mjs|appref-ms|search-ms|library-ms|app|command|terminal|chm|iso|img|vhd|vhdx|inf)$/i;
  const AUTO_PREVIEW_EXTS = Object.freeze(['pdf', 'xlsx', 'xlsm', 'xls', 'docx', 'pptx', 'mmd', 'mermaid', 'ttf', 'otf', 'woff2']);
  const AUTO_PREVIEW_MAX_BYTES = 20 * 1024 * 1024;

  const STRINGS = {
    zh: {
      openPreview: '在「文件工作台」打开',
      openExternal: '用系统默认应用打开',
      revealFolder: '在资源管理器中显示',
      copyPath: '复制路径',
      insertMention: '插入 @引用',
      zoomDiagram: '放大图表',
      openUrl: '打开链接',
      copyUrl: '复制链接',
      queuedToast: '已排入右侧「文件工作台」，展开右侧栏即可查看',
      copiedToast: '已复制',
      copySvg: '复制 SVG',
      close: '关闭',
      toggleBg: '切换底色',
    },
    en: {
      openPreview: 'Open in File Workbench',
      openExternal: 'Open with Default App',
      revealFolder: 'Reveal in Folder',
      copyPath: 'Copy Path',
      insertMention: 'Insert @Mention',
      zoomDiagram: 'Zoom Diagram',
      openUrl: 'Open Link',
      copyUrl: 'Copy Link',
      queuedToast: 'Queued for File Workbench — open the right sidebar to view',
      copiedToast: 'Copied',
      copySvg: 'Copy SVG',
      close: 'Close',
      toggleBg: 'Toggle BG',
    },
  };

  const CSS_TEXT = [
    '.ag-omni-menu{position:fixed;z-index:2147483520;min-width:196px;max-width:300px;padding:4px;border-radius:10px;border:1px solid var(--ag-cs-border-2,rgba(148,163,184,.28));background:var(--ag-cs-surface-2,rgba(20,24,34,.96));color:var(--ag-cs-fg,#e5e7eb);box-shadow:0 10px 30px rgba(0,0,0,.4);backdrop-filter:blur(14px);font-size:12px;font-family:inherit;user-select:none}',
    '.ag-omni-menu-hdr{padding:5px 9px 4px;font-size:10.5px;opacity:.65;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-bottom:1px solid rgba(148,163,184,.16);margin-bottom:3px}',
    '.ag-omni-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:6px 9px;border:0;border-radius:6px;background:transparent;color:inherit;font-size:12px;text-align:left;cursor:pointer}',
    '.ag-omni-menu-item:hover,.ag-omni-menu-item.is-active{background:rgba(99,102,241,.22)}',
    '.ag-omni-mermaid-zoom-btn{position:absolute;top:6px;right:6px;z-index:3;height:24px;padding:0 7px;border-radius:5px;border:1px solid rgba(148,163,184,.32);background:rgba(15,23,42,.78);color:#e2e8f0;font-size:11px;cursor:pointer;opacity:0;transition:opacity .15s}',
    '[data-omni-mermaid-box]:hover .ag-omni-mermaid-zoom-btn,.ag-omni-mermaid-zoom-btn:focus-visible{opacity:1}',
    '.ag-omni-lightbox{position:fixed;inset:0;z-index:2147483525;display:flex;flex-direction:column;background:rgba(9,13,22,.88);backdrop-filter:blur(6px)}',
    '.ag-omni-lb-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;background:rgba(17,22,34,.96);border-bottom:1px solid rgba(148,163,184,.2);color:#e2e8f0;font-size:12px}',
    '.ag-omni-lb-actions{display:flex;align-items:center;gap:6px}',
    '.ag-omni-lb-btn{padding:4px 9px;border-radius:6px;border:1px solid rgba(148,163,184,.28);background:rgba(30,41,59,.8);color:#e2e8f0;font-size:11.5px;cursor:pointer}',
    '.ag-omni-lb-btn.is-active{background:rgba(99,102,241,.45);border-color:rgba(129,140,248,.6)}',
    '.ag-omni-lb-stage{flex:1;overflow:auto;display:flex;align-items:center;justify-content:center;padding:20px;background:#0f172a}',
    '.ag-omni-lb-stage.is-light{background:#f8fafc}',
    '.ag-omni-lb-stage svg{max-width:100%;height:auto;display:block}',
    '.ag-omni-aux-btn{margin-top:10px;padding:6px 14px;border-radius:7px;border:1px solid rgba(99,102,241,.5);background:rgba(99,102,241,.18);color:inherit;font-size:12px;font-weight:500;cursor:pointer}',
    '.ag-omni-aux-btn:hover{background:rgba(99,102,241,.32)}',
    '.ag-omni-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:2147483530;padding:7px 14px;border-radius:999px;background:rgba(17,24,39,.94);color:#f3f4f6;border:1px solid rgba(148,163,184,.28);font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none}',
    '::highlight(ag-omni-url){color:#60a5fa;text-decoration:underline}',
    '::highlight(ag-omni-path){color:#a5b4fc;text-decoration:underline dotted}',
  ].join('\n');

  function detectRemoteAuthority(win, doc) {
    const w = win || (typeof window !== 'undefined' ? window : null);
    const d = doc || w?.document || null;
    const direct = String(w?.__agPrismRemoteAuthority || '').trim();
    if (direct) return direct;
    const scopeAttr = String(d?.documentElement?.getAttribute?.('data-ag-prism-scope') || '').trim();
    if (/^(?:ssh|remote|wsl|dev-container):/i.test(scopeAttr)) return scopeAttr;
    try {
      const href = decodeURIComponent(String((w?.location?.href || '') + (w?.location?.search || '')));
      const m = href.match(REMOTE_URL_RE);
      if (m) return m[1] || m[0];
    } catch (_) {}
    const title = String(d?.title || '');
    if (REMOTE_TITLE_RE.test(title)) return 'remote-title';
    return '';
  }

  function isRemoteWindow(win, doc) {
    const auth = detectRemoteAuthority(win, doc);
    return Boolean(auth && (auth === 'remote-title' || REMOTE_RE.test(auth) || /^(?:ssh|remote|wsl|dev-container):/i.test(auth)));
  }

  function shortStableHash(input) {
    const s = String(input || '');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  function normalizeLangCode(raw) {
    const s = String(raw || '').toLowerCase();
    return s.startsWith('en') ? 'en' : 'zh';
  }

  function splitPathAndLineRange(rawInput) {
    let clean = String(rawInput || '').trim();
    let lineStart = null;
    let lineEnd = null;
    const hm = /#L?(\d+)(?:-(?:L)?(\d+))?$/i.exec(clean);
    if (hm) {
      lineStart = parseInt(hm[1], 10);
      lineEnd = hm[2] ? parseInt(hm[2], 10) : lineStart;
      clean = clean.slice(0, hm.index);
    } else {
      const cm = /^(.*?):(\d+)(?:(?:-(\d+))|(?::\d+))?$/.exec(clean);
      if (cm && cm[1] && !/^[A-Za-z]$/.test(cm[1])) {
        clean = cm[1];
        lineStart = parseInt(cm[2], 10);
        lineEnd = cm[3] ? parseInt(cm[3], 10) : lineStart;
      }
    }
    return { path: clean, lineStart, lineEnd };
  }

  function parseFileUriToPath(rawUriOrPath) {
    let s = String(rawUriOrPath || '').trim();
    if (!s) return '';
    const sp = splitPathAndLineRange(s);
    s = sp.path;
    if (/^file:\/\//i.test(s)) {
      s = s.replace(/^file:\/\/(?:localhost)?/i, '');
      try { s = decodeURIComponent(s); } catch (_) {}
      if (/^\/[A-Za-z]:/.test(s)) s = s.slice(1);
    }
    return s;
  }

  function detectPreviewKind(filePath, explicitKind) {
    if (explicitKind) return explicitKind;
    const m = /\.([a-z0-9]+)$/i.exec(String(filePath || ''));
    return m ? (PREVIEW_KIND_BY_EXT[m[1].toLowerCase()] || 'text') : 'text';
  }

  function computeRelativePath(absOrRawPath, workspaceRoot) {
    const a = String(absOrRawPath || '').replace(/\\/g, '/');
    const r = String(workspaceRoot || '').replace(/\\/g, '/').replace(/\/+$/, '');
    if (!r) return a;
    return a.toLowerCase().startsWith(r.toLowerCase() + '/') ? a.slice(r.length + 1) : a;
  }

  function tokenizeBareText(text) {
    const out = [];
    const s = String(text || '');
    if (!s || (!s.includes('http') && !s.includes(':\\') && !s.includes('/'))) return out;
    BARE_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = BARE_TOKEN_RE.exec(s)) !== null) {
      const val = m[1];
      out.push({
        kind: /^https?:\/\//i.test(val) ? 'url' : 'path',
        text: val,
        start: m.index,
        end: m.index + val.length,
      });
    }
    return out;
  }

  function matchesShallowHostError(root) {
    if (!root || !root.textContent) return false;
    return /cannot preview|no preview available|unsupported file|binary file/i.test(root.textContent);
  }

  function isMermaidEl(el) {
    if (!el || el.nodeType !== 1) return false;
    const tid = String(el.getAttribute?.('data-testid') || '').toLowerCase();
    const cls = String(el.className || '');
    if (tid.includes('mermaid') || /\bmermaid\b/.test(cls)) return Boolean(el.querySelector?.('svg') || el.tagName === 'SVG');
    const id = String(el.id || '').toLowerCase();
    const roleDesc = String(el.getAttribute?.('aria-roledescription') || '');
    return id.startsWith('mermaid') || MERMAID_ROLE_RE.test(roleDesc);
  }

  function findMermaidTarget(startEl) {
    let cur = startEl;
    for (let i = 0; cur && i < 6; i++, cur = cur.parentElement) {
      if (cur.hasAttribute?.('data-omni-mermaid-box') || isMermaidEl(cur)) return cur;
    }
    return null;
  }

  function isPathLike(s) {
    if (typeof s !== 'string') return false;
    const t = s.trim();
    if (!t || t.length > 1024 || /[\r\n]/.test(t)) return false;
    return /^(?:file:\/\/|[A-Za-z]:[\\/]|\/(?:Users|home|var|tmp|opt|etc)\/)/i.test(t);
  }

  function readFiberFileHint(el, maxDepth = 20) {
    if (!el || typeof el !== 'object') return '';
    try {
      const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber') || k.startsWith('__reactProps'));
      let cur = fk ? el[fk] : null;
      for (let depth = 0; depth < maxDepth && cur; depth++, cur = cur.return) {
        if (isPathLike(cur.key)) return cur.key;
        const p = cur.memoizedProps || (depth === 0 ? cur : null);
        if (!p || typeof p !== 'object') continue;
        const direct =
          p.fileUri || p.uri || p.filePath || p.absoluteUri || p.href ||
          p['data-uri'] || p['data-active-file-uri'] || p['data-file-uri'];
        if (typeof direct === 'string' && isPathLike(direct)) return direct;
        const parsedObj = p.parsedUri || p.resource;
        const objPath = parsedObj && typeof parsedObj === 'object' ? (parsedObj.fsPath || parsedObj.path || '') : '';
        if (typeof objPath === 'string' && isPathLike(objPath)) return objPath;
        if (Array.isArray(p.artifactUris) && typeof p.artifactUris[0] === 'string' && isPathLike(p.artifactUris[0])) return p.artifactUris[0];
        if (isPathLike(p.title)) return p.title;
      }
    } catch (_) {}
    return '';
  }

  function extractAuxFileRef(panel) {
    if (!panel) return '';
    for (const k of ['data-file-path', 'data-file-uri', 'data-uri', 'data-active-file-uri', 'data-omni-aux-file']) {
      const v = panel.getAttribute?.(k) || panel.closest?.(`[${k}]`)?.getAttribute?.(k) || '';
      if (v && isPathLike(v)) return v;
    }
    const sub = panel.querySelector?.('[data-active-file-uri],[data-file-uri],[data-uri],[data-file-path]');
    if (sub) {
      for (const k of ['data-active-file-uri', 'data-file-uri', 'data-uri', 'data-file-path']) {
        const v = sub.getAttribute?.(k) || '';
        if (v && isPathLike(v)) return v;
      }
    }
    return (
      readFiberFileHint(panel, 20) ||
      readFiberFileHint(panel.firstElementChild, 10) ||
      readFiberFileHint(panel.parentElement, 20) ||
      ''
    );
  }

  function extractTargetMeta(startNode) {
    const el = startNode?.nodeType === 1 ? startNode : startNode?.parentElement;
    if (!el) return null;
    const a = el.closest?.('a[href]');
    if (a) {
      const href = String(a.getAttribute('href') || '').trim();
      if (/^file:\/\//i.test(href)) {
        const sp = splitPathAndLineRange(href);
        return { kind: 'file', filePath: parseFileUriToPath(href), rawUri: href, lineStart: sp.lineStart, lineEnd: sp.lineEnd, text: a.textContent || '' };
      }
      if (/^https?:\/\//i.test(href)) {
        return { kind: 'url', url: href, text: a.textContent || href };
      }
    }
    const btn = el.closest?.('button[title]');
    if (btn && !btn.closest?.('[data-testid="side-panel-tab-strip-scroller"], .agy-aux-tab, .ag-omni-menu, .ag-omni-lightbox')) {
      const rawTitle = String(btn.getAttribute('title') || '').trim();
      if (isPathLike(rawTitle)) {
        const sp = splitPathAndLineRange(rawTitle);
        const textSp = sp.lineStart ? sp : splitPathAndLineRange(btn.textContent || '');
        return {
          kind: 'file',
          filePath: parseFileUriToPath(sp.path || rawTitle),
          rawUri: /^file:\/\//i.test(rawTitle) ? rawTitle : '',
          lineStart: sp.lineStart ?? textSp.lineStart ?? null,
          lineEnd: sp.lineEnd ?? textSp.lineEnd ?? null,
          text: (btn.textContent || rawTitle).trim(),
        };
      }
    }
    const mm = findMermaidTarget(el);
    if (mm) {
      const svgEl = mm.tagName === 'SVG' ? mm : mm.querySelector?.('svg');
      if (svgEl) return { kind: 'mermaid', rawContent: svgEl.outerHTML, text: mm.getAttribute?.('aria-label') || 'Mermaid Diagram', element: mm };
    }
    const dataPath = el.closest?.('[data-file-path],[data-path]');
    if (dataPath) {
      const p = dataPath.getAttribute('data-file-path') || dataPath.getAttribute('data-path') || '';
      if (p) {
        const sp = splitPathAndLineRange(p);
        return { kind: 'file', filePath: parseFileUriToPath(p), lineStart: sp.lineStart, lineEnd: sp.lineEnd, text: dataPath.textContent || p };
      }
    }
    return null;
  }

  function createOmniClient(env = {}) {
    const W = env.window || (typeof window !== 'undefined' ? window : null);
    const D = env.document || W?.document || null;
    let enabled = false;
    let mounted = false;
    let destroyed = false;
    let linkTarget = 'builtin';
    let serverMeta = null;
    let activeMenuEl = null;
    let activeLightboxEl = null;
    let toastEl = null;
    let toastTimer = null;
    let observer = null;
    let rootAttrObserver = null;
    let scanTimer = null;
    const pendingRpc = new Map();
    let rpcSeq = 0;
    const textNodeTokens = new WeakMap();

    function isRemote() { return isRemoteWindow(W, D); }
    function s() { return STRINGS[normalizeLangCode(D?.documentElement?.lang || W?.navigator?.language)]; }
    function supportsHighlightApi() { return Boolean(W?.CSS?.highlights && typeof W?.Highlight === 'function'); }

    function ensureStyle() {
      if (!D?.head || D.getElementById(STYLE_ID)) return;
      const st = D.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS_TEXT;
      D.head.appendChild(st);
    }

    function showToast(msg) {
      if (!D?.body) return;
      if (!toastEl) {
        toastEl = D.createElement('div');
        toastEl.className = 'ag-omni-toast';
        D.body.appendChild(toastEl);
      }
      toastEl.textContent = msg;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { try { toastEl?.remove(); } catch (_) {} toastEl = null; }, 2600);
    }

    function callOmniRpc(action, params = {}, timeoutMs = 8000) {
      if (typeof W?.__agPrismOmniBridge?.call === 'function') {
        return Promise.resolve(W.__agPrismOmniBridge.call({ action, ...params }, timeoutMs));
      }
      if (typeof W?.__agPrismOmniCall !== 'function') {
        return Promise.resolve({ ok: false, offline: true, action });
      }
      if (typeof W?.__agPrismOmniResolve !== 'function') {
        W.__agPrismOmniResolve = (resId, payload) => {
          const entry = pendingRpc.get(resId);
          if (!entry) return;
          clearTimeout(entry.timer);
          pendingRpc.delete(resId);
          entry.resolve(payload);
        };
      }
      return new Promise((resolve) => {
        const id = ++rpcSeq;
        const timer = setTimeout(() => { pendingRpc.delete(id); resolve({ ok: false, timeout: true, action }); }, timeoutMs);
        pendingRpc.set(id, { resolve, timer });
        try {
          W.__agPrismOmniCall(JSON.stringify({ ...params, id, action, input: { action, ...params } }));
        } catch (err) {
          clearTimeout(timer);
          pendingRpc.delete(id);
          resolve({ ok: false, action, error: String(err?.message || err) });
        }
      });
    }

    function discoverWorkspaceRoot() {
      const ws = W?.__agPrism?.getState?.()?.workspaceRoot || W?.__agWorkspaceRoot || '';
      return typeof ws === 'string' ? ws : '';
    }

    async function copyText(text) {
      try {
        if (W?.navigator?.clipboard?.writeText) { await W.navigator.clipboard.writeText(text); showToast(s().copiedToast); return true; }
      } catch (_) {}
      return false;
    }

    function isWorkbenchLabel(el) {
      const t = String(el?.textContent || '').trim();
      const ti = String(el?.getAttribute?.('title') || '').trim();
      const al = String(el?.getAttribute?.('aria-label') || '').trim();
      if (/^(?:close|关闭)\b/i.test(al)) return false;
      return t === '文件工作台' || t === 'Better Sidebar' || ti === '文件工作台' || ti === 'Better Sidebar' || al === '文件工作台' || al === 'Better Sidebar';
    }

    function isWorkbenchMenuItem(el) {
      if (!el || el.closest?.('[data-testid="agent-response"], [data-testid="planner-response-text"], [data-testid="conversation-view"], .ag-omni-menu, .ag-omni-lightbox')) return false;
      const al = String(el?.getAttribute?.('aria-label') || '').trim();
      if (/^(?:close|关闭)\b/i.test(al)) return false;
      const t = String(el?.textContent || '').trim();
      const ti = String(el?.getAttribute?.('title') || '').trim();
      const match = (s) => s === '文件工作台' || s === 'Better Sidebar' || s.startsWith('文件工作台') || s.startsWith('Better Sidebar');
      return match(t) || match(ti) || match(al);
    }

    function isAuxSidebarCollapsed() {
      if (!D) return false;
      try {
        const toggleBtn = D.querySelector?.('[data-testid="toggle-aux-sidebar"]');
        if (toggleBtn) {
          const exp = toggleBtn.getAttribute?.('aria-expanded');
          if (exp === 'false') return true;
          if (exp === 'true') return false;
        }
        const scope = D.querySelector?.('[data-aux-pane-open], [data-side-panel-open]');
        if (scope) {
          if (scope.getAttribute?.('data-aux-pane-open') === 'false' || scope.getAttribute?.('data-side-panel-open') === 'false') return true;
        }
      } catch (_) {}
      return false;
    }

    function expandAuxSidebarIfCollapsed() {
      if (!D || !isAuxSidebarCollapsed()) return false;
      try {
        const toggleBtn = D.querySelector?.('[data-testid="toggle-aux-sidebar"]');
        if (toggleBtn && typeof toggleBtn.click === 'function') {
          toggleBtn.click();
          return true;
        }
      } catch (_) {}
      return false;
    }

    function findWorkspaceSidebarTab() {
      if (!D) return null;
      const collectScrollers = () => {
        const all = D.querySelectorAll?.('[data-testid="side-panel-tab-strip-scroller"]');
        if (all && all.length) return Array.from(all);
        const one = D.querySelector?.('[data-testid="side-panel-tab-strip-scroller"]');
        return one ? [one] : [];
      };
      const isInOpenContainer = (el) => {
        const scope = el?.closest?.('[data-aux-pane-open], [data-side-panel-open]');
        if (!scope) return true;
        return scope.getAttribute?.('data-aux-pane-open') !== 'false' && scope.getAttribute?.('data-side-panel-open') !== 'false';
      };
      try {
        const scrollers = collectScrollers();
        let fallbackMatch = null;
        for (const strip of scrollers) {
          for (const el of strip.querySelectorAll?.('.agy-aux-tab, button, [role="tab"]') || []) {
            if (isWorkbenchLabel(el)) {
              if (isInOpenContainer(el)) return el;
              if (!fallbackMatch) fallbackMatch = el;
            }
          }
        }
        if (fallbackMatch) return fallbackMatch;
        for (const el of D.querySelectorAll?.('.agy-aux-tab button, [role="tab"]') || []) {
          if (el.closest?.('[data-testid="agent-response"], [data-testid="planner-response-text"], [data-testid="conversation-view"]')) continue;
          if (isWorkbenchLabel(el)) return el;
        }
      } catch (_) {}
      return null;
    }

    function getActiveConversationId() {
      try {
        const m = String(W?.location?.pathname || '').match(/\/c\/([^/?#]+)/);
        return m ? m[1] : '';
      } catch (_) {
        return '';
      }
    }

    function nudgeWorkspaceSidebarIframes(payload = null) {
      if (!D) return;
      try {
        const frames = Array.from(D.querySelectorAll?.('iframe[data-testid="sidecar-iframe"], iframe[title="文件工作台"], iframe[title="Better Sidebar"]') || [])
          .filter((fr) => {
            const title = String(fr.getAttribute?.('title') || '').trim();
            const src = String(fr.getAttribute?.('src') || '');
            return title === '文件工作台' || title === 'Better Sidebar' || src.includes('workspace_sidebar');
          });
        if (!frames.length) return;
        const activeCid = getActiveConversationId();
        let targets = [];
        if (activeCid) {
          targets = frames.filter((fr) => String(fr.getAttribute?.('src') || '').includes(`conversationId=${activeCid}`));
        }
        if (!targets.length) {
          targets = frames.filter((fr) => {
            if (typeof fr.getBoundingClientRect !== 'function') return false;
            const r = fr.getBoundingClientRect();
            return r && r.width > 0 && r.height > 0;
          });
        }
        if (!targets.length) targets = frames;
        const msg = payload && typeof payload === 'object'
          ? { type: 'opp-pending-open', ...payload }
          : { type: 'opp-pending-open' };
        for (const fr of targets) {
          try { fr.contentWindow?.postMessage?.(msg, '*'); } catch (_) {}
        }
      } catch (_) {}
    }

    function focusWorkspaceSidebarTab(directPayload = null) {
      const el = findWorkspaceSidebarTab();
      if (!el) return false;
      expandAuxSidebarIfCollapsed();
      const innerBtn = el.tagName === 'BUTTON' ? el : (el.querySelector?.('button') || el);
      innerBtn?.click?.();
      nudgeWorkspaceSidebarIframes(directPayload);
      return true;
    }

    const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

    async function waitForWorkbenchMenuItem(timeoutMs = 420) {
      if (!D) return null;
      const sel = '[role="menuitem"], [role="option"], [role="menu"] button, [data-base-ui-portal] button, [data-radix-popper-content-wrapper] button, [data-floating-ui-portal] button';
      const deadline = Date.now() + timeoutMs;
      while (Date.now() <= deadline) {
        try {
          for (const el of D.querySelectorAll?.(sel) || []) {
            if (isWorkbenchMenuItem(el)) return el;
          }
        } catch (_) {}
        await sleepMs(25);
      }
      return null;
    }

    function closeOpenedMenuTrigger(trigger) {
      try {
        if (trigger && trigger.getAttribute?.('aria-expanded') === 'true') {
          trigger.click?.();
          return;
        }
        if (D?.dispatchEvent && typeof KeyboardEvent === 'function') {
          D.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        }
      } catch (_) {}
    }

    async function ensureWorkspaceSidebarOpen(directPayload = null) {
      if (!D) return false;
      const wasCollapsed = isAuxSidebarCollapsed();
      if (focusWorkspaceSidebarTab(directPayload)) {
        if (wasCollapsed) {
          setTimeout(() => {
            const tab = findWorkspaceSidebarTab();
            if (tab) {
              const innerBtn = tab.tagName === 'BUTTON' ? tab : (tab.querySelector?.('button') || tab);
              innerBtn?.click?.();
            }
          }, 60);
          setTimeout(() => nudgeWorkspaceSidebarIframes(directPayload), 120);
          setTimeout(() => nudgeWorkspaceSidebarIframes(directPayload), 280);
        }
        return true;
      }
      const clickAndCheckMenu = async (trigger) => {
        if (!trigger || typeof trigger.click !== 'function') return null;
        trigger.click();
        const item = await waitForWorkbenchMenuItem(420);
        if (!item) closeOpenedMenuTrigger(trigger);
        return item;
      };
      let menuItem = await clickAndCheckMenu(D.querySelector?.('[data-testid="overview-panel-row-plugins"]'));
      if (!menuItem) {
        if (expandAuxSidebarIfCollapsed()) {
          await sleepMs(60);
          if (focusWorkspaceSidebarTab(directPayload)) return true;
        }
        menuItem = await clickAndCheckMenu(D.querySelector?.('[data-testid="side-panel-new-tab-button"]'));
      }
      if (!menuItem) return false;
      menuItem.click?.();
      await sleepMs(90);
      if (isAuxSidebarCollapsed()) expandAuxSidebarIfCollapsed();
      nudgeWorkspaceSidebarIframes(directPayload);
      setTimeout(() => nudgeWorkspaceSidebarIframes(directPayload), 220);
      setTimeout(() => nudgeWorkspaceSidebarIframes(directPayload), 480);
      return true;
    }

    async function openFile(rawFilePath, opts = {}) {
      const sp = splitPathAndLineRange(rawFilePath);
      const cleanPath = parseFileUriToPath(sp.path || rawFilePath);
      if (!cleanPath) return { ok: false };
      const wsHint = opts.workspaceHint || discoverWorkspaceRoot();
      if (opts.mode === 'external' || linkTarget === 'external') {
        if (BLOCKED_EXT_RE.test(cleanPath)) return { ok: false, blocked: true, error: 'Blocked script/executable extension' };
        return callOmniRpc('openExternal', { path: cleanPath, workspaceHint: wsHint });
      }
      const openId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const lineStart = opts.lineStart ?? sp.lineStart ?? null;
      const lineEnd = opts.lineEnd ?? sp.lineEnd ?? null;
      const title = opts.title || '';
      const directPayload = { id: openId, path: cleanPath, workspaceRoot: wsHint, lineStart, lineEnd, title };
      const rpcPromise = callOmniRpc('openInWorkspaceSidebar', {
        id: openId,
        path: cleanPath,
        workspaceHint: wsHint,
        lineStart,
        lineEnd,
        title,
      });
      const focused = await ensureWorkspaceSidebarOpen(directPayload);
      const res = await rpcPromise;
      if (res && res.ok) {
        if (!focused) showToast(s().queuedToast);
        else nudgeWorkspaceSidebarIframes(directPayload);
        return res;
      }
      if (res && res.blocked) return res;
      if (BLOCKED_EXT_RE.test(cleanPath)) return res || { ok: false, blocked: true };
      return callOmniRpc('openExternal', { path: cleanPath, workspaceHint: wsHint });
    }

    function openUrl(rawUrl) {
      const u = String(rawUrl || '').trim();
      if (!/^https?:\/\//i.test(u)) return Promise.resolve({ ok: false });
      return callOmniRpc('openExternal', { target: u });
    }

    function openMermaidLightbox(svgMarkup, title) {
      if (!D?.body || !svgMarkup) return;
      closeMermaidLightbox();
      const overlay = D.createElement('div');
      overlay.className = 'ag-omni-lightbox';
      let zoom = 100;
      let isLight = false;
      const bar = D.createElement('div');
      bar.className = 'ag-omni-lb-bar';
      const titleEl = D.createElement('span');
      titleEl.textContent = title || s().zoomDiagram;
      const actions = D.createElement('div');
      actions.className = 'ag-omni-lb-actions';

      const stage = D.createElement('div');
      stage.className = 'ag-omni-lb-stage';
      stage.innerHTML = svgMarkup;
      const svgEl = stage.querySelector('svg');
      const applyZoom = () => {
        if (!svgEl) return;
        if (zoom === 0) { svgEl.style.width = ''; svgEl.style.maxWidth = '100%'; }
        else { svgEl.style.maxWidth = 'none'; svgEl.style.width = `${zoom}%`; }
      };
      for (const z of [75, 100, 150, 200]) {
        const b = D.createElement('button');
        b.type = 'button';
        b.className = `ag-omni-lb-btn${z === zoom ? ' is-active' : ''}`;
        b.textContent = `${z}%`;
        b.addEventListener('click', () => {
          zoom = z;
          actions.querySelectorAll('[data-z]').forEach((x) => x.classList.toggle('is-active', Number(x.dataset.z) === z));
          applyZoom();
        });
        b.dataset.z = String(z);
        actions.appendChild(b);
      }
      const bgBtn = D.createElement('button');
      bgBtn.type = 'button';
      bgBtn.className = 'ag-omni-lb-btn';
      bgBtn.textContent = s().toggleBg;
      bgBtn.addEventListener('click', () => { isLight = !isLight; stage.classList.toggle('is-light', isLight); });
      const copyBtn = D.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ag-omni-lb-btn';
      copyBtn.textContent = s().copySvg;
      copyBtn.addEventListener('click', () => void copyText(svgMarkup));
      const closeBtn = D.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ag-omni-lb-btn';
      closeBtn.textContent = s().close;
      closeBtn.addEventListener('click', closeMermaidLightbox);
      actions.append(bgBtn, copyBtn, closeBtn);
      bar.append(titleEl, actions);
      overlay.append(bar, stage);
      stage.addEventListener('click', (ev) => { if (ev.target === stage) closeMermaidLightbox(); });
      D.body.appendChild(overlay);
      activeLightboxEl = overlay;
    }

    function closeMermaidLightbox() {
      if (activeLightboxEl) { try { activeLightboxEl.remove(); } catch (_) {} activeLightboxEl = null; }
    }

    function closeContextMenu() {
      if (activeMenuEl) { try { activeMenuEl.remove(); } catch (_) {} activeMenuEl = null; }
    }

    function openContextMenu(clientX, clientY, header, items) {
      if (!D?.body || !items.length) return;
      closeContextMenu();
      const menu = D.createElement('div');
      menu.className = 'ag-omni-menu';
      if (header) {
        const hdr = D.createElement('div');
        hdr.className = 'ag-omni-menu-hdr';
        hdr.textContent = header;
        menu.appendChild(hdr);
      }
      for (const it of items) {
        const btn = D.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-omni-menu-item';
        btn.textContent = it.label;
        btn.addEventListener('click', (ev) => { ev.stopPropagation(); closeContextMenu(); void it.run(); });
        menu.appendChild(btn);
      }
      D.body.appendChild(menu);
      const vw = W?.innerWidth || 1280;
      const vh = W?.innerHeight || 720;
      menu.style.left = `${Math.max(8, Math.min(clientX, vw - (menu.offsetWidth || 200) - 8))}px`;
      menu.style.top = `${Math.max(8, Math.min(clientY, vh - (menu.offsetHeight || 160) - 8))}px`;
      activeMenuEl = menu;
    }

    function insertMention(filePath) {
      const composer = D?.querySelector?.('textarea, [contenteditable="true"]');
      if (!composer) return void copyText(`@${filePath}`);
      composer.focus();
      const rel = computeRelativePath(filePath, discoverWorkspaceRoot());
      try { D.execCommand?.('insertText', false, `@${rel} `); } catch (_) { void copyText(`@${rel}`); }
    }

    function decorateMermaidAndUnsupported(scope) {
      if (!scope?.querySelectorAll) return;
      for (const box of scope.querySelectorAll('[data-testid*="mermaid"], .mermaid, svg[id^="mermaid"], svg[aria-roledescription]')) {
        if (!box || box.hasAttribute('data-omni-mermaid-box') || !isMermaidEl(box)) continue;
        box.setAttribute('data-omni-mermaid-box', '1');
        if (W?.getComputedStyle?.(box)?.position === 'static') box.style.position = 'relative';
        const btn = D.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-omni-mermaid-zoom-btn';
        btn.setAttribute('data-testid', 'ag-omni-mermaid-zoom');
        btn.textContent = '⤢';
        btn.title = s().zoomDiagram;
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const svg = box.tagName === 'SVG' ? box : box.querySelector('svg');
          if (svg) openMermaidLightbox(svg.outerHTML, s().zoomDiagram);
        });
        box.appendChild(btn);
      }
      for (const panel of scope.querySelectorAll(UNSUPPORTED_SEL)) {
        if (panel.querySelector('.ag-omni-aux-btn')) continue;
        const p = extractAuxFileRef(panel);
        if (!p) continue;
        const btn = D.createElement('button');
        btn.type = 'button';
        btn.className = 'ag-omni-aux-btn';
        btn.textContent = s().openPreview;
        btn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); void openFile(p); });
        panel.appendChild(btn);
      }
    }

    function resolveCaretPoint(clientX, clientY) {
      if (!D || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
      try {
        if (typeof D.caretRangeFromPoint === 'function') {
          const r = D.caretRangeFromPoint(clientX, clientY);
          if (r && r.startContainer) return { node: r.startContainer, offset: r.startOffset };
        }
        if (typeof D.caretPositionFromPoint === 'function') {
          const p = D.caretPositionFromPoint(clientX, clientY);
          if (p && p.offsetNode) return { node: p.offsetNode, offset: p.offset };
        }
      } catch (_) {}
      return null;
    }

    function hitTestHighlightedToken(clientX, clientY) {
      const pt = resolveCaretPoint(clientX, clientY);
      if (!pt || pt.node.nodeType !== 3) return null;
      const list = textNodeTokens.get(pt.node);
      if (!list || !list.length) return null;
      for (let i = 0; i < list.length; i++) {
        const sp = list[i];
        if (pt.offset < sp.start || pt.offset > sp.end) continue;
        const rects = sp.range?.getClientRects?.();
        let hit = !rects || rects.length === 0;
        if (!hit) {
          for (let j = 0; j < rects.length; j++) {
            const rc = rects[j];
            if (clientX >= rc.left - 2 && clientX <= rc.right + 2 && clientY >= rc.top - 2 && clientY <= rc.bottom + 2) { hit = true; break; }
          }
        }
        if (hit) {
          if (sp.kind === 'url') return { kind: 'url', url: sp.text, text: sp.text };
          const parsed = splitPathAndLineRange(sp.text);
          return { kind: 'file', filePath: parseFileUriToPath(parsed.path || sp.text), lineStart: parsed.lineStart, lineEnd: parsed.lineEnd, text: sp.text };
        }
      }
      return null;
    }

    function runScanNow(targetRoot) {
      const root = targetRoot || D?.body;
      if (!root) return;
      decorateMermaidAndUnsupported(root);
      if (!supportsHighlightApi()) return;
      const urlRanges = [];
      const pathRanges = [];
      const walker = D.createTreeWalker(root, 4); // SHOW_TEXT
      let node;
      let seen = 0;
      while ((node = walker.nextNode()) && seen < 1200) {
        seen++;
        const par = node.parentElement;
        if (!par || par.closest?.('script,style,textarea,input,code,pre,a,.ag-omni-menu,.ag-omni-lightbox')) continue;
        const tokens = tokenizeBareText(node.nodeValue);
        if (!tokens.length) continue;
        const rec = [];
        for (const t of tokens) {
          try {
            const r = D.createRange();
            r.setStart(node, t.start);
            r.setEnd(node, t.end);
            rec.push({ kind: t.kind, text: t.text, start: t.start, end: t.end, range: r });
            (t.kind === 'url' ? urlRanges : pathRanges).push(r);
          } catch (_) {}
        }
        if (rec.length) textNodeTokens.set(node, rec);
      }
      try {
        if (urlRanges.length) W.CSS.highlights.set(HL_URL, new W.Highlight(...urlRanges));
        else W.CSS.highlights.delete(HL_URL);
        if (pathRanges.length) W.CSS.highlights.set(HL_PATH, new W.Highlight(...pathRanges));
        else W.CSS.highlights.delete(HL_PATH);
      } catch (_) {}
    }

    function scheduleScan() {
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(() => { scanTimer = null; if (enabled && mounted) runScanNow(D?.body); }, 250);
    }

    function onDocClick(ev) {
      if (activeMenuEl && !activeMenuEl.contains(ev.target)) closeContextMenu();
      const meta = extractTargetMeta(ev.target) || hitTestHighlightedToken(ev.clientX, ev.clientY);
      if (!meta) return;
      if (meta.kind === 'file') {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        void openFile(meta.filePath, { mode: (ev.ctrlKey || ev.metaKey) ? 'external' : 'workbench', lineStart: meta.lineStart, lineEnd: meta.lineEnd });
      } else if (meta.kind === 'url' && !ev.target.closest?.('a[href]')) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation?.();
        void openUrl(meta.url);
      }
    }

    function onDocContextMenu(ev) {
      const meta = extractTargetMeta(ev.target) || hitTestHighlightedToken(ev.clientX, ev.clientY);
      if (!meta) return;
      const lbl = s();
      const items = [];
      if (meta.kind === 'file') {
        items.push({ label: lbl.openPreview, run: () => openFile(meta.filePath, { lineStart: meta.lineStart, lineEnd: meta.lineEnd }) });
        items.push({ label: lbl.revealFolder, run: () => callOmniRpc('revealInFolder', { path: meta.filePath, workspaceHint: discoverWorkspaceRoot() }) });
        items.push({ label: lbl.openExternal, run: () => openFile(meta.filePath, { mode: 'external' }) });
        items.push({ label: lbl.insertMention, run: () => insertMention(meta.filePath) });
        items.push({ label: lbl.copyPath, run: () => copyText(meta.filePath) });
      } else if (meta.kind === 'mermaid') {
        items.push({ label: lbl.zoomDiagram, run: () => openMermaidLightbox(meta.rawContent, meta.text) });
        items.push({ label: lbl.copySvg, run: () => copyText(meta.rawContent) });
      } else if (meta.kind === 'url') {
        items.push({ label: lbl.openUrl, run: () => openUrl(meta.url) });
        items.push({ label: lbl.copyUrl, run: () => copyText(meta.url) });
      }
      if (!items.length) return;
      ev.preventDefault();
      openContextMenu(ev.clientX, ev.clientY, meta.filePath || meta.url || meta.text, items);
    }

    function onDocKeyDown(ev) {
      if (ev.key === 'Escape') { closeContextMenu(); closeMermaidLightbox(); }
    }

    function attachRuntime() {
      if (mounted || !D) return;
      ensureStyle();
      D.addEventListener('click', onDocClick, true);
      D.addEventListener('contextmenu', onDocContextMenu, true);
      D.addEventListener('keydown', onDocKeyDown, true);
      if (typeof MutationObserver === 'function' && D.body) {
        observer = new MutationObserver(() => scheduleScan());
        observer.observe(D.body, { childList: true, subtree: true });
      }
      mounted = true;
      scheduleScan();
    }

    function detachRuntime(removeAttrs) {
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
      if (observer) { try { observer.disconnect(); } catch (_) {} observer = null; }
      closeContextMenu();
      closeMermaidLightbox();
      if (toastEl) { try { toastEl.remove(); } catch (_) {} toastEl = null; }
      if (D) {
        D.removeEventListener('click', onDocClick, true);
        D.removeEventListener('contextmenu', onDocContextMenu, true);
        D.removeEventListener('keydown', onDocKeyDown, true);
        D.querySelectorAll?.('.ag-omni-mermaid-zoom-btn,.ag-omni-aux-btn').forEach((n) => n.remove());
        D.querySelectorAll?.('[data-omni-mermaid-box]').forEach((n) => n.removeAttribute('data-omni-mermaid-box'));
        if (removeAttrs) {
          D.documentElement?.removeAttribute?.('data-ag-prism-omni');
          D.documentElement?.removeAttribute?.('data-ag-prism-link-target');
        }
      }
      if (supportsHighlightApi()) {
        try { W.CSS.highlights.delete(HL_URL); W.CSS.highlights.delete(HL_PATH); } catch (_) {}
      }
      mounted = false;
    }

    function sync(cfg = null, incomingMeta = null) {
      if (isRemote()) serverMeta = null;
      else if (incomingMeta && typeof incomingMeta === 'object' && incomingMeta.baseUrl) {
        serverMeta = { baseUrl: String(incomingMeta.baseUrl), token: String(incomingMeta.token || ''), mode: incomingMeta.mode || 'workspace-sidebar-bridge' };
      }
      const rootEl = D?.documentElement;
      const rawOmni = cfg && cfg.omniModule !== undefined ? cfg.omniModule : (rootEl?.getAttribute?.('data-ag-prism-omni') || 'on');
      const nextEnabled = rawOmni !== 'off' && rawOmni !== false;
      if (destroyed && !nextEnabled) return getState();
      destroyed = false;
      linkTarget = (cfg?.linkTarget || rootEl?.getAttribute?.('data-ag-prism-link-target') || linkTarget) === 'external' ? 'external' : 'builtin';
      enabled = nextEnabled;
      if (!enabled) { detachRuntime(true); return getState(); }
      rootEl?.setAttribute?.('data-ag-prism-omni', 'on');
      rootEl?.setAttribute?.('data-ag-prism-link-target', linkTarget);
      if (!rootAttrObserver && typeof MutationObserver === 'function' && rootEl) {
        rootAttrObserver = new MutationObserver(() => { if (enabled) scheduleScan(); });
        rootAttrObserver.observe(rootEl, { attributes: true, attributeFilter: ['data-theme', 'class'] });
      }
      attachRuntime();
      return getState();
    }

    function destroy() {
      destroyed = true;
      enabled = false;
      if (rootAttrObserver) { try { rootAttrObserver.disconnect(); } catch (_) {} rootAttrObserver = null; }
      for (const item of pendingRpc.values()) { clearTimeout(item.timer); item.resolve({ ok: false, disposed: true }); }
      pendingRpc.clear();
      detachRuntime(true);
    }

    function getState() {
      return {
        version: VERSION,
        mode: 'workspace-sidebar-bridge',
        enabled,
        mounted,
        isRemote: isRemote(),
        highlightMode: supportsHighlightApi() ? 'css-highlights' : 'span-fallback',
        linkTarget,
        hasServerMeta: Boolean(serverMeta?.baseUrl && serverMeta?.token),
        serverMeta: serverMeta ? { ...serverMeta } : null,
        menuOpen: Boolean(activeMenuEl?.isConnected),
        lightboxOpen: Boolean(activeLightboxEl?.isConnected),
      };
    }

    return { version: VERSION, sync, openUrl, openFile, destroy, getState, _scanRoot: runScanNow, _focusWorkspaceSidebarTab: focusWorkspaceSidebarTab, _ensureWorkspaceSidebarOpen: ensureWorkspaceSidebarOpen };
  }

  return {
    VERSION,
    PREVIEW_KIND_BY_EXT,
    AUTO_PREVIEW_EXTS,
    AUTO_PREVIEW_MAX_BYTES,
    matchesShallowHostError,
    detectRemoteAuthority,
    isRemoteWindow,
    createOmniClient,
    shortStableHash,
    normalizeLangCode,
    splitPathAndLineRange,
    parseFileUriToPath,
    detectPreviewKind,
    computeRelativePath,
    tokenizeBareText,
    extractTargetMeta,
    readFiberFileHint,
  };
});
