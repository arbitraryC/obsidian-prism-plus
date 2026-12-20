// Obsidian Prism 通道专属本地后端服务懒启停管理器（Omni / Sidebar / Thought / Wallpaper / Suggester，无原型 Mixin）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OmniServer } from '../../vendor/omni-viewer/omni-server.mjs';
import { WeatherService } from '../plus/weather-service.mjs';
import { HakimiAssetStore } from '../plus/hakimi-assets.mjs';
import { NekoService } from '../plus/neko-service.mjs';
import { GeminiPetService } from '../plus/gemini-pet-service.mjs';
import { createCapsuleService } from '../capsule/capsule-service.mjs';
import { createBookmarksService } from '../bookmarks/bookmarks-service.mjs';
import { PKG_VERSION, SIDEBAR_BINDING } from './constants.mjs';
import registry from '../channels/registry.cjs';

async function disposeService(service) {
  const dispose = service?.dispose || service?.close || service?.stop;
  try { await dispose?.call(service); } catch {}
}

export class ChannelServiceManager {
  constructor({
    rootDir = '',
    getCdp = () => null,
    log = () => {},
    pickActiveSidebarHostEntry = () => null,
    onOmniServerStarted = null,
    onGeminiPetServerStarted = null,
    onSidebarServiceStarted = null,
    omniExecHooks = null,
    sidebarService = null,
    thoughtService = null,
    wallpaperService = null,
    wallpaperStudioServer = null,
    suggesterService = null,
    promptEnhancerService = null,
    weatherService = null,
    hakimiAssetStore = null,
    nekoService = null,
    capsuleService = null,
    bookmarksService = null,
    sidecarDataDir = '',
    dlcDir = '',
  } = {}) {
    this._rootDir = rootDir;
    this._sidecarDataDir = typeof sidecarDataDir === 'string' && sidecarDataDir.trim() ? path.resolve(sidecarDataDir.trim()) : '';
    this._dlcDir = typeof dlcDir === 'string' && dlcDir.trim() ? path.resolve(dlcDir.trim()) : '';
    this._getCdp = getCdp;
    this._log = log;
    this._pickActiveSidebarHostEntry = pickActiveSidebarHostEntry;
    this._onOmniServerStarted = onOmniServerStarted;
    this._onGeminiPetServerStarted = onGeminiPetServerStarted;
    this._onSidebarServiceStarted = onSidebarServiceStarted;
    this._omniExecHooks = omniExecHooks;

    this.omniServer = null;
    this._omniServerPromise = null;
    this.geminiPetServer = null;
    this._geminiPetServerPromise = null;
    this.sidebarService = sidebarService;
    this._sidebarServicePromise = null;
    this._sidebarStopped = false;
    this._lazyThoughtService = thoughtService;
    this._thoughtServicePromise = null;
    this._thoughtStopped = false;
    this._suggesterTranslator = null;
    this._lazyWallpaperService = wallpaperService;
    this._wallpaperServicePromise = null;
    this._wallpaperStopped = false;
    this.wallpaperStudioServer = wallpaperStudioServer;
    this._lazySuggesterService = suggesterService;
    this._suggesterServicePromise = null;
    this._suggesterStopped = false;
    this._lazyPromptEnhancerService = promptEnhancerService;
    this._promptEnhancerServicePromise = null;
    this._promptEnhancerStopped = false;
    this._weatherService = weatherService;
    this._hakimiAssetStore = hakimiAssetStore;
    this._nekoService = nekoService;
    this._capsuleService = capsuleService;
    this._bookmarksService = bookmarksService;
    this._disposing = false;
  }

  setRootDir(dir) {
    this._rootDir = dir;
    this.wallpaperStudioServer?.setRootDir?.(dir);
    this._hakimiAssetStore?.setRootDir?.(dir);
    this._nekoService?.setRootDir?.(dir);
    this.geminiPetServer?.setRootDir?.(dir);
    this._bookmarksService?.setRootDir?.(dir);
  }

  ensureWeatherService() {
    if (!this._weatherService) {
      this._weatherService = new WeatherService();
    }
    return this._weatherService;
  }

  ensureCapsuleService() {
    if (!this._capsuleService) {
      this._capsuleService = createCapsuleService();
    }
    return this._capsuleService;
  }

  getHakimiAssetStore() {
    if (!this._hakimiAssetStore) {
      this._hakimiAssetStore = new HakimiAssetStore(this._rootDir);
    } else if (this._rootDir) {
      this._hakimiAssetStore.setRootDir(this._rootDir);
    }
    return this._hakimiAssetStore;
  }

  ensureNekoService() {
    if (!this._nekoService) {
      this._nekoService = new NekoService(this._rootDir);
    } else if (this._rootDir) {
      this._nekoService.setRootDir(this._rootDir);
    }
    return this._nekoService;
  }

  ensureBookmarksService() {
    if (!this._bookmarksService) {
      this._bookmarksService = createBookmarksService({ rootDir: this._rootDir });
    } else if (this._rootDir) {
      this._bookmarksService.setRootDir(this._rootDir);
    }
    return this._bookmarksService;
  }

  attachWallpaperStudioServer(server) {
    this.wallpaperStudioServer = server || null;
  }

  async startWallpaperStudioServer() {
    if (this._wallpaperStopped || !this.wallpaperStudioServer) {
      return { started: false, port: 0 };
    }
    return this.wallpaperStudioServer.start();
  }

  async stopWallpaperStudioServer() {
    if (!this.wallpaperStudioServer) return;
    await this.wallpaperStudioServer.stop?.().catch?.(() => {});
  }

  markStarted() {
    this._disposing = false;
    this._sidebarStopped = false;
    this._thoughtStopped = false;
    this._wallpaperStopped = true;
    this._suggesterStopped = true;
    this._promptEnhancerStopped = true;
  }

  markStopping() {
    this._disposing = true;
    this._sidebarStopped = true;
    this._thoughtStopped = true;
    this._wallpaperStopped = true;
    this._suggesterStopped = true;
    this._promptEnhancerStopped = true;
  }

  getSidebarServerMeta() {
    const cdp = this._getCdp?.();
    return {
      binding: SIDEBAR_BINDING,
      version: cdp?.PLUGIN_VERSION || PKG_VERSION,
      schemaVersion: 2,
      serviceReady:
        !this._sidebarStopped &&
        typeof this.sidebarService?.handleRpc === 'function' &&
        !this.sidebarService.getBootDiagnostic?.(),
    };
  }

  async loadTranslator() {
    const { ThoughtTranslatorService } = await import('../../vendor/thought-translator/translator-service.mjs');
    return ThoughtTranslatorService;
  }

  async ensureThoughtService() {
    if (this._disposing) return null;
    if (this._lazyThoughtService) return this._lazyThoughtService;
    if (this._thoughtServicePromise) return this._thoughtServicePromise;
    this._thoughtServicePromise = (async () => {
      const ThoughtTranslatorService = await this.loadTranslator();
      if (this._disposing) return null;
      this._lazyThoughtService = new ThoughtTranslatorService({
        getLanguage: () => this._getCdp?.()?.readConfig?.()?.language || '',
        allowInsecureHttp: false,
        allowPrivateIp: false,
      });
      return this._lazyThoughtService;
    })();
    try {
      return await this._thoughtServicePromise;
    } finally {
      this._thoughtServicePromise = null;
    }
  }

  async stopThoughtService() {
    this._thoughtStopped = true;
    await this._thoughtServicePromise?.catch(() => null);
    const service = this._lazyThoughtService;
    this._lazyThoughtService = null;
    await disposeService(service);
  }

  reloadLlmConfig() {
    if (this._lazyThoughtService) this._lazyThoughtService._config = null;
    if (this._suggesterTranslator) this._suggesterTranslator._config = null;
    if (this._lazySuggesterService) this._lazySuggesterService._configCache = null;
    this._lazyPromptEnhancerService?.reloadConfig?.();
    this._weatherService?.clearProxyCache?.();
  }

  async resolveSuggesterTranslator() {
    if (this._suggesterStopped) return null;
    if (!this._thoughtStopped) return this.ensureThoughtService();
    if (this._suggesterTranslator) return this._suggesterTranslator;
    const ThoughtTranslatorService = await this.loadTranslator();
    if (this._suggesterStopped) return null;
    if (!this._thoughtStopped) return this.ensureThoughtService();
    return (this._suggesterTranslator ||= new ThoughtTranslatorService({ allowInsecureHttp: false, allowPrivateIp: false }));
  }

  async stopWallpaperService() {
    this._wallpaperStopped = true;
    this._wallpaperDlcPauseOwner = null;
    await this._wallpaperServicePromise?.catch(() => null);
    const wpSvc = this._lazyWallpaperService;
    this._lazyWallpaperService = null;
    await disposeService(wpSvc);
    await this.stopWallpaperStudioServer();
  }

  syncOptionalServices(cfg) {
    this._thoughtStopped = cfg.thoughtTranslate === 'off' || cfg.thoughtTranslate === false;
    this._suggesterStopped = true;
    this._promptEnhancerStopped = true;
    this._sidebarStopped = true;
    this._wallpaperStopped = true;
    return Promise.all([
      this._thoughtStopped && this.stopThoughtService(),
    ]);
  }

  async ensureWallpaperService() {
    return null;
  }

  async ensureSuggesterService() {
    return null;
  }

  async ensureSidebarService() {
    if (this._sidebarStopped) return null;
    if (this.sidebarService) return this.sidebarService;
    if (this._sidebarServicePromise) return this._sidebarServicePromise;
    this._sidebarServicePromise = (async () => {
      const svcPath = path.join(this._rootDir, 'vendor', 'sidebar-studio', 'sidebar-service.mjs');
      if (!fs.existsSync(svcPath)) return null;
      const mod = await import(pathToFileURL(svcPath).href);
      const Ctor = mod?.SidebarStudioService || mod?.default;
      if (this._sidebarStopped || typeof Ctor !== 'function') return null;

      let hostAdapter = null;
      const adapterPath = path.join(this._rootDir, 'vendor', 'sidebar-studio', 'live-host-adapter.mjs');
      if (fs.existsSync(adapterPath)) {
        try {
          const adapterMod = await import(pathToFileURL(adapterPath).href);
          if (typeof adapterMod?.createLiveHostAdapter === 'function') {
            hostAdapter = adapterMod.createLiveHostAdapter({
              logger: (m) => this._log(m),
              evaluateInHost: async (expr, timeoutMs = 4500) => {
                const entry = this._pickActiveSidebarHostEntry();
                if (!entry || entry.session.closed) return { ok: false, error: 'no-verified-host-window' };
                return entry.session.evaluate(expr, true, timeoutMs);
              },
            });
          }
        } catch {}
      }

      if (this._sidebarStopped) return null;
      const svc = new Ctor({
        logger: (m) => this._log(m),
        hostAdapter,
        getLanguage: () => this._getCdp?.()?.readConfig?.()?.language || '',
      });
      this.sidebarService = svc;
      this._onSidebarServiceStarted?.(svc);
      return svc;
    })();
    try {
      return await this._sidebarServicePromise;
    } finally {
      this._sidebarServicePromise = null;
    }
  }

  async stopSidebarService() {
    this._sidebarStopped = true;
    await this._sidebarServicePromise?.catch(() => null);
    const service = this.sidebarService;
    this.sidebarService = null;
    await disposeService(service);
  }

  async ensureOmniServer() {
    if (this.omniServer && this.omniServer.running) return this.omniServer;
    if (this._omniServerPromise) return this._omniServerPromise;
    this._omniServerPromise = (async () => {
      const srv = new OmniServer({ rootDir: this._rootDir, execHooks: this._omniExecHooks });
      await srv.start();
      this.omniServer = srv;
      this._onOmniServerStarted?.(srv);
      return srv;
    })();
    try {
      return await this._omniServerPromise;
    } finally {
      this._omniServerPromise = null;
    }
  }

  async stopOmniServer() {
    if (!this.omniServer) return;
    const oldSrv = this.omniServer;
    this.omniServer = null;
    this._omniServerPromise = null;
    await oldSrv.stop?.().catch?.(() => {});
  }

  async ensureGeminiPetServer() {
    if (this.geminiPetServer && this.geminiPetServer.running) return this.geminiPetServer;
    if (this._geminiPetServerPromise) return this._geminiPetServerPromise;
    this._geminiPetServerPromise = (async () => {
      const srv = new GeminiPetService({ rootDir: this._rootDir });
      await srv.start();
      this.geminiPetServer = srv;
      this._onGeminiPetServerStarted?.(srv);
      return srv;
    })();
    try {
      return await this._geminiPetServerPromise;
    } finally {
      this._geminiPetServerPromise = null;
    }
  }

  async stopGeminiPetServer() {
    if (!this.geminiPetServer) return;
    const oldSrv = this.geminiPetServer;
    this.geminiPetServer = null;
    this._geminiPetServerPromise = null;
    await oldSrv.stop?.().catch?.(() => {});
  }

  async ensurePromptEnhancerService() {
    if (this._promptEnhancerStopped || this._disposing) return null;
    if (this._lazyPromptEnhancerService) return this._lazyPromptEnhancerService;
    if (this._promptEnhancerServicePromise) return this._promptEnhancerServicePromise;
    this._promptEnhancerServicePromise = (async () => {
      const svcPath = this._rootDir
        ? path.join(this._rootDir, 'vendor', 'prompt-enhancer', 'enhancer-service.mjs')
        : '';
      const mod = svcPath && fs.existsSync(svcPath)
        ? await import(pathToFileURL(svcPath).href)
        : await import('../../vendor/prompt-enhancer/enhancer-service.mjs');
      const factory = mod?.createPromptEnhancerService || mod?.default;
      if (this._promptEnhancerStopped || this._disposing || typeof factory !== 'function') return null;
      const svc = factory({
        getEnabled: () => {
          const cfg = this._getCdp?.()?.readConfig?.();
          if (!cfg) return !this._promptEnhancerStopped;
          const hidden = Array.isArray(cfg.hiddenDockTabs)
            ? cfg.hiddenDockTabs
            : String(cfg.hiddenDockTabs || '').split(',').map((s) => s.trim());
          return (
            !this._promptEnhancerStopped &&
            (cfg.promptEnhancer === 'on' || cfg.promptEnhancer === true) &&
            cfg.features?.ai !== false &&
            !hidden.includes('ai')
          );
        },
        logger: (m) => this._log(m),
      });
      if (this._promptEnhancerStopped || this._disposing) {
        await disposeService(svc);
        return null;
      }
      this._lazyPromptEnhancerService = svc;
      return svc;
    })();
    try {
      return await this._promptEnhancerServicePromise;
    } finally {
      this._promptEnhancerServicePromise = null;
    }
  }

  async stopPromptEnhancerService() {
    this._promptEnhancerStopped = true;
    await this._promptEnhancerServicePromise?.catch(() => null);
    const service = this._lazyPromptEnhancerService;
    this._lazyPromptEnhancerService = null;
    await disposeService(service);
  }

  async stopSuggesterService() {
    this._suggesterStopped = true;
    await this._suggesterServicePromise?.catch(() => null);
    const service = this._lazySuggesterService;
    const translator = this._suggesterTranslator;
    this._lazySuggesterService = null;
    this._suggesterTranslator = null;
    await disposeService(service);
    await disposeService(translator);
  }

  async disposeAll() {
    this.markStopping();
    await this.stopThoughtService();
    await this.stopOmniServer();
    await this.stopGeminiPetServer();
    await this.stopWallpaperStudioServer();
    await this.stopSidebarService();
    await this._wallpaperServicePromise?.catch(() => null);
    if (this._lazyWallpaperService) {
      const wp = this._lazyWallpaperService;
      this._lazyWallpaperService = null;
      try {
        if (typeof wp.dispose === 'function') await wp.dispose();
      } catch {}
    }
    await this.stopSuggesterService();
    await this.stopPromptEnhancerService();
  }
}
