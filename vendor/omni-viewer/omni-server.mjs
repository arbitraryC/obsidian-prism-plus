// Obsidian Prism — Omni Bridge RPC Service (routes file previews to Better Sidebar)

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function readPackageVersion(fallback = '2.3.0') {
  try {
    const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg && typeof pkg.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch {}
  return fallback;
}

export const OMNI_VERSION = readPackageVersion();
export const OMNI_BINDING = '__agPrismOmniCall';
export const WORKSPACE_SIDEBAR_URI = 'sidecar://obsidian-prism-plus/workspace_sidebar/';

const MAX_TEXT_SLICE_BYTES = 2 * 1024 * 1024;
const DEFAULT_HEAD_BYTES = 262144;

const KIND_BY_EXT = Object.freeze({
  '.mp4': 'video', '.m4v': 'video', '.mov': 'video', '.webm': 'video', '.mkv': 'video', '.ogv': 'video', '.avi': 'video',
  '.mp3': 'audio', '.wav': 'audio', '.ogg': 'audio', '.opus': 'audio', '.m4a': 'audio', '.aac': 'audio', '.flac': 'audio',
  '.svg': 'svg', '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image', '.ico': 'image', '.avif': 'image', '.bmp': 'image',
  '.tif': 'image', '.tiff': 'image', '.heic': 'image', '.heif': 'image', '.psd': 'image', '.exr': 'image', '.hdr': 'image',
  '.html': 'html', '.htm': 'html', '.pdf': 'pdf',
  '.csv': 'table', '.tsv': 'table', '.jsonl': 'table', '.ndjson': 'table',
  '.xlsx': 'office', '.xlsm': 'office', '.xls': 'office', '.docx': 'office', '.pptx': 'office',
  '.ttf': 'font', '.otf': 'font', '.woff': 'font', '.woff2': 'font',
  '.mmd': 'mermaid', '.mermaid': 'mermaid',
});

export const BLOCKED_EXTERNAL_EXEC_EXTS = new Set([
  '.bat', '.cmd', '.ps1', '.psm1', '.psd1', '.vbs', '.vbe', '.wsf', '.wsh', '.ws', '.sct',
  '.hta', '.scr', '.pif', '.com', '.msi', '.msp', '.reg', '.lnk', '.url', '.scf', '.exe',
  '.dll', '.cpl', '.msc', '.jar', '.jse', '.js', '.cjs', '.mjs', '.appref-ms', '.search-ms',
  '.library-ms', '.app', '.command', '.terminal', '.chm', '.iso', '.img', '.vhd', '.vhdx', '.inf',
]);

function loadSharedSensitiveRules() {
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const rulesPath = path.resolve(here, '..', '..', 'sidecars', 'daemon', 'sensitive-path-rules.json');
    if (!fs.existsSync(rulesPath)) return null;
    return JSON.parse(fs.readFileSync(rulesPath, 'utf-8'));
  } catch {
    return null;
  }
}

const SHARED_SENSITIVE_RULES = loadSharedSensitiveRules();

const SENSITIVE_BASENAMES = new Set([
  'keys.txt', 'secrets.json', '.npmrc', '.pypirc', '.git-credentials', '.netrc', '.envrc',
  '.pgpass', '.bash_history', 'consolehost_history.txt', 'hosts.yml', 'logins.json', 'key4.db',
  'obsidian-prism-sidebar.json', 'obsidian-prism-plus-sidebar.json', 'credentials.json', 'kubeconfig',
  'cookies', 'cookies-journal', 'login data', 'login data-journal', 'local state', 'web data',
  'config.json', 'daemon.log', 'state.vscdb', 'oauth_creds.json', 'mcp_config.json',
  'llm-profiles.json', 'agy-thought-translator-profiles.json',
  ...(Array.isArray(SHARED_SENSITIVE_RULES?.basenames) ? SHARED_SENSITIVE_RULES.basenames.map((s) => String(s).toLowerCase()) : []),
]);

const SENSITIVE_EXTS = new Set([
  '.pem', '.key', '.pfx', '.p12', '.kdbx', '.jks', '.keystore', '.ppk', '.ovpn',
  ...(Array.isArray(SHARED_SENSITIVE_RULES?.extensions) ? SHARED_SENSITIVE_RULES.extensions.map((s) => String(s).toLowerCase()) : []),
]);

const SENSITIVE_DIR_SEGMENTS = new Set([
  '.ssh', '.aws', '.gnupg', '.kube',
  ...(Array.isArray(SHARED_SENSITIVE_RULES?.directories) ? SHARED_SENSITIVE_RULES.directories.map((s) => String(s).toLowerCase()) : []),
]);

const SENSITIVE_SSH_NAMES = new Set(
  Array.isArray(SHARED_SENSITIVE_RULES?.sshKeyNames)
    ? SHARED_SENSITIVE_RULES.sshKeyNames.map((s) => String(s).toLowerCase())
    : ['id_rsa', 'id_ed25519', 'id_ecdsa', 'id_dsa', 'id_ed25519_sk', 'id_ecdsa_sk']
);

export function getDefaultSidebarQueuePath() {
  return process.env.AG_PRISM_SIDEBAR_QUEUE_PATH
    ? path.resolve(process.env.AG_PRISM_SIDEBAR_QUEUE_PATH)
    : path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism-plus', 'workspace_sidebar', 'open-queue.json');
}

// 拦截远程 Windows UNC / SMB 路径（防 NetNTLMv2 哈希泄露，仅放行本地盘符或 WSL 回路）
export function isBlockedUncPath(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return false;
  let s = rawInput.trim();
  if (!s) return false;
  if (s.startsWith('@') && s.length > 1 && !s.startsWith('@/')) s = s.slice(1).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) s = s.slice(1, -1).trim();
  if (/^file:\/\//i.test(s)) {
    const afterScheme = s.slice(7);
    if (!afterScheme.startsWith('/')) {
      const host = afterScheme.split(/[/?#\\]/)[0].toLowerCase();
      if (host && host !== 'localhost' && host !== '127.0.0.1' && host !== '[::1]' && host !== 'wsl.localhost' && host !== 'wsl$' && !/^[a-z]:$/i.test(host)) {
        return true;
      }
    }
    try { s = decodeURIComponent(afterScheme); } catch { s = afterScheme; }
  }
  if (/^[\\/]{2}/.test(s)) {
    const rest = s.replace(/^[\\/]+/, '');
    if (/^[?.][\\/]/.test(rest)) {
      const inner = rest.slice(2).replace(/^[\\/]+/, '');
      if (/^[A-Za-z]:(?:[\\/]|$)/.test(inner)) return false;
      const uncMatch = inner.match(/^(?:global[\\/]+)*unc[\\/]+(.+)$/i);
      if (uncMatch) {
        const uncHost = uncMatch[1].split(/[\\/]/)[0].toLowerCase();
        return uncHost !== 'localhost' && uncHost !== '127.0.0.1' && uncHost !== 'wsl.localhost' && uncHost !== 'wsl$';
      }
      return true;
    }
    const host = rest.split(/[\\/]/)[0].toLowerCase();
    return !(host === 'localhost' || host === '127.0.0.1' || host === 'wsl.localhost' || host === 'wsl$');
  }
  return false;
}

// 敏感凭据文件统一黑名单校验
export function isSensitiveFilePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = filePath.replace(/\\/g, '/').replace(/\/+$/, '');
  const base = path.posix.basename(normalized).toLowerCase();
  if (!base) return false;
  if (base === '.env' || base.startsWith('.env.')) return true;
  if (/^obsidian-prism(?:-plus)?-(?:thought|sidebar|usage-rollup|storage-guard).*\.json(?:\.tmp)?$/i.test(base)) return true;
  if (SENSITIVE_BASENAMES.has(base)) return true;
  const ext = path.posix.extname(base);
  if (ext && SENSITIVE_EXTS.has(ext)) return true;
  if (SENSITIVE_SSH_NAMES.has(base) || /^id_(?:rsa|ed25519|ecdsa|dsa)(?:_sk)?(?:\.pem|\.key)?$/.test(base)) return true;
  const segs = normalized.toLowerCase().split('/');
  for (let i = 0; i < segs.length; i++) {
    if (SENSITIVE_DIR_SEGMENTS.has(segs[i])) return true;
    if (segs[i] === 'thought-translator' && base.endsWith('.json')) return true;
  }
  return false;
}

export function detectPreviewKind(filePath, mime = '') {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (KIND_BY_EXT[ext]) return KIND_BY_EXT[ext];
  const lowMime = String(mime || '').toLowerCase();
  if (lowMime.startsWith('video/')) return 'video';
  if (lowMime.startsWith('audio/')) return 'audio';
  if (lowMime === 'image/svg+xml') return 'svg';
  if (lowMime.startsWith('image/')) return 'image';
  if (lowMime.startsWith('text/html')) return 'html';
  if (lowMime === 'application/pdf') return 'pdf';
  if (lowMime.startsWith('font/')) return 'font';
  return 'text';
}

// 解析本地路径、file:// URI 以及 #L10-L20 / :10:5 / (10,5) 行号定位
export function parseRawPathInput(rawInput, workspaceHint = '') {
  let raw = String(rawInput || '').trim();
  if (!raw || raw.includes('\0')) return { cleanPath: '', blockedUnc: false, lineStart: null, lineEnd: null, col: null };
  if (isBlockedUncPath(raw)) return { cleanPath: '', blockedUnc: true, lineStart: null, lineEnd: null, col: null };
  if (raw.startsWith('@') && raw.length > 1 && !raw.startsWith('@/')) raw = raw.slice(1).trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) raw = raw.slice(1, -1).trim();

  let lineStart = null;
  let lineEnd = null;
  const hashMatch = /#L?(\d+)(?:-(?:L)?(\d+))?$/i.exec(raw);
  if (hashMatch) {
    lineStart = parseInt(hashMatch[1], 10);
    lineEnd = hashMatch[2] ? parseInt(hashMatch[2], 10) : lineStart;
    raw = raw.slice(0, hashMatch.index);
  }

  if (/^file:\/\//i.test(raw)) {
    try {
      raw = fileURLToPath(new URL(raw));
    } catch {
      raw = decodeURIComponent(raw.replace(/^file:\/\/\/?/i, ''));
      if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(raw)) raw = raw.slice(1);
    }
  } else {
    try { if (/%[0-9A-Fa-f]{2}/.test(raw)) raw = decodeURIComponent(raw); } catch {}
  }

  if (isBlockedUncPath(raw)) return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col: null };

  let col = null;
  if (lineStart === null) {
    const parenMatch = /\((\d+)(?:,\s*(\d+))?\)$/.exec(raw);
    if (parenMatch) {
      lineStart = parseInt(parenMatch[1], 10);
      lineEnd = lineStart;
      if (parenMatch[2]) col = parseInt(parenMatch[2], 10);
      raw = raw.slice(0, parenMatch.index);
    } else {
      const colonMatch = /^(.*?):(\d+)(?:(?:-(\d+))|(?::(\d+)))?$/.exec(raw);
      if (colonMatch && colonMatch[1] && !/^[A-Za-z]$/.test(colonMatch[1])) {
        raw = colonMatch[1];
        lineStart = parseInt(colonMatch[2], 10);
        lineEnd = colonMatch[3] ? parseInt(colonMatch[3], 10) : lineStart;
        if (colonMatch[4]) col = parseInt(colonMatch[4], 10);
      }
    }
  }

  raw = raw.trim();
  if (!raw) return { cleanPath: '', blockedUnc: false, lineStart, lineEnd, col };
  if (isBlockedUncPath(raw)) return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col };

  let wsRoot = '';
  if (workspaceHint && typeof workspaceHint === 'string' && !isBlockedUncPath(workspaceHint)) {
    const parsedWs = /^file:\/\//i.test(workspaceHint.trim())
      ? parseRawPathInput(workspaceHint.trim(), '').cleanPath
      : workspaceHint.trim();
    if (parsedWs && !isBlockedUncPath(parsedWs)) wsRoot = path.resolve(parsedWs);
  }

  const absPath = path.isAbsolute(raw) || (process.platform === 'win32' && /^[A-Za-z]:[\\/]/.test(raw))
    ? path.resolve(raw)
    : (wsRoot ? path.resolve(wsRoot, raw) : path.resolve(raw));

  if (isBlockedUncPath(absPath)) return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col };

  let relPath = '';
  if (wsRoot) {
    const rel = path.relative(wsRoot, absPath);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) relPath = rel.replace(/\\/g, '/');
  }

  return { cleanPath: absPath, blockedUnc: false, wsRoot, relPath, lineStart, lineEnd, col };
}

function trimIncompleteUtf8Tail(buf) {
  const len = buf.length;
  if (len < 4) return len;
  let contCount = 0;
  let idx = len - 1;
  while (idx >= 0 && contCount < 3 && (buf[idx] & 0xc0) === 0x80) { contCount++; idx--; }
  if (idx < 0) return len;
  const lead = buf[idx];
  if (lead < 0x80) return len;
  let expectedTotal = 0;
  if (lead >= 0xc2 && lead <= 0xdf) expectedTotal = 2;
  else if (lead >= 0xe0 && lead <= 0xef) expectedTotal = 3;
  else if (lead >= 0xf0 && lead <= 0xf4) expectedTotal = 4;
  else return len;
  return (1 + contCount < expectedTotal && idx > 0) ? idx : len;
}

async function resolveSafeFileRealPath(absPath, { allowDir = false } = {}) {
  if (!absPath || isBlockedUncPath(absPath)) {
    const err = new Error('Blocked unsafe or remote UNC path');
    err.statusCode = 403;
    throw err;
  }
  if (isSensitiveFilePath(absPath)) {
    const err = new Error('Access to sensitive file blocked');
    err.statusCode = 403;
    throw err;
  }
  let realTarget;
  try {
    realTarget = await fs.promises.realpath(absPath);
  } catch (e) {
    const err = new Error('Target file not found');
    err.code = e?.code || 'ENOENT';
    err.statusCode = 404;
    throw err;
  }
  if (isBlockedUncPath(realTarget) || isSensitiveFilePath(realTarget)) {
    const err = new Error('Access to sensitive target blocked');
    err.statusCode = 403;
    throw err;
  }
  const st = await fs.promises.stat(realTarget);
  if (!st.isFile() && !(allowDir && st.isDirectory())) {
    const err = new Error('Target is not a regular file');
    err.statusCode = 400;
    throw err;
  }
  return { realTarget, stat: st };
}

async function readSafeFileSlice(absPath, offset = 0, maxBytes = DEFAULT_HEAD_BYTES) {
  const { realTarget, stat: st } = await resolveSafeFileRealPath(absPath, { allowDir: false });
  const rawOff = Math.floor(Number(offset) || 0);
  const safeOffset = rawOff > 0 ? (rawOff < st.size ? rawOff : st.size) : 0;
  const rawMax = Math.floor(Number(maxBytes) || DEFAULT_HEAD_BYTES);
  const clampedMax = rawMax > 0 && rawMax <= MAX_TEXT_SLICE_BYTES ? rawMax : DEFAULT_HEAD_BYTES;
  const avail = st.size > safeOffset ? st.size - safeOffset : 0;
  const toRead = avail < clampedMax ? avail : clampedMax;
  const buf = Buffer.alloc(toRead);
  const fh = await fs.promises.open(realTarget, 'r');
  let bytesRead = 0;
  try {
    if (toRead > 0) bytesRead = (await fh.read(buf, 0, toRead, safeOffset)).bytesRead;
  } finally {
    await fh.close();
  }
  let sliceBuf = buf.subarray(0, bytesRead);
  let hasNullByte = false;
  for (let i = 0; i < Math.min(sliceBuf.length, 4096); i++) {
    if (sliceBuf[i] === 0) { hasNullByte = true; break; }
  }
  if (!hasNullByte && safeOffset + bytesRead < st.size) {
    const cleanLen = trimIncompleteUtf8Tail(sliceBuf);
    if (cleanLen > 0 && cleanLen < sliceBuf.length) {
      sliceBuf = sliceBuf.subarray(0, cleanLen);
      bytesRead = cleanLen;
    }
  }
  const nextOffset = safeOffset + bytesRead;
  const truncated = nextOffset < st.size;
  return { realTarget, stat: st, buffer: sliceBuf, hasNullByte, offset: safeOffset, bytesRead, truncated, nextOffset: truncated ? nextOffset : null };
}

async function writeQueueAtomic(queuePath, payload) {
  const dir = path.dirname(queuePath);
  await fs.promises.mkdir(dir, { recursive: true });
  const tmpPath = path.join(dir, `.tmp.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.json`);
  await fs.promises.writeFile(tmpPath, JSON.stringify(payload), 'utf8');
  try {
    await fs.promises.rename(tmpPath, queuePath);
  } catch (err) {
    try { await fs.promises.unlink(tmpPath); } catch {}
    throw err;
  }
}

export class OmniServer {
  constructor(options = {}) {
    this.rootDir = options.rootDir || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    this.queuePath = path.resolve(options.queuePath || getDefaultSidebarQueuePath());
    this.execHooks = options.execHooks || null;
    this.version = options.version || OMNI_VERSION;
    this.token = crypto.randomBytes(18).toString('hex');
    this.baseUrl = WORKSPACE_SIDEBAR_URI;
    this.port = 0;
    this._started = false;
  }

  get running() {
    return Boolean(this._started);
  }

  async start() {
    this._started = true;
    return this.getServerInfo();
  }

  async stop() {
    this._started = false;
  }

  getServerInfo() {
    return {
      ok: Boolean(this._started),
      mode: 'workspace-sidebar-bridge',
      baseUrl: this.baseUrl,
      token: this.token,
      queuePath: this.queuePath,
      port: 0,
      pid: process.pid,
      version: this.version,
    };
  }

  // ── CDP Binding RPC Dispatcher (`__agPrismOmniCall`) ──────────────────────
  async handleRpcAction(action, rawParams = {}) {
    const act = String(action || rawParams?.action || 'getServerInfo').trim();
    if (act === 'getServerInfo') {
      await this.start();
      return this.getServerInfo();
    }

    if (act === 'resolvePath') {
      const parsed = parseRawPathInput(rawParams.rawPath ?? rawParams.path ?? '', rawParams.workspaceHint || '');
      if (parsed.blockedUnc) {
        return { ok: false, blockedUnc: true, error: 'Blocked remote UNC path', exists: false, path: '', absPath: '', relPath: '', line: null, endLine: null, col: null, lineStart: null, lineEnd: null, isDir: false, size: 0, ext: '' };
      }
      if (!parsed.cleanPath) {
        return { ok: false, exists: false, path: '', absPath: '', relPath: '', line: null, endLine: null, col: null, lineStart: null, lineEnd: null, isDir: false, size: 0, ext: '' };
      }
      let isSens = isSensitiveFilePath(parsed.cleanPath);
      let st = null;
      try {
        st = await fs.promises.stat(parsed.cleanPath);
        if (st && !isSens) {
          const realP = await fs.promises.realpath(parsed.cleanPath).catch(() => '');
          if (realP && (isSensitiveFilePath(realP) || isBlockedUncPath(realP))) isSens = true;
        }
      } catch { st = null; }
      const exists = Boolean(st);
      const isDir = Boolean(st && st.isDirectory());
      return {
        ok: true,
        exists,
        path: parsed.cleanPath,
        absPath: parsed.cleanPath,
        relPath: parsed.relPath || path.basename(parsed.cleanPath),
        name: path.basename(parsed.cleanPath),
        line: parsed.lineStart,
        endLine: parsed.lineEnd,
        col: parsed.col ?? null,
        lineStart: parsed.lineStart,
        lineEnd: parsed.lineEnd,
        isDir,
        size: st && st.isFile() ? st.size : 0,
        ext: isDir ? '' : path.extname(parsed.cleanPath).toLowerCase(),
        previewKind: isDir ? 'directory' : detectPreviewKind(parsed.cleanPath),
        isSensitive: isSens,
      };
    }

    if (act === 'openInWorkspaceSidebar') {
      const rawTarget = String(rawParams.path ?? rawParams.rawPath ?? '').trim();
      const parsed = parseRawPathInput(rawTarget, rawParams.workspaceHint || '');
      if (parsed.blockedUnc) return { ok: false, blocked: true, error: 'Blocked remote UNC path' };
      if (!parsed.cleanPath) return { ok: false, error: 'Invalid path' };
      let resolved;
      try {
        resolved = await resolveSafeFileRealPath(parsed.cleanPath, { allowDir: false });
      } catch (err) {
        return { ok: false, blocked: err?.statusCode === 403, error: err?.message || 'Target file not found' };
      }
      const lineStart = Number.isInteger(rawParams.lineStart) && rawParams.lineStart > 0
        ? rawParams.lineStart
        : parsed.lineStart;
      const lineEnd = Number.isInteger(rawParams.lineEnd) && rawParams.lineEnd > 0
        ? Math.max(lineStart || rawParams.lineEnd, rawParams.lineEnd)
        : (parsed.lineEnd || lineStart);
      const rawId = typeof rawParams.id === 'string' ? rawParams.id.trim().slice(0, 64) : '';
      const id = rawId || `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const payload = {
        id,
        ts: Date.now(),
        path: resolved.realTarget,
        workspaceRoot: parsed.wsRoot || '',
        lineStart: lineStart || null,
        lineEnd: lineEnd || null,
        title: String(rawParams.title || path.basename(resolved.realTarget)),
      };
      try {
        await writeQueueAtomic(this.queuePath, payload);
      } catch (err) {
        return { ok: false, error: err?.message || 'Failed to queue workspace sidebar open' };
      }
      return { ok: true, ...payload, queuePath: this.queuePath };
    }

    if (act === 'revealInFolder') {
      const parsed = parseRawPathInput(rawParams.path ?? rawParams.rawPath ?? '', rawParams.workspaceHint || '');
      if (parsed.blockedUnc) return { ok: false, error: 'Blocked remote UNC path' };
      if (!parsed.cleanPath) return { ok: false, error: 'Invalid path' };
      let realTarget;
      let st;
      try {
        realTarget = await fs.promises.realpath(parsed.cleanPath);
        if (isBlockedUncPath(realTarget)) return { ok: false, error: 'Blocked remote UNC target' };
        st = await fs.promises.stat(realTarget);
      } catch { return { ok: false, error: 'Target path does not exist' }; }
      const isDir = st.isDirectory();
      if (this.execHooks?.revealInFolder) {
        await this.execHooks.revealInFolder(parsed.cleanPath, { isDir });
        return { ok: true, absPath: parsed.cleanPath, isDir };
      }
      if (process.platform === 'win32') {
        const winPath = realTarget.replace(/\//g, '\\');
        const child = spawn('explorer.exe', isDir ? [winPath] : [`/select,${winPath}`], { detached: true, stdio: 'ignore', windowsHide: false });
        child.on('error', () => {});
        child.unref();
      } else if (process.platform === 'darwin') {
        const child = spawn('open', isDir ? [realTarget] : ['-R', realTarget], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
      } else {
        const child = spawn('xdg-open', [isDir ? realTarget : path.dirname(realTarget)], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
      }
      return { ok: true, absPath: parsed.cleanPath, isDir };
    }

    if (act === 'openExternal') {
      const rawTarget = String(rawParams.target ?? rawParams.url ?? rawParams.path ?? '').trim();
      if (!rawTarget || /[\x00-\x1f\x7f]/.test(rawTarget)) return { ok: false, blocked: true, error: 'Invalid or unsafe target' };
      if (isBlockedUncPath(rawTarget)) return { ok: false, blocked: true, error: 'Blocked remote UNC path' };

      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawTarget) && !/^[A-Za-z]:[\\/]/.test(rawTarget)) {
        let parsedUrl;
        try { parsedUrl = new URL(rawTarget); } catch { return { ok: false, blocked: true, error: 'Malformed URL' }; }
        const proto = parsedUrl.protocol.toLowerCase();
        if (proto !== 'http:' && proto !== 'https:' && proto !== 'mailto:') return { ok: false, blocked: true, error: `Blocked unsafe protocol: ${proto}` };
        const safeHref = parsedUrl.href;
        if (/[\x00-\x1f\x7f]/.test(safeHref)) return { ok: false, blocked: true, error: 'Invalid or unsafe target' };
        if (this.execHooks?.openExternal) {
          await this.execHooks.openExternal(safeHref, { kind: 'url' });
          return { ok: true, target: safeHref, kind: 'url' };
        }
        const spawnExt = this.execHooks?.spawnExternal || spawn;
        const plat = this.execHooks?.platform || process.platform;
        const opts = { detached: true, stdio: 'ignore' };
        const child = plat === 'win32'
          ? spawnExt('explorer.exe', [safeHref.replace(/"/g, '%22').replace(/,/g, '%2C')], { ...opts, windowsHide: true })
          : plat === 'darwin' ? spawnExt('open', ['--', safeHref], opts) : spawnExt('xdg-open', [safeHref], opts);
        child?.on?.('error', () => {});
        child?.unref?.();
        return { ok: true, target: safeHref, kind: 'url' };
      }

      const parsed = parseRawPathInput(rawTarget, rawParams.workspaceHint || '');
      if (parsed.blockedUnc) return { ok: false, blocked: true, error: 'Blocked remote UNC path' };
      if (!parsed.cleanPath) return { ok: false, error: 'Invalid file path' };
      if (isSensitiveFilePath(parsed.cleanPath)) return { ok: false, blocked: true, error: 'Blocked sensitive file' };
      const lexExt = path.extname(parsed.cleanPath).toLowerCase();
      if (BLOCKED_EXTERNAL_EXEC_EXTS.has(lexExt)) return { ok: false, blocked: true, error: `Blocked executable extension: ${lexExt}` };
      let realTarget;
      let st;
      try {
        const resolved = await resolveSafeFileRealPath(parsed.cleanPath, { allowDir: true });
        realTarget = resolved.realTarget;
        st = resolved.stat;
      } catch (err) {
        return { ok: false, blocked: /blocked|sensitive|unc/i.test(String(err?.message || '')), error: err?.message || 'Target file does not exist' };
      }
      const realExt = path.extname(realTarget).toLowerCase();
      if (BLOCKED_EXTERNAL_EXEC_EXTS.has(realExt)) return { ok: false, blocked: true, error: `Blocked executable target extension: ${realExt}` };
      if (!st.isFile() && !st.isDirectory()) return { ok: false, error: 'Unsupported target type' };
      if (this.execHooks?.openExternal) {
        await this.execHooks.openExternal(realTarget, { kind: 'file' });
        return { ok: true, target: realTarget, kind: 'file' };
      }
      if (process.platform === 'win32') {
        const child = spawn('explorer.exe', [realTarget.replace(/\//g, '\\')], { detached: true, stdio: 'ignore', windowsHide: false });
        child.on('error', () => {});
        child.unref();
      } else if (process.platform === 'darwin') {
        const child = spawn('open', [realTarget], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
      } else {
        const child = spawn('xdg-open', [realTarget], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
      }
      return { ok: true, target: realTarget, kind: 'file' };
    }

    if (act === 'readTextSlice') {
      const parsed = parseRawPathInput(rawParams.path ?? rawParams.rawPath ?? '', rawParams.workspaceHint || '');
      if (parsed.blockedUnc) return { ok: false, status: 403, error: 'Blocked remote UNC path' };
      if (!parsed.cleanPath) return { ok: false, error: 'Missing path' };
      try {
        const res = await readSafeFileSlice(parsed.cleanPath, rawParams.offset || 0, rawParams.maxBytes || DEFAULT_HEAD_BYTES);
        const text = res.buffer.toString('utf8');
        return { ok: true, path: parsed.cleanPath, size: res.stat.size, text, textSlice: text, truncated: res.truncated, nextOffset: res.nextOffset };
      } catch (err) {
        return { ok: false, status: err?.statusCode || 400, error: err?.message || 'Failed to read text slice' };
      }
    }

    return { ok: false, error: `Unknown Omni RPC action: ${act}` };
  }
}
