import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  NekoService,
  DEFAULT_NEKO_PREFS,
  normalizeNekoPrefs,
  FRAME_KEYS,
  BUILTIN_SKINS,
  SOUND_FILES,
} from '../src/plus/neko-service.mjs';
import { ChannelServiceManager } from '../src/daemon/channel-services.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function makeTempDir(prefix = 'neko-svc-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function copyBuiltinAssetsTo(targetRoot) {
  const srcRoot = path.join(ROOT_DIR, 'assets', 'neko');
  const dstRoot = path.join(targetRoot, 'assets', 'neko');
  fs.cpSync(srcRoot, dstRoot, { recursive: true });
}

test('normalizeNekoPrefs normalizes bounds, removes showStatsBar, and migrates v1 anchor', () => {
  assert.deepEqual(FRAME_KEYS, ['idle', 'eat', 'grin', 'xd', 'wait']);
  assert.deepEqual(BUILTIN_SKINS, ['purple', 'heterochromia']);
  assert.equal(SOUND_FILES.length, 8);
  assert.equal(Object.prototype.hasOwnProperty.call(DEFAULT_NEKO_PREFS, 'showStatsBar'), false);

  const norm = normalizeNekoPrefs({
    prefsVersion: 1,
    showStatsBar: true,
    patCount: 42.9,
    skin: 'HETEROCHROMIA',
    size: 999,
    bubbleScale: 0.1,
    opacity: 2,
    soundSet: 'invalid-set',
    volume: -0.5,
    anchor: { hAnchor: 'right', vAnchor: 'bottom', hDist: 16, vDist: 26 },
    customDialogues: ['  喵喵  ', '喵喵', '', '你好\n世界'],
    customFrames: { idle: 'assets/neko/custom/frame_idle.png', bad: 'ignored' },
    customAudioPath: 'assets/neko/custom/custom_sfx.wav',
  });

  assert.equal(Object.prototype.hasOwnProperty.call(norm, 'showStatsBar'), false);
  assert.equal(norm.prefsVersion, 2);
  assert.equal(norm.patCount, 42);
  assert.equal(norm.skin, 'heterochromia');
  assert.equal(norm.size, 200);
  assert.equal(norm.bubbleScale, 0.65);
  assert.equal(norm.opacity, 1);
  assert.equal(norm.soundSet, 'boing');
  assert.equal(norm.volume, 0);
  assert.deepEqual(norm.anchor, { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 });
  assert.deepEqual(norm.customDialogues, ['喵喵', '你好世界']);
  assert.equal(norm.customFrames.idle, 'assets/neko/custom/frame_idle.png');
  assert.equal(norm.customFrames.eat, '');
  assert.equal(Object.prototype.hasOwnProperty.call(norm.customFrames, 'bad'), false);
});

test('NekoService auto-migrates legacy hud_prefs.json read-only and copies custom media safely', () => {
  const tmpRoot = makeTempDir();
  const legacyDir = makeTempDir('neko-legacy-');
  try {
    copyBuiltinAssetsTo(tmpRoot);
    const legacyFramePath = path.join(legacyDir, 'old_xd.png');
    const legacyAudioPath = path.join(legacyDir, 'old_sfx.wav');
    const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const wavBytes = Buffer.from('524946462400000057415645666d7420', 'hex');
    fs.writeFileSync(legacyFramePath, pngBytes);
    fs.writeFileSync(legacyAudioPath, wavBytes);

    const legacyPrefsPath = path.join(legacyDir, 'hud_prefs.json');
    const legacyRaw = {
      prefsVersion: 1,
      showStatsBar: true,
      patCount: 17,
      skin: 'heterochromia',
      size: 128,
      bubbleScale: 1.2,
      opacity: 0.9,
      soundEnabled: true,
      soundSet: 'custom',
      volume: 0.65,
      completionEasterEgg: false,
      completionSound: true,
      turnCostBubble: true,
      reviewAlertEnabled: true,
      reviewAlertSound: false,
      anchor: { hAnchor: 'left', hDist: 12, vAnchor: 'bottom', vDist: 0 },
      customDialogues: ['自定义语录 {quota_5h}%'],
      customFrames: { xd: legacyFramePath },
      customAudioPath: legacyAudioPath,
    };
    const legacyJsonText = JSON.stringify(legacyRaw, null, 2);
    fs.writeFileSync(legacyPrefsPath, legacyJsonText, 'utf8');

    const svc = new NekoService({ rootDir: tmpRoot, legacyPrefsPath });
    const boot = svc.getBoot();
    assert.equal(boot.ok, true);
    assert.equal(boot.prefs.patCount, 17);
    assert.equal(boot.prefs.skin, 'heterochromia');
    assert.equal(boot.prefs.size, 128);
    assert.equal(boot.prefs.soundSet, 'custom');
    assert.equal(Object.prototype.hasOwnProperty.call(boot.prefs, 'showStatsBar'), false);
    assert.equal(boot.prefs.customFrames.xd, 'assets/neko/custom/frame_xd.png');
    assert.equal(boot.prefs.customAudioPath, 'assets/neko/custom/custom_sfx.wav');
    assert.ok(boot.activeFrames.xd.startsWith('data:image/png;base64,'));
    assert.ok(boot.sounds.custom.startsWith('data:audio/wav;base64,'));

    // New prefs persisted atomically; legacy file untouched
    assert.equal(fs.existsSync(path.join(tmpRoot, 'neko-pet-prefs.json')), true);
    assert.equal(fs.readFileSync(legacyPrefsPath, 'utf8'), legacyJsonText);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  }
});

test('NekoService loads all migrated repo skins and sounds via getBoot()', () => {
  const tmpRoot = makeTempDir();
  try {
    copyBuiltinAssetsTo(tmpRoot);
    const svc = new NekoService({ rootDir: tmpRoot, legacyPrefsPath: '' });
    const boot = svc.getBoot();
    assert.equal(boot.ok, true);

    for (const skin of BUILTIN_SKINS) {
      for (const frameKey of FRAME_KEYS) {
        assert.ok(
          boot.skins[skin][frameKey]?.startsWith('data:image/webp;base64,'),
          `Expected ${skin}/${frameKey} webp data URI`
        );
      }
    }
    for (const frameKey of FRAME_KEYS) {
      assert.equal(boot.activeFrames[frameKey], boot.skins.purple[frameKey]);
    }
    for (const snd of SOUND_FILES) {
      assert.ok(
        boot.sounds[snd]?.startsWith('data:audio/wav;base64,'),
        `Expected sound ${snd} wav data URI`
      );
    }
    assert.equal(boot.sounds.custom, '');

    const saved = svc.savePrefs({ skin: 'heterochromia', patCount: 5 });
    assert.equal(saved.ok, true);
    assert.equal(saved.prefs.skin, 'heterochromia');
    assert.equal(saved.prefs.patCount, 5);
    const bootAfter = svc.getBoot();
    assert.equal(bootAfter.activeFrames.idle, bootAfter.skins.heterochromia.idle);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('NekoService validates uploadFrame, resetFrames, and uploadAudio (MIME, key, and 2.5MB limit)', () => {
  const tmpRoot = makeTempDir();
  try {
    copyBuiltinAssetsTo(tmpRoot);
    const svc = new NekoService({ rootDir: tmpRoot, legacyPrefsPath: '' });

    // Reject invalid frame key
    const badKey = svc.uploadFrame('evil', 'data:image/png;base64,iVBORw0KGgo=');
    assert.equal(badKey.ok, false);
    assert.equal(badKey.error, 'invalid_frame_key');

    // Reject disallowed MIME
    const badMime = svc.uploadFrame('idle', 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');
    assert.equal(badMime.ok, false);
    assert.equal(badMime.error, 'unsupported_mime');

    // Reject > 2.5MB payload
    const tooBigBuf = Buffer.alloc(Math.floor(2.5 * 1024 * 1024) + 16, 1);
    const tooBigRes = svc.uploadFrame('idle', `data:image/png;base64,${tooBigBuf.toString('base64')}`);
    assert.equal(tooBigRes.ok, false);
    assert.equal(tooBigRes.error, 'payload_too_large');

    // Valid frame upload
    const pngDataUri = `data:image/png;base64,${Buffer.from('fake-png-bytes').toString('base64')}`;
    const upFrame = svc.uploadFrame('grin', pngDataUri, 'my_grin.png');
    assert.equal(upFrame.ok, true);
    assert.equal(upFrame.prefs.customFrames.grin, 'assets/neko/custom/frame_grin.png');
    assert.equal(upFrame.activeFrames.grin, pngDataUri);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'assets', 'neko', 'custom', 'frame_grin.png')), true);

    // Reset single frame restores builtin webp and deletes file
    const resetOne = svc.resetFrames('grin');
    assert.equal(resetOne.ok, true);
    assert.equal(resetOne.prefs.customFrames.grin, '');
    assert.ok(resetOne.activeFrames.grin.startsWith('data:image/webp;base64,'));
    assert.equal(fs.existsSync(path.join(tmpRoot, 'assets', 'neko', 'custom', 'frame_grin.png')), false);

    // Reject invalid audio MIME
    const badAudio = svc.uploadAudio('data:text/plain;base64,aGVsbG8=');
    assert.equal(badAudio.ok, false);
    assert.equal(badAudio.error, 'unsupported_mime');

    // Valid audio upload updates soundSet to 'custom'
    const mp3DataUri = `data:audio/mpeg;base64,${Buffer.from('fake-mp3-audio').toString('base64')}`;
    const upAudio = svc.uploadAudio(mp3DataUri, 'meow.mp3');
    assert.equal(upAudio.ok, true);
    assert.equal(upAudio.prefs.soundSet, 'custom');
    assert.equal(upAudio.prefs.customAudioPath, 'assets/neko/custom/custom_sfx.mp3');
    assert.equal(upAudio.sounds.custom, mp3DataUri);
    assert.equal(fs.existsSync(path.join(tmpRoot, 'assets', 'neko', 'custom', 'custom_sfx.mp3')), true);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('NekoService getState aggregates capsuleService, LS quota (5h + Weekly), and waitingProjects with 1200ms cache', async () => {
  const tmpRoot = makeTempDir();
  const projectsDir = makeTempDir('neko-projects-');
  let fakeNow = 1_700_000_000_000;
  const lsCalls = [];

  try {
    const convId = '11111111-2222-3333-4444-555555555555';
    const otherConvId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const projId = '99999999-8888-7777-6666-555555555555';

    fs.writeFileSync(
      path.join(projectsDir, `${projId}.json`),
      JSON.stringify({ name: 'Prism Workspace' }),
      'utf8'
    );

    const svc = new NekoService({
      rootDir: tmpRoot,
      legacyPrefsPath: '',
      projectsDir,
      now: () => fakeNow,
      lsCall: async (method) => {
        lsCalls.push(method);
        if (method === 'RetrieveUserQuotaSummary') {
          return {
            response: {
              groups: [
                {
                  displayName: 'Gemini Models',
                  buckets: [
                    { bucketId: 'g-5h', window: '5h', remainingFraction: 0.72, resetTime: new Date(fakeNow + 3600_000).toISOString() },
                    { bucketId: 'g-wk', window: 'weekly', remainingFraction: 0.85, resetTime: new Date(fakeNow + 86400_000).toISOString() },
                  ],
                },
                {
                  displayName: 'Claude & GPT',
                  buckets: [
                    { bucketId: 'c-5h', window: '5h', remainingFraction: 0.4, resetTime: new Date(fakeNow + 1800_000).toISOString() },
                    { bucketId: 'c-wk', window: 'weekly', remainingFraction: 0.6, resetTime: new Date(fakeNow + 172800_000).toISOString() },
                  ],
                },
              ],
            },
          };
        }
        if (method === 'GetAllCascadeTrajectories') {
          return {
            trajectorySummaries: {
              [convId]: {
                status: 'CASCADE_RUN_STATUS_RUNNING',
                stepCount: 4,
                annotations: { title: '实现猫娘后端' },
                trajectoryMetadata: { projectId: projId },
                waitingSteps: [],
              },
              [otherConvId]: {
                status: 'CASCADE_RUN_STATUS_RUNNING',
                stepCount: 7,
                summary: '等待权限确认',
                lastModifiedTime: new Date(fakeNow - 5000).toISOString(),
                trajectoryMetadata: { projectId: projId },
                waitingSteps: [{ stepIndex: 6, step: { case: 'runCommand', runCommand: {} } }],
              },
            },
          };
        }
        if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
          return {
            generatorMetadata: [
              {
                chatModel: {
                  modelDisplayName: 'Gemini 2.5 Pro',
                  chatStartMetadata: { contextWindowMetadata: { maxContextTokens: 200000, estimatedTokensUsed: 50000 } },
                  timeToFirstToken: '0.8s',
                },
              },
            ],
          };
        }
        if (method === 'GetCascadeModelConfigData') {
          return { clientModelConfigs: [] };
        }
        return null;
      },
    });

    const mockCapsule = {
      getSnapshot(id) {
        assert.equal(id, convId);
        return {
          ok: true,
          found: true,
          contextTokens: 64000,
          maxContextTokens: 200000,
          cachedIn: 48000,
          uncachedIn: 16000,
          totalOutputTokens: 4000,
          totalThinkingTokens: 2000,
          compactionCount: 2,
          avgTps: 68.5,
          generation: { active: true },
        };
      },
    };

    const st1 = await svc.getState({ convId, capsuleService: mockCapsule });
    assert.equal(st1.ok, true);
    assert.equal(st1.conv.currentTokens, 64000);
    assert.equal(st1.conv.observedCeiling, 200000);
    assert.equal(st1.conv.pct, 32);
    assert.equal(st1.conv.totalTokens, 70000);
    assert.equal(st1.conv.compactCount, 2);
    assert.equal(st1.conv.isThinking, true);
    assert.equal(st1.conv.modelLabel, 'Gemini 2.5 Pro');
    assert.equal(st1.conv.title, '实现猫娘后端');
    assert.equal(st1.conv.projectName, 'Prism Workspace');

    // Quota has both Gemini and Claude/GPT with 5h + Weekly
    assert.equal(st1.quota.gemini.fiveH.remainingPct, 72);
    assert.equal(st1.quota.gemini.fiveH.usedPct, 28);
    assert.equal(st1.quota.gemini.fiveH.resetInSec, 3600);
    assert.equal(st1.quota.gemini.weekly.remainingPct, 85);
    assert.equal(st1.quota.claude.fiveH.remainingPct, 40);
    assert.equal(st1.quota.claude.weekly.remainingPct, 60);

    // Waiting projects scan
    assert.equal(st1.waitingProjects.length, 1);
    assert.equal(st1.waitingProjects[0].key, `${otherConvId}:6`);
    assert.equal(st1.waitingProjects[0].convId, otherConvId);
    assert.equal(st1.waitingProjects[0].projectName, 'Prism Workspace');
    assert.equal(st1.waitingProjects[0].convTitle, '等待权限确认');
    assert.equal(st1.waitingProjects[0].kind, 'command');
    assert.equal(st1.waitingProjects[0].stepIndex, 6);

    // Within 1200ms cache -> GetAllCascadeTrajectories is NOT re-queried
    const trajCallsBefore = lsCalls.filter((m) => m === 'GetAllCascadeTrajectories').length;
    fakeNow += 500;
    await svc.getState({ convId, capsuleService: mockCapsule });
    const trajCallsCached = lsCalls.filter((m) => m === 'GetAllCascadeTrajectories').length;
    assert.equal(trajCallsCached, trajCallsBefore);

    // forceRefresh bypasses 1200ms cache
    await svc.getState({ convId, forceRefresh: true, capsuleService: mockCapsule });
    const trajCallsForced = lsCalls.filter((m) => m === 'GetAllCascadeTrajectories').length;
    assert.equal(trajCallsForced, trajCallsBefore + 1);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    fs.rmSync(projectsDir, { recursive: true, force: true });
  }
});

test('schema nekoPetEnabled, ChannelServiceManager.ensureNekoService, and RpcDispatcher neko payload gating', async () => {
  const schema = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));
  assert.equal(schema.DEFAULT_CONFIG.nekoPetEnabled, true);
  assert.equal(schema.createFreshInstallConfig().nekoPetEnabled, true);
  assert.equal(schema.validateConfigEntry('nekoPetEnabled', false), true);
  assert.equal(schema.reconcileConfigAliases({ nekoPetEnabled: 'off' }).nekoPetEnabled, false);
  assert.equal(schema.reconcileConfigAliases({ nekoPetEnabled: 'on' }).nekoPetEnabled, true);

  const tmpRoot = makeTempDir();
  try {
    copyBuiltinAssetsTo(tmpRoot);
    const services = new ChannelServiceManager({ rootDir: tmpRoot });
    const nekoSvc = services.ensureNekoService();
    nekoSvc._legacyPrefsPath = '';
    assert.equal(nekoSvc.getPrefsPath(), path.join(tmpRoot, 'neko-pet-prefs.json'));

    const replies = [];
    const entry = {
      mainFrameId: 'main-1',
      hasFrameTree: true,
      sidebarDocument: 1,
      contextFrames: new Map([[1, { frameId: 'main-1', isDefault: true, type: 'default' }]]),
      session: {
        closed: false,
        send: async (_method, params) => {
          replies.push(params.expression);
        },
      },
    };
    const dispatcher = new RpcDispatcher({
      channelOrchestrator: { services },
    });

    // Normal action (>65536 bytes) must be silently rejected
    const bigNonUpload = JSON.stringify({ id: 1, action: 'neko-save-prefs', patch: { customDialogues: ['x'.repeat(70000)] } });
    await dispatcher.handleBindingCall(entry, { name: '__agPrismPlusCall', payload: bigNonUpload, executionContextId: 1 });
    assert.equal(replies.length, 0);

    // Upload action (>65536 bytes and <= 4MB) must be allowed
    const largePngDataUri = `data:image/png;base64,${Buffer.alloc(60000, 7).toString('base64')}`;
    const bigUpload = JSON.stringify({ id: 2, action: 'neko-upload-frame', frameKey: 'idle', dataUri: largePngDataUri, fileName: 'big.png' });
    assert.ok(bigUpload.length > 65536);
    await dispatcher.handleBindingCall(entry, { name: '__agPrismPlusCall', payload: bigUpload, executionContextId: 1 });
    assert.equal(replies.length, 1);
    assert.match(replies[0], /__agPrismPlusResolve\(2,/);
    assert.match(replies[0], /frame_idle\.png/);

    // Payload > 4MB must be rejected even for upload action
    const hugeUpload = JSON.stringify({ id: 3, action: 'neko-upload-audio', dataUri: 'x'.repeat(4 * 1024 * 1024 + 10) });
    await dispatcher.handleBindingCall(entry, { name: '__agPrismPlusCall', payload: hugeUpload, executionContextId: 1 });
    assert.equal(replies.length, 1);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
