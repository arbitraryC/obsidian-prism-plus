import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { ChannelServiceManager } from '../src/daemon/channel-services.mjs';
import { PRISM_PLUS_BINDING } from '../src/daemon/constants.mjs';
import { validateCompileCacheDir } from '../src/daemon/compile-cache-guard.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

test('RpcDispatcher handles PRISM_PLUS_BINDING weather and hakimi in trusted main frame', async () => {
  const evals = [];
  const svcs = new ChannelServiceManager({
    rootDir: ROOT_DIR,
    weatherService: {
      async getWeather({ city, day, force }) {
        return { ok: true, city: city || '西安', day: day || 'today', force, today: { temp: 19 } };
      },
    },
  });

  const rpc = new RpcDispatcher({
    getCdp: () => ({ PRISM_PLUS_BINDING }),
    channelOrchestrator: {
      services: svcs,
    },
  });

  const trustedEntry = {
    mainFrameId: 'frame-main',
    contextFrames: new Map([[10, { frameId: 'frame-main', isDefault: true, type: 'default' }]]),
    session: {
      closed: false,
      send: async (method, params) => {
        evals.push({ method, params });
        return {};
      },
    },
  };

  // 1. Weather RPC
  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 1, action: 'get-weather', city: '上海', day: 'tomorrow', force: true }),
  });
  assert.equal(evals.length, 1);
  assert.match(evals[0].params.expression, /__agPrismPlusResolve/);
  assert.match(evals[0].params.expression, /"city":"上海"/);

  // 2. Hakimi outfit bundle RPC
  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 2, action: 'get-hakimi-outfit', outfit: 'dynamic' }),
  });
  assert.equal(evals.length, 2);
  let resolvedOutfit = null;
  const resolveSandbox = {
    window: {
      __agPrismPlusResolve: (_id, res) => { resolvedOutfit = res; },
    },
  };
  new Function('window', evals[1].params.expression)(resolveSandbox.window);
  assert.equal(resolvedOutfit?.ok, true);
  assert.ok(resolvedOutfit?.assets?.idle?.startsWith('data:image/webp;base64,'));

  // 3. Removed thought-rpc returns unknown action
  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 3, action: 'thought-rpc', payload: { action: 'get-config' } }),
  });
  assert.equal(evals.length, 3);
  assert.match(evals[2].params.expression, /Unknown prismPlus action: thought-rpc/);

  // 4. Untrusted sub-frame ignored
  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 99,
    payload: JSON.stringify({ id: 4, action: 'get-hakimi-outfit', outfit: 'dynamic' }),
  });
  assert.equal(evals.length, 3);
});

test('RpcDispatcher handles PRISM_PLUS_BINDING get-hakimi-metrics via telemetrySubsystem', async () => {
  const evals = [];
  let activityCount = 0;
  const rpc = new RpcDispatcher({
    getCdp: () => ({ PRISM_PLUS_BINDING }),
    telemetrySubsystem: {
      _customMetricsProvider: true,
      isDisabled: () => false,
      beginActivity: () => { activityCount += 1; },
      endActivity: () => { activityCount -= 1; },
      ensureMetricsCollector: async () => async (input) => {
        assert.equal(input.includeUsage, true);
        assert.equal(input.conversationId, 'conv-abc');
        return {
          connection: 'live',
          speed: { context: { model: 'Gemini 4 Neon' } },
          groups: [{ id: 'gemini', windows: { '5h': { available: true, remaining: 0.64 } } }],
          usage: { todayTokens: 98765, syncing: false },
        };
      },
    },
  });

  const trustedEntry = {
    mainFrameId: 'frame-main',
    contextFrames: new Map([[10, { frameId: 'frame-main', isDefault: true, type: 'default' }]]),
    session: {
      closed: false,
      send: async (method, params) => {
        evals.push({ method, params });
        return {};
      },
    },
  };

  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 11, action: 'get-hakimi-metrics', conversationId: 'conv-abc' }),
  });
  assert.equal(evals.length, 1);
  assert.equal(activityCount, 0);
  let resolved = null;
  new Function('window', evals[0].params.expression)({
    __agPrismPlusResolve: (_id, res) => { resolved = res; },
  });
  assert.equal(resolved?.ok, true);
  assert.equal(resolved?.model, 'Gemini 4 Neon');
  assert.equal(resolved?.todayTokens, 98765);
  assert.equal(resolved?.groups?.[0]?.windows?.['5h']?.remaining, 0.64);

  // Stale sidebarDocument generation mid-flight skips resolving
  const staleEvals = [];
  const staleEntry = {
    mainFrameId: 'frame-main',
    sidebarDocument: 1,
    contextFrames: new Map([[10, { frameId: 'frame-main', isDefault: true, type: 'default' }]]),
    session: {
      closed: false,
      send: async (method, params) => {
        staleEvals.push({ method, params });
        return {};
      },
    },
  };
  const rpc2 = new RpcDispatcher({
    getCdp: () => ({ PRISM_PLUS_BINDING }),
    telemetrySubsystem: {
      _customMetricsProvider: true,
      isDisabled: () => false,
      beginActivity: () => {},
      endActivity: () => {},
      ensureMetricsCollector: async () => async () => {
        staleEntry.sidebarDocument = 2;
        return { connection: 'live', speed: {}, groups: [], usage: null };
      },
    },
  });
  await rpc2.handleBindingCall(staleEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 12, action: 'get-hakimi-metrics' }),
  });
  assert.equal(staleEvals.length, 0);
});

test('compile-cache-guard accepts obsidian-prism-plus and thought-rpc does not broadcast to peer sessions', async () => {
  const peerEvals = [];
  const rpc = new RpcDispatcher({
    getCdp: () => ({ PRISM_PLUS_BINDING, readConfig: () => ({ features: { ai: true } }) }),
    sessionRegistry: {
      sessions: new Map([
        [
          'p1',
          {
            mainFrameId: 'frame-main',
            contextFrames: new Map([[10, { frameId: 'frame-main', isDefault: true, type: 'default' }]]),
            session: { closed: false, send: async () => ({}) },
          },
        ],
        [
          'p2',
          {
            mainFrameId: 'frame-peer',
            sidebarHostVerified: true,
            sidebarHostContextId: 20,
            contextFrames: new Map([[20, { frameId: 'frame-peer', isDefault: true, type: 'default' }]]),
            session: {
              closed: false,
              send: async (method, params) => {
                peerEvals.push({ method, params });
                return {};
              },
            },
          },
        ],
      ]),
    },
    channelOrchestrator: {},
  });

  const entry1 = rpc.sessionRegistry.sessions.get('p1');
  await rpc.handleBindingCall(entry1, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 7, action: 'thought-rpc', payload: { action: 'save-config', viewMode: 'bilingual' } }),
  });
  assert.equal(peerEvals.length, 0);

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-ccg-'));
  try {
    const cacheDir = path.join(tmpBase, 'sidecar_data', 'obsidian-prism-plus', 'compile-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    const res = await validateCompileCacheDir(cacheDir);
    assert.equal(res.ok, true, `Unexpected reason: ${res.reason}`);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('install-plugin.cjs installs plugin cleanly, removes stale hakimi-pet, and preserves coexisting plugins', () => {
  const installer = require(path.join(ROOT_DIR, 'tools', 'install-plugin.cjs'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-install-'));
  try {
    const hostConfigDir = path.join(tmpDir, 'gemini-config');
    const hostConfigPath = path.join(hostConfigDir, 'config.json');
    const targetDir = path.join(hostConfigDir, 'plugins', 'obsidian-prism-plus');
    fs.mkdirSync(hostConfigDir, { recursive: true });

    fs.writeFileSync(
      hostConfigPath,
      JSON.stringify({
        plugins: {
          'agy-thought-translator': { enabled: false },
          'gemini-neko-cockpit': { enabled: true },
          'hagemi-pet-agy': { enabled: true },
          'hakimi-pet': { enabled: true },
        },
      })
    );
    fs.writeFileSync(
      path.join(hostConfigDir, 'agy-thought-translator.json'),
      JSON.stringify({ thoughtTranslate: 'ai', thoughtTrigger: 'preload', thoughtView: 'bilingual', showWeather: true })
    );

    const res = installer.installPlugin({
      sourceDir: ROOT_DIR,
      hostConfigDir,
      targetDir,
      hostConfigPath,
    });
    assert.equal(res.ok, true);
    assert.equal(res.removedStaleHakimi, true);
    assert.equal(res.removedLegacyGeminiNeko, true);
    assert.equal(res.pluginCfgCreated, true);
    assert.ok(fs.existsSync(path.join(targetDir, 'plugin.json')));
    assert.ok(fs.existsSync(path.join(targetDir, 'assets', 'hakimi', 'dynamic', 'idle.webp')));
    assert.ok(fs.existsSync(path.join(targetDir, 'assets', 'neko', 'frames', 'idle.webp')));
    assert.ok(fs.existsSync(path.join(targetDir, 'src', 'plus', 'prism-plus-client.js')));
    assert.ok(fs.existsSync(path.join(targetDir, 'src', 'plus', 'neko-pet-client.js')));
    assert.ok(fs.existsSync(path.join(targetDir, 'splash-launcher', 'config.json')));
    assert.equal(fs.existsSync(path.join(targetDir, 'splash-launcher', 'assets', 'splash_audio.wav')), false);
    if (fs.existsSync(path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'sidecar.json'))) {
      assert.equal(res.workspaceSidebarInstalled, true);
      assert.ok(fs.existsSync(path.join(targetDir, 'sidecars', 'workspace_sidebar', 'sidecar.json')));
      assert.ok(fs.existsSync(path.join(targetDir, 'sidecars', 'workspace_sidebar', 'main.mjs')));
      if (fs.existsSync(path.join(ROOT_DIR, 'sidecars', 'workspace_sidebar', 'node_modules', 'marked'))) {
        assert.ok(fs.existsSync(path.join(targetDir, 'sidecars', 'workspace_sidebar', 'node_modules', 'marked')));
      }
    }

    // Pre-existing splash-launcher/config.json, neko-pet-prefs.json, assets/neko/custom/* are preserved,
    // while stale dead .js/.mjs/.cjs files removed from source are pruned cleanly on reinstall
    const installedSplashCfgPath = path.join(targetDir, 'splash-launcher', 'config.json');
    const installedNekoPrefsPath = path.join(targetDir, 'neko-pet-prefs.json');
    const customNekoDir = path.join(targetDir, 'assets', 'neko', 'custom');
    const customNekoFile = path.join(customNekoDir, 'idle.webp');
    const staleTopJs = path.join(targetDir, 'vial-core.js');
    const staleDlcDir = path.join(targetDir, 'src', 'dlc');
    const staleDlcFile = path.join(staleDlcDir, 'dlc-manager.mjs');
    const staleVendorFile = path.join(targetDir, 'vendor', 'pulse-dashboard', 'inline-fallback.js');
    fs.mkdirSync(customNekoDir, { recursive: true });
    fs.mkdirSync(staleDlcDir, { recursive: true });
    fs.writeFileSync(installedSplashCfgPath, JSON.stringify({ targetExe: 'C:\\Custom\\Antigravity.exe', arguments: '--remote-debugging-port=0' }));
    fs.writeFileSync(installedNekoPrefsPath, JSON.stringify({ patCount: 999, skin: 'heterochromia' }));
    fs.writeFileSync(customNekoFile, 'custom-webp-bytes');
    fs.writeFileSync(staleTopJs, '// stale');
    fs.writeFileSync(staleDlcFile, '// stale dlc');
    fs.writeFileSync(staleVendorFile, '// stale vendor');
    const reinstallRes = installer.installPlugin({ sourceDir: ROOT_DIR, hostConfigDir, targetDir, hostConfigPath });
    assert.ok(reinstallRes.removedStaleFiles >= 3, `Expected >= 3 stale files pruned, got ${reinstallRes.removedStaleFiles}`);
    assert.equal(fs.existsSync(staleTopJs), false);
    assert.equal(fs.existsSync(staleDlcFile), false);
    assert.equal(fs.existsSync(staleDlcDir), false);
    assert.equal(fs.existsSync(staleVendorFile), false);
    assert.equal(fs.readFileSync(customNekoFile, 'utf8'), 'custom-webp-bytes');
    const preservedSplashCfg = JSON.parse(fs.readFileSync(installedSplashCfgPath, 'utf8'));
    assert.equal(preservedSplashCfg.targetExe, 'C:\\Custom\\Antigravity.exe');
    const preservedNekoPrefs = JSON.parse(fs.readFileSync(installedNekoPrefsPath, 'utf8'));
    assert.equal(preservedNekoPrefs.patCount, 999);

    const updatedHost = JSON.parse(fs.readFileSync(hostConfigPath, 'utf8'));
    assert.equal(updatedHost.plugins['obsidian-prism-plus'].enabled, true);
    assert.equal(Object.prototype.hasOwnProperty.call(updatedHost.plugins, 'hakimi-pet'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(updatedHost.plugins, 'gemini-neko-cockpit'), false);
    assert.equal(updatedHost.plugins['hagemi-pet-agy'].enabled, true);
    assert.equal(updatedHost.plugins['agy-thought-translator'].enabled, false);

    const seededCfg = JSON.parse(fs.readFileSync(path.join(targetDir, 'config.json'), 'utf8'));
    assert.equal(seededCfg.thoughtTranslate, undefined);
    assert.equal(seededCfg.thoughtTrigger, undefined);
    assert.equal(seededCfg.thoughtView, undefined);
    assert.equal(seededCfg.showWeather, true);

    const status = installer.getInstallStatus({ hostConfigDir, targetDir, hostConfigPath });
    assert.equal(status.installed, true);
    assert.equal(status.enabledInHost, true);
    assert.equal(status.staleHakimiPresent, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('RpcDispatcher handles get-splash-launcher-status and rejects invalid run-splash-launcher-action', async () => {
  const evals = [];
  const rpc = new RpcDispatcher({
    getCdp: () => ({ PRISM_PLUS_BINDING, ROOT_DIR }),
  });
  const trustedEntry = {
    mainFrameId: 'frame-main',
    contextFrames: new Map([[10, { frameId: 'frame-main', isDefault: true, type: 'default' }]]),
    session: {
      closed: false,
      send: async (method, params) => {
        evals.push({ method, params });
        return {};
      },
    },
  };

  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 31, action: 'get-splash-launcher-status' }),
  });
  assert.equal(evals.length, 1);
  let statusRes = null;
  new Function('window', evals[0].params.expression)({
    __agPrismPlusResolve: (_id, res) => { statusRes = res; },
  });
  assert.equal(statusRes?.ok, true);
  assert.equal(statusRes?.silent, true);
  assert.equal(statusRes?.available, true);
  assert.match(statusRes?.exePath || '', /AntigravitySplashLauncher\.exe$/);

  await rpc.handleBindingCall(trustedEntry, {
    name: PRISM_PLUS_BINDING,
    executionContextId: 10,
    payload: JSON.stringify({ id: 32, action: 'run-splash-launcher-action', subAction: 'rm -rf /' }),
  });
  assert.equal(evals.length, 2);
  let invalidRes = null;
  new Function('window', evals[1].params.expression)({
    __agPrismPlusResolve: (_id, res) => { invalidRes = res; },
  });
  assert.equal(invalidRes?.ok, false);
  assert.equal(invalidRes?.error, 'invalid_splash_action');
});

test('splash-launcher bundle is silent (no audio module/assets) and preserves --remote-debugging-port=0', () => {
  const slDir = path.join(ROOT_DIR, 'splash-launcher');
  const exeStat = fs.statSync(path.join(slDir, 'AntigravitySplashLauncher.exe'));
  assert.ok(exeStat.size > 10000, 'Compiled AntigravitySplashLauncher.exe must be non-empty');

  for (const rel of ['app.ico', 'curtain_ul.png', 'curtain_lr.png', 'rift_flash.png', 'splash_intro.mp4']) {
    const st = fs.statSync(path.join(slDir, 'assets', rel));
    assert.ok(st.size > 1024, `Visual asset ${rel} must be a real binary`);
  }
  assert.equal(fs.existsSync(path.join(slDir, 'assets', 'splash_audio.wav')), false);

  const csSrc = fs.readFileSync(path.join(slDir, 'src', 'AntigravitySplashLauncher.cs'), 'utf8');
  assert.equal(/SoundPlayer|System\.Media|splash_audio/i.test(csSrc), false);
  assert.match(csSrc, /--preview-only/);
  assert.match(csSrc, /IsMuted\s*=\s*true/);

  const slCfg = JSON.parse(fs.readFileSync(path.join(slDir, 'config.json'), 'utf8'));
  assert.match(slCfg.arguments || '', /--remote-debugging-port=0/);

  const installBat = fs.readFileSync(path.join(slDir, 'install.bat'), 'utf8');
  assert.doesNotMatch(installBat, /Set-Content\s+-Path\s+\$cfgPath\s+-Encoding\s+UTF8/i);
  assert.match(installBat, /UTF8Encoding\s+\$false/);

  const rpcSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'daemon', 'rpc-dispatcher.mjs'), 'utf8');
  assert.match(rpcSrc, /child\.on\('error'/);
});

test('core daemon, storage-guard z-index, remove.js pids/purge list, schema validators, inject.js Ch25-Ch28, and session timer cleanup', async () => {
  // 1. ChannelServiceManager disposing guard
  const svcs = new ChannelServiceManager({ rootDir: ROOT_DIR });
  svcs.markStopping();
  assert.equal(await svcs.ensureOmniServer(), null);
  assert.equal(await svcs.ensureGeminiPetServer(), null);

  // 2. storage-guard z-index avoids tie with #hagemi-pet-host (2147483000)
  const { buildStorageGuardBannerExpression } = await import('../sidecars/daemon/storage-guard-ui.mjs');
  const sgExpr = buildStorageGuardBannerExpression({ copy: {} });
  assert.match(sgExpr, /z-index:2147483050/);
  assert.doesNotMatch(sgExpr, /z-index:2147483000/);

  // 3. remove.js PURGE_EXACT_FILES includes obsidian-prism-plus-* and stopWatcher targets distinct .watch.pid & .daemon.pid
  const removeMod = require(path.join(ROOT_DIR, 'remove.js'));
  const manifestMod = require(path.join(ROOT_DIR, 'src', 'platform', 'install-manifest.cjs'));
  for (const name of [
    'obsidian-prism-plus-thought.json',
    'obsidian-prism-plus-thought-cache.json',
    'obsidian-prism-plus-usage-rollup-cache.json',
    'obsidian-prism-plus-storage-guard-state.json',
  ]) {
    assert.ok(removeMod.PURGE_EXACT_FILES.includes(name), `PURGE_EXACT_FILES missing ${name}`);
    assert.ok(manifestMod.PURGE_DATA_FILES.includes(name), `PURGE_DATA_FILES missing ${name}`);
  }
  const removeSrc = fs.readFileSync(path.join(ROOT_DIR, 'remove.js'), 'utf8');
  assert.match(removeSrc, /opts\.watchPidFile\s*\|\|\s*path\.join\(__dirname,\s*'\.watch\.pid'\)/);
  assert.match(removeSrc, /opts\.daemonPidFile\s*\|\|\s*PID_FILE/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-rm-pids-'));
  try {
    const watchPidPath = path.join(tmpDir, '.watch.pid');
    const daemonPidPath = path.join(tmpDir, '.daemon.pid');
    fs.writeFileSync(watchPidPath, '999991');
    fs.writeFileSync(daemonPidPath, '999992');
    const stopped = [];
    await removeMod.stopWatcher({
      watchPidFile: watchPidPath,
      daemonPidFile: daemonPidPath,
      isPidAlive: () => false,
      isExpectedDaemonProcess: () => true,
      kill: (pid) => { stopped.push(pid); },
      gracefulTimeoutMs: 50,
      killWaitMs: 50,
    });
    assert.deepEqual(stopped.slice(0, 2), [999991, 999992]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 4. schema.cjs integer validators and warn < critical cross-check
  const schema = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));
  for (const key of [
    'capsuleCacheWarnMin',
    'capsuleCacheColdMin',
    'capsuleContextWarnPct',
    'capsuleContextCriticalPct',
    'capsuleQueueWarnSec',
  ]) {
    assert.equal(schema.VALIDATORS[key]?.type, 'integer', `VALIDATORS missing integer spec for ${key}`);
    assert.ok(Number.isInteger(schema.VALIDATORS[key]?.min));
    assert.ok(Number.isInteger(schema.VALIDATORS[key]?.max));
  }
  const fixedThresholds = schema.reconcileConfigAliases({
    capsuleCacheWarnMin: 10,
    capsuleCacheColdMin: 5,
    capsuleContextWarnPct: 90,
    capsuleContextCriticalPct: 80,
  });
  assert.ok(fixedThresholds.capsuleCacheWarnMin < fixedThresholds.capsuleCacheColdMin);
  assert.ok(fixedThresholds.capsuleContextWarnPct < fixedThresholds.capsuleContextCriticalPct);

  // 5. inject.js includes PRISM_PLUS_BINDING and Ch25-Ch28 in runtime channels
  const injectSrc = fs.readFileSync(path.join(ROOT_DIR, 'inject.js'), 'utf8');
  assert.match(injectSrc, /PRISM_PLUS_BINDING/);
  for (const id of ['prismPlus', 'nekoPet', 'bookmarks', 'geminiPet']) {
    assert.match(injectSrc, new RegExp(`ch\\.id === '${id}'`));
  }

  // 6. session-registry.mjs clears _isoPauseTimers on session close
  const { SessionRegistry } = await import('../src/daemon/session-registry.mjs');
  const regSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'daemon', 'session-registry.mjs'), 'utf8');
  const onCloseBlock = regSrc.slice(regSrc.indexOf('session.onClose = () =>'), regSrc.indexOf('transitionEntryState(entry, ENTRY_FSM_STATES.DETACHED'));
  assert.match(onCloseBlock, /entry\._isoPauseTimers/);
  assert.match(onCloseBlock, /clearTimeout\(tid\)/);
  assert.equal(typeof SessionRegistry, 'function');
});
