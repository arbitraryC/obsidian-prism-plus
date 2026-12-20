/**
 * Antigravity Gemini 娘桌面伴侣 v4.0 — 独立零依赖本地回环素材与偏好持久化服务
 *
 * - 仅绑定 127.0.0.1（默认端口 19823，可通过 AGY_PET_PORT 自定义）
 * - 严格校验 Host 与 Origin，仅放行本机回环来源（阻断跨站请求）
 * - 完整兼容 antigravity-enhancement-suite 的 `/api/suite/pet-assets` 与 `/api/suite/pet-prefs` 协议
 * - 支持 HTTP 206 Range 断点续传与 `realpathSync` 符号链接逃逸防护
 * - 当检测到完整套件守护进程已占用 19823 时优雅退出复用，绝不冲突
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_PORT = 19823;
export const SERVICE_NAME = 'antigravity-gemini-pet';
export const VERSION = '4.0.0';

export const PET_ASSET_MIME = Object.freeze({
  sprites: { ext: '.png', mime: 'image/png' },
  webm: { ext: '.webm', mime: 'video/webm' },
  sounds: { ext: '.wav', mime: 'audio/wav' },
});

const PET_ASSET_FILE_RE = /^[a-z0-9][a-z0-9_-]{0,63}\.(png|webm|wav)$/i;
const PET_ACTION_KEY_RE = /^[a-z0-9_]{1,40}$/;

export function isLoopbackOrigin(origin) {
  if (!origin || origin === 'null') return true;
  try {
    const u = new URL(origin);
    if (!['http:', 'https:', 'file:', 'vscode-file:', 'vscode-webview:'].includes(u.protocol)) {
      return false;
    }
    if (u.protocol === 'file:' || u.protocol === 'vscode-file:' || u.protocol === 'vscode-webview:') {
      return true;
    }
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]' || u.hostname === '::1';
  } catch {
    return false;
  }
}

export function isLoopbackHost(hostHeader) {
  if (!hostHeader) return true;
  const h = String(hostHeader).trim().toLowerCase();
  return (
    h === '127.0.0.1' ||
    h.startsWith('127.0.0.1:') ||
    h === 'localhost' ||
    h.startsWith('localhost:') ||
    h === '[::1]' ||
    h.startsWith('[::1]:')
  );
}

/**
 * 严格白名单清洗桌宠偏好配置，剔除未知字段并钳制数值边界。
 */
export function sanitizePetPrefs(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out = {};
  const boolKeys = [
    'useWebm', 'showBubbles', 'soundEnabled', 'dndMode', 'quietMode',
    'autoReact', 'randomEnabled', 'randomAllAvailable', 'roamEnabled',
    'fixedMode', 'tucked',
  ];
  for (const k of boolKeys) {
    if (typeof input[k] === 'boolean') out[k] = input[k];
  }
  if (input.sizePx !== undefined && input.sizePx !== null && Number.isFinite(Number(input.sizePx))) {
    out.sizePx = Math.max(64, Math.min(180, Math.round(Number(input.sizePx))));
  }
  if (typeof input.scalePreset === 'string' && ['mini', 'compact', 'standard', 'large', 'custom'].includes(input.scalePreset)) {
    out.scalePreset = input.scalePreset;
  }
  if (input.positionMode === 'composer' || input.positionMode === 'free') {
    out.positionMode = input.positionMode;
  }
  if (input.composerOffsetRight === null) {
    out.composerOffsetRight = null;
  } else if (input.composerOffsetRight !== undefined && Number.isFinite(Number(input.composerOffsetRight))) {
    out.composerOffsetRight = Math.max(-240, Math.min(2400, Math.round(Number(input.composerOffsetRight))));
  }
  for (const k of ['rx', 'ry']) {
    if (input[k] === null) out[k] = null;
    else if (input[k] !== undefined && Number.isFinite(Number(input[k]))) {
      out[k] = Math.max(0, Math.min(1, Number(input[k])));
    }
  }
  if (input.facing === 1 || input.facing === -1) out.facing = input.facing;
  if (input.soundVolume !== undefined && input.soundVolume !== null && Number.isFinite(Number(input.soundVolume))) {
    out.soundVolume = Math.max(0, Math.min(1, Number(input.soundVolume)));
  }
  if (input.bubbleOpacity !== undefined && input.bubbleOpacity !== null && Number.isFinite(Number(input.bubbleOpacity))) {
    out.bubbleOpacity = Math.max(0.2, Math.min(1, Number(input.bubbleOpacity)));
  }
  if (input.randomIntervalSec !== undefined && input.randomIntervalSec !== null && Number.isFinite(Number(input.randomIntervalSec))) {
    out.randomIntervalSec = Math.max(10, Math.min(600, Math.round(Number(input.randomIntervalSec))));
  }
  if (typeof input.festivalMode === 'string' && /^[a-z0-9_-]{1,32}$/i.test(input.festivalMode)) {
    out.festivalMode = input.festivalMode;
  }
  if (input.dockSide === 'left' || input.dockSide === 'right') out.dockSide = input.dockSide;
  for (const k of ['affinity', 'pats', 'feeds']) {
    if (input[k] !== undefined && input[k] !== null && Number.isFinite(Number(input[k])) && Number(input[k]) >= 0) {
      out[k] = Math.min(1000000, Math.floor(Number(input[k])));
    }
  }
  if (input.randomPool && typeof input.randomPool === 'object' && !Array.isArray(input.randomPool)) {
    const pool = {};
    let count = 0;
    for (const [k, v] of Object.entries(input.randomPool)) {
      if (count >= 200) break;
      if (PET_ACTION_KEY_RE.test(k) && typeof v === 'boolean') {
        pool[k] = v;
        count += 1;
      }
    }
    out.randomPool = pool;
  }
  if (Array.isArray(input.todos)) {
    out.todos = input.todos.slice(0, 12).map((item) => {
      if (!item || typeof item !== 'object') return null;
      const text = String(item.text || '').trim().slice(0, 120);
      if (!text) return null;
      return {
        id: String(item.id || '').slice(0, 48) || String(Date.now()),
        text,
        done: !!item.done,
        dueAt: item.dueAt !== null && item.dueAt !== undefined && Number.isFinite(Number(item.dueAt)) ? Number(item.dueAt) : null,
      };
    }).filter(Boolean);
  }
  return out;
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function readPrefsFile(prefsFile) {
  if (!fs.existsSync(prefsFile)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(prefsFile, 'utf8').replace(/^\uFEFF/, ''));
    return sanitizePetPrefs(parsed);
  } catch {
    return {};
  }
}

function writePrefsFile(prefsFile, patch) {
  const prev = readPrefsFile(prefsFile);
  const cleanPatch = sanitizePetPrefs(patch);
  const merged = {
    ...prev,
    ...cleanPatch,
    ...(prev.randomPool || cleanPatch.randomPool
      ? { randomPool: { ...(prev.randomPool || {}), ...(cleanPatch.randomPool || {}) } }
      : {}),
  };
  fs.mkdirSync(path.dirname(prefsFile), { recursive: true });
  const temp = `${prefsFile}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  fs.writeFileSync(temp, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  fs.renameSync(temp, prefsFile);
  return merged;
}

function safeDecode(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return null;
  }
}

/**
 * 创建独立 Gemini 娘桌宠本地回环 HTTP 服务实例。
 */
export function createPetServer(options = {}) {
  const runtimeRoot = path.resolve(options.runtimeRoot || process.env.AGY_PET_RUNTIME_DIR || path.resolve(__dirname, '..'));
  const assetsRoot = path.resolve(options.assetsRoot || path.join(runtimeRoot, 'assets'));
  const prefsFile = path.resolve(
    options.prefsFile ||
    process.env.AGY_PET_PREFS_FILE ||
    process.env.AGY_SUITE_PET_PREFS_FILE ||
    path.join(runtimeRoot, 'data', 'pet-prefs.json'),
  );
  const startedAt = Date.now();

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const host = req.headers.host;

    if (!isLoopbackHost(host)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Forbidden host' }));
      return;
    }

    if (origin && !isLoopbackOrigin(origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Forbidden origin' }));
      return;
    }

    const corsHeaders = {
      'Access-Control-Allow-Origin': origin && origin !== 'null' ? origin : '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
      'Vary': 'Origin',
    };

    const sendJson = (status, payload) => {
      const body = JSON.stringify(payload);
      res.writeHead(status, {
        ...corsHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': Buffer.byteLength(body),
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      res.end(body);
    };

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    let reqUrl;
    try {
      reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      sendJson(400, { ok: false, error: 'Malformed URL' });
      return;
    }

    // 保留原始路径以拦截编码后的 %2f / %2e%2e 穿越尝试
    const rawPathname = (req.url || '/').split('?')[0];
    if (/(?:^|\/)\.\.(?:\/|$)|%2e%2e|%5c|\\/i.test(rawPathname)) {
      sendJson(400, { ok: false, error: 'Invalid path' });
      return;
    }
    const pathname = reqUrl.pathname;

    // 1. 健康检查接口
    if (pathname === '/api/health') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(405, { ok: false, error: 'Method not allowed' });
        return;
      }
      const addr = server.address();
      const listeningPort = typeof addr === 'object' && addr ? addr.port : DEFAULT_PORT;
      sendJson(200, {
        ok: true,
        service: SERVICE_NAME,
        version: VERSION,
        port: listeningPort,
        pid: process.pid,
        startedAt,
        runtimeRoot,
      });
      return;
    }

    // 2. 兼容 /api/accounts 静默空响应（独立版不含多账号模块时避免前端控制台报错）
    if (pathname === '/api/accounts') {
      sendJson(200, { ok: true, accounts: [], standalone: true });
      return;
    }

    // 3. 跨端口持久化偏好接口
    if (pathname === '/api/suite/pet-prefs') {
      if (req.method === 'GET' || req.method === 'HEAD') {
        sendJson(200, { ok: true, prefs: readPrefsFile(prefsFile) });
        return;
      }
      if (req.method !== 'POST') {
        sendJson(405, { ok: false, error: 'Method not allowed' });
        return;
      }
      try {
        const body = await readJsonBody(req, 65536);
        const patch = body && body.prefs && typeof body.prefs === 'object' ? body.prefs : body;
        const saved = writePrefsFile(prefsFile, patch);
        sendJson(200, { ok: true, prefs: saved });
      } catch (err) {
        sendJson(err.statusCode || 400, { ok: false, error: err.message || 'Bad request' });
      }
      return;
    }

    // 4. 静态素材清单与 Range 断点续传流式接口
    const isSubpath = pathname.startsWith('/api/suite/pet-assets/');
    if (pathname === '/api/suite/pet-assets' || isSubpath) {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(405, { ok: false, error: 'Method not allowed' });
        return;
      }
      if (!fs.existsSync(assetsRoot)) {
        sendJson(501, { ok: false, error: 'Pet assets directory not found' });
        return;
      }
      const realAssetsRoot = fs.realpathSync(assetsRoot);

      let kind = reqUrl.searchParams.get('kind') || '';
      let file = reqUrl.searchParams.get('file') || '';
      if (isSubpath) {
        const rawSub = rawPathname.slice('/api/suite/pet-assets/'.length).split('/');
        if (rawSub.length !== 2) {
          sendJson(400, { ok: false, error: 'Invalid pet asset path' });
          return;
        }
        kind = safeDecode(rawSub[0] || '');
        file = safeDecode(rawSub[1] || '');
        if (kind === null || file === null || kind.includes('/') || file.includes('/')) {
          sendJson(400, { ok: false, error: 'Invalid pet asset path' });
          return;
        }
      }

      // 4a. 清单扫描：GET /api/suite/pet-assets
      if (!kind && !file) {
        const addr = server.address();
        const listeningPort = typeof addr === 'object' && addr ? addr.port : DEFAULT_PORT;
        // 监听默认 19823 时返回相对路径保持与主套件一致；自定义端口时返回绝对 URL 供 pet-widget.js 直接加载
        const prefix = listeningPort === DEFAULT_PORT
          ? '/api/suite/pet-assets'
          : `http://127.0.0.1:${listeningPort}/api/suite/pet-assets`;

        const manifest = { sprites: {}, webm: {}, sounds: {} };
        for (const [k, spec] of Object.entries(PET_ASSET_MIME)) {
          const dir = path.join(realAssetsRoot, k);
          if (!fs.existsSync(dir)) continue;
          try {
            const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
            for (const entry of entries) {
              if (!entry.isFile()) continue;
              const name = entry.name;
              if (!PET_ASSET_FILE_RE.test(name) || !name.toLowerCase().endsWith(spec.ext)) continue;
              const key = name.slice(0, -spec.ext.length);
              manifest[k][key] = `${prefix}/${k}/${encodeURIComponent(name)}`;
            }
          } catch {}
        }
        sendJson(200, { ok: true, service: SERVICE_NAME, version: VERSION, assets: manifest });
        return;
      }

      // 4b. 单文件读取（白名单 + 符号链接逃逸校验）
      const spec = PET_ASSET_MIME[kind];
      if (!spec || !PET_ASSET_FILE_RE.test(file) || !file.toLowerCase().endsWith(spec.ext)) {
        sendJson(400, { ok: false, error: 'Invalid pet asset type or filename' });
        return;
      }
      const targetDir = path.resolve(realAssetsRoot, kind);
      const targetPath = path.resolve(targetDir, file);
      if (!targetPath.startsWith(targetDir + path.sep) || !fs.existsSync(targetPath)) {
        sendJson(404, { ok: false, error: 'Pet asset not found' });
        return;
      }

      let realFile;
      try {
        realFile = fs.realpathSync(targetPath);
      } catch {
        sendJson(404, { ok: false, error: 'Pet asset not found' });
        return;
      }
      const relCheck = path.relative(realAssetsRoot, realFile);
      if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
        sendJson(403, { ok: false, error: 'Forbidden asset path' });
        return;
      }

      const stat = fs.statSync(realFile);
      if (!stat.isFile()) {
        sendJson(404, { ok: false, error: 'Pet asset not found' });
        return;
      }

      const assetHeaders = {
        ...corsHeaders,
        'Content-Type': spec.mime,
        'Cache-Control': 'public, max-age=3600',
        'Accept-Ranges': 'bytes',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader) && stat.size > 0) {
        const [, rangeVal] = rangeHeader.split('=');
        const [startStr, endStr] = rangeVal.split('-');
        let start = startStr === '' ? Math.max(0, stat.size - parseInt(endStr, 10)) : parseInt(startStr, 10);
        let end = startStr === '' ? stat.size - 1 : (endStr === '' ? stat.size - 1 : parseInt(endStr, 10));
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= stat.size || end < start) {
          res.writeHead(416, { ...assetHeaders, 'Content-Range': `bytes */${stat.size}`, 'Content-Length': '0' });
          res.end();
          return;
        }
        end = Math.min(end, stat.size - 1);
        res.writeHead(206, {
          ...assetHeaders,
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Content-Length': String(end - start + 1),
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        const stream = fs.createReadStream(realFile, { start, end });
        stream.on('error', () => { try { res.destroy(); } catch {} });
        stream.pipe(res);
        return;
      }

      res.writeHead(200, { ...assetHeaders, 'Content-Length': String(stat.size) });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(realFile);
      stream.on('error', () => { try { res.destroy(); } catch {} });
      stream.pipe(res);
      return;
    }

    sendJson(404, { ok: false, error: 'Not found' });
  });

  return { server, runtimeRoot, assetsRoot, prefsFile, startedAt };
}

function isAntigravityRunning() {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      execFile(
        'tasklist.exe',
        ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH', '/FO', 'CSV'],
        { windowsHide: true, timeout: 4000 },
        (err, stdout) => {
          if (err) return resolve(true); // 探测失败时保守认为仍在运行
          resolve(/Antigravity\.exe/i.test(stdout || ''));
        },
      );
      return;
    }
    if (process.platform === 'darwin') {
      execFile(
        'ps',
        ['-axo', 'comm='],
        { timeout: 4000 },
        (err, stdout) => {
          if (err) return resolve(true);
          resolve(/Antigravity\.app\/Contents\/MacOS\//i.test(stdout || ''));
        },
      );
      return;
    }
    resolve(true);
  });
}

function startAppWatchdog(server) {
  if (process.platform !== 'win32' && process.platform !== 'darwin') return null;
  let seenRunning = false;
  let missCount = 0;
  const startedAt = Date.now();
  const timer = setInterval(async () => {
    const running = await isAntigravityRunning();
    if (running) {
      seenRunning = true;
      missCount = 0;
      return;
    }
    // 刚启动时给 Antigravity 留足 90 秒拉起窗口；退出后连续 3 次（45 秒）未检测到则自动收尾退出
    if (!seenRunning && Date.now() - startedAt < 90_000) return;
    missCount += 1;
    if (missCount >= 3) {
      clearInterval(timer);
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 1500).unref();
    }
  }, 15_000);
  timer.unref();
  return timer;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const port = Number(process.env.AGY_PET_PORT || DEFAULT_PORT);
  const pidFile = path.resolve(
    process.env.AGY_PET_RUNTIME_DIR || path.resolve(__dirname, '..'),
    'data',
    'pet-server.pid',
  );
  const { server } = createPetServer();

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      // 端口已被完整套件或现有桌宠服务占用，静默优雅退出复用
      process.exit(0);
    }
    console.error('[antigravity-gemini-pet] server error:', err);
    process.exit(1);
  });

  server.listen(port, '127.0.0.1', () => {
    try {
      fs.mkdirSync(path.dirname(pidFile), { recursive: true });
      fs.writeFileSync(pidFile, JSON.stringify({ pid: process.pid, port, startedAt: Date.now(), service: SERVICE_NAME }) + '\n', 'utf8');
    } catch {}
    if (process.env.AGY_PET_WATCH_APP !== '0') {
      startAppWatchdog(server);
    }
  });

  const cleanup = () => {
    try {
      if (fs.existsSync(pidFile)) {
        const info = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
        if (info.pid === process.pid) fs.unlinkSync(pidFile);
      }
    } catch {}
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  };
  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);
}
