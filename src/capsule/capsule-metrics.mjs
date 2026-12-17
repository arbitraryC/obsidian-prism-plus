/**
 * Local telemetry classification & summarization for Antigravity conversation snapshots.
 */

export function classifyRequestError(value = '') {
  const text = String(value || '').trim();
  const diagnostic = text
    .replace(/https?:\/\/[^\s"'<>]+/g, '<API>')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 400);
  const result = (kind, retryAfterSec = null) => ({ kind, diagnostic, retryAfterSec });
  if (!text) return result('none');
  if (/\bcontext cancel(?:ed|led)\b|user cancel(?:led|ed)|cancel(?:led|ed) by user|request was aborted|AbortError/i.test(text)) {
    return result('canceled');
  }
  if (/\b(?:deadline[ _]exceeded|(?:idle|request|connect(?:ion)?|i\/o) timeout|timed out|ETIMEDOUT|TimeoutError)\b/i.test(text)) {
    return result('request_timeout');
  }
  if (/input token count(?:\s*\([^)]*\)|\s+[\d,]+)?\s+exceeds|context\s*(?:window|length|tokens?|limit|size|capacity)?.{0,35}(?:exceed|too long)|maximum context length|prompt exceeds maximum context length|prompt (?:is )?too long|max_tokens exceeded/i.test(text)) {
    return result('context_overflow');
  }
  if (/UNAUTHENTICATED|PERMISSION_DENIED|\b401\b|\b403\b|invalid api key|credentials expired|permission denied/i.test(text)) {
    return result('auth_error');
  }
  if (/UNAVAILABLE|\b50[234]\b|server overloaded|high demand|Bad Gateway|Service Unavailable/i.test(text)) {
    return result('service_unavailable');
  }
  if (/\bEOF\b|ECONNRESET|ECONNREFUSED|ENOTFOUND|connection reset|connection refused|socket hang up|fetch failed|NetworkError/i.test(text)) {
    return result('network_error');
  }
  if (/quota\s*(?:exceeded|reached|limit|exhausted)|out\s+of\s+quota|exhausted.*(?:capacity|quota)|resource_exhausted.*(?:quota|capacity|billing)|free\s+tier\s+quota|daily\s+quota|weekly\s+quota/i.test(text)) {
    return result('quota_exhausted');
  }
  if (/rate\s*limit|too\s+many\s+requests|\b429\b|RateLimitError|RESOURCE_EXHAUSTED.*rate/i.test(text)) {
    const wait = text.match(/(?:retry\s+in|retry-after|wait)\s*[:=]?\s*([\d.]+)\s*(?:s|sec|seconds)?/i);
    const seconds = wait ? Number(wait[1]) : null;
    return result('rate_limited', Number.isFinite(seconds) ? seconds : null);
  }
  return result('unknown');
}

export function summarizeGeneration(raw = null) {
  const num = (value) =>
    value !== null && value !== undefined && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  const ttft = num(raw?.ttft);
  const streaming = num(raw?.streaming);
  const duration = ttft !== null && streaming !== null ? ttft + streaming : null;
  const output = num(raw?.output);
  const reply = num(raw?.reply);
  const thinking = num(raw?.thinking);
  const splitMatches = output !== null && reply !== null && thinking !== null && output === reply + thinking;
  return {
    requestIndex: raw?.requestIndex ?? null,
    ttft,
    streaming,
    duration,
    output,
    reply: splitMatches ? reply : null,
    thinking: splitMatches ? thinking : null,
    tps: output !== null && output > 0 && duration !== null && duration > 0 ? output / duration : null,
  };
}

const ACTIVE_STEP_STATUSES = new Set([1, 2, 8, 9, 11]);
const TOKEN_KEYS = ['read', 'cachedRead', 'uncachedRead', 'write', 'thinking'];
const validEpoch = (value) => (Number.isFinite(value) && value > 0 ? value : null);

function latestMeasuredSpeed(requests, steps, userStepIndex = null) {
  const childExecution = userStepIndex === null;
  const stepMap = new Map(steps.map((step) => [step.idx, step]));
  let generation = null;
  let completedAtMs = 0;
  for (const request of requests) {
    if ((!childExecution && request.lastStepIndex < userStepIndex) || request.requestError?.kind !== 'none') continue;
    const response = request.stepIndices
      ?.map((idx) => stepMap.get(idx))
      .find((step) => step?.step_type === 15 && (childExecution || step.idx > userStepIndex) && step.status === 3);
    if (!response) continue;
    const candidate = summarizeGeneration(request.generation);
    if (candidate.tps === null) continue;
    generation = candidate;
    completedAtMs = (childExecution ? response.recordedCompletedAtMs || response.terminalAtMs : response.completedAtMs) || 0;
  }
  return { generation, completedAtMs };
}

export function summarizeTurnSpeed(requests, steps, userStepIndex) {
  if (!Number.isInteger(userStepIndex)) return null;
  return {
    userStepIndex,
    ...latestMeasuredSpeed(requests, steps, userStepIndex),
    hasActiveStep: steps.some((step) => step.idx > userStepIndex && step.step_type !== 14 && ACTIVE_STEP_STATUSES.has(step.status)),
  };
}

export function summarizeSubagentTurnSpeed(requests, steps, execution) {
  return {
    executionId: execution.executionId,
    ...latestMeasuredSpeed(requests, steps),
    hasActiveStep: execution.state === 'running' || execution.state === 'queued',
  };
}

export function summarizeConversationSpeed(requests = []) {
  let totalOutput = 0;
  let totalDuration = 0;
  let measuredRequests = 0;
  const tpsValues = [];
  for (const request of requests) {
    if (request?.requestError?.kind && request.requestError.kind !== 'none') continue;
    const gen = summarizeGeneration(request?.generation);
    if (gen.tps === null || !(gen.output > 0) || !(gen.duration > 0)) continue;
    totalOutput += gen.output;
    totalDuration += gen.duration;
    measuredRequests += 1;
    tpsValues.push(gen.tps);
  }
  let tpsStdDev = null;
  if (tpsValues.length >= 2) {
    const mean = tpsValues.reduce((sum, val) => sum + val, 0) / tpsValues.length;
    const variance = tpsValues.reduce((sum, val) => sum + (val - mean) ** 2, 0) / tpsValues.length;
    tpsStdDev = Math.sqrt(variance);
  }
  return {
    avgTps: totalDuration > 0 ? totalOutput / totalDuration : null,
    tpsStdDev,
    measuredRequests,
  };
}

export function summarizeTurnQueue(requests, steps, userStepIndex, executors = [], childExecution = false) {
  if (!Number.isInteger(userStepIndex)) return null;
  const priorPlannerLinks = new Set();
  const currentPlannerLinks = new Set();
  for (const request of childExecution ? [] : requests) {
    const input = request.lastStepIndex;
    if (!Number.isInteger(input) || input < 0) continue;
    const links = input < userStepIndex ? priorPlannerLinks : currentPlannerLinks;
    for (const idx of request.stepIndices || []) {
      if (idx > userStepIndex) links.add(idx);
    }
  }
  const isPriorLink = (idx) => priorPlannerLinks.has(idx) && !currentPlannerLinks.has(idx);
  const isPriorPlanner = (step) => step.step_type === 15 && isPriorLink(step.idx);
  const scope = steps.filter((step) => step.idx >= userStepIndex && !isPriorPlanner(step));
  const user = scope.find((step) => step.idx === userStepIndex && step.step_type === 14);
  if (!user && !childExecution) return null;

  const active = scope.some((step) => step.step_type !== 14 && ACTIVE_STEP_STATUSES.has(step.status));
  const executor = executors.filter((item) => item.lastStepIndex >= userStepIndex).at(-1);
  const finalStep = executor && scope.find((step) => step.idx === executor.lastStepIndex);
  const laterExecution = executor && scope.some((step) => step.idx > executor.lastStepIndex && ![14, 101, 17].includes(step.step_type));
  const executionMatches =
    finalStep && (!executor.executionId || !finalStep.executionId || executor.executionId === finalStep.executionId);
  const executorEnded = Boolean(executor && executionMatches && !laterExecution && ![0, 7, 12].includes(executor.reason));
  const turnTerminal = childExecution
    ? executorEnded
    : !active && (executorEnded || ([6, 12].includes(user?.status) && scope.every((step) => step.step_type === 14)));

  const plannerIndices = new Set(scope.filter((step) => step.step_type === 15).map((step) => step.idx));
  const coveredSteps = new Set();
  const waits = [];
  for (const request of requests) {
    const input = request.lastStepIndex;
    const links = request.stepIndices || [];
    if (!childExecution) {
      if (Number.isInteger(input) && input >= 0) {
        if (input < userStepIndex) continue;
      } else if (!links.some((idx) => plannerIndices.has(idx)) || links.some((idx) => idx <= userStepIndex || isPriorLink(idx))) {
        continue;
      }
    }
    const ttft = request.generation?.ttft;
    if (ttft !== null && ttft !== undefined && Number.isFinite(ttft) && ttft >= 0) {
      waits.push(ttft);
      for (const idx of links) coveredSteps.add(idx);
    }
  }
  for (const step of scope) {
    if (step.step_type !== 15 || coveredSteps.has(step.idx)) continue;
    const created = validEpoch(step.createdAtMs);
    const generating = validEpoch(step.generatingAtMs);
    if (created && generating && generating >= created) {
      waits.push((generating - created) / 1000);
    }
  }

  const hasActiveTool = scope.some((step) => step.step_type !== 14 && step.step_type !== 15 && ACTIVE_STEP_STATUSES.has(step.status));
  const hasStreamingPlanner = scope.some((step) => step.step_type === 15 && step.status === 8);
  const hasPriorActivePlanner = steps.some((step) => isPriorPlanner(step) && ACTIVE_STEP_STATUSES.has(step.status));
  const pendingPlanner = scope.findLast((step) => step.step_type === 15 && [1, 2].includes(step.status));
  const waitingPendingPlanner = Boolean(pendingPlanner && !coveredSteps.has(pendingPlanner.idx) && !validEpoch(pendingPlanner.generatingAtMs));
  let waitingSinceMs = null;
  if (!turnTerminal && !hasActiveTool && !hasStreamingPlanner) {
    if (pendingPlanner) {
      if (waitingPendingPlanner) waitingSinceMs = validEpoch(pendingPlanner.createdAtMs);
    } else if (!childExecution && !hasPriorActivePlanner) {
      const relevant = scope.filter((step) => !(step.step_type === 14 && step.status === 11) && ![101, 17].includes(step.step_type));
      const last = relevant.at(-1);
      if (last) {
        if (last.step_type === 14) waitingSinceMs = validEpoch(last.inputStartedAtMs);
        else if (last.step_type !== 15 || last.status === 3) {
          waitingSinceMs = validEpoch(last.recordedCompletedAtMs) || validEpoch(last.terminalAtMs);
        }
      }
    }
  }

  return {
    userStepIndex,
    waits,
    waitingSinceMs,
    hasPendingPlanner: waitingPendingPlanner,
    hasStreamingPlanner,
    hasActiveTool,
    turnTerminal,
  };
}

function summarizeAttempts(attributable, ambiguous) {
  const attempts = attributable.flatMap((request) => request.attempts || []);
  const missing = attributable.reduce((sum, request) => sum + (request.missingAttempts || 0), 0);
  const pending = attributable.some((request) => request.pendingAttempt);
  const knownTotals = Object.fromEntries(
    TOKEN_KEYS.map((key) => [key, attempts.reduce((sum, attempt) => sum + (attempt.usage[key] ?? 0), 0)]),
  );
  const totals = Object.fromEntries(
    TOKEN_KEYS.map((key) => [
      key,
      ambiguous || pending || missing || attempts.some((attempt) => attempt.usage[key] === null) ? null : knownTotals[key],
    ]),
  );
  return {
    requestCount: ambiguous || pending ? null : attempts.length + missing,
    knownRequestCount: attempts.length + missing,
    missingUsageRequests: missing + attempts.filter((attempt) => TOKEN_KEYS.some((key) => attempt.usage[key] === null)).length,
    pending,
    associationIncomplete: ambiguous,
    knownTotals,
    ...totals,
  };
}

export function summarizeTurnMetrics(requests, steps, userStepIndex, executors = []) {
  const user = steps.find((step) => step.idx === userStepIndex && step.step_type === 14);
  if (!user) return null;
  const scope = steps.filter((step) => step.idx >= userStepIndex);
  const attributable = requests.filter((request) => request.lastStepIndex >= userStepIndex);
  const ambiguous = requests.some((request) => request.lastStepIndex < 0 && request.stepIndices?.some((idx) => idx > userStepIndex));
  let state = 'unknown';
  let endedAtMs = null;
  const active = scope.some((step) => step.step_type !== 14 && ACTIVE_STEP_STATUSES.has(step.status));
  const executor = executors.filter((item) => item.lastStepIndex >= userStepIndex).at(-1);
  const finalStep = executor && scope.find((step) => step.idx === executor.lastStepIndex);
  const laterExecution = executor && scope.some((step) => step.idx > executor.lastStepIndex && ![14, 101, 17].includes(step.step_type));
  const executionMatches =
    finalStep && (!executor.executionId || !finalStep.executionId || executor.executionId === finalStep.executionId);
  if (user.status === 11) state = 'queued';
  else if (active) state = 'running';
  else if (executor && executionMatches && !laterExecution && ![0, 7, 12].includes(executor.reason)) {
    state = executor.reason === 1 ? 'failed' : [2, 3, 6, 11].includes(executor.reason) ? 'interrupted' : 'completed';
    if (executor.reason === 2) {
      const lastCompleted = validEpoch(finalStep.completedAtMs) || validEpoch(finalStep.terminalAtMs);
      const cancellations = scope
        .filter((step) => [6, 12].includes(step.status) && (!executor.executionId || !step.executionId || step.executionId === executor.executionId))
        .map((step) => validEpoch(step.terminalAtMs) || validEpoch(step.completedAtMs))
        .filter((value) => value && (!lastCompleted || value >= lastCompleted));
      endedAtMs = cancellations.length ? Math.max(...cancellations) : null;
    } else {
      const errorStep = executor.reason === 1 && scope.findLast((step) => step.step_type === 17 && step.idx >= executor.lastStepIndex);
      const end = errorStep || finalStep;
      endedAtMs = validEpoch(end?.completedAtMs) || validEpoch(end?.terminalAtMs);
    }
  } else if ([6, 12].includes(user.status) && scope.every((step) => step.step_type === 14)) {
    state = 'interrupted';
    endedAtMs = validEpoch(user.terminalAtMs);
  }
  const startedAtMs = validEpoch(user.createdAtMs);
  if (startedAtMs && endedAtMs && endedAtMs < startedAtMs) endedAtMs = null;
  return {
    userStepIndex,
    state,
    startedAtMs,
    endedAtMs,
    duration: startedAtMs && endedAtMs ? (endedAtMs - startedAtMs) / 1000 : null,
    ...summarizeAttempts(attributable, ambiguous),
  };
}

export function summarizeSubagentExecution(steps, executors) {
  if (!steps.length) return null;
  const first = steps[0];
  const lastWork = steps.findLast((step) => ![17, 23, 101].includes(step.step_type));
  const executor = executors.at(-1);
  const finalStep = executor && steps.find((step) => step.idx === executor.lastStepIndex);
  const confirmed = finalStep && (!lastWork || lastWork.idx <= finalStep.idx) && ![0, 7, 12].includes(executor.reason);
  const cancelTime = (step) => validEpoch(step.terminalAtMs) || validEpoch(step.recordedCompletedAtMs);
  const doneTime = (step) => validEpoch(step.recordedCompletedAtMs) || validEpoch(step.terminalAtMs);
  let state = 'unknown';
  let endedAtMs = null;
  if (confirmed) {
    state = executor.reason === 1 ? 'failed' : [2, 3, 6, 11].includes(executor.reason) ? 'interrupted' : 'completed';
    if (state === 'interrupted') {
      const lastDoneAt = [6, 12].includes(finalStep.status) ? null : doneTime(finalStep);
      for (const step of steps) {
        const time = [6, 12].includes(step.status) && step.idx >= finalStep.idx ? cancelTime(step) : null;
        if (time && (!lastDoneAt || time >= lastDoneAt)) endedAtMs = Math.max(endedAtMs || 0, time);
      }
    } else {
      const end = state === 'failed' && steps.findLast((step) => step.step_type === 17 && step.idx >= finalStep.idx);
      endedAtMs = doneTime(end || finalStep);
    }
  } else if (lastWork && [6, 12].includes(lastWork.status)) {
    state = 'interrupted';
    endedAtMs = cancelTime(lastWork);
  } else if (steps.some((step) => ACTIVE_STEP_STATUSES.has(step.status))) {
    state = first.status === 11 ? 'queued' : 'running';
  }
  const startedAtMs = validEpoch(first.createdAtMs);
  if (startedAtMs && endedAtMs && endedAtMs < startedAtMs) endedAtMs = null;
  return {
    executionId: first.executionId,
    state,
    startedAtMs,
    endedAtMs,
    duration: startedAtMs && endedAtMs ? (endedAtMs - startedAtMs) / 1000 : null,
  };
}

export function summarizeSubagentTurnMetrics(requests, execution, associationIncomplete) {
  return { ...execution, ...summarizeAttempts(requests, associationIncomplete) };
}
