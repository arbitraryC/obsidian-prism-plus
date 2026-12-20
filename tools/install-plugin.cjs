'use strict';

/**
 * Obsidian Prism Plus Plugin Installer & Sync Utility (tools/install-plugin.cjs)
 *
 * - Copies obsidian-prism-plus runtime, assets, vendor, and daemon files to
 *   ~/.gemini/config/plugins/obsidian-prism-plus (or --target <dir>).
 * - Creates default plugin config.json if missing (non-destructively seeding
 *   thought translation & weather preferences from agy-thought-translator.json if present).
 * - Updates ~/.gemini/config/config.json:
 *   - Enables plugins["obsidian-prism-plus"] = { enabled: true }
 *   - Removes stale plugins["hakimi-pet"] entry
 *   - Preserves gemini-neko-cockpit, hagemi-pet-agy, and agy-thought-translator states
 * - Never touches Antigravity app.asar or app.asar.bak.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const PLUGIN_ID = 'obsidian-prism-plus';
const schema = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));
const { writeFileAtomicNoSymlinkSync, isSymlinkPathSync } = require(path.join(ROOT_DIR, 'src', 'utils', 'fs-safe.cjs'));

const COPY_DIRS = ['assets', 'src', 'vendor', 'sidecars'];
const PRUNE_CODE_DIRS = ['src', 'vendor', 'sidecars'];
const STALE_CODE_EXT_RE = /\.(?:js|mjs|cjs)$/i;
const PRESERVED_TOP_NAMES = new Set([
  'config.json',
  'neko-pet-prefs.json',
  'gemini-pet-prefs.json',
  'project-partitions.json',
  'obsidian-prism-plus-bookmarks.json',
  'obsidian-prism-plus-thought.json',
  'obsidian-prism-plus-thought-cache.json',
  '.bundle-cache.json',
  '.bundle-cache',
  '.daemon.pid',
  '.watch.pid',
  'daemon.log',
  'repo-meta.json',
]);

function getDefaultHostConfigDir() {
  return process.env.AG_PRISM_GEMINI_CONFIG_DIR
    ? path.resolve(process.env.AG_PRISM_GEMINI_CONFIG_DIR)
    : path.join(os.homedir(), '.gemini', 'config');
}

function getDefaultTargetDir(hostConfigDir = getDefaultHostConfigDir()) {
  return process.env.AG_PRISM_TARGET_DIR
    ? path.resolve(process.env.AG_PRISM_TARGET_DIR)
    : path.join(hostConfigDir, 'plugins', PLUGIN_ID);
}

function copyTreeSync(srcDir, dstDir, opts = {}) {
  if (!fs.existsSync(srcDir)) return 0;
  const preserveFiles = opts.preserveFiles instanceof Set ? opts.preserveFiles : null;
  const skipFiles = opts.skipFiles instanceof Set ? opts.skipFiles : null;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === '.venv' || ent.name.startsWith('.tmp.')) continue;
    if (skipFiles && skipFiles.has(ent.name)) continue;
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) {
      count += copyTreeSync(srcPath, dstPath, opts);
    } else if (ent.isFile()) {
      if (preserveFiles && preserveFiles.has(ent.name) && fs.existsSync(dstPath)) continue;
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function pruneStaleCodeTreeSync(srcDir, dstDir) {
  if (!fs.existsSync(dstDir) || isSymlinkPathSync(dstDir)) return 0;
  let removed = 0;
  for (const ent of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === '.venv' || ent.name.startsWith('.tmp.')) continue;
    if (ent.isSymbolicLink()) continue;
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      removed += pruneStaleCodeTreeSync(srcPath, dstPath);
      if (!fs.existsSync(srcPath)) {
        try {
          if (fs.readdirSync(dstPath).length === 0) {
            fs.rmdirSync(dstPath);
          }
        } catch {}
      }
    } else if (ent.isFile() && STALE_CODE_EXT_RE.test(ent.name) && !fs.existsSync(srcPath)) {
      try {
        fs.unlinkSync(dstPath);
        removed += 1;
      } catch {}
    }
  }
  return removed;
}

function pruneStaleCodeFilesSync(sourceDir, targetDir) {
  let removed = 0;
  if (fs.existsSync(targetDir) && !isSymlinkPathSync(targetDir)) {
    for (const ent of fs.readdirSync(targetDir, { withFileTypes: true })) {
      if (!ent.isFile() || ent.isSymbolicLink()) continue;
      if (PRESERVED_TOP_NAMES.has(ent.name)) continue;
      if (!STALE_CODE_EXT_RE.test(ent.name)) continue;
      if (!fs.existsSync(path.join(sourceDir, ent.name))) {
        try {
          fs.unlinkSync(path.join(targetDir, ent.name));
          removed += 1;
        } catch {}
      }
    }
  }
  for (const sub of PRUNE_CODE_DIRS) {
    removed += pruneStaleCodeTreeSync(path.join(sourceDir, sub), path.join(targetDir, sub));
  }
  return removed;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath, data) {
  const resolved = path.resolve(filePath);
  if (isSymlinkPathSync(path.dirname(resolved)) || isSymlinkPathSync(resolved)) {
    throw new Error(`Refusing symlink path: ${resolved}`);
  }
  writeFileAtomicNoSymlinkSync(resolved, JSON.stringify(data, null, 2) + '\n', {
    mkdir: true,
    mode: 0o600,
    fsync: false,
    checkExistingRegular: false,
  });
}

function seedPluginConfigIfNeeded(targetDir, hostConfigDir) {
  const targetCfgPath = path.join(targetDir, 'config.json');
  if (fs.existsSync(targetCfgPath)) {
    return { created: false, path: targetCfgPath };
  }
  const overrides = {};
  const legacyCfg = readJsonSafe(path.join(hostConfigDir, 'agy-thought-translator.json'));
  if (legacyCfg && typeof legacyCfg === 'object') {
    if (['off', 'machine', 'ai'].includes(legacyCfg.thoughtTranslate)) {
      overrides.thoughtTranslate = legacyCfg.thoughtTranslate;
    }
    if (['preload', 'expand'].includes(legacyCfg.thoughtTrigger)) {
      overrides.thoughtTrigger = legacyCfg.thoughtTrigger;
    }
    if (['bilingual', 'immersive'].includes(legacyCfg.thoughtView)) {
      overrides.thoughtView = legacyCfg.thoughtView;
    }
    if (typeof legacyCfg.showWeather === 'boolean') {
      overrides.showWeather = legacyCfg.showWeather;
    }
  }
  const initialCfg = schema.createFreshInstallConfig(overrides);
  writeJsonAtomic(targetCfgPath, initialCfg);
  return { created: true, path: targetCfgPath, config: initialCfg };
}

function updateHostConfig(hostConfigPath) {
  const raw = readJsonSafe(hostConfigPath);
  const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
  const plugins = cfg.plugins && typeof cfg.plugins === 'object' && !Array.isArray(cfg.plugins) ? { ...cfg.plugins } : {};

  let removedStaleHakimi = false;
  if (Object.prototype.hasOwnProperty.call(plugins, 'hakimi-pet')) {
    delete plugins['hakimi-pet'];
    removedStaleHakimi = true;
  }

  let removedLegacyGeminiNeko = false;
  if (Object.prototype.hasOwnProperty.call(plugins, 'gemini-neko-cockpit')) {
    delete plugins['gemini-neko-cockpit'];
    removedLegacyGeminiNeko = true;
  }

  const prevEntry = plugins[PLUGIN_ID] && typeof plugins[PLUGIN_ID] === 'object' ? { ...plugins[PLUGIN_ID] } : {};
  plugins[PLUGIN_ID] = { ...prevEntry, enabled: true };
  cfg.plugins = plugins;

  writeJsonAtomic(hostConfigPath, cfg);
  return {
    hostConfigPath,
    enabledPlugin: PLUGIN_ID,
    removedStaleHakimi,
    removedLegacyGeminiNeko,
    preservedAgyThoughtTranslator: plugins['agy-thought-translator']?.enabled ?? null,
    preservedHagemiPet: plugins['hagemi-pet-agy']?.enabled ?? null,
  };
}

function copyNodeModulesSync(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name.startsWith('.tmp.')) continue;
    if (ent.isSymbolicLink()) continue;
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      count += copyNodeModulesSync(srcPath, dstPath);
    } else if (ent.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
      count += 1;
    }
  }
  return count;
}

function syncSidecarNodeModules(sourceDir, targetDir) {
  const sidecarsSrc = path.join(sourceDir, 'sidecars');
  if (!fs.existsSync(sidecarsSrc)) return 0;
  let copied = 0;
  for (const ent of fs.readdirSync(sidecarsSrc, { withFileTypes: true })) {
    if (!ent.isDirectory() || ent.isSymbolicLink()) continue;
    const pkgPath = path.join(sidecarsSrc, ent.name, 'package.json');
    const nmSrc = path.join(sidecarsSrc, ent.name, 'node_modules');
    if (!fs.existsSync(pkgPath) || !fs.existsSync(nmSrc)) continue;
    const nmDst = path.join(targetDir, 'sidecars', ent.name, 'node_modules');
    copied += copyNodeModulesSync(nmSrc, nmDst);
  }
  return copied;
}

function installPlugin(opts = {}) {
  const sourceDir = path.resolve(opts.sourceDir || ROOT_DIR);
  const hostConfigDir = path.resolve(opts.hostConfigDir || getDefaultHostConfigDir());
  const targetDir = path.resolve(opts.targetDir || getDefaultTargetDir(hostConfigDir));
  const hostConfigPath = path.resolve(opts.hostConfigPath || path.join(hostConfigDir, 'config.json'));

  if (isSymlinkPathSync(targetDir)) {
    throw new Error(`Refusing symlink target directory: ${targetDir}`);
  }
  fs.mkdirSync(targetDir, { recursive: true });

  let copiedFiles = 0;
  for (const ent of fs.readdirSync(sourceDir, { withFileTypes: true })) {
    if (!ent.isFile() || ent.isSymbolicLink()) continue;
    if (PRESERVED_TOP_NAMES.has(ent.name)) continue;
    if (/\.(?:log|tmp)$/i.test(ent.name)) continue;
    fs.copyFileSync(path.join(sourceDir, ent.name), path.join(targetDir, ent.name));
    copiedFiles += 1;
  }

  for (const sub of COPY_DIRS) {
    copiedFiles += copyTreeSync(path.join(sourceDir, sub), path.join(targetDir, sub));
  }

  const syncedSidecarDeps = opts.skipSidecarDeps ? 0 : syncSidecarNodeModules(sourceDir, targetDir);
  copiedFiles += syncedSidecarDeps;

  const removedStaleFiles = pruneStaleCodeFilesSync(sourceDir, targetDir);

  const splashSrc = path.join(sourceDir, 'splash-launcher');
  if (fs.existsSync(splashSrc)) {
    copiedFiles += copyTreeSync(splashSrc, path.join(targetDir, 'splash-launcher'), {
      preserveFiles: new Set(['config.json']),
      skipFiles: new Set(['selftest_oss_result.txt', 'splash_audio.wav']),
    });
  }

  const toolsSrc = path.join(sourceDir, 'tools', 'install-plugin.cjs');
  if (fs.existsSync(toolsSrc)) {
    fs.mkdirSync(path.join(targetDir, 'tools'), { recursive: true });
    fs.copyFileSync(toolsSrc, path.join(targetDir, 'tools', 'install-plugin.cjs'));
    copiedFiles += 1;
  }

  const pluginCfg = seedPluginConfigIfNeeded(targetDir, hostConfigDir);
  const hostRes = updateHostConfig(hostConfigPath);

  return {
    ok: true,
    pluginId: PLUGIN_ID,
    sourceDir,
    targetDir,
    copiedFiles,
    syncedSidecarDeps,
    workspaceSidebarInstalled: fs.existsSync(path.join(targetDir, 'sidecars', 'workspace_sidebar', 'sidecar.json')),
    removedStaleFiles,
    pluginCfgCreated: pluginCfg.created,
    ...hostRes,
  };
}

function uninstallPlugin(opts = {}) {
  const hostConfigDir = path.resolve(opts.hostConfigDir || getDefaultHostConfigDir());
  const targetDir = path.resolve(opts.targetDir || getDefaultTargetDir(hostConfigDir));
  const hostConfigPath = path.resolve(opts.hostConfigPath || path.join(hostConfigDir, 'config.json'));

  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  const raw = readJsonSafe(hostConfigPath);
  if (raw && typeof raw === 'object' && raw.plugins && Object.prototype.hasOwnProperty.call(raw.plugins, PLUGIN_ID)) {
    delete raw.plugins[PLUGIN_ID];
    writeJsonAtomic(hostConfigPath, raw);
  }
  return { ok: true, uninstalled: PLUGIN_ID, targetDir, hostConfigPath };
}

function getInstallStatus(opts = {}) {
  const hostConfigDir = path.resolve(opts.hostConfigDir || getDefaultHostConfigDir());
  const targetDir = path.resolve(opts.targetDir || getDefaultTargetDir(hostConfigDir));
  const hostConfigPath = path.resolve(opts.hostConfigPath || path.join(hostConfigDir, 'config.json'));
  const hostCfg = readJsonSafe(hostConfigPath);
  const pluginManifest = readJsonSafe(path.join(targetDir, 'plugin.json'));
  const pluginConfig = readJsonSafe(path.join(targetDir, 'config.json'));

  return {
    installed: Boolean(pluginManifest && pluginManifest.name === PLUGIN_ID),
    version: pluginManifest?.version || null,
    targetDir,
    hostConfigPath,
    enabledInHost: Boolean(hostCfg?.plugins?.[PLUGIN_ID]?.enabled === true),
    staleHakimiPresent: Boolean(hostCfg?.plugins && Object.prototype.hasOwnProperty.call(hostCfg.plugins, 'hakimi-pet')),
    pluginConfigPresent: Boolean(pluginConfig),
  };
}

function parseCliArgs(argv) {
  const args = argv.slice(2);
  let mode = 'install';
  let targetDir = null;
  let hostConfigDir = null;
  let hostConfigPath = null;
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--status') mode = 'status';
    else if (a === '--uninstall') mode = 'uninstall';
    else if (a === '--install') mode = 'install';
    else if (a === '--target' && args[i + 1]) targetDir = args[++i];
    else if (a === '--host-config-dir' && args[i + 1]) hostConfigDir = args[++i];
    else if (a === '--host-config' && args[i + 1]) hostConfigPath = args[++i];
  }
  return { mode, targetDir, hostConfigDir, hostConfigPath };
}

if (require.main === module) {
  const cli = parseCliArgs(process.argv);
  const opts = {
    ...(cli.targetDir ? { targetDir: cli.targetDir } : {}),
    ...(cli.hostConfigDir ? { hostConfigDir: cli.hostConfigDir } : {}),
    ...(cli.hostConfigPath ? { hostConfigPath: cli.hostConfigPath } : {}),
  };
  let out;
  if (cli.mode === 'status') out = getInstallStatus(opts);
  else if (cli.mode === 'uninstall') out = uninstallPlugin(opts);
  else out = installPlugin(opts);
  console.log(JSON.stringify(out, null, 2));
}

module.exports = {
  PLUGIN_ID,
  installPlugin,
  uninstallPlugin,
  getInstallStatus,
  seedPluginConfigIfNeeded,
  updateHostConfig,
};
