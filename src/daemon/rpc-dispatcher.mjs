// Binding RPC table dispatcher & main-frame host context guard (Tier 2)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFile } from 'node:child_process';
import { OMNI_BINDING } from '../../vendor/omni-viewer/omni-server.mjs';
import { readGitBranch } from '../capsule/git-branch.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import {
  METRICS_BINDING, REPO_BINDING, THOUGHT_BINDING, USAGE_BINDING, INLINE_DIFF_BINDING,
  SIDEBAR_BINDING, WALLPAPER_BINDING, SUGGESTER_BINDING, PROMPT_ENHANCER_BINDING, PARTITIONS_BINDING, PRISM_DOCK_BINDING, PRISM_PLUS_BINDING,
  WALLPAPER_MAX_PAYLOAD_BYTES, WALLPAPER_ALLOWED_ACTIONS, SUGGESTER_MAX_PAYLOAD_BYTES, SUGGESTER_ALLOWED_ACTIONS,
} from './constants.mjs';
import { serializeJsonForEval, formatJsonArgForEval } from './fs-atomic.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { INLINE_DIFF_MAX_PAYLOAD_BYTES, INLINE_DIFF_MAX_URI_LENGTH } from './inline-diff-filter.mjs';
import { readSafeInlineDiff } from './inline-diff-service.mjs';
import { deliverPeriodicPickerFullToEntry } from './channel-sync-engine.mjs';
import { buildMetricsBindingReply } from './metrics-delta.mjs';
import { handleProjectPartitionsBinding } from './project-partitions-rpc.mjs';

function sendFireAndForgetEval(session, expr, executionContextId = null, timeoutMs = 0, { rethrow = false } = {}) {
  if (!session || session.closed || !expr) return Promise.resolve();
  let trimmed = String(expr).trim();
  while (trimmed.endsWith(';')) trimmed = trimmed.slice(0, -1).trimEnd();
  const params = { expression: `${trimmed};void 0`, returnByValue: false, awaitPromise: false };
  if (typeof executionContextId === 'number' && executionContextId > 0) params.contextId = executionContextId;
  const p = timeoutMs > 0 ? session.send('Runtime.evaluate', params, timeoutMs) : session.send('Runtime.evaluate', params);
  return rethrow ? p : p.catch(() => {});
}

export function isTrustedMainFrameBindingCall(entry, executionContextId) {
  if (!entry) return false;
  const hasCtxId = typeof executionContextId === 'number';
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const meta = hasCtxId && contexts ? contexts.get(executionContextId) : null;
  if (meta) {
    if (meta.isDefault !== true) return false;
    if (meta.type && meta.type !== 'default') return false;
    if (!entry.mainFrameId || !meta.frameId || meta.frameId !== entry.mainFrameId) return false;
    return true;
  }
  if (entry.hasFrameTree || entry.mainFrameId) return false;
  if (contexts && contexts.size > 0) return false;
  if (hasCtxId) return false;
  return isAutomatedTestRuntime();
}

export function isTrustedHostContext(
  entry, ctxId, expectedDocGen = null,
  { stopped = false, expectedContext = undefined, requireTrackedFrames = false, strictContextType = false } = {}
) {
  if (stopped || !entry || entry.session?.closed) return false;
  if (entry.sidebarHostVerified !== true) return false;
  const contexts = entry.contextFrames instanceof Map ? entry.contextFrames : null;
  const hasTrackedFrames = Boolean(entry.hasFrameTree || entry.mainFrameId || (contexts && contexts.size > 0));
  if (!requireTrackedFrames && !hasTrackedFrames) {
    return isTrustedMainFrameBindingCall(entry, ctxId) && isAutomatedTestRuntime();
  }
  if (typeof ctxId !== 'number' || !contexts) return false;
  const currentMeta = contexts.get(ctxId);
  if (!currentMeta) return false;
  if (expectedContext !== undefined && currentMeta !== expectedContext) return false;
  if (currentMeta.isDefault !== true) return false;
  if (strictContextType ? currentMeta.type !== 'default' : currentMeta.type && currentMeta.type !== 'default') return false;
  if (!entry.mainFrameId || currentMeta.frameId !== entry.mainFrameId) return false;
  if (typeof entry.sidebarDocument === 'number') {
    if (typeof entry.sidebarVerifiedDocument === 'number' && entry.sidebarVerifiedDocument !== entry.sidebarDocument) return false;
    if (expectedDocGen !== null && entry.sidebarDocument !== expectedDocGen) return false;
    if (typeof currentMeta.docGen === 'number' && currentMeta.docGen !== entry.sidebarDocument) return false;
  }
  if (typeof entry.sidebarHostContextId === 'number' && entry.sidebarHostContextId !== ctxId) return false;
  return true;
}

export function resolveTrustedBroadcastContextId(other) {
  if (!other || other.session?.closed || other.sidebarHostVerified !== true) return { ok: false, contextId: undefined };
  const contexts = other.contextFrames instanceof Map ? other.contextFrames : null;
  const hasTrackedFrames = Boolean(other.hasFrameTree || other.mainFrameId || (contexts && contexts.size > 0));
  if (!hasTrackedFrames) {
    return isAutomatedTestRuntime()
      ? { ok: true, contextId: typeof other.sidebarHostContextId === 'number' ? other.sidebarHostContextId : undefined }
      : { ok: false, contextId: undefined };
  }
  if (!isTrustedHostContext(other, other.sidebarHostContextId, null, { requireTrackedFrames: true })) return { ok: false, contextId: undefined };
  return { ok: true, contextId: other.sidebarHostContextId };
}

async function handleSettingBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 8192) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object') return;
  const reqId = Number.isSafeInteger(parsed.id) ? parsed.id : null;
  const reply = async (res) => {
    if (reqId !== null && !entry?.session?.closed) {
      await sendFireAndForgetEval(entry.session, `window.__agPrismSettingResolve?.(${reqId | 0},${formatJsonArgForEval(res)})`, executionContextId);
    }
    return res;
  };
  try {
    if (parsed.action === 'request-settings-panel') { await rpc.channelOrchestrator.deliverSettingsChannelToEntry(entry, executionContextId); return; }
    if (parsed.action === 'request-home-studio-panel') { await rpc.channelOrchestrator.deliverHomeStudioChannelToEntry(entry, executionContextId); return; }
    if (parsed.action === 'request-periodic-picker') { await deliverPeriodicPickerFullToEntry(rpc.channelOrchestrator, entry, executionContextId); return; }
    const orch = rpc.channelOrchestrator;
    const isBatch = parsed.action === 'patch-batch' && parsed.entries && typeof parsed.entries === 'object';
    let res;
    if (typeof orch.updateConfigBatchWithResult === 'function') {
      res = orch.updateConfigBatchWithResult(isBatch ? parsed.entries : { [parsed.key]: parsed.value });
    } else {
      const ok = Boolean(isBatch ? orch.updateConfigBatch(parsed.entries) : orch.updateConfigSetting(parsed.key, parsed.value));
      res = { ok, config: rpc.getCdp?.()?.readConfig?.() || null, ...(ok ? {} : { error: 'config_write_failed' }) };
    }
    if (res.ok) {
      if (entry && Number.isSafeInteger(parsed.clientEpoch) && parsed.clientEpoch > 0) entry.pendingAckEpoch = Math.max(Number(entry.pendingAckEpoch || 0), parsed.clientEpoch);
      await rpc.invokeBroadcastConfigRefresh();
    }
    return await reply(res);
  } catch (err) {
    return await reply({ ok: false, config: rpc.getCdp?.()?.readConfig?.() || null, error: sanitizeSecretText(err?.message || 'config_write_failed') });
  }
}

async function handleRepoBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed; try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  const action = parsed?.action || parsed?.type || parsed?.input?.action || parsed?.payload?.action || 'status';
  const inputPayload = parsed?.input && typeof parsed.input === 'object' && !Array.isArray(parsed.input) ? { ...parsed.input }
    : (parsed?.payload && typeof parsed.payload === 'object' && !Array.isArray(parsed.payload) ? { ...parsed.payload } : {});
  delete inputPayload._testOverrides; delete inputPayload.forceBusy; delete inputPayload.convDir; delete inputPayload.archiveDir;
  const passthroughKeys = ['confirm', 'purgeData', 'force', 'manual', 'channel', 'updateChannel', 'version', 'value', 'batchName', 'batch', 'lang', 'mode', 'oldMain', 'hours', 'listOnly', 'autoArchiveOnExit', 'addonId', 'manifestUrl', 'expectedManifestSha256'];
  for (const k of passthroughKeys) { if (inputPayload[k] === undefined && parsed?.[k] !== undefined) inputPayload[k] = parsed[k]; }
  if (inputPayload.version === undefined && typeof parsed?.input === 'string') inputPayload.version = parsed.input;
  const result = await rpc.invokeExecuteRepoAction({ ...inputPayload, action });
  if (reqId !== null) {
    const safeId = Number(reqId) | 0, payloadExpr = formatJsonArgForEval(result);
    await sendFireAndForgetEval(entry.session, `(() => { const r = ${payloadExpr}; if (window.__agPrismRepoBridge && typeof window.__agPrismRepoBridge.resolve === 'function') window.__agPrismRepoBridge.resolve(${safeId}, r); else if (typeof window.__agPrismRepoResolve === 'function') window.__agPrismRepoResolve(${safeId}, r); })()`, executionContextId);
  }
}

async function handleMetricsBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 4096) return;
  let parsed; try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (!reqId) return;
  const tel = rpc.telemetrySubsystem, documentGeneration = entry.sidebarDocument;
  let result;
  if (!tel._customMetricsProvider && tel.isDisabled()) {
    tel.releaseIdle(true); result = { connection: 'disabled', speed: null, groups: [] };
  } else {
    tel.beginActivity();
    try { result = await (await tel.ensureMetricsCollector(entry))(parsed.input || {}); }
    catch (err) { result = { connection: 'offline', error: sanitizeSecretText(err?.message || 'Metrics unavailable'), speed: null, groups: [] }; }
    finally { tel.endActivity(); if (!tel._customMetricsProvider && tel.isDisabled() && tel._telemetryInFlight === 0) tel.releaseIdle(true); }
  }
  if (entry.session.closed || entry.sidebarDocument !== documentGeneration) return;
  result = buildMetricsBindingReply(result, parsed?.input);
  await sendFireAndForgetEval(entry.session, `window.__agPrismMetricsResolve && window.__agPrismMetricsResolve(${Number(reqId) | 0}, ${formatJsonArgForEval(result)})`, executionContextId);
}

function logThoughtFailure(rpc, action, res) {
  if (res?.ok !== false || res?.cancelled) return;
  const host = typeof rpc?.log === 'function' ? rpc : typeof rpc?.channelOrchestrator?.log === 'function' ? rpc.channelOrchestrator : typeof rpc?.updateStorageSubsystem?.log === 'function' ? rpc.updateStorageSubsystem : null;
  if (!host) return;
  const err = sanitizeSecretText(res.error || res.reason || res.code || 'unknown').replace(/\s+/g, ' ').slice(0, 160);
  const now = typeof rpc._now === 'function' ? rpc._now() : Date.now();
  const key = `${action}|${err}`, prev = rpc._thoughtErrLog;
  if (prev && prev.key === key && now - prev.at < 15000) { prev.suppressed += 1; return; }
  const sup = prev && prev.key === key && prev.suppressed > 0 ? ` (+${prev.suppressed} suppressed)` : '';
  rpc._thoughtErrLog = { key, at: now, suppressed: 0 };
  host.log(`[!] thought:${action} failed: ${err}${sup}`);
}

async function handleThoughtBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 131072) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const input = parsed?.input && typeof parsed.input === 'object' ? parsed.input : {};
  const action = parsed?.action || input.action || 'get-config';

  let result;
  try {
    const svc = await rpc.channelOrchestrator.ensureThoughtService();
    if (!svc) result = { ok: false, error: 'thought_service_unavailable' };
    else if (action === 'get-config') result = svc.getSanitizedConfig();
    else if (action === 'save-config') result = svc.saveConfig(input);
    else if (action === 'get-cache') {
      if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
      result = svc.getWarmCacheSnapshot(Number(input.limit) > 0 ? Number(input.limit) : 40, Number(input.maxChars) > 0 ? Number(input.maxChars) : 80000);
    } else if (action === 'cache-stats') {
      if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
      result = svc.getCacheStats();
    } else if (action === 'clear-cache') result = svc.clearCache();
    else if (action === 'cancel-translate') result = svc.cancelPending(input.requestId !== undefined || input.key !== undefined ? input : parsed?.requestId ?? parsed?.key ?? input);
    else if (action === 'fetch-models') result = await svc.fetchModels(input);
    else if (action === 'test-connection') result = await svc.testConnection(input);
    else if (action === 'diagnose') result = typeof svc.diagnose === 'function' ? await svc.diagnose(input) : { ok: false, error: 'diagnose_not_supported' };
    else if (action === 'translate-stream') {
      const THOUGHT_STREAM_FRAME_MS = 56;
      let lastSent = '', pendingPartial = null, sendingPartial = false, lastFrameAt = 0, frameTimer = null, streamDone = false;
      const clearFrameTimer = () => { if (frameTimer !== null) { rpc._clearTimeout(frameTimer); frameTimer = null; } };
      const scheduleFlushPartial = () => {
        if (streamDone || sendingPartial || pendingPartial === null || !entry || entry.session.closed) return;
        const elapsed = lastFrameAt > 0 ? rpc._now() - lastFrameAt : THOUGHT_STREAM_FRAME_MS;
        if (elapsed >= THOUGHT_STREAM_FRAME_MS) { clearFrameTimer(); void flushPartial(); return; }
        if (frameTimer === null) {
          frameTimer = rpc._setTimeout(() => { frameTimer = null; if (!streamDone && pendingPartial !== null) void flushPartial(); }, THOUGHT_STREAM_FRAME_MS - elapsed);
          frameTimer?.unref?.();
        }
      };
      const flushPartial = async () => {
        if (sendingPartial) return;
        sendingPartial = true;
        try {
          while (pendingPartial !== null) {
            if (streamDone || !entry || entry.session.closed) { pendingPartial = null; break; }
            const target = pendingPartial;
            pendingPartial = null;
            if (target === lastSent) continue;
            const frame = lastSent.length > 0 && target.startsWith(lastSent) ? { a: target.slice(lastSent.length), o: lastSent.length } : target;
            const safeId = Number(reqId) | 0;
            const chunkExpr = `window.__agPrismThoughtOnChunk && window.__agPrismThoughtOnChunk(${safeId}, ${serializeJsonForEval(frame)})`;
            try {
              await sendFireAndForgetEval(entry.session, chunkExpr, executionContextId, 0, { rethrow: true });
              lastSent = target;
              lastFrameAt = rpc._now();
            } catch { lastSent = ''; }
            if (pendingPartial !== null && !streamDone && rpc._now() - lastFrameAt < THOUGHT_STREAM_FRAME_MS) break;
          }
        } finally {
          sendingPartial = false;
          if (!streamDone && pendingPartial !== null) scheduleFlushPartial();
        }
      };
      try {
        result = await svc.translateThought({
          text: input.text || '', mode: input.mode || 'ai', priority: Number(input.priority || 0),
          requestId: input.requestId ? String(input.requestId) : '', force: Boolean(input.force),
          bypassCache: Boolean(input.bypassCache), targetLang: input.targetLang || input.lang || '',
          onPartial: (partialText) => {
            if (streamDone || !entry || entry.session.closed) return;
            pendingPartial = String(partialText || '');
            scheduleFlushPartial();
          },
        });
      } finally { streamDone = true; pendingPartial = null; clearFrameTimer(); }
    } else {
      result = { ok: false, error: `Unknown thought action: ${action}` };
    }
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }
  logThoughtFailure(rpc, action, result);
  const saved = action === 'save-config' && result?.ok;
  if (!entry.session.closed) {
    await sendFireAndForgetEval(entry.session, `window.__agPrismThoughtResolve && window.__agPrismThoughtResolve(${Number(reqId) | 0}, ${formatJsonArgForEval(result)})`, executionContextId);
  }
  if (saved) {
    const peerExpr = `(() => { try { (document.getElementById?.('opp-thought-slot') || document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec'))?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {} })()`;
    const tasks = [];
    for (const other of rpc.sessionRegistry.sessions.values()) {
      if (!other || other === entry) continue;
      const target = resolveTrustedBroadcastContextId(other);
      if (target.ok) tasks.push(sendFireAndForgetEval(other.session, peerExpr, target.contextId, 2000));
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  }
}

async function handleUsageBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const tel = rpc.telemetrySubsystem;
  const cfg = rpc.getCdp?.()?.readConfig?.() || {};
  let result = { ok: true, disabled: true, usage: null };
  if (cfg.telemetryModule !== 'off' && cfg.telemetryModule !== false && !tel.isDisabled?.(cfg)) {
    tel.beginActivity();
    try {
      const scopeKey = typeof parsed.scopeKey === 'string' ? parsed.scopeKey.trim() : '';
      result = await tel.fetchUsageRollupBatch(parsed.items, {
        action: parsed.action || 'fetch-batch', includeSummaries: Boolean(parsed.includeSummaries), entry,
        ...(scopeKey ? { scopeKey } : {}),
      });
    } catch (err) {
      result = { ok: false, error: sanitizeSecretText(err?.message || err), records: [] };
    } finally { tel.endActivity(); }
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const resolveExpr = `window.__agPrismUsageResolve && window.__agPrismUsageResolve(${safeId}, ${formatJsonArgForEval(result)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

async function handleInlineDiffBinding(_rpc, entry, payload, executionContextId) {
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const expectedDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const checkCtx = () =>
    isTrustedHostContext(entry, executionContextId, expectedDocGen, {
      expectedContext: initialCtx,
      requireTrackedFrames: true,
    });
  if (!checkCtx()) return;
  if (typeof payload !== 'string' || payload.length > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  if (Buffer.byteLength(payload, 'utf8') > INLINE_DIFF_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  if (!Number.isSafeInteger(parsed.id) || parsed.id < 0) return;
  if (parsed.action !== 'readInlineDiff') return;
  if (typeof parsed.uri !== 'string' || parsed.uri.length > INLINE_DIFF_MAX_URI_LENGTH) return;

  const reqId = serializeJsonForEval(Math.trunc(Number(parsed.id)));
  const hints =
    parsed.hints && typeof parsed.hints === 'object' && !Array.isArray(parsed.hints)
      ? {
          additions: Number.isSafeInteger(parsed.hints.additions) && parsed.hints.additions >= 0 ? parsed.hints.additions : 0,
          deletions: Number.isSafeInteger(parsed.hints.deletions) && parsed.hints.deletions >= 0 ? parsed.hints.deletions : 0,
          ...(parsed.hints.isCreated === true ? { isCreated: true } : {}),
        }
      : undefined;
  const rpcOpts = {};
  if (hints) rpcOpts.hints = hints;
  if (parsed.expand === true) rpcOpts.expand = true;
  let resp;
  try {
    resp = await readSafeInlineDiff(parsed.uri, rpcOpts);
  } catch {
    resp = { ok: false, error: 'internal_error' };
  }
  if (checkCtx()) {
    const resolveExpr = `window.__agPrismInlineDiffResolve?.(${reqId}, ${formatJsonArgForEval(resp)})`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return resp;
}

async function handleOmniBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > 65536) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const action = typeof parsed.action === 'string' ? parsed.action : '';
  const mergedParams = {
    ...parsed,
    ...(parsed.params && typeof parsed.params === 'object' ? parsed.params : {}),
    ...(parsed.input && typeof parsed.input === 'object' ? parsed.input : {}),
    ...(parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {}),
  };
  let result;
  if (!rpc.channelOrchestrator.isChannelEnabled('omni')) {
    result = { ok: false, error: 'omni_disabled' };
  } else {
    try {
      const srv = await rpc.channelOrchestrator.ensureOmniServer();
      result = await srv.handleRpcAction(action, mergedParams);
    } catch (err) {
      result = { ok: false, error: sanitizeSecretText(err?.message || err) };
    }
  }
  if (!entry.session.closed) {
    const safeId = Number(reqId) | 0;
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismOmniBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); if (typeof window.__agPrismOmniResolve === 'function' && (!b || window.__agPrismOmniResolve !== b.resolve)) window.__agPrismOmniResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
}

async function handleSidebarBinding(rpc, entry, payload, executionContextId) {
  const initialCtx = typeof executionContextId === 'number' ? entry.contextFrames?.get(executionContextId) : undefined;
  const services = rpc.channelOrchestrator.services;
  const checkHost = () => isTrustedHostContext(entry, executionContextId, null, { stopped: Boolean(services._sidebarStopped), expectedContext: initialCtx, requireTrackedFrames: true, strictContextType: true });
  if (!checkHost()) return;
  const cdp = rpc.getCdp();
  if (cdp?.readConfig?.()?.sidebarStudio !== 'on') {
    return { ok: false, error: 'Chat Beta is disabled' };
  }
  if (typeof payload !== 'string') return;
  const SIDEBAR_MAX_PAYLOAD_BYTES = 12 * 1024 * 1024;
  if (payload.length > SIDEBAR_MAX_PAYLOAD_BYTES) return;
  const payloadBytes = Buffer.byteLength(payload, 'utf8');
  if (payloadBytes > SIDEBAR_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || !Number.isSafeInteger(parsed.id) || parsed.id < 1) return;
  if (parsed.action !== 'import-spark-file' && payloadBytes > 128 * 1024) return;
  const { id, input: _transportCopy, ...request } = parsed;
  const safeId = serializeJsonForEval(Math.trunc(Number(id)));
  const unavailable = {
    ok: false,
    error: { code: 'CAPABILITY_UNAVAILABLE', message: 'Sidebar Studio service unavailable', retryable: true },
  };
  let result = unavailable;
  try {
    if (rpc.getCdp()?.readConfig?.()?.sidebarStudio === 'on') {
      const svc = await rpc.channelOrchestrator.ensureSidebarService();
      if (!checkHost()) return;
      if (typeof svc?.handleRpc === 'function') result = await svc.handleRpc(request);
    } else {
      result = { ok: false, error: 'Chat Beta is disabled' };
    }
  } catch {}
  if (checkHost()) {
    const jsonRes = formatJsonArgForEval(result);
    const resolveExpr = `(() => { const r = ${jsonRes}; const b = window.__agPrismSidebarBridge; if (b && typeof b.resolve === 'function') b.resolve(${safeId}, r); if (typeof window.__agPrismSidebarResolve === 'function' && (!b || window.__agPrismSidebarResolve !== b.resolve)) window.__agPrismSidebarResolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  return result;
}

const PARTITIONS_RPC_HELPERS = Object.freeze({ isTrustedHostContext, resolveTrustedBroadcastContextId, sendFireAndForgetEval });
const dispatchProjectPartitionsBinding = (rpc, entry, payload, ctxId) => handleProjectPartitionsBinding(rpc, entry, payload, ctxId, PARTITIONS_RPC_HELPERS);

async function executeNonStreamThoughtAction(svc, action, input) {
  if (!svc) return { ok: false, error: 'thought_service_unavailable' };
  if (action === 'get-config') return svc.getSanitizedConfig();
  if (action === 'save-config') return svc.saveConfig(input);
  if (action === 'get-cache') {
    if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
    return svc.getWarmCacheSnapshot(Number(input.limit) > 0 ? Number(input.limit) : 40, Number(input.maxChars) > 0 ? Number(input.maxChars) : 80000);
  }
  if (action === 'cache-stats') {
    if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync();
    return svc.getCacheStats();
  }
  if (action === 'clear-cache') return svc.clearCache();
  if (action === 'fetch-models') return svc.fetchModels(input);
  if (action === 'test-connection') return svc.testConnection(input);
  if (action === 'diagnose') return typeof svc.diagnose === 'function' ? svc.diagnose(input) : { ok: false, error: 'diagnose_not_supported' };
  return { ok: false, error: `Unknown thought action: ${action}` };
}

const DEFAULT_PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALLOWED_SPLASH_ACTIONS = new Set(['preview', 'open-folder', 'install-shortcut', 'uninstall-shortcut']);

function resolveSplashLauncherPaths(rpc) {
  const cdp = rpc?.getCdp?.();
  const cfgPath = typeof cdp?.CONFIG_FILE === 'string' && cdp.CONFIG_FILE.trim() ? path.resolve(cdp.CONFIG_FILE) : '';
  const rootDir =
    (typeof rpc?.channelOrchestrator?.rootDir === 'string' && rpc.channelOrchestrator.rootDir.trim()
      ? path.resolve(rpc.channelOrchestrator.rootDir)
      : '') ||
    (typeof cdp?.ROOT_DIR === 'string' && cdp.ROOT_DIR.trim() ? path.resolve(cdp.ROOT_DIR) : '') ||
    (cfgPath ? path.dirname(cfgPath) : '') ||
    DEFAULT_PLUGIN_ROOT;
  const dirPath = path.join(rootDir, 'splash-launcher');
  return {
    rootDir,
    dirPath,
    exePath: path.join(dirPath, 'AntigravitySplashLauncher.exe'),
    configPath: path.join(dirPath, 'config.json'),
    installBatPath: path.join(dirPath, 'install.bat'),
    uninstallBatPath: path.join(dirPath, 'uninstall.bat'),
  };
}

function execBatSilent(batPath, cwd) {
  return new Promise((resolve) => {
    execFile(
      'cmd.exe',
      ['/c', batPath, '--silent'],
      { cwd, windowsHide: true, timeout: 20000, maxBuffer: 64 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          resolve({ ok: false, error: sanitizeSecretText(err.message || String(err)) });
        } else {
          resolve({ ok: true, output: String(stdout || stderr || '').trim().slice(0, 400) });
        }
      }
    );
  });
}

const PRISM_PLUS_MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
const PRISM_PLUS_DEFAULT_MAX_PAYLOAD_BYTES = 65536;

async function handlePrismPlusBinding(rpc, entry, payload, executionContextId) {
  if (typeof payload !== 'string' || payload.length > PRISM_PLUS_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  const reqId = parsed && Number.isSafeInteger(parsed.id) ? parsed.id : null;
  if (reqId === null) return;
  const expectedDocGen = typeof entry?.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const action = parsed?.action || '';
  if (
    payload.length > PRISM_PLUS_DEFAULT_MAX_PAYLOAD_BYTES &&
    action !== 'neko-upload-frame' &&
    action !== 'neko-upload-audio'
  ) {
    return;
  }
  let result;
  let thoughtSaved = false;
  try {
    const svcs = rpc.channelOrchestrator?.services;
    if (action === 'get-weather') {
      const ws = svcs?.ensureWeatherService?.();
      if (!ws) result = { ok: false, error: 'weather_service_unavailable' };
      else result = await ws.getWeather({ city: parsed.city, day: parsed.day, force: Boolean(parsed.force) });
    } else if (action === 'get-hakimi-asset') {
      const store = svcs?.getHakimiAssetStore?.();
      if (!store) result = { ok: false, error: 'hakimi_store_unavailable' };
      else result = store.getAsset(parsed.outfit || parsed.mode, parsed.pose);
    } else if (action === 'get-hakimi-outfit') {
      const store = svcs?.getHakimiAssetStore?.();
      if (!store) result = { ok: false, error: 'hakimi_store_unavailable' };
      else result = store.getOutfitBundle(parsed.outfit || parsed.mode);
    } else if (action === 'thought-rpc') {
      const sub = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};
      const subAction = sub.action || 'get-config';
      const svc = await rpc.channelOrchestrator?.ensureThoughtService?.();
      result = await executeNonStreamThoughtAction(svc, subAction, sub);
      thoughtSaved = subAction === 'save-config' && Boolean(result?.ok);
    } else if (action === 'get-hakimi-metrics') {
      const tel = rpc.telemetrySubsystem;
      if (!tel || (!tel._customMetricsProvider && tel.isDisabled?.())) {
        result = { ok: false, disabled: true, groups: [], model: '', todayTokens: null };
      } else {
        tel.beginActivity();
        try {
          const scopeKey = typeof tel.resolveEntryScopeKey === 'function' ? tel.resolveEntryScopeKey(entry) : 'local';
          const collectorEntry = tel._customMetricsProvider ? entry : (scopeKey === 'local' ? null : entry);
          const collect = await tel.ensureMetricsCollector(collectorEntry);
          const convId = typeof parsed.conversationId === 'string' && parsed.conversationId.trim()
            ? parsed.conversationId.trim()
            : undefined;
          const snap = await collect({
            ...(convId ? { conversationId: convId } : {}),
            includeUsage: true,
            includeConversations: false,
          });
          let usageSnap = snap?.usage || null;
          if (
            scopeKey === 'local' &&
            !tel._customMetricsProvider &&
            tel._lazyUsage?.pending &&
            usageSnap &&
            usageSnap.syncing === true &&
            !(Number(usageSnap.requests) > 0)
          ) {
            await Promise.race([
              tel._lazyUsage.pending.catch(() => {}),
              new Promise((r) => setTimeout(r, 1200)),
            ]);
            const refreshedUsage = await tel._lazyUsage
              .snapshot({ sync: false, groups: Array.isArray(snap?.groups) ? snap.groups : null })
              .catch(() => null);
            if (refreshedUsage) usageSnap = refreshedUsage;
          }
          const model = String(snap?.speed?.context?.model || snap?.speed?.model || '').trim();
          const groups = Array.isArray(snap?.groups) ? snap.groups : [];
          const todayTokens =
            typeof usageSnap?.todayTokens === 'number' && Number.isFinite(usageSnap.todayTokens)
              ? usageSnap.todayTokens
              : null;
          result = {
            ok: true,
            connection: snap?.connection || 'live',
            model,
            groups,
            todayTokens,
            syncing: Boolean(usageSnap?.syncing),
          };
        } finally {
          tel.endActivity();
          if (!tel._customMetricsProvider && tel.isDisabled?.() && tel._telemetryInFlight === 0) {
            tel.releaseIdle(true);
          }
        }
      }
    } else if (action === 'get-capsule-snapshot') {
      const cap = svcs?.ensureCapsuleService?.();
      if (!cap) result = { ok: false, error: 'capsule_service_unavailable' };
      else result = cap.getSnapshot(parsed.conversationId, parsed.prefs || null);
    } else if (action === 'get-git-branch') {
      result = readGitBranch(parsed.workspaceUri || parsed.path || '');
    } else if (action === 'neko-get-boot') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else result = neko.getBoot();
    } else if (action === 'neko-save-prefs') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else result = neko.savePrefs(parsed.patch && typeof parsed.patch === 'object' ? parsed.patch : parsed.prefs);
    } else if (action === 'neko-get-state') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else {
        const cap = svcs?.ensureCapsuleService?.() || null;
        result = await neko.getState({
          convId: parsed.convId || parsed.conversationId || '',
          forceRefresh: parsed.forceRefresh ?? parsed.force ?? false,
          telemetrySubsystem: rpc.telemetrySubsystem || null,
          capsuleService: cap,
          entry,
        });
      }
    } else if (action === 'neko-upload-frame') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else result = neko.uploadFrame(parsed.frameKey, parsed.dataUri, parsed.fileName);
    } else if (action === 'neko-reset-frames') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else result = neko.resetFrames(parsed.frameKey);
    } else if (action === 'neko-upload-audio') {
      const neko = svcs?.ensureNekoService?.();
      if (!neko) result = { ok: false, error: 'neko_service_unavailable' };
      else result = neko.uploadAudio(parsed.dataUri, parsed.fileName);
    } else if (action === 'bookmarks-rpc') {
      const bm = svcs?.ensureBookmarksService?.();
      if (!bm || typeof bm.handleRpc !== 'function') result = { ok: false, error: 'bookmarks_service_unavailable' };
      else result = await bm.handleRpc(parsed.subAction, parsed);
    } else if (action === 'get-splash-launcher-status') {
      const paths = resolveSplashLauncherPaths(rpc);
      result = {
        ok: true,
        available: fs.existsSync(paths.exePath),
        exePath: paths.exePath,
        dirPath: paths.dirPath,
        configPath: paths.configPath,
        installBatPath: paths.installBatPath,
        uninstallBatPath: paths.uninstallBatPath,
        silent: true,
      };
    } else if (action === 'run-splash-launcher-action') {
      const subAction = String(parsed.subAction || parsed.splashAction || '').trim();
      if (!ALLOWED_SPLASH_ACTIONS.has(subAction)) {
        result = { ok: false, error: 'invalid_splash_action' };
      } else {
        const paths = resolveSplashLauncherPaths(rpc);
        if (subAction === 'preview') {
          if (!fs.existsSync(paths.exePath)) {
            result = { ok: false, error: 'splash_launcher_missing', exePath: paths.exePath };
          } else {
            const child = spawn(paths.exePath, ['--preview-only'], {
              cwd: paths.dirPath,
              detached: true,
              stdio: 'ignore',
              windowsHide: false,
            });
            child.on('error', () => {});
            child.unref();
            result = { ok: true, action: 'preview', exePath: paths.exePath };
          }
        } else if (subAction === 'open-folder') {
          if (!fs.existsSync(paths.dirPath)) {
            result = { ok: false, error: 'splash_launcher_dir_missing', dirPath: paths.dirPath };
          } else {
            const child = spawn('explorer.exe', [paths.dirPath], {
              detached: true,
              stdio: 'ignore',
            });
            child.on('error', () => {});
            child.unref();
            result = { ok: true, action: 'open-folder', dirPath: paths.dirPath };
          }
        } else if (subAction === 'install-shortcut') {
          if (!fs.existsSync(paths.installBatPath)) {
            result = { ok: false, error: 'install_bat_missing', installBatPath: paths.installBatPath };
          } else {
            const batRes = await execBatSilent(paths.installBatPath, paths.dirPath);
            result = { ...batRes, action: 'install-shortcut', installBatPath: paths.installBatPath };
          }
        } else if (subAction === 'uninstall-shortcut') {
          if (!fs.existsSync(paths.uninstallBatPath)) {
            result = { ok: false, error: 'uninstall_bat_missing', uninstallBatPath: paths.uninstallBatPath };
          } else {
            const batRes = await execBatSilent(paths.uninstallBatPath, paths.dirPath);
            result = { ...batRes, action: 'uninstall-shortcut', uninstallBatPath: paths.uninstallBatPath };
          }
        }
      }
    } else {
      result = { ok: false, error: `Unknown prismPlus action: ${action}` };
    }
  } catch (err) {
    result = { ok: false, error: sanitizeSecretText(err?.message || err) };
  }
  if (!entry.session.closed && (expectedDocGen === null || entry.sidebarDocument === expectedDocGen)) {
    await sendFireAndForgetEval(entry.session, `window.__agPrismPlusResolve && window.__agPrismPlusResolve(${Number(reqId) | 0}, ${formatJsonArgForEval(result)})`, executionContextId);
  }
  if (thoughtSaved) {
    const peerExpr = `(() => { try { (document.getElementById?.('opp-thought-slot') || document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec'))?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {} })()`;
    const tasks = [];
    const sessions = rpc.sessionRegistry?.sessions;
    if (sessions && typeof sessions.values === 'function') {
      for (const other of sessions.values()) {
        if (!other || other === entry) continue;
        const target = resolveTrustedBroadcastContextId(other);
        if (target.ok) tasks.push(sendFireAndForgetEval(other.session, peerExpr, target.contextId, 2000));
      }
    }
    if (tasks.length > 0) await Promise.allSettled(tasks);
  }
}

const STATIC_BINDING_TABLE = Object.freeze({
  [REPO_BINDING]: handleRepoBinding, [METRICS_BINDING]: handleMetricsBinding, [THOUGHT_BINDING]: handleThoughtBinding,
  [USAGE_BINDING]: handleUsageBinding, [INLINE_DIFF_BINDING]: handleInlineDiffBinding, [OMNI_BINDING]: handleOmniBinding,
  [SIDEBAR_BINDING]: handleSidebarBinding, [PARTITIONS_BINDING]: dispatchProjectPartitionsBinding,
  [PRISM_PLUS_BINDING]: handlePrismPlusBinding,
});

export class RpcDispatcher {
  constructor({
    getCdp = () => null, sessionRegistry = null, channelOrchestrator = null, telemetrySubsystem = null,
    updateStorageSubsystem = null, invokeExecuteRepoAction = null, invokeBroadcastConfigRefresh = null,
    invokeEnsureMainFrameId = null, invokeVerifyAndHealEntry = null, clock = null,
  } = {}) {
    this._getCdp = getCdp; this.sessionRegistry = sessionRegistry; this.channelOrchestrator = channelOrchestrator;
    this.telemetrySubsystem = telemetrySubsystem; this.updateStorageSubsystem = updateStorageSubsystem;
    this._invokeExecuteRepoAction = invokeExecuteRepoAction; this._invokeBroadcastConfigRefresh = invokeBroadcastConfigRefresh;
    this._invokeEnsureMainFrameId = invokeEnsureMainFrameId; this._invokeVerifyAndHealEntry = invokeVerifyAndHealEntry;
    this._now = typeof clock?.now === 'function' ? clock.now : Date.now;
    this._setTimeout = typeof clock?.setTimeout === 'function' ? clock.setTimeout : setTimeout;
    this._clearTimeout = typeof clock?.clearTimeout === 'function' ? clock.clearTimeout : clearTimeout;
  }

  getCdp() { return this._getCdp(); }
  resolveTrustedBroadcastContextId(other) { return resolveTrustedBroadcastContextId(other); }

  invokeExecuteRepoAction(payload) { return typeof this._invokeExecuteRepoAction === 'function' ? this._invokeExecuteRepoAction(payload) : this.updateStorageSubsystem.executeRepoAction(payload); }
  invokeBroadcastConfigRefresh() { return typeof this._invokeBroadcastConfigRefresh === 'function' ? this._invokeBroadcastConfigRefresh() : this.channelOrchestrator.broadcastConfigRefresh(); }
  invokeEnsureMainFrameId(entry, timeoutMs, retries) { return typeof this._invokeEnsureMainFrameId === 'function' ? this._invokeEnsureMainFrameId(entry, timeoutMs, retries) : this.sessionRegistry.ensureMainFrameId(entry, timeoutMs, retries); }
  invokeVerifyAndHealEntry(entry, force = false) { return typeof this._invokeVerifyAndHealEntry === 'function' ? this._invokeVerifyAndHealEntry(entry, force) : this.channelOrchestrator?.verifyAndHealEntry?.(entry, force); }

  async handleBindingCall(entry, { name, payload, executionContextId }) {
    if (!isTrustedMainFrameBindingCall(entry, executionContextId)) {
      if (!entry || entry.mainFrameId || entry.session?.closed) return;
      const meta = typeof executionContextId === 'number' && entry.contextFrames instanceof Map ? entry.contextFrames.get(executionContextId) : null;
      if (meta && (meta.isDefault !== true || (meta.type && meta.type !== 'default'))) return;
      await this.invokeEnsureMainFrameId(entry, 3000, 0);
      if (!isTrustedMainFrameBindingCall(entry, executionContextId)) return;
    }
    const cdp = this.getCdp();
    if (name === cdp?.SETTING_BINDING || name === cdp?.LEGACY_SETTING_BINDING) return handleSettingBinding(this, entry, payload, executionContextId);
    if (name === (cdp?.PARTITIONS_BINDING || PARTITIONS_BINDING)) return dispatchProjectPartitionsBinding(this, entry, payload, executionContextId);
    const handler = STATIC_BINDING_TABLE[name];
    if (typeof handler === 'function') return handler(this, entry, payload, executionContextId);
  }
}
