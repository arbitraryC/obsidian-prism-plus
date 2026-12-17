import { DatabaseSync } from 'node:sqlite';
import { closeSync, existsSync, openSync, readSync, statSync } from 'node:fs';
import {
  classifyRequestError,
  summarizeGeneration,
  summarizeConversationSpeed,
  summarizeSubagentTurnSpeed,
  summarizeTurnSpeed,
  summarizeTurnQueue,
  summarizeSubagentExecution,
  summarizeSubagentTurnMetrics,
  summarizeTurnMetrics,
} from './capsule-metrics.mjs';

const SQLITE_MAGIC = Buffer.from('SQLite format 3\0');
const WAL_MAGIC_LE = 0x377f0682;
const WAL_MAGIC_BE = 0x377f0683;

export function fileStamp(path) {
  try {
    const s = statSync(path, { bigint: true });
    if (!s.isFile()) return null;
    return { size: s.size, mtimeMs: Number(s.mtimeNs / 1_000_000n), key: `${s.ino}:${s.size}:${s.mtimeNs}` };
  } catch {
    return null;
  }
}

function readPrefix(path, length) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const buf = Buffer.allocUnsafe(length);
    const bytesRead = readSync(fd, buf, 0, length, 0);
    return bytesRead < length ? null : buf;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
}

function dbHeaderToken(path, size) {
  if (size < 28n) return '';
  const header = readPrefix(path, 28);
  if (!header || !header.subarray(0, 16).equals(SQLITE_MAGIC)) return '';
  return String(header.readUInt32BE(24));
}

function walHeaderToken(path, size) {
  if (size < 32n) return '';
  const header = readPrefix(path, 32);
  if (!header) return '';
  const magic = header.readUInt32BE(0);
  if (magic !== WAL_MAGIC_LE && magic !== WAL_MAGIC_BE) return '';
  return header.subarray(12, 24).toString('hex');
}

function shmHeaderToken(path) {
  const header = readPrefix(path, 96);
  return header ? header.toString('hex') : '';
}

export function sqlitePairStamp(path, { ignoreEmptyWal = false } = {}) {
  const db = fileStamp(path);
  if (!db || db.size === 0n) return null;
  const wal = fileStamp(path + '-wal');
  const activeWal = wal && (!ignoreEmptyWal || wal.size > 0n) ? wal : null;
  const dbToken = dbHeaderToken(path, db.size);
  const walKey = activeWal
    ? `${activeWal.key}:${walHeaderToken(path + '-wal', activeWal.size)}:${activeWal.size > 0n ? shmHeaderToken(path + '-shm') : ''}`
    : 'no-wal';
  return {
    key: `${db.key}:${dbToken}|${walKey}`,
    hasWal: Boolean(wal && wal.size > 0n),
    mtimeMs: Math.max(db.mtimeMs, activeWal?.mtimeMs || 0),
  };
}

export function createSqliteSnapshotCache(readSnapshot) {
  const entries = new Map();
  function remember(path, entry) {
    entries.delete(path);
    entries.set(path, entry);
    if (entries.size > 12) entries.delete(entries.keys().next().value);
  }
  return {
    health(path) {
      return entries.get(path)?.failures >= 10 ? { code: 'S4' } : null;
    },
    read(path, includeTurnMetrics = true) {
      const stamp = sqlitePairStamp(path);
      if (!stamp) {
        entries.delete(path);
        return null;
      }
      const key = stamp.key;
      const cached = entries.get(path);
      const previous = cached?.includeTurnMetrics === includeTurnMetrics ? cached : null;
      if (!cached?.failures && previous?.key === key) return previous.value;
      try {
        const value = readSnapshot(path, includeTurnMetrics);
        remember(path, { key, includeTurnMetrics, value, failures: 0 });
        return value;
      } catch {
        remember(path, { ...cached, failures: (cached?.failures || 0) + 1 });
        return previous?.value ?? null;
      }
    },
  };
}

function readVarint(buf, offset) {
  let val = 0n;
  let shift = 0n;
  let i = offset;
  while (i < buf.length && i - offset < 10) {
    const b = buf[i++];
    if (i - offset === 10 && b > 1) throw new RangeError('Invalid 64-bit protobuf varint');
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return [Number(val), i];
    shift += 7n;
  }
  throw new RangeError('Truncated protobuf varint');
}

export function parsePbMap(buf) {
  const fields = new Map();
  let i = 0;
  while (i < buf.length) {
    try {
      const [tag, nextI] = readVarint(buf, i);
      i = nextI;
      const fn = tag >>> 3;
      const wt = tag & 7;
      if (fn === 0) break;
      if (!fields.has(fn)) fields.set(fn, []);
      if (wt === 0) {
        const [val, nI] = readVarint(buf, i);
        i = nI;
        fields.get(fn).push(val);
      } else if (wt === 2) {
        const [len, nI] = readVarint(buf, i);
        i = nI;
        if (len < 0 || i + len > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + len));
        i += len;
      } else if (wt === 5) {
        fields.get(fn).push(buf.subarray(i, i + 4));
        i += 4;
      } else if (wt === 1) {
        fields.get(fn).push(buf.subarray(i, i + 8));
        i += 8;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return fields;
}

function recordedTokenUsage(fields, confirmedZero = false) {
  const reported = confirmedZero || [2, 3, 5, 9, 10].some((key) => fields.has(key));
  const value = (key) => fields.get(key)?.[0] || 0;
  const splitMatches = value(3) === value(9) + value(10);
  return {
    read: reported ? value(2) + value(5) : null,
    cachedRead: reported ? value(5) : null,
    uncachedRead: reported ? value(2) : null,
    write: reported && splitMatches ? value(10) : null,
    thinking: reported && splitMatches ? value(9) : null,
  };
}

export function parseGenRow(idx, data, includeTurnMetrics = true) {
  if (!data || !Buffer.isBuffer(data)) data = Buffer.from(data || []);
  const top = parsePbMap(data);
  if (!top.has(1)) return null;
  const stepIndices = [];
  for (const value of top.get(2) || []) {
    if (typeof value === 'number') stepIndices.push(value);
    else {
      for (let offset = 0; offset < value.length;) {
        const [stepIdx, next] = readVarint(value, offset);
        stepIndices.push(stepIdx);
        offset = next;
      }
    }
  }
  const m1 = parsePbMap(top.get(1)[0]);
  const usageBuf = m1.has(4) ? m1.get(4)[0] : Buffer.alloc(0);
  const usage = parsePbMap(usageBuf);

  const uncachedIn = usage.has(2) ? usage.get(2)[0] : 0;
  const cachedIn = usage.has(5) ? usage.get(5)[0] : 0;
  const thinkTokens = usage.has(9) ? usage.get(9)[0] : 0;
  const outTokens = usage.has(10) ? usage.get(10)[0] : 0;
  const contextTokens = uncachedIn + cachedIn;
  const duration = (field) => {
    if (!m1.has(field)) return null;
    const fields = parsePbMap(m1.get(field)[0]);
    return (fields.get(1)?.[0] || 0) + (fields.get(2)?.[0] || 0) / 1e9;
  };
  const ttft = duration(11);
  const streaming = duration(12);
  const lastRetry = m1.get(17)?.at(-1);
  const retryError = lastRetry ? parsePbMap(lastRetry).get(3)?.[0] : null;
  const requestError = classifyRequestError(Buffer.isBuffer(retryError) ? retryError.toString('utf8') : '');
  const hasOutput = m1.has(4) && (usage.has(3) || (ttft !== null && streaming !== null));

  let attempts = [];
  let missingAttempts = 0;
  let pendingAttempt = false;
  if (includeTurnMetrics) {
    const retries = m1.get(17) || [];
    const count = m1.get(14)?.[0];
    const retryCount = Number.isInteger(count) && count >= 0 && count <= 0x7fffffff ? count : 0;
    const hasAttempt = retries.length > 0 || hasOutput || ttft !== null || streaming !== null || top.has(5) || retryCount > 0;
    attempts = retries.map((value, index) => {
      const info = parsePbMap(value);
      const counters = parsePbMap(info.get(2)?.[0] || Buffer.alloc(0));
      const finalSuccess = index === retries.length - 1 && !info.get(3)?.[0]?.length && hasOutput;
      const reported = [2, 3, 5, 9, 10].some((key) => counters.has(key));
      return { usage: recordedTokenUsage(finalSuccess && !reported ? usage : counters, finalSuccess) };
    });
    if (hasAttempt && attempts.length === 0) attempts.push({ usage: recordedTokenUsage(usage, hasOutput) });
    if (hasAttempt) missingAttempts = Math.max(0, retryCount + 1 - attempts.length);
    pendingAttempt = !hasAttempt && stepIndices.length > 0;
  }

  let maxContextTokens = 0;
  if (m1.has(9)) {
    const m9 = parsePbMap(m1.get(9)[0]);
    if (m9.has(10)) {
      const m10 = parsePbMap(m9.get(10)[0]);
      if (m10.has(4)) maxContextTokens = m10.get(4)[0];
    }
  }

  let lastStepIndex = -1;
  if (m1.has(20)) {
    for (const kvBuf of m1.get(20)) {
      const kv = parsePbMap(kvBuf);
      const key = kv.has(1) ? kv.get(1)[0].toString('utf8') : '';
      if (key === 'last_step_index' && kv.has(2)) {
        const n = Number(kv.get(2)[0].toString('utf8'));
        if (Number.isFinite(n)) lastStepIndex = n;
        break;
      }
    }
  }

  return {
    turn: idx,
    uncachedIn,
    cachedIn,
    contextTokens,
    outTokens,
    thinkTokens,
    maxContextTokens,
    lastStepIndex,
    stepIndices,
    requestError,
    attempts,
    missingAttempts,
    pendingAttempt,
    modelDisplayName: Buffer.isBuffer(m1.get(21)?.[0]) ? m1.get(21)[0].toString('utf8').trim() : '',
    generation: {
      requestIndex: idx,
      ttft,
      streaming,
      output: hasOutput ? usage.get(3)?.[0] || 0 : null,
      reply: hasOutput ? outTokens : null,
      thinking: hasOutput ? thinkTokens : null,
    },
  };
}

function visibleLocalRequestError(request, steps) {
  const error = request?.requestError ?? classifyRequestError();
  if (error.kind === 'none' || !request.stepIndices.length) return error;
  const lastOutputIndex = request.stepIndices.reduce((last, idx) => Math.max(last, idx), -1);
  const lastOutput = steps.find((step) => step.idx === lastOutputIndex);
  if (!lastOutput) return error;
  const failedAt = lastOutput.recordedCompletedAtMs || lastOutput.terminalAtMs;
  const resumed = steps.some(
    (step) =>
      step.idx > lastOutputIndex &&
      step.step_type === 15 &&
      (step.status === 8 || (step.status === 3 && step.generatingAtMs > 0)) &&
      (!lastOutput.executionId || step.executionId === lastOutput.executionId) &&
      (!failedAt || step.createdAtMs >= failedAt),
  );
  return resumed ? classifyRequestError() : error;
}

export function readConversationSnapshot(dbPath, includeTurnMetrics = true) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let rawRows = [];
  let cpRows = [];
  let lastStepEpochMs = 0;
  let userStepIndex = null;
  let turnSteps = [];
  let metricsUserStepIndex = null;
  let executors = [];
  let subagent = false;
  try {
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='trajectory_metadata_blob'").get()) {
      const blob = db.prepare("SELECT data FROM trajectory_metadata_blob WHERE id='main'").get()?.data;
      const meta = parsePbMap(Buffer.from(blob || []));
      subagent = !!(meta.get(5)?.[0]?.length && meta.get(8)?.[0]?.length);
    }
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='gen_metadata'").get()) {
      rawRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
    }
    const hasSteps = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='steps'").get());
    if (hasSteps) {
      cpRows = db.prepare('SELECT idx FROM steps WHERE step_type = 23 ORDER BY idx DESC').all();
      userStepIndex = db.prepare('SELECT idx FROM steps WHERE step_type = 14 AND status != 11 ORDER BY idx DESC LIMIT 1').get()?.idx ?? null;
      if (includeTurnMetrics) {
        metricsUserStepIndex = db.prepare('SELECT idx FROM steps WHERE step_type = 14 ORDER BY idx DESC LIMIT 1').get()?.idx ?? null;
      }
      const firstTurnStep = subagent ? 0 : userStepIndex ?? metricsUserStepIndex;
      if (firstTurnStep !== null) {
        turnSteps = db
          .prepare('SELECT idx, step_type, status, metadata FROM steps WHERE idx >= ? ORDER BY idx')
          .all(firstTurnStep)
          .map((step) => {
            const fields = parsePbMap(Buffer.from(step.metadata || []));
            const stamp = fields.get(7)?.[0] || fields.get(8)?.[0];
            const time = stamp ? parsePbMap(stamp) : new Map();
            const epoch = (value) => {
              const parts = parsePbMap(value || Buffer.alloc(0));
              return parts.has(1) ? parts.get(1)[0] * 1000 + (parts.get(2)?.[0] || 0) / 1e6 : null;
            };
            const transitions = (parsePbMap(fields.get(26)?.[0] || Buffer.alloc(0)).get(1) || []).map((v) => parsePbMap(v));
            const generating = transitions
              .filter((item) => item.get(1)?.[0] === 8)
              .map((item) => epoch(item.get(2)?.[0]))
              .filter((v) => v !== null);
            const terminal = transitions
              .filter((item) => [3, 6, 7, 12].includes(item.get(1)?.[0]))
              .map((item) => epoch(item.get(2)?.[0]))
              .filter((v) => v !== null);
            let inputStartedAtMs = null;
            if (step.step_type === 14) {
              for (const item of transitions) {
                const status = item.get(1)?.[0];
                if (status === 11) inputStartedAtMs = null;
                else if (status === 2 || status === 3) inputStartedAtMs ??= epoch(item.get(2)?.[0]);
              }
            }
            return {
              idx: step.idx,
              step_type: step.step_type,
              status: step.status,
              completedAtMs: (time.get(1)?.[0] || 0) * 1000 + (time.get(2)?.[0] || 0) / 1e6,
              recordedCompletedAtMs: epoch(fields.get(8)?.[0]),
              createdAtMs: epoch(fields.get(1)?.[0]),
              inputStartedAtMs,
              generatingAtMs: generating.length ? Math.min(...generating) : null,
              terminalAtMs: terminal.length ? Math.max(...terminal) : null,
              executionId: fields.get(12)?.[0]?.toString('utf8') || '',
            };
          });
        if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='executor_metadata'").get()) {
          executors = db
            .prepare('SELECT data FROM executor_metadata ORDER BY idx')
            .all()
            .map((row) => {
              const fields = parsePbMap(Buffer.from(row.data || []));
              return {
                reason: fields.get(1)?.[0] || 0,
                lastStepIndex: fields.size ? (fields.get(3)?.[0] ?? 0) : -1,
                executionId: fields.get(9)?.[0]?.toString('utf8') || '',
              };
            });
        }
      }
      const stepRow = db.prepare('SELECT metadata FROM steps ORDER BY idx DESC LIMIT 1').get();
      if (stepRow?.metadata) {
        const sm = parsePbMap(Buffer.from(stepRow.metadata));
        if (sm.has(1)) {
          const tsMap = parsePbMap(sm.get(1)[0]);
          if (tsMap.has(1)) lastStepEpochMs = Number(tsMap.get(1)[0]) * 1000;
        }
      }
    }
  } finally {
    db.close();
  }

  if (!lastStepEpochMs) {
    try {
      lastStepEpochMs = Math.max(statSync(dbPath).mtimeMs, existsSync(dbPath + '-wal') ? statSync(dbPath + '-wal').mtimeMs : 0);
    } catch {}
  }

  const turns = [];
  let maxContextTokens = 0;
  let latestGeneration = null;
  let latestTurnRequest = null;
  const parsedRequests = [];

  for (const row of rawRows) {
    const parsed = parseGenRow(row.idx, row.data, includeTurnMetrics);
    if (!parsed) continue;
    parsedRequests.push(parsed);
    latestGeneration = parsed.generation;
    const earlierRequest = userStepIndex !== null && parsed.lastStepIndex >= 0 && parsed.lastStepIndex < userStepIndex;
    if (!earlierRequest) latestTurnRequest = parsed;
    if (parsed.maxContextTokens > 0) maxContextTokens = parsed.maxContextTokens;
    if (parsed.contextTokens === 0) continue;
    turns.push(parsed);
  }

  let epochStart = 0;
  const compactionIndices = new Set();
  if (turns.length > 0) {
    let foundLatestCp = false;
    for (const cp of cpRows) {
      const postIdx = turns.findIndex((t) => t.lastStepIndex >= cp.idx);
      if (postIdx >= 0) {
        compactionIndices.add(postIdx);
        if (!foundLatestCp) {
          epochStart = postIdx;
          foundLatestCp = true;
        }
      }
    }
    for (let i = epochStart + 1; i < turns.length; i++) {
      if (turns[i].contextTokens < turns[i - 1].contextTokens * 0.7) {
        compactionIndices.add(i);
        epochStart = i;
      }
    }
  }
  const compactionCount = Math.max(cpRows.length, compactionIndices.size);

  const latest = turns[turns.length - 1] || {
    uncachedIn: 0,
    cachedIn: 0,
    contextTokens: 0,
    outTokens: 0,
    thinkTokens: 0,
  };
  if (turns.length === 0 || latest.contextTokens === 0) lastStepEpochMs = 0;

  let rawOut = 0;
  let rawThink = 0;
  for (let i = epochStart; i < turns.length - 1; i++) {
    rawOut += turns[i].outTokens;
    rawThink += turns[i].thinkTokens;
  }

  const turn0Tokens = Math.min(turns[epochStart]?.contextTokens || 0, latest.contextTokens);
  const availGen = Math.max(0, latest.contextTokens - turn0Tokens);
  const genSum = rawOut + rawThink;
  const genScale = genSum > availGen && genSum > 0 ? availGen / genSum : 1;
  const totalOutputTokens = Math.round(rawOut * genScale);
  const totalThinkingTokens = Math.round(rawThink * genScale);

  let turnQueue = null;
  let requestError = classifyRequestError();
  let turnSpeed = null;
  let childTurnMetrics = null;
  let cacheMissCount = 0;
  if (subagent) {
    const latestStep = turnSteps.findLast((step) => ![17, 23].includes(step.step_type));
    const executionId = latestStep?.executionId;
    const steps = executionId ? turnSteps.filter((step) => step.executionId === executionId) : [];
    const executionByStep = new Map(turnSteps.map((step) => [step.idx, step.executionId]));
    const requests = executionId
      ? parsedRequests.filter((request) => {
          if (!request.stepIndices.length) return executionByStep.get(request.lastStepIndex) === executionId;
          const linked = request.stepIndices.map((idx) => executionByStep.get(idx)).filter(Boolean);
          return linked.length > 0 && linked.every((id) => id === executionId);
        })
      : [];
    cacheMissCount = requests.filter((r) => r.contextTokens > 0 && r.cachedIn === 0).length;
    const childExecutors = executors.filter((item) => item.executionId === executionId);
    turnQueue = summarizeTurnQueue(requests, steps, steps[0]?.idx, childExecutors, true);
    requestError = visibleLocalRequestError(requests.at(-1), steps);
    const execution = summarizeSubagentExecution(steps, childExecutors);
    if (execution) {
      let associationIncomplete = false;
      const executionRequests = parsedRequests.filter((request) => {
        const fromCurrentInput = executionByStep.get(request.lastStepIndex) === executionId;
        if (!request.stepIndices.length) return fromCurrentInput;
        const linked = request.stepIndices.map((idx) => executionByStep.get(idx));
        if (linked.every((id) => id === executionId)) return true;
        if (
          includeTurnMetrics &&
          (linked.includes(executionId) ||
            (linked.includes(undefined) && fromCurrentInput) ||
            (linked.every((id) => !id) && request.stepIndices.some((idx) => idx >= steps[0].idx)))
        ) {
          associationIncomplete = true;
        }
        return false;
      });
      turnSpeed = summarizeSubagentTurnSpeed(executionRequests, steps, execution);
      if (includeTurnMetrics) {
        childTurnMetrics = summarizeSubagentTurnMetrics(executionRequests, execution, associationIncomplete);
      }
    }
  } else {
    turnQueue = summarizeTurnQueue(parsedRequests, turnSteps, userStepIndex, executors);
    turnSpeed = summarizeTurnSpeed(parsedRequests, turnSteps, userStepIndex);
    requestError = visibleLocalRequestError(latestTurnRequest, turnSteps);
    cacheMissCount = parsedRequests.filter(
      (r) => r.contextTokens > 0 && (userStepIndex === null || r.lastStepIndex < 0 || r.lastStepIndex >= userStepIndex) && r.cachedIn === 0,
    ).length;
  }

  const conversationSpeed = summarizeConversationSpeed(parsedRequests);
  return {
    ...(subagent && { subagent: { model: parsedRequests.at(-1)?.modelDisplayName || '' } }),
    turnSpeed,
    avgTps: conversationSpeed.avgTps,
    tpsStdDev: conversationSpeed.tpsStdDev,
    measuredSpeedRequests: conversationSpeed.measuredRequests,
    compactionCount,
    cacheMissCount,
    turnQueue,
    turnMetrics: subagent
      ? childTurnMetrics
      : includeTurnMetrics
        ? summarizeTurnMetrics(
            parsedRequests,
            turnSteps.map((step) => ({ ...step, completedAtMs: step.recordedCompletedAtMs })),
            metricsUserStepIndex,
            executors,
          )
        : null,
    requestError,
    generation: summarizeGeneration(latestGeneration),
    cachedIn: latest.cachedIn,
    uncachedIn: latest.uncachedIn,
    contextTokens: latest.contextTokens,
    contextRequestIndex: latest.turn ?? null,
    maxContextTokens: subagent ? latest.maxContextTokens || 0 : maxContextTokens,
    lastStepEpochMs,
    turn0Tokens,
    totalOutputTokens,
    totalThinkingTokens,
  };
}
