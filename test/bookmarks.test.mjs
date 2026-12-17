import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  BookmarksService,
  createBookmarksService,
  BOOKMARK_COLORS,
  BOOKMARKS_FILENAME,
} from '../src/bookmarks/bookmarks-service.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const CLIENT_SRC = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'bookmarks', 'bookmarks-client.js'), 'utf8');
const {
  BOOKMARKS_REMOVE_EXPRESSION,
  createBookmarksChannelBuilder,
} = require('../src/channels/builders-bookmarks.cjs');

function makeTempDir(prefix = 'opp-bookmarks-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createMiniDom(initialPath = '/c/conv-alpha-001') {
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
      this.value = '';
      this.scrollTop = 0;
      this.scrollHeight = 1200;
      this.clientHeight = 600;
      this.rect = { left: 100, right: 500, top: 200, bottom: 260, width: 400, height: 60 };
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
    get firstElementChild() { return this.children[0] || null; }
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
      const event = {
        ...ev,
        target: ev.target || this,
        currentTarget: this,
        defaultPrevented: false,
        propagationStopped: false,
      };
      event.preventDefault = ev.preventDefault || (() => { event.defaultPrevented = true; });
      event.stopPropagation = ev.stopPropagation || (() => { event.propagationStopped = true; });
      const arr = this.listeners.get(event.type) || [];
      for (const fn of [...arr]) fn(event);
      return event;
    }
    click() {
      return this.dispatchEvent({ type: 'click' });
    }
    focus() { this.ownerDocument.activeElement = this; }
    getBoundingClientRect() { return this.rect; }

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
    title: 'Design Discussion - Antigravity',
    activeElement: null,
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
      const event = {
        ...ev,
        defaultPrevented: false,
        preventDefault() { event.defaultPrevented = true; },
        stopPropagation() {},
      };
      const arr = docListeners.get(event.type) || [];
      for (const fn of [...arr]) fn(event);
      return event;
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

  let rafSeq = 0;
  const rafCallbacks = new Map();
  const clipboardWrites = [];
  const winListeners = new Map();
  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    location: { pathname: initialPath, href: `http://localhost${initialPath}` },
    navigator: {
      language: 'zh-CN',
      clipboard: {
        writeText: async (txt) => { clipboardWrites.push(String(txt)); },
      },
    },
    history: {
      pushed: [],
      pushState(_st, _t, url) {
        this.pushed.push(url);
        win.location.pathname = url;
        win.location.href = `http://localhost${url}`;
      },
    },
    requestAnimationFrame(cb) {
      const id = ++rafSeq;
      rafCallbacks.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafCallbacks.delete(id);
    },
    flushRaf() {
      const entries = [...rafCallbacks.entries()];
      rafCallbacks.clear();
      for (const [, cb] of entries) cb();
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
    dispatchEvent(ev) {
      const arr = winListeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
    },
    getSelection: () => null,
    setTimeout,
    clearTimeout,
  };

  return { doc, win, docListeners, winListeners, clipboardWrites, rafCallbacks };
}

function loadClientFactory(win, doc) {
  const sandbox = {
    window: win,
    globalThis: null,
    document: doc,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Object,
    Array,
    Map,
    Set,
    Promise,
    JSON,
    String,
    Number,
    Boolean,
    RegExp,
    encodeURIComponent,
    decodeURIComponent,
  };
  sandbox.globalThis = sandbox;
  win.__agPrismBookmarksDisableAutoBoot = true;
  sandbox.__agPrismBookmarksDisableAutoBoot = true;
  vm.runInNewContext(CLIENT_SRC, sandbox, { filename: 'bookmarks-client.js' });
  assert.equal(typeof win.__agPrismBookmarksFactory, 'function');
  assert.equal(win.__agPrismBookmarks, undefined, 'DisableAutoBoot must suppress automatic mount');
  return win.__agPrismBookmarksFactory;
}

/* ==================== 1. BookmarksService Tests ==================== */

test('BookmarksService: CRUD, deduplication, persistence, stats & export (Markdown/JSON)', () => {
  const dir = makeTempDir();
  try {
    let clock = 1700000000000;
    const svc = createBookmarksService({ rootDir: dir, now: () => (clock += 1000) });
    assert.ok(svc instanceof BookmarksService);
    assert.equal(svc.getStorePath(), path.join(dir, BOOKMARKS_FILENAME));

    // Create message bookmark
    const r1 = svc.upsert({
      convId: 'conv-101',
      kind: 'message',
      title: 'Architecture Decision',
      excerpt: 'Use Zero-ASAR independent channel Ch27 for bookmarks.',
      tagColor: 'blue',
      note: 'Core spec confirmed',
      anchor: { role: 'assistant', stepIndex: 12, turnIndex: 3, domIndex: 2, convTitle: 'Ch27 Plan' },
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.created, true);
    assert.equal(r1.bookmark.tagColor, 'blue');
    assert.equal(r1.bookmark.anchor.stepIndex, 12);
    assert.ok(fs.existsSync(svc.getStorePath()));

    // Upsert with same anchor deduplicates instead of creating duplicate
    const r1Dup = svc.upsert({
      convId: 'conv-101',
      kind: 'message',
      title: 'Architecture Decision (Updated)',
      excerpt: 'Use Zero-ASAR independent channel Ch27 for bookmarks.',
      tagColor: 'violet',
      note: 'Revised note',
      anchor: { role: 'assistant', stepIndex: 12, turnIndex: 3, domIndex: 9 },
    });
    assert.equal(r1Dup.ok, true);
    assert.equal(r1Dup.created, false);
    assert.equal(r1Dup.bookmark.id, r1.bookmark.id);
    assert.equal(r1Dup.bookmark.tagColor, 'violet');
    assert.equal(r1Dup.bookmark.createdAt, r1.bookmark.createdAt);

    // Create artifact & selection bookmarks in another conversation
    const r2 = svc.upsert({
      convId: 'conv-202',
      kind: 'artifact',
      title: 'PLUGIN_HANDBOOK.md',
      excerpt: 'Zero-ASAR rules',
      tagColor: 'emerald',
      anchor: { role: 'artifact', uri: 'file:///f:/plugin/PLUGIN_HANDBOOK.md', scrollTop: 320 },
    });
    assert.equal(r2.ok, true);

    const r3 = svc.upsert({
      convId: 'conv-101',
      kind: 'selection',
      title: 'Scroll lock rule',
      excerpt: '2.8s anti-drift lock',
      tagColor: 'rose',
      anchor: { role: 'assistant', stepIndex: 15, quoteText: '2.8s anti-drift lock' },
    });
    assert.equal(r3.ok, true);

    // Fresh instance reloads persisted JSON from disk
    const svc2 = new BookmarksService(dir);
    const allList = svc2.list({});
    assert.equal(allList.ok, true);
    assert.equal(allList.total, 3);

    const filteredColor = svc2.list({ tagColor: 'emerald' });
    assert.equal(filteredColor.total, 1);
    assert.equal(filteredColor.bookmarks[0].id, r2.bookmark.id);

    const filteredQuery = svc2.list({ convId: 'conv-101', query: 'anti-drift' });
    assert.equal(filteredQuery.total, 1);
    assert.equal(filteredQuery.bookmarks[0].id, r3.bookmark.id);

    // Stats
    const stats = svc2.getStats({ convId: 'conv-101' });
    assert.equal(stats.ok, true);
    assert.equal(stats.total, 3);
    assert.equal(stats.currentConvCount, 2);
    assert.equal(stats.conversationCount, 2);
    assert.equal(stats.byColor.violet, 1);
    assert.equal(stats.byColor.emerald, 1);
    assert.equal(stats.byColor.rose, 1);
    assert.equal(stats.byKind.selection, 1);

    // Export Markdown & JSON via handleRpc
    const mdExp = svc2.handleRpc('export', { format: 'markdown', convId: 'conv-101' });
    assert.equal(mdExp.ok, true);
    assert.equal(mdExp.count, 2);
    assert.match(mdExp.content, /# Obsidian Prism Plus Bookmarks/);
    assert.match(mdExp.content, /Architecture Decision \(Updated\)/);
    assert.match(mdExp.content, /2\.8s anti-drift lock/);

    const jsonExp = svc2.handleRpc('export', { format: 'json' });
    assert.equal(jsonExp.ok, true);
    const parsedExp = JSON.parse(jsonExp.content);
    assert.equal(parsedExp.count, 3);
    assert.equal(parsedExp.bookmarks.length, 3);

    // Delete single bookmark
    const del = svc2.handleRpc('delete', { id: r3.bookmark.id });
    assert.equal(del.ok, true);
    assert.equal(del.deleted, true);
    assert.equal(del.total, 2);

    // Clear conversation
    const cleared = svc2.handleRpc('clear-conv', { convId: 'conv-101' });
    assert.equal(cleared.ok, true);
    assert.equal(cleared.removedCount, 1);
    assert.equal(cleared.total, 1);

    // Unknown RPC action rejected cleanly
    const unk = svc2.handleRpc('drop-tables', {});
    assert.equal(unk.ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('BookmarksService: strict validation, 5-color whitelist, max cap & prototype pollution guard', () => {
  const dir = makeTempDir();
  try {
    const svc = createBookmarksService({ rootDir: dir, maxBookmarks: 2 });

    // All 5 whitelisted colors are accepted
    assert.deepEqual([...BOOKMARK_COLORS], ['blue', 'amber', 'emerald', 'rose', 'violet']);

    // Invalid tagColor rejected
    const badColor = svc.upsert({ convId: 'conv-1', title: 'Bad color', tagColor: 'neon-pink' });
    assert.equal(badColor.ok, false);
    assert.equal(badColor.error, 'invalid_tag_color');

    // Invalid convId rejected
    const badConv = svc.upsert({ convId: '../etc/passwd', title: 'Traversal' });
    assert.equal(badConv.ok, false);
    assert.equal(badConv.error, 'invalid_conv_id');

    // Invalid kind rejected
    const badKind = svc.upsert({ convId: 'conv-1', kind: 'script', title: 'Bad kind' });
    assert.equal(badKind.ok, false);
    assert.equal(badKind.error, 'invalid_kind');

    // Oversized fields rejected
    const tooLongNote = svc.upsert({ convId: 'conv-1', title: 'ok', note: 'x'.repeat(3000) });
    assert.equal(tooLongNote.ok, false);
    assert.equal(tooLongNote.error, 'note_too_long');

    // Prototype pollution payloads rejected
    const protoPayload = JSON.parse('{"convId":"conv-1","title":"safe","__proto__":{"polluted":true}}');
    const protoRes = svc.upsert(protoPayload);
    assert.equal(protoRes.ok, false);
    assert.equal(protoRes.error, 'forbidden_property_name');
    assert.equal(({}).polluted, undefined);

    const ctorPayload = JSON.parse('{"convId":"conv-1","title":"safe","anchor":{"constructor":{"prototype":{"evil":1}}}}');
    const ctorRes = svc.upsert(ctorPayload);
    assert.equal(ctorRes.ok, false);
    assert.equal(ctorRes.error, 'forbidden_property_name');
    assert.equal(({}).evil, undefined);

    // Max bookmarks cap enforced
    assert.equal(svc.upsert({ convId: 'conv-1', title: 'One', excerpt: 'aaa', anchor: { stepIndex: 1 } }).ok, true);
    assert.equal(svc.upsert({ convId: 'conv-1', title: 'Two', excerpt: 'bbb', anchor: { stepIndex: 2 } }).ok, true);
    const overCap = svc.upsert({ convId: 'conv-1', title: 'Three', excerpt: 'ccc', anchor: { stepIndex: 3 } });
    assert.equal(overCap.ok, false);
    assert.equal(overCap.error, 'max_bookmarks_reached');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/* ==================== 2. bookmarks-client.js Tests ==================== */

test('bookmarks-client: mount, multi-entry bookmarking, 5-color edit popover, Alt+B drawer, quote, export & destroy', async () => {
  const dir = makeTempDir();
  try {
    const svc = createBookmarksService({ rootDir: dir });
    const rpcLog = [];
    const bridge = {
      async call(payload) {
        rpcLog.push(payload);
        assert.equal(payload.action, 'bookmarks-rpc');
        return svc.handleRpc(payload.subAction, payload);
      },
    };

    const { doc, win, clipboardWrites } = createMiniDom('/c/conv-ui-001');

    // Build mock conversation DOM: user msg, assistant msg, artifact card, composer input
    const viewport = doc.createElement('div');
    viewport.setAttribute('data-testid', 'autoscroll-viewport');
    viewport.rect = { left: 0, right: 800, top: 0, bottom: 600, width: 800, height: 600 };

    const userMsg = doc.createElement('div');
    userMsg.setAttribute('data-testid', 'user-input-step');
    userMsg.setAttribute('data-step-index', '1');
    const userText = doc.createElement('p');
    userText.textContent = 'Please summarize the Ch27 bookmarks design.';
    const userActions = doc.createElement('div');
    userActions.setAttribute('data-testid', 'user-message-actions');
    userMsg.appendChild(userText);
    userMsg.appendChild(userActions);
    viewport.appendChild(userMsg);

    const agentMsg = doc.createElement('div');
    agentMsg.setAttribute('data-testid', 'agent-response');
    agentMsg.setAttribute('data-step-index', '2');
    const agentText = doc.createElement('p');
    agentText.textContent = 'Ch27 uses atomic JSON persistence and a 2.8s anti-drift scroll lock.';
    const copyBtn = doc.createElement('button');
    copyBtn.setAttribute('aria-label', 'Copy');
    const agentActions = doc.createElement('div');
    agentActions.appendChild(copyBtn);
    agentMsg.appendChild(agentText);
    agentMsg.appendChild(agentActions);
    viewport.appendChild(agentMsg);

    const artCard = doc.createElement('div');
    artCard.setAttribute('data-testid', 'artifact-card');
    artCard.setAttribute('data-uri', 'file:///f:/plugin/SPEC.md');
    artCard.setAttribute('data-title', 'Ch27 Spec');
    const artHdr = doc.createElement('div');
    artHdr.setAttribute('data-testid', 'artifact-card-header');
    artHdr.textContent = 'Ch27 Spec';
    artCard.appendChild(artHdr);
    viewport.appendChild(artCard);

    const composer = doc.createElement('div');
    composer.setAttribute('data-testid', 'agent-input-box');
    composer.setAttribute('contenteditable', 'true');
    doc.body.appendChild(viewport);
    doc.body.appendChild(composer);

    const factory = loadClientFactory(win, doc);
    const inst = factory({ bookmarksEnabled: true, language: 'zh-CN' }, { win, doc, bridge });
    await new Promise((r) => setTimeout(r, 10));

    // Check style, z-index & light theme support
    const styleEl = doc.getElementById('opp-bookmarks-style');
    assert.ok(styleEl);
    assert.equal(styleEl.getAttribute('data-opp-bookmarks-owned'), '1');
    assert.match(styleEl.textContent, /z-index:2147483400/);
    assert.match(styleEl.textContent, /html\[data-ag-cs-theme="light"\]/);

    // Check root, drawer, fab mounted & owned
    const rootEl = doc.getElementById('opp-bookmarks-root');
    const drawerEl = doc.getElementById('opp-bookmarks-drawer');
    const fabEl = doc.getElementById('opp-bookmarks-fab');
    assert.ok(rootEl && drawerEl && fabEl);
    assert.equal(rootEl.getAttribute('data-opp-bookmarks-owned'), '1');
    assert.equal(drawerEl.getAttribute('data-opp-bookmarks-owned'), '1');

    // Message & artifact bookmark buttons were injected
    const agentBmBtn = agentActions.querySelector('[data-opp-bm-btn="1"]');
    assert.ok(agentBmBtn, 'Agent message bookmark button must be mounted');
    const artBmBtn = artHdr.querySelector('[data-opp-bm-artifact-btn="1"]');
    assert.ok(artBmBtn, 'Artifact card bookmark button must be mounted');

    // Click agent bookmark button -> creates bookmark & opens 5-color edit popover
    agentBmBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    const pop = doc.getElementById('opp-bookmarks-popover');
    assert.ok(pop, 'Edit popover should open after bookmarking');

    const titleField = pop.querySelector('[data-opp-bm-field="title"]');
    const noteField = pop.querySelector('[data-opp-bm-field="note"]');
    const roseDot = pop.querySelector('[data-color="rose"]');
    const saveBtn = pop.querySelector('[data-opp-bm-action="save"]');
    assert.ok(titleField && noteField && roseDot && saveBtn);

    titleField.value = 'Critical Scroll Lock';
    noteField.value = 'Must keep 2.8s max window';
    roseDot.click();
    saveBtn.click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(doc.getElementById('opp-bookmarks-popover'), null, 'Popover closes after save');
    const savedState = inst.getState();
    assert.equal(savedState.bookmarks.length, 1);
    assert.equal(savedState.bookmarks[0].tagColor, 'rose');
    assert.equal(savedState.bookmarks[0].note, 'Must keep 2.8s max window');
    assert.equal(savedState.bookmarks[0].title, 'Critical Scroll Lock');

    // Text selection quick bookmark bubble
    win.getSelection = () => ({
      isCollapsed: false,
      rangeCount: 1,
      toString: () => '2.8s anti-drift scroll lock',
      getRangeAt: () => ({
        commonAncestorContainer: agentText,
        getBoundingClientRect: () => ({ left: 200, top: 210, width: 160, height: 20, bottom: 230, right: 360 }),
      }),
    });
    assert.equal(inst.updateSelectionBar(), true);
    const selBar = doc.getElementById('opp-bookmarks-selection-bar');
    assert.ok(selBar && selBar.style.display === 'inline-flex');
    selBar.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(inst.getState().bookmarks.length, 2);
    assert.ok(inst.getState().bookmarks.some((b) => b.kind === 'selection'));
    // Close popover with Esc
    doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(doc.getElementById('opp-bookmarks-popover'), null);

    // Alt+B toggles drawer open & close
    doc.dispatchEvent({ type: 'keydown', key: 'b', code: 'KeyB', altKey: true });
    assert.equal(inst.getState().drawerOpen, true);
    assert.equal(drawerEl.classList.contains('opp-bm-open'), true);
    assert.equal(drawerEl.querySelectorAll('.opp-bm-card').length, 2);

    // Filter by color in drawer
    const drawerRoseFilter = drawerEl.querySelector('[data-color="rose"]');
    drawerRoseFilter.click();
    assert.equal(drawerEl.querySelectorAll('.opp-bm-card').length, 1);
    drawerRoseFilter.click(); // toggle off
    assert.equal(drawerEl.querySelectorAll('.opp-bm-card').length, 2);

    // Quote to [data-testid="agent-input-box"]
    const qRes = await inst.insertQuote(savedState.bookmarks[0]);
    assert.equal(qRes.ok, true);
    assert.equal(qRes.inserted, true);
    assert.match(composer.textContent, /Critical Scroll Lock/);
    assert.match(composer.textContent, /Must keep 2\.8s max window/);

    // Export Markdown & JSON
    const expMd = await inst.exportBookmarks('markdown');
    assert.equal(expMd.ok, true);
    assert.match(expMd.content, /Critical Scroll Lock/);
    const expJson = await inst.exportBookmarks('json');
    assert.equal(expJson.ok, true);
    assert.equal(JSON.parse(expJson.content).count, 2);
    assert.equal(clipboardWrites.length, 2);

    // Esc closes drawer
    doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(inst.getState().drawerOpen, false);

    // destroy() cleans every single owned DOM element, style & global ref
    inst.destroy();
    assert.equal(inst.getState().destroyed, true);
    assert.equal(doc.getElementById('opp-bookmarks-root'), null);
    assert.equal(doc.getElementById('opp-bookmarks-style'), null);
    assert.equal(doc.querySelectorAll('[data-opp-bookmarks-owned="1"]').length, 0);
    assert.equal(win.__agPrismBookmarks, undefined);
    assert.ok(rpcLog.some((r) => r.subAction === 'upsert'));
    assert.ok(rpcLog.some((r) => r.subAction === 'export'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bookmarks-client: 2.8s anti-drift scroll stabilization lock corrects drift, yields to wheel & expires cleanly', async () => {
  const { doc, win } = createMiniDom('/c/conv-scroll-001');
  let virtualNow = 10000;

  const viewport = doc.createElement('div');
  viewport.setAttribute('data-testid', 'autoscroll-viewport');
  viewport.scrollTop = 400;
  viewport.scrollHeight = 4000;
  viewport.clientHeight = 600;
  viewport.rect = { left: 0, right: 800, top: 0, bottom: 600, width: 800, height: 600 };

  // Target message whose rect.top reflects viewport.scrollTop + dynamic history shift
  let historyShift = 0;
  const targetMsg = doc.createElement('div');
  targetMsg.setAttribute('data-testid', 'agent-response');
  targetMsg.setAttribute('data-step-index', '42');
  targetMsg.textContent = 'Target message in long conversation history.';
  targetMsg.getBoundingClientRect = () => ({
    left: 0,
    right: 800,
    top: 800 + historyShift - viewport.scrollTop,
    bottom: 860 + historyShift - viewport.scrollTop,
    width: 800,
    height: 60,
  });
  viewport.appendChild(targetMsg);
  doc.body.appendChild(viewport);

  const factory = loadClientFactory(win, doc);
  const inst = factory({ bookmarksEnabled: true }, { win, doc, now: () => virtualNow });

  const bm = {
    id: 'bm-scroll-1',
    convId: 'conv-scroll-001',
    kind: 'message',
    title: 'Long History Anchor',
    excerpt: 'Target message in long conversation history.',
    tagColor: 'blue',
    note: '',
    anchor: { role: 'assistant', stepIndex: 42 },
  };

  // 1. Initial jump aligns element to desiredOffset = round(600 * 0.24) = 144 -> scrollTop = 800 - 144 = 656
  const res = await inst.jumpToBookmark(bm);
  assert.equal(res.ok, true);
  assert.equal(res.jumped, true);
  assert.equal(res.strategy, 'stepIndex');
  assert.equal(viewport.scrollTop, 656);
  assert.equal(targetMsg.classList.contains('opp-bm-highlight'), true);
  assert.equal(inst.getState().scrollLockActive, true);

  // 2. Simulate lazy history prepending +180px above target -> drift > 16px corrected on RAF tick
  virtualNow += 200;
  historyShift = 180;
  win.flushRaf();
  assert.equal(viewport.scrollTop, 836, 'Scroll lock should compensate for +180px lazy history drift');
  assert.equal(inst.getState().scrollLockActive, true);

  // 3. Simulate another drift at +2000ms (still within 2800ms window)
  virtualNow += 400; // t = 600ms since last correction (< 650ms quiet release)
  historyShift = 300;
  win.flushRaf();
  assert.equal(viewport.scrollTop, 956);

  // 4. Advance past 2800ms max lock duration -> lock releases automatically
  virtualNow = 10000 + 2850;
  win.flushRaf();
  assert.equal(inst.getState().scrollLockActive, false, 'Scroll lock must expire at 2.8s');

  // 5. Re-engage lock and verify user wheel event yields immediately
  virtualNow = 20000;
  historyShift = 0;
  await inst.jumpToBookmark(bm);
  assert.equal(inst.getState().scrollLockActive, true);
  viewport.dispatchEvent({ type: 'wheel' });
  assert.equal(inst.getState().scrollLockActive, false, 'Scroll lock must immediately yield to user wheel');

  // 6. Cross-conversation jump navigates via history and returns pending
  const crossRes = await inst.jumpToBookmark({
    ...bm,
    id: 'bm-other',
    convId: 'conv-other-999',
  });
  assert.equal(crossRes.ok, true);
  assert.equal(crossRes.pending, true);
  assert.equal(win.location.pathname, '/c/conv-other-999');

  inst.destroy();
});

/* ==================== 3. builders-bookmarks.cjs Tests ==================== */

test('builders-bookmarks.cjs: shouldEnableBookmarks, compile, syntax validity & <= 96 KB budget', () => {
  const builder = createBookmarksChannelBuilder({
    rootDir: ROOT_DIR,
    readConfig: () => ({ bookmarksEnabled: true }),
    bundleCache: null,
  });

  assert.equal(builder.shouldEnableBookmarks({ bookmarksEnabled: true }), true);
  assert.equal(builder.shouldEnableBookmarks({}), true);
  assert.equal(builder.shouldEnableBookmarks({ bookmarksEnabled: false }), false);

  const offExpr = builder.buildBookmarksExpression({ bookmarksEnabled: false }, { noDiskCache: true });
  assert.equal(offExpr, BOOKMARKS_REMOVE_EXPRESSION);
  assert.doesNotThrow(() => new Function(offExpr), 'Remove expression must be syntactically valid');

  const onExpr = builder.buildBookmarksExpression({ bookmarksEnabled: true }, { noDiskCache: true });
  assert.ok(typeof onExpr === 'string' && onExpr.length > 1000);
  assert.match(onExpr, /__agPrismBookmarksFactory/);
  assert.match(onExpr, /__agPrismBookmarksDisableAutoBoot/);
  assert.doesNotThrow(() => new Function(onExpr), 'Compiled bookmarks expression must be syntactically valid');

  const bytes = Buffer.byteLength(onExpr, 'utf8');
  const budgetBytes = 96 * 1024;
  assert.ok(
    bytes <= budgetBytes,
    `Compiled bookmarks channel (${bytes} B) exceeds 96 KB budget (${budgetBytes} B)`
  );
});
