import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const sparkRenderer = require(path.join(ROOT_DIR, 'vendor', 'effort-slider', 'spark-effort-renderer.js'));
const capsuleDeck = require(path.join(ROOT_DIR, 'vendor', 'capsule-deck', 'capsule-deck-client.js'));
const orchCrystalPanel = require(path.join(ROOT_DIR, 'src', 'runtime', 'orch-crystal-panel.js'));
const partitionsHost = require(path.join(ROOT_DIR, 'vendor', 'project-partitions', 'partitions-host.js'));
const { classifyRequestError } = await import(new URL('../src/capsule/capsule-metrics.mjs', import.meta.url).href);
const { createCapsuleService } = await import(new URL('../src/capsule/capsule-service.mjs', import.meta.url).href);
const { RpcDispatcher } = await import(new URL('../src/daemon/rpc-dispatcher.mjs', import.meta.url).href);

function createMockCanvasCtx() {
  const ops = [];
  const makeGrad = () => ({ addColorStop: () => {} });
  return {
    ops,
    clearRect: (...a) => ops.push(['clearRect', ...a]),
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    beginPath: () => ops.push(['beginPath']),
    closePath: () => ops.push(['closePath']),
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => ops.push(['arc']),
    fill: () => ops.push(['fill']),
    stroke: () => ops.push(['stroke']),
    save: () => ops.push(['save']),
    restore: () => ops.push(['restore']),
    translate: () => {},
    rotate: () => {},
    rect: () => {},
    clip: () => {},
    createLinearGradient: makeGrad,
    createRadialGradient: makeGrad,
  };
}

function encodeVarint(n) {
  const bytes = [];
  let v = BigInt(n);
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  bytes.push(Number(v));
  return Buffer.from(bytes);
}

function pbField(fieldNumber, wireType, payload) {
  const tag = encodeVarint((fieldNumber << 3) | wireType);
  if (wireType === 0) return Buffer.concat([tag, encodeVarint(payload)]);
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  return Buffer.concat([tag, encodeVarint(buf.length), buf]);
}

test('spark-effort-renderer classifies palettes, draws spark slider across all models, and paints star-orbit prism orchestrator', () => {
  assert.equal(sparkRenderer.resolvePalette('Gemini 3.1 Flash (High)').id, 'flash');
  assert.equal(sparkRenderer.resolvePalette('Gemini Neon High').id, 'neon');
  assert.equal(sparkRenderer.resolvePalette('Claude Opus 4.6 (Thinking)').id, 'opus');
  assert.equal(sparkRenderer.resolvePalette('GPT-5.3-Codex (High)').id, 'codex');
  assert.match(sparkRenderer.PRISM_ORCH_ICON_SVG, /ico-prism/);

  for (const name of ['Gemini Neon High', 'Claude Opus 4.6', 'Codex High']) {
    const ctx = createMockCanvasCtx();
    sparkRenderer.paintSparkSlider(ctx, name, 220, 28, 1.2, 0.8, 0.9, { glass: true });
    assert.ok(ctx.ops.some((o) => o[0] === 'fillRect'), `${name} should draw spark background`);
    assert.ok(ctx.ops.some((o) => o[0] === 'fill'), `${name} should draw star/spark particles`);
  }

  const orchCtx = createMockCanvasCtx();
  sparkRenderer.paintStarOrbitOrchestrator(orchCtx, {
    w: 220, h: 28, primaryPal: 'Claude Opus 4.6', reach: 1, bgReveal: 1, oPhase: 1.5, clock: 0.9, energy: 0.85, isLight: false,
  });
  assert.ok(orchCtx.ops.some((o) => o[0] === 'fill'), 'Star-Orbit orchestrator should render star particles');
  assert.ok(orchCtx.ops.some((o) => o[0] === 'arc'), 'Star-Orbit orchestrator should render endpoint glow');
});

test('capsule-service reads SQLite protobuf DB read-only and RPC get-capsule-snapshot works without touching telemetrySubsystem', async () => {
  assert.equal(classifyRequestError('429 Too Many Requests retry in 12s').kind, 'rate_limited');
  assert.equal(classifyRequestError('429 Too Many Requests retry in 12s').retryAfterSec, 12);
  assert.equal(classifyRequestError('Request failed: quota exhausted').kind, 'quota_exhausted');
  assert.equal(classifyRequestError('ECONNRESET socket hang up').kind, 'network_error');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-capsule-db-'));
  try {
    const convId = '11111111-2222-3333-4444-555555555555';
    const dbPath = path.join(tmpDir, `${convId}.db`);
    const db = new DatabaseSync(dbPath);
    db.exec(`
      CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB);
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);
    `);

    const dur = (sec, nanos = 0) => Buffer.concat([pbField(1, 0, sec), pbField(2, 0, nanos)]);
    const usage = Buffer.concat([
      pbField(2, 0, 12000),  // uncachedIn
      pbField(5, 0, 88000),  // cachedIn
      pbField(3, 0, 450),    // total out
      pbField(9, 0, 150),    // thinking
      pbField(10, 0, 300),   // reply
    ]);
    const m10 = pbField(4, 0, 200000); // maxContextTokens
    const m9 = pbField(10, 2, m10);
    const kv = Buffer.concat([pbField(1, 2, 'last_step_index'), pbField(2, 2, '0')]);
    const m1 = Buffer.concat([
      pbField(4, 2, usage),
      pbField(9, 2, m9),
      pbField(11, 2, dur(1, 500000000)), // ttft 1.5s
      pbField(12, 2, dur(3, 0)),         // streaming 3.0s -> total 4.5s -> 100 tok/s
      pbField(20, 2, kv),
    ]);
    const genRow = Buffer.concat([pbField(1, 2, m1), pbField(2, 0, 1)]);
    db.prepare('INSERT INTO gen_metadata (idx, data) VALUES (?, ?)').run(0, genRow);

    const nowSec = Math.floor(Date.now() / 1000);
    const stepMeta = (tsSec) => Buffer.concat([pbField(1, 2, dur(tsSec, 0)), pbField(8, 2, dur(tsSec, 0))]);
    db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)').run(0, 14, 3, stepMeta(nowSec - 10));
    db.prepare('INSERT INTO steps (idx, step_type, status, metadata) VALUES (?, ?, ?, ?)').run(1, 15, 3, stepMeta(nowSec - 5));
    db.close();

    const svc = createCapsuleService({ conversationsDir: tmpDir });
    const missing = svc.getSnapshot('99999999-2222-3333-4444-555555555555');
    assert.equal(missing.found, false);

    const snap = svc.getSnapshot(convId, { showTurnMetrics: true });
    assert.equal(snap.ok, true);
    assert.equal(snap.found, true);
    assert.equal(snap.contextTokens, 100000);
    assert.equal(snap.maxContextTokens, 200000);
    assert.equal(snap.cachedIn, 88000);
    assert.equal(snap.uncachedIn, 12000);
    assert.equal(Math.round(snap.generation.tps), 100);

    // RPC dispatcher routing without calling telemetrySubsystem
    const resolved = [];
    const entry = {
      ws: { send: () => {} },
      targetId: 'page-1',
      mainFrameId: 1,
      contextFrames: new Map([[1, { frameId: 1, isDefault: true, type: 'default' }]]),
      sidebarDocument: 1,
      isPrimaryHost: true,
      session: {
        closed: false,
        send: async (_method, params) => {
          resolved.push(params?.expression || '');
          return {};
        },
      },
    };
    let hakimiCalled = false;
    const dispatcher = new RpcDispatcher({
      getCdp: () => ({ PRISM_PLUS_BINDING: '__agPrismPlusCall' }),
      channelOrchestrator: { services: { ensureCapsuleService: () => svc } },
      telemetrySubsystem: { ensureMetricsCollector: () => { hakimiCalled = true; } },
    });
    await dispatcher.handleBindingCall(entry, {
      name: '__agPrismPlusCall',
      payload: JSON.stringify({ id: 7, action: 'get-capsule-snapshot', conversationId: convId }),
      executionContextId: 1,
    });
    assert.equal(hakimiCalled, false);
    assert.ok(resolved[0].includes('"contextTokens":100000'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('capsule-deck-client computes Context %/Cache color/Queue wait freeze/Error alerts cleanly without quota pills', () => {
  const now = Date.now();
  const baseSnap = {
    found: true,
    contextTokens: 156000,
    maxContextTokens: 200000,
    cachedIn: 140000,
    uncachedIn: 16000,
    turn0Tokens: 20000,
    totalThinkingTokens: 12000,
    totalOutputTokens: 8000,
    lastStepEpochMs: now - 3.5 * 60 * 1000,
    requestError: { kind: 'none' },
    turnSpeed: { hasActiveStep: false, completedAtMs: now - 2000, generation: { tps: 32.4, ttft: 1.2, duration: 5.0 } },
    turnQueue: {
      waits: [34],
      waitingSinceMs: now - 42000,
      hasActiveTool: false,
      hasStreamingPlanner: false,
      turnTerminal: false,
      hasPendingPlanner: true,
    },
  };

  const vm = capsuleDeck.computeCapsuleViewModel(baseSnap, { language: 'zh-CN', capsuleContextWarnPct: 75, capsuleQueueWarnSec: 30 }, now, true);
  assert.equal(vm.pct, 78);
  assert.equal(vm.contextTone, 'warning');
  assert.equal(vm.cacheState, 'warn');
  assert.equal(vm.speedTone, 'fast');
  assert.equal(vm.alert.visible, true);
  assert.equal(vm.alert.mode, 'queue');
  assert.match(vm.alert.label, /^等待×2 42s$/);

  // Active tool freezes live wait so only historical slow waits remain
  const toolSnap = { ...baseSnap, turnQueue: { ...baseSnap.turnQueue, hasActiveTool: true, waits: [] } };
  const vmTool = capsuleDeck.computeCapsuleViewModel(toolSnap, { language: 'zh-CN', capsuleQueueWarnSec: 30 }, now, true);
  assert.equal(vmTool.alert.visible, false);

  // Cold cache >= 4m and error overrides wait alert
  const errSnap = {
    ...baseSnap,
    lastStepEpochMs: now - 5 * 60 * 1000,
    requestError: { kind: 'rate_limited', retryAfterSec: 9, diagnostic: 'HTTP 429' },
  };
  const vmErr = capsuleDeck.computeCapsuleViewModel(errSnap, { language: 'zh-CN' }, now, false);
  assert.equal(vmErr.cacheState, 'cold');
  assert.equal(vmErr.alert.mode, 'error');
  assert.equal(vmErr.alert.label, '429 限流');
  assert.match(vmErr.alert.detail, /9s/);
});

test('partitions-host groups conversations cleanly into Pinned -> Project Folders -> Non-Project with zero duplication', () => {
  assert.equal(partitionsHost.extractFolderNameFromUri('file:///c%3A/workspaces/%E6%8F%92%E4%BB%B6/'), '插件');
  assert.equal(partitionsHost.extractFolderNameFromUri('c:\\workspaces\\学习\\algo'), 'algo');

  const projects = [
    { id: 'proj-plugin', name: '插件', pathKeys: ['c:/workspaces/插件'] },
    { id: 'proj-study', name: '学习', pathKeys: ['c:/workspaces/学习'] },
  ];
  const summaries = new Map([
    ['c-pin', { summary: 'Pinned Task', lastModifiedTime: 100, annotations: { pinned: true }, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c%3A/workspaces/%E6%8F%92%E4%BB%B6' }] }],
    ['c-p1', { summary: 'Older Plugin Chat', lastModifiedTime: 200, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c%3A/workspaces/%E6%8F%92%E4%BB%B6' }] }],
    ['c-p2', { summary: 'Newer Plugin Chat', lastModifiedTime: 500, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c%3A/workspaces/%E6%8F%92%E4%BB%B6' }] }],
    ['c-study', { summary: 'Study Chat', lastModifiedTime: 300, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c%3A/workspaces/%E5%AD%A6%E4%B9%A0' }] }],
    ['c-nonproj', { summary: 'Loose Chat', lastModifiedTime: 400, workspaces: [] }],
    ['c-arch', { summary: 'Archived Chat', lastModifiedTime: 900, deleted: false, annotations: { archived: true }, workspaces: [] }],
    ['c-sub', { summary: 'Subagent', lastModifiedTime: 999, trajectoryMetadata: { parentConversationId: 'c-p2' }, workspaces: [] }],
  ]);

  const grouped = partitionsHost.groupVisibleConversations(summaries, projects, 'Untitled');
  assert.deepEqual(grouped.pinned.map((c) => c.cascadeId), ['c-pin']);
  assert.deepEqual(grouped.projectFolders.map((f) => [f.folderName, f.convs.map((c) => c.cascadeId)]), [
    ['插件', ['c-p2', 'c-p1']],
    ['学习', ['c-study']],
  ]);
  assert.deepEqual(grouped.nonProject.map((c) => c.cascadeId), ['c-nonproj']);
});

function createMiniDom() {
  const matchSel = (el, sel) => {
    const s = sel.trim();
    if (!el || el.nodeType !== 1 || !s) return false;
    if (s.includes(':not(')) {
      const idx = s.indexOf(':not(');
      const base = s.slice(0, idx);
      const neg = s.slice(idx + 5, -1);
      return (!base || matchSel(el, base)) && !matchSel(el, neg);
    }
    if (s.endsWith(':first-child')) {
      const base = s.slice(0, -12);
      return (!base || matchSel(el, base)) && el.parentElement?.children?.[0] === el;
    }
    const brIdx = s.indexOf('[');
    if (brIdx > 0) {
      return matchSel(el, s.slice(0, brIdx)) && matchSel(el, s.slice(brIdx));
    }
    if (s.startsWith('#')) return el.id === s.slice(1);
    if (s.startsWith('.')) return el.classList.contains(s.slice(1));
    const attrM = s.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
    if (attrM) return attrM[2] !== undefined ? el.getAttribute(attrM[1]) === attrM[2] : el.hasAttribute(attrM[1]);
    return el.tagName === s.toUpperCase();
  };
  const findAll = (root, sel, out = []) => {
    const parts = sel.split(',').map((p) => p.trim()).filter(Boolean);
    const walk = (n) => {
      for (const ch of n.children || []) {
        if (parts.some((p) => matchSel(ch, p))) out.push(ch);
        walk(ch);
      }
    };
    walk(root);
    return out;
  };
  function makeEl(tag, id = '') {
    const attrs = {};
    const classes = new Set();
    let _html = '';
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id,
      hidden: false,
      children: [],
      parentElement: null,
      style: { setProperty: () => {}, removeProperty: () => {}, getPropertyValue: () => '' },
      listeners: {},
      get isConnected() { return Boolean(this.parentElement); },
      get firstChild() { return this.children[0] || null; },
      get nextElementSibling() {
        const siblings = this.parentElement?.children || [];
        const idx = siblings.indexOf(this);
        return idx >= 0 ? siblings[idx + 1] || null : null;
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: {
        add: (...a) => a.forEach((c) => classes.add(c)),
        remove: (...a) => a.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      setAttribute: (k, v) => { attrs[k] = String(v); if (k === 'id') el.id = String(v); },
      getAttribute: (k) => (k === 'id' ? el.id : Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      removeAttribute: (k) => { delete attrs[k]; },
      appendChild: (ch) => {
        if (ch.parentElement) ch.parentElement.children = ch.parentElement.children.filter((x) => x !== ch);
        ch.parentElement = el;
        el.children.push(ch);
        return ch;
      },
      insertBefore: (ch, ref) => {
        if (!ref) return el.appendChild(ch);
        if (ch.parentElement) ch.parentElement.children = ch.parentElement.children.filter((x) => x !== ch);
        ch.parentElement = el;
        const i = el.children.indexOf(ref);
        if (i >= 0) el.children.splice(i, 0, ch);
        else el.children.push(ch);
        return ch;
      },
      remove: () => {
        if (el.parentElement) {
          el.parentElement.children = el.parentElement.children.filter((x) => x !== el);
          el.parentElement = null;
        }
      },
      addEventListener: (ev, fn) => { (el.listeners[ev] ||= []).push(fn); },
      removeEventListener: (ev, fn) => {
        if (!el.listeners[ev]) return;
        el.listeners[ev] = el.listeners[ev].filter((f) => f !== fn);
      },
      dispatchEvent: (ev, payload = {}) => {
        for (const fn of [...(el.listeners[ev] || [])]) {
          fn({ target: el, preventDefault: () => {}, stopPropagation: () => {}, ...payload });
        }
      },
      dispatchClick: () => {
        for (const fn of [...(el.listeners.click || [])]) fn({ target: el, preventDefault: () => {}, stopPropagation: () => {} });
      },
      querySelector: (s) => findAll(el, s)[0] || null,
      querySelectorAll: (s) => findAll(el, s),
      compareDocumentPosition: (other) => {
        const siblings = el.parentElement?.children || [];
        return siblings.indexOf(other) < siblings.indexOf(el) ? 2 : 4;
      },
      get innerHTML() { return _html; },
      set innerHTML(v) {
        _html = String(v || '');
        el.children = [];
        // Parse key template elements used in tests
        if (_html.includes('data-opp-el="grpCtx"')) {
          const gCtx = makeEl('div'); gCtx.className = 'opp-cap-grp'; gCtx.setAttribute('data-opp-el', 'grpCtx');
          const cPill = makeEl('button'); cPill.className = 'opp-cap-pill'; cPill.setAttribute('data-opp-el', 'ctxPill');
          const cVal = makeEl('span'); cVal.className = 'opp-cap-val'; cVal.setAttribute('data-opp-k', 'ctxVal');
          const cCache = makeEl('span'); cCache.className = 'opp-cap-cache'; cCache.setAttribute('data-opp-el', 'cacheInline'); cCache.hidden = true;
          const cSpd = makeEl('span'); cSpd.className = 'opp-cap-speed'; cSpd.setAttribute('data-opp-el', 'speedInline'); cSpd.hidden = true;
          const sDot = makeEl('span'); sDot.className = 'opp-cap-sdot';
          const sTxt = makeEl('span'); sTxt.setAttribute('data-opp-k', 'speedText');
          cSpd.appendChild(sDot); cSpd.appendChild(sTxt);
          cPill.appendChild(cVal); cPill.appendChild(cCache); cPill.appendChild(cSpd);
          const cPop = makeEl('div'); cPop.className = 'opp-cap-pop'; cPop.setAttribute('data-opp-el', 'ctxPop'); cPop.hidden = true;
          gCtx.appendChild(cPill); gCtx.appendChild(cPop);
          const gAlt = makeEl('div'); gAlt.className = 'opp-cap-grp'; gAlt.setAttribute('data-opp-el', 'grpAlert'); gAlt.hidden = true;
          const aPill = makeEl('button'); aPill.className = 'opp-cap-pill'; aPill.setAttribute('data-opp-el', 'alertPill');
          const aLbl = makeEl('span'); aLbl.setAttribute('data-opp-k', 'alertLabel');
          aPill.appendChild(aLbl);
          const aPop = makeEl('div'); aPop.className = 'opp-cap-pop'; aPop.setAttribute('data-opp-el', 'alertPop'); aPop.hidden = true;
          gAlt.appendChild(aPill); gAlt.appendChild(aPop);
          el.appendChild(gCtx);
          if (_html.includes('data-opp-el="compactBtn"')) {
            const cmpBtn = makeEl('button'); cmpBtn.className = 'opp-cap-pill opp-cap-compact-btn'; cmpBtn.setAttribute('data-opp-el', 'compactBtn');
            const cmpLbl = makeEl('span'); cmpLbl.className = 'opp-cap-compact-lbl'; cmpLbl.setAttribute('data-opp-k', 'compactLabel');
            cmpBtn.appendChild(cmpLbl);
            el.appendChild(cmpBtn);
          }
          el.appendChild(gAlt);
        }
      },
      textContent: '',
    };
    return el;
  }
  const head = makeEl('head');
  const body = makeEl('body');
  const docEl = makeEl('html');
  docEl.appendChild(head);
  docEl.appendChild(body);
  const docListeners = {};
  const doc = {
    documentElement: docEl,
    head,
    body,
    hidden: false,
    listeners: docListeners,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => findAll(docEl, '#' + id)[0] || null,
    querySelector: (s) => findAll(docEl, s)[0] || null,
    querySelectorAll: (s) => findAll(docEl, s),
    addEventListener: (ev, fn) => { (docListeners[ev] ||= []).push(fn); },
    removeEventListener: (ev, fn) => {
      if (!docListeners[ev]) return;
      docListeners[ev] = docListeners[ev].filter((f) => f !== fn);
    },
    dispatchEvent: (ev, payload = {}) => {
      for (const fn of [...(docListeners[ev] || [])]) {
        fn({ preventDefault: () => {}, stopPropagation: () => {}, ...payload });
      }
    },
  };
  return { doc, makeEl };
}

test('capsule-deck mounts inside composer-footer left group with borderless pills and 4-column breakdown', async () => {
  const { doc, makeEl } = createMiniDom();
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  const modelBtn = makeEl('button'); modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footerLeft.appendChild(modelBtn);
  const footerRight = makeEl('div'); footerRight.className = 'shrink-0';
  footer.appendChild(footerLeft);
  footer.appendChild(footerRight);
  doc.body.appendChild(footer);

  const convId = '11111111-2222-4333-8444-555555555555';
  let bridgeCalled = 0;
  const win = {
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    __agPrismPlusBridge: {
      call: async () => {
        bridgeCalled += 1;
        return {
          ok: true,
          found: true,
          contextTokens: 80000,
          maxContextTokens: 200000,
          cachedIn: 60000,
          uncachedIn: 20000,
          turn0Tokens: 10000,
          totalThinkingTokens: 5000,
          totalOutputTokens: 3000,
          lastStepEpochMs: Date.now() - 10000,
          requestError: { kind: 'none' },
        };
      },
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck(
    { language: 'zh-CN', capsuleDeckEnabled: true },
    { document: doc, window: win }
  );
  await new Promise((r) => setTimeout(r, 20));
  try {
    const strip = doc.getElementById('opp-capsule-strip');
    assert.ok(strip, 'strip mounted');
    assert.equal(bridgeCalled > 0, true, 'capsule snapshot bridge called');
    assert.equal(strip.parentElement, footerLeft, 'strip mounts inside footer > div:first-child before send controls');
    const styleEl = doc.getElementById('opp-capsule-style');
    assert.match(styleEl.textContent, /border:none;background:transparent/);
    assert.match(styleEl.textContent, /grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
    const ctxPop = doc.getElementById('opp-capsule-pop-ctx');
    assert.ok(ctxPop, 'ctxPop mounted in document');
    assert.equal(ctxPop.parentElement, doc.body, 'ctxPop portaled to document.body');
    assert.match(ctxPop.innerHTML, /class="opp-cap-rows"/);
    assert.match(ctxPop.innerHTML, /class="opp-cap-col"/);
    assert.match(ctxPop.innerHTML, /40%.*80k \/ 200k/);
    assert.doesNotMatch(ctxPop.innerHTML, /quota/i);
  } finally {
    handle.destroy();
  }
});

test('capsule-deck portals popovers to document.body with high z-index, clamps fixed coords, handles hover/outside/Esc, and cleans up on destroy', async () => {
  const { doc, makeEl } = createMiniDom();
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  const modelBtn = makeEl('button'); modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footerLeft.appendChild(modelBtn);
  footer.appendChild(footerLeft);
  doc.body.appendChild(footer);

  const outsideEl = makeEl('div'); outsideEl.id = 'outside-zone';
  doc.body.appendChild(outsideEl);

  const convId = '22222222-3333-4444-8555-666666666666';
  const winListeners = {};
  const win = {
    innerWidth: 1000,
    innerHeight: 800,
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    addEventListener: (ev, fn) => { (winListeners[ev] ||= []).push(fn); },
    removeEventListener: (ev, fn) => {
      if (!winListeners[ev]) return;
      winListeners[ev] = winListeners[ev].filter((f) => f !== fn);
    },
    dispatchEvent: (ev, payload = {}) => {
      for (const fn of [...(winListeners[ev] || [])]) fn(payload);
    },
    __agPrismPlusBridge: {
      call: async () => ({
        ok: true,
        found: true,
        contextTokens: 120000,
        maxContextTokens: 200000,
        cachedIn: 90000,
        uncachedIn: 30000,
        turn0Tokens: 12000,
        totalThinkingTokens: 8000,
        totalOutputTokens: 4000,
        lastStepEpochMs: Date.now() - 10000,
        requestError: { kind: 'rate_limited', retryAfterSec: 15, diagnostic: 'HTTP 429' },
      }),
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck(
    { language: 'zh-CN', capsuleDeckEnabled: true },
    { document: doc, window: win }
  );
  await new Promise((r) => setTimeout(r, 20));

  try {
    const strip = doc.getElementById('opp-capsule-strip');
    const ctxPop = doc.getElementById('opp-capsule-pop-ctx');
    const alertPop = doc.getElementById('opp-capsule-pop-alert');
    const styleEl = doc.getElementById('opp-capsule-style');
    const ctxPill = strip.querySelector('[data-opp-el="ctxPill"]');
    const alertPill = strip.querySelector('[data-opp-el="alertPill"]');
    const ctxGrp = strip.querySelector('[data-opp-el="grpCtx"]');

    // 1. Portaled directly on document.body, detached from #opp-capsule-strip
    assert.ok(ctxPop && alertPop, 'both portal popovers created');
    assert.equal(ctxPop.parentElement, doc.body);
    assert.equal(alertPop.parentElement, doc.body);
    assert.equal(strip.querySelector('.opp-cap-pop'), null, 'no .opp-cap-pop left inside #opp-capsule-strip');
    assert.equal(ctxPop.getAttribute('data-opp-owned'), '1');
    assert.equal(ctxPop.getAttribute('data-opp-capsule-portal'), '1');
    assert.equal(alertPop.getAttribute('data-opp-owned'), '1');
    assert.equal(alertPop.getAttribute('data-opp-capsule-portal'), '1');

    // 2. CSS rules support portal selector, light theme, and z-index:2147483500 (> 2147483000)
    assert.match(styleEl.textContent, /\.opp-cap-pop\[data-opp-capsule-portal="1"\]/);
    assert.match(styleEl.textContent, /html\[data-ag-cs-theme='light'\] \.opp-cap-pop/);
    assert.match(styleEl.textContent, /z-index:2147483500/);
    assert.equal(capsuleDeck.POP_Z_INDEX > 2147483000, true);

    // 3. Fixed positioning via trigger getBoundingClientRect() + right-edge & left-edge overflow clamping
    let ctxRect = { left: 260, top: 740, right: 340, bottom: 764, width: 80, height: 24 };
    ctxPill.getBoundingClientRect = () => ctxRect;
    ctxPop.getBoundingClientRect = () => ({ left: 0, top: 0, width: 228, height: 180 });
    ctxPill.dispatchClick();
    assert.equal(ctxPop.hidden, false);
    assert.equal(ctxPop.style.position, 'fixed');
    assert.equal(ctxPop.style.zIndex, '2147483500');
    assert.equal(ctxPop.style.left, '260px');
    assert.equal(ctxPop.style.bottom, '68px'); // 800 - 740 + 8

    // Near right edge -> clamp left to vw - popWidth - 8 = 1000 - 228 - 8 = 764px on resize
    ctxRect = { left: 910, top: 720, right: 990, bottom: 744, width: 80, height: 24 };
    win.dispatchEvent('resize');
    assert.equal(ctxPop.style.left, '764px');
    assert.equal(ctxPop.style.bottom, '88px'); // 800 - 720 + 8

    // Near left edge -> clamp left to 8px on capture-phase scroll
    ctxRect = { left: -30, top: 700, right: 50, bottom: 724, width: 80, height: 24 };
    doc.dispatchEvent('scroll');
    assert.equal(ctxPop.style.left, '8px');
    assert.equal(ctxPop.style.bottom, '108px'); // 800 - 700 + 8

    // Alert popover uses 240px width clamping
    alertPill.getBoundingClientRect = () => ({ left: 880, top: 750, right: 950, bottom: 774, width: 70, height: 24 });
    alertPill.dispatchClick();
    assert.equal(ctxPop.hidden, true);
    assert.equal(alertPop.hidden, false);
    assert.equal(alertPop.style.left, '752px'); // 1000 - 240 - 8
    assert.equal(alertPop.style.bottom, '58px'); // 800 - 750 + 8

    // 4. Click inside portal popover stays open; click outside closes; Esc closes
    const insideChild = makeEl('span');
    alertPop.appendChild(insideChild);
    doc.dispatchEvent('click', { target: insideChild });
    assert.equal(alertPop.hidden, false, 'clicking inside portal popover does not close it');

    doc.dispatchEvent('click', { target: outsideEl });
    assert.equal(alertPop.hidden, true, 'clicking outside closes portal popover');

    // Esc closes pinned popover
    ctxPill.dispatchClick();
    assert.equal(ctxPop.hidden, false);
    doc.dispatchEvent('keydown', { key: 'Escape' });
    assert.equal(ctxPop.hidden, true, 'Escape closes open popover');

    // 5. Hover keep-alive from capsule into portal popover across the 8px gap
    ctxGrp.dispatchEvent('mouseenter');
    assert.equal(ctxPop.hidden, false);
    ctxGrp.dispatchEvent('mouseleave');
    ctxPop.dispatchEvent('mouseenter');
    await new Promise((r) => setTimeout(r, 170));
    assert.equal(ctxPop.hidden, false, 'moving mouse into portal popover keeps it open');
    ctxPop.dispatchEvent('mouseleave');
    await new Promise((r) => setTimeout(r, 170));
    assert.equal(ctxPop.hidden, true, 'leaving portal popover closes it after grace delay');
  } finally {
    handle.destroy();
  }

  // 6. destroy() removes portal popovers from document.body and clears global listeners
  assert.equal(doc.getElementById('opp-capsule-strip'), null);
  assert.equal(doc.getElementById('opp-capsule-pop-ctx'), null);
  assert.equal(doc.getElementById('opp-capsule-pop-alert'), null);
  assert.equal(doc.querySelectorAll('[data-opp-capsule-portal="1"]').length, 0);
  assert.equal((doc.listeners.click || []).length, 0);
  assert.equal((doc.listeners.keydown || []).length, 0);
  assert.equal((doc.listeners.scroll || []).length, 0);
  assert.equal((winListeners.resize || []).length, 0);
  assert.equal((winListeners.scroll || []).length, 0);
});

test('orch-crystal-panel renders clickable dk-orch-btn switch above effort slider without data-ag-orch-p collision', () => {
  const { doc, makeEl } = createMiniDom();
  const panel = makeEl('div'); panel.setAttribute('data-testid', 'model-selector-panel');
  const sec = makeEl('div'); sec.className = 'ces-ag-section';
  const effortRow = makeEl('div'); effortRow.className = 'ces-ag-effort-row';
  const track = makeEl('div'); track.className = 'ces-track';
  effortRow.appendChild(track);
  sec.appendChild(effortRow);
  panel.appendChild(sec);
  doc.body.appendChild(panel);

  let active = true;
  let toggleCalls = 0;
  const origDoc = globalThis.document;
  const origApi = globalThis.AntigravityCodexEffortSlider;
  globalThis.document = doc;
  globalThis.AntigravityCodexEffortSlider = {
    getOrchestratorState: () => ({ available: true, active, activeModelName: 'claude opus 4.6' }),
    toggleOrchestrator: () => { toggleCalls += 1; active = !active; return { ok: true, active }; },
  };
  try {
    const ctrl = orchCrystalPanel.createOrchCrystalPanelController({
      crystalPrismCore: null,
      getCrystalPrismCore: () => null,
      isDestroyed: () => false,
      isZh: () => true,
      isDarkTheme: () => true,
      motionReduced: () => true,
      getMinFrameGapMs: () => 16,
      canMountRealCanvas: () => false,
      getLastPointerPos: () => null,
      setAttrIfChanged: (e, k, v) => e.setAttribute(k, v),
      getCfg: () => ({ effortSliderModule: 'on' }),
      readButtonLabelWithoutGlyph: (e) => e?.textContent || '',
      stripTranslatedEffortSuffix: (s) => String(s || ''),
      syncModelMenuAttrs: () => {},
      clearPanelRowGlyphs: () => {},
    });

    ctrl.syncModelSelectorPanel();
    const orchBar = panel.querySelector('[data-testid="orchestrator-effort-bar"]');
    assert.ok(orchBar, 'orchestrator-effort-bar created');
    assert.equal(orchBar.getAttribute('data-row-hidden'), 'false');
    assert.equal(sec.children[0], orchBar, 'orchestrator pill renders above .ces-ag-effort-row');
    assert.equal(effortRow.hasAttribute('data-ag-orch-p'), false, 'effort slider keeps spark rendering without data-ag-orch-p');

    const btn = orchBar.querySelector('.dk-orch-btn');
    assert.ok(btn);
    assert.equal(btn.getAttribute('role'), 'switch');
    assert.equal(btn.getAttribute('data-style'), 'theme3d');
    assert.equal(btn.getAttribute('data-shape'), 'claude');
    assert.equal(btn.getAttribute('aria-checked'), 'true');

    btn.dispatchClick();
    assert.equal(toggleCalls, 1);
    ctrl.syncModelSelectorPanel();
    assert.equal(btn.getAttribute('aria-checked'), 'false');
    assert.equal(orchBar.getAttribute('data-row-hidden'), 'false', 'capsule stays visible when Orchestrator is OFF');
    ctrl.teardownCrystalMount();
  } finally {
    if (origDoc === undefined) delete globalThis.document; else globalThis.document = origDoc;
    if (origApi === undefined) delete globalThis.AntigravityCodexEffortSlider; else globalThis.AntigravityCodexEffortSlider = origApi;
  }
});

test('style.css hides redundant model-selector-orchestrator row when capsule switch is visible', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.match(
    css,
    /&:has\(\[data-testid="orchestrator-effort-bar"\]:not\(\[data-row-hidden="true"\]\)\)\s+\[data-testid="model-selector-orchestrator"\]\{display:none!important\}/
  );
});

test('capsule-deck renders compact button & popover actions with safe /compact chip handling', async () => {
  const { doc, makeEl } = createMiniDom();
  const composer = makeEl('div'); composer.className = 'surface-composer';
  const ed = makeEl('div'); ed.setAttribute('data-lexical-editor', 'true'); ed.setAttribute('contenteditable', 'true');
  const sendBtn = makeEl('button'); sendBtn.setAttribute('data-testid', 'input-send-button');
  let sendClicks = 0;
  sendBtn.click = () => { sendClicks += 1; };
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  footer.appendChild(footerLeft);
  composer.appendChild(ed);
  composer.appendChild(sendBtn);
  composer.appendChild(footer);
  doc.body.appendChild(composer);

  const convId = '33333333-4444-4555-8666-777777777777';
  const win = {
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    __agPrismPlusBridge: {
      call: async () => ({
        ok: true,
        found: true,
        contextTokens: 90000,
        maxContextTokens: 200000,
        cachedIn: 50000,
        uncachedIn: 40000,
        lastStepEpochMs: Date.now() - 5000,
        requestError: { kind: 'none' },
      }),
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck(
    { language: 'zh-CN', capsuleDeckEnabled: true },
    { document: doc, window: win, compactPollLimit: 2, compactDelayMs: 5, compactVerifyMs: 5 }
  );
  await new Promise((r) => setTimeout(r, 20));
  try {
    const strip = doc.getElementById('opp-capsule-strip');
    const ctxPop = doc.getElementById('opp-capsule-pop-ctx');
    assert.ok(strip.querySelector('[data-opp-el="compactBtn"]'), 'compactBtn mounted in strip');
    assert.match(ctxPop.innerHTML, /data-opp-act="compact-now"/);
    assert.match(ctxPop.innerHTML, /data-opp-act="compact-guide"/);

    // 1. Without native slash menu, refuse to blindly send plain text "/compact"
    const rNoMenu = await handle.triggerCompact('auto');
    assert.equal(rNoMenu.ok, false);
    assert.equal(rNoMenu.outcome, 'menu-not-found');
    assert.equal(sendClicks, 0);
    assert.match(ed.textContent, /^\/compact\s*/);

    // 2. Guide mode fills prefix without sending even when menu option converts into chip
    const listbox = makeEl('div'); listbox.setAttribute('role', 'listbox');
    const opt = makeEl('div'); opt.setAttribute('role', 'option'); opt.textContent = '/compact';
    opt.click = () => {
      listbox.remove();
      const chip = makeEl('span'); chip.setAttribute('data-lexical-slash-command', 'true'); chip.textContent = '/compact';
      ed.textContent = '';
      ed.appendChild(chip);
    };
    listbox.appendChild(opt);
    doc.body.appendChild(listbox);
    ed.textContent = '';
    const rGuide = await handle.triggerCompact('guide');
    assert.equal(rGuide.ok, true);
    assert.equal(rGuide.outcome, 'filled');
    assert.equal(sendClicks, 0);

    // 3. Auto mode with existing active chip sends immediately
    const rSent = await handle.triggerCompact('auto');
    assert.equal(rSent.ok, true);
    assert.equal(rSent.outcome, 'reused-chip-sent');
    assert.equal(sendClicks, 1);

    // 4. Fresh auto mode hitting slash option -> chip -> send
    ed.children = [];
    ed.textContent = '';
    doc.body.appendChild(listbox);
    const rAuto = await handle.triggerCompact('auto');
    assert.equal(rAuto.ok, true);
    assert.equal(rAuto.outcome, 'sent');
    assert.equal(sendClicks, 2);
  } finally {
    handle.destroy();
  }
});

test('capsule-deck handles live Antigravity DOM: inner option click, Lexical mention node, and delayed send-button unlock', async () => {
  const { doc, makeEl } = createMiniDom();
  const composer = makeEl('div'); composer.className = 'surface-composer';
  const ed = makeEl('div'); ed.setAttribute('data-lexical-editor', 'true'); ed.setAttribute('contenteditable', 'true');
  const nodeMap = new Map();
  ed.__lexicalEditor = {
    getEditorState: () => ({
      _nodeMap: nodeMap,
      read: (fn) => fn(),
    }),
  };
  const sendBtn = makeEl('button');
  sendBtn.setAttribute('data-testid', 'send-button');
  sendBtn.disabled = true;
  let sendClicks = 0;
  sendBtn.click = () => { if (!sendBtn.disabled) sendClicks += 1; };
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  footer.appendChild(footerLeft);
  composer.appendChild(ed);
  composer.appendChild(sendBtn);
  composer.appendChild(footer);
  doc.body.appendChild(composer);

  const convId = '44444444-5555-6666-7777-888888888888';
  const win = {
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    __agPrismPlusBridge: {
      call: async () => ({
        ok: true,
        found: true,
        contextTokens: 120000,
        maxContextTokens: 200000,
        cachedIn: 60000,
        uncachedIn: 60000,
        lastStepEpochMs: Date.now() - 3000,
        requestError: { kind: 'none' },
      }),
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck(
    { language: 'zh-CN', capsuleDeckEnabled: true },
    { document: doc, window: win, compactPollLimit: 2, compactDelayMs: 5, compactVerifyMs: 5 }
  );
  await new Promise((r) => setTimeout(r, 20));
  try {
    const listbox = makeEl('div'); listbox.setAttribute('role', 'listbox');
    const optWrapper = makeEl('div'); optWrapper.setAttribute('role', 'option'); optWrapper.setAttribute('aria-selected', 'true');
    let outerClicked = 0;
    let innerClicked = 0;
    optWrapper.click = () => { outerClicked += 1; };
    const innerRow = makeEl('button');
    innerRow.setAttribute('data-hover-option-key', 'compact-item');
    innerRow.textContent = '/compact';
    innerRow.click = () => {
      innerClicked += 1;
      listbox.remove();
      const plainChip = makeEl('span');
      plainChip.textContent = '/compact';
      ed.textContent = '';
      ed.appendChild(plainChip);
      nodeMap.set('n1', {
        getType: () => 'contextScopeItemMention',
        getTrigger: () => '/',
        getValue: () => 'compact',
        getTextContent: () => '/compact',
      });
      setTimeout(() => { sendBtn.disabled = false; }, 0);
    };
    optWrapper.appendChild(innerRow);
    listbox.appendChild(optWrapper);
    doc.body.appendChild(listbox);

    const res = await handle.triggerCompact('auto');
    assert.equal(innerClicked, 1, 'must click inner interactive option child');
    assert.equal(outerClicked, 0, 'must not rely on outer div[role=option] click');
    assert.equal(res.ok, true);
    assert.equal(res.outcome, 'sent');
    assert.equal(sendClicks, 1, 'must wait for [data-testid=send-button] unlock and click it');
  } finally {
    handle.destroy();
  }
});

test('capsule-deck exposes destroyed flag, clears zombie global on destroy, and builder tags hash', async () => {
  const { doc } = createMiniDom();
  const win = {
    location: { href: 'https://local/c/conv-zombie-001', pathname: '/c/conv-zombie-001', search: '', hash: '' },
    setInterval: () => 1,
    clearInterval: () => {},
  };
  const handle = capsuleDeck.mountCapsuleDeck({ capsuleDeckEnabled: true, language: 'zh-CN' }, { document: doc, window: win });
  win.__agPrismTelemetry = handle;
  assert.equal(handle.getState().destroyed, false);
  handle.destroy();
  assert.equal(handle.getState().destroyed, true);
  assert.equal(win.__agPrismTelemetry, undefined, 'destroy() must clear matching window.__agPrismTelemetry');

  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const { extractTargetCodeHash } = await import('../src/daemon/channel-coordinator.mjs');
  const expr = cdp.buildTelemetryChannelExpression(
    { ...cdp.createFreshInstallConfig(), capsuleDeckEnabled: true, telemetryModule: 'auto' },
    { noDiskCache: true }
  );
  assert.ok(extractTargetCodeHash(expr), 'telemetry expression must carry tagged code hash');
  assert.ok(expr.includes('getState?.()?.destroyed'), 'telemetry reuse check must reject destroyed zombie instances');
});

test('channel-health-probe recognizes #opp-capsule-strip so healthy pages do not loop needsDashboardSync', () => {
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const probeExpr = cdp.buildPageHealthProbeExpression();
  const runProbe = (hasStrip) => {
    const sandbox = {
      window: { __agPrism: { codeHash: 'h', getState: () => ({ cfg: { telemetryModule: 'auto' } }) } },
      globalThis: null,
      location: { href: 'http://localhost/' },
      document: {
        readyState: 'complete',
        title: 'Antigravity',
        documentElement: { getAttribute: () => '' },
        body: { classList: { contains: () => true } },
        getElementById: (id) => (hasStrip && id === 'opp-capsule-strip' ? { id } : null),
        querySelector: (sel) => (sel.includes('model-selector-trigger') ? {} : null),
      },
    };
    sandbox.globalThis = sandbox;
    return vm.runInNewContext(probeExpr, sandbox);
  };
  assert.equal(runProbe(false).needsDashboardSync, true);
  assert.equal(runProbe(true).needsDashboardSync, false);
});

test('capsule-deck emits zero redundant setAttribute mutations on steady-state refresh', async () => {
  const { doc, makeEl } = createMiniDom();
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  const modelBtn = makeEl('button'); modelBtn.setAttribute('data-testid', 'model-selector-trigger');
  footerLeft.appendChild(modelBtn);
  footer.appendChild(footerLeft);
  doc.body.appendChild(footer);

  let attrWrites = 0;
  let hiddenWrites = 0;
  const origCreate = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    const origSetAttr = el.setAttribute;
    el.setAttribute = (k, v) => {
      attrWrites += 1;
      return origSetAttr(k, v);
    };
    let hVal = Boolean(el.hidden);
    Object.defineProperty(el, 'hidden', {
      configurable: true,
      get: () => hVal,
      set: (v) => {
        hiddenWrites += 1;
        hVal = Boolean(v);
      },
    });
    return el;
  };

  const convId = '44444444-5555-4666-8777-888888888888';
  const fixedNow = Date.now() - 10000;
  const win = {
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    __agPrismPlusBridge: {
      call: async () => ({
        ok: true,
        found: true,
        contextTokens: 60000,
        maxContextTokens: 200000,
        cachedIn: 45000,
        uncachedIn: 15000,
        turn0Tokens: 8000,
        totalThinkingTokens: 4000,
        totalOutputTokens: 2000,
        lastStepEpochMs: fixedNow,
        requestError: { kind: 'none' },
      }),
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck(
    { language: 'zh-CN', capsuleDeckEnabled: true },
    { document: doc, window: win }
  );
  await new Promise((r) => setTimeout(r, 25));
  try {
    assert.ok(attrWrites > 0, 'initial mount sets required attributes');
    attrWrites = 0;
    hiddenWrites = 0;
    handle.sync({ language: 'zh-CN', capsuleDeckEnabled: true });
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(attrWrites, 0, `expected 0 redundant setAttribute calls on steady-state refresh, got ${attrWrites}`);
    assert.equal(hiddenWrites, 0, `expected 0 redundant hidden writes on steady-state refresh, got ${hiddenWrites}`);
  } finally {
    handle.destroy();
  }
});

test('spark effort slider and orch crystal panel run native vsync rAF without 32/50ms setTimeout caps', () => {
  const sliderSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8');
  const orchSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'orch-crystal-panel.js'), 'utf8');
  assert.doesNotMatch(sliderSrc, /claudeIntensity\s*>=\s*0\.7\s*\?\s*32\s*:\s*50/);
  assert.doesNotMatch(sliderSrc, /_schedCl\s*\(\s*gap\s*\)/);
  assert.match(sliderSrc, /__agPrismPerfCaps\(\)\?\.minFrameGapMs/);
  assert.match(sliderSrc, /if \(idle && iq\) \{ _stopClRaf\(\); return; \}/);
  assert.doesNotMatch(orchSrc, /isMotionHot\?\.\(\)\s*===\s*false\s*\?\s*32\s*:\s*0/);
  assert.match(orchSrc, /const mg = Math\.max\(0, Number\(getMinFrameGapMs\(\)\) \|\| 0\);/);
});

test('capsule-deck setHtmlIfChanged skips innerHTML rewrite even when getter normalizes CSS', async () => {
  const { doc, makeEl } = createMiniDom();
  const footer = makeEl('div'); footer.className = 'agy-composer-footer';
  const footerLeft = makeEl('div'); footerLeft.className = 'flex min-w-0 flex-1';
  footer.appendChild(footerLeft);
  doc.body.appendChild(footer);

  let htmlWrites = 0;
  const origCreate = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    let raw = '';
    Object.defineProperty(el, 'innerHTML', {
      configurable: true,
      get: () => raw.replace(/#d4940a/gi, 'rgb(212, 148, 10)'),
      set: (v) => {
        if (el.id && el.id.startsWith('opp-capsule-pop-')) htmlWrites += 1;
        raw = String(v ?? '');
      },
    });
    return el;
  };

  const convId = '55555555-6666-4777-8888-999999999999';
  const fixedNow = Date.now() - 10000;
  const win = {
    location: { href: `https://local/${convId}`, pathname: `/${convId}`, search: '', hash: '' },
    __agPrismPlusBridge: {
      call: async () => ({
        ok: true, found: true, contextTokens: 40000, maxContextTokens: 200000,
        cachedIn: 30000, uncachedIn: 10000, turn0Tokens: 5000,
        totalThinkingTokens: 2000, totalOutputTokens: 1000,
        lastStepEpochMs: fixedNow, requestError: { kind: 'none' },
      }),
    },
    setInterval: () => 1,
    clearInterval: () => {},
  };

  const handle = capsuleDeck.mountCapsuleDeck({ language: 'zh-CN', capsuleDeckEnabled: true }, { document: doc, window: win });
  await new Promise((r) => setTimeout(r, 25));
  try {
    assert.ok(htmlWrites > 0, 'initial mount writes ctxPop html');
    htmlWrites = 0;
    handle.sync({ language: 'zh-CN', capsuleDeckEnabled: true });
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(htmlWrites, 0, `expected 0 innerHTML writes on steady-state refresh with normalized getter, got ${htmlWrites}`);
  } finally {
    handle.destroy();
  }
});
