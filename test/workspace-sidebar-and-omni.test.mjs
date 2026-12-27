import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BLOCKED_EXTERNAL_EXEC_EXTS as OMNI_BLOCKED_EXTS, OmniServer, WORKSPACE_SIDEBAR_URI } from '../vendor/omni-viewer/omni-server.mjs';
import { BLOCKED_EXTERNAL_EXEC_EXTS as SIDEBAR_BLOCKED_EXTS } from '../sidecars/workspace_sidebar/core.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT_DIR, 'cdp.js'));

const INSTALLED_VENV_PY = path.join(
  os.homedir(),
  '.gemini',
  'config',
  'plugins',
  'obsidian-prism-plus',
  'sidecars',
  'workspace_sidebar',
  '.venv',
  process.platform === 'win32' ? 'Scripts' : 'bin',
  process.platform === 'win32' ? 'python.exe' : 'python'
);
const OFFICE_SCRIPT = path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'office_preview.py');

test('OmniServer bridge returns sidebar metadata and queues safe open requests atomically', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-omni-bridge-'));
  try {
    const queuePath = path.join(tmpDir, 'open-queue.json');
    const sampleFile = path.join(tmpDir, 'notes.md');
    fs.writeFileSync(sampleFile, '# 标题\n内容\n', 'utf8');

    const srv = new OmniServer({ rootDir: ROOT_DIR, queuePath });
    const info = await srv.start();
    assert.equal(srv.running, true);
    assert.equal(info.ok, true);
    assert.equal(info.mode, 'workspace-sidebar-bridge');
    assert.equal(info.baseUrl, WORKSPACE_SIDEBAR_URI);
    assert.ok(typeof info.token === 'string' && info.token.length >= 16);

    const queued = await srv.handleRpcAction('openInWorkspaceSidebar', {
      path: `${sampleFile}#L2-L5`,
      workspaceHint: tmpDir,
    });
    assert.equal(queued.ok, true);
    assert.equal(queued.lineStart, 2);
    assert.equal(queued.lineEnd, 5);
    assert.ok(fs.existsSync(queuePath));
    const parsedQueue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    assert.equal(parsedQueue.path, fs.realpathSync(sampleFile));
    assert.equal(parsedQueue.lineStart, 2);
    assert.equal(parsedQueue.lineEnd, 5);

    const blockedUnc = await srv.handleRpcAction('openInWorkspaceSidebar', {
      path: '\\\\evil-host\\share\\secret.txt',
    });
    assert.equal(blockedUnc.ok, false);
    assert.equal(blockedUnc.blocked, true);

    const envFile = path.join(tmpDir, '.env');
    fs.writeFileSync(envFile, 'SECRET=1\n', 'utf8');
    const blockedEnv = await srv.handleRpcAction('openInWorkspaceSidebar', { path: envFile });
    assert.equal(blockedEnv.ok, false);
    assert.equal(blockedEnv.blocked, true);

    await srv.stop();
    assert.equal(srv.running, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ch2 omni compiled client stays slim (< 40 KB) and all channel budgets pass', () => {
  const report = cdp.getChannelBudgetReport();
  assert.equal(report.ok, true, `Budget check failed: ${JSON.stringify(report.channels)}`);
  const omni = report.channels.find((c) => c.id === 'omni');
  assert.ok(omni, 'omni channel should be present');
  assert.equal(omni.withinBudget, true);
  assert.ok(omni.bytes < 40000, `Expected slimmed omni < 40000 bytes, got ${omni.bytes}`);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'workbench-page.mjs')), false);
  assert.equal(fs.existsSync(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'workbench-i18n-tr.mjs')), false);
});

test('Ch2 omni extracts chat button[title], React Fiber fileUri, and scopes tab focus to side-panel strip', () => {
  const omniClient = require(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'));

  // 1. button[title] local path parsing (excluding side-panel tab strip buttons)
  const chatBtn = {
    tagName: 'BUTTON',
    nodeType: 1,
    textContent: 'main.mjs',
    getAttribute: (k) => (k === 'title' ? 'F:\\插件\\obsidian-prism-plus\\sidecars\\workspace_sidebar\\main.mjs#L10-L20' : null),
    closest(sel) {
      if (sel === 'button[title]') return this;
      return null;
    },
  };
  const chatMeta = omniClient.extractTargetMeta(chatBtn);
  assert.equal(chatMeta.kind, 'file');
  assert.equal(chatMeta.filePath, 'F:\\插件\\obsidian-prism-plus\\sidecars\\workspace_sidebar\\main.mjs');
  assert.equal(chatMeta.lineStart, 10);
  assert.equal(chatMeta.lineEnd, 20);

  const tabStripBtn = {
    ...chatBtn,
    closest(sel) {
      if (sel === 'button[title]') return this;
      if (String(sel).includes('side-panel-tab-strip-scroller')) return {};
      return null;
    },
  };
  assert.equal(omniClient.extractTargetMeta(tabStripBtn), null);

  // 2. React Fiber fileUri extraction for binary-file-no-preview / artifact-pdf-no-preview
  const fakePanel = {
    __reactFiber$abc123: {
      memoizedProps: {},
      return: {
        memoizedProps: { fileUri: 'file:///F:/%E6%8F%92%E4%BB%B6/demo.xlsx' },
        return: null,
      },
    },
  };
  assert.equal(omniClient.readFiberFileHint(fakePanel, 20), 'file:///F:/%E6%8F%92%E4%BB%B6/demo.xlsx');

  // 3. focusWorkspaceSidebarTab clicks side-panel strip tab, NOT chat button with workspace_sidebar path
  let clicked = '';
  const chatRefBtn = {
    tagName: 'BUTTON',
    textContent: 'main.mjs',
    getAttribute: (k) => (k === 'title' ? 'f:\\插件\\obsidian-prism-plus\\sidecars\\workspace_sidebar\\main.mjs' : null),
    closest: () => ({}),
    click: () => { clicked = 'chat-ref'; },
  };
  const chatPillBtn = {
    tagName: 'BUTTON',
    textContent: '文件工作台',
    getAttribute: (k) => (k === 'title' ? '文件工作台' : null),
    closest: () => ({}),
    click: () => { clicked = 'chat-pill'; },
  };
  const auxTabInnerBtn = {
    tagName: 'BUTTON',
    textContent: '文件工作台',
    getAttribute: () => null,
    click: () => { clicked = 'aux-tab'; },
  };
  const auxTabEl = {
    tagName: 'DIV',
    textContent: '文件工作台',
    getAttribute: () => null,
    querySelector: (sel) => (sel === 'button' ? auxTabInnerBtn : null),
    click: () => { clicked = 'aux-tab-div'; },
  };
  const fakeDoc = {
    documentElement: { lang: 'zh-CN', getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel) => (sel === '[data-testid="side-panel-tab-strip-scroller"]' ? {
      querySelectorAll: () => [auxTabEl],
    } : null),
    querySelectorAll: (sel) => (sel === '.agy-aux-tab button, [role="tab"]' ? [chatRefBtn, chatPillBtn] : []),
  };
  const inst = omniClient.createOmniClient({ window: { document: fakeDoc, navigator: { language: 'zh-CN' } }, document: fakeDoc });
  assert.equal(inst._focusWorkspaceSidebarTab(), true);
  assert.equal(clicked, 'aux-tab');
  inst.destroy();
});

test('Ch2 _focusWorkspaceSidebarTab expands collapsed aux sidebar and nudges workspace_sidebar iframe', async () => {
  const omniClient = require(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'));
  const events = [];
  let expanded = 'false';
  const toggleBtn = {
    getAttribute: (k) => (k === 'aria-expanded' ? expanded : null),
    click: () => { events.push('expand-aux'); expanded = 'true'; },
  };
  const auxTabInnerBtn = {
    tagName: 'BUTTON',
    textContent: '文件工作台',
    getAttribute: () => null,
    click: () => { events.push('click-tab'); },
  };
  const auxTabEl = {
    tagName: 'DIV',
    textContent: '文件工作台',
    getAttribute: () => null,
    closest: () => null,
    querySelector: (sel) => (sel === 'button' ? auxTabInnerBtn : null),
  };
  const fakeIframe = {
    getAttribute: (k) => (k === 'title' ? '文件工作台' : k === 'src' ? 'plugin://obsidian-prism-plus--workspace_sidebar-1/' : null),
    contentWindow: { postMessage: (msg) => { events.push(`post:${msg?.type}`); } },
  };
  const fakeDoc = {
    documentElement: { lang: 'zh-CN', getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel) => (sel === '[data-testid="toggle-aux-sidebar"]' ? toggleBtn : null),
    querySelectorAll: (sel) => {
      if (sel === '[data-testid="side-panel-tab-strip-scroller"]') return [{ querySelectorAll: () => [auxTabEl] }];
      if (sel.includes('iframe')) return [fakeIframe];
      return [];
    },
  };
  const inst = omniClient.createOmniClient({ window: { document: fakeDoc, navigator: { language: 'zh-CN' } }, document: fakeDoc });
  assert.equal(inst._focusWorkspaceSidebarTab(), true);
  assert.deepEqual(events, ['expand-aux', 'click-tab', 'post:opp-pending-open']);
  inst.destroy();
});

test('Ch2 _ensureWorkspaceSidebarOpen opens 文件工作台 via overview plugins menu when tab is absent', async () => {
  const omniClient = require(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'));
  const events = [];
  let menuVisible = false;
  const menuItem = {
    tagName: 'BUTTON',
    textContent: '文件工作台',
    getAttribute: () => null,
    closest: () => null,
    click: () => { events.push('click-menu-item'); menuVisible = false; },
  };
  const pluginsTrigger = {
    getAttribute: () => (menuVisible ? 'true' : 'false'),
    click: () => { events.push('click-plugins-row'); menuVisible = true; },
  };
  const fakeDoc = {
    documentElement: { lang: 'zh-CN', getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel) => (sel === '[data-testid="overview-panel-row-plugins"]' ? pluginsTrigger : null),
    querySelectorAll: (sel) => {
      if (menuVisible && sel.includes('[role="menuitem"]')) return [menuItem];
      return [];
    },
  };
  const inst = omniClient.createOmniClient({ window: { document: fakeDoc, navigator: { language: 'zh-CN' } }, document: fakeDoc });
  const ok = await inst._ensureWorkspaceSidebarOpen();
  assert.equal(ok, true);
  assert.deepEqual(events, ['click-plugins-row', 'click-menu-item']);
  inst.destroy();
});

test('Ch2 openFile expands sidebar immediately in parallel with RPC and targets only active conversationId iframe', async () => {
  const omniClient = require(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'));
  const timeline = [];
  let postedToBg = 0;
  let postedActiveMsg = null;
  let rpcPayload = null;
  let resolveRpc = null;
  let expanded = 'false';

  const bgIframe = {
    getAttribute: (k) => (k === 'title' ? '文件工作台' : k === 'src' ? 'plugin://obsidian-prism-plus--workspace_sidebar-1/?conversationId=old-conv' : null),
    getBoundingClientRect: () => ({ width: 0, height: 0 }),
    contentWindow: { postMessage: () => { postedToBg += 1; } },
  };
  const activeIframe = {
    getAttribute: (k) => (k === 'title' ? '文件工作台' : k === 'src' ? 'plugin://obsidian-prism-plus--workspace_sidebar-1/?conversationId=active-conv' : null),
    getBoundingClientRect: () => ({ width: 600, height: 900 }),
    contentWindow: { postMessage: (msg) => { postedActiveMsg = msg; timeline.push(`post:${msg?.id}`); } },
  };
  const toggleBtn = {
    getAttribute: (k) => (k === 'aria-expanded' ? expanded : null),
    click: () => { expanded = 'true'; timeline.push('expand-aux'); },
  };
  const auxTabInnerBtn = {
    tagName: 'BUTTON',
    textContent: '文件工作台',
    getAttribute: () => null,
    click: () => { timeline.push('click-tab'); },
  };
  const auxTabEl = {
    tagName: 'DIV',
    textContent: '文件工作台',
    getAttribute: () => null,
    closest: () => null,
    querySelector: (sel) => (sel === 'button' ? auxTabInnerBtn : null),
  };
  const fakeDoc = {
    documentElement: { lang: 'zh-CN', getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: (sel) => (sel === '[data-testid="toggle-aux-sidebar"]' ? toggleBtn : null),
    querySelectorAll: (sel) => {
      if (sel === '[data-testid="side-panel-tab-strip-scroller"]') return [{ querySelectorAll: () => [auxTabEl] }];
      if (sel.includes('iframe')) return [bgIframe, activeIframe];
      return [];
    },
  };
  const fakeWin = {
    document: fakeDoc,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/c/active-conv' },
    __agPrismOmniBridge: {
      call: (req) => {
        rpcPayload = req;
        timeline.push(`rpc-start:${req.id}`);
        return new Promise((res) => { resolveRpc = res; });
      },
    },
  };
  const inst = omniClient.createOmniClient({ window: fakeWin, document: fakeDoc });
  const openPromise = inst.openFile('f:/插件/obsidian-prism-plus/README.md');
  await new Promise((r) => setTimeout(r, 15));

  // Must expand & postMessage BEFORE RPC resolves!
  assert.equal(expanded, 'true');
  assert.equal(postedToBg, 0);
  assert.ok(postedActiveMsg && postedActiveMsg.id);
  assert.equal(postedActiveMsg.id, rpcPayload.id);
  assert.equal(timeline[0].startsWith('rpc-start:'), true);
  assert.equal(timeline[1], 'expand-aux');
  assert.equal(timeline[2], 'click-tab');
  assert.equal(timeline[3], `post:${rpcPayload.id}`);

  resolveRpc({ ok: true, id: rpcPayload.id });
  const out = await openPromise;
  assert.equal(out.ok, true);
  inst.destroy();
});

test('OmniServer preserves client-supplied id in openInWorkspaceSidebar', async () => {
  const { OmniServer } = await import('../vendor/omni-viewer/omni-server.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-omni-id-'));
  try {
    const sample = path.join(tmpDir, 'note.md');
    fs.writeFileSync(sample, '# hello', 'utf8');
    const qPath = path.join(tmpDir, 'open-queue.json');
    const srv = new OmniServer({ queuePath: qPath });
    const res = await srv.handleRpcAction('openInWorkspaceSidebar', { id: 'op_shared_123', path: sample });
    assert.equal(res.ok, true);
    assert.equal(res.id, 'op_shared_123');
    const q = JSON.parse(fs.readFileSync(qPath, 'utf8'));
    assert.equal(q.id, 'op_shared_123');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Ch18 vtabs-dom binds Antigravity v2.43.0 side-panel-tab-strip-scroller fallback', () => {
  const vtabsDomCode = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'side-panel-vtabs', 'vtabs-dom.js'), 'utf8');
  assert.ok(vtabsDomCode.includes('side-panel-tab-strip-scroller'));
  const vtabsCss = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'side-panel-vtabs', 'vtabs-layout.css'), 'utf8');
  assert.ok(vtabsCss.includes('side-panel-drag-spacer'));

  const mainMain = fs.readFileSync(path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'main.mjs'), 'utf8');
  assert.ok(mainMain.includes('utf16le'));
  assert.ok(!mainMain.includes("execFileAsync('cmd', ['/c', 'start'"));
});

test('office_preview.py parses Chinese + emoji .xlsx cleanly without PYTHONUTF8 env and dispatches .xls', () => {
  if (!fs.existsSync(INSTALLED_VENV_PY)) return;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-office-utf8-'));
  try {
    const xlsxPath = path.join(tmpDir, 'report.xlsx');
    const cleanEnv = { ...process.env };
    delete cleanEnv.PYTHONUTF8;
    delete cleanEnv.PYTHONIOENCODING;

    execFileSync(
      INSTALLED_VENV_PY,
      [
        '-c',
        [
          'import openpyxl, sys',
          'wb = openpyxl.Workbook()',
          'ws = wb.active',
          'ws.title = "季度销售汇总"',
          'ws.append(["项目", "状态", "金额"])',
          'ws.append(["华东区", "✅ 已完成", 1280.5])',
          'wb.save(sys.argv[1])',
        ].join('; '),
        xlsxPath,
      ],
      { env: cleanEnv }
    );

    const out = execFileSync(INSTALLED_VENV_PY, [OFFICE_SCRIPT, xlsxPath], {
      env: cleanEnv,
      encoding: 'utf8',
    });
    const parsed = JSON.parse(out);
    assert.equal(parsed.format, 'xlsx');
    assert.equal(parsed.sheets[0].name, '季度销售汇总');
    assert.equal(parsed.sheets[0].rows[1][1], '✅ 已完成');

    const xlrdVer = execFileSync(INSTALLED_VENV_PY, ['-c', 'import xlrd; print(xlrd.__version__)'], {
      env: cleanEnv,
      encoding: 'utf8',
    }).trim();
    assert.ok(xlrdVer.length > 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Security & UI regressions: openExternal blocklist, omni click stopImmediatePropagation, resolve-open 403, z-index ladder, tooltips, vtabs', async () => {
  // 1. BLOCKED_EXTERNAL_EXEC_EXTS parity & main.mjs guards
  assert.deepEqual(Array.from(SIDEBAR_BLOCKED_EXTS).sort(), Array.from(OMNI_BLOCKED_EXTS).sort());
  const mainSrc = fs.readFileSync(path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'main.mjs'), 'utf8');
  assert.ok(mainSrc.includes('isBlockedExternalExecPath(target)'));
  assert.ok(!mainSrc.includes('registerRoot(dirname(target))'));
  assert.ok(mainSrc.includes('resolveInsideRegisteredRoot'));
  assert.match(mainSrc, /status:\s*res\.status\s*\|\|\s*403/);

  // 2. omni-client.js never falls back to openExternal for script/exec exts and stops immediate propagation on handled file click
  const omniClient = require(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'));
  const rpcCalls = [];
  const docListeners = {};
  const fakeDoc = {
    documentElement: { lang: 'zh-CN', getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', setAttribute: () => {}, remove: () => {} }),
    addEventListener: (t, fn) => { docListeners[t] = fn; },
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const fakeWin = {
    document: fakeDoc,
    navigator: { language: 'zh-CN' },
    __agPrismOmniBridge: {
      call: async (req) => {
        rpcCalls.push(req);
        if (req.action === 'openInWorkspaceSidebar') return { ok: false, error: 'not found' };
        return { ok: true };
      },
    },
  };
  const inst = omniClient.createOmniClient({ window: fakeWin, document: fakeDoc });
  inst.sync({ omniModule: 'on' });

  for (const bad of ['F:\\demo\\neko-pet-client.js', 'C:\\x\\a.vbs', 'C:\\x\\b.bat', 'C:\\x\\c.ps1', 'C:\\x\\d.exe']) {
    const rFallback = await inst.openFile(bad);
    assert.equal(rFallback.ok, false);
    const rExternal = await inst.openFile(bad, { mode: 'external' });
    assert.equal(rExternal.ok, false);
    assert.equal(rExternal.blocked, true);
  }
  assert.equal(rpcCalls.filter((c) => c.action === 'openExternal').length, 0);

  let prevented = false;
  let stopped = false;
  let stoppedImmediate = false;
  const target = {
    tagName: 'BUTTON',
    nodeType: 1,
    textContent: 'neko-pet-client.js',
    getAttribute: (k) => (k === 'title' ? 'F:\\插件\\obsidian-prism-plus\\src\\plus\\neko-pet-client.js' : null),
    closest: (sel) => (sel === 'button[title]' ? target : null),
  };
  docListeners.click({
    target,
    ctrlKey: false,
    metaKey: false,
    clientX: 10,
    clientY: 10,
    preventDefault: () => { prevented = true; },
    stopPropagation: () => { stopped = true; },
    stopImmediatePropagation: () => { stoppedImmediate = true; },
  });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(stoppedImmediate, true);
  inst.destroy();

  // 3. z-index ladder & Bookmarks FAB clearance
  const omniSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'), 'utf8');
  assert.match(omniSrc, /\.ag-omni-menu\{[^}]*z-index:2147483520/);
  assert.match(omniSrc, /\.ag-omni-lightbox\{[^}]*z-index:2147483525/);
  assert.match(omniSrc, /\.ag-omni-toast\{[^}]*z-index:2147483530/);

  const bmSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'bookmarks', 'bookmarks-client.js'), 'utf8');
  assert.match(bmSrc, /#\$\{FAB_ID\}\{[^}]*bottom:148px;[^}]*z-index:9928;/);

  // 4. IS_MAC-aware tooltips in workspace_sidebar/app.js
  const appSrc = fs.readFileSync(path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'app.js'), 'utf8');
  assert.ok(!appSrc.includes("'复制 @相对路径（Cmd+V 粘贴到对话框）'"));
  assert.ok(!appSrc.includes("finderBtn.title = '在 Finder 中显示';"));
  assert.ok(appSrc.includes("IS_MAC ? '在 Finder 中显示' : '在文件资源管理器中显示'"));
  assert.ok(appSrc.includes("IS_MAC ? 'Cmd+V' : 'Ctrl+V'"));

  // 5. vtabs CAT_PLUGIN_RE recognizes AGY Market, Hagemi, and 文件工作台
  const vtabsConstSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'side-panel-vtabs', 'vtabs-constants.js'), 'utf8');
  const m = vtabsConstSrc.match(/const CAT_PLUGIN_RE = (\/.*\/[a-z]*);/);
  assert.ok(m, 'CAT_PLUGIN_RE not found');
  const catPluginRe = eval(m[1]);
  assert.equal(catPluginRe.test('AGY Market'), true);
  assert.equal(catPluginRe.test('Hagemi Pet'), true);
  assert.equal(catPluginRe.test('文件工作台'), true);
});

test('Ch2 omni exposes omniCodeHash (hashMode targetHash) and session-heal-channels flags hashMismatch', async () => {
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const { CHANNEL_STATIC_SPECS, extractTargetCodeHash } = await import('../src/daemon/channel-coordinator.mjs');
  const { planChannelsForHeal } = await import('../src/daemon/session-heal-channels.mjs');

  const omniSpec = CHANNEL_STATIC_SPECS.find((s) => s.id === 'omni');
  assert.ok(omniSpec);
  assert.equal(omniSpec.hashMode, 'targetHash');
  assert.equal(omniSpec.probeHashKey, 'omniCodeHash');
  assert.equal(omniSpec.fields.probeHashField, 'omniCodeHash');

  const probeExpr = cdp.buildPageHealthProbeExpression();
  assert.match(probeExpr, /omniCodeHash:/);
  assert.match(probeExpr, /__agPrismOmni\?\.__prismCodeHash/);

  const omniExpr = cdp.buildOmniClientExpression(
    { baseUrl: 'http://127.0.0.1:19800', token: 'tok' },
    null,
    { noDiskCache: true }
  );
  const expectedHash = extractTargetCodeHash(omniExpr);
  assert.ok(expectedHash, 'omni expression carries tagged hash');
  assert.match(omniExpr, /__agPrismOmni\.__prismCodeHash\s*=\s*omniHash/);

  const fakeOrch = {
    isChannelEnabled: () => true,
    hasChannelFile: () => true,
    getChannelExpr: (id) => (id === 'omni' ? omniExpr : ''),
    buildChannelExpr: () => omniExpr,
    getChannelExprHash: (s, e) => extractTargetCodeHash(e),
    getChannelCfgSig: () => 'on',
    swarmManager: { getMainFrameIsolatedContextIds: () => [] },
  };
  const baseProbe = {
    hasOmniBridge: true,
    hasOmniServerMeta: true,
    hasOmni: true,
    omniMode: 'on',
  };
  const stalePlan = planChannelsForHeal(fakeOrch, {}, {}, { ...baseProbe, omniCodeHash: 'stale0' }, 1000);
  const staleOmni = stalePlan.items.find((it) => it.spec.id === 'omni');
  assert.ok(staleOmni);
  assert.equal(staleOmni.hashMismatch, true);
  assert.equal(staleOmni.needsHeal, true);

  const freshPlan = planChannelsForHeal(fakeOrch, {}, {}, { ...baseProbe, omniCodeHash: expectedHash }, 1000);
  const freshOmni = freshPlan.items.find((it) => it.spec.id === 'omni');
  assert.ok(freshOmni);
  assert.equal(freshOmni.hashMismatch, false);
  assert.equal(freshOmni.needsHeal, false);
});

test('sendOmniRpc keeps numeric RPC id intact when payload carries string openId', () => {
  const buildersCoreSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'builders-core.cjs'), 'utf8');
  assert.match(buildersCoreSrc, /JSON\.stringify\(\{\s*\.\.\.payload,\s*id,\s*action:\s*act,\s*input:\s*payload\s*\}\)/);
  assert.doesNotMatch(buildersCoreSrc, /JSON\.stringify\(\{\s*id,\s*\.\.\.payload,\s*action:\s*act,\s*input:\s*payload\s*\}\)/);

  const vm = require('node:vm');
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const expr = cdp.buildOmniClientExpression(
    { baseUrl: 'http://127.0.0.1:19800', token: 'tok' },
    null,
    { noDiskCache: true }
  );
  const sentPayloads = [];
  const win = {
    location: { protocol: 'http:', hostname: '127.0.0.1', href: 'http://127.0.0.1:1218/' },
    __agPrismOmniCall: (raw) => { sentPayloads.push(JSON.parse(raw)); },
    setTimeout,
    clearTimeout,
  };
  win.window = win;
  win.globalThis = win;
  win.self = win;
  win.top = win;
  win.document = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: { getAttribute: () => null, setAttribute: () => {}, removeAttribute: () => {} },
    head: { appendChild: () => {} },
    body: { appendChild: () => {}, classList: { contains: (c) => c === 'theme-standalone' } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    createElement: () => ({ style: {}, setAttribute: () => {}, appendChild: () => {}, remove: () => {} }),
  };
  vm.runInNewContext(expr, { window: win, globalThis: win, self: win, top: win, document: win.document, setTimeout, clearTimeout, console });

  const openPromise = win.__agPrismOmniBridge.call({ id: 'op_test_123', action: 'openInWorkspaceSidebar', path: 'F:\\demo.md' }, 5000);
  assert.equal(sentPayloads.length, 1);
  assert.equal(Number.isSafeInteger(sentPayloads[0].id), true, 'top-level RPC id must stay numeric');
  assert.equal(sentPayloads[0].input.id, 'op_test_123', 'string openId must be preserved in input.id');
  win.__agPrismOmniBridge.resolve(sentPayloads[0].id, { ok: true, id: 'op_test_123' });
  return openPromise.then((res) => {
    assert.equal(res.ok, true);
    assert.equal(res.id, 'op_test_123');
  });
});
