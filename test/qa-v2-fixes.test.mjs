import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

test('QA v2 P1 #1: ChannelServiceManager.disposeAll() completes cleanly without stopThoughtService()', async () => {
  const { ChannelServiceManager } = await import('../src/daemon/channel-services.mjs');
  const mgr = new ChannelServiceManager({ rootDir: ROOT, log: () => {} });
  assert.equal(typeof mgr.stopThoughtService, 'undefined');
  await assert.doesNotReject(() => mgr.disposeAll());
});

test('QA v2 P1 #8: single-key updateConfigBatchWithResult enforces cross-threshold reconciliation', async () => {
  const cdp = require('../cdp.js');
  const { ChannelOrchestrator } = await import('../src/daemon/channel-orchestrator.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-cfg-batch-'));
  try {
    const initial = cdp.reconcileConfigAliases({ ...cdp.DEFAULT_CONFIG, capsuleCacheWarnMin: 2, capsuleCacheColdMin: 4 });
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify(initial, null, 2), 'utf8');
    const orch = new ChannelOrchestrator({
      rootDir: tmpDir,
      getCdp: () => ({
        ...cdp,
        readConfig: () => JSON.parse(fs.readFileSync(path.join(tmpDir, 'config.json'), 'utf8')),
        invalidateConfigCache: () => {},
      }),
      sessionRegistry: { sessions: new Map() },
      log: () => {},
    });
    const res = orch.updateConfigBatchWithResult({ capsuleCacheWarnMin: 5 });
    assert.equal(res.ok, true);
    assert.equal(res.config.capsuleCacheWarnMin, 5);
    assert.equal(res.config.capsuleCacheColdMin, 6);
    const onDisk = JSON.parse(fs.readFileSync(path.join(tmpDir, 'config.json'), 'utf8'));
    assert.equal(onDisk.capsuleCacheColdMin, 6);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('QA v2 P1 #2 & #3: sensitive rules block -plus- files and getRegisteredRoot refuses unregistered dirs', async () => {
  const sidebarCore = await import('../sidecars/workspace_sidebar/core.mjs');
  const omniServer = await import('../vendor/omni-viewer/omni-server.mjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opp-sec-v2-'));
  try {
    const mustBlock = [
      'obsidian-prism-plus-thought.json',
      'obsidian-prism-plus-thought-cache.json',
      'obsidian-prism-plus-usage-rollup-cache.json',
      'obsidian-prism-plus-storage-guard-state.json',
      'obsidian-prism-plus-sidebar.json',
      'llm-profiles.json',
      'agy-thought-translator-profiles.json',
      'config.json',
      'daemon.log',
      'state.vscdb',
      'oauth_creds.json',
      'mcp_config.json',
    ];
    for (const name of mustBlock) {
      const sample = path.join(tmp, name);
      assert.equal(sidebarCore.isSensitiveFilePath(sample), true, `core.mjs must block ${name}`);
      assert.equal(omniServer.isSensitiveFilePath(sample), true, `omni-server.mjs must block ${name}`);
    }
    sidebarCore.registeredRoots.clear();
    const unregDir = path.join(tmp, 'unregistered');
    fs.mkdirSync(unregDir, { recursive: true });
    assert.equal(sidebarCore.getRegisteredRoot(unregDir), null);
    assert.equal(sidebarCore.registeredRoots.size, 0);
  } finally {
    sidebarCore.registeredRoots.clear();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('QA v2 P1 #4 & P2: host-i18n anchored patterns prevent path/cmd corruption and cover action verbs + reverse', () => {
  const rt = require('../vendor/host-i18n/host-i18n-runtime.js');
  const rev = require('../vendor/host-i18n/reverse-patterns.js');
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const fwd = rt.createHostI18nEngine(dict, { direction: 'forward' });
  const bwd = rt.createHostI18nEngine(dict, { direction: 'reverse', reversePatterns: rev });

  assert.equal(fwd.translateText('Edited src/Inherit General.ts'), '已编辑 src/Inherit General.ts');
  assert.equal(fwd.translateText('Ran echo "Resets in 5m"'), '已运行 echo "Resets in 5m"');
  assert.equal(fwd.translateText('Error: No folders added yet in /tmp/test'), null);
  assert.equal(fwd.translateText('View Usage of memory'), null);
  assert.equal(fwd.translateText('Message from audit-core (task #1'), '消息来自 audit-core (task #1');
  assert.equal(fwd.translateText('Created src/app.ts'), '已创建 src/app.ts');
  assert.equal(fwd.translateText('Updated package.json'), '已更新 package.json');
  assert.equal(fwd.translateText('Spawned audit-core'), '已派生 audit-core');
  assert.equal(fwd.translateText('Executed npm test'), '已执行 npm test');
  assert.equal(fwd.translateText('Jan 5, 2026'), '2026年 1月 5日');

  assert.equal(bwd.translateText('等待中'), 'Waiting');
  assert.equal(bwd.translateText('已运行 <1 秒'), 'Worked for <1s');
  assert.equal(bwd.translateText('已思考 <1 秒'), 'Thought for <1s');
  assert.equal(bwd.translateText('已编辑 src/app.ts'), 'Edited src/app.ts');
});

test('QA v2 P1 #6, #9, #10, #12, #14: source invariants for Orchestrator, Bookmarks, Gemini Esc & Glass 12', () => {
  const orchSrc = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'orch-crystal-panel.js'), 'utf8');
  assert.match(orchSrc, /toggled = res === true \|\| Boolean\(res\?\.ok\)/);
  assert.match(orchSrc, /apiState\?\.modelName \|\| apiState\?\.activeModelName/);
  assert.match(orchSrc, /\[data-testid="model-selector-item"\]/);

  const bmSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'bookmarks', 'bookmarks-client.js'), 'utf8');
  assert.match(bmSrc, /'复制'.*'答得好'.*'答得不好'/);
  assert.match(bmSrc, /data-agy-original-aria-label/);
  assert.doesNotMatch(bmSrc, /modShiftB/);

  const petSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'gemini-pet', 'pet-widget.js'), 'utf8');
  assert.match(petSrc, /PERSISTENT_NON_MODAL_IDS/);
  assert.match(petSrc, /'opp-neko-pet-root'/);
  assert.match(petSrc, /'ag-prism-overlay-portal'/);

  const g12Src = fs.readFileSync(path.join(ROOT, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  assert.match(g12Src, /data-opp-g12-no-wco-pad/);
  assert.match(g12Src, /syncLayoutFlags:\s*syncRootLayoutFlags/);
});
