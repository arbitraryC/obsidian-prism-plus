import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function createDomHarness() {
  class MiniElement {
    constructor(tagName, doc) {
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.nodeType = 1;
      this.ownerDocument = doc;
      this.children = [];
      this.childNodes = this.children;
      this.parentElement = null;
      this.parentNode = null;
      this.attrs = new Map();
      this.style = {
        setProperty: (k, v) => { this.style[k] = v; },
        removeProperty: (k) => { delete this.style[k]; },
      };
      this.listeners = new Map();
      this._text = '';
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.type = '';
      this.title = '';
      this.rect = { left: 200, right: 900, top: 620, bottom: 720, width: 700, height: 100 };
      this.classList = {
        _set: () => new Set(String(this.className || '').split(/\s+/).filter(Boolean)),
        contains: (c) => this.classList._set().has(c),
        add: (...cs) => {
          const s = this.classList._set();
          for (const c of cs) if (c) s.add(c);
          this.className = Array.from(s).join(' ');
        },
        remove: (...cs) => {
          const s = this.classList._set();
          for (const c of cs) s.delete(c);
          this.className = Array.from(s).join(' ');
        },
      };
    }

    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.attrs.set('class', String(v)); }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === this.ownerDocument.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }

    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children.length = 0;
      this._text = String(v ?? '');
    }

    get firstChild() { return this.children[0] || null; }
    get previousElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx > 0 ? this.parentElement.children[idx - 1] : null;
    }
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentElement.children.length ? this.parentElement.children[idx + 1] : null;
    }

    setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
    getAttribute(k) { return this.attrs.has(String(k)) ? this.attrs.get(String(k)) : null; }
    hasAttribute(k) { return this.attrs.has(String(k)); }
    removeAttribute(k) { this.attrs.delete(String(k)); }

    appendChild(child) {
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.parentElement.removeChild(child);
      const idx = this.children.indexOf(ref);
      child.parentElement = this;
      child.parentNode = this;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentElement = null;
        child.parentNode = null;
      }
      return child;
    }
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
    }

    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const arr = this.listeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    }
    dispatchEvent(ev) {
      ev.target = ev.target || this;
      ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
      ev.stopPropagation = ev.stopPropagation || (() => { ev.propagationStopped = true; });
      const arr = this.listeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
      return !ev.defaultPrevented;
    }
    click() {
      return this.dispatchEvent({ type: 'click', shiftKey: false });
    }
    getBoundingClientRect() { return this.rect; }

    matches(sel) {
      return sel.split(',').some((part) => {
        const s = part.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        const tagAttrMatch = /^([a-z0-9_-]+)?\[([^=\]*]+)(?:(\*?=)"([^"]*)")?(?:\s+i)?\]$/i.exec(s);
        if (tagAttrMatch) {
          if (tagAttrMatch[1] && this.tagName !== tagAttrMatch[1].toUpperCase()) return false;
          const val = this.getAttribute(tagAttrMatch[2]);
          if (tagAttrMatch[4] === undefined) return val !== null;
          if (val === null) return false;
          if (tagAttrMatch[3] === '*=') return String(val).toLowerCase().includes(tagAttrMatch[4].toLowerCase());
          return val === tagAttrMatch[4];
        }
        return this.tagName === s.toUpperCase();
      });
    }

    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches && cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }

    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const ch of n.children) {
          if (ch.matches(sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }

    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }

  const doc = {
    readyState: 'complete',
    documentElement: null,
    head: null,
    body: null,
    addEventListener() {},
    removeEventListener() {},
    createElement(tag) { return new MiniElement(tag, doc); },
    createElementNS(_ns, tag) { return new MiniElement(tag, doc); },
    getElementById(id) {
      return doc.documentElement.querySelector(`#${id}`);
    },
    querySelector(sel) {
      return doc.documentElement.querySelector(sel);
    },
    querySelectorAll(sel) {
      return doc.documentElement.querySelectorAll(sel);
    },
  };
  doc.documentElement = new MiniElement('html', doc);
  doc.head = new MiniElement('head', doc);
  doc.body = new MiniElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  return { doc, MiniElement };
}

test('prism-plus-client anchors menu buttons, toggles weather, categorizes model selector with Ch14 intact, opens Alt+Shift+T modal, and coexists with hagemi/neko', async () => {
  const { doc } = createDomHarness();

  // Existing plugins DOM nodes that MUST remain untouched
  const hagemiHost = doc.createElement('div');
  hagemiHost.id = 'hagemi-pet-host';
  const nekoRoot = doc.createElement('div');
  nekoRoot.id = 'gemini-neko-pet-root';
  doc.body.appendChild(hagemiHost);
  doc.body.appendChild(nekoRoot);

  // Title menu bar with theme button anchor
  const titleBar = doc.createElement('div');
  titleBar.setAttribute('data-testid', 'title-menu-bar');
  const inlineThemeBtn = doc.createElement('button');
  inlineThemeBtn.id = 'agy-inline-theme-btn';
  inlineThemeBtn.textContent = 'Default';
  titleBar.appendChild(inlineThemeBtn);
  doc.body.appendChild(titleBar);

  // Composer box for Docked Hakimi
  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  doc.body.appendChild(composer);

  // Model selector panel with Gemini, Claude, GPT-OSS + Ch14 effort slider section
  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'model-selector-panel');

  const geminiItem = doc.createElement('div');
  geminiItem.setAttribute('data-testid', 'model-selector-item');
  geminiItem.textContent = 'Gemini 3.1 Pro (High)';
  const effortSection = doc.createElement('div');
  effortSection.className = 'ces-ag-section';
  effortSection.textContent = 'Effort Slider';
  geminiItem.appendChild(effortSection);

  const claudeGroup = doc.createElement('div');
  claudeGroup.setAttribute('data-testid', 'model-selector-effort-group');
  const claudeHdr = doc.createElement('div');
  claudeHdr.setAttribute('data-testid', 'model-selector-effort-header');
  claudeHdr.textContent = 'Claude Opus 4.6 (Thinking)';
  const claudeSubItem = doc.createElement('div');
  claudeSubItem.setAttribute('data-testid', 'model-selector-item');
  claudeSubItem.textContent = 'Claude Opus 4.6';
  claudeGroup.appendChild(claudeHdr);
  claudeGroup.appendChild(claudeSubItem);

  const gptItem = doc.createElement('div');
  gptItem.setAttribute('data-testid', 'model-selector-item');
  gptItem.textContent = 'GPT-OSS 120B (Medium)';

  const orchBar = doc.createElement('div');
  orchBar.setAttribute('data-testid', 'orchestrator-effort-bar');

  panel.appendChild(geminiItem);
  panel.appendChild(claudeGroup);
  panel.appendChild(gptItem);
  panel.appendChild(orchBar);
  doc.body.appendChild(panel);

  const settingsWrites = [];
  const plusRpcCalls = [];
  const winListeners = new Map();

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener: (ev, fn) => {
      const a = winListeners.get(ev);
      if (a) {
        const i = a.indexOf(fn);
        if (i >= 0) a.splice(i, 1);
      }
    },
    __agPrismSetting: (payload) => {
      settingsWrites.push(JSON.parse(payload));
    },
    __agPrismPlusCall: (payload) => {
      const parsed = JSON.parse(payload);
      plusRpcCalls.push(parsed);
      queueMicrotask(() => {
        if (parsed.action === 'get-weather') {
          sandbox.__agPrismPlusResolve(parsed.id, {
            ok: true,
            city: parsed.city || '西安',
            day: parsed.day || 'today',
            today: { temp: 18, tempMin: 8, tempMax: 20, humidity: 40, text: '晴', icon: '☀️' },
            tomorrow: { temp: 13, tempMin: 6, tempMax: 15, text: '小雨', icon: '🌦️' },
          });
        } else if (parsed.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(parsed.id, {
            ok: true,
            outfit: parsed.outfit,
            assets: {
              idle: 'data:image/webp;base64,IDLE',
              think: 'data:image/webp;base64,THINK',
              type: 'data:image/webp;base64,TYPE',
              done: 'data:image/webp;base64,DONE',
            },
          });
        } else if (parsed.action === 'thought-rpc') {
          sandbox.__agPrismPlusResolve(parsed.id, {
            ok: true,
            stylePreset: 'technical',
            viewMode: 'bilingual',
            activeProfileId: 'default',
            profiles: [{ id: 'default', name: 'Main', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', hasApiKey: true }],
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');

  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });

  // Wait for async weather & hakimi RPCs
  await new Promise((r) => setTimeout(r, 40));

  // 1. Launcher & Weather buttons anchored next to #agy-inline-theme-btn + no-drag CSS
  const launcher = doc.getElementById('opp-launcher-btn');
  const weatherBtn = doc.getElementById('opp-weather-btn');
  assert.ok(launcher && weatherBtn);
  assert.equal(launcher.previousElementSibling, inlineThemeBtn);
  assert.equal(weatherBtn.previousElementSibling, launcher);
  assert.match(weatherBtn.textContent, /西安.*今天.*18°C/);
  const styleTag = doc.getElementById('opp-plus-css');
  const refineTag = doc.getElementById('opp-refine-css');
  assert.ok(refineTag && /opp-acc/.test(refineTag.textContent), 'refine layer injected');
  assert.ok(styleTag && /-webkit-app-region:no-drag !important/.test(styleTag.textContent));
  assert.ok(/app-region:no-drag !important/.test(styleTag.textContent));
  assert.ok(/#opp-launcher-btn \*,#opp-weather-btn \*\{[^}]*-webkit-app-region:no-drag !important/.test(styleTag.textContent));

  // Toggle today -> tomorrow on left click
  weatherBtn.click();
  assert.equal(weatherBtn.getAttribute('data-day'), 'tomorrow');
  assert.match(weatherBtn.textContent, /西安.*明天.*13°C/);
  assert.ok(settingsWrites.some((w) => w.key === 'weatherDay' && w.value === 'tomorrow'));

  // Right click triggers force refresh
  const prevWeatherCalls = plusRpcCalls.filter((c) => c.action === 'get-weather').length;
  weatherBtn.dispatchEvent({ type: 'contextmenu' });
  const afterWeatherCalls = plusRpcCalls.filter((c) => c.action === 'get-weather');
  assert.equal(afterWeatherCalls.length, prevWeatherCalls + 1);
  assert.equal(afterWeatherCalls.at(-1).force, true);

  // 2. Categorized model selector tabs (2-tab segmented pill: Gemini / 其他模型, no 全部)
  const tabsBar = panel.querySelector('.opp-mp-tabs');
  assert.ok(tabsBar, 'Category tabs should mount inside model-selector-panel');
  assert.ok(tabsBar.querySelector('.opp-mp-glider'), 'Segmented glider pill should exist');
  const tabBtns = tabsBar.querySelectorAll('.opp-mp-tab');
  assert.equal(tabBtns.length, 2);
  assert.deepEqual(tabBtns.map((b) => b.textContent), ['Gemini', '其他模型']);
  assert.equal(tabsBar.getAttribute('data-tab'), 'gemini');

  // Default Gemini tab active
  assert.equal(geminiItem.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(claudeGroup.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(gptItem.getAttribute('data-opp-cat-hidden'), '1');
  // Effort slider & orchestrator bar MUST NOT be marked hidden
  assert.equal(effortSection.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(orchBar.getAttribute('data-opp-cat-hidden'), null);

  // Click Other tab
  tabBtns[1].click();
  assert.equal(tabsBar.getAttribute('data-tab'), 'other');
  assert.equal(tabBtns[1].getAttribute('data-active'), '1');
  assert.equal(geminiItem.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(claudeGroup.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(gptItem.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(effortSection.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(orchBar.getAttribute('data-opp-cat-hidden'), null);

  // Click Gemini tab back
  tabBtns[0].click();
  assert.equal(tabsBar.getAttribute('data-tab'), 'gemini');
  assert.equal(tabBtns[0].getAttribute('data-active'), '1');
  assert.equal(geminiItem.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(claudeGroup.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(gptItem.getAttribute('data-opp-cat-hidden'), '1');

  // Disable modelCategoryTabs via sync
  sandbox.__agPrismPlus.sync({ modelCategoryTabs: false });
  assert.equal(panel.querySelector('.opp-mp-tabs'), null);

  // 3. Alt+Shift+T opens Unified Settings Modal without thought translator section
  for (const fn of winListeners.get('keydown') || []) {
    fn({ altKey: true, shiftKey: true, key: 'T', preventDefault() {}, stopPropagation() {} });
  }
  const backdrop = doc.getElementById('opp-settings-backdrop');
  assert.ok(backdrop && backdrop.hidden === false);
  assert.equal(backdrop.querySelector('[data-testid="prism-thought-ai-config"]'), null, 'Thought workbench must be removed');
  assert.equal(/思考链与标题翻译/.test(backdrop.textContent || ''), false);
  assert.match(backdrop.textContent || '', /顶部天气/);

  // Escape closes modal
  for (const fn of winListeners.get('keydown') || []) {
    fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  }
  assert.equal(backdrop.hidden, true);

  // 4. Docked Hakimi pet mounted centered & flush on composer, coexists cleanly with hagemi & neko
  const petStage = doc.getElementById('opp-hakimi-stage');
  assert.ok(petStage && petStage.hidden === false);
  const petWrap = doc.getElementById('opp-hakimi-wrap');
  const petImg = doc.getElementById('opp-hakimi-img');
  assert.ok(petWrap && petImg);
  assert.equal(petImg.src, 'data:image/webp;base64,IDLE');
  // composer { left: 100, top: 600, width: 800 }, winH = 800 -> imgH=90, imgW=110, overhang=17, centerX=500, bottom=800-600-17=183
  assert.equal(petStage.style.left, '500px');
  assert.equal(petStage.style.bottom, '183px');
  assert.equal(petImg.style.width, '110px');
  assert.equal(petImg.style.height, '90px');
  assert.ok(doc.getElementById('hagemi-pet-host'), 'hagemi-pet-agy host untouched');
  assert.ok(doc.getElementById('gemini-neko-pet-root'), 'gemini-neko-cockpit host untouched');

  // Right click collapses to centered mini restore badge (overhang=0 -> bottom=200px); clicking restores
  petStage.dispatchEvent({ type: 'contextmenu' });
  await new Promise((r) => setTimeout(r, 20));
  const restoreBtn = doc.getElementById('opp-hakimi-restore');
  assert.ok(restoreBtn && restoreBtn.hidden === false);
  assert.equal(restoreBtn.style.left, '500px');
  assert.equal(restoreBtn.style.bottom, '200px');
  restoreBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(doc.getElementById('opp-hakimi-restore'), null);
  assert.equal(doc.getElementById('opp-hakimi-stage').hidden, false);

  // 5. Destroy removes all OPP DOM & globals while keeping hagemi/neko intact
  sandbox.__agPrismPlus.destroy();
  assert.equal(doc.getElementById('opp-refine-css'), null);
  assert.equal(doc.getElementById('opp-launcher-btn'), null);
  assert.equal(doc.getElementById('opp-weather-btn'), null);
  assert.equal(doc.getElementById('opp-hakimi-stage'), null);
  assert.ok(doc.getElementById('hagemi-pet-host'));
  assert.ok(doc.getElementById('gemini-neko-pet-root'));
});

test('Hakimi selects visible in-viewport composer over offscreen composer and ignores conversation-view prose', async () => {
  const { doc } = createDomHarness();
  const mainBody = doc.body;
  const offscreenComposer = doc.createElement('div');
  offscreenComposer.className = 'surface-composer';
  offscreenComposer.rect = { left: 2797, right: 3565, top: 680, bottom: 780, width: 768, height: 100 };
  mainBody.appendChild(offscreenComposer);

  const visibleComposer = doc.createElement('div');
  visibleComposer.className = 'surface-composer';
  visibleComposer.rect = { left: 900, right: 1700, top: 680, bottom: 780, width: 800, height: 100 };
  mainBody.appendChild(visibleComposer);

  // Old conversation text mentioning "Editing" must NOT make Hakimi show 'type' when only thinking
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.textContent = 'Editing previous file completed earlier';
  mainBody.appendChild(conv);

  const stopBtn = doc.createElement('button');
  stopBtn.setAttribute('data-testid', 'input-stop-button');
  mainBody.appendChild(stopBtn);

  const sandbox = {
    innerWidth: 1920,
    innerHeight: 1080,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({
        cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: false },
      }),
      saveSetting: () => {},
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            outfit: 'dynamic',
            assets: { idle: 'data:image/webp;base64,IDLE', think: 'data:image/webp;base64,THINK', type: 'data:image/webp;base64,TYPE', done: 'data:image/webp;base64,DONE' },
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 40));

  const petStage = doc.getElementById('opp-hakimi-stage');
  assert.ok(petStage);
  // Visible composer centerX = 900 + 800/2 = 1300px, winH=1080 -> imgH=90, imgW=110, overhang=17, bottom=1080-680-17=383px
  assert.equal(petStage.style.left, '1300px');
  assert.equal(petStage.style.bottom, '383px');
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');
  // Stop button active without active status Editing -> 'think', NOT 'type' from conversation-view prose
  assert.equal(petStage.querySelector('img').src, 'data:image/webp;base64,THINK');

  sandbox.__agPrismPlus.destroy();
});

test('Hakimi hover quota cloud displays active 5h quota only (never weekly), todayTokens, and hides on mouseleave/collapse/modal', async () => {
  const { doc } = createDomHarness();
  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  doc.body.appendChild(composer);

  const modelTrigger = doc.createElement('button');
  modelTrigger.setAttribute('data-testid', 'model-selector-trigger');
  modelTrigger.textContent = 'Claude Opus 5.5 (Thinking)';
  doc.body.appendChild(modelTrigger);

  let currentMetricsSnap = {
    connection: 'live',
    speed: {
      conversationId: 'conv-123',
      model: 'Claude Opus 5.5 (Thinking)',
      context: { model: 'Claude Opus 5.5 (Thinking)' },
    },
    groups: [
      {
        id: 'gemini',
        name: 'Gemini Models',
        windows: {
          '5h': { available: true, remaining: 0.72 },
          weekly: { available: true, remaining: 0.91 },
        },
      },
      {
        id: '3p',
        name: 'Claude and GPT models',
        windows: {
          // 5h intentionally absent, only weekly present -> MUST NOT substitute weekly or gemini 5h
          weekly: { available: true, remaining: 0.88 },
        },
      },
    ],
    usage: { todayTokens: 24500 },
  };

  let rpcMetricsCalls = 0;
  const winListeners = new Map();
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener: () => {},
    __agPrism: {
      getState: () => ({
        cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: false },
      }),
      saveSetting: () => {},
    },
    __agPrismMetricsBridge: {
      getLatestSnapshot: () => currentMetricsSnap,
      getMetrics: async (opts) => {
        assert.equal(opts.includeUsage, true);
        return currentMetricsSnap;
      },
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            outfit: 'dynamic',
            assets: { idle: 'data:image/webp;base64,IDLE', think: 'data:image/webp;base64,THINK', type: 'data:image/webp;base64,TYPE', done: 'data:image/webp;base64,DONE' },
          });
        } else if (p.action === 'get-hakimi-metrics') {
          rpcMetricsCalls += 1;
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            model: 'Gemini 4 Hydrogen',
            groups: [
              {
                id: 'gemini',
                name: 'Gemini Models',
                fiveHour: { available: true, remaining: 0.57 },
                weekly: { available: true, remaining: 0.99 },
              },
            ],
            todayTokens: 1250000,
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 40));

  const petStage = doc.getElementById('opp-hakimi-stage');
  const cloud = petStage.querySelector('.opp-hakimi-cloud');
  assert.ok(cloud && cloud.hidden === true, 'Cloud should start hidden');

  // 1. Mouseenter with Claude active where 5h is missing & only weekly exists -> MUST show '—', NOT 88% or 72%
  petStage.dispatchEvent({ type: 'mouseenter' });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cloud.hidden, false);
  assert.equal(cloud.querySelector('.opp-hakimi-cloud-hdr').textContent, 'Claude and GPT models');
  assert.equal(cloud.querySelector('[data-role="5h"]').textContent, '—');
  assert.equal(cloud.querySelector('[data-role="tokens"]').textContent, '24.5K');
  assert.equal(rpcMetricsCalls, 0);

  // 2. Mouseleave hides cloud
  petStage.dispatchEvent({ type: 'mouseleave' });
  assert.equal(cloud.hidden, true);

  // 3. Switch to bridge returning usage: null -> falls back to get-hakimi-metrics RPC & reads fiveHour.remaining
  modelTrigger.textContent = 'Gemini 4 Hydrogen';
  currentMetricsSnap = {
    connection: 'live',
    speed: { conversationId: 'conv-456', model: 'Gemini 4 Hydrogen' },
    groups: [],
    usage: null,
  };
  petStage.dispatchEvent({ type: 'mouseenter' });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(rpcMetricsCalls, 1);
  assert.equal(cloud.hidden, false);
  assert.equal(cloud.querySelector('.opp-hakimi-cloud-hdr').textContent, 'Gemini Models');
  assert.equal(cloud.querySelector('[data-role="5h"]').textContent, '57%');
  assert.equal(cloud.querySelector('[data-role="tokens"]').textContent, '1.25M');

  // 4. Clicking Hakimi while hovered shows speech bubble without overlapping quota cloud
  petStage.click();
  assert.equal(petStage.getAttribute('data-bubble'), '1');
  assert.equal(cloud.hidden, true);
  petStage.dispatchEvent({ type: 'mouseenter' });
  assert.equal(petStage.getAttribute('data-bubble'), null);
  assert.equal(cloud.hidden, false);

  // 5. Opening modal hides cloud cleanly
  sandbox.__agPrismPlus.openModal();
  assert.equal(cloud.hidden, true);
  sandbox.__agPrismPlus.closeModal();

  // 6. Hover then collapse hides cloud cleanly
  petStage.dispatchEvent({ type: 'mouseenter' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cloud.hidden, false);
  petStage.dispatchEvent({ type: 'contextmenu' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(cloud.hidden, true);

  sandbox.__agPrismPlus.destroy();
});

test('Hakimi hover cloud prioritizes DOM active model over stale snapshot, handles expired/invalid 5h windows, and extracts cid from URL', async () => {
  const { doc } = createDomHarness();
  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  doc.body.appendChild(composer);

  const modelTrigger = doc.createElement('button');
  modelTrigger.setAttribute('data-testid', 'model-selector-trigger');
  modelTrigger.textContent = 'Claude Opus 4.6 (Thinking)';
  composer.appendChild(modelTrigger);

  let seenBridgeOpts = null;
  const groups = [
    {
      id: 'gemini',
      name: 'Gemini Models',
      windows: { '5h': { available: true, remaining: 0.42 } },
    },
    {
      id: '3p',
      name: 'Claude and GPT models',
      windows: { '5h': { available: true, expired: true, remaining: 0.1 } },
    },
  ];
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555', href: 'https://127.0.0.1:13134/c/11111111-2222-3333-4444-555555555555' },
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({ cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: false } }),
      saveSetting: () => {},
    },
    __agPrismMetricsBridge: {
      getLatestSnapshot: () => null,
      getMetrics: async (opts) => {
        seenBridgeOpts = opts;
        return {
          connection: 'live',
          // Stale last-message model is Gemini, while composer trigger already switched to Claude
          speed: { conversationId: opts.conversationId, context: { model: 'Gemini 4 Hydrogen' } },
          groups,
          usage: { todayTokens: 5000 },
        };
      },
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            outfit: 'dynamic',
            assets: { idle: 'data:image/webp;base64,IDLE', think: 'data:image/webp;base64,THINK', type: 'data:image/webp;base64,TYPE', done: 'data:image/webp;base64,DONE' },
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 40));

  const petStage = doc.getElementById('opp-hakimi-stage');
  const cloud = petStage.querySelector('.opp-hakimi-cloud');
  petStage.dispatchEvent({ type: 'mouseenter' });
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(seenBridgeOpts?.conversationId, '11111111-2222-3333-4444-555555555555');
  assert.equal(cloud.querySelector('.opp-hakimi-cloud-hdr').textContent, 'Claude and GPT models');
  // expired: true -> 100%
  assert.equal(cloud.querySelector('[data-role="5h"]').textContent, '100%');
  assert.equal(cloud.querySelector('[data-role="tokens"]').textContent, '5K');

  // Boolean false remaining must NOT become 0%
  groups[1].windows['5h'] = { available: true, remaining: false };
  petStage.dispatchEvent({ type: 'mouseenter' });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(cloud.querySelector('[data-role="5h"]').textContent, '—');

  sandbox.__agPrismPlus.destroy();
});

test('Hakimi shifts horizontally via --opp-hakimi-shift-x to avoid overlapping #hagemi-pet-host near center and uses compact size when winH < 660', async () => {
  const { doc } = createDomHarness();
  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  doc.body.appendChild(composer);

  // Center of composer = 500px, imgW = 110 -> span [445, 555]. Place #hagemi-pet-host colliding near center!
  const hagemiHost = doc.createElement('div');
  hagemiHost.id = 'hagemi-pet-host';
  hagemiHost.rect = { left: 480, right: 570, top: 500, bottom: 590, width: 90, height: 90 };
  doc.body.appendChild(hagemiHost);

  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({
        cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: false },
      }),
      saveSetting: () => {},
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            outfit: 'dynamic',
            assets: { idle: 'data:image/webp;base64,IDLE', think: 'data:image/webp;base64,THINK', type: 'data:image/webp;base64,TYPE', done: 'data:image/webp;base64,DONE' },
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 40));

  const petStage = doc.getElementById('opp-hakimi-stage');
  const petImg = doc.getElementById('opp-hakimi-img');
  assert.ok(petStage && petImg);
  assert.equal(petStage.style.left, '500px');
  const shiftVal = parseInt(petStage.style['--opp-hakimi-shift-x'], 10);
  assert.ok(shiftVal !== 0, `Expected non-zero --opp-hakimi-shift-x when colliding near center, got ${shiftVal}`);
  const petRightEdge = 500 + shiftVal + 55;
  assert.ok(petRightEdge <= hagemiHost.rect.left || 500 + shiftVal - 55 >= hagemiHost.rect.right);

  // If #hagemi-pet-host moves far away (top-left or right edge), --opp-hakimi-shift-x returns to 0px
  hagemiHost.rect = { left: 800, right: 890, top: 500, bottom: 590, width: 90, height: 90 };
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');

  // If #hagemi-pet-host is hidden near center, Hakimi does NOT shift
  hagemiHost.rect = { left: 480, right: 570, top: 500, bottom: 590, width: 90, height: 90 };
  hagemiHost.hidden = true;
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');

  // An invisible (opacity: 0 / pointer-events: none) scroll-to-bottom button at center must NOT shift Hakimi
  const scrollBtn = doc.createElement('button');
  scrollBtn.setAttribute('aria-label', 'Scroll to Bottom');
  scrollBtn.rect = { left: 484, right: 516, top: 552, bottom: 584, width: 32, height: 32 };
  scrollBtn.style.opacity = '0';
  scrollBtn.style.pointerEvents = 'none';
  doc.body.appendChild(scrollBtn);
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');

  // When scroll-to-bottom becomes visible near center, Hakimi shifts cleanly to avoid covering it
  scrollBtn.style.opacity = '1';
  scrollBtn.style.pointerEvents = 'auto';
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.notEqual(petStage.style['--opp-hakimi-shift-x'], '0px');
  scrollBtn.remove();

  // If composer is near left edge, hover cloud aligns left and clamps right via --opp-cloud-clamp-x
  hagemiHost.hidden = true;
  composer.rect = { left: 10, right: 190, top: 520, bottom: 620, width: 180, height: 100 };
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  petStage.dispatchEvent({ type: 'mouseenter' });
  assert.equal(petStage.getAttribute('data-cloud-align'), 'left');
  assert.ok(parseInt(petStage.style['--opp-cloud-clamp-x'], 10) > 0);

  // Multi-pane .agy-scroll-bottom: first has aria-hidden="true" (ignored), second visible triggers shift
  sandbox.innerHeight = 800;
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  const hiddenSb = doc.createElement('button');
  hiddenSb.className = 'agy-scroll-bottom';
  hiddenSb.setAttribute('aria-hidden', 'true');
  hiddenSb.rect = { left: 484, right: 516, top: 552, bottom: 584, width: 32, height: 32 };
  doc.body.appendChild(hiddenSb);
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');

  const visibleSb = doc.createElement('button');
  visibleSb.className = 'agy-scroll-bottom';
  visibleSb.rect = { left: 484, right: 516, top: 552, bottom: 584, width: 32, height: 32 };
  doc.body.appendChild(visibleSb);
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.notEqual(petStage.style['--opp-hakimi-shift-x'], '0px');
  hiddenSb.remove();
  visibleSb.remove();

  // Compact height (winH < 660) uses 93x76 and overhang 14px
  sandbox.innerHeight = 600;
  composer.rect = { left: 200, right: 800, top: 480, bottom: 580, width: 600, height: 100 };
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(petImg.style.width, '93px');
  assert.equal(petImg.style.height, '76px');
  assert.equal(petStage.style.bottom, `${600 - 480 - 14}px`);

  sandbox.__agPrismPlus.destroy();
});

test('Model selector auto-selects active category on fresh open and native right-click context menu translates to zh-CN without touching ASAR', async () => {
  const { doc } = createDomHarness();

  // Active model is Claude -> freshly opened panel auto-selects 'other'
  const trigger = doc.createElement('button');
  trigger.setAttribute('data-testid', 'model-selector-trigger');
  trigger.textContent = 'Claude Opus 4.6 (Thinking)';
  trigger.rect = { left: 200, right: 350, top: 650, bottom: 680, width: 150, height: 30 };
  doc.body.appendChild(trigger);

  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'model-selector-panel');
  const gemItem = doc.createElement('div');
  gemItem.setAttribute('data-testid', 'model-selector-item');
  gemItem.textContent = 'Gemini 3.1 Pro (High)';
  const claudeItem = doc.createElement('div');
  claudeItem.setAttribute('data-testid', 'model-selector-item');
  claudeItem.textContent = 'Claude Opus 4.6';
  panel.appendChild(gemItem);
  panel.appendChild(claudeItem);
  doc.body.appendChild(panel);

  // Conversation row with React Fiber native context menu wrapper
  const convRow = doc.createElement('div');
  convRow.setAttribute('data-testid', 'conversation-row-sidebar');
  const convChild = doc.createElement('span');
  convChild.textContent = 'My Conversation';
  convRow.appendChild(convChild);
  doc.body.appendChild(convRow);

  const clickedCallbacks = [];
  convRow.__reactFiber$test = {
    memoizedProps: {
      disabled: false,
      items: () => [
        { type: 'separator' },
        { label: 'Rename', accelerator: '⌘⇧R', onClick: () => clickedCallbacks.push('rename') },
        { label: 'Unpin', onClick: () => clickedCallbacks.push('unpin') },
        { label: 'Mark Unread', onClick: () => clickedCallbacks.push('unread') },
        { type: 'separator' },
        { type: 'separator' },
        {
          type: 'submenu',
          label: 'Copy',
          items: [
            { label: 'Conversation Name', onClick: () => clickedCallbacks.push('copy-name') },
            { label: 'Conversation ID', onClick: () => clickedCallbacks.push('copy-id') },
            { label: 'Project Name', onClick: () => clickedCallbacks.push('copy-proj') },
          ],
        },
        {
          type: 'submenu',
          label: 'Fork',
          items: [
            { label: 'Fork in Current Folder', onClick: () => clickedCallbacks.push('fork-cur') },
            { label: 'Fork in Shared Workspace', onClick: () => clickedCallbacks.push('fork-shared') },
          ],
        },
        {
          type: 'submenu',
          label: 'Split',
          items: [
            { label: 'Split Right', accelerator: '⌥⏎', onClick: () => clickedCallbacks.push('split-right') },
            { label: 'Split Down', onClick: () => clickedCallbacks.push('split-down') },
          ],
        },
        { label: 'Close Other Tabs', onClick: () => clickedCallbacks.push('close-others') },
        { label: 'Open in External Browser', onClick: () => clickedCallbacks.push('open-ext') },
        { label: 'Side Panel (Default)', onClick: () => clickedCallbacks.push('side-def') },
        { label: 'Archive', onClick: () => clickedCallbacks.push('archive') },
        { label: 'Delete', onClick: () => clickedCallbacks.push('delete') },
        { label: 'Custom Host Label', onClick: () => clickedCallbacks.push('custom') },
        { type: 'separator' },
      ],
    },
    return: null,
  };

  // Hover card popup portal inside an outer function-component FI fiber (stateNode: null, tag: 4 portal) MUST NOT intercept
  const hoverPopup = doc.createElement('div');
  hoverPopup.setAttribute('data-hover-card-popup', '1');
  const hoverInner = doc.createElement('span');
  hoverPopup.appendChild(hoverInner);
  doc.body.appendChild(hoverPopup);
  hoverInner.__reactFiber$test = {
    stateNode: hoverInner,
    return: {
      tag: 4,
      stateNode: { containerInfo: hoverPopup },
      return: {
        stateNode: null,
        memoizedProps: { disabled: false, items: [{ label: 'Rename', onClick: () => {} }] },
        return: null,
      },
    },
  };

  // Input element inside another wrapper should NOT intercept native input contextmenu
  const inputWrapper = doc.createElement('div');
  const inputEl = doc.createElement('input');
  inputWrapper.appendChild(inputEl);
  doc.body.appendChild(inputWrapper);
  inputWrapper.__reactFiber$test = {
    memoizedProps: { disabled: false, items: [{ label: 'Rename', onClick: () => {} }] },
    return: null,
  };

  // Virtualized list component with section-header/row should NOT be mistaken for context menu
  const listEl = doc.createElement('div');
  doc.body.appendChild(listEl);
  listEl.__reactFiber$test = {
    memoizedProps: { items: [{ type: 'section-header' }, { type: 'row' }] },
    return: null,
  };

  const nativeMenuCalls = [];
  const winListeners = new Map();
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener: (ev, fn) => {
      const a = winListeners.get(ev);
      if (a) {
        const i = a.indexOf(fn);
        if (i >= 0) a.splice(i, 1);
      }
    },
    __agPrism: {
      getState: () => ({ cfg: { language: 'zh-CN', hostLocalization: 'auto', hakimiPetMode: 'off', showWeather: false, modelCategoryTabs: true } }),
      saveSetting: () => {},
    },
    __agPrismHostI18n: {
      translateText: (txt) => (txt === 'Custom Host Label' ? '自定义宿主标签' : txt),
    },
    electronNative: {
      showContextMenu: async (tpl) => {
        nativeMenuCalls.push(tpl);
        const splitSub = tpl.find((x) => x.label === '分屏')?.submenu;
        return splitSub?.[0]?.id || null;
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 20));

  // Verify auto-selection on fresh open picked 'other'
  const tabsBar = panel.querySelector('.opp-mp-tabs');
  assert.equal(tabsBar.getAttribute('data-tab'), 'other');
  assert.equal(gemItem.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(claudeItem.getAttribute('data-opp-cat-hidden'), null);

  // Placeholder trigger "Select Model" on fresh panel defaults to 'gemini'
  trigger.textContent = 'Select Model';
  tabsBar.remove();
  sandbox.__agPrismPlus.sync({});
  const reopenedTabs = panel.querySelector('.opp-mp-tabs');
  assert.equal(reopenedTabs.getAttribute('data-tab'), 'gemini');

  // Dispatch right-click on convChild
  let prevented = false;
  let stopped = false;
  for (const fn of winListeners.get('contextmenu') || []) {
    fn({
      target: convChild,
      defaultPrevented: false,
      preventDefault() { prevented = true; this.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
      stopImmediatePropagation() {},
    });
  }
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(nativeMenuCalls.length, 1);
  const tpl = nativeMenuCalls[0];
  // Leading, trailing, and duplicate separators collapsed
  assert.equal(tpl[0].label, '重命名');
  assert.equal(tpl[0].accelerator, 'CmdOrCtrl+Shift+R');
  assert.equal(tpl[1].label, '取消置顶');
  assert.equal(tpl[2].label, '标记为未读');
  assert.equal(tpl[3].type, 'separator');
  assert.equal(tpl[4].label, '复制');
  assert.deepEqual(Array.from(tpl[4].submenu.map((s) => s.label)), ['会话名称', '会话 ID', '项目名称']);
  assert.equal(tpl[5].label, '派生会话');
  assert.deepEqual(Array.from(tpl[5].submenu.map((s) => s.label)), ['在当前文件夹派生', '在共享工作区派生']);
  assert.equal(tpl[6].label, '分屏');
  assert.equal(tpl[6].submenu[0].label, '向右分屏');
  assert.equal(tpl[6].submenu[0].accelerator, 'Alt+Enter');
  assert.equal(tpl[6].submenu[1].label, '向下分屏');
  assert.equal(tpl[7].label, '关闭其他标签页');
  assert.equal(tpl[8].label, '在外部浏览器中打开');
  assert.equal(tpl[9].label, '侧边栏 (默认)');
  assert.equal(tpl[10].label, '归档');
  assert.equal(tpl[11].label, '删除');
  assert.equal(tpl[12].label, '自定义宿主标签');
  assert.equal(tpl.length, 13);
  // Clicked callback invoked
  assert.deepEqual(clickedCallbacks, ['split-right']);

  // Input element, virtualized list, and hover-card popup portal MUST NOT intercept
  let inputPrevented = false;
  for (const fn of winListeners.get('contextmenu') || []) {
    fn({ target: inputEl, defaultPrevented: false, preventDefault() { inputPrevented = true; }, stopPropagation() {} });
    fn({ target: listEl, defaultPrevented: false, preventDefault() { inputPrevented = true; }, stopPropagation() {} });
    fn({ target: hoverInner, defaultPrevented: false, preventDefault() { inputPrevented = true; }, stopPropagation() {} });
  }
  assert.equal(inputPrevented, false);
  assert.equal(nativeMenuCalls.length, 1);

  // Disabled when hostLocalization === 'off' or language === 'en'
  sandbox.__agPrismPlus.sync({ hostLocalization: 'off' });
  let offPrevented = false;
  for (const fn of winListeners.get('contextmenu') || []) {
    fn({ target: convChild, defaultPrevented: false, preventDefault() { offPrevented = true; }, stopPropagation() {} });
  }
  assert.equal(offPrevented, false);

  sandbox.__agPrismPlus.sync({ hostLocalization: 'on', language: 'en' });
  for (const fn of winListeners.get('contextmenu') || []) {
    fn({ target: convChild, defaultPrevented: false, preventDefault() { offPrevented = true; }, stopPropagation() {} });
  }
  assert.equal(offPrevented, false);

  sandbox.__agPrismPlus.destroy();
});

test('Model selector v2.38.0 effort-group-row filters cleanly with zero cross-tab leakage, preserves orchestrator/footer, and modal optical controls sync immediately', async () => {
  const { doc } = createDomHarness();

  const trigger = doc.createElement('button');
  trigger.setAttribute('data-testid', 'model-selector-trigger');
  trigger.textContent = 'Orchestrator Gemini 4 Neon High';
  doc.body.appendChild(trigger);

  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'model-selector-panel');

  const header = doc.createElement('div');
  header.setAttribute('data-testid', 'model-selector-header');
  header.textContent = 'Model';
  panel.appendChild(header);

  const makeRow = (name, badge = 'Medium') => {
    const row = doc.createElement('div');
    row.setAttribute('data-testid', 'model-selector-effort-group-row');
    row.setAttribute('role', 'menuitem');
    const icon = doc.createElement('img');
    icon.setAttribute('data-testid', 'model-selector-icon');
    const span = doc.createElement('span');
    span.setAttribute('data-testid', 'model-selector-effort-group');
    span.textContent = name;
    const tag = doc.createElement('span');
    tag.textContent = badge;
    row.appendChild(icon);
    row.appendChild(span);
    row.appendChild(tag);
    return { row, span };
  };

  const g1 = makeRow('Gemini 4 Neon');
  const g2 = makeRow('Gemini 4 Hydrogen', 'High');
  const c1 = makeRow('Claude Opus 5.5');
  const c2 = makeRow('Claude Sonnet 5.5');

  const orchRow = doc.createElement('div');
  orchRow.setAttribute('data-testid', 'model-selector-orchestrator');
  orchRow.setAttribute('role', 'menuitem');
  const orchModel = doc.createElement('span');
  orchModel.setAttribute('data-testid', 'model-selector-orchestrator-model');
  orchModel.textContent = 'Gemini 4 Neon High';
  orchRow.appendChild(orchModel);

  const viewUsage = doc.createElement('div');
  viewUsage.setAttribute('data-testid', 'model-selector-view-usage');
  viewUsage.setAttribute('role', 'menuitem');
  viewUsage.textContent = 'View Usage';

  const planFooter = doc.createElement('div');
  planFooter.setAttribute('data-testid', 'model-selector-plan-footer');
  planFooter.setAttribute('role', 'menuitem');
  planFooter.textContent = 'Google AI Pro';

  panel.appendChild(g1.row);
  panel.appendChild(g2.row);
  panel.appendChild(orchRow);
  panel.appendChild(c1.row);
  panel.appendChild(c2.row);
  panel.appendChild(viewUsage);
  panel.appendChild(planFooter);
  doc.body.appendChild(panel);

  const settingsWrites = [];
  const prismSyncCalls = [];
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({
        cfg: {
          hakimiPetMode: 'off',
          showWeather: false,
          modelCategoryTabs: true,
          darkAuraStyle: 'prism',
          darkAura: 'balanced',
          convRipple: 'medium',
          homeGlow: true,
        },
      }),
      sync: (patch) => prismSyncCalls.push(patch),
    },
    __agPrismSetting: (payload) => settingsWrites.push(JSON.parse(payload)),
    __agPrismPlusCall: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 20));

  const tabsBar = panel.querySelector('.opp-mp-tabs');
  const tabBtns = tabsBar.querySelectorAll('.opp-mp-tab');
  assert.equal(tabsBar.getAttribute('data-tab'), 'gemini');

  // Gemini tab: ONLY Gemini rows visible; Claude rows hidden; inner spans NEVER tagged; orchestrator/usage/footer preserved
  assert.equal(g1.row.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(g2.row.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(c1.row.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(c2.row.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(g1.span.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(c1.span.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(orchRow.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(viewUsage.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(planFooter.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(header.getAttribute('data-opp-cat-hidden'), null);

  // Other tab: ONLY Claude rows visible; Gemini rows hidden; orchestrator/usage/footer still preserved
  tabBtns[1].click();
  assert.equal(tabsBar.getAttribute('data-tab'), 'other');
  assert.equal(g1.row.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(g2.row.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(c1.row.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(c2.row.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(g1.span.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(c1.span.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(orchRow.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(viewUsage.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(planFooter.getAttribute('data-opp-cat-hidden'), null);

  // Fallback [role="menuitem"] filtering when panel has no explicit model testids
  const fbPanel = doc.createElement('div');
  fbPanel.setAttribute('data-testid', 'model-selector-panel');
  const fbGemini = doc.createElement('div');
  fbGemini.setAttribute('role', 'menuitem');
  fbGemini.textContent = 'Gemini 4 Flash';
  const fbGpt = doc.createElement('div');
  fbGpt.setAttribute('role', 'menuitem');
  fbGpt.textContent = 'GPT-5 Codex';
  const fbOrch = doc.createElement('div');
  fbOrch.setAttribute('data-testid', 'model-selector-orchestrator');
  fbOrch.setAttribute('role', 'menuitem');
  fbOrch.textContent = 'Orchestrator';
  fbPanel.appendChild(fbGemini);
  fbPanel.appendChild(fbGpt);
  fbPanel.appendChild(fbOrch);
  doc.body.appendChild(fbPanel);
  sandbox.__agPrismPlus.sync({});
  assert.equal(fbGemini.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(fbGpt.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(fbOrch.getAttribute('data-opp-cat-hidden'), null);
  fbPanel.remove();

  // Mixed panel: effort-group-row + plain [role="menuitem"] non-effort model row
  const mixPanel = doc.createElement('div');
  mixPanel.setAttribute('data-testid', 'model-selector-panel');
  const mixGem = makeRow('Gemini 4 Neon');
  const mixGpt = doc.createElement('div');
  mixGpt.setAttribute('role', 'menuitem');
  mixGpt.textContent = 'GPT-5.2';
  const mixOrch = doc.createElement('div');
  mixOrch.setAttribute('data-testid', 'model-selector-orchestrator');
  mixOrch.setAttribute('role', 'menuitem');
  mixOrch.textContent = 'Orchestrator';
  mixPanel.appendChild(mixGem.row);
  mixPanel.appendChild(mixGpt);
  mixPanel.appendChild(mixOrch);
  doc.body.appendChild(mixPanel);
  sandbox.__agPrismPlus.sync({});
  assert.equal(mixGem.row.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(mixGpt.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(mixOrch.getAttribute('data-opp-cat-hidden'), null);
  mixPanel.querySelectorAll('.opp-mp-tab')[1].click();
  assert.equal(mixGem.row.getAttribute('data-opp-cat-hidden'), '1');
  assert.equal(mixGpt.getAttribute('data-opp-cat-hidden'), null);
  assert.equal(mixOrch.getAttribute('data-opp-cat-hidden'), null);
  mixPanel.remove();

  // Modal Tab 1 optical controls + immediate G.__agPrism.sync (neon removed)
  sandbox.__agPrismPlus.openModal('appearance');
  const backdrop = doc.getElementById('opp-settings-backdrop');
  const labels = backdrop.querySelectorAll('.opp-row-lbl').map((el) => el.textContent);
  assert.ok(!labels.includes('深色星芒风格'), 'neon/darkAuraStyle selector should be removed');
  assert.ok(labels.includes('星芒亮度'));
  assert.ok(labels.includes('页面星芒波纹'));
  assert.ok(labels.includes('主页星芒光晕'));
  assert.ok(labels.includes('左侧栏主题美化'));
  assert.ok(labels.includes('左侧栏紧凑密度'));
  assert.ok(labels.includes('顶部导航折叠收纳'));
  assert.ok(labels.includes('项目分区目录'));
  assert.ok(labels.includes('右侧栏垂直标签页'));

  const findSegBtn = (val, text) =>
    backdrop.querySelectorAll('.opp-seg-btn').find((b) => b.getAttribute('data-val') === val && b.textContent === text);

  findSegBtn('vivid', '璀璨').click();
  findSegBtn('full', '完整').click();
  findSegBtn('true', '紧凑').click();
  findSegBtn('on', '开启').click();
  assert.ok(settingsWrites.some((w) => w.key === 'darkAura' && w.value === 'vivid'));
  assert.ok(settingsWrites.some((w) => w.key === 'convRipple' && w.value === 'full'));
  assert.ok(settingsWrites.some((w) => w.key === 'sidebarCompact' && w.value === true));
  assert.ok(prismSyncCalls.some((p) => p.darkAura === 'vivid'));
  assert.ok(prismSyncCalls.some((p) => p.convRipple === 'full'));
  assert.ok(prismSyncCalls.some((p) => p.sidebarCompact === true));

  sandbox.__agPrismPlus.destroy();
});

test('home-ripple-host.js mounts on visible non-home conv/settings pages, ignores hidden .agy-home & browser-hole, and refreshTheme redraws immediately', async () => {
  const { doc } = createDomHarness();
  doc.hidden = false;
  doc.documentElement.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'prism');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura', 'balanced');

  // Hidden .agy-home (leftover hidden node) MUST be ignored
  const hiddenHome = doc.createElement('div');
  hiddenHome.className = 'agy-home';
  hiddenHome.hidden = true;
  hiddenHome.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  doc.body.appendChild(hiddenHome);

  // Settings / Skills / Plugins style shell without conversation-view
  const sheet = doc.createElement('div');
  sheet.className = 'agy-sheet';
  sheet.rect = { left: 300, right: 1200, top: 40, bottom: 800, width: 900, height: 760 };
  sheet.clientWidth = 900;
  sheet.clientHeight = 760;
  const mainBody = doc.createElement('div');
  mainBody.setAttribute('data-main-content-body', 'true');
  mainBody.rect = { left: 300, right: 1200, top: 70, bottom: 800, width: 900, height: 730 };
  mainBody.clientWidth = 900;
  mainBody.clientHeight = 730;
  sheet.appendChild(mainBody);
  doc.body.appendChild(sheet);

  const drawLog = [];
  const glowLog = [];
  let convLevel = 'medium';
  const mockRippleCore = {
    RIPPLE: { cellWidth: 16, cellHeight: 16 },
    parseCssColorToRgb: () => null,
    createWaveField: () => ({ active: () => false, disturb: () => {}, advance: () => {} }),
    createGlyphField: (_cv, cols, rows) => ({
      mode: '2d',
      cols,
      rows,
      resize: () => {},
      invalidate: () => {},
      needsDraw: () => false,
      busy: () => false,
      draw: (_t, pal) => drawLog.push({ spectrum: pal.spectrum, da: pal.da, conv: pal.conv }),
      dispose: () => {},
    }),
    mountBrandHorizonGlow: (canvas) => ({
      mode: 'webgl2',
      resize: (w, h) => { canvas.width = w; canvas.height = h; },
      draw: (_t, go) => glowLog.push({ spectrum: go.spectrum, conv: go.conv, prism: go.prism, strength: go.strength, reach: go.reach }),
      clear: () => {},
      invalidate: () => {},
      setPaused: () => {},
      dispose: () => {},
    }),
  };

  const sandbox = {
    document: doc,
    performance,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(performance.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: () => ({ getPropertyValue: () => '', display: 'block', visibility: 'visible' }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const src = fs.readFileSync(path.join(ROOT_DIR, 'home-ripple-host.js'), 'utf8');
  vm.runInNewContext(src, sandbox, { filename: 'home-ripple-host.js' });

  const ctl = sandbox.__agPrismHomeRippleHost.createHomeRippleController({
    rippleCore: mockRippleCore,
    isDestroyed: () => false,
    isAllowed: () => true,
    isGlowAllowed: () => true,
    isConvAllowed: () => convLevel !== 'off',
    getConvLevel: () => convLevel,
    isConvRunning: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); },
  });

  // 1. Mounts on [data-main-content-body] for other/conv pages with unified Obsidian Prism blue-cyan-teal glow
  ctl.sync();
  await new Promise((r) => setTimeout(r, 20));
  let mount = ctl.getMount();
  assert.ok(mount, 'Should mount on [data-main-content-body] on non-home/non-conv page');
  assert.equal(mount.mode, 'conv');
  assert.equal(mount.root, mainBody);
  assert.ok(mount.glow && mount.glowCanvas, 'Brand glow must be mounted on conv/other views');
  assert.ok(drawLog.length >= 1);
  assert.equal(drawLog.at(-1).spectrum, 'default');
  assert.ok(glowLog.length >= 1, 'Other/conv pages should render horizon glow');
  assert.equal(glowLog.at(-1).conv, false, 'Must use unified Deep Space Blue-Cyan-Teal shader instead of crimson conv shader');
  assert.equal(glowLog.at(-1).spectrum, 'default');
  assert.ok(glowLog.at(-1).prism > 0 && glowLog.at(-1).prism <= 0.24);
  assert.equal(glowLog.at(-1).reach, 0.47);

  // 2. Legacy darkAuraStyle=neon falls back cleanly to default Obsidian Prism; darkAura=vivid redraws immediately
  const prevDraws = drawLog.length;
  const prevGlows = glowLog.length;
  doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'neon');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura', 'vivid');
  ctl.refreshTheme();
  assert.ok(drawLog.length > prevDraws, 'refreshTheme() must redraw immediately');
  assert.equal(drawLog.at(-1).spectrum, 'default');
  assert.equal(drawLog.at(-1).da, 1.24);
  assert.ok(glowLog.length > prevGlows, 'horizon glow must redraw on refreshTheme()');
  assert.equal(glowLog.at(-1).spectrum, 'default');
  assert.equal(glowLog.at(-1).conv, false);
  assert.ok(glowLog.at(-1).prism <= 0.24);

  // 3. Conversation-view route also mounts .ag-cs-brand-glow with unified Deep Space Blue-Cyan-Teal params
  ctl.unmount();
  const convView = doc.createElement('div');
  convView.setAttribute('data-testid', 'conversation-view');
  convView.rect = { left: 300, right: 1200, top: 70, bottom: 800, width: 900, height: 730 };
  convView.clientWidth = 900;
  convView.clientHeight = 730;
  mainBody.appendChild(convView);
  glowLog.length = 0;
  ctl.sync();
  await new Promise((r) => setTimeout(r, 20));
  const convMount = ctl.getMount();
  assert.ok(convMount && convMount.mode === 'conv');
  assert.ok(convMount.glow && convMount.glowCanvas, 'Existing conversation must mount .ag-cs-brand-glow');
  assert.ok(glowLog.length >= 1 && glowLog.at(-1).conv === false && glowLog.at(-1).reach === 0.47);
  assert.ok(glowLog.at(-1).prism > 0 && glowLog.at(-1).prism <= 0.24);
  convView.remove();

  // 4. Browser-hole exclusion prevents mounting over browser webview
  mainBody.setAttribute('data-has-browser-hole', 'true');
  ctl.sync();
  assert.equal(ctl.getMount().parked, true);

  ctl.unmount();
});

test('conv-aura.js checks visibility of conversation-view and .agy-home, and refreshTheme() repaints immediately even while sleeping/hidden', () => {
  const { doc } = createDomHarness();
  doc.hidden = false;
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'prism');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura', 'balanced');

  const hiddenHome = doc.createElement('div');
  hiddenHome.className = 'agy-home';
  hiddenHome.style.display = 'none';
  hiddenHome.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  doc.body.appendChild(hiddenHome);

  const seat1 = doc.createElement('div');
  seat1.clientWidth = 800;
  seat1.clientHeight = 600;
  const hiddenCv = doc.createElement('div');
  hiddenCv.setAttribute('data-testid', 'conversation-view');
  hiddenCv.rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  seat1.appendChild(hiddenCv);
  doc.body.appendChild(seat1);

  const seat2 = doc.createElement('div');
  seat2.clientWidth = 1000;
  seat2.clientHeight = 700;
  const visCv = doc.createElement('div');
  visCv.setAttribute('data-testid', 'conversation-view');
  visCv.rect = { left: 300, right: 1300, top: 60, bottom: 760, width: 1000, height: 700 };
  seat2.appendChild(visCv);
  doc.body.appendChild(seat2);

  const auraDraws = [];
  const mockRippleCore = {
    resolveHorizonDpr: () => 1,
    mountBrandHorizonGlow: (canvas) => ({
      mode: 'webgl2',
      resize: (w, h) => { canvas.width = w; canvas.height = h; },
      clear: () => {},
      invalidate: () => {},
      setPaused: () => {},
      draw: (_now, dark, strength, extra) => auraDraws.push({ kind: 'draw', dark, strength, spectrum: extra.spectrum, conv: extra.conv, prism: extra.prism }),
      drawStaticSnapshot: (_now, dark, strength, extra) => auraDraws.push({ kind: 'static', dark, strength, spectrum: extra.spectrum, conv: extra.conv, prism: extra.prism }),
      dispose: () => {},
    }),
  };

  const sandbox = {
    document: doc,
    performance,
    setTimeout,
    clearTimeout,
    getComputedStyle: () => ({ display: 'flex', visibility: 'visible', getPropertyValue: () => '' }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const src = fs.readFileSync(path.join(ROOT_DIR, 'conv-aura.js'), 'utf8');
  vm.runInNewContext(src, sandbox, { filename: 'conv-aura.js' });

  const ctl = sandbox.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false,
    isHomeRippleEnabled: () => true,
    isMotionStandardOrUltra: () => true,
    isDarkTheme: () => true,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getSpectrumMode: () => 'default',
    isWindowFocused: () => true,
    rippleCore: mockRippleCore,
    setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
  });

  ctl.sync();
  const inst = ctl.getInstance();
  assert.ok(inst, 'Should attach conv-aura even when a hidden .agy-home exists');
  assert.equal(inst.convView, visCv, 'Must pick the visible conversation-view over zero-size hidden tab');

  // Put conv-aura into hidden sleep (e.g. blurred window while modal is open), then switch to legacy neon + vivid
  doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  ctl.wake();
  assert.equal(inst.sleeping, true);
  assert.equal(inst.sleepReason, 'hidden');

  const beforeCount = inst.drawCount;
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'neon');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura', 'vivid');
  ctl.refreshTheme();
  assert.equal(inst.drawCount, beforeCount + 1, 'refreshTheme() must repaint immediately even when sleeping/hidden');
  assert.equal(auraDraws.at(-1).spectrum, 'default', 'legacy neon must resolve to default Obsidian Prism');
  assert.equal(auraDraws.at(-1).conv, false, 'conv-aura must use harmonized conv=false blue-cyan-teal loop');
  assert.ok(auraDraws.at(-1).prism <= 0.28, 'prism weight must remain low to prevent crimson/purple flooding');
  assert.ok(auraDraws.at(-1).strength > 0.45);

  // When home-ripple-host .ag-cs-brand-glow is active during idle, conv-aura yields cleanly
  const countBeforeYield = inst.drawCount;
  doc.documentElement.setAttribute('data-ag-cs-conv-ripple', '1');
  ctl.refreshTheme();
  assert.equal(inst.drawCount, countBeforeYield, 'conv-aura yields during idle when data-ag-cs-conv-ripple=1');
  assert.equal(inst.sleepReason, 'yielded');

  ctl.unmount();
});

test('prism-rim-canvas.js locks dark mode to default obsidian prism palette even if legacy neon attr is set', async () => {
  const { doc } = createDomHarness();
  doc.hidden = false;
  doc.documentElement.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement.setAttribute('data-ag-cs-palette', 'obsidian');
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'prism');
  doc.documentElement.setAttribute('data-ag-cs-ambient', '1');

  const stopsLog = [];
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = () => ({
        globalAlpha: 1,
        clearRect: () => {},
        save: () => {},
        restore: () => {},
        translate: () => {},
        clip: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arcTo: () => {},
        closePath: () => {},
        roundRect: () => {},
        stroke: () => {},
        fill: () => {},
        fillRect: () => {},
        createRadialGradient: () => {
          const stops = [];
          stopsLog.push(stops);
          return { addColorStop: (o, c) => stops.push([o, c]) };
        },
        createLinearGradient: () => ({ addColorStop: () => {} }),
      });
    }
    return el;
  };

  const box = doc.createElement('div');
  box.className = 'surface-composer-card';
  box.setAttribute('data-ag-cs-prism-box', '1');
  box.rect = { left: 100, right: 600, top: 500, bottom: 620, width: 500, height: 120 };
  doc.body.appendChild(box);

  const rimUpdates = [];
  const sandbox = {
    document: doc,
    performance,
    devicePixelRatio: 1,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(performance.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: () => ({ borderTopLeftRadius: '12px', getPropertyValue: () => '' }),
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const src = fs.readFileSync(path.join(ROOT_DIR, 'prism-rim-canvas.js'), 'utf8');
  vm.runInNewContext(src, sandbox, { filename: 'prism-rim-canvas.js' });

  const ctl = sandbox.__agPrismRimCanvas.createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
    onComposerRimUpdate: (v) => rimUpdates.push(v),
  });

  // 1. Default Obsidian Prism palette
  ctl.onPointerMove({ clientX: 250, clientY: 560, target: box });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rimUpdates.at(-1).toneKey, 'default');
  assert.ok(stopsLog.some((s) => s.some(([, c]) => c === '#4285F4')));

  // 2. Legacy Neon Aurora attr falls back cleanly to default Obsidian Prism palette (no #26BFEB/#C957B8 neon stops)
  doc.documentElement.setAttribute('data-ag-cs-dark-aura-style', 'neon');
  ctl.invalidateMetrics();
  ctl.onPointerMove({ clientX: 260, clientY: 560, target: box });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(rimUpdates.at(-1).toneKey, 'default');
  assert.ok(stopsLog.some((s) => s.some(([, c]) => c === '#4285F4')));
  assert.ok(!stopsLog.some((s) => s.some(([, c]) => c === '#26BFEB' || c === '#C957B8')));

  ctl.teardown();
});

test('prism-plus-client syncs data-ag-cs-sidebar-glass and mounts silent splash-launcher controls in settings modal', async () => {
  const { doc } = createDomHarness();
  const plusRpcCalls = [];
  const settingsWrites = [];

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Promise,
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    __agPrism: {
      getState: () => ({ cfg: { sidebarLiquidGlass: true, showWeather: false, hakimiPetMode: 'off', modelCategoryTabs: false } }),
      sync: () => {},
    },
    __agPrismSetting: (payload) => { settingsWrites.push(JSON.parse(payload)); },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      plusRpcCalls.push(p);
      queueMicrotask(() => {
        if (p.action === 'get-splash-launcher-status') {
          sandbox.__agPrismPlusResolve(p.id, { ok: true, available: true, exePath: 'C:\\mock\\AntigravitySplashLauncher.exe', silent: true });
        } else if (p.action === 'run-splash-launcher-action') {
          sandbox.__agPrismPlusResolve(p.id, { ok: true, action: p.subAction });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(doc.documentElement.getAttribute('data-ag-cs-sidebar-glass'), '1');
  sandbox.__agPrismPlus.sync({ sidebarLiquidGlass: false });
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-sidebar-glass'), '0');
  sandbox.__agPrismPlus.sync({ sidebarLiquidGlass: true });
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-sidebar-glass'), '1');

  sandbox.__agPrismPlus.openModal('components');
  await new Promise((r) => setTimeout(r, 20));
  const backdrop = doc.getElementById('opp-settings-backdrop');
  assert.equal(backdrop.getAttribute('data-opp-owned'), '1');
  const previewBtn = backdrop.querySelector('[data-opp-splash-act="preview"]');
  const installBtn = backdrop.querySelector('[data-opp-splash-act="install-shortcut"]');
  const uninstallBtn = backdrop.querySelector('[data-opp-splash-act="uninstall-shortcut"]');
  const openBtn = backdrop.querySelector('[data-opp-splash-act="open-folder"]');
  assert.ok(previewBtn && installBtn && uninstallBtn && openBtn);

  previewBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(plusRpcCalls.some((c) => c.action === 'run-splash-launcher-action' && c.subAction === 'preview'));

  sandbox.__agPrismPlus.destroy();
});

test('prism-plus-client mounts 液态玻璃 tab next to 顶部天气 with 5 presets, 12 regions, and live glass12 updates', async () => {
  const { doc } = createDomHarness();
  const settingsWrites = [];

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    Promise,
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    __agPrism: {
      getState: () => ({ cfg: { sidebarLiquidGlass: true, showWeather: false, hakimiPetMode: 'off', modelCategoryTabs: false, glass12Config: '' } }),
      sync: () => {},
    },
    __agPrismSetting: (payload) => { settingsWrites.push(JSON.parse(payload)); },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const glassSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(glassSrc, sandbox, { filename: 'glass-12-engine.js' });
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(doc.documentElement.getAttribute('data-opp-glass12'), '1');
  assert.ok(doc.getElementById('opp-glass-stage'));
  assert.ok(doc.getElementById('opp-glass-12-css'));

  sandbox.__agPrismPlus.openModal('components');
  const backdrop = doc.getElementById('opp-settings-backdrop');
  const tabBtns = backdrop.querySelectorAll('.opp-tab-btn');
  assert.deepEqual(tabBtns.map((b) => b.textContent), ['外观与动效', '工作区增强', '液态玻璃', '顶部天气', '伴侣桌宠']);
  assert.doesNotMatch(backdrop.textContent || '', /\bCh\d+\b/, 'Settings modal must not expose internal Chxx labels');

  // Shortcut button in Core Components switches to glass12 tab
  const gotoBtn = backdrop.querySelector('[data-opp-goto-glass12="1"]');
  assert.ok(gotoBtn);
  gotoBtn.click();
  assert.equal(sandbox.__agPrismPlus.getState().activeTab, 'glass12');

  // Verify 5 presets & 12 regions rendered
  const presetBtns = backdrop.querySelectorAll('[data-opp-glass-preset]');
  assert.deepEqual(presetBtns.map((b) => b.getAttribute('data-opp-glass-preset')), ['crisp', 'crystal', 'islands', 'focus', 'eco']);
  const regionBtns = backdrop.querySelectorAll('[data-opp-glass-region]');
  assert.equal(regionBtns.length, 12);

  // Click Crystal preset -> immediate live CSS update & debounced save
  const crystalBtn = presetBtns.find((b) => b.getAttribute('data-opp-glass-preset') === 'crystal');
  crystalBtn.click();
  assert.equal(sandbox.__agPrismGlass12.getState().preset, 'crystal');
  assert.equal(crystalBtn.getAttribute('data-active'), '1');

  // Select assistantBubble region and set style to frosted -> nested codeBlock blur suppression active
  const asstBtn = regionBtns.find((b) => b.getAttribute('data-opp-glass-region') === 'assistantBubble');
  assert.ok(asstBtn);
  asstBtn.click();
  assert.equal(asstBtn.getAttribute('data-active'), '1');

  const frostedBtn = backdrop.querySelectorAll('.opp-seg-btn').find((b) => b.textContent === '毛玻璃' && b.getAttribute('data-val') === 'frosted');
  assert.ok(frostedBtn);
  frostedBtn.click();
  assert.equal(sandbox.__agPrismGlass12.getState().tokens.assistantBlurActive, true);
  assert.match(doc.getElementById('opp-glass-12-css').textContent, /--prism-code-backdrop:\s*none !important/);

  await new Promise((r) => setTimeout(r, 230));
  const lastGlassWrite = settingsWrites.filter((w) => w.key === 'glass12Config').at(-1);
  assert.ok(lastGlassWrite, 'Expected debounced glass12Config persistence');
  const parsedWritten = JSON.parse(lastGlassWrite.value);
  assert.equal(parsedWritten.preset, 'crystal');
  assert.equal(parsedWritten.regions.assistantBubble.style, 'frosted');

  // Pending debounce is NOT clobbered by stale sync() and flushes cleanly on destroy()
  const focusBtn = presetBtns.find((b) => b.getAttribute('data-opp-glass-preset') === 'focus');
  focusBtn.click();
  sandbox.__agPrismPlus.sync({ glass12Config: lastGlassWrite.value });
  assert.equal(sandbox.__agPrismGlass12.getState().preset, 'focus');

  // Switching themeOverride in Tab 1 updates glass12Ctrl immediately
  const lightBtn = backdrop.querySelectorAll('.opp-seg-btn').find((b) => b.textContent === '浅色' && b.getAttribute('data-val') === 'light');
  assert.ok(lightBtn);
  lightBtn.click();
  assert.equal(sandbox.__agPrismGlass12.getState().isLight, true);

  // Destroy flushes pending glass12Config & cleans up glass12 stage & css
  sandbox.__agPrismPlus.destroy();
  const flushedWrite = settingsWrites.filter((w) => w.key === 'glass12Config').at(-1);
  assert.equal(JSON.parse(flushedWrite.value).preset, 'focus');
  assert.equal(doc.getElementById('opp-glass-stage'), null);
  assert.equal(doc.getElementById('opp-glass-12-css'), null);
  assert.equal(doc.documentElement.getAttribute('data-opp-glass12'), null);
});

test('Hakimi docks flush onto .surface-composer-card below .agy-home toolbar pills instead of floating above them', async () => {
  const { doc } = createDomHarness();
  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 240, right: 1040, top: 500, bottom: 640, width: 800, height: 140 };

  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'input-box-bottom-toolbar');
  toolbar.rect = { left: 240, right: 1040, top: 500, bottom: 540, width: 800, height: 40 };
  const pill1 = doc.createElement('button');
  pill1.textContent = '本地检出';
  pill1.rect = { left: 420, right: 520, top: 500, bottom: 528, width: 100, height: 28 };
  toolbar.appendChild(pill1);
  composer.appendChild(toolbar);

  const card = doc.createElement('div');
  card.className = 'surface-composer-card';
  card.rect = { left: 240, right: 1040, top: 540, bottom: 640, width: 800, height: 100 };
  composer.appendChild(card);
  doc.body.appendChild(composer);

  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({ cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: false, sidebarLiquidGlass: false } }),
      saveSetting: () => {},
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, { ok: true, outfit: 'dynamic', assets: { idle: 'data:image/webp;base64,IDLE' } });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 30));

  const petStage = doc.getElementById('opp-hakimi-stage');
  assert.ok(petStage);
  // card.top=540, winH=800, imgH=90, overhang=17 -> bottom = 800 - 540 - 17 = 243px (NOT 800 - 500 - 17 = 283px)
  assert.equal(petStage.style.bottom, '243px');
  assert.equal(petStage.style.left, '640px');
  assert.equal(petStage.style['--opp-hakimi-shift-x'], '0px');

  // Narrow viewport where toolbar pill right edge overlaps Hakimi centered body -> nudges right cleanly
  composer.rect = { left: 100, right: 700, top: 500, bottom: 640, width: 600, height: 140 };
  toolbar.rect = { left: 100, right: 700, top: 500, bottom: 540, width: 600, height: 40 };
  pill1.rect = { left: 260, right: 390, top: 500, bottom: 528, width: 130, height: 28 };
  card.rect = { left: 100, right: 700, top: 540, bottom: 640, width: 600, height: 100 };
  sandbox.__agPrismPlus.sync({});
  const shiftNum = parseInt(petStage.style['--opp-hakimi-shift-x'], 10);
  assert.ok(shiftNum > 0, `Expected positive right shift over overlapping toolbar pill, got ${shiftNum}`);
  assert.equal(petStage.style.bottom, '243px');

  sandbox.__agPrismPlus.destroy();
});

test('prism-plus-client anchors #opp-topbar-group inside left of pane-titlebar-toolbar and renders new Ch13/Ch17 controls', async () => {
  const { doc } = createDomHarness();
  const paneToolbar = doc.createElement('div');
  paneToolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  const moreActions = doc.createElement('button');
  moreActions.setAttribute('data-testid', 'titlebar-more-actions');
  paneToolbar.appendChild(moreActions);
  doc.body.appendChild(paneToolbar);

  const writes = [];
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({ cfg: { showWeather: true, weatherCity: '西安', sidebarFolderGroups: true, capsuleDeckEnabled: true, hakimiPetMode: 'off', modelCategoryTabs: false, sidebarLiquidGlass: false } }),
      saveSetting: (k, v) => writes.push({ k, v }),
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (typeof sandbox.__agPrismPlusResolve !== 'function') return;
        if (p.action === 'get-weather') {
          sandbox.__agPrismPlusResolve(p.id, { ok: true, city: '西安', day: 'today', tempC: 18, summary: '晴' });
        } else if (p.action === 'get-splash-launcher-status') {
          sandbox.__agPrismPlusResolve(p.id, { ok: true, available: false });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 30));

  const group = doc.getElementById('opp-topbar-group');
  assert.ok(group, '#opp-topbar-group must exist');
  assert.equal(paneToolbar.children[0], group, '#opp-topbar-group must be firstChild inside pane-titlebar-toolbar');
  assert.equal(doc.getElementById('opp-launcher-btn').parentElement, group);
  assert.equal(doc.getElementById('opp-weather-btn').parentElement, group);

  doc.getElementById('opp-launcher-btn').click();
  const compTab = doc.querySelectorAll('.opp-tab-btn').find((b) => b.textContent === '工作区增强');
  assert.ok(compTab, '工作区增强 tab button should exist');
  compTab.click();
  const modalHtml = doc.getElementById('opp-settings-backdrop')?.textContent || '';
  assert.match(modalHtml, /底栏状态与提醒胶囊/);
  assert.match(modalHtml, /左侧会话自动分组/);
  assert.match(modalHtml, /星芒散落滑条/);
  assert.doesNotMatch(modalHtml, /\bCh\d+\b/, 'Settings modal must not contain Chxx labels');

  await new Promise((r) => setTimeout(r, 20));
  sandbox.__agPrismPlus.destroy();
  assert.equal(doc.getElementById('opp-topbar-group'), null);
});

test('home-ripple-host.js sizes fallback canvas backing store on async worker-webgl2 fallback instead of staying 300x150', async () => {
  const { doc } = createDomHarness();
  doc.hidden = false;
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.width = 300;
      el.height = 150;
    }
    return el;
  };
  const mainBody = doc.createElement('div');
  mainBody.setAttribute('data-main-content-body', '1');
  mainBody.clientWidth = 700;
  mainBody.clientHeight = 300;
  mainBody.rect = { left: 0, right: 700, top: 0, bottom: 300, width: 700, height: 300 };
  doc.body.appendChild(mainBody);
  doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'balanced');

  let savedOnFallbackDone = null;
  const mockRippleCore = {
    RIPPLE: { cellWidth: 7, cellHeight: 15, speedNear: 1450, speedFar: 220, speedFalloff: 360 },
    parseCssColorToRgb: () => null,
    createWaveField: () => ({ active: () => false, disturb() {}, advance() {} }),
    createGlyphField: (cv) => ({
      mode: 'webgl2',
      draw() {},
      invalidate() {},
      needsDraw: () => false,
      busy: () => false,
      dispose() {},
      _cv: cv,
    }),
  };

  const sandbox = {
    document: doc,
    devicePixelRatio: 1,
    performance,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => setTimeout(() => fn(performance.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: () => ({ getPropertyValue: () => '', display: 'block', visibility: 'visible' }),
    __agPrismRippleWorker: {
      mountManagedField: (cfg) => {
        savedOnFallbackDone = cfg.onFallbackDone;
        return {
          mode: 'worker-webgl2',
          getBufferSize: () => ({ width: 700, height: 300 }),
          resize() {},
          draw() {},
          invalidate() {},
          needsDraw: () => false,
          busy: () => false,
          dispose() {},
        };
      },
      resolveRippleDpr: () => 1,
      resolveGlowDpr: () => 0.7,
      getPerfMinGapMs: () => 0,
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const src = fs.readFileSync(path.join(ROOT_DIR, 'home-ripple-host.js'), 'utf8');
  vm.runInNewContext(src, sandbox, { filename: 'home-ripple-host.js' });

  const ctl = sandbox.__agPrismHomeRippleHost.createHomeRippleController({
    rippleCore: mockRippleCore,
    isDestroyed: () => false,
    isAllowed: () => true,
    isGlowAllowed: () => false,
    isConvAllowed: () => true,
    getConvLevel: () => 'medium',
    isConvRunning: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    setAttrIfChanged: (el, k, v) => { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); },
  });

  ctl.sync();
  await new Promise((r) => setTimeout(r, 20));
  const initialMount = ctl.getMount();
  assert.ok(initialMount && initialMount.field.mode === 'worker-webgl2');
  assert.equal(typeof savedOnFallbackDone, 'function');

  // Simulate async worker fallback to main-thread WebGL2
  savedOnFallbackDone();
  await new Promise((r) => setTimeout(r, 20));

  const afterMount = ctl.getMount();
  assert.ok(afterMount && afterMount.field.mode === 'webgl2');
  assert.equal(afterMount.canvas.width, Math.ceil(700 / 7) * 7);
  assert.equal(afterMount.canvas.height, Math.ceil(300 / 15) * 15);
  ctl.unmount();
});

test('UI CSS & z-index fixes: permissions CJK vertical padding, model panel scroll, overlay portal z-index, weather badge centering, close radius, and Glass 12 scoping', () => {
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  const plusSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  const glassSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  const inlineDiffSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'inline-diff', 'inline-diff-client.js'), 'utf8');

  // 1. permissions-selector-trigger CJK bottom clipping fix
  assert.match(styleCss, /\[data-testid="permissions-selector-trigger"\]\{[^}]*line-height:1\.4!important/);
  assert.match(styleCss, /\[data-testid="permissions-selector-trigger"\]>span\{[^}]*display:inline-flex;align-items:center;line-height:1\.4;padding-block:2px/);
  assert.match(styleCss, /\[data-t~="2"\] \[data-testid="permissions-selector-trigger"\]>span\{[^}]*padding-block:0!important/);

  // 2. model-selector-panel bottom clipping fix
  assert.match(styleCss, /\[data-testid="model-selector-panel"\]\{[^}]*max-height:min\(36rem,calc\(100vh - 80px\)\)!important;overflow-y:auto!important;overflow-x:hidden!important/);

  // 3. #ag-prism-overlay-portal & Inline Diff menu z-index hierarchy
  assert.match(styleCss, /#ag-prism-overlay-portal\{[^}]*z-index:2147483510/);
  assert.match(inlineDiffSrc, /\$Dmenu\{position:fixed;z-index:2147483515;/);
  assert.match(inlineDiffSrc, /PORTAL_ID[\s\S]*?z-index:2147483510;/);

  // 4. Weather badge vertical centering & window close button border-radius
  assert.match(plusSrc, /\.opp-w-day\{[^}]*padding:0 6px;border-radius:99px/);
  assert.doesNotMatch(plusSrc, /\.opp-w-day\{[^}]*padding:0 6px 3px/);
  assert.match(plusSrc, /\[data-testid="window-control-close"\]\{[^}]*border-radius:8px!important/);

  // 5. REFINE_CSS excludes Glass 12 on wco, composer, userBubble, and sidebar sticky headers (dark & light)
  assert.match(plusSrc, /const RPG = `\$\{RP\}:not\(\[data-opp-glass12="1"\]\)`;/);
  assert.match(plusSrc, /const RPGL = `\$\{RPG\}\[data-ag-cs-theme="light"\]`;/);
  assert.match(plusSrc, /\$\{RPG\} \$\{RSB\} \$\{HDRS\}::before\{/);
  assert.match(plusSrc, /\$\{RPGL\} \$\{RSB\} \$\{HDRS\}::before\{/);
  assert.match(plusSrc, /\$\{RPG\} \[data-testid="user-message-bubble"\]\{/);
  assert.match(plusSrc, /\$\{RPGL\} \[data-testid="user-message-bubble"\]\{/);
  assert.match(plusSrc, /\$\{RPG\} \.surface-composer-card\{/);
  assert.match(plusSrc, /\$\{RPGL\} \.surface-composer-card\{/);
  assert.match(plusSrc, /\$\{RPG\} \[data-testid="custom-window-controls"\]\{background:transparent!important/);
  assert.match(plusSrc, /\$\{RP\} \[data-testid="custom-window-controls"\]\{top:var\(--prism-workspace-pad,0px\)!important/);

  // 6. Glass 12 topbar fallback selector for pane-titlebar-toolbar when title-menu-bar is absent (root attr flag, no root :has())
  assert.match(glassSrc, /\[data-opp-g12-tb="1"\] \[data-testid="pane-titlebar-toolbar"\]/);
});

test('classifyModelLabel matches standalone Gemini codenames, Glass 12 opacity avoids duplicate 跟随全局, and Hakimi guards redundant style writes + zero-rect hagemi fallback', async () => {
  const { doc } = createDomHarness();

  const composer = doc.createElement('div');
  composer.className = 'surface-composer';
  composer.rect = { left: 100, right: 900, top: 600, bottom: 700, width: 800, height: 100 };
  doc.body.appendChild(composer);

  // Zero-rect fixed #hagemi-pet-host simulating closed shadow DOM; exposes geometry only via getComputedStyle
  const hagemiHost = doc.createElement('div');
  hagemiHost.id = 'hagemi-pet-host';
  hagemiHost.rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  doc.body.appendChild(hagemiHost);

  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'model-selector-panel');
  const codenameItems = ['Neon Fast', 'Carbon Pro', 'Hydrogen 中', 'Argon Think', 'Helium Mini', 'Carbonated Other', 'Claude Opus 5.5'].map((t) => {
    const el = doc.createElement('div');
    el.setAttribute('data-testid', 'model-selector-item');
    el.textContent = t;
    panel.appendChild(el);
    return el;
  });
  doc.body.appendChild(panel);

  const origCreate = doc.createElement.bind(doc);
  let hakimiSetPropCount = 0;
  let hakimiLeftWrites = 0;
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    const origSetProp = el.style.setProperty.bind(el.style);
    el.style.setProperty = (k, v) => {
      if (el.id === 'opp-hakimi-stage' && k === '--opp-hakimi-shift-x') hakimiSetPropCount += 1;
      origSetProp(k, v);
    };
    let leftVal = '';
    Object.defineProperty(el.style, 'left', {
      configurable: true,
      get: () => leftVal,
      set: (v) => {
        if (el.id === 'opp-hakimi-stage') hakimiLeftWrites += 1;
        leftVal = v;
      },
    });
    return el;
  };

  let hgComputed = { display: 'block', visibility: 'visible', opacity: '1', position: 'fixed', width: '90px', height: '90px', left: '480px', top: '500px', right: 'auto', bottom: 'auto' };
  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: (el) => (el === hagemiHost ? hgComputed : { display: 'block', visibility: 'visible', opacity: '1' }),
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({ cfg: { hakimiPetMode: 'dynamic', showWeather: false, modelCategoryTabs: true, sidebarLiquidGlass: true } }),
      saveSetting: () => {},
    },
    __agPrismPlusCall: (payload) => {
      const p = JSON.parse(payload);
      queueMicrotask(() => {
        if (p.action === 'get-hakimi-outfit') {
          sandbox.__agPrismPlusResolve(p.id, {
            ok: true,
            outfit: 'dynamic',
            assets: { idle: 'data:image/webp;base64,IDLE', think: 'data:image/webp;base64,THINK', type: 'data:image/webp;base64,TYPE', done: 'data:image/webp;base64,DONE' },
          });
        }
      });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const glassSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  const clientSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  vm.runInNewContext(glassSrc, sandbox, { filename: 'glass-12-engine.js' });
  vm.runInNewContext(clientSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 40));

  // 1. Standalone codename classification
  const hiddenFlags = codenameItems.map((el) => el.getAttribute('data-opp-cat-hidden'));
  assert.deepEqual(hiddenFlags, [null, null, null, null, null, '1', '1']);

  // 2. Hakimi avoided zero-rect #hagemi-pet-host via getComputedStyle fixed geometry
  const stage = doc.getElementById('opp-hakimi-stage');
  assert.ok(stage);
  const shiftVal = parseInt(stage.style['--opp-hakimi-shift-x'], 10);
  assert.ok(shiftVal !== 0, `Expected non-zero shift from getComputedStyle fallback, got ${shiftVal}`);

  // 3. Redundant sync does NOT rewrite unchanged style properties
  const writesBefore = hakimiLeftWrites;
  const propsBefore = hakimiSetPropCount;
  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(hakimiLeftWrites, writesBefore, 'stage.style.left must not rewrite when unchanged');
  assert.equal(hakimiSetPropCount, propsBefore, '--opp-hakimi-shift-x must not rewrite when unchanged');

  // 4. Glass 12 Tab 3 opacity slider does NOT duplicate '跟随全局 跟随全局'
  sandbox.__agPrismPlus.openModal();
  const glassTab = doc.querySelectorAll('.opp-tab-btn').find((b) => b.textContent === '液态玻璃');
  assert.ok(glassTab);
  glassTab.click();
  const opacityRow = doc.querySelectorAll('.opp-glass-slider-row').find((r) => r.textContent.includes('不透明度') && !r.textContent.includes('全局不透明度'));
  assert.ok(opacityRow);
  const resetBtn = opacityRow.querySelector('.opp-mini-btn');
  assert.ok(resetBtn);
  assert.equal(resetBtn.textContent, '重置');
  assert.equal(resetBtn.hidden, true);
  assert.equal(resetBtn.disabled, true);
  assert.doesNotMatch(opacityRow.textContent, /跟随全局\s*跟随全局/);

  sandbox.__agPrismPlus.destroy();
});

test('orch-crystal-panel click fallback reads live DOM orchestrator state instead of stale initial closure', () => {
  const { doc } = createDomHarness();
  const panel = doc.createElement('div');
  panel.setAttribute('data-testid', 'model-selector-panel');
  const section = doc.createElement('div');
  section.className = 'ces-ag-section';
  const orchRow = doc.createElement('div');
  orchRow.setAttribute('data-testid', 'model-selector-orchestrator');
  orchRow.setAttribute('role', 'menuitem');
  orchRow.textContent = 'Orchestrator';
  const modelRow = doc.createElement('div');
  modelRow.setAttribute('data-testid', 'model-selector-model-item');
  modelRow.setAttribute('role', 'menuitem');
  modelRow.textContent = 'Gemini Pro';

  let orchClicks = 0;
  let modelClicks = 0;
  orchRow.click = () => { orchClicks += 1; };
  modelRow.click = () => { modelClicks += 1; };

  // Initially Orchestrator is selected
  orchRow.setAttribute('data-ces-model-selected', 'true');
  panel.appendChild(section);
  panel.appendChild(orchRow);
  panel.appendChild(modelRow);
  doc.body.appendChild(panel);

  const sandbox = {
    document: doc,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: true }),
    AntigravityCodexEffortSlider: { toggleOrchestrator: () => ({ ok: false }) },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const src = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'orch-crystal-panel.js'), 'utf8');
  assert.match(src, /curIsO = selRow \? isOrchRowLbl\(selRow\) : btn\.getAttribute\('aria-checked'\) === 'true';/);
  assert.doesNotMatch(src, /if \(!toggled\)\s*\{\s*const targetRow = isO\s*\?/);

  vm.runInNewContext(src, sandbox, { filename: 'orch-crystal-panel.js' });
  const factory = sandbox.__agOrchCrystalPanel.createOrchCrystalPanelController;
  const ctl = factory({
    crystalPrismCore: null,
    getCrystalPrismCore: () => null,
    isDestroyed: () => false,
    isZh: () => true,
    isDarkTheme: () => true,
    motionReduced: () => true,
    getMinFrameGapMs: () => 0,
    canMountRealCanvas: () => false,
    getLastPointerPos: () => null,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    getCfg: () => ({ effortSliderModule: 'on' }),
    readButtonLabelWithoutGlyph: (el) => el.textContent || '',
    stripTranslatedEffortSuffix: (s) => s,
    syncModelMenuAttrs: () => {},
    clearPanelRowGlyphs: () => {},
  });
  ctl.syncModelSelectorPanel();
  const btn = panel.querySelector('.dk-orch-btn');
  assert.ok(btn);

  // Externally switch selection to regular model row (initial closure was isO=true!)
  orchRow.removeAttribute('data-ces-model-selected');
  modelRow.setAttribute('data-ces-model-selected', 'true');
  btn.dispatchEvent({ type: 'click' });
  assert.equal(orchClicks, 1, 'Should click orchestrator row based on live DOM state');
  assert.equal(modelClicks, 0, 'Must not click model row using stale initial isO=true');

  // Now switch back to Orchestrator selected and click again
  modelRow.removeAttribute('data-ces-model-selected');
  orchRow.setAttribute('data-ces-model-selected', 'true');
  btn.dispatchEvent({ type: 'click' });
  assert.equal(modelClicks, 1, 'Should click model row when Orchestrator is currently active');
  ctl.teardownCrystalMount?.();
});

test('formatWeatherButton is idempotent on steady-state sync and model panel tabs/items are tightened', async () => {
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  const plusSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  assert.match(styleCss, /\[data-testid="model-selector-scroll-container"\]\{padding-bottom:6px!important\}/);
  assert.match(styleCss, /\[role="menuitem"\]:not\(\[data-testid="orchestrator-picker-row"\]\):not\(\[data-ces-orch-row="1"\]\)\{min-height:28px!important;padding:3px 9px!important/);
  assert.match(styleCss, /\[role="menuitem"\] span\{text-box:normal!important;text-box-trim:none!important\}/);
  assert.match(plusSrc, /\.\$\{MP_TABS_CLASS\}\{padding:4px 8px 4px;/);
  assert.match(plusSrc, /\.\$\{MP_TABS_CLASS\} \.opp-mp-tab\{[^}]*height:24px;/);

  const { doc } = createDomHarness();
  const tb = doc.createElement('div');
  tb.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(tb);

  let weatherAttrWrites = 0;
  let weatherTitleWrites = 0;
  let weatherTextWrites = 0;
  let weatherHiddenWrites = 0;
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    const origSetAttr = el.setAttribute.bind(el);
    el.setAttribute = (k, v) => {
      if (el.id === 'opp-weather-btn') weatherAttrWrites += 1;
      return origSetAttr(k, v);
    };
    let titleVal = '';
    Object.defineProperty(el, 'title', {
      configurable: true,
      get: () => titleVal,
      set: (v) => {
        if (el.id === 'opp-weather-btn') weatherTitleWrites += 1;
        titleVal = v;
      },
    });
    let hiddenVal = false;
    Object.defineProperty(el, 'hidden', {
      configurable: true,
      get: () => hiddenVal,
      set: (v) => {
        if (el.id === 'opp-weather-btn') weatherHiddenWrites += 1;
        hiddenVal = Boolean(v);
      },
    });
    let tcVal = '';
    Object.defineProperty(el, 'textContent', {
      configurable: true,
      get: () => tcVal,
      set: (v) => {
        if (el.id === 'opp-weather-btn') weatherTextWrites += 1;
        tcVal = String(v ?? '');
      },
    });
    return el;
  };

  const sandbox = {
    innerWidth: 1280,
    innerHeight: 800,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrism: {
      getState: () => ({ cfg: { showWeather: true, weatherCity: '西安', weatherDay: 'tomorrow', hakimiPetMode: 'off' } }),
      saveSetting: () => {},
    },
    __agPrismPlusCall: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const glassSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  vm.runInNewContext(glassSrc, sandbox, { filename: 'glass-12-engine.js' });
  vm.runInNewContext(plusSrc, sandbox, { filename: 'prism-plus-client.js' });
  await new Promise((r) => setTimeout(r, 20));

  const wBtn = doc.getElementById('opp-weather-btn');
  assert.ok(wBtn);
  assert.equal(wBtn.getAttribute('data-day'), 'tomorrow');
  const a0 = weatherAttrWrites;
  const t0 = weatherTitleWrites;
  const tx0 = weatherTextWrites;
  const h0 = weatherHiddenWrites;

  sandbox.__agPrismPlus.sync({});
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(weatherAttrWrites, a0, 'weather data-day must not rewrite on steady sync');
  assert.equal(weatherTitleWrites, t0, 'weather title must not rewrite on steady sync');
  assert.equal(weatherTextWrites, tx0, 'weather textContent must not rewrite on steady sync');
  assert.equal(weatherHiddenWrites, h0, 'weather hidden must not rewrite on steady sync');

  sandbox.__agPrismPlus.destroy();
});

test('UI regressions: model-selector-trigger disables text-box-trim and toggle-overview-panel blends with toolbar pill', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  const plusSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  assert.match(
    css,
    /\[data-testid="model-selector-trigger"\]>span:not\(\[data-testid="model-selector-icon"\]\):not\(\.ag-pp-mini-keycap\)\{[^}]*text-box:normal!important;text-box-trim:none!important;line-height:1\.35!important;padding-block:2px!important/
  );
  assert.match(css, /\[data-testid="model-selector-trigger"\] span\{text-box:normal!important;text-box-trim:none!important\}/);
  assert.match(
    plusSrc,
    /\[data-testid="pane-titlebar-toolbar"\] \[data-testid="toggle-overview-panel"\]\{background-color:transparent!important;[^}]*height:28px!important;width:28px!important/
  );
  assert.match(
    plusSrc,
    /\[data-testid="pane-titlebar-toolbar"\] \[data-testid="toggle-overview-panel"\]\[aria-pressed="true"\]\{background-color:rgba\(var\(--opp-acc\),\.12\)!important/
  );
});
