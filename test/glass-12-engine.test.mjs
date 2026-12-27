import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const engine = require(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'));

function createFakeDom() {
  const attrs = (initial = {}) => {
    const map = new Map(Object.entries(initial));
    return map;
  };
  class El {
    constructor(tag, doc) {
      this.tagName = String(tag).toUpperCase();
      this.ownerDocument = doc;
      this.children = [];
      this.parentElement = null;
      this.attrs = attrs();
      this.textContent = '';
      this.classList = {
        contains: (c) => String(this.attrs.get('class') || '').split(/\s+/).includes(c),
      };
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get firstChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
    getAttribute(k) { return this.attrs.has(String(k)) ? this.attrs.get(String(k)) : null; }
    hasAttribute(k) { return this.attrs.has(String(k)); }
    removeAttribute(k) { this.attrs.delete(String(k)); }
    appendChild(ch) {
      if (ch.parentElement) ch.parentElement.removeChild(ch);
      ch.parentElement = this;
      this.children.push(ch);
      return ch;
    }
    insertBefore(ch, ref) {
      if (!ref) return this.appendChild(ch);
      if (ch.parentElement) ch.parentElement.removeChild(ch);
      const idx = this.children.indexOf(ref);
      ch.parentElement = this;
      if (idx >= 0) this.children.splice(idx, 0, ch);
      else this.children.push(ch);
      return ch;
    }
    removeChild(ch) {
      const idx = this.children.indexOf(ch);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        ch.parentElement = null;
      }
      return ch;
    }
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
    }
    querySelector(sel) {
      const m = /^#(.+)$/.exec(sel);
      if (!m) return null;
      const walk = (n) => {
        for (const c of n.children) {
          if (c.id === m[1]) return c;
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
    }
  }
  const doc = {
    documentElement: null,
    head: null,
    body: null,
    createElement(t) { return new El(t, doc); },
    getElementById(id) { return doc.documentElement.querySelector(`#${id}`); },
  };
  doc.documentElement = new El('html', doc);
  doc.head = new El('head', doc);
  doc.body = new El('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return doc;
}

test('glass-12-engine exposes all 12 regions, 5 presets, 5 styles, 4 sidebar list styles, and zero-blur defaults', () => {
  assert.deepEqual(engine.REGION_IDS, [
    'topbar', 'wco', 'sidebar', 'workspace', 'card', 'userBubble',
    'assistantBubble', 'codeBlock', 'controls', 'composer', 'rightPane', 'popover',
  ]);
  assert.equal(engine.REGION_IDS.length, 12);
  for (const id of engine.REGION_IDS) {
    assert.ok(engine.REGION_META[id]?.label, `Missing label for ${id}`);
    assert.ok(['frame', 'chat', 'controls'].includes(engine.REGION_META[id]?.group));
  }
  assert.equal(engine.REGION_META.popover.minOpacity, 0.5);
  assert.equal(engine.REGION_META.popover.maxOpacity, 0.99);
  assert.equal(engine.REGION_META.sidebar.minOpacity, 0);
  assert.equal(engine.REGION_META.sidebar.maxOpacity, 0.98);

  assert.deepEqual(engine.GLASS_STYLES, ['none', 'frosted', 'crystal', 'tinted', 'solid']);
  assert.deepEqual(engine.SIDEBAR_LIST_STYLES, ['capsule', 'underline', 'accordion', 'tree']);
  assert.deepEqual(Object.keys(engine.SCENE_PRESETS), ['crisp', 'crystal', 'islands', 'focus', 'eco']);
  assert.deepEqual(engine.ZERO_BLUR_BY_DEFAULT_REGIONS, [
    'card', 'userBubble', 'assistantBubble', 'codeBlock', 'controls',
  ]);

  // Default token compilation: frame regions have blur > 0; zero-blur regions have blur = 0
  const defCfg = engine.createDefaultGlass12Config();
  const tokDark = engine.computeSkinTokens(defCfg, { themeOverride: 'dark' }, 'dark');
  assert.equal(tokDark.isLight, false);
  assert.ok(tokDark.blurPx.sidebar > 0);
  assert.ok(tokDark.blurPx.rightPane > 0);
  assert.ok(tokDark.blurPx.topbar > 0);
  assert.ok(tokDark.blurPx.workspace > 0);
  assert.ok(tokDark.blurPx.composer > 0);
  assert.ok(tokDark.blurPx.popover > 0);
  for (const rid of engine.ZERO_BLUR_BY_DEFAULT_REGIONS) {
    assert.equal(tokDark.blurPx[rid], 0, `${rid} should default to 0 blur`);
  }
  assert.equal(tokDark.assistantBlurActive, false);

  // GPU soft-knee cap <= 32px even at blur=64
  const sk64 = engine.softKneeBlur(64);
  assert.ok(sk64.r <= 32 && sk64.r > 28);
  assert.equal(engine.softKneeBlur(20).r, 20);
  assert.equal(engine.softKneeBlur(0).r, 0);

  // Popover opacity clamped to >= 0.50
  const clamped = engine.sanitizeGlass12Config({
    regions: { popover: { opacity: 0.1 }, sidebar: { opacity: 0.1 } },
  });
  assert.equal(clamped.regions.popover.opacity, 0.5);
  assert.equal(clamped.regions.sidebar.opacity, 0.1);

  // Eco preset (glassSurfaces: false) still allows explicit per-region frosted/crystal override
  const ecoOverride = engine.sanitizeGlass12Config({
    ...engine.SCENE_PRESETS.eco.patch,
    regions: { sidebar: { style: 'frosted' } },
  });
  const tokEco = engine.computeSkinTokens(ecoOverride, { themeOverride: 'dark' }, 'dark');
  assert.ok(tokEco.alphas.sidebar < 0.98, `Expected translucent sidebar alpha when explicitly frosted in eco, got ${tokEco.alphas.sidebar}`);
  assert.ok(tokEco.blurPx.sidebar > 0, `Expected blur > 0 when explicitly frosted in eco, got ${tokEco.blurPx.sidebar}`);
});

test('glass-12-engine CSS builder hollows outer shells, protects siblings/holes, overrides vtabs strip, and suppresses nested codeBlock blur', () => {
  const defCfg = engine.createDefaultGlass12Config();
  const cssDefault = engine.buildGlass12Css(defCfg, { themeOverride: 'dark' });

  // Outer shell hollowing + guards (must NOT use :where() which zeroes specificity against style.css)
  assert.match(cssDefault, /html\[data-opp-glass12="1"\]:not\(#_opp\)/);
  assert.doesNotMatch(cssDefault, /:where\(#root/);
  assert.match(cssDefault, /\.agy-shell:not\(\[data-has-browser-hole="true"\]\):not\(:has\(\[data-has-browser-hole="true"\]\)\)/);
  assert.match(cssDefault, /\.agy-inset-shell:not\(\[data-has-browser-hole="true"\]\):not\(:has\(\[data-has-browser-hole="true"\]\)\)/);
  assert.match(cssDefault, /\[data-testid="conversation-view"\]:not\(\[data-has-browser-hole="true"\]\):not\(:has\(\[data-has-browser-hole="true"\]\)\)::before/);
  assert.match(cssDefault, /#gemini-neko-pet-root/);
  assert.match(cssDefault, /#hagemi-pet-host/);
  assert.match(cssDefault, /#agy-gemini-pet-root/);

  // Sidebars & Ch18 vtabs strip high-specificity override (no nested double-blur on strip)
  assert.match(cssDefault, /\[data-testid="sidebar-split"\] > div:first-child/);
  assert.match(cssDefault, /\[data-testid="aux-pane-split"\] > :is\(div, aside, section\):last-child/);
  assert.match(cssDefault, /html\[data-opp-glass12="1"\]\[data-ag-cs-style\]\[data-ag-cs-side-panel-vertical-tabs="on"\] \[data-ag-vtabs-strip="1"\]:not\(\[data-has-browser-hole="true"\]\)/);
  assert.match(cssDefault, /\[data-ag-vtabs-strip="1"\]:not\(\[data-has-browser-hole="true"\]\)[\s\S]*?backdrop-filter:\s*none !important/);
  assert.match(cssDefault, /\[data-prism-layout="islands"\] \[data-ag-vtabs-strip="1"\]:not\(\[data-has-browser-hole="true"\]\)[\s\S]*?border-top-right-radius:\s*var\(--prism-r-right-island\) !important/);
  assert.match(cssDefault, /\[data-testid="context-menu-popup"\], \[data-testid="context-menu-submenu-popup"\]\)::before\s*\{\s*content:\s*none !important/);

  // All 4 sidebar list styles emitted
  for (const s of ['underline', 'accordion', 'tree']) {
    assert.match(cssDefault, new RegExp(`data-prism-sidebar-style="${s}"`));
  }

  // Topbar no-drag & composer overflow visible preserved
  assert.match(cssDefault, /#opp-launcher-btn[\s\S]*?-webkit-app-region:\s*no-drag !important/);
  assert.match(cssDefault, /\.surface-composer-card[\s\S]*?overflow:\s*visible !important/);

  // Nested codeBlock blur NOT suppressed when assistantBubble has 0 blur
  assert.doesNotMatch(cssDefault, /--prism-code-backdrop:\s*none !important/);

  // When assistantBubble blurs, nested codeBlock blur IS suppressed
  const asstBlurCfg = engine.sanitizeGlass12Config({
    regions: { assistantBubble: { style: 'frosted', blur: 16 } },
  });
  const tokAsst = engine.computeSkinTokens(asstBlurCfg, { themeOverride: 'dark' }, 'dark');
  assert.equal(tokAsst.assistantBlurActive, true);
  const cssAsst = engine.buildGlass12Css(asstBlurCfg, { themeOverride: 'dark' }, tokAsst);
  assert.match(cssAsst, /--prism-code-backdrop:\s*none !important/);
  assert.match(cssAsst, /\[data-testid="planner-response-text"\][\s\S]*?backdrop-filter:\s*none !important/);
});

test('createGlass12Controller mounts stage & style, reacts to theme changes, and tears down cleanly', () => {
  const doc = createFakeDom();
  let moCallback = null;
  class FakeMO {
    constructor(cb) { moCallback = cb; }
    observe() {}
    disconnect() {}
  }
  const win = { MutationObserver: FakeMO };
  const ctrl = engine.createGlass12Controller({ doc, win });

  const st1 = ctrl.apply(engine.createDefaultGlass12Config(), { themeOverride: 'auto' });
  assert.equal(st1.enabled, true);
  assert.equal(st1.isLight, false);
  assert.equal(doc.documentElement.getAttribute('data-opp-glass12'), '1');
  assert.equal(doc.documentElement.getAttribute('data-prism-layout'), 'islands');
  assert.equal(doc.documentElement.getAttribute('data-prism-sidebar-style'), 'capsule');

  const stageEl = doc.getElementById(engine.STAGE_ID);
  const styleEl = doc.getElementById(engine.STYLE_ID);
  assert.ok(stageEl && stageEl.getAttribute('data-opp-owned') === '1' && stageEl.getAttribute('data-ag-no-i18n') === '1');
  assert.ok(styleEl && styleEl.textContent.includes('html[data-opp-glass12="1"]'));

  // Theme switch via attribute + MutationObserver even when initial globalCfg had themeOverride: 'dark'
  ctrl.apply(engine.createDefaultGlass12Config(), { themeOverride: 'dark' });
  assert.equal(ctrl.getState().isLight, false);
  doc.documentElement.setAttribute('data-ag-cs-theme', 'light');
  assert.ok(typeof moCallback === 'function');
  moCallback([]);
  assert.equal(ctrl.getState().isLight, true);
  assert.match(doc.getElementById(engine.STYLE_ID).textContent, /#eef3fa/);

  // Disable removes stage, style & attrs
  ctrl.apply({ enabled: false }, {});
  assert.equal(doc.documentElement.getAttribute('data-opp-glass12'), null);
  assert.equal(doc.getElementById(engine.STAGE_ID), null);
  assert.equal(doc.getElementById(engine.STYLE_ID), null);

  // Re-enable then destroy
  ctrl.apply({ enabled: true }, {});
  assert.ok(doc.getElementById(engine.STAGE_ID));
  ctrl.destroy();
  assert.equal(ctrl.getState().destroyed, true);
  assert.equal(doc.documentElement.getAttribute('data-opp-glass12'), null);
  assert.equal(doc.getElementById(engine.STAGE_ID), null);
  assert.equal(doc.getElementById(engine.STYLE_ID), null);
});

test('glass-12-engine hollows top-right window-controls-reserve, toggle-aux-sidebar, and styles pane-titlebar-toolbar + auto-group headers', () => {
  const cfg = engine.createDefaultGlass12Config();
  const tok = engine.computeSkinTokens(cfg, { themeOverride: 'dark' }, 'dark');
  const css = engine.buildGlass12Css(cfg, { themeOverride: 'dark' }, tok);

  assert.match(css, /--shell-canvas:\s*transparent !important/);
  assert.match(css, /\[data-testid="window-controls-reserve"\]/);
  assert.match(css, /div:has\(> \[data-testid="toggle-aux-sidebar"\]\)/);
  assert.match(css, /\[data-testid="pane-titlebar-toolbar"\]/);
  assert.match(css, /\[data-opp-g12-tb="1"\] \[data-testid="pane-titlebar-toolbar"\][^{]*\{[^}]*border:\s*0 !important;[^}]*box-shadow:\s*none !important;/);
  assert.match(css, /\[data-opp-g12-tb="1"\] \[data-testid="pane-titlebar-toolbar"\][^}]*::before\s*\{[^}]*border-radius:\s*var\(--prism-r-topbar-pill\) !important;/);
  assert.match(css, /\[data-opp-g12-tb="1"\]\[data-opp-g12-wco="1"\] \[data-testid="pane-titlebar-toolbar"\]:has\(\[data-testid="toggle-aux-sidebar"\]\):not\(\[data-opp-g12-no-wco-pad="1"\]\)[^}]*::before\s*\{\s*right:\s*98px !important;\s*\}/);
  assert.doesNotMatch(css, /html\[data-opp-glass12="1"\]:not\(#_opp\):has\(/);
  assert.doesNotMatch(css, /html\[data-opp-glass12="1"\]:not\(#_opp\):not\(:has\(/);
  assert.match(css, /#opp-topbar-group[\s\S]*?-webkit-app-region:\s*no-drag !important/);
  assert.match(css, /\[data-testid="custom-window-controls"\]/);
  assert.match(css, /\[data-testid="custom-window-controls"\][^{]*\{[^}]*background:\s*transparent !important;[^}]*border:\s*0 !important;/);
  assert.match(css, /\.ag-prism-ag-header/);
  assert.match(css, /\.ag-prism-ag-folder-head/);

  // Explicit custom wco region still renders custom surface and borders
  const customCfg = engine.sanitizeGlass12Config({ regions: { wco: { opacity: 0.85, borderOpacity: 0.4 } } });
  const customTok = engine.computeSkinTokens(customCfg, { themeOverride: 'dark' }, 'dark');
  assert.equal(customTok.wcoIsAuto, false);
  const customCss = engine.buildGlass12Css(customCfg, { themeOverride: 'dark' }, customTok);
  assert.match(customCss, /\[data-testid="custom-window-controls"\][^{]*\{[^}]*background-color:\s*var\(--prism-surface-wco\) !important;[^}]*border-width:\s*var\(--prism-bw-wco-top\)/);
});
