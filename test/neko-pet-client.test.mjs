import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const CLIENT_SRC = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'neko-pet-client.js'), 'utf8');
const SETTINGS_UI_SRC = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'neko-settings-ui.js'), 'utf8');

function createMiniDom() {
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
        setProperty: (k, v) => { this.style[k] = String(v); },
        removeProperty: (k) => { delete this.style[k]; },
      };
      this.listeners = new Map();
      this._text = '';
      this.hidden = false;
      this.disabled = false;
      this.value = '';
      this.type = '';
      this.title = '';
      this.accept = '';
      this.files = [];
      this.maxLength = 120;
      this.placeholder = '';
      this.rect = { left: 1168, right: 1280, top: 688, bottom: 800, width: 112, height: 112 };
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
        toggle: (c, force) => {
          const on = force === undefined ? !this.classList.contains(c) : Boolean(force);
          if (on) this.classList.add(c);
          else this.classList.remove(c);
          return on;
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
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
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
      const event = { ...ev, target: ev.target || this };
      event.preventDefault = ev.preventDefault || (() => { event.defaultPrevented = true; });
      event.stopPropagation = ev.stopPropagation || (() => { event.propagationStopped = true; });
      const arr = this.listeners.get(event.type) || [];
      for (const fn of [...arr]) fn(event);
      return event;
    }
    click() {
      const ev = this.dispatchEvent({ type: 'click', clientX: 1200, clientY: 720 });
      if (!ev.propagationStopped) {
        this.ownerDocument.dispatchEvent({ type: 'click', target: this });
      }
      return ev;
    }
    getBoundingClientRect() { return this.rect; }
    getClientRects() { return this.hidden ? [] : [this.rect]; }

    matches(sel) {
      return sel.split(',').some((part) => {
        const s = part.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        if (s.startsWith('.')) return this.classList.contains(s.slice(1));
        const attrMatch = /^([a-z0-9_-]+)?\[([^=\]]+)(?:="([^"]*)")?\]$/i.exec(s);
        if (attrMatch) {
          if (attrMatch[1] && this.tagName !== attrMatch[1].toUpperCase()) return false;
          const val = this.getAttribute(attrMatch[2]);
          if (attrMatch[3] === undefined) return val !== null;
          return val === attrMatch[3];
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

  const docListeners = new Map();
  const doc = {
    readyState: 'complete',
    title: 'obsidian-prism-plus - Antigravity',
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = docListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent(ev) {
      const arr = docListeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
    },
    createElement(tag) { return new MiniElement(tag, doc); },
    createElementNS(_ns, tag) { return new MiniElement(tag, doc); },
    getElementById(id) { return doc.documentElement.querySelector(`#${id}`); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
  };
  doc.documentElement = new MiniElement('html', doc);
  doc.head = new MiniElement('head', doc);
  doc.body = new MiniElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const winListeners = new Map();
  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555', hash: '' },
    performance: { now: () => Date.now() },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  };

  return { doc, win, docListeners, winListeners };
}

function createSandbox(win, doc) {
  const ctx = {
    window: win,
    globalThis: win,
    document: doc,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    Promise,
    Uint8Array,
    encodeURIComponent,
    console,
  };
  vm.createContext(ctx);
  return ctx;
}

const flushMicrotasks = () => new Promise((r) => setTimeout(r, 25));

test('neko-pet-client mounts cleanly, handles 3-step left click, review alert trigger/confirm, right-click tab jump, syncPrefs, and destroy', async () => {
  const { doc, win, docListeners } = createMiniDom();
  const bridgeCalls = [];
  const openedTabs = [];

  win.__agPrismNekoPetDisableAutoBoot = true;
  win.__agPrismPlus = {
    openSettingsTab(tab) {
      openedTabs.push(tab);
    },
  };
  win.__agPrismPlusBridge = {
    async call(payload) {
      bridgeCalls.push(payload);
      if (payload.action === 'neko-get-boot') {
        return {
          ok: true,
          prefs: {
            enabled: true,
            skin: 'purple',
            size: 112,
            bubbleScale: 1,
            opacity: 1,
            soundEnabled: true,
            soundSet: 'boing',
            volume: 0.78,
            patCount: 5,
            customDialogues: ['自定义语录 5h={quota_5h}% ctx={ctx_pct}% tok={tokens}'],
            customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
          },
          skins: {
            purple: { idle: 'data:image/webp;base64,P1', eat: 'data:image/webp;base64,P2', grin: 'data:image/webp;base64,P3', xd: 'data:image/webp;base64,P4', wait: 'data:image/webp;base64,P5' },
            heterochromia: { idle: 'data:image/webp;base64,H1', eat: 'data:image/webp;base64,H2', grin: 'data:image/webp;base64,H3', xd: 'data:image/webp;base64,H4', wait: 'data:image/webp;base64,H5' },
          },
          activeFrames: { idle: 'data:image/webp;base64,P1', eat: 'data:image/webp;base64,P2', grin: 'data:image/webp;base64,P3', xd: 'data:image/webp;base64,P4', wait: 'data:image/webp;base64,P5' },
          sounds: {},
        };
      }
      if (payload.action === 'neko-get-state') {
        return {
          ok: true,
          conv: {
            id: '11111111-2222-3333-4444-555555555555',
            title: '测试会话',
            projectName: 'obsidian-prism-plus',
            modelLabel: 'Gemini 3.1 Pro',
            isThinking: false,
            contextTokens: 32000,
            contextMaxTokens: 200000,
            contextPct: 16,
            totalTokens: 54000,
          },
          quota: {
            groups: [
              {
                key: 'gemini',
                label: 'Gemini Models',
                buckets: [
                  { windowKind: '5h', windowLabel: '5-hour', remainingPct: 84, usedPct: 16 },
                  { windowKind: 'weekly', windowLabel: 'Weekly', remainingPct: 91, usedPct: 9 },
                ],
              },
            ],
          },
          waitingProjects: [],
        };
      }
      if (payload.action === 'neko-save-prefs') {
        return { ok: true, prefs: { ...payload.patch } };
      }
      return { ok: true };
    },
  };

  const sandbox = createSandbox(win, doc);
  vm.runInContext(CLIENT_SRC, sandbox);

  assert.equal(typeof win.__agPrismNekoPetFactory, 'function');
  assert.equal(win.__agPrismNekoPet, undefined, 'must not auto-boot when DisableAutoBoot is set');

  const pet = win.__agPrismNekoPetFactory({ nekoPetEnabled: true }, { win, doc });
  await flushMicrotasks();

  const root = doc.getElementById('opp-neko-pet-root');
  const styleEl = doc.getElementById('opp-neko-pet-style');
  assert.ok(root, 'root element mounted');
  assert.ok(styleEl, 'style element mounted');
  assert.equal(root.getAttribute('data-opp-owned'), '1');
  assert.equal(styleEl.getAttribute('data-opp-owned'), '1');
  assert.ok(styleEl.textContent.includes('z-index:9930'), 'z-index strictly set to 9930 below menus/modals');
  assert.equal(doc.getElementById('gemini-neko-stats-bar'), null, 'no legacy stats bar');
  assert.equal(root.querySelectorAll('.opp-neko-frame').length, 5, 'renders 5 frame images');
  assert.equal(root.querySelector('.opp-neko-frame').getAttribute('src'), 'data:image/webp;base64,P1');

  // Step 1: Left-click avatar -> xd pose + Stage 1 quota/context bubble
  const avatarBtn = root.querySelector('.opp-neko-avatar-btn');
  avatarBtn.click();
  await flushMicrotasks();
  assert.equal(pet.getState().pose, 'xd');
  assert.equal(pet.getState().bubbleStage, 1);
  assert.ok(root.classList.contains('is-bubble-open'));
  const hit = root.querySelector('.opp-neko-thought-hit');
  assert.ok(hit.textContent.includes('84%'), 'Stage 1 displays 5h remaining quota');
  assert.ok(hit.textContent.includes('周剩 91%'), 'Stage 1 displays weekly quota');
  assert.ok(hit.textContent.includes('16%'), 'Stage 1 displays context pct');

  // Step 2: Left-click bubble -> Stage 2 dialogue with variable interpolation
  hit.click();
  assert.equal(pet.getState().bubbleStage, 2);
  const stage2Text = hit.textContent;
  assert.ok(stage2Text.length > 0 && !stage2Text.includes('{quota_5h}'), 'interpolates template variables');

  // Step 3: Left-click bubble again -> closes bubble
  hit.click();
  assert.equal(pet.getState().bubbleStage, 0);
  assert.equal(root.classList.contains('is-bubble-open'), false);

  // Right-click avatar -> prevents default & opens Obsidian+ 'nekoPet' tab
  const ctxEv = avatarBtn.dispatchEvent({ type: 'contextmenu' });
  assert.equal(ctxEv.defaultPrevented, true);
  assert.deepEqual(openedTabs, ['nekoPet']);

  // Review / permission alert trigger via DOM probe + confirm clear with 2.5s grace
  const permCard = doc.createElement('div');
  permCard.setAttribute('data-testid', 'inline-permission-card');
  const allowBtn = doc.createElement('button');
  allowBtn.setAttribute('data-testid', 'inline-permission-allow');
  allowBtn.textContent = 'Allow';
  permCard.appendChild(allowBtn);
  doc.body.appendChild(permCard);

  // Clear poke window to verify wait pose immediately
  pet.syncPrefs({ reviewAlertEnabled: true });
  // Trigger review detection explicitly via refreshNow after waiting out or checking stage 4
  pet.refreshNow();
  assert.equal(pet.getState().bubbleStage, 4, 'opens stage 4 review alert bubble');
  assert.ok(root.classList.contains('is-review-alert'), 'adds amber border review-alert class');
  assert.ok(root.classList.contains('is-bubble-passthrough'), 'stage 4 bubble is pointer-events passthrough');
  assert.ok(hit.textContent.includes('obsidian-prism-plus'), 'names project in review bubble');

  // Clicking confirm control immediately clears alert & enters 2.5s grace period
  allowBtn.click();
  assert.equal(pet.getState().activeReview, null, 'review cleared immediately on confirm click');
  assert.equal(pet.getState().bubbleStage, 0, 'stage 4 bubble closed on confirm');
  assert.equal(root.classList.contains('is-review-alert'), false);
  // Even though permCard is still in DOM, grace period suppresses re-trigger
  pet.refreshNow();
  assert.equal(pet.getState().activeReview, null, 'suppressed during 2.5s grace period');

  // syncPrefs updates skin, size, bubbleScale, opacity in real time
  pet.syncPrefs({ skin: 'heterochromia', size: 140, bubbleScale: 1.25, opacity: 0.8 });
  assert.equal(root.style['--opp-neko-size'], '140px');
  assert.equal(root.style['--opp-neko-bubble-scale'], '1.25');
  assert.equal(root.style.opacity, '0.8');
  assert.equal(root.querySelector('.opp-neko-frame').getAttribute('src'), 'data:image/webp;base64,H1');

  // destroy() removes root, style, particles, global ref, and listeners cleanly
  pet.destroy();
  assert.equal(pet.getState().destroyed, true);
  assert.equal(doc.getElementById('opp-neko-pet-root'), null);
  assert.equal(doc.getElementById('opp-neko-pet-style'), null);
  assert.equal(win.__agPrismNekoPet, undefined);
  assert.equal((docListeners.get('click') || []).length, 0);
});

test('neko-settings-ui renders all 5 .opp-sec sections and wires live callbacks', async () => {
  const { doc, win } = createMiniDom();
  const sandbox = createSandbox(win, doc);
  vm.runInContext(SETTINGS_UI_SRC, sandbox);

  assert.equal(typeof win.__agPrismNekoSettingsUi?.render, 'function');

  const container = doc.createElement('div');
  doc.body.appendChild(container);

  const bridgeLog = [];
  const patchedSettings = [];
  const petCalls = [];
  const toasts = [];

  const mockPet = {
    getState: () => ({
      prefs: {
        enabled: true,
        skin: 'purple',
        size: 112,
        bubbleScale: 1,
        opacity: 1,
        soundEnabled: true,
        soundSet: 'boing',
        volume: 0.78,
        patCount: 12,
        customDialogues: ['已有语录喵'],
        customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
      },
    }),
    sync(c) { petCalls.push(['sync', c]); },
    syncPrefs(p) { petCalls.push(['syncPrefs', p]); },
    reloadBoot() { petCalls.push(['reloadBoot']); return Promise.resolve({ ok: true }); },
    previewBubble(k) { petCalls.push(['previewBubble', k]); },
    testSound(k) { petCalls.push(['testSound', k]); },
    resetPosition() { petCalls.push(['resetPosition']); return Promise.resolve(); },
  };

  const handle = win.__agPrismNekoSettingsUi.render(container, {
    doc,
    win,
    cfg: { nekoPetEnabled: true },
    callBridge: async (payload) => {
      bridgeLog.push(payload);
      if (payload.action === 'neko-get-boot') {
        return {
          ok: true,
          prefs: mockPet.getState().prefs,
          skins: {
            purple: { idle: 'data:image/webp;base64,P1' },
            heterochromia: { idle: 'data:image/webp;base64,H1' },
          },
          activeFrames: { idle: 'data:image/webp;base64,P1' },
          sounds: {},
        };
      }
      if (payload.action === 'neko-save-prefs') {
        return { ok: true, prefs: { ...mockPet.getState().prefs, ...payload.patch } };
      }
      if (payload.action === 'neko-reset-frames') {
        return { ok: true, prefs: { customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' } }, activeFrames: {} };
      }
      return { ok: true };
    },
    patchSetting: (k, v) => patchedSettings.push([k, v]),
    getNekoPet: () => mockPet,
    showToast: (msg) => toasts.push(msg),
  });

  await flushMicrotasks();

  // Verify 5 .opp-sec sections
  const secs = container.querySelectorAll('.opp-sec');
  assert.equal(secs.length, 5, 'renders exactly 5 .opp-sec sections');
  assert.deepEqual(
    secs.map((s) => s.getAttribute('data-neko-sec')),
    ['general', 'bubbles', 'sound', 'dialogues', 'frames']
  );

  // Verify patCount badge
  const badge = container.querySelector('[data-neko-pat-badge="1"]');
  assert.ok(badge && badge.textContent.includes('12'));

  // Toggle master switch off -> calls patchSetting('nekoPetEnabled', false)
  const disableBtn = container.querySelector('[data-neko-opt="enabled:false"]');
  disableBtn.click();
  await flushMicrotasks();
  assert.deepEqual(patchedSettings[0], ['nekoPetEnabled', false]);

  // Switch skin -> persists neko-save-prefs with skin:'heterochromia' & syncs pet
  const heteroCard = container.querySelector('[data-neko-skin="heterochromia"]');
  heteroCard.click();
  await flushMicrotasks();
  assert.ok(bridgeLog.some((x) => x.action === 'neko-save-prefs' && x.patch.skin === 'heterochromia'));
  assert.ok(petCalls.some(([m, arg]) => m === 'syncPrefs' && arg.skin === 'heterochromia'));

  // Preview bubble buttons call pet.previewBubble
  container.querySelector('[data-neko-preview="quota"]').click();
  container.querySelector('[data-neko-preview="dialogue"]').click();
  container.querySelector('[data-neko-preview="review"]').click();
  assert.deepEqual(
    petCalls.filter(([m]) => m === 'previewBubble').map(([, k]) => k),
    ['quota', 'dialogue', 'review']
  );

  // Test sound & reset position
  container.querySelector('[data-neko-action="test-sound"]').click();
  container.querySelector('[data-neko-action="reset-pos"]').click();
  assert.ok(petCalls.some(([m]) => m === 'testSound'));
  assert.ok(petCalls.some(([m]) => m === 'resetPosition'));

  // Add & delete custom dialogue
  const dlgInput = container.querySelector('[data-neko-dialogue-input="1"]');
  dlgInput.value = '新语录 {quota_5h}%';
  container.querySelector('[data-neko-action="add-dialogue"]').click();
  await flushMicrotasks();
  assert.ok(bridgeLog.some((x) => x.action === 'neko-save-prefs' && Array.isArray(x.patch.customDialogues) && x.patch.customDialogues.includes('新语录 {quota_5h}%')));

  // Verify 5 frame cards & reset all frames call
  assert.equal(container.querySelectorAll('[data-neko-frame-card]').length, 5);
  container.querySelector('[data-neko-action="reset-all-frames"]').click();
  await flushMicrotasks();
  assert.ok(bridgeLog.some((x) => x.action === 'neko-reset-frames' && x.frameKey === ''));

  handle.destroy();
});

test('builders-neko-pet compiles Ch26 expression well within 128 KB budget and honors nekoPetEnabled', () => {
  const {
    NEKO_PET_REMOVE_EXPRESSION,
    createNekoPetChannelBuilder,
  } = require(path.join(ROOT_DIR, 'src', 'channels', 'builders-neko-pet.cjs'));

  const builder = createNekoPetChannelBuilder({
    rootDir: ROOT_DIR,
    readConfig: () => ({ nekoPetEnabled: true }),
    bundleCache: null,
  });

  assert.equal(builder.shouldEnableNekoPet({ nekoPetEnabled: true }), true);
  assert.equal(builder.shouldEnableNekoPet({}), true);
  assert.equal(builder.shouldEnableNekoPet({ nekoPetEnabled: false }), false);

  const exprOn = builder.buildNekoPetExpression({ nekoPetEnabled: true }, { noDiskCache: true });
  const bytes = Buffer.byteLength(exprOn, 'utf8');
  assert.ok(bytes > 2000 && bytes < 128 * 1024, `compiled bundle ${bytes} B must be < 128 KB`);
  assert.ok(exprOn.includes('__agPrismNekoPetFactory'));
  assert.ok(exprOn.includes('__agPrismNekoPetDisableAutoBoot'));

  const exprOff = builder.buildNekoPetExpression({ nekoPetEnabled: false }, { noDiskCache: true });
  assert.equal(exprOff, '');
  assert.doesNotThrow(() => new Function(NEKO_PET_REMOVE_EXPRESSION));
});
