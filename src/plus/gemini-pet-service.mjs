// Obsidian Prism Plus — Gemini-chan 720p Desktop Pet Loopback Service (wraps vendor/gemini-pet/pet-server.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPetServer } from '../../vendor/gemini-pet/pet-server.mjs';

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
      const { server } = createPetServer({
        runtimeRoot: this._rootDir || process.cwd(),
        assetsRoot: resolvedAssets,
        prefsFile: resolvedPrefs,
      });

      await new Promise((resolve, reject) => {
        const onError = (err) => {
          server.removeListener('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(0, '127.0.0.1');
      });

      const addr = server.address();
      this._server = server;
      this.port = typeof addr === 'object' && addr ? Number(addr.port || 0) : 0;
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
