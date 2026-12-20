// Obsidian Prism Plus — Gemini-chan 720p Desktop Pet Loopback Service (wraps vendor/gemini-pet/pet-server.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPetServer } from '../../vendor/gemini-pet/pet-server.mjs';

export const CHROMIUM_UNSAFE_PORTS = Object.freeze(new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061,
  6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080,
]));

export const PREFERRED_SAFE_PORTS = Object.freeze(
  Array.from({ length: 16 }, (_, i) => 19824 + i)
);

export function isChromiumSafePort(port) {
  return Number.isInteger(port) && port >= 1024 && port <= 65535 && !CHROMIUM_UNSAFE_PORTS.has(port);
}

function tryListenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? Number(addr.port || 0) : 0);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

function hasWebmAssets(assetsRoot) {
  try {
    const webmDir = path.join(assetsRoot, 'webm');
    if (!fs.existsSync(webmDir)) return false;
    return fs.readdirSync(webmDir).some((f) => /^[a-z0-9_]{1,40}\.webm$/i.test(f));
  } catch {
    return false;
  }
}

export function getDefaultGeminiPetFallbackAssetsRoot() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'obsidian-prism-plus', 'assets', 'gemini-pet');
}

export function resolveGeminiPetAssetsRoot(rootDir, fallbackDir = '') {
  const localAssets = rootDir ? path.join(rootDir, 'assets', 'gemini-pet') : '';
  if (localAssets && hasWebmAssets(localAssets)) {
    return localAssets;
  }
  const fallback = fallbackDir || getDefaultGeminiPetFallbackAssetsRoot();
  if (fallback && hasWebmAssets(fallback)) {
    return fallback;
  }
  return localAssets || fallback;
}

export class GeminiPetService {
  constructor({ rootDir = '', assetsRoot = '', prefsFile = '', fallbackAssetsRoot = '' } = {}) {
    this._rootDir = rootDir ? path.resolve(rootDir) : '';
    this._explicitAssetsRoot = assetsRoot ? path.resolve(assetsRoot) : '';
    this._explicitPrefsFile = prefsFile ? path.resolve(prefsFile) : '';
    this._fallbackAssetsRoot = fallbackAssetsRoot ? path.resolve(fallbackAssetsRoot) : '';
    this._resolvedAssetsRoot = '';
    this._server = null;
    this._startPromise = null;
    this.running = false;
    this.port = 0;
  }

  setRootDir(dir) {
    if (typeof dir === 'string' && dir.trim()) {
      this._rootDir = path.resolve(dir.trim());
    }
  }

  getServerInfo() {
    const origin = this.running && this.port > 0 ? `http://127.0.0.1:${this.port}` : '';
    return {
      running: this.running,
      port: this.port,
      origin,
      assetBaseUrl: origin ? `${origin}/api/suite/pet-assets` : '',
      prefsUrl: origin ? `${origin}/api/suite/pet-prefs` : '',
      assetsRoot: this._resolvedAssetsRoot,
    };
  }

  async start() {
    if (this.running && this._server) {
      return this.getServerInfo();
    }
    if (this._startPromise) {
      return this._startPromise;
    }

    this._startPromise = (async () => {
      const resolvedAssets = this._explicitAssetsRoot
        ? this._explicitAssetsRoot
        : resolveGeminiPetAssetsRoot(this._rootDir, this._fallbackAssetsRoot);
      const resolvedPrefs = this._explicitPrefsFile
        ? this._explicitPrefsFile
        : path.join(this._rootDir || process.cwd(), 'gemini-pet-prefs.json');

      this._resolvedAssetsRoot = resolvedAssets;
      const makeServer = () => createPetServer({
        runtimeRoot: this._rootDir || process.cwd(),
        assetsRoot: resolvedAssets,
        prefsFile: resolvedPrefs,
      }).server;

      let chosenServer = null;
      let chosenPort = 0;

      // 1. Prefer dedicated Chromium-safe loopback ports (19824..19839)
      const probeServer = makeServer();
      for (const candidate of PREFERRED_SAFE_PORTS) {
        try {
          const bound = await tryListenOnPort(probeServer, candidate);
          if (isChromiumSafePort(bound)) {
            chosenServer = probeServer;
            chosenPort = bound;
            break;
          }
          await new Promise((r) => { try { probeServer.close(() => r()); } catch { r(); } });
        } catch (err) {
          if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) continue;
          throw err;
        }
      }

      // 2. Fallback to ephemeral port, keeping unsafe sockets temporarily open so the OS won't reassign them
      if (!chosenServer) {
        const rejectedServers = [];
        try {
          for (let attempt = 0; attempt < 16; attempt += 1) {
            const candidateServer = makeServer();
            const bound = await tryListenOnPort(candidateServer, 0);
            if (isChromiumSafePort(bound)) {
              chosenServer = candidateServer;
              chosenPort = bound;
              break;
            }
            rejectedServers.push(candidateServer);
          }
        } finally {
          for (const s of rejectedServers) {
            try { s.closeAllConnections?.(); } catch {}
            try { s.close(); } catch {}
          }
        }
      }

      if (!chosenServer || !chosenPort) {
        throw new Error('Failed to bind a Chromium-safe loopback port for GeminiPetService');
      }

      this._server = chosenServer;
      this.port = chosenPort;
      this.running = this.port > 0;
      return this.getServerInfo();
    })();

    try {
      return await this._startPromise;
    } finally {
      this._startPromise = null;
    }
  }

  async stop() {
    await this._startPromise?.catch(() => null);
    const srv = this._server;
    this._server = null;
    this.running = false;
    this.port = 0;
    if (!srv) return;
    try { srv.closeAllConnections?.(); } catch {}
    await new Promise((resolve) => {
      try {
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  async dispose() {
    await this.stop();
  }
}
