// Obsidian Prism Plus — Standalone Neko Pet Backend Service (Prefs, Assets, Uploads, Direct LS Quota & Waiting Scan)
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import {
  assertNotSymlinkSync,
  hasSymlinkSegment,
  isPathWithinRoot,
  writeFileAtomicSync,
} from '../daemon/fs-atomic.mjs';

export const FRAME_KEYS = Object.freeze(['idle', 'eat', 'grin', 'xd', 'wait']);
export const BUILTIN_SKINS = Object.freeze(['purple', 'heterochromia']);
export const SOUND_FILES = Object.freeze([
  'boing_press',
  'boing_release',
  'nya_press',
  'nya_release',
  'duck_press',
  'duck_release',
  'combo_chime',
  'review_alert',
]);

const SOUND_SETS = Object.freeze(['boing', 'nya', 'duck', 'custom']);
const MAX_UPLOAD_BYTES = Math.floor(2.5 * 1024 * 1024); // 2.5 MB
const MAX_STATIC_ASSET_BYTES = 4 * 1024 * 1024;
const MAX_PREFS_BYTES = 512 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_CONV_ID_RE = /^[0-9a-zA-Z_-]{4,128}$/;

const IMAGE_MIME_TO_EXT = Object.freeze({
  'image/png': '.png',
  'image/webp': '.webp',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/gif': '.gif',
});

const IMAGE_EXT_TO_MIME = Object.freeze({
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
});

const AUDIO_MIME_TO_EXT = Object.freeze({
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/wave': '.wav',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/webm': '.webm',
});

const AUDIO_EXT_TO_MIME = Object.freeze({
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
});

const DEFAULT_ANCHOR = Object.freeze({
  v: 2,
  hAnchor: 'right',
  hDist: 0,
  vAnchor: 'bottom',
  vDist: 0,
});

const DEFAULT_CUSTOM_FRAMES = Object.freeze({
  idle: '',
  eat: '',
  grin: '',
  xd: '',
  wait: '',
});

export const DEFAULT_NEKO_PREFS = Object.freeze({
  prefsVersion: 2,
  enabled: true,
  patCount: 0,
  skin: 'purple',
  size: 112,
  bubbleScale: 1,
  opacity: 1,
  soundEnabled: true,
  soundSet: 'boing',
  volume: 0.78,
  completionEasterEgg: true,
  completionSound: false,
  turnCostBubble: true,
  reviewAlertEnabled: true,
  reviewAlertSound: true,
  anchor: DEFAULT_ANCHOR,
  customDialogues: Object.freeze([]),
  customFrames: DEFAULT_CUSTOM_FRAMES,
  customAudioPath: '',
});

function sanitizeSingleLineString(raw, maxLen = 260) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\0\r\n]/g, '').trim().slice(0, maxLen);
}

function normalizeAnchor(raw, prefsVersion) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ANCHOR };
  const hAnchor = raw.hAnchor === 'left' ? 'left' : 'right';
  const vAnchor = raw.vAnchor === 'top' ? 'top' : 'bottom';
  let hDist = Number.isFinite(Number(raw.hDist))
    ? Math.max(0, Math.min(4000, Math.round(Number(raw.hDist))))
    : DEFAULT_ANCHOR.hDist;
  let vDist = Number.isFinite(Number(raw.vDist))
    ? Math.max(0, Math.min(4000, Math.round(Number(raw.vDist))))
    : DEFAULT_ANCHOR.vDist;
  if ((!prefsVersion || Number(prefsVersion) < 2) && hAnchor === 'right' && vAnchor === 'bottom' && hDist <= 24 && vDist <= 32) {
    hDist = 0;
    vDist = 0;
  }
  return { v: 2, hAnchor, hDist, vAnchor, vDist };
}

function normalizeCustomDialogues(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const txt = sanitizeSingleLineString(String(item ?? ''), 120);
    if (!txt || seen.has(txt)) continue;
    seen.add(txt);
    out.push(txt);
    if (out.length >= 60) break;
  }
  return out;
}

function normalizeCustomFrames(raw) {
  const out = { idle: '', eat: '', grin: '', xd: '', wait: '' };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of FRAME_KEYS) {
    out[k] = sanitizeSingleLineString(raw[k], 512);
  }
  return out;
}

export function normalizeNekoPrefs(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawVer = src.prefsVersion;
  const sz = Number(src.size ?? DEFAULT_NEKO_PREFS.size);
  const bs = Number(src.bubbleScale ?? DEFAULT_NEKO_PREFS.bubbleScale);
  const op = Number(src.opacity ?? DEFAULT_NEKO_PREFS.opacity);
  const vol = Number(src.volume ?? DEFAULT_NEKO_PREFS.volume);
  const pats = Number(src.patCount ?? DEFAULT_NEKO_PREFS.patCount);
  const skinRaw = typeof src.skin === 'string' ? src.skin.trim().toLowerCase() : DEFAULT_NEKO_PREFS.skin;
  const soundSetRaw = typeof src.soundSet === 'string' ? src.soundSet.trim().toLowerCase() : DEFAULT_NEKO_PREFS.soundSet;

  return {
    prefsVersion: 2,
    enabled: src.enabled !== false,
    patCount: Number.isFinite(pats) && pats >= 0 ? Math.floor(pats) : 0,
    skin: BUILTIN_SKINS.includes(skinRaw) ? skinRaw : 'purple',
    size: Number.isFinite(sz) ? Math.max(64, Math.min(200, Math.round(sz))) : DEFAULT_NEKO_PREFS.size,
    bubbleScale: Number.isFinite(bs) ? Math.max(0.65, Math.min(1.6, Math.round(bs * 100) / 100)) : 1,
    opacity: Number.isFinite(op) ? Math.max(0.35, Math.min(1, Math.round(op * 100) / 100)) : 1,
    soundEnabled: src.soundEnabled !== false,
    soundSet: SOUND_SETS.includes(soundSetRaw) ? soundSetRaw : 'boing',
    volume: Number.isFinite(vol) ? Math.max(0, Math.min(1, Math.round(vol * 100) / 100)) : DEFAULT_NEKO_PREFS.volume,
    completionEasterEgg: src.completionEasterEgg !== false,
    completionSound: Boolean(src.completionSound),
    turnCostBubble: src.turnCostBubble !== false,
    reviewAlertEnabled: src.reviewAlertEnabled !== false,
    reviewAlertSound: src.reviewAlertSound !== false,
    anchor: normalizeAnchor(src.anchor, rawVer),
    customDialogues: normalizeCustomDialogues(src.customDialogues),
    customFrames: normalizeCustomFrames(src.customFrames),
    customAudioPath: sanitizeSingleLineString(src.customAudioPath, 512),
  };
}

function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isFinite(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function readJsonNoSymlink(filePath, maxBytes = MAX_PREFS_BYTES) {
  try {
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile() || st.size <= 0 || st.size > maxBytes) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseDataUri(dataUri, mimeToExtMap, maxBytes = MAX_UPLOAD_BYTES) {
  if (typeof dataUri !== 'string') return { ok: false, error: 'invalid_data_uri' };
  const trimmed = dataUri.trim();
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx <= 0 || !trimmed.startsWith('data:')) {
    return { ok: false, error: 'invalid_data_uri' };
  }
  const header = trimmed.slice(5, commaIdx);
  const b64Part = trimmed.slice(commaIdx + 1).replace(/\s+/g, '');
  const parts = header.split(';').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (parts.length < 2 || parts[parts.length - 1] !== 'base64') {
    return { ok: false, error: 'invalid_data_uri' };
  }
  const rawMime = parts[0];
  const ext = mimeToExtMap[rawMime];
  if (!ext) {
    return { ok: false, error: 'unsupported_mime', mime: rawMime };
  }
  if (!b64Part || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64Part)) {
    return { ok: false, error: 'invalid_base64' };
  }
  if (b64Part.length > Math.ceil((maxBytes * 4) / 3) + 16) {
    return { ok: false, error: 'payload_too_large', maxBytes };
  }
  const buffer = Buffer.from(b64Part, 'base64');
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: 'empty_payload' };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, error: 'payload_too_large', maxBytes, bytes: buffer.length };
  }
  return { ok: true, mime: rawMime, ext, buffer };
}

function writeBinaryAtomicSync(targetPath, buffer, { mode = 0o600 } = {}) {
  const resolvedTarget = path.resolve(targetPath);
  const dir = path.dirname(resolvedTarget);
  const dirStat = assertNotSymlinkSync(dir, 'target directory');
  if (dirStat && !dirStat.isDirectory()) {
    throw new Error(`Target parent is not a directory: ${dir}`);
  }
  assertNotSymlinkSync(resolvedTarget, 'target file');

  const base = path.basename(resolvedTarget);
  const tmpName = `.${base}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'wx', mode);
    fs.writeFileSync(fd, buffer);
    try { fs.fsyncSync(fd); } catch {}
    fs.closeSync(fd);
    fd = null;
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }

  try {
    assertNotSymlinkSync(dir, 'target directory');
    assertNotSymlinkSync(resolvedTarget, 'target file');
    let renamed = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        fs.renameSync(tmpPath, resolvedTarget);
        renamed = true;
        break;
      } catch (err) {
        lastErr = err;
        if (process.platform !== 'win32' || !['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(err?.code)) {
          throw err;
        }
      }
    }
    if (!renamed) {
      if (process.platform === 'win32' && ['EBUSY', 'EPERM', 'EACCES', 'EEXIST'].includes(lastErr?.code)) {
        assertNotSymlinkSync(dir, 'target directory');
        assertNotSymlinkSync(resolvedTarget, 'target file');
        fs.copyFileSync(tmpPath, resolvedTarget);
        try { fs.unlinkSync(tmpPath); } catch {}
      } else {
        throw lastErr;
      }
    }
    assertNotSymlinkSync(resolvedTarget, 'target file');
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function httpJsonRequest({ host = '127.0.0.1', port, reqPath, method = 'POST', headers = {}, body = null, useHttps = false, timeoutMs = 2500 }) {
  return new Promise((resolve) => {
    const mod = useHttps ? https : http;
    const opts = {
      hostname: host,
      port: Number(port),
      path: reqPath,
      method,
      headers: { Accept: 'application/json', ...headers },
      timeout: timeoutMs,
      ...(useHttps ? { rejectUnauthorized: false } : {}),
    };
    const req = mod.request(opts, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        if (res.statusCode < 200 || res.statusCode >= 300) {
          resolve({ ok: false, status: res.statusCode, error: raw || `HTTP ${res.statusCode}` });
          return;
        }
        try {
          resolve({ ok: true, status: res.statusCode, data: raw ? JSON.parse(raw) : {} });
        } catch {
          resolve({ ok: false, status: res.statusCode, error: 'Invalid JSON' });
        }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, error: 'Timeout' });
    });
    req.on('error', (err) => resolve({ ok: false, status: 0, error: err?.message || 'network_error' }));
    if (body !== null) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

function extractLabelFromWorkspaceUri(uri) {
  if (!uri || typeof uri !== 'string') return '';
  let p = uri.trim();
  if (!p) return '';
  try {
    if (/^file:\/\//i.test(p)) {
      const u = new URL(p);
      p = decodeURIComponent(u.pathname || '');
      if (/^\/[a-zA-Z]:/.test(p)) p = p.slice(1);
    } else {
      p = decodeURIComponent(p);
    }
  } catch {}
  p = p.replace(/[\\/]+$/, '');
  if (!p) return '';
  return path.basename(p) || p;
}

function collectTrajectoryWorkspaceUris(summary) {
  const uris = [];
  if (!summary || typeof summary !== 'object') return uris;
  if (Array.isArray(summary.workspaces)) {
    for (const w of summary.workspaces) {
      if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
    }
  }
  const tm = summary.trajectoryMetadata;
  if (tm && typeof tm === 'object') {
    if (Array.isArray(tm.workspaceUris)) {
      for (const u of tm.workspaceUris) {
        if (typeof u === 'string') uris.push(u);
      }
    }
    if (Array.isArray(tm.workspaces)) {
      for (const w of tm.workspaces) {
        if (w && typeof w.workspaceFolderAbsoluteUri === 'string') uris.push(w.workspaceFolderAbsoluteUri);
      }
    }
  }
  return uris;
}

function classifyWaitingStep(ws) {
  const stepObj = ws && ws.step && typeof ws.step === 'object' ? ws.step : {};
  if (stepObj.case === 'askQuestion' || stepObj.askQuestion) {
    return { kind: 'question', label: '提问等待主人回答' };
  }
  if (stepObj.case === 'runCommand' || stepObj.runCommand) {
    return { kind: 'command', label: '终端命令待确认' };
  }
  if (stepObj.case === 'openBrowserUrl' || stepObj.openBrowserUrl) {
    return { kind: 'browser', label: '打开网页待确认' };
  }
  const ri =
    stepObj.requestedInteraction ||
    (stepObj.value && stepObj.value.requestedInteraction) ||
    (ws && ws.requestedInteraction);
  const inter = (ri && ri.interaction) || ri;
  if (inter && (inter.case === 'permission' || inter.permission)) {
    return { kind: 'permission', label: '权限请求待确认' };
  }
  return { kind: 'review', label: '审查需求待确认' };
}

function parseDurationMs(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return 0;
  const m = /^([\d.]+)s$/i.exec(val.trim());
  if (!m) return 0;
  const sec = parseFloat(m[1]);
  return Number.isFinite(sec) && sec > 0 ? Math.round(sec * 1000) : 0;
}

function classifyQuotaGroupKey(labelOrKey) {
  const low = String(labelOrKey || '').toLowerCase();
  if (low.includes('claude') || low.includes('gpt') || low.includes('openai') || low.includes('anthropic')) return 'claude';
  if (low.includes('argon')) return 'argon';
  return 'gemini';
}

function inferWindowKind(rawWindow, displayName, bucketId) {
  const w = String(rawWindow || '').trim().toLowerCase();
  if (w === '5h' || w === '5-hour' || w === 'five_hour' || w === 'short') return '5h';
  if (w === 'weekly' || w === 'week' || w === '7d' || w === '7-day') return 'weekly';
  const text = `${displayName || ''} ${bucketId || ''}`.toLowerCase();
  if (text.includes('5h') || text.includes('5-hour') || text.includes('5 hour')) return '5h';
  if (text.includes('week') || text.includes('7d') || text.includes('7-day')) return 'weekly';
  return w || 'other';
}

function buildQuotaSummary(groups, source, now) {
  const pickSummary = (key) => {
    const grp = groups.find((g) => g.key === key) || null;
    if (!grp) return null;
    const buckets = Array.isArray(grp.buckets) ? grp.buckets : [];
    const fiveH = buckets.find((b) => b.windowKind === '5h') || buckets[0] || null;
    const weekly = buckets.find((b) => b.windowKind === 'weekly') || null;
    return {
      key: grp.key,
      label: grp.label,
      fiveH,
      weekly,
    };
  };
  return {
    source,
    fetchedAtMs: now,
    groups,
    gemini: pickSummary('gemini'),
    claude: pickSummary('claude'),
  };
}

function normalizeQuotaBucket(rawBucket, now) {
  let rem = null;
  if (typeof rawBucket.remainingFraction === 'number' && Number.isFinite(rawBucket.remainingFraction)) {
    rem = Math.max(0, Math.min(1, rawBucket.remainingFraction));
  } else if (typeof rawBucket.remainingPct === 'number' && Number.isFinite(rawBucket.remainingPct)) {
    rem = Math.max(0, Math.min(1, rawBucket.remainingPct / 100));
  } else if (typeof rawBucket.pct === 'number' && Number.isFinite(rawBucket.pct)) {
    rem = Math.max(0, Math.min(1, rawBucket.pct / 100));
  } else if (typeof rawBucket.usedPct === 'number' && Number.isFinite(rawBucket.usedPct)) {
    rem = Math.max(0, Math.min(1, 1 - rawBucket.usedPct / 100));
  }
  const safeRem = rem === null ? 0 : rem;
  const resetAtIso = typeof rawBucket.resetTime === 'string'
    ? rawBucket.resetTime
    : (typeof rawBucket.resetAtIso === 'string' ? rawBucket.resetAtIso : '');
  const resetMs = Number.isFinite(Number(rawBucket.resetAtMs)) && Number(rawBucket.resetAtMs) > 0
    ? Number(rawBucket.resetAtMs)
    : (Number.isFinite(Number(rawBucket.resetMs)) && Number(rawBucket.resetMs) > 0
      ? Number(rawBucket.resetMs)
      : (resetAtIso ? (Date.parse(resetAtIso) || 0) : 0));
  const resetInSec = resetMs > 0 ? Math.max(0, Math.round((resetMs - now) / 1000)) : null;
  const windowKind = inferWindowKind(rawBucket.window || rawBucket.windowKind, rawBucket.displayName || rawBucket.windowLabel, rawBucket.bucketId);
  const windowLabel = windowKind === '5h'
    ? '5-hour'
    : (windowKind === 'weekly' ? 'Weekly' : (rawBucket.displayName || rawBucket.windowLabel || 'Quota'));

  return {
    bucketId: String(rawBucket.bucketId || ''),
    windowKind,
    windowLabel,
    remainingPct: Math.round(safeRem * 1000) / 10,
    usedPct: Math.round((1 - safeRem) * 1000) / 10,
    resetMs,
    resetAtMs: resetMs,
    resetAtIso,
    resetInSec,
  };
}

function mapTelemetryGroupsToQuota(rawGroups, now) {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) return null;
  const groups = [];
  for (const g of rawGroups) {
    if (!g || typeof g !== 'object') continue;
    const label = String(g.label || g.displayName || g.name || g.key || 'Quota').trim();
    const key = classifyQuotaGroupKey(g.key || label);
    const buckets = [];
    if (Array.isArray(g.buckets) && g.buckets.length > 0) {
      for (const b of g.buckets) {
        if (b && typeof b === 'object') buckets.push(normalizeQuotaBucket(b, now));
      }
    } else {
      if (typeof g.remainingFraction === 'number' || typeof g.pct === 'number' || typeof g.remainingPct === 'number') {
        buckets.push(normalizeQuotaBucket({
          bucketId: g.bucketId || `${key}-5h`,
          window: '5h',
          remainingFraction: g.remainingFraction,
          remainingPct: g.remainingPct,
          pct: g.pct,
          resetTime: g.resetTime || g.resetAtIso || '',
          resetMs: g.resetMs || g.resetAtMs || 0,
        }, now));
      }
      if (g.weekly && typeof g.weekly === 'object') {
        buckets.push(normalizeQuotaBucket({
          bucketId: g.weekly.bucketId || `${key}-weekly`,
          window: 'weekly',
          ...g.weekly,
        }, now));
      }
    }
    if (buckets.length > 0) {
      groups.push({
        key,
        label,
        description: String(g.description || ''),
        buckets,
      });
    }
  }
  return groups.length > 0 ? buildQuotaSummary(groups, 'telemetry', now) : null;
}

export class NekoService {
  constructor(rootDirOrOpts = '') {
    const opts = typeof rootDirOrOpts === 'string'
      ? { rootDir: rootDirOrOpts }
      : (rootDirOrOpts && typeof rootDirOrOpts === 'object' ? rootDirOrOpts : {});
    const home = os.homedir();
    this._rootDir = opts.rootDir ? path.resolve(opts.rootDir) : '';
    this._legacyPrefsPath = opts.legacyPrefsPath !== undefined
      ? (opts.legacyPrefsPath ? path.resolve(opts.legacyPrefsPath) : '')
      : path.join(home, '.gemini', 'config', 'plugins', 'gemini-neko-cockpit', 'hud_prefs.json');
    this._daemonDir = opts.daemonDir ? path.resolve(opts.daemonDir) : path.join(home, '.gemini', 'antigravity', 'daemon');
    this._projectsDir = opts.projectsDir ? path.resolve(opts.projectsDir) : path.join(home, '.gemini', 'config', 'projects');
    this._brainDir = opts.brainDir ? path.resolve(opts.brainDir) : path.join(home, '.gemini', 'antigravity', 'brain');
    this._now = typeof opts.now === 'function' ? opts.now : Date.now;
    this._lsCallOverride = typeof opts.lsCall === 'function' ? opts.lsCall : null;

    this._staticCache = new Map();
    this._prefsCache = null;
    this._cachedDaemon = { info: null, checkedAt: 0 };
    this._cachedProjects = new Map();
    this._cachedProjectsScan = { dirMtimeMs: -1, checkedAt: 0 };
    this._cachedWaitingScan = { fetchedAt: 0, summaries: null, waitingProjects: [] };
    this._cachedQuota = { data: null, fetchedAt: 0 };
    this._cachedModelMap = { map: new Map(), fetchedAt: 0 };
    this._cachedGenMeta = new Map();
  }

  setRootDir(dir) {
    const next = dir ? path.resolve(dir) : '';
    if (next !== this._rootDir) {
      this._rootDir = next;
      this._staticCache.clear();
      this._prefsCache = null;
    }
  }

  getPrefsPath() {
    return this._rootDir ? path.join(this._rootDir, 'neko-pet-prefs.json') : '';
  }

  getAssetsDir() {
    return this._rootDir ? path.join(this._rootDir, 'assets', 'neko') : '';
  }

  getCustomAssetsDir() {
    return this._rootDir ? path.join(this._rootDir, 'assets', 'neko', 'custom') : '';
  }

  _ensureSafeCustomDir() {
    if (!this._rootDir) throw new Error('missing_root_dir');
    const customDir = this.getCustomAssetsDir();
    assertNotSymlinkSync(this._rootDir, 'root directory');
    if (hasSymlinkSegment(this._rootDir, customDir)) {
      throw new Error('Refusing symbolic link in custom assets path');
    }
    fs.mkdirSync(customDir, { recursive: true });
    if (hasSymlinkSegment(this._rootDir, customDir)) {
      throw new Error('Refusing symbolic link in custom assets directory');
    }
    return customDir;
  }

  _readSafeAssetDataUri(absPath, rootScope, extToMimeMap, maxBytes = MAX_STATIC_ASSET_BYTES) {
    if (!absPath || !rootScope) return '';
    const resolved = path.resolve(absPath);
    if (!isPathWithinRoot(rootScope, resolved)) return '';
    if (hasSymlinkSegment(rootScope, resolved)) return '';
    const ext = path.extname(resolved).toLowerCase();
    const mime = extToMimeMap[ext];
    if (!mime) return '';
    try {
      const st = fs.lstatSync(resolved);
      if (st.isSymbolicLink() || !st.isFile() || st.size <= 0 || st.size > maxBytes) return '';
      const b64 = fs.readFileSync(resolved).toString('base64');
      return `data:${mime};base64,${b64}`;
    } catch {
      return '';
    }
  }

  _resolveCustomAssetPath(storedRef) {
    const customDir = this.getCustomAssetsDir();
    if (!customDir || typeof storedRef !== 'string') return '';
    const trimmed = storedRef.trim();
    if (!trimmed || trimmed.includes('\0')) return '';
    let candidate = '';
    if (path.isAbsolute(trimmed)) {
      candidate = path.resolve(trimmed);
    } else if (trimmed.startsWith('assets/') || trimmed.startsWith('assets\\')) {
      candidate = path.resolve(this._rootDir, trimmed);
    } else {
      candidate = path.resolve(customDir, trimmed);
    }
    if (!isPathWithinRoot(customDir, candidate)) return '';
    if (hasSymlinkSegment(this._rootDir, candidate)) return '';
    return candidate;
  }

  _tryCopyLegacyAsset(legacyPath, destBaseName, extToMimeMap) {
    if (!legacyPath || !this._rootDir) return '';
    const resolvedSrc = path.resolve(legacyPath);
    const ext = path.extname(resolvedSrc).toLowerCase();
    if (!extToMimeMap[ext]) return '';
    try {
      const st = fs.lstatSync(resolvedSrc);
      if (st.isSymbolicLink() || !st.isFile() || st.size <= 0 || st.size > MAX_UPLOAD_BYTES) return '';
      const buf = fs.readFileSync(resolvedSrc);
      if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) return '';
      const customDir = this._ensureSafeCustomDir();
      const fileName = `${destBaseName}${ext}`;
      const destPath = path.join(customDir, fileName);
      writeBinaryAtomicSync(destPath, buf);
      return `assets/neko/custom/${fileName}`;
    } catch {
      return '';
    }
  }

  _writePrefsToDisk(prefs) {
    const prefsPath = this.getPrefsPath();
    if (!prefsPath) return false;
    assertNotSymlinkSync(this._rootDir, 'root directory');
    writeFileAtomicSync(prefsPath, JSON.stringify(prefs, null, 2), { mode: 0o600 });
    return true;
  }

  _loadPrefs() {
    if (this._prefsCache) return this._prefsCache;
    const prefsPath = this.getPrefsPath();
    if (prefsPath) {
      const saved = readJsonNoSymlink(prefsPath, MAX_PREFS_BYTES);
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        const normalized = normalizeNekoPrefs(saved);
        this._prefsCache = normalized;
        return normalized;
      }
    }

    if (this._legacyPrefsPath) {
      const legacy = readJsonNoSymlink(this._legacyPrefsPath, MAX_PREFS_BYTES);
      if (legacy && typeof legacy === 'object' && !Array.isArray(legacy)) {
        const migrated = normalizeNekoPrefs(legacy);
        // Safely migrate custom frames & custom audio into assets/neko/custom/ without modifying legacy files
        const nextCustomFrames = { idle: '', eat: '', grin: '', xd: '', wait: '' };
        for (const k of FRAME_KEYS) {
          const oldPath = migrated.customFrames[k];
          if (oldPath) {
            nextCustomFrames[k] = this._tryCopyLegacyAsset(oldPath, `frame_${k}`, IMAGE_EXT_TO_MIME);
          }
        }
        migrated.customFrames = nextCustomFrames;

        if (migrated.customAudioPath) {
          const copiedAudio = this._tryCopyLegacyAsset(migrated.customAudioPath, 'custom_sfx', AUDIO_EXT_TO_MIME);
          migrated.customAudioPath = copiedAudio;
          if (!copiedAudio && migrated.soundSet === 'custom') {
            migrated.soundSet = 'boing';
          }
        }

        if (prefsPath) {
          try { this._writePrefsToDisk(migrated); } catch {}
        }
        this._prefsCache = migrated;
        return migrated;
      }
    }

    const defaults = normalizeNekoPrefs(null);
    this._prefsCache = defaults;
    return defaults;
  }

  _loadStaticImage(cacheKey, absPath) {
    if (this._staticCache.has(cacheKey)) return this._staticCache.get(cacheKey);
    const assetsDir = this.getAssetsDir();
    const dataUri = this._readSafeAssetDataUri(absPath, assetsDir, IMAGE_EXT_TO_MIME, MAX_STATIC_ASSET_BYTES);
    if (dataUri) this._staticCache.set(cacheKey, dataUri);
    return dataUri;
  }

  _loadStaticSound(name) {
    const cacheKey = `sound/${name}`;
    if (this._staticCache.has(cacheKey)) return this._staticCache.get(cacheKey);
    const assetsDir = this.getAssetsDir();
    if (!assetsDir) return '';
    const absPath = path.join(assetsDir, 'sounds', `${name}.wav`);
    const dataUri = this._readSafeAssetDataUri(absPath, assetsDir, AUDIO_EXT_TO_MIME, MAX_STATIC_ASSET_BYTES);
    if (dataUri) this._staticCache.set(cacheKey, dataUri);
    return dataUri;
  }

  _loadSkins() {
    const assetsDir = this.getAssetsDir();
    const skins = { purple: {}, heterochromia: {} };
    if (!assetsDir) return skins;
    for (const key of FRAME_KEYS) {
      const purplePath = path.join(assetsDir, 'frames', `${key}.webp`);
      const purpleUri = this._loadStaticImage(`skin/purple/${key}`, purplePath);
      if (purpleUri) skins.purple[key] = purpleUri;

      const heteroPath = path.join(assetsDir, 'skins', 'heterochromia', `${key}.webp`);
      const heteroUri = this._loadStaticImage(`skin/heterochromia/${key}`, heteroPath);
      if (heteroUri) skins.heterochromia[key] = heteroUri;
      else if (purpleUri) skins.heterochromia[key] = purpleUri;
    }
    return skins;
  }

  _buildActiveFrames(prefs, skins) {
    const activeSkin = BUILTIN_SKINS.includes(prefs?.skin) ? prefs.skin : 'purple';
    const customDir = this.getCustomAssetsDir();
    const activeFrames = {};
    for (const key of FRAME_KEYS) {
      const customRef = prefs?.customFrames?.[key] || '';
      let customUri = '';
      if (customRef && customDir) {
        const resolved = this._resolveCustomAssetPath(customRef);
        if (resolved) {
          customUri = this._readSafeAssetDataUri(resolved, customDir, IMAGE_EXT_TO_MIME, MAX_UPLOAD_BYTES);
        }
      }
      activeFrames[key] = customUri || skins[activeSkin]?.[key] || skins.purple?.[key] || '';
    }
    return activeFrames;
  }

  _buildSounds(prefs) {
    const sounds = {};
    for (const name of SOUND_FILES) {
      sounds[name] = this._loadStaticSound(name) || '';
    }
    const customDir = this.getCustomAssetsDir();
    let customUri = '';
    if (prefs?.customAudioPath && customDir) {
      const resolved = this._resolveCustomAssetPath(prefs.customAudioPath);
      if (resolved) {
        customUri = this._readSafeAssetDataUri(resolved, customDir, AUDIO_EXT_TO_MIME, MAX_UPLOAD_BYTES);
      }
    }
    sounds.custom = customUri;
    return sounds;
  }

  getBoot() {
    const prefs = this._loadPrefs();
    const skins = this._loadSkins();
    const activeFrames = this._buildActiveFrames(prefs, skins);
    const sounds = this._buildSounds(prefs);
    return {
      ok: true,
      prefs,
      skins,
      activeFrames,
      sounds,
    };
  }

  savePrefs(patch) {
    const current = this._loadPrefs();
    const p = patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {};
    const mergedRaw = {
      ...current,
      ...p,
      prefsVersion: 2,
      ...(p.anchor && typeof p.anchor === 'object' ? { anchor: { ...current.anchor, ...p.anchor } } : {}),
      ...(p.customFrames && typeof p.customFrames === 'object'
        ? { customFrames: { ...current.customFrames, ...p.customFrames } }
        : {}),
    };
    const next = normalizeNekoPrefs(mergedRaw);
    try {
      this._writePrefsToDisk(next);
    } catch (err) {
      return { ok: false, error: err?.message || 'prefs_write_failed', prefs: current };
    }
    this._prefsCache = next;
    return { ok: true, prefs: next };
  }

  uploadFrame(frameKey, dataUri, fileName = '') {
    const key = typeof frameKey === 'string' ? frameKey.trim() : '';
    if (!FRAME_KEYS.includes(key)) {
      return { ok: false, error: 'invalid_frame_key', frameKey: key };
    }
    if (!this._rootDir) {
      return { ok: false, error: 'missing_root_dir' };
    }
    const parsed = parseDataUri(dataUri, IMAGE_MIME_TO_EXT, MAX_UPLOAD_BYTES);
    if (!parsed.ok) {
      return parsed;
    }

    let customDir;
    try {
      customDir = this._ensureSafeCustomDir();
    } catch (err) {
      return { ok: false, error: err?.message || 'custom_dir_unsafe' };
    }

    // Remove previous custom files for this frameKey across allowed extensions
    for (const ext of Object.keys(IMAGE_EXT_TO_MIME)) {
      const oldPath = path.join(customDir, `frame_${key}${ext}`);
      try {
        const st = fs.lstatSync(oldPath);
        if (!st.isSymbolicLink() && st.isFile()) {
          fs.rmSync(oldPath, { force: true });
        }
      } catch {}
    }

    const destFileName = `frame_${key}${parsed.ext}`;
    const destPath = path.join(customDir, destFileName);
    try {
      writeBinaryAtomicSync(destPath, parsed.buffer, { mode: 0o600 });
    } catch (err) {
      return { ok: false, error: err?.message || 'frame_write_failed' };
    }

    const relPath = `assets/neko/custom/${destFileName}`;
    const saveRes = this.savePrefs({ customFrames: { [key]: relPath } });
    if (!saveRes.ok) return saveRes;

    const skins = this._loadSkins();
    const activeFrames = this._buildActiveFrames(saveRes.prefs, skins);
    return {
      ok: true,
      frameKey: key,
      fileName: sanitizeSingleLineString(fileName, 120) || destFileName,
      prefs: saveRes.prefs,
      activeFrames,
    };
  }

  resetFrames(frameKey = '') {
    const rawKey = typeof frameKey === 'string' ? frameKey.trim() : '';
    let targets;
    if (!rawKey || rawKey === 'all') {
      targets = [...FRAME_KEYS];
    } else if (FRAME_KEYS.includes(rawKey)) {
      targets = [rawKey];
    } else {
      return { ok: false, error: 'invalid_frame_key', frameKey: rawKey };
    }

    const customDir = this.getCustomAssetsDir();
    const customFramesPatch = {};
    for (const k of targets) {
      customFramesPatch[k] = '';
      if (customDir && !hasSymlinkSegment(this._rootDir, customDir)) {
        for (const ext of Object.keys(IMAGE_EXT_TO_MIME)) {
          const filePath = path.join(customDir, `frame_${k}${ext}`);
          try {
            const st = fs.lstatSync(filePath);
            if (!st.isSymbolicLink() && st.isFile()) {
              fs.rmSync(filePath, { force: true });
            }
          } catch {}
        }
      }
    }

    const saveRes = this.savePrefs({ customFrames: customFramesPatch });
    if (!saveRes.ok) return saveRes;

    const skins = this._loadSkins();
    const activeFrames = this._buildActiveFrames(saveRes.prefs, skins);
    return {
      ok: true,
      prefs: saveRes.prefs,
      activeFrames,
    };
  }

  uploadAudio(dataUri, fileName = '') {
    if (!this._rootDir) {
      return { ok: false, error: 'missing_root_dir' };
    }
    const parsed = parseDataUri(dataUri, AUDIO_MIME_TO_EXT, MAX_UPLOAD_BYTES);
    if (!parsed.ok) {
      return parsed;
    }

    let customDir;
    try {
      customDir = this._ensureSafeCustomDir();
    } catch (err) {
      return { ok: false, error: err?.message || 'custom_dir_unsafe' };
    }

    for (const ext of Object.keys(AUDIO_EXT_TO_MIME)) {
      const oldPath = path.join(customDir, `custom_sfx${ext}`);
      try {
        const st = fs.lstatSync(oldPath);
        if (!st.isSymbolicLink() && st.isFile()) {
          fs.rmSync(oldPath, { force: true });
        }
      } catch {}
    }

    const destFileName = `custom_sfx${parsed.ext}`;
    const destPath = path.join(customDir, destFileName);
    try {
      writeBinaryAtomicSync(destPath, parsed.buffer, { mode: 0o600 });
    } catch (err) {
      return { ok: false, error: err?.message || 'audio_write_failed' };
    }

    const relPath = `assets/neko/custom/${destFileName}`;
    const saveRes = this.savePrefs({
      customAudioPath: relPath,
      soundSet: 'custom',
      soundEnabled: true,
    });
    if (!saveRes.ok) return saveRes;

    const sounds = this._buildSounds(saveRes.prefs);
    return {
      ok: true,
      fileName: sanitizeSingleLineString(fileName, 120) || destFileName,
      prefs: saveRes.prefs,
      sounds,
    };
  }

  _discoverLiveLsDaemon() {
    const now = this._now();
    if (this._cachedDaemon.info && now - this._cachedDaemon.checkedAt < 10000 && isPidAlive(this._cachedDaemon.info.pid)) {
      return this._cachedDaemon.info;
    }
    try {
      const dirSt = fs.lstatSync(this._daemonDir);
      if (dirSt.isSymbolicLink() || !dirSt.isDirectory()) return null;
      const entries = fs.readdirSync(this._daemonDir)
        .filter((n) => /^(?:hub|ls)_.*\.json$/i.test(n))
        .map((n) => {
          const fp = path.join(this._daemonDir, n);
          try {
            const st = fs.lstatSync(fp);
            if (st.isSymbolicLink() || !st.isFile()) return null;
            return { fp, mtimeMs: st.mtimeMs };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs);

      for (const item of entries) {
        const info = readJsonNoSymlink(item.fp, 64 * 1024);
        if (info && info.csrfToken && (info.httpPort || info.httpsPort) && (!info.pid || isPidAlive(info.pid))) {
          this._cachedDaemon = { info, checkedAt: now };
          return info;
        }
      }
    } catch {}
    this._cachedDaemon = { info: null, checkedAt: now };
    return null;
  }

  async _callLsRpc(method, bodyObj = {}) {
    if (this._lsCallOverride) {
      try {
        return await this._lsCallOverride(method, bodyObj);
      } catch {
        return null;
      }
    }
    const daemon = this._discoverLiveLsDaemon();
    if (!daemon) return null;
    const headers = {
      'Content-Type': 'application/json',
      'x-codeium-csrf-token': daemon.csrfToken,
    };
    const reqPath = `/exa.language_server_pb.LanguageServerService/${method}`;
    if (daemon.httpPort) {
      const res = await httpJsonRequest({
        port: daemon.httpPort,
        reqPath,
        method: 'POST',
        headers,
        body: bodyObj,
        useHttps: false,
        timeoutMs: 2500,
      });
      if (res.ok) return res.data;
    }
    if (daemon.httpsPort) {
      const res = await httpJsonRequest({
        port: daemon.httpsPort,
        reqPath,
        method: 'POST',
        headers,
        body: bodyObj,
        useHttps: true,
        timeoutMs: 2500,
      });
      if (res.ok) return res.data;
    }
    return null;
  }

  _loadProjectsRegistry() {
    const now = this._now();
    if (now - this._cachedProjectsScan.checkedAt < 2000 && this._cachedProjects.size > 0) {
      return this._cachedProjects;
    }
    this._cachedProjectsScan.checkedAt = now;
    try {
      const dirSt = fs.lstatSync(this._projectsDir);
      if (dirSt.isSymbolicLink() || !dirSt.isDirectory()) return this._cachedProjects;
      if (dirSt.mtimeMs === this._cachedProjectsScan.dirMtimeMs && this._cachedProjects.size > 0) {
        return this._cachedProjects;
      }
      this._cachedProjectsScan.dirMtimeMs = dirSt.mtimeMs;
      const next = new Map();
      const files = fs.readdirSync(this._projectsDir);
      for (const f of files) {
        if (!f.toLowerCase().endsWith('.json')) continue;
        const projId = f.slice(0, -5).toLowerCase();
        if (!UUID_RE.test(projId)) continue;
        const raw = readJsonNoSymlink(path.join(this._projectsDir, f), 256 * 1024);
        if (!raw || typeof raw !== 'object') continue;
        let fallbackLabel = '';
        const resources = raw.projectResources && Array.isArray(raw.projectResources.resources)
          ? raw.projectResources.resources
          : [];
        for (const r of resources) {
          if (!r || typeof r !== 'object') continue;
          fallbackLabel = extractLabelFromWorkspaceUri(r.folderUri || (r.gitFolder && r.gitFolder.folderUri) || '');
          if (fallbackLabel) break;
        }
        const name = (typeof raw.name === 'string' && raw.name.trim()) || fallbackLabel || '';
        next.set(projId, { id: projId, name });
      }
      this._cachedProjects = next;
    } catch {}
    return this._cachedProjects;
  }

  _resolveProjectName(projectId, workspaceUris, fallbackTitle) {
    const cleanProj = typeof projectId === 'string' ? projectId.trim().toLowerCase() : '';
    if (cleanProj) {
      const reg = this._loadProjectsRegistry();
      const hit = reg.get(cleanProj);
      if (hit && hit.name) return hit.name;
    }
    if (Array.isArray(workspaceUris)) {
      for (const u of workspaceUris) {
        const lbl = extractLabelFromWorkspaceUri(u);
        if (lbl) return lbl;
      }
    }
    const fb = typeof fallbackTitle === 'string' ? fallbackTitle.trim() : '';
    return fb || '当前项目';
  }

  async _fetchWaitingProjects(forceRefresh = false) {
    const now = this._now();
    if (!forceRefresh && this._cachedWaitingScan.summaries && now - this._cachedWaitingScan.fetchedAt < 1200) {
      return {
        summaries: this._cachedWaitingScan.summaries,
        waitingProjects: this._cachedWaitingScan.waitingProjects,
      };
    }
    const trajRes = await this._callLsRpc('GetAllCascadeTrajectories', { excludeSubtrajectories: true });
    const summaries = trajRes && trajRes.trajectorySummaries && typeof trajRes.trajectorySummaries === 'object'
      ? trajRes.trajectorySummaries
      : null;
    if (!summaries) {
      return {
        summaries: this._cachedWaitingScan.summaries || null,
        waitingProjects: [],
      };
    }

    const waitingProjects = [];
    for (const [rawId, summary] of Object.entries(summaries)) {
      const cleanId = String(rawId || '').trim().toLowerCase();
      if (!UUID_RE.test(cleanId) || !summary || typeof summary !== 'object') continue;
      if (summary.killed || summary.latestExecutorTerminationReason === 'EXECUTOR_TERMINATION_REASON_USER_CANCELED') {
        continue;
      }
      const st = String(summary.status || '');
      const activeStatus =
        st === 'CASCADE_RUN_STATUS_RUNNING' ||
        st === 'CASCADE_RUN_STATUS_BUSY' ||
        Boolean(summary.hasActiveChildren);
      if (!activeStatus || !Array.isArray(summary.waitingSteps) || summary.waitingSteps.length === 0) {
        continue;
      }
      const ws0 = summary.waitingSteps[0] || {};
      const stepIndex = Number.isFinite(Number(ws0.stepIndex)) ? Number(ws0.stepIndex) : 0;
      const { kind, label } = classifyWaitingStep(ws0);
      const tm = summary.trajectoryMetadata && typeof summary.trajectoryMetadata === 'object'
        ? summary.trajectoryMetadata
        : {};
      const projectId = typeof tm.projectId === 'string' && UUID_RE.test(tm.projectId.trim())
        ? tm.projectId.trim().toLowerCase()
        : '';
      const wsUris = collectTrajectoryWorkspaceUris(summary);
      const convTitle = (
        (summary.annotations && typeof summary.annotations.title === 'string' && summary.annotations.title.trim()) ||
        (typeof summary.summary === 'string' && summary.summary.trim()) ||
        ''
      );
      const projectName = this._resolveProjectName(projectId, wsUris, convTitle);
      const updatedAtMs = summary.lastModifiedTime ? (Date.parse(summary.lastModifiedTime) || now) : now;
      waitingProjects.push({
        key: `${cleanId}:${stepIndex}`,
        convId: cleanId,
        projectId,
        projectName,
        convTitle,
        kind,
        label,
        stepIndex,
        updatedAtMs,
      });
    }
    waitingProjects.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
    this._cachedWaitingScan = { fetchedAt: now, summaries, waitingProjects };
    return { summaries, waitingProjects };
  }

  async _getModelLabelMap(forceRefresh = false) {
    const now = this._now();
    if (!forceRefresh && this._cachedModelMap.map.size > 0 && now - this._cachedModelMap.fetchedAt < 300000) {
      return this._cachedModelMap.map;
    }
    const mcRes = await this._callLsRpc('GetCascadeModelConfigData', {});
    const configs = mcRes && Array.isArray(mcRes.clientModelConfigs) ? mcRes.clientModelConfigs : [];
    if (configs.length > 0) {
      const nextMap = new Map();
      for (const cfg of configs) {
        if (!cfg || !cfg.label) continue;
        const label = String(cfg.label).trim();
        const mId = cfg.modelOrAlias && (cfg.modelOrAlias.model || cfg.modelOrAlias.alias);
        if (mId) nextMap.set(String(mId).trim(), label);
        const slug = label.toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (slug && !nextMap.has(slug)) nextMap.set(slug, label);
      }
      this._cachedModelMap = { map: nextMap, fetchedAt: now };
    }
    return this._cachedModelMap.map;
  }

  async _fetchQuota(forceRefresh = false, { telemetrySubsystem = null, entry = null, convId = '' } = {}) {
    const now = this._now();
    if (!forceRefresh && this._cachedQuota.data && now - this._cachedQuota.fetchedAt < 20000) {
      return this._cachedQuota.data;
    }

    const qRes = await this._callLsRpc('RetrieveUserQuotaSummary', {
      metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' },
    });
    const rawGroups = qRes && qRes.response && Array.isArray(qRes.response.groups)
      ? qRes.response.groups
      : (qRes && Array.isArray(qRes.groups) ? qRes.groups : []);

    if (rawGroups.length > 0) {
      const groups = rawGroups.map((g) => {
        const label = String(g.displayName || g.label || 'Quota').trim();
        const buckets = Array.isArray(g.buckets) ? g.buckets.map((b) => normalizeQuotaBucket(b, now)) : [];
        return {
          key: classifyQuotaGroupKey(g.key || label),
          label,
          description: String(g.description || ''),
          buckets,
        };
      });
      const summary = buildQuotaSummary(groups, 'ls_quota_summary', now);
      this._cachedQuota = { data: summary, fetchedAt: now };
      return summary;
    }

    // Optional fallback to telemetrySubsystem if LS direct call is unavailable
    if (telemetrySubsystem && (telemetrySubsystem._customMetricsProvider || !telemetrySubsystem.isDisabled?.())) {
      telemetrySubsystem.beginActivity?.();
      try {
        const scopeKey = typeof telemetrySubsystem.resolveEntryScopeKey === 'function'
          ? telemetrySubsystem.resolveEntryScopeKey(entry)
          : 'local';
        const collectorEntry = telemetrySubsystem._customMetricsProvider ? entry : (scopeKey === 'local' ? null : entry);
        const collect = await telemetrySubsystem.ensureMetricsCollector?.(collectorEntry);
        if (typeof collect === 'function') {
          const snap = await collect({
            ...(convId ? { conversationId: convId } : {}),
            includeUsage: false,
            includeConversations: false,
          });
          const mapped = mapTelemetryGroupsToQuota(snap?.groups, now);
          if (mapped) {
            this._cachedQuota = { data: mapped, fetchedAt: now };
            return mapped;
          }
        }
      } catch {} finally {
        telemetrySubsystem.endActivity?.();
      }
    }

    return this._cachedQuota.data || buildQuotaSummary([], 'none', now);
  }

  _parseTranscriptFallback(convId) {
    const out = {
      rounds: 0,
      steps: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      contextTokens: 0,
      compactions: 0,
      isThinking: false,
    };
    if (!UUID_RE.test(convId)) return out;
    try {
      const tp = path.join(this._brainDir, convId, '.system_generated', 'logs', 'transcript.jsonl');
      if (!isPathWithinRoot(this._brainDir, tp) || hasSymlinkSegment(this._brainDir, tp)) return out;
      const st = fs.lstatSync(tp);
      if (st.isSymbolicLink() || !st.isFile() || st.size > 32 * 1024 * 1024) return out;
      const raw = fs.readFileSync(tp, 'utf8');
      const lines = raw.split('\n');
      let lastType = '';
      let lastStatus = '';
      let lastHasTools = false;
      for (const ln of lines) {
        const s = ln.trim();
        if (!s) continue;
        let obj;
        try { obj = JSON.parse(s); } catch { continue; }
        if (typeof obj.step_index === 'number' && obj.step_index + 1 > out.steps) {
          out.steps = obj.step_index + 1;
        }
        const t = obj.type || '';
        lastType = t;
        lastStatus = obj.status || '';
        lastHasTools = Array.isArray(obj.tool_calls) && obj.tool_calls.length > 0;
        if (t === 'USER_INPUT') out.rounds += 1;
        else if (t === 'CHECKPOINT') out.compactions += 1;
        else if (t === 'PLANNER_RESPONSE') {
          const i = Number(obj.input_tokens) || 0;
          const c = Number(obj.cache_read_tokens) || 0;
          const o = Number(obj.output_tokens) || 0;
          out.inputTokens += i;
          out.cacheReadTokens += c;
          out.outputTokens += o;
          if (i + c > 0) out.contextTokens = i + c;
        }
      }
      out.totalTokens = out.inputTokens + out.cacheReadTokens + out.outputTokens;
      if (out.rounds === 0 && out.steps > 0) out.rounds = 1;
      out.isThinking =
        this._now() - st.mtimeMs < 180000 &&
        (lastStatus === 'RUNNING' ||
          lastType === 'USER_INPUT' ||
          lastType === 'GENERIC' ||
          (lastType === 'PLANNER_RESPONSE' && lastHasTools));
    } catch {}
    return out;
  }

  async _fetchGeneratorMeta(convId, stepsHint, forceRefresh) {
    const now = this._now();
    const cached = this._cachedGenMeta.get(convId);
    if (!forceRefresh && cached && now - cached.ts < 3000 && cached.steps === stepsHint) {
      return cached.data;
    }
    const [gmRes, modelMap] = await Promise.all([
      this._callLsRpc('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId: convId,
        generatorMetadataOffset: 0,
        includeMessages: false,
      }),
      this._getModelLabelMap(Boolean(forceRefresh)),
    ]);
    const list = gmRes && Array.isArray(gmRes.generatorMetadata) ? gmRes.generatorMetadata : [];
    let maxContextTokens = 0;
    let estimatedTokensUsed = 0;
    let modelLabel = '';
    let ttftMs = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      const cm = item && item.chatModel;
      if (!cm) continue;
      if (!modelLabel) {
        const mEnum =
          (item.plannerConfig && item.plannerConfig.requestedModel && (item.plannerConfig.requestedModel.model || item.plannerConfig.requestedModel.alias)) ||
          cm.model ||
          '';
        const rawLbl = cm.modelDisplayName || (item.plannerConfig && item.plannerConfig.modelName) || cm.responseModel || '';
        modelLabel =
          (mEnum && modelMap.get(String(mEnum))) ||
          (rawLbl && modelMap.get(String(rawLbl).toLowerCase())) ||
          rawLbl ||
          mEnum ||
          '';
      }
      const cwm = cm.chatStartMetadata && cm.chatStartMetadata.contextWindowMetadata;
      if (cwm) {
        if (!maxContextTokens && Number(cwm.maxContextTokens) > 0) maxContextTokens = Number(cwm.maxContextTokens);
        if (!estimatedTokensUsed && Number(cwm.estimatedTokensUsed) > 0) estimatedTokensUsed = Number(cwm.estimatedTokensUsed);
      }
      if (!ttftMs) ttftMs = parseDurationMs(cm.timeToFirstToken);
      if (maxContextTokens > 0 && modelLabel) break;
    }
    const data = { maxContextTokens, estimatedTokensUsed, modelLabel, ttftMs };
    this._cachedGenMeta.set(convId, { ts: now, steps: stepsHint, data });
    if (this._cachedGenMeta.size > 32) {
      const firstKey = this._cachedGenMeta.keys().next().value;
      if (firstKey !== undefined) this._cachedGenMeta.delete(firstKey);
    }
    return data;
  }

  async getState({ convId = '', forceRefresh = false, telemetrySubsystem = null, capsuleService = null, entry = null } = {}) {
    const now = this._now();
    const cleanConvId = typeof convId === 'string' && SAFE_CONV_ID_RE.test(convId.trim())
      ? convId.trim().toLowerCase()
      : '';
    const force = Boolean(forceRefresh);

    const [liveScan, quota] = await Promise.all([
      this._fetchWaitingProjects(force),
      this._fetchQuota(force, { telemetrySubsystem, entry, convId: cleanConvId }),
    ]);

    const summaries = liveScan.summaries || {};
    const waitingProjects = Array.isArray(liveScan.waitingProjects) ? liveScan.waitingProjects : [];

    let conv = null;
    if (cleanConvId) {
      let capSnap = null;
      if (capsuleService && typeof capsuleService.getSnapshot === 'function') {
        try {
          const snap = capsuleService.getSnapshot(cleanConvId);
          if (snap && snap.ok && snap.found) capSnap = snap;
        } catch {}
      }

      const transcript = this._parseTranscriptFallback(cleanConvId);
      const traj = summaries[cleanConvId] || null;
      const steps = Math.max(
        transcript.steps,
        traj && Number(traj.stepCount) > 0 ? Number(traj.stepCount) : 0,
        capSnap && Number(capSnap.contextRequestIndex) >= 0 ? Number(capSnap.contextRequestIndex) + 1 : 0,
      );

      const gm = await this._fetchGeneratorMeta(cleanConvId, steps, force);

      const capsuleCtxTokens = capSnap
        ? (Number(capSnap.contextTokens) || ((Number(capSnap.cachedIn) || 0) + (Number(capSnap.uncachedIn) || 0)))
        : 0;
      const currentTokens = Math.max(capsuleCtxTokens, transcript.contextTokens, gm.estimatedTokensUsed || 0);
      const observedCeiling = Math.max(
        capSnap ? (Number(capSnap.maxContextTokens) || 0) : 0,
        gm.maxContextTokens || 0,
      );
      const pct = observedCeiling > 0
        ? Math.min(100, Math.round((currentTokens / observedCeiling) * 1000) / 10)
        : (steps === 0 && currentTokens === 0 ? 0 : null);

      const capsuleTurnSum = capSnap
        ? (Number(capSnap.cachedIn) || 0) +
          (Number(capSnap.uncachedIn) || 0) +
          (Number(capSnap.totalOutputTokens) || 0) +
          (Number(capSnap.totalThinkingTokens) || 0)
        : 0;
      const totalTokens = Math.max(transcript.totalTokens, capsuleTurnSum);
      const compactCount = Math.max(
        capSnap ? (Number(capSnap.compactionCount) || 0) : 0,
        transcript.compactions || 0,
      );

      const waitHit = waitingProjects.find((w) => w.convId === cleanConvId) || null;
      let isThinking = false;
      if (!waitHit) {
        if (traj && (traj.status === 'CASCADE_RUN_STATUS_RUNNING' || traj.status === 'CASCADE_RUN_STATUS_BUSY')) {
          isThinking = true;
        } else if (traj && traj.status === 'CASCADE_RUN_STATUS_IDLE') {
          isThinking = false;
        } else if (capSnap && (capSnap.generation?.active || capSnap.turnQueue?.waiting)) {
          isThinking = true;
        } else {
          isThinking = transcript.isThinking;
        }
      }

      const trajMeta = traj && traj.trajectoryMetadata && typeof traj.trajectoryMetadata === 'object'
        ? traj.trajectoryMetadata
        : {};
      const projId = typeof trajMeta.projectId === 'string' ? trajMeta.projectId.trim().toLowerCase() : '';
      const wsUris = collectTrajectoryWorkspaceUris(traj);
      const title = (
        (traj && ((traj.annotations && traj.annotations.title) || traj.summary)) ||
        (steps > 0 ? `对话 ${cleanConvId.slice(0, 8)}` : '新对话')
      );
      const projectName = (waitHit && waitHit.projectName) ||
        ((projId || wsUris.length > 0) ? this._resolveProjectName(projId, wsUris, title) : '');
      const modelLabel = gm.modelLabel || capSnap?.subagent?.model || '';
      const inputTokens = transcript.inputTokens || (capSnap ? (Number(capSnap.uncachedIn) || 0) : 0);
      const cacheReadTokens = transcript.cacheReadTokens || (capSnap ? (Number(capSnap.cachedIn) || 0) : 0);
      const outputTokens = transcript.outputTokens || (capSnap ? (Number(capSnap.totalOutputTokens) || 0) : 0);
      const cacheDenom = inputTokens + cacheReadTokens;
      const cacheHitPct = cacheDenom > 0 ? Math.min(100, Math.round((cacheReadTokens / cacheDenom) * 1000) / 10) : null;

      conv = {
        id: cleanConvId,
        convId: cleanConvId,
        title,
        projectName,
        modelLabel,
        isThinking,
        waitState: waitHit ? waitHit.kind : '',
        currentTokens,
        observedCeiling,
        pct,
        contextTokens: currentTokens,
        contextMaxTokens: observedCeiling,
        contextPct: pct,
        totalTokens,
        inputTokens,
        cacheReadTokens,
        outputTokens,
        cacheHitPct,
        compactCount,
        compactions: compactCount,
        rounds: transcript.rounds || (steps > 0 ? 1 : 0),
        steps,
        tokPerSec: Number(capSnap?.avgTps) || 0,
        ttftMs: gm.ttftMs || 0,
        source: capSnap ? 'capsule' : 'ls',
      };
    }

    return {
      ok: true,
      ts: now,
      conv,
      quota,
      waitingProjects,
    };
  }
}
