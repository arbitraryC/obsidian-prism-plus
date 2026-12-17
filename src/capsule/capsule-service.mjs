import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { createSqliteSnapshotCache, readConversationSnapshot } from './capsule-db.mjs';
import { classifyRequestError, summarizeGeneration } from './capsule-metrics.mjs';

const VALID_ID_RE = /^[0-9a-zA-Z_-]+$/;

export function defaultConversationDirs() {
  const dirs = [];
  const envDir = String(process.env.ANTIGRAVITY_CONVERSATIONS_DIR || '').trim();
  if (envDir) dirs.push(envDir);
  const home = os.homedir();
  if (home) {
    dirs.push(path.join(home, '.gemini', 'antigravity', 'conversations'));
  }
  return [...new Set(dirs)];
}

export function createCapsuleService({ conversationsDir = null } = {}) {
  const cache = createSqliteSnapshotCache(readConversationSnapshot);
  const getDirs = () => (conversationsDir ? [conversationsDir] : defaultConversationDirs());

  function resolveDbPath(conversationId) {
    const id = String(conversationId || '').trim();
    if (!id || !VALID_ID_RE.test(id)) return null;
    for (const dir of getDirs()) {
      const candidate = path.join(dir, `${id}.db`);
      try {
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch {}
    }
    return null;
  }

  function buildEmpty(conversationId, health = null) {
    return {
      ok: true,
      found: false,
      conversationId: String(conversationId || ''),
      health,
      cachedIn: 0,
      uncachedIn: 0,
      contextTokens: 0,
      contextRequestIndex: null,
      maxContextTokens: 0,
      lastStepEpochMs: 0,
      turn0Tokens: 0,
      totalOutputTokens: 0,
      totalThinkingTokens: 0,
      compactionCount: 0,
      cacheMissCount: 0,
      requestError: classifyRequestError(),
      turnQueue: null,
      turnSpeed: null,
      avgTps: null,
      tpsStdDev: null,
      measuredSpeedRequests: 0,
      turnMetrics: null,
      generation: summarizeGeneration(),
      updatedAt: Date.now(),
    };
  }

  function getSnapshot(conversationId, prefs = null) {
    const id = String(conversationId || '').trim();
    if (!id || !VALID_ID_RE.test(id)) {
      return buildEmpty(id, null);
    }
    const dbPath = resolveDbPath(id);
    if (!dbPath) {
      const hasAnyDir = getDirs().some((dir) => {
        try { return fs.statSync(dir).isDirectory(); } catch { return false; }
      });
      return buildEmpty(id, hasAnyDir ? null : { code: 'S3' });
    }
    const includeTurnMetrics = Boolean(prefs?.showTurnMetrics || prefs?.capsuleShowTurnMetrics);
    const snap = cache.read(dbPath, includeTurnMetrics);
    const health = cache.health(dbPath);
    if (!snap) {
      return buildEmpty(id, health);
    }
    return {
      ok: true,
      found: true,
      conversationId: id,
      health,
      ...snap,
      updatedAt: Date.now(),
    };
  }

  return {
    getSnapshot,
    resolveDbPath,
  };
}
