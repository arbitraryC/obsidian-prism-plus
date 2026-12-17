import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  ThoughtTranslatorService,
  NETWORK_BACKOFF_STEPS_MS,
  NETWORK_CIRCUIT_THRESHOLD,
  NETWORK_CIRCUIT_OPEN_MS,
  computeNetworkBackoffMs,
  isNetworkUnreachableError,
} from '../vendor/thought-translator/translator-service.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function makeTempSvc(t, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-thought-backoff-'));
  t.after(() => {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  });
  const configFile = path.join(dir, 'obsidian-prism-plus-thought.json');
  const cacheFile = path.join(dir, 'obsidian-prism-plus-thought-cache.json');
  const svc = new ThoughtTranslatorService({
    configFile,
    cacheFile,
    allowInsecureHttp: true,
    allowPrivateIp: true,
    ...opts,
  });
  svc.saveConfig({
    activeProfileId: 'local-gw',
    profiles: [
      {
        id: 'local-gw',
        name: 'Local Gateway',
        baseUrl: 'http://127.0.0.1:11434/v1',
        apiKey: '',
        model: 'qwen3:8b',
        protocol: 'openai-compat',
        useProxy: false,
      },
    ],
  });
  t.after(() => svc.dispose());
  return { svc, dir, configFile, cacheFile };
}

function makeOkJsonResponse(contentText) {
  const payload = JSON.stringify({
    choices: [{ message: { content: contentText }, finish_reason: 'stop' }],
  });
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    text: async () => payload,
  };
}

function makeHttpErrorResponse(status, bodyText) {
  return {
    ok: false,
    status,
    headers: new Headers({ 'content-type': 'text/plain' }),
    text: async () => bodyText,
  };
}

function createMinimalThoughtDom(getNow) {
  const attrsOf = (el) => el._attrs;
  class Node {
    constructor(nodeType, tagName = '') {
      this.nodeType = nodeType;
      this.tagName = tagName;
      this.childNodes = [];
      this.parentElement = null;
      this.parentNode = null;
      this.isConnected = false;
      this._attrs = new Map();
      this.style = {};
      this.className = '';
      this.classList = {
        contains: (c) => String(this.className || '').split(/\s+/).includes(c),
        add: (...cs) => {
          const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean));
          for (const c of cs) set.add(c);
          this.className = Array.from(set).join(' ');
        },
        remove: (...cs) => {
          const set = new Set(String(this.className || '').split(/\s+/).filter(Boolean));
          for (const c of cs) set.delete(c);
          this.className = Array.from(set).join(' ');
        },
      };
    }
    get firstChild() { return this.childNodes[0] || null; }
    get nextElementSibling() {
      const p = this.parentElement;
      if (!p) return null;
      const idx = p.childNodes.indexOf(this);
      for (let i = idx + 1; i < p.childNodes.length; i++) {
        if (p.childNodes[i].nodeType === 1) return p.childNodes[i];
      }
      return null;
    }
    get textContent() {
      if (this.nodeType === 3) return this.nodeValue;
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      if (this.nodeType === 3) { this.nodeValue = String(v ?? ''); return; }
      this.childNodes.length = 0;
      if (v !== '' && v !== null && v !== undefined) {
        const tn = new TextNode(String(v));
        this.appendChild(tn);
      }
    }
    getAttribute(k) {
      if (k === 'class') return this.className || null;
      return attrsOf(this).has(k) ? attrsOf(this).get(k) : null;
    }
    hasAttribute(k) { return k === 'class' ? Boolean(this.className) : attrsOf(this).has(k); }
    setAttribute(k, v) {
      if (k === 'class') this.className = String(v);
      else attrsOf(this).set(k, String(v));
    }
    removeAttribute(k) {
      if (k === 'class') this.className = '';
      else attrsOf(this).delete(k);
    }
    appendChild(child) {
      if (child.parentElement) child.remove();
      child.parentElement = this;
      child.parentNode = this;
      const markConn = (n, val) => {
        n.isConnected = val;
        for (const ch of n.childNodes) markConn(ch, val);
      };
      markConn(child, this.isConnected);
      this.childNodes.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.remove();
      const idx = this.childNodes.indexOf(ref);
      if (idx === -1) return this.appendChild(child);
      child.parentElement = this;
      child.parentNode = this;
      const markConn = (n, val) => {
        n.isConnected = val;
        for (const ch of n.childNodes) markConn(ch, val);
      };
      markConn(child, this.isConnected);
      this.childNodes.splice(idx, 0, child);
      return child;
    }
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.childNodes.indexOf(this);
        if (idx >= 0) this.parentElement.childNodes.splice(idx, 1);
      }
      this.parentElement = null;
      this.parentNode = null;
      const markDisc = (n) => {
        n.isConnected = false;
        for (const ch of n.childNodes) markDisc(ch);
      };
      markDisc(this);
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    addEventListener() {}
    removeEventListener() {}
    getBoundingClientRect() { return { top: 10, bottom: 50, left: 10, right: 200, width: 190, height: 40 }; }
    checkVisibility() { return true; }
    _matchesSingle(sel) {
      const s = sel.trim();
      if (!s) return false;
      const tagMatch = /^([a-z0-9]+)/i.exec(s);
      if (tagMatch && this.tagName !== tagMatch[1].toUpperCase()) return false;
      const classMatches = s.match(/\.[A-Za-z0-9_-]+/g) || [];
      for (const cm of classMatches) {
        if (!this.classList.contains(cm.slice(1))) return false;
      }
      const attrRe = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
      let m;
      while ((m = attrRe.exec(s)) !== null) {
        if (m[2] !== undefined) {
          if (this.getAttribute(m[1]) !== m[2]) return false;
        } else if (!this.hasAttribute(m[1])) return false;
      }
      return true;
    }
    matches(selector) {
      return String(selector || '').split(',').some((part) => this._matchesSingle(part));
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (n) => {
        for (const ch of n.childNodes) {
          if (ch.nodeType === 1) {
            if (ch.matches(selector)) out.push(ch);
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  }
  class TextNode extends Node {
    constructor(val) {
      super(3, '');
      this.nodeValue = String(val ?? '');
    }
  }

  const documentElement = new Node(1, 'HTML');
  documentElement.isConnected = true;
  const head = new Node(1, 'HEAD');
  const body = new Node(1, 'BODY');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const storageMap = new Map();
  const doc = {
    documentElement,
    head,
    body,
    hidden: false,
    visibilityState: 'visible',
    createElement(tag) {
      const el = new Node(1, String(tag || 'div').toUpperCase());
      el.ownerDocument = doc;
      return el;
    },
    createTextNode(txt) {
      const tn = new TextNode(txt);
      tn.ownerDocument = doc;
      return tn;
    },
    querySelectorAll(sel) { return documentElement.querySelectorAll(sel); },
    querySelector(sel) { return documentElement.querySelector(sel); },
    getElementById(id) { return documentElement.querySelector(`[id="${id}"]`); },
    addEventListener() {},
    removeEventListener() {},
  };
  documentElement.ownerDocument = doc;
  head.ownerDocument = doc;
  body.ownerDocument = doc;

  const FakeDate = class extends Date {
    static now() { return getNow(); }
  };

  const ctx = {
    window: null,
    globalThis: null,
    document: doc,
    Date: FakeDate,
    performance: { now: () => getNow() },
    innerHeight: 900,
    innerWidth: 1440,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => { storageMap.set(k, String(v)); },
      removeItem: (k) => { storageMap.delete(k); },
    },
    setTimeout,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    console,
    Map, Set, WeakMap, WeakSet, Promise, URL, Error, TypeError, RegExp, JSON, Math, Number, String, Boolean, Array, Object,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const code = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'thought-translator', 'thought-client.js'), 'utf8');
  vm.runInContext(code, ctx, { filename: 'thought-client.js' });
  return { ctx, doc, body, api: ctx.__agPrismThought };
}

async function flushMicrotasks(turns = 6) {
  for (let i = 0; i < turns; i++) {
    await new Promise((r) => setImmediate(r));
  }
}

test('isNetworkUnreachableError and computeNetworkBackoffMs classify errors and backoff curve accurately', () => {
  assert.deepEqual(Array.from(NETWORK_BACKOFF_STEPS_MS), [15_000, 30_000, 60_000]);
  assert.equal(NETWORK_CIRCUIT_THRESHOLD, 3);
  assert.equal(NETWORK_CIRCUIT_OPEN_MS, 120_000);

  assert.equal(computeNetworkBackoffMs(1), 15_000);
  assert.equal(computeNetworkBackoffMs(2), 30_000);
  assert.equal(computeNetworkBackoffMs(3), 60_000);
  assert.equal(computeNetworkBackoffMs(9), 60_000);

  assert.equal(isNetworkUnreachableError(new TypeError('fetch failed')), true);
  assert.equal(
    isNetworkUnreachableError(
      Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:11434'), { code: 'ECONNREFUSED' }),
      })
    ),
    true
  );
  assert.equal(
    isNetworkUnreachableError(Object.assign(new Error('connect failed'), { code: 'UND_ERR_CONNECT_TIMEOUT' })),
    true
  );
  assert.equal(isNetworkUnreachableError(Object.assign(new Error('dns'), { code: 'ENOTFOUND' })), true);
  assert.equal(isNetworkUnreachableError(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), true);
  assert.equal(
    isNetworkUnreachableError(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })),
    true
  );

  // Non-network errors must NOT be classified as unreachable
  assert.equal(isNetworkUnreachableError(new Error('AI HTTP 401: Unauthorized')), false);
  assert.equal(isNetworkUnreachableError(new Error('AI HTTP 429: Too Many Requests')), false);
  assert.equal(isNetworkUnreachableError(new Error('AI HTTP 500: Internal Server Error')), false);
  assert.equal(isNetworkUnreachableError(Object.assign(new Error('Unauthorized'), { status: 401 })), false);
  assert.equal(isNetworkUnreachableError(new Error('Translation aborted')), false);
  assert.equal(isNetworkUnreachableError({ cancelled: true, error: 'fetch failed' }), false);
});

test('ThoughtTranslatorService: 3 consecutive fetch failed trip 120s circuit, zero real requests during open window, and single circuit log', async (t) => {
  let now = 1_000_000;
  let fetchCalls = 0;
  const logs = [];

  const { svc } = makeTempSvc(t, {
    now: () => now,
    log: (msg) => logs.push(msg),
    fetchImpl: async () => {
      fetchCalls++;
      throw Object.assign(new TypeError('fetch failed'), {
        cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:11434'), { code: 'ECONNREFUSED' }),
      });
    },
  });

  // Failure #1 -> backoff 15s, circuit still closed
  const r1 = await svc.translateThought({ text: 'First English thought sentence for analysis.', mode: 'ai' });
  assert.equal(r1.ok, false);
  assert.equal(r1.networkError, true);
  assert.equal(r1.consecutiveFailures, 1);
  assert.equal(r1.backoffMs, 15_000);
  assert.notEqual(r1.circuitOpen, true);
  assert.equal(fetchCalls, 1);
  assert.equal(logs.length, 0);

  // Failure #2 (batch shares the same global circuit state!) -> backoff 30s, circuit still closed
  const r2 = await svc.translateThought({
    text: JSON.stringify({ v: 1, items: ['Investigating local gateway failure'] }),
    mode: 'tool-batch:ai',
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.networkError, true);
  assert.equal(r2.consecutiveFailures, 2);
  assert.equal(r2.backoffMs, 30_000);
  assert.notEqual(r2.circuitOpen, true);
  assert.equal(fetchCalls, 2);
  assert.equal(logs.length, 0);

  // Failure #3 -> trips 120s circuit breaker + emits exactly 1 clear log
  const r3 = await svc.translateThought({ text: 'Third English thought sentence triggering circuit.', mode: 'ai' });
  assert.equal(r3.ok, false);
  assert.equal(r3.offline, true);
  assert.equal(r3.circuitOpen, true);
  assert.equal(r3.code, 'NETWORK_CIRCUIT_OPEN');
  assert.equal(r3.retryAfterMs, 120_000);
  assert.equal(r3.backoffMs, 60_000);
  assert.equal(r3.consecutiveFailures, 3);
  assert.equal(fetchCalls, 3);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /circuit open for 120s/i);
  assert.equal(svc.getNetworkCircuitState().state, 'open');

  // During the 120s open window: ZERO real network requests and ZERO extra logs
  for (const offset of [1_000, 30_000, 60_000, 119_999]) {
    now = 1_000_000 + offset;
    const blockedThought = await svc.translateThought({
      text: `Blocked thought at offset ${offset} should short-circuit immediately.`,
      mode: 'ai',
    });
    assert.equal(blockedThought.ok, false);
    assert.equal(blockedThought.offline, true);
    assert.equal(blockedThought.circuitOpen, true);
    assert.equal(blockedThought.code, 'NETWORK_CIRCUIT_OPEN');
    assert.equal(blockedThought.retryAfterMs, 120_000 - offset);

    const blockedBatch = await svc.translateThought({
      text: JSON.stringify({ v: 1, items: [`Blocked title at offset ${offset}`] }),
      mode: 'tool-batch:ai',
    });
    assert.equal(blockedBatch.ok, false);
    assert.equal(blockedBatch.circuitOpen, true);
    assert.equal(blockedBatch.batch, true);
  }
  assert.equal(fetchCalls, 3, 'zero real network requests during 120s circuit-open window');
  assert.equal(logs.length, 1, 'at most 1 log entry when entering circuit-open state');
});

test('ThoughtTranslatorService: half-open allows 1 probe after 120s, re-opens on failure, and resets fully on recovery', async (t) => {
  let now = 2_000_000;
  let fetchCalls = 0;
  let shouldSucceed = false;
  let releasePendingProbe = null;
  let onProbeEntered = null;
  const logs = [];

  const { svc } = makeTempSvc(t, {
    now: () => now,
    log: (msg) => logs.push(msg),
    fetchImpl: async () => {
      fetchCalls++;
      if (onProbeEntered) {
        const notify = onProbeEntered;
        onProbeEntered = null;
        notify();
      }
      if (releasePendingProbe) {
        const waitP = releasePendingProbe;
        releasePendingProbe = null;
        await waitP;
      }
      if (!shouldSucceed) throw new TypeError('fetch failed');
      return makeOkJsonResponse('网关已恢复，这是翻译后的中文思考。');
    },
  });

  // Trip circuit with 3 consecutive failures
  for (let i = 1; i <= 3; i++) {
    await svc.translateThought({ text: `Failing thought sentence number ${i} to trip circuit.`, mode: 'ai' });
  }
  assert.equal(fetchCalls, 3);
  assert.equal(svc.getNetworkCircuitState().state, 'open');

  // Advance exactly 120s -> half-open state
  now += 120_000;
  assert.equal(svc.getNetworkCircuitState().state, 'half-open');

  // Fire 2 concurrent requests in half-open: only 1 probe may hit fetchImpl!
  let resolveGate;
  const probeEntered = new Promise((r) => { onProbeEntered = r; });
  releasePendingProbe = new Promise((r) => { resolveGate = r; });
  const probeP = svc.translateThought({ text: 'Half-open probe request number one.', mode: 'ai' });
  const concurrentBlocked = await svc.translateThought({
    text: 'Concurrent request while half-open probe is in flight.',
    mode: 'ai',
  });
  await probeEntered;
  assert.equal(concurrentBlocked.ok, false);
  assert.equal(concurrentBlocked.circuitOpen, true);
  assert.equal(concurrentBlocked.halfOpenBusy, true);
  assert.equal(fetchCalls, 4, 'only 1 probe request allowed in half-open state');

  // Let probe fail -> must immediately re-open circuit for another 120s
  resolveGate();
  const probeFailRes = await probeP;
  assert.equal(probeFailRes.ok, false);
  assert.equal(probeFailRes.circuitOpen, true);
  assert.equal(probeFailRes.retryAfterMs, 120_000);
  assert.equal(svc.getNetworkCircuitState().state, 'open');
  assert.equal(svc.getNetworkCircuitState().openUntil, now + 120_000);

  // Confirm still blocked at +60s
  now += 60_000;
  const stillBlocked = await svc.translateThought({ text: 'Still blocked after failed half-open probe.', mode: 'ai' });
  assert.equal(stillBlocked.ok, false);
  assert.equal(stillBlocked.circuitOpen, true);
  assert.equal(fetchCalls, 4);

  // Advance remaining 60s (total 120s since re-open) and bring gateway online
  now += 60_000;
  shouldSucceed = true;
  const recovered = await svc.translateThought({ text: 'Probe after gateway restarted should succeed.', mode: 'ai' });
  assert.equal(recovered.ok, true);
  assert.equal(recovered.text, '网关已恢复，这是翻译后的中文思考。');
  assert.equal(fetchCalls, 5);

  const st = svc.getNetworkCircuitState();
  assert.equal(st.state, 'closed');
  assert.equal(st.consecutiveFailures, 0);
  assert.equal(st.openUntil, 0);

  // Subsequent request works immediately without any gate blocking
  const nextOk = await svc.translateThought({ text: 'Another thought right after recovery.', mode: 'ai' });
  assert.equal(nextOk.ok, true);
  assert.equal(fetchCalls, 6);
});

test('ThoughtTranslatorService: saveConfig and testConnection immediately reset open circuit breaker', async (t) => {
  let now = 3_000_000;
  let fetchCalls = 0;
  let gatewayOnline = false;

  const { svc } = makeTempSvc(t, {
    now: () => now,
    fetchImpl: async () => {
      fetchCalls++;
      if (!gatewayOnline) {
        throw Object.assign(new Error('Connect Timeout Error'), { code: 'UND_ERR_CONNECT_TIMEOUT' });
      }
      return makeOkJsonResponse('连通正常');
    },
  });

  // Trip circuit with 3 consecutive network errors
  for (let i = 1; i <= 3; i++) {
    await svc.translateThought({ text: `Offline request ${i} before saveConfig reset.`, mode: 'ai' });
  }
  assert.equal(svc.getNetworkCircuitState().state, 'open');
  assert.equal(fetchCalls, 3);

  // Still inside 120s window (only +5s), user starts gateway and saves config -> immediately resets circuit
  now += 5_000;
  gatewayOnline = true;
  const saveRes = svc.saveConfig({
    activeProfileId: 'local-gw',
    profiles: [
      {
        id: 'local-gw',
        name: 'Local Gateway',
        baseUrl: 'http://127.0.0.1:11435/v1',
        apiKey: '',
        model: 'qwen3:8b',
        protocol: 'openai-compat',
        useProxy: false,
      },
    ],
  });
  assert.equal(saveRes.ok, true);
  assert.equal(svc.getNetworkCircuitState().state, 'closed');
  assert.equal(svc.getNetworkCircuitState().consecutiveFailures, 0);

  const afterSave = await svc.translateThought({ text: 'Thought immediately after saveConfig.', mode: 'ai' });
  assert.equal(afterSave.ok, true);
  assert.equal(fetchCalls, 4);

  // Trip circuit again, then reset via testConnection
  gatewayOnline = false;
  for (let i = 1; i <= 3; i++) {
    await svc.translateThought({ text: `Offline request ${i} before testConnection reset.`, mode: 'ai' });
  }
  assert.equal(svc.getNetworkCircuitState().state, 'open');
  assert.equal(fetchCalls, 7);

  now += 2_000;
  gatewayOnline = true;
  const connRes = await svc.testConnection({});
  assert.equal(connRes.ok, true);
  assert.equal(svc.getNetworkCircuitState().state, 'closed');
  assert.equal(svc.getNetworkCircuitState().consecutiveFailures, 0);

  const afterTest = await svc.translateThought({ text: 'Thought immediately after testConnection.', mode: 'ai' });
  assert.equal(afterTest.ok, true);
  assert.equal(fetchCalls, 9);
});

test('ThoughtTranslatorService: HTTP 401/429 responses do not trip offline network circuit breaker', async (t) => {
  let fetchCalls = 0;
  const { svc } = makeTempSvc(t, {
    fetchImpl: async () => {
      fetchCalls++;
      return makeHttpErrorResponse(429, 'Rate limit exceeded');
    },
  });

  for (let i = 1; i <= 4; i++) {
    const r = await svc.translateThought({ text: `Rate limited thought sentence number ${i}.`, mode: 'ai' });
    assert.equal(r.ok, false);
    assert.notEqual(r.circuitOpen, true);
  }
  assert.equal(fetchCalls, 4);
  assert.equal(svc.getNetworkCircuitState().state, 'closed');
  assert.equal(svc.getNetworkCircuitState().consecutiveFailures, 0);
});

test('thought-client.js: dispatchBatchTranslate exponential backoff (15s -> 30s -> 60s) and shared 120s circuit breaker with half-open recovery & saveConfig reset', async () => {
  let now = 5_000_000;
  const { ctx, doc, body, api } = createMinimalThoughtDom(() => now);

  const row = doc.createElement('div');
  row.setAttribute('data-testid', 'conversation-row-sidebar');
  const titleSpan = doc.createElement('span');
  titleSpan.setAttribute('data-testid', 'conversation-title');
  titleSpan.textContent = 'Refactor local gateway backoff strategy';
  row.appendChild(titleSpan);
  body.appendChild(row);

  let streamCalls = [];
  let modeBehavior = 'http500';
  ctx.__agPrismThoughtBridge = {
    translateStream: async (payload) => {
      streamCalls.push({ at: now, payload });
      if (modeBehavior === 'http500') {
        return { ok: false, status: 500, error: 'AI HTTP 500: upstream error' };
      }
      if (modeBehavior === 'fetch-failed') {
        return { ok: false, error: 'fetch failed' };
      }
      const parsed = JSON.parse(payload.text);
      return {
        ok: true,
        text: JSON.stringify({ v: 1, items: parsed.items.map(() => '重构本地网关退避策略') }),
      };
    },
    call: async (req) => ({ ok: true, action: req?.action || '' }),
  };

  api.sync({ thoughtTranslate: 'ai', translateTitles: true, language: 'zh-CN' });

  // Part 1: Non-network batch failure backs off 15s -> 30s -> 60s (no 20s flat spam)
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 1);

  // At +14.9s: still within 15s backoff
  now += 14_999;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 1);

  // At +15s: retry #2 allowed -> fails -> backoff jumps to 30s
  now += 1;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 2);

  // At +20s (where legacy code spammed!) and +29.9s: still blocked!
  now += 20_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 2, 'must not retry at legacy 20s interval during 30s backoff');
  now += 9_999;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 2);

  // At +30s: retry #3 allowed -> fails -> backoff jumps to 60s (non-network does not open offline circuit)
  now += 1;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 3);
  assert.equal(api.getNetworkCircuitState().state, 'closed');

  now += 59_999;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 3);

  // Part 2: Reset via saveConfig, then test 3 consecutive `fetch failed` -> 120s circuit breaker
  await api.saveConfig({ translateTitles: true });
  await flushMicrotasks();
  streamCalls = [];
  modeBehavior = 'fetch-failed';

  // Fail #1 (t = 0) -> 15s backoff
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 1);
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 1);
  assert.equal(api.getNetworkCircuitState().state, 'closed');

  // Even adding a brand new title during the 15s shared network backoff must NOT hit bridge
  const row2 = doc.createElement('div');
  row2.setAttribute('data-testid', 'conversation-row-sidebar');
  const titleSpan2 = doc.createElement('span');
  titleSpan2.setAttribute('data-testid', 'conversation-title');
  titleSpan2.textContent = 'Check daemon retry circuit breaker';
  row2.appendChild(titleSpan2);
  body.appendChild(row2);

  now += 10_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 1, 'shared network backoff blocks new batch until 15s elapses');

  // Fail #2 (t = +15s) -> 30s backoff
  now += 5_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 2);
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 2);
  assert.equal(api.getNetworkCircuitState().state, 'closed');

  // Blocked at +25s
  now += 25_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 2);

  // Fail #3 (t = +45s) -> trips 120s offline circuit breaker!
  now += 5_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 3);
  const openState = api.getNetworkCircuitState();
  assert.equal(openState.state, 'open');
  assert.equal(openState.consecutiveFailures, 3);
  assert.equal(openState.openUntil, now + 120_000);

  // Zero bridge calls during entire 120s circuit-open window (even with new titles)
  for (const step of [10_000, 50_000, 59_999]) {
    now += step;
    api.scanImmediate();
    await flushMicrotasks();
  }
  assert.equal(streamCalls.length, 3, 'zero bridge calls during 120s frontend circuit-open window');

  // After 120s: half-open probe succeeds and resets circuit completely
  now += 1;
  assert.equal(api.getNetworkCircuitState().state, 'half-open');
  modeBehavior = 'ok';
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(streamCalls.length, 4);
  assert.equal(api.getNetworkCircuitState().state, 'closed');
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 0);
  assert.equal(titleSpan.textContent, '重构本地网关退避策略');

  // Part 3: testConnection immediately resets an open frontend circuit
  const row3 = doc.createElement('div');
  row3.setAttribute('data-testid', 'conversation-row-sidebar');
  const titleSpan3 = doc.createElement('span');
  titleSpan3.setAttribute('data-testid', 'conversation-title');
  titleSpan3.textContent = 'Verify testConnection circuit reset';
  row3.appendChild(titleSpan3);
  body.appendChild(row3);

  modeBehavior = 'fetch-failed';
  api.scanImmediate();
  await flushMicrotasks();
  now += 15_000;
  api.scanImmediate();
  await flushMicrotasks();
  now += 30_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(api.getNetworkCircuitState().state, 'open');

  await api.testConnection({});
  assert.equal(api.getNetworkCircuitState().state, 'closed');
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 0);

  api.destroy();
});

test('thought-client.js: thought stream and batch translation share backoff and 120s circuit breaker', async () => {
  let now = 8_000_000;
  const { ctx, doc, body, api } = createMinimalThoughtDom(() => now);

  const addThoughtBlock = (txt) => {
    const wrap = doc.createElement('div');
    const btn = doc.createElement('button');
    btn.setAttribute('data-testid', 'thinking-collapsible-trigger');
    btn.setAttribute('aria-expanded', 'true');
    btn.textContent = 'Thought for 2s';
    const panel = doc.createElement('div');
    const p = doc.createElement('p');
    p.textContent = txt;
    panel.appendChild(p);
    wrap.appendChild(btn);
    wrap.appendChild(panel);
    body.appendChild(wrap);
    return { btn, panel };
  };

  const t1 = addThoughtBlock('Investigating why the local AI proxy refuses connections on startup.');
  const titleRow = doc.createElement('div');
  titleRow.setAttribute('data-testid', 'conversation-row-sidebar');
  const titleEl = doc.createElement('span');
  titleEl.setAttribute('data-testid', 'conversation-title');
  titleEl.textContent = 'Fix thought translation spam';
  titleRow.appendChild(titleEl);
  body.appendChild(titleRow);

  const calls = [];
  let shouldFail = true;
  ctx.__agPrismThoughtBridge = {
    translateStream: async (payload) => {
      calls.push({ at: now, mode: payload.mode });
      if (shouldFail) return { ok: false, error: 'fetch failed' };
      if (String(payload.mode).startsWith('tool-batch:')) {
        return { ok: true, text: JSON.stringify({ v: 1, items: ['修复思维链翻译刷屏'] }) };
      }
      return { ok: true, text: '排查本地代理启动拒绝连接的原因。', engine: 'ai' };
    },
    call: async () => ({ ok: true }),
  };

  api.sync({ thoughtTranslate: 'ai', translateTitles: true, language: 'zh-CN' });

  // First scan triggers both title batch and thought panel; both fail -> consecutiveFailures = 2, backoff = 30s
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(calls.length, 2);
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 2);
  assert.equal(api.getNetworkCircuitState().state, 'closed');

  // Add a 2nd thought panel during 30s backoff -> blocked without calling bridge
  const t2 = addThoughtBlock('Second thought block appearing while network backoff is active.');
  now += 15_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(calls.length, 2, 'shared 30s backoff suppresses new thought block too');

  // After 30s expires: 3rd failure trips 120s circuit breaker!
  now += 15_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(api.getNetworkCircuitState().state, 'open');
  const countAtOpen = calls.length;

  // Add a 3rd thought panel during 120s circuit-open -> renders failed state with 0 bridge calls
  const t3 = addThoughtBlock('Third thought block while offline circuit breaker is open.');
  now += 30_000;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(calls.length, countAtOpen, 'zero bridge calls for thought panels while circuit is open');
  assert.equal(t3.panel.getAttribute('data-op-zh-failed'), '1');

  // Advance to 120s after open -> half-open probe succeeds and restores normal flow
  now += 90_000;
  shouldFail = false;
  api.scanImmediate();
  await flushMicrotasks();
  assert.equal(api.getNetworkCircuitState().state, 'closed');
  assert.equal(api.getNetworkCircuitState().consecutiveFailures, 0);
  assert.ok(t1.panel && t2.panel && t3.panel);

  api.destroy();
});
