import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { GeminiPetService, resolveGeminiPetAssetsRoot, isChromiumSafePort } from '../src/plus/gemini-pet-service.mjs';
import { anyChannelNeedsEarlySync } from '../src/daemon/session-heal.mjs';
import { extractTargetCodeHash } from '../src/daemon/channel-coordinator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const {
  GEMINI_PET_REMOVE_EXPRESSION,
  createGeminiPetChannelBuilder,
} = require('../src/channels/builders-gemini-pet.cjs');

function makeTempDir(prefix = 'opp-gemini-pet-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('GeminiPetService: ephemeral loopback server serves health, accounts, assets Range 206, path guard, and prefs', async () => {
  const dir = makeTempDir();
  const assetsDir = path.join(dir, 'assets', 'gemini-pet');
  const webmDir = path.join(assetsDir, 'webm');
  const spritesDir = path.join(assetsDir, 'sprites');
  const soundsDir = path.join(assetsDir, 'sounds');
  fs.mkdirSync(webmDir, { recursive: true });
  fs.mkdirSync(spritesDir, { recursive: true });
  fs.mkdirSync(soundsDir, { recursive: true });
  fs.writeFileSync(path.join(webmDir, 'idle.webm'), Buffer.from('0123456789abcdef'));
  fs.writeFileSync(path.join(spritesDir, 'idle.png'), Buffer.from('PNG'));
  fs.writeFileSync(path.join(soundsDir, 'nya.wav'), Buffer.from('WAV'));

  const prefsFile = path.join(dir, 'gemini-pet-prefs.json');
  const svc = new GeminiPetService({ rootDir: dir, assetsRoot: assetsDir, prefsFile });
  try {
    const info = await svc.start();
    assert.equal(info.running, true);
    assert.ok(info.port > 0);
    assert.equal(info.assetBaseUrl, `http://127.0.0.1:${info.port}/api/suite/pet-assets`);

    // idempotent start
    const info2 = await svc.start();
    assert.equal(info2.port, info.port);

    // health
    const healthRes = await fetch(`${info.origin}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.service, 'antigravity-gemini-pet');

    // accounts compatibility stub
    const accRes = await fetch(`${info.origin}/api/accounts`);
    assert.equal(accRes.status, 200);
    const acc = await accRes.json();
    assert.equal(acc.ok, true);
    assert.deepEqual(acc.accounts, []);

    // asset manifest
    const listRes = await fetch(`${info.origin}/api/suite/pet-assets`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.equal(list.ok, true);
    assert.ok(list.assets.webm.idle);
    assert.ok(list.assets.sprites.idle);
    assert.ok(list.assets.sounds.nya);

    // Range 206 streaming
    const rangeRes = await fetch(`${info.origin}/api/suite/pet-assets/webm/idle.webm`, {
      headers: { Range: 'bytes=0-3' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(await rangeRes.text(), '0123');

    // path traversal blocked
    const rawRes = await fetch(`${info.origin}/api/suite/pet-assets/webm/..%2f..%2fsecret.webm`);
    assert.equal(rawRes.status, 400);

    // prefs round-trip
    const postRes = await fetch(`${info.origin}/api/suite/pet-prefs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefs: { sizePx: 120, soundEnabled: false } }),
    });
    assert.equal(postRes.status, 200);
    const saved = await postRes.json();
    assert.equal(saved.ok, true);
    assert.equal(saved.prefs.sizePx, 120);
    assert.equal(saved.prefs.soundEnabled, false);

    const getPrefsRes = await fetch(`${info.origin}/api/suite/pet-prefs`);
    assert.equal(getPrefsRes.status, 200);
    const loaded = await getPrefsRes.json();
    assert.equal(loaded.prefs.sizePx, 120);
    assert.equal(fs.existsSync(prefsFile), true);
  } finally {
    await svc.stop();
    assert.equal(svc.running, false);
    assert.equal(svc.port, 0);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('resolveGeminiPetAssetsRoot prefers local webm dir then fallback', () => {
  const dir = makeTempDir();
  const localRoot = path.join(dir, 'local');
  const fallback = path.join(dir, 'fallback');
  try {
    fs.mkdirSync(path.join(fallback, 'webm'), { recursive: true });
    fs.writeFileSync(path.join(fallback, 'webm', 'idle.webm'), 'x');
    assert.equal(resolveGeminiPetAssetsRoot(localRoot, fallback), fallback);

    fs.mkdirSync(path.join(localRoot, 'assets', 'gemini-pet', 'webm'), { recursive: true });
    fs.writeFileSync(path.join(localRoot, 'assets', 'gemini-pet', 'webm', 'idle.webm'), 'x');
    assert.equal(resolveGeminiPetAssetsRoot(localRoot, fallback), path.join(localRoot, 'assets', 'gemini-pet'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('builders-gemini-pet: compiles valid JS, injects dynamic assetBaseUrl, and handles off teardown', () => {
  const builder = createGeminiPetChannelBuilder({
    rootDir: ROOT_DIR,
    readConfig: () => ({ geminiPetEnabled: true }),
    bundleCache: null,
  });

  assert.equal(builder.shouldEnableGeminiPet({ geminiPetEnabled: true }), true);
  assert.equal(builder.shouldEnableGeminiPet({ geminiPetEnabled: false }), false);

  // Disabled expression
  const offExpr = builder.buildGeminiPetExpression({ geminiPetEnabled: false });
  assert.equal(offExpr, GEMINI_PET_REMOVE_EXPRESSION);
  assert.doesNotThrow(() => new vm.Script(offExpr, { filename: 'gemini-pet-off.js' }));

  // Enabled with serverMeta (3-arg)
  const assetBaseUrl = 'http://127.0.0.1:45678/api/suite/pet-assets';
  const onExpr = builder.buildGeminiPetExpression(
    { geminiPetEnabled: true },
    { port: 45678, assetBaseUrl },
    { noDiskCache: true }
  );
  assert.ok(onExpr.length > 10000);
  const escapedAssetBase = assetBaseUrl.replaceAll('/', '\\u002f');
  assert.ok(onExpr.includes(escapedAssetBase), 'bootCfg should embed serialized assetBaseUrl');
  assert.ok(onExpr.includes('__agyPetAssetBase'));
  assert.doesNotThrow(() => new vm.Script(onExpr, { filename: 'gemini-pet-on.js' }));

  // Enabled 2-arg (budget report style)
  const reportExpr = builder.buildGeminiPetExpression({ geminiPetEnabled: true }, { noDiskCache: true });
  assert.ok(reportExpr.length > 10000);
  assert.doesNotThrow(() => new vm.Script(reportExpr, { filename: 'gemini-pet-report.js' }));

  // Bug #1 regression: dynamic port change MUST change tagged expression hash
  const portExprA = builder.buildGeminiPetExpression(
    { geminiPetEnabled: true },
    { port: 40001, assetBaseUrl: 'http://127.0.0.1:40001/api/suite/pet-assets' },
    { noDiskCache: true }
  );
  const portExprB = builder.buildGeminiPetExpression(
    { geminiPetEnabled: true },
    { port: 40002, assetBaseUrl: 'http://127.0.0.1:40002/api/suite/pet-assets' },
    { noDiskCache: true }
  );
  const hashA = extractTargetCodeHash(portExprA);
  const hashB = extractTargetCodeHash(portExprB);
  assert.ok(hashA && hashB, 'Both expressions must carry tagged code hashes');
  assert.notEqual(hashA, hashB, 'Changing assetBaseUrl port must change Ch28 expression hash');
});

test('anyChannelNeedsEarlySync honors tracksSkippedNonHost hash vs sig comparison (Bug #2 regression)', () => {
  const reg = require(path.join(ROOT_DIR, 'src', 'channels', 'registry.cjs'));
  const geminiSpec = reg.CHANNEL_STATIC_SPECS.find((s) => s.id === 'geminiPet');
  const f = geminiSpec.fields;
  const fakeExpr = '/*__prismCodeHash:hash1*/(()=>{})()';
  const entry = {
    [f.scriptField]: 'script-1',
    [f.mountedField]: true,
    [f.sigField]: 'hash1',
    [f.scriptSigField]: 'hash1',
  };
  const makeOrch = (expr, hash) => ({
    getChannelExpr: (id) => (id === 'geminiPet' ? expr : ''),
    hasChannelFile: (spec) => spec.id === 'geminiPet',
    isChannelEnabled: (spec) => spec.id === 'geminiPet',
    getChannelCfgSig: () => 'on',
    getChannelExprHash: () => hash,
  });

  // Healthy geminiPet with hash1 in sigField and scriptSigField must NOT defeat backoff
  assert.equal(
    anyChannelNeedsEarlySync(makeOrch(fakeExpr, 'hash1'), entry, { geminiPetEnabled: true }, Date.now()),
    false
  );
  // Changed port hash MUST trigger early sync
  assert.equal(
    anyChannelNeedsEarlySync(makeOrch(fakeExpr, 'hash2'), entry, { geminiPetEnabled: true }, Date.now()),
    true
  );
});

test('isChromiumSafePort rejects Chromium restricted ports including 6667 (ERR_UNSAFE_PORT regression)', async () => {
  assert.equal(isChromiumSafePort(6667), false);
  assert.equal(isChromiumSafePort(6665), false);
  assert.equal(isChromiumSafePort(6000), false);
  assert.equal(isChromiumSafePort(10080), false);
  assert.equal(isChromiumSafePort(80), false);
  assert.equal(isChromiumSafePort(19824), true);

  const dir = makeTempDir();
  const svc = new GeminiPetService({ rootDir: dir, assetsRoot: dir, prefsFile: path.join(dir, 'prefs.json') });
  try {
    const info = await svc.start();
    assert.equal(isChromiumSafePort(info.port), true, `Bound port ${info.port} must be Chromium-safe`);
  } finally {
    await svc.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
