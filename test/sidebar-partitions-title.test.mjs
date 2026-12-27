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

const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
const partitionsHost = require(path.join(ROOT_DIR, 'vendor', 'project-partitions', 'partitions-host.js'));

// Lightweight DOM & VM harness supporting querySelectorAll, closest, classList, MutationObserver, localStorage
function createDomHarness() {
  const listenersByNode = new WeakMap();
  const observers = [];

  function notifyObservers(mutation) {
    for (const obs of observers) {
      if (!obs.active) continue;
      for (const { target, opts } of obs.targets) {
        if (mutation.type === 'childList' && !opts.childList) continue;
        if (mutation.type === 'characterData' && !opts.characterData) continue;
        const match = target === mutation.target || (opts.subtree && target.contains(mutation.target));
        if (match) {
          obs.cb([mutation], obs);
          break;
        }
      }
    }
  }

  class MockText {
    constructor(val, ownerDocument) {
      this.nodeType = 3;
      this._val = String(val ?? '');
      this.parentNode = null;
      this.ownerDocument = ownerDocument;
    }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    get isConnected() {
      let cur = this.parentNode;
      while (cur) {
        if (cur === this.ownerDocument) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get nodeValue() { return this._val; }
    set nodeValue(v) {
      this._val = String(v ?? '');
      notifyObservers({ type: 'characterData', target: this });
    }
    get textContent() { return this._val; }
    set textContent(v) { this.nodeValue = v; }
  }

  class MockElement {
    constructor(tagName, ownerDocument) {
      this.nodeType = 1;
      this.tagName = String(tagName || 'DIV').toUpperCase();
      this.ownerDocument = ownerDocument;
      this.attrs = new Map();
      this.childNodes = [];
      this.parentNode = null;
      this.style = {
        setProperty(k, v) { this[k] = v; },
        removeProperty(k) { delete this[k]; },
      };
      this.value = '';
      this.disabled = false;
      this.hidden = false;
      this.type = '';
      this._checkVis = null;
      this._rect = { left: 10, top: 20, right: 260, bottom: 50, width: 250, height: 30 };
    }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const sibs = this.parentNode.children;
      const idx = sibs.indexOf(this);
      return idx >= 0 && idx + 1 < sibs.length ? sibs[idx + 1] : null;
    }
    get isConnected() {
      if (this === this.ownerDocument.documentElement) return true;
      let cur = this.parentNode;
      while (cur) {
        if (cur === this.ownerDocument || cur === this.ownerDocument.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.setAttribute('id', v); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.setAttribute('class', v); }
    get title() { return this.attrs.get('title') || ''; }
    set title(v) { this.setAttribute('title', v); }
    get classList() {
      const self = this;
      const tokens = () => String(self.attrs.get('class') || '').trim().split(/\s+/).filter(Boolean);
      return {
        contains: (c) => tokens().includes(c),
        add: (...cs) => {
          const s = new Set(tokens());
          for (const c of cs) if (c) s.add(c);
          self.setAttribute('class', Array.from(s).join(' '));
        },
        remove: (...cs) => {
          const s = new Set(tokens());
          for (const c of cs) s.delete(c);
          self.setAttribute('class', Array.from(s).join(' '));
        },
      };
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      const removed = this.childNodes.slice();
      for (const c of removed) c.parentNode = null;
      this.childNodes = [];
      const s = String(v ?? '');
      const added = [];
      if (s) {
        const tn = new MockText(s, this.ownerDocument);
        tn.parentNode = this;
        this.childNodes.push(tn);
        added.push(tn);
      }
      notifyObservers({ type: 'childList', target: this, addedNodes: added, removedNodes: removed });
    }
    setAttribute(k, v) {
      const s = String(v);
      this.attrs.set(k, s);
      if (k === 'type') this.type = s;
    }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    contains(node) {
      if (!node) return false;
      if (node === this) return true;
      let cur = node.parentNode;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      notifyObservers({ type: 'childList', target: this, addedNodes: [child], removedNodes: [] });
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.childNodes.indexOf(ref);
      child.parentNode = this;
      if (idx < 0) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
      notifyObservers({ type: 'childList', target: this, addedNodes: [child], removedNodes: [] });
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
        notifyObservers({ type: 'childList', target: this, addedNodes: [], removedNodes: [child] });
      }
      return child;
    }
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }
    replaceChildren(...nodes) {
      const removed = this.childNodes.slice();
      for (const c of removed) c.parentNode = null;
      this.childNodes = [];
      const added = [];
      for (const n of nodes) {
        if (!n) continue;
        if (n.parentNode) n.parentNode.removeChild(n);
        n.parentNode = this;
        this.childNodes.push(n);
        added.push(n);
      }
      notifyObservers({ type: 'childList', target: this, addedNodes: added, removedNodes: removed });
    }
    addEventListener(ev, fn) {
      let map = listenersByNode.get(this);
      if (!map) listenersByNode.set(this, (map = new Map()));
      if (!map.has(ev)) map.set(ev, new Set());
      map.get(ev).add(fn);
    }
    removeEventListener(ev, fn) {
      listenersByNode.get(this)?.get(ev)?.delete(fn);
    }
    dispatchEvent(ev) {
      const e = Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, ev);
      const set = listenersByNode.get(this)?.get(e.type);
      if (set) for (const fn of Array.from(set)) fn(e);
      return true;
    }
    getBoundingClientRect() { return this._rect; }
    checkVisibility() {
      if (typeof this._checkVis === 'function') return this._checkVis();
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.hidden || cur.style.display === 'none') return false;
        cur = cur.parentElement;
      }
      return true;
    }
    matches(selector) {
      return matchesSelector(this, selector);
    }
    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (matchesSelector(ch, selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  function matchSimple(el, part) {
    if (!el || el.nodeType !== 1) return false;
    let rest = part.trim();
    if (!rest) return false;
    // Handle :not(...)
    while (true) {
      const notIdx = rest.indexOf(':not(');
      if (notIdx < 0) break;
      let depth = 0, end = -1;
      for (let i = notIdx + 5; i < rest.length; i++) {
        if (rest[i] === '(') depth++;
        else if (rest[i] === ')') {
          if (depth === 0) { end = i; break; }
          depth--;
        }
      }
      if (end < 0) break;
      const inner = rest.slice(notIdx + 5, end);
      if (matchesSelector(el, inner)) return false;
      rest = rest.slice(0, notIdx) + rest.slice(end + 1);
    }
    // Extract [attr="val"] or [attr]
    const attrRe = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
    let m;
    while ((m = attrRe.exec(rest)) !== null) {
      const k = m[1].trim(), v = m[2];
      if (v === undefined) {
        if (!el.hasAttribute(k)) return false;
      } else {
        const actual = k === 'type' ? (el.getAttribute('type') ?? el.type) : el.getAttribute(k);
        if (actual !== v) return false;
      }
    }
    rest = rest.replace(attrRe, '');
    // Extract #id
    const idRe = /#([A-Za-z0-9_-]+)/g;
    while ((m = idRe.exec(rest)) !== null) {
      if (el.id !== m[1]) return false;
    }
    rest = rest.replace(idRe, '');
    // Extract .class
    const clsRe = /\.([A-Za-z0-9_-]+)/g;
    while ((m = clsRe.exec(rest)) !== null) {
      if (!el.classList.contains(m[1])) return false;
    }
    rest = rest.replace(clsRe, '').trim();
    if (rest && rest !== '*') {
      if (el.tagName !== rest.toUpperCase()) return false;
    }
    return true;
  }

  function matchCompound(el, sel) {
    const parts = sel.trim().split(/\s+/);
    if (!matchSimple(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function matchesSelector(el, selector) {
    const groups = [];
    let cur = '', depth = 0;
    for (let i = 0; i < selector.length; i++) {
      const ch = selector[i];
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) { groups.push(cur); cur = ''; }
      else cur += ch;
    }
    if (cur.trim()) groups.push(cur);
    return groups.some((g) => matchCompound(el, g));
  }

  const doc = {
    nodeType: 9,
    hidden: false,
    visibilityState: 'visible',
    createElement(tag) { return new MockElement(tag, doc); },
    createElementNS(_ns, tag) { return new MockElement(tag, doc); },
    createTextNode(s) { return new MockText(s, doc); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    getElementById(id) {
      const all = doc.documentElement.querySelectorAll('*');
      return all.find((e) => e.id === id) || null;
    },
    addEventListener(ev, fn) {
      let map = listenersByNode.get(doc);
      if (!map) listenersByNode.set(doc, (map = new Map()));
      if (!map.has(ev)) map.set(ev, new Set());
      map.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      listenersByNode.get(doc)?.get(ev)?.delete(fn);
    },
    dispatchEvent(ev) {
      const e = Object.assign({ target: doc }, ev);
      const set = listenersByNode.get(doc)?.get(e.type);
      if (set) for (const fn of Array.from(set)) fn(e);
      return true;
    },
  };
  doc.documentElement = new MockElement('html', doc);
  doc.documentElement.parentNode = doc;
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      this.active = false;
      observers.push(this);
    }
    observe(target, opts = {}) {
      this.active = true;
      this.targets.push({ target, opts });
    }
    disconnect() {
      this.active = false;
      this.targets = [];
    }
  }

  const lsMap = new Map();
  const localStorage = {
    getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
    setItem: (k, v) => { lsMap.set(k, String(v)); },
    removeItem: (k) => { lsMap.delete(k); },
    clear: () => lsMap.clear(),
  };

  const intervals = new Map();
  let nextIntervalId = 1;
  const winListeners = new Map();
  const win = {
    document: doc,
    localStorage,
    MutationObserver: MockMutationObserver,
    innerWidth: 1440,
    innerHeight: 900,
    location: { pathname: '/c/conv-2' },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    setInterval: (fn, ms) => {
      const id = nextIntervalId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval: (id) => { intervals.delete(id); },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      winListeners.get(ev)?.delete(fn);
    },
    dispatchEvent(ev) {
      const set = winListeners.get(ev.type);
      if (set) for (const fn of Array.from(set)) fn(ev);
    },
    Date,
    setTimeout,
    clearTimeout,
    Promise,
    Set,
    Map,
    WeakMap,
    WeakSet,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Math,
    Error,
  };
  win.window = win;
  win.globalThis = win;

  return {
    win,
    doc,
    localStorage,
    intervals,
    runPollTicks() {
      for (const { fn } of Array.from(intervals.values())) fn();
    },
  };
}

function buildAntigravity240Layout(doc) {
  // Mirrors live Antigravity 2.40 DOM: [data-testid="sidebar-split"] wraps BOTH left sidebar column AND main workspace
  const split = doc.createElement('div');
  split.setAttribute('data-testid', 'sidebar-split');
  doc.body.appendChild(split);

  const sidebarCol = doc.createElement('div');
  sidebarCol.className = 'flex';
  split.appendChild(sidebarCol);

  const listWrap = doc.createElement('div');
  sidebarCol.appendChild(listWrap);

  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  listWrap.appendChild(listEl);

  const nativeVirtWrap = doc.createElement('div');
  nativeVirtWrap.className = 'w-full relative';
  listEl.appendChild(nativeVirtWrap);

  const divider = doc.createElement('div');
  split.appendChild(divider);

  const mainPane = doc.createElement('div');
  split.appendChild(mainPane);

  const convView = doc.createElement('div');
  convView.setAttribute('data-testid', 'conversation-view');
  mainPane.appendChild(convView);

  return { split, sidebarCol, listEl, nativeVirtWrap, mainPane, convView };
}

function loadPartitionsInVm(win) {
  const ctx = vm.createContext(win);
  for (const file of ['partitions-ui.js', 'partitions-host.js', 'partitions-client.js']) {
    const code = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'project-partitions', file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }
  return ctx;
}

test('Issue 1: main-pane inputs inside [data-testid="sidebar-split"] do NOT disable auto-groups, while real sidebar search restores cleanly', () => {
  const h = createDomHarness();
  const { sidebarCol, listEl, mainPane } = buildAntigravity240Layout(h.doc);
  loadPartitionsInVm(h.win);

  const now = Date.now();
  const mockStore = {
    getState: () => ({
      trajectorySummaries: {
        summaries: {
          'c-pin': { summary: 'Pinned Task', annotations: { pinned: true }, lastModifiedTime: now - 1000, workspaces: [] },
          'c-proj': { summary: 'Project Work', lastModifiedTime: now - 2000, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///f:/work/demo-app' }] },
          'c-free': { summary: 'General Chat', lastModifiedTime: now - 3000, workspaces: [] },
        },
      },
    }),
    subscribe: () => () => {},
  };
  const mockServices = {
    core: {
      projectManagementService: {
        projectsStateProvider: {
          getState: () => [{ id: 'p1', name: 'demo-app', path: 'f:/work/demo-app' }],
        },
      },
    },
  };

  // Add non-empty inputs inside mainPane (which is ALSO inside [data-testid="sidebar-split"]!)
  const browserUrlBar = h.doc.createElement('input');
  browserUrlBar.type = 'text';
  browserUrlBar.value = 'https://genesis-ultra.pages.dev/#explore';
  mainPane.appendChild(browserUrlBar);

  const findInPaneInput = h.doc.createElement('input');
  findInPaneInput.type = 'search';
  findInPaneInput.value = 'search term in conversation';
  mainPane.appendChild(findInPaneInput);

  const ctrl = h.win.__agPrismProjectPartitionsFactory.mountProjectPartitions({
    root: h.win,
    doc: h.doc,
    storage: h.localStorage,
    config: { sidebarFolderGroups: true, projectPartitions: 'on', language: 'zh-CN' },
    hostStore: mockStore,
    hostServices: mockServices,
  });

  // Auto-groups MUST be active despite non-empty main-pane inputs inside sidebar-split
  const autoRoot = listEl.querySelector('.ag-prism-auto-groups-root');
  assert.ok(autoRoot, 'auto-groups root should stay mounted when main-pane inputs have text');
  assert.ok(h.doc.getElementById('ag-prism-part-hide-css'), 'hide stylesheet should remain mounted');
  const secTitles = Array.from(autoRoot.querySelectorAll('.ag-prism-ag-title')).map((n) => n.textContent);
  assert.deepEqual(secTitles, ['已置顶', 'demo-app', '非项目对话']);

  // Now simulate a real sidebar search input inside sidebarCol
  const sbSearch = h.doc.createElement('input');
  sbSearch.type = 'search';
  sbSearch.setAttribute('data-testid', 'sidebar-search-input');
  sidebarCol.appendChild(sbSearch);
  sbSearch.value = 'demo';
  sbSearch.dispatchEvent({ type: 'input' });
  ctrl.renderPartitions();

  assert.equal(listEl.querySelector('.ag-prism-auto-groups-root'), null, 'real sidebar search should yield to native search list');
  assert.equal(h.doc.getElementById('ag-prism-part-hide-css'), null, 'hide stylesheet should be removed during real sidebar search');

  // Unmounting the sidebar search input without firing 'input' must still restore auto-groups immediately
  sbSearch.remove();
  assert.ok(listEl.querySelector('.ag-prism-auto-groups-root'), 'removing sidebar search input should restore auto-groups via MutationObserver');
  assert.ok(h.doc.getElementById('ag-prism-part-hide-css'), 'hide stylesheet should be restored after sidebar search closes');

  ctrl.destroy();
});

test('Issue 1: auto-groups self-heals after React removes root/hide-style and survives win-blur/focus race without killing poll', () => {
  const h = createDomHarness();
  const { listEl } = buildAntigravity240Layout(h.doc);
  loadPartitionsInVm(h.win);

  const now = Date.now();
  const mockStore = {
    getState: () => ({
      trajectorySummaries: {
        summaries: {
          'c-1': { summary: 'Alpha', lastModifiedTime: now, workspaces: [] },
        },
      },
    }),
    subscribe: () => () => {},
  };
  const mockServices = { core: { projectManagementService: { projectsStateProvider: { getState: () => [] } } } };

  const ctrl = h.win.__agPrismProjectPartitionsFactory.mountProjectPartitions({
    root: h.win,
    doc: h.doc,
    storage: h.localStorage,
    config: { sidebarFolderGroups: true, projectPartitions: 'on', language: 'zh-CN' },
    hostStore: mockStore,
    hostServices: mockServices,
  });

  assert.ok(listEl.querySelector('.ag-prism-auto-groups-root'), 'auto-groups mounted initially');
  assert.ok(h.intervals.size > 0, 'poll interval started');

  // Simulate window blur + ui-runtime setting data-ag-cs-win-blur="1", followed by focus firing BEFORE ui-runtime clears the attr
  h.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
  h.win.dispatchEvent({ type: 'blur' });
  assert.ok(h.intervals.size > 0, 'poll interval should NOT stop merely on window blur while document is visible');
  h.win.dispatchEvent({ type: 'focus' });
  assert.ok(h.intervals.size > 0, 'poll interval should survive focus even if data-ag-cs-win-blur is still 1');

  // Simulate React reconciliation removing .ag-prism-auto-groups-root directly
  const rootBefore = listEl.querySelector('.ag-prism-auto-groups-root');
  rootBefore.remove();
  assert.ok(listEl.querySelector('.ag-prism-auto-groups-root'), 'MutationObserver should immediately restore auto-groups root');
  assert.equal(listEl.firstChild, listEl.querySelector('.ag-prism-auto-groups-root'), 'auto-groups root should remain firstChild');

  // Simulate #ag-prism-part-hide-css being detached externally -> poll tick must heal it
  const hideSt = h.doc.getElementById('ag-prism-part-hide-css');
  hideSt.remove();
  h.runPollTicks();
  assert.ok(h.doc.getElementById('ag-prism-part-hide-css')?.isConnected, 'poll tick should restore detached hide stylesheet');

  ctrl.destroy();
});

test('partitions-host prioritizes annotations.title and markedAsUnread in groupVisibleConversations', () => {
  const now = Date.now();
  const grouped = partitionsHost.groupVisibleConversations(
    {
      c1: {
        summary: 'Raw Auto Summary',
        annotations: { title: '用户自定义重命名', markedAsUnread: true },
        lastModifiedTime: now,
        workspaces: [],
      },
    },
    [],
    '未命名会话'
  );
  assert.equal(grouped.nonProject.length, 1);
  assert.equal(grouped.nonProject[0].title, '用户自定义重命名');
  assert.equal(grouped.nonProject[0].unread, true);
});

test('Verifier regression: sidebar input without explicit type attr works, cleans up on destroy/remount, and custom partitions restore firstChild', () => {
  const h = createDomHarness();
  const { sidebarCol, listEl } = buildAntigravity240Layout(h.doc);
  loadPartitionsInVm(h.win);

  const now = Date.now();
  const mockStore = {
    getState: () => ({
      trajectorySummaries: {
        summaries: {
          'c-1': { summary: 'Alpha Task', lastModifiedTime: now, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///f:/work/app1' }] },
        },
      },
    }),
    subscribe: () => () => {},
  };
  const mockServices = {
    core: {
      projectManagementService: {
        projectsStateProvider: {
          getState: () => [{ id: 'p1', name: 'app1', path: 'f:/work/app1' }],
        },
      },
    },
  };

  // Input inside sidebarCol with NO explicit type attribute (defaults to text in HTML)
  const plainInput = h.doc.createElement('input');
  sidebarCol.appendChild(plainInput);

  let ctrl = h.win.__agPrismProjectPartitionsFactory.mountProjectPartitions({
    root: h.win,
    doc: h.doc,
    storage: h.localStorage,
    config: { sidebarFolderGroups: true, projectPartitions: 'on', language: 'zh-CN' },
    hostStore: mockStore,
    hostServices: mockServices,
  });

  plainInput.value = 'alpha';
  plainInput.dispatchEvent({ type: 'input' });
  assert.equal(listEl.querySelector('.ag-prism-auto-groups-root'), null, 'plain <input> without type attr inside sidebar should trigger search mode');

  // Destroy and remount controller: new controller MUST rebind listeners on the same DOM input (WeakSet, not sticky property)
  ctrl.destroy();
  plainInput.value = '';
  ctrl = h.win.__agPrismProjectPartitionsFactory.mountProjectPartitions({
    root: h.win,
    doc: h.doc,
    storage: h.localStorage,
    config: { sidebarFolderGroups: true, projectPartitions: 'on', language: 'zh-CN' },
    hostStore: mockStore,
    hostServices: mockServices,
  });
  assert.ok(listEl.querySelector('.ag-prism-auto-groups-root'), 'auto-groups mounted on remount');
  plainInput.value = 'again';
  plainInput.dispatchEvent({ type: 'input' });
  assert.equal(listEl.querySelector('.ag-prism-auto-groups-root'), null, 'remounted controller must rebind search input listener');
  plainInput.value = '';
  plainInput.dispatchEvent({ type: 'input' });
  assert.ok(listEl.querySelector('.ag-prism-auto-groups-root'), 'clearing search restores auto-groups on remounted controller');

  // Switch to custom partitions mode and verify firstChild self-heal when React inserts a sibling before .ag-prism-partitions-root
  const created = ctrl.createPartition('Work', 'p1');
  assert.equal(created.ok, true);
  const partRoot = listEl.querySelector('.ag-prism-partitions-root');
  assert.ok(partRoot, 'custom partitions root mounted');
  assert.equal(listEl.firstChild, partRoot);

  const foreignLead = h.doc.createElement('div');
  foreignLead.className = 'native-leading-sibling';
  listEl.insertBefore(foreignLead, partRoot);
  assert.equal(listEl.firstChild, partRoot, 'custom partitions root must self-heal back to firstChild');

  ctrl.destroy();
});

test('Channel budgets remain strictly within limits for projectPartitions (<= 104 KB)', () => {
  const rep = cdp.getChannelBudgetReport(
    { sidebarFolderGroups: true, projectPartitions: 'on', language: 'zh-CN' },
    { noDiskCache: true }
  );
  const pp = rep.channels.find((c) => c.id === 'projectPartitions');
  assert.ok(pp && pp.withinBudget && pp.bytes <= 104 * 1024, `projectPartitions over budget: ${pp?.bytes}`);
  assert.equal(rep.channels.find((c) => c.id === 'thought'), undefined);
});
