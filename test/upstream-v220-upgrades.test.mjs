import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readGitBranch } from '../src/capsule/git-branch.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('readGitBranch resolves regular branch, detached HEAD, linked worktree, non-git dir, and blocks UNC', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-git-branch-'));
  try {
    // Regular repo + subdirectory
    const repoDir = path.join(tmpDir, 'repo');
    const subDir = path.join(repoDir, 'packages', 'app');
    fs.mkdirSync(path.join(repoDir, '.git'), { recursive: true });
    fs.mkdirSync(subDir, { recursive: true });
    fs.writeFileSync(path.join(repoDir, '.git', 'HEAD'), 'ref: refs/heads/feat/v220\n', 'utf8');

    const regular = readGitBranch(subDir);
    assert.equal(regular.ok, true);
    assert.equal(regular.found, true);
    assert.equal(regular.ref, 'feat/v220');
    assert.equal(regular.detached, false);
    assert.equal(regular.worktree, false);

    // Detached HEAD
    const sha = '0123456789abcdef0123456789abcdef01234567';
    fs.writeFileSync(path.join(repoDir, '.git', 'HEAD'), `${sha}\n`, 'utf8');
    const detached = readGitBranch(repoDir);
    assert.equal(detached.found, true);
    assert.equal(detached.detached, true);
    assert.equal(detached.fullRef, sha);
    assert.equal(detached.ref, sha.slice(0, 8));

    // Linked worktree (.git file + commondir)
    const wtDir = path.join(tmpDir, 'wt');
    const gitMetaDir = path.join(tmpDir, 'git-meta');
    fs.mkdirSync(wtDir, { recursive: true });
    fs.mkdirSync(gitMetaDir, { recursive: true });
    fs.writeFileSync(path.join(wtDir, '.git'), `gitdir: ${gitMetaDir}\n`, 'utf8');
    fs.writeFileSync(path.join(gitMetaDir, 'HEAD'), 'ref: refs/heads/wt-branch\n', 'utf8');
    fs.writeFileSync(path.join(gitMetaDir, 'commondir'), '../repo/.git\n', 'utf8');
    const wt = readGitBranch(wtDir);
    assert.equal(wt.found, true);
    assert.equal(wt.worktree, true);
    assert.equal(wt.ref, 'wt-branch');

    // Non-git folder
    const plain = path.join(tmpDir, 'plain');
    fs.mkdirSync(plain, { recursive: true });
    assert.equal(readGitBranch(plain).found, false);

    // UNC path blocked
    assert.equal(readGitBranch('\\\\evil-host\\share\\repo').found, false);
    assert.equal(readGitBranch('file://evil-host/share/repo').found, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('host-selectors defers overviewPanelHost on .agy-home (Antigravity v2.43.0)', () => {
  const { HOST_SELECTOR_CONTRACTS, evaluateSelectorsInDoc } = require(path.join(ROOT_DIR, 'src', 'compat', 'host-selectors.cjs'));
  const contract = HOST_SELECTOR_CONTRACTS.find((c) => c.id === 'overviewPanelHost');
  assert.ok(contract);
  assert.equal(contract.scope, 'conversation');
  assert.equal(contract.deferOn, '.agy-home');

  const fakeDoc = {
    querySelectorAll: (sel) => {
      if (sel === '.agy-home') return [{}];
      if (String(sel).includes('aux-pane-split')) return [{}];
      return [];
    },
  };
  const report = evaluateSelectorsInDoc(fakeDoc, { contracts: [contract], snapshotShellOnly: true });
  assert.equal(report.results[0].status, 'DEFERRED_DYNAMIC');
});

test('style.css clears maximized overlaid header app-region drag and protects aux tabs', () => {
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.match(css, /\[data-split-overlaid="true"\]/);
  assert.match(css, /\.agy-aux-tab[^\n]*app-region:\s*no-drag/);
});

test('partitions-ui uses single outer guide line & teardown cancels deferred pending mount', () => {
  const ui = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'project-partitions', 'partitions-ui.js'), 'utf8');
  assert.ok(ui.includes('border-left:1px solid'));
  assert.ok(ui.includes('padding:5px 8px 5px 11px'));
  const td = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'channel-teardowns.cjs'), 'utf8');
  assert.ok(td.includes('__agPrismProjectPartitionsPending'));
  const bd = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'builders-addons.cjs'), 'utf8');
  assert.ok(bd.includes('__agPrismProjectPartitionsPending') || bd.includes("PK=P+'Pending'"));
});

test('glass-12-engine excludes dialog/popover descendants from SB_STICKY', () => {
  const g12 = fs.readFileSync(path.join(ROOT_DIR, 'src', 'glass', 'glass-12-engine.js'), 'utf8');
  assert.ok(g12.includes('STICKY_DIALOG_EXCLUDE'));
  assert.ok(g12.includes('[aria-modal="true"] *'));
  assert.ok(g12.includes('inset: 0 0 3px 0;'));
});

test('host-i18n-runtime detects native-host-i18n and honors ownedLang', () => {
  const src = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  assert.ok(src.includes('function detectNativeHostI18n('));
  assert.ok(src.includes('auto-locale-butter-bar'));
  assert.ok(src.includes('ownedLang: ownedLang'));
});

test('capsule-deck-client respects capsuleShowGitBranch toggle and renders git branch pill', async () => {
  const capSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'capsule-deck', 'capsule-deck-client.js'), 'utf8');
  assert.ok(capSrc.includes('showGitBranch: c.capsuleShowGitBranch !== false'));
  assert.ok(capSrc.includes('action: "get-git-branch"'));
  assert.ok(capSrc.includes('opp-capsule-pop-git'));
  assert.ok(capSrc.includes('data-opp-el="grpGit"'));
  // Ensure valid JS syntax
  new vm.Script(capSrc, { filename: 'capsule-deck-client.js' });
});
