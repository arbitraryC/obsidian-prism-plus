import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const GEMINI_SRC = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'gemini-pet', 'pet-widget.js'), 'utf8');
const NEKO_SRC = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'neko-pet-client.js'), 'utf8');

function createFakeTimers() {
  let nextId = 1;
  let nowMs = 1_000_000;
  const timeouts = new Map();
  const intervals = new Map();

  return {
    get now() { return nowMs; },
    setTimeout(fn, ms = 0) {
      const id = nextId++;
      timeouts.set(id, { id, fn, delay: Number(ms) || 0, at: nowMs + (Number(ms) || 0), cleared: false });
      return id;
    },
    clearTimeout(id) {
      const rec = timeouts.get(id);
      if (rec) rec.cleared = true;
      timeouts.delete(id);
    },
    setInterval(fn, ms = 0) {
      const id = nextId++;
      intervals.set(id, { id, fn, every: Math.max(1, Number(ms) || 1), next: nowMs + Math.max(1, Number(ms) || 1) });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    advance(ms) {
      const target = nowMs + ms;
      let guard = 0;
      while (guard++ < 500) {
        let nextAt = Infinity;
        let kind = null;
        let item = null;
        for (const t of timeouts.values()) {
          if (t.at <= target && t.at < nextAt) { nextAt = t.at; kind = 't'; item = t; }
        }
        for (const iv of intervals.values()) {
          if (iv.next <= target && iv.next < nextAt) { nextAt = iv.next; kind = 'i'; item = iv; }
        }
        if (!item) break;
        nowMs = nextAt;
        if (kind === 't') {
          timeouts.delete(item.id);
          if (!item.cleared) item.fn();
        } else {
          item.next = nowMs + item.every;
          item.fn();
        }
      }
      nowMs = target;
    },
    pendingTimeouts() {
      return [...timeouts.values()];
    },
    pendingIntervals() {
      return [...intervals.values()];
    },
  };
}

function createClassList(el) {
  const getSet = () => new Set(String(el.attrs.get('class') || '').split(/\s+/).filter(Boolean));
  return {
    contains: (c) => getSet().has(c),
    add: (...cs) => {
      const s = getSet();
      for (const c of cs) if (c) s.add(c);
      el.attrs.set('class', [...s].join(' '));
    },
    remove: (...cs) => {
      const s = getSet();
      for (const c of cs) s.delete(c);
      el.attrs.set('class', [...s].join(' '));
    },
    toggle: (c, force) => {
      const on = force === undefined ? !getSet().has(c) : Boolean(force);
      if (on) el.classList.add(c);
      else el.classList.remove(c);
      return on;
    },
  };
}

function matchesSelectorPart(el, rawPart) {
  const s = rawPart.trim();
  if (!s) return false;
  if (s === '*') return true;
  if (s.startsWith('#')) {
    const id = s.slice(1).replace(/\\(.)/g, '$1');
    return el.id === id;
  }
  if (s.startsWith('.')) {
    return el.classList.contains(s.slice(1));
  }
  const attrPrefix = /^\[([^=^$*~\]]+)\^="([^"]*)"\]$/.exec(s);
  if (attrPrefix) {
    const v = el.getAttribute(attrPrefix[1]);
    return typeof v === 'string' && v.startsWith(attrPrefix[2]);
  }
  const attrExact = /^([a-z0-9_-]+)?\[([^=\]]+)(?:="([^"]*)")?\]$/i.exec(s);
  if (attrExact) {
    if (attrExact[1] && el.tagName !== attrExact[1].toUpperCase()) return false;
    const v = el.getAttribute(attrExact[2]);
    if (attrExact[3] === undefined) return v !== null;
    return v === attrExact[3];
  }
  return el.tagName === s.toUpperCase();
}

function createFakeDom(opts = {}) {
  const ops = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const observers = [];
  const queryCounts = { composer: 0, total: 0 };
  const styleCalls = { count: 0 };

  class FakeEl {
    constructor(tag) {
      this.tagName = String(tag || 'DIV').toUpperCase();
      this.nodeType = 1;
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.parentNode = null;
      this.style = {
        setProperty(k, v) { this[k] = String(v); },
        removeProperty(k) { delete this[k]; },
      };
      this.listeners = new Map();
      this.classList = createClassList(this);
      this._html = '';
      this._text = '';
      this.hidden = false;
      this.readyState = 0;
      this.videoWidth = 1280;
      this.videoHeight = 720;
      this.complete = false;
      this.offsetParent = {};
      this.src = '';
      this.currentSrc = '';
      this.rect = { left: 400, top: 600, right: 900, bottom: 700, width: 500, height: 100 };
    }

    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.attrs.set('class', String(v)); }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children.length = 0;
      this._text = String(v ?? '');
    }
    get innerHTML() { return this._html; }
    set innerHTML(v) {
      this._html = String(v ?? '');
      this.children.length = 0;
      if (this._html.includes('agp-slot')) {
        const stage = new FakeEl('div');
        stage.className = 'agp-stage';
        const shadow = new FakeEl('div');
        shadow.className = 'agp-shadow';
        const visual = new FakeEl('div');
        visual.className = 'agp-visual anim-idle';
        for (const i of [0, 1]) {
          const slot = new FakeEl('div');
          slot.className = i === 0 ? 'agp-slot is-front' : 'agp-slot';
          slot.setAttribute('data-slot', String(i));
          const img = new FakeEl('img');
          img.className = 'agp-media';
          const video = new FakeEl('video');
          video.className = 'agp-media';
          video._slotIdx = i;
          slot.appendChild(img);
          slot.appendChild(video);
          visual.appendChild(slot);
        }
        const fallback = new FakeEl('div');
        fallback.className = 'agp-fallback';
        visual.appendChild(fallback);
        stage.appendChild(shadow);
        stage.appendChild(visual);
        const fest = new FakeEl('div');
        fest.className = 'agp-fest-overlay';
        const work = new FakeEl('div');
        work.className = 'agp-work-overlay';
        stage.appendChild(fest);
        stage.appendChild(work);
        const bubble = new FakeEl('div');
        bubble.className = 'agp-bubble';
        const pill = new FakeEl('div');
        pill.className = 'agp-status-pill';
        this.appendChild(bubble);
        this.appendChild(pill);
        this.appendChild(stage);
      } else if (this._html.includes('agp-m-body')) {
        const head = new FakeEl('div');
        head.className = 'agp-m-head';
        const aff = new FakeEl('span');
        aff.className = 'agp-m-aff';
        const close = new FakeEl('button');
        close.className = 'agp-m-close';
        head.appendChild(aff);
        head.appendChild(close);
        const tabs = new FakeEl('div');
        tabs.className = 'agp-m-tabs';
        for (const tabName of ['random', 'actions', 'settings']) {
          const b = new FakeEl('button');
          b.className = 'agp-m-tab';
          b.dataset = { tab: tabName };
          tabs.appendChild(b);
        }
        const body = new FakeEl('div');
        body.className = 'agp-m-body';
        this.appendChild(head);
        this.appendChild(tabs);
        this.appendChild(body);
      }
    }

    setAttribute(k, v) { this.attrs.set(String(k), String(v)); }
    getAttribute(k) { return this.attrs.has(String(k)) ? this.attrs.get(String(k)) : null; }
    hasAttribute(k) { return this.attrs.has(String(k)); }
    removeAttribute(k) {
      if (this.tagName === 'VIDEO' && k === 'src') {
        ops.push(`video${this._slotIdx}:removeAttribute:src`);
        this.src = '';
        this.currentSrc = '';
      }
      this.attrs.delete(String(k));
    }

    appendChild(ch) {
      if (ch.parentElement) ch.parentElement.removeChild(ch);
      ch.parentElement = this;
      ch.parentNode = this;
      this.children.push(ch);
      return ch;
    }
    removeChild(ch) {
      const idx = this.children.indexOf(ch);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        ch.parentElement = null;
        ch.parentNode = null;
      }
      return ch;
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
    matches(sel) {
      return sel.split(',').some((part) => matchesSelectorPart(this, part));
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
      queryCounts.total += 1;
      if (typeof sel === 'string' && sel.includes('agent-input-box')) queryCounts.composer += 1;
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
    addEventListener(type, fn, opt) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push({ fn, once: Boolean(opt && opt.once) });
    }
    removeEventListener(type, fn) {
      const arr = this.listeners.get(type);
      if (!arr) return;
      const idx = arr.findIndex((x) => x.fn === fn);
      if (idx >= 0) arr.splice(idx, 1);
    }
    dispatchEvent(ev) {
      const arr = [...(this.listeners.get(ev.type) || [])];
      const keep = [];
      for (const entry of arr) {
        if (!entry.once) keep.push(entry);
      }
      this.listeners.set(ev.type, keep);
      for (const entry of arr) entry.fn(ev);
    }
    getBoundingClientRect() { return this.rect; }
    getClientRects() { return this.hidden ? [] : [this.rect]; }
    getContext() {
      return {
        setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {},
        beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
        arc() {}, ellipse() {}, setLineDash() {},
        createRadialGradient() { return { addColorStop() {} }; },
      };
    }
    pause() {
      if (this.tagName === 'VIDEO') ops.push(`video${this._slotIdx}:pause`);
    }
    load() {
      if (this.tagName === 'VIDEO') ops.push(`video${this._slotIdx}:load`);
    }
    play() {
      if (this.tagName === 'VIDEO') ops.push(`video${this._slotIdx}:play:${this.src}`);
      return Promise.resolve();
    }
  }

  const doc = {
    readyState: 'complete',
    hidden: false,
    title: 'Test - Antigravity',
    documentElement: null,
    head: null,
    body: null,
    createElement: (tag) => new FakeEl(tag),
    createElementNS: (_ns, tag) => new FakeEl(tag),
    getElementById: (id) => doc.documentElement.querySelector(`#${id}`),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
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
  };
  doc.documentElement = new FakeEl('html');
  doc.head = new FakeEl('head');
  doc.body = new FakeEl('body');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const composer = new FakeEl('div');
  composer.setAttribute('data-testid', 'agent-input-box');
  composer.rect = { left: 200, top: 620, right: 980, bottom: 720, width: 780, height: 100 };
  doc.body.appendChild(composer);

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      observers.push(this);
    }
    observe() {}
    disconnect() { this.disconnected = true; }
  }

  class FakeResizeObserver {
    observe() {}
    disconnect() {}
  }

  const timers = createFakeTimers();
  let blobSeq = 0;
  const createdUrls = [];
  const revokedUrls = [];
  const URL = {
    createObjectURL() {
      const u = `blob:test/${++blobSeq}`;
      createdUrls.push(u);
      return u;
    },
    revokeObjectURL(u) {
      revokedUrls.push(u);
      ops.push(`revoke:${u}`);
    },
  };

  let synthOscCount = 0;
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createOscillator() {
      synthOscCount += 1;
      return {
        type: 'sine',
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
      };
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
  }

  const storage = new Map(Object.entries(opts.storage || {}));
  const manifest = opts.manifest || { sprites: {}, webm: {}, sounds: {} };
  const fetchImpl = async (url) => {
    const s = String(url);
    if (s.endsWith('/api/suite/pet-assets')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, assets: manifest }) };
    }
    if (s.includes('/api/suite/pet-prefs')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, prefs: {} }) };
    }
    return { ok: true, status: 200, blob: async () => ({ size: 16, url: s }) };
  };

  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    location: { pathname: '/c/11111111-2222-3333-4444-555555555555', hash: '' },
    performance: { now: () => timers.now },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    getComputedStyle: (el) => {
      styleCalls.count += 1;
      return {
        display: el?.style?.display || 'block',
        visibility: el?.style?.visibility || 'visible',
        opacity: '1',
        filter: 'none',
        position: 'static',
        backgroundColor: 'rgb(250, 250, 250)',
        backdropFilter: 'none',
      };
    },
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
    requestAnimationFrame: (fn) => timers.setTimeout(() => fn(timers.now), 16),
    cancelAnimationFrame: (id) => timers.clearTimeout(id),
    setTimeout: timers.setTimeout.bind(timers),
    clearTimeout: timers.clearTimeout.bind(timers),
    setInterval: timers.setInterval.bind(timers),
    clearInterval: timers.clearInterval.bind(timers),
    MutationObserver: FakeMutationObserver,
    ResizeObserver: FakeResizeObserver,
    AudioContext: FakeAudioContext,
    URL,
    fetch: fetchImpl,
    queueMicrotask,
    __agyPetAssetBase: 'http://127.0.0.1:41234/api/suite/pet-assets',
    ...(opts.winOverrides || {}),
  };

  return {
    FakeEl,
    doc,
    win,
    composer,
    observers,
    timers,
    ops,
    queryCounts,
    styleCalls,
    createdUrls,
    revokedUrls,
    URL,
    getSynthOscCount: () => synthOscCount,
  };
}

function bootGeminiWidget(env) {
  const ctxObj = {
    window: env.win,
    document: env.doc,
    localStorage: env.win.localStorage,
    getComputedStyle: env.win.getComputedStyle,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    setInterval: env.win.setInterval,
    clearInterval: env.win.clearInterval,
    MutationObserver: env.win.MutationObserver,
    ResizeObserver: env.win.ResizeObserver,
    URL: env.URL,
    fetch: env.win.fetch,
    performance: env.win.performance,
    queueMicrotask: env.win.queueMicrotask,
    Date: class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [env.timers.now]));
      }
      static now() { return env.timers.now; }
    },
    Intl,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    JSON,
    Error,
    Promise,
    parseInt,
    parseFloat,
    console,
  };
  vm.runInNewContext(GEMINI_SRC, ctxObj, { filename: 'pet-widget.js' });
  return env.win.__agyGeminiPet;
}

const flushMicrotasks = async (n = 8) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

test('Gemini-chan blobCache enforces LRU cap MAX_BLOB_CACHE=24 and protects active video URL', async () => {
  const clipIds = [
    'idle', 'turn', 'click_happy', 'click_shy', 'click_tsundere', 'click_tickle',
    'click_wave', 'move_crab', 'move_step', 'move_run', 'work_think', 'work_tool',
    'fireworks', 'eat_token', 'work_result', 'work_wait', 'work_success', 'work_error',
    'bal_full', 'bal_jingling', 'bal_normal', 'bal_frown', 'bal_empty', 'bal_zero',
    'whisper_wipe', 'whisper_daydream', 'whisper_screen', 'act_hum', 'act_stretch', 'act_knock',
  ];
  const webm = {};
  for (const id of clipIds) webm[id] = `/api/suite/pet-assets/webm/${id}.webm`;

  const env = createFakeDom({ manifest: { sprites: {}, webm, sounds: {} } });
  const api = bootGeminiWidget(env);
  await flushMicrotasks(12);

  // Trigger idle first so slot 0 holds idle blob URL
  api.playAction('idle');
  await flushMicrotasks(10);
  const slotVideos = env.doc.querySelectorAll('video');
  const activeUrl = slotVideos.find((v) => v.src)?.src;
  assert.ok(activeUrl, 'expected active slot video to hold a blob URL');

  // Play many clips to exceed MAX_BLOB_CACHE=24
  for (const id of clipIds.slice(1)) {
    api.playAction(id);
    await flushMicrotasks(6);
    // Keep slot videos updated with readyState so swaps happen immediately
    for (const v of slotVideos) v.readyState = 2;
  }

  // Wait for eviction; the two videos bound to slots should never be revoked
  const boundUrls = new Set(slotVideos.flatMap((v) => [v.src, v.currentSrc]).filter(Boolean));
  for (const u of boundUrls) {
    assert.equal(env.revokedUrls.includes(u), false, `bound video URL ${u} must not be revoked`);
  }

  // Verify cache evicted older entries down to 24 alive entries (plus any bound overflow if >24)
  const aliveCount = env.createdUrls.length - env.revokedUrls.length;
  assert.ok(env.revokedUrls.length > 0, 'expected LRU eviction to revoke oldest blob URLs');
  assert.equal(aliveCount, 24, `expected alive blob URLs capped at 24, got ${aliveCount}`);

  env.win.__agyGeminiPetCleanup();
});

test('Gemini-chan cleanup pauses/clears videos before revoking blobs, cancels 210ms swap timer, guards synth & canplay mediaKey', async () => {
  const webm = {
    idle: '/api/suite/pet-assets/webm/idle.webm',
    click_happy: '/api/suite/pet-assets/webm/click_happy.webm',
    work_think: '/api/suite/pet-assets/webm/work_think.webm',
  };
  const env = createFakeDom({ manifest: { sprites: {}, webm, sounds: {} } });
  const api = bootGeminiWidget(env);
  await flushMicrotasks(12);

  const [v0, v1] = env.doc.querySelectorAll('video');
  v0.readyState = 2;
  v1.readyState = 2;

  // Put idle on slot 1, then click_happy on slot 0 to schedule the 210ms prevSlot pause timer
  api.playAction('idle');
  await flushMicrotasks(8);
  api.playAction('click_happy');
  await flushMicrotasks(8);

  // Trigger alert synth sound (schedules 110ms second tone)
  api.playAction('work_error');
  await flushMicrotasks(4);
  const oscBeforeCleanup = env.getSynthOscCount();

  // Clear ops log right before cleanup to assert exact ordering
  env.ops.length = 0;
  env.win.__agyGeminiPetCleanup();

  const firstRevokeIdx = env.ops.findIndex((x) => x.startsWith('revoke:'));
  assert.ok(firstRevokeIdx > 0, 'expected video teardown ops before first blob revoke');
  const beforeRevoke = env.ops.slice(0, firstRevokeIdx);
  assert.ok(beforeRevoke.includes('video0:pause'), 'video0 must be paused before revoke');
  assert.ok(beforeRevoke.includes('video0:removeAttribute:src'), 'video0 src must be removed before revoke');
  assert.ok(beforeRevoke.includes('video0:load'), 'video0 must call load() before revoke');
  assert.ok(beforeRevoke.includes('video1:pause'), 'video1 must be paused before revoke');
  assert.ok(beforeRevoke.includes('video1:removeAttribute:src'), 'video1 src must be removed before revoke');
  assert.ok(beforeRevoke.includes('video1:load'), 'video1 must call load() before revoke');

  // Advance timers beyond 210ms and 110ms: neither swap pause nor synth follow-up tone should fire
  env.ops.length = 0;
  env.timers.advance(1000);
  assert.equal(env.ops.filter((x) => x.endsWith(':pause')).length, 0, '210ms swap timer must be cleared on cleanup');
  assert.equal(env.getSynthOscCount(), oscBeforeCleanup, 'synth follow-up timeout must not fire after disposed');
});

test('Gemini-chan canplay handler ignores stale clip when mediaKey changed', async () => {
  const webm = {
    idle: '/api/suite/pet-assets/webm/idle.webm',
    click_happy: '/api/suite/pet-assets/webm/click_happy.webm',
    fireworks: '/api/suite/pet-assets/webm/fireworks.webm',
  };
  const env = createFakeDom({ manifest: { sprites: {}, webm, sounds: {} } });
  const api = bootGeminiWidget(env);
  await flushMicrotasks(12);

  const [v0, v1] = env.doc.querySelectorAll('video');
  v0.readyState = 0;
  v1.readyState = 0;

  // Request click_happy (attaches canplay to slot 1)
  api.playAction('click_happy');
  await flushMicrotasks(8);
  assert.ok((v1.listeners.get('canplay') || []).length >= 1, 'canplay listener expected on slot 1');

  // Switch active action to fireworks before click_happy canplay fires
  api.playAction('fireworks');
  await flushMicrotasks(8);

  // Fire stale canplay from slot 1 (click_happy)
  env.ops.length = 0;
  v1.dispatchEvent({ type: 'canplay' });
  await flushMicrotasks(4);

  const stalePlay = env.ops.find((x) => x.includes(':play:'));
  assert.equal(stalePlay, undefined, `stale canplay must not call play(), got: ${stalePlay}`);

  env.win.__agyGeminiPetCleanup();
});

test('Gemini-chan free mode + ready skips isFormalWorkspaceReady & findComposerTarget on periodic ticks', async () => {
  const env = createFakeDom({
    storage: {
      __agy_gemini_pet_v3__: JSON.stringify({ positionMode: 'free', rx: 0.4, ry: 0.4 }),
    },
  });
  bootGeminiWidget(env);
  await flushMicrotasks(8);

  // First periodic tick marks workspaceReady = true
  env.timers.advance(400);
  env.styleCalls.count = 0;
  env.queryCounts.composer = 0;

  // Next 10 periodic ticks (3.6s) in free mode must skip heavy layout/composer checks
  env.timers.advance(3600);
  assert.equal(env.styleCalls.count, 0, `expected 0 getComputedStyle calls in free+ready mode, got ${env.styleCalls.count}`);
  assert.equal(env.queryCounts.composer, 0, `expected 0 composer queries in free+ready mode, got ${env.queryCounts.composer}`);

  env.win.__agyGeminiPetCleanup();
});

test('Gemini-chan observer ignores cross-plugin noise selectors and clamps menu width + clarifies counts', async () => {
  assert.match(GEMINI_SRC, /max-width:\s*min\(260px,\s*calc\(100vw\s*-\s*24px\)\)/);
  assert.match(GEMINI_SRC, /const mw = Math\.min\(260,/);
  assert.match(GEMINI_SRC, /WebM 共 \$\{totalWebmCount\} 个/);
  assert.match(GEMINI_SRC, /randomEligibleCount/);
  // Existing uncommitted tweaks preserved
  assert.match(GEMINI_SRC, /now - lastLiveStateAt < 900/);
  assert.match(GEMINI_SRC, /\}, 500\);/);

  const env = createFakeDom();
  bootGeminiWidget(env);
  await flushMicrotasks(8);

  const mo = env.observers[0];
  assert.ok(mo, 'Gemini-chan MutationObserver must be registered');

  const noiseCases = [
    { attrs: { 'data-opp-owned': '1' } },
    { attrs: { id: 'opp-capsule-pop-123' } },
    { attrs: { id: 'opp-bookmarks-fab' } },
    { attrs: { id: 'opp-settings-backdrop' } },
    { attrs: { class: 'opp-neko-particle' } },
    { attrs: { id: 'opp-topbar-group' } },
    { attrs: { id: 'opp-hakimi-stage' } },
    { attrs: { id: 'opp-neko-pet-root' } },
    { attrs: { id: 'opp-capsule-strip' } },
    { attrs: { class: 'ag-cs-ripple-host' } },
    { attrs: { id: 'hagemi-pet-host' } },
  ];

  const baseTimers = env.timers.pendingTimeouts().length;
  for (const nc of noiseCases) {
    const el = env.doc.createElement('div');
    for (const [k, v] of Object.entries(nc.attrs)) el.setAttribute(k, v);
    env.doc.body.appendChild(el);
    mo.cb([{ target: el }]);
  }
  assert.equal(
    env.timers.pendingTimeouts().length,
    baseTimers,
    'noise-only mutations must not schedule Gemini-chan mutTimer'
  );

  // Real non-noise mutation schedules 500ms mutTimer
  const realEl = env.doc.createElement('div');
  env.doc.body.appendChild(realEl);
  mo.cb([{ target: realEl }]);
  assert.equal(
    env.timers.pendingTimeouts().some((t) => t.delay === 500),
    true,
    'non-noise mutation must schedule 500ms mutTimer'
  );

  env.win.__agyGeminiPetCleanup();
});

test('Neko isVisibleEl short-circuits before layout APIs and domMo ignores Gemini/plugin noise', () => {
  assert.match(NEKO_SRC, /\}, 300\);/);
  assert.match(NEKO_SRC, /\}, 1000\);/);

  const env = createFakeDom();
  let rectCalls = 0;
  let clientRectsCalls = 0;
  let styleCalls = 0;

  const hiddenStyleEls = [];
  let hiddenSet = new Set();
  env.win.getComputedStyle = (el) => {
    styleCalls += 1;
    if (hiddenSet.has(el)) hiddenStyleEls.push(el);
    return { display: 'block', visibility: 'visible' };
  };

  const makeHiddenView = (setup) => {
    const el = env.doc.createElement('div');
    el.setAttribute('data-testid', 'conversation-view');
    el.setAttribute('data-cascade-id', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    el.getBoundingClientRect = () => { rectCalls += 1; return el.rect; };
    el.getClientRects = () => { clientRectsCalls += 1; return [el.rect]; };
    setup(el);
    return el;
  };

  // Disconnected element (not appended to body)
  const disconnected = makeHiddenView(() => {});
  const hiddenProp = makeHiddenView((el) => { el.hidden = true; });
  const hiddenAttr = makeHiddenView((el) => { el.setAttribute('hidden', ''); });
  const ariaHidden = makeHiddenView((el) => { el.setAttribute('aria-hidden', 'true'); });
  const displayNone = makeHiddenView((el) => { el.style.display = 'none'; });
  const visHidden = makeHiddenView((el) => { el.style.visibility = 'hidden'; });

  env.doc.body.appendChild(hiddenProp);
  env.doc.body.appendChild(hiddenAttr);
  env.doc.body.appendChild(ariaHidden);
  env.doc.body.appendChild(displayNone);
  env.doc.body.appendChild(visHidden);
  hiddenSet = new Set([disconnected, hiddenProp, hiddenAttr, ariaHidden, displayNone, visHidden]);
  assert.equal(disconnected.isConnected, false);

  const ctx = {
    window: env.win,
    document: env.doc,
    localStorage: env.win.localStorage,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    setInterval: env.win.setInterval,
    clearInterval: env.win.clearInterval,
    MutationObserver: env.win.MutationObserver,
    fetch: env.win.fetch,
    Date, Math, Number, String, Boolean, Array, Object, Map, Set, RegExp, JSON, Error, Promise, parseInt, parseFloat, console,
    __OPP_NEKO_CFG__: { enabled: true },
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(NEKO_SRC, ctx, { filename: 'neko-pet-client.js' });

  // Trigger a periodic poll tick to invoke queryVisibleAll -> isVisibleEl on all hidden views
  rectCalls = 0;
  clientRectsCalls = 0;
  styleCalls = 0;
  hiddenStyleEls.length = 0;
  env.timers.advance(1000);

  assert.equal(rectCalls, 0, 'isVisibleEl must not call getBoundingClientRect on hidden elements');
  assert.equal(clientRectsCalls, 0, 'isVisibleEl must not call getClientRects on hidden elements');
  assert.equal(hiddenStyleEls.length, 0, 'isVisibleEl must not call getComputedStyle on hidden elements');

  const mo = env.observers[0];
  assert.ok(mo, 'Neko domMo MutationObserver must be registered');

  const nekoNoise = [
    { attrs: { id: 'agy-gemini-pet-particles' } },
    { attrs: { id: 'agy-gemini-pet-fx' } },
    { attrs: { id: 'agy-gemini-pet-menu' } },
    { attrs: { id: 'opp-capsule-pop-9' } },
    { attrs: { id: 'opp-bookmarks-fab' } },
    { attrs: { id: 'opp-neko-pet-root' } },
    { attrs: { 'data-opp-owned': '1' } },
    { attrs: { id: 'agy-gemini-pet-root' } },
    { attrs: { id: 'hagemi-pet-host' } },
    { attrs: { class: 'ag-cs-ripple-host' } },
    { attrs: { id: 'opp-capsule-strip' } },
  ];

  const baseTimers = env.timers.pendingTimeouts().length;
  for (const nc of nekoNoise) {
    const el = env.doc.createElement('div');
    for (const [k, v] of Object.entries(nc.attrs)) el.setAttribute(k, v);
    env.doc.body.appendChild(el);
    mo.cb([{ target: el }]);
  }
  assert.equal(
    env.timers.pendingTimeouts().length,
    baseTimers,
    'noise-only mutations must not schedule Neko 300ms throttle timer'
  );

  // Non-noise mutation schedules 300ms timer when not hidden
  const realEl = env.doc.createElement('div');
  env.doc.body.appendChild(realEl);
  mo.cb([{ target: realEl }]);
  assert.equal(
    env.timers.pendingTimeouts().some((t) => t.delay === 300),
    true,
    'non-noise mutation must schedule 300ms throttle timer'
  );

  // Also verify document.hidden skips periodic ticks for Neko
  const preHiddenRect = rectCalls;
  env.doc.hidden = true;
  env.timers.advance(1000);
  assert.equal(rectCalls, preHiddenRect);
  env.doc.hidden = false;

  // Cleanup
  env.win.__OPP_NEKO_PET__?.destroy?.();
});

test('long-conversation reflow guards: gemini-pet avoids offsetParent, neko skips message getClientRects, prism-plus caches observedComposerRect', () => {
  const plusSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'plus', 'prism-plus-client.js'), 'utf8');
  assert.match(GEMINI_SRC, /function isElLikelyVisible\(el\)/);
  assert.match(GEMINI_SRC, /now - lastLiveStateAt < 900/);
  const detectBody = GEMINI_SRC.slice(GEMINI_SRC.indexOf('function detectLiveWorkState('), GEMINI_SRC.indexOf('function syncLiveWorkState('));
  assert.doesNotMatch(detectBody, /\.offsetParent/);
  assert.match(detectBody, /Math\.max\(0, respBtns\.length - 12\)/);
  assert.match(GEMINI_SRC, /\[data-testid="model-selector-panel"\], \.ces-ag-section/);

  const nekoConvBody = NEKO_SRC.slice(NEKO_SRC.indexOf('function detectActiveConvId()'), NEKO_SRC.indexOf('function isThinkingNow()'));
  assert.doesNotMatch(nekoConvBody, /queryVisibleAll\('\[data-testid="user-input-step"\]'/);
  assert.doesNotMatch(nekoConvBody, /queryVisibleAll\('\[data-testid="planner-response-text"\]'/);
  assert.match(nekoConvBody, /cachedConvView/);
  assert.match(NEKO_SRC, /\[data-testid="model-selector-panel"\], \.ces-ag-section/);
  assert.match(NEKO_SRC, /\}, 1000\);/);

  assert.match(plusSrc, /let observedComposerRect = null;/);
  assert.match(plusSrc, /now - observedComposerRectAt < 1500/);
  assert.match(plusSrc, /\[data-testid="model-selector-panel"\],\.ces-ag-section/);

  const reviewBody = NEKO_SRC.slice(NEKO_SRC.indexOf('function detectDomPendingReview()'), NEKO_SRC.indexOf('function isGraceSuppressed('));
  assert.doesNotMatch(reviewBody, /findVisibleEl\(/);
  assert.doesNotMatch(reviewBody, /queryVisibleAll\(/);
  assert.match(reviewBody, /findLikelyVisibleEl\(/);
  assert.match(reviewBody, /isLikelyVisibleEl\(/);

  const bmSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'bookmarks', 'bookmarks-client.js'), 'utf8');
  assert.match(bmSrc, /if \(ui\.fabBadge\.textContent !== nextTxt\) ui\.fabBadge\.textContent = nextTxt;/);
  assert.match(bmSrc, /if \(ui\.fab\.classList\.contains\('opp-bm-fab-empty'\) !== isEmpty\)/);
  assert.match(bmSrc, /bmNoiseSel/);
});
