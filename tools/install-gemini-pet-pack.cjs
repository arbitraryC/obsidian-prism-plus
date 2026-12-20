'use strict';

/**
 * Gemini 娘桌宠 v4.0 全量 106 款 720p 透明动画包安装器 (tools/install-gemini-pet-pack.cjs)
 *
 * - 从官方 Release 下载 gemini-pet-v4-106-hd-pack.zip (~356 MB) 或读取本地 --zip 压缩包
 * - 严格白名单解压 webm/<id>.webm 与 sprites/idle.png 至运行时素材目录（默认 ~/.gemini/config/plugins/obsidian-prism-plus/assets/gemini-pet）
 * - 零路径穿越，解压后自动清理临时下载文件
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const DEFAULT_RELEASE_URL =
  'https://github.com/Chenxuan-Xie/antigravity-enhancement-suite/releases/download/pet-pack-v4.0/gemini-pet-v4-106-hd-pack.zip';
const MIN_ARCHIVE_BYTES = 100 * 1024 * 1024;
const DEFAULT_PROXY = 'http://127.0.0.1:7897';

function getDefaultTargetDir() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'obsidian-prism-plus', 'assets', 'gemini-pet');
}

function parseArgs(argv) {
  const opts = {
    targetDir: getDefaultTargetDir(),
    zipPath: '',
    url: DEFAULT_RELEASE_URL,
    proxy: process.env.HTTPS_PROXY || process.env.HTTP_PROXY || DEFAULT_PROXY,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) {
      opts.targetDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (a === '--zip' && argv[i + 1]) {
      opts.zipPath = path.resolve(argv[i + 1]);
      i += 1;
    } else if (a === '--url' && argv[i + 1]) {
      opts.url = String(argv[i + 1]).trim();
      i += 1;
    } else if (a === '--proxy' && argv[i + 1]) {
      opts.proxy = String(argv[i + 1]).trim();
      i += 1;
    } else if (a === '--no-proxy') {
      opts.proxy = '';
    }
  }
  return opts;
}

function downloadArchive(url, destFile, proxy) {
  const attempts = [];
  if (proxy) {
    attempts.push(['-fSL', '-x', proxy, '-H', 'User-Agent: agy', url, '-o', destFile]);
  }
  attempts.push(['-fSL', '-H', 'User-Agent: agy', url, '-o', destFile]);

  let lastErr = '';
  for (const args of attempts) {
    try { fs.rmSync(destFile, { force: true }); } catch {}
    const res = spawnSync('curl.exe', args, { stdio: ['ignore', 'inherit', 'inherit'], timeout: 20 * 60 * 1000 });
    if (res.status === 0 && fs.existsSync(destFile)) {
      const size = fs.statSync(destFile).size;
      if (size >= MIN_ARCHIVE_BYTES) {
        return size;
      }
      lastErr = `downloaded archive too small: ${size} bytes (expected >= ${MIN_ARCHIVE_BYTES})`;
    } else {
      lastErr = `curl.exe exited with status ${res.status ?? 'null'}${res.error ? `: ${res.error.message}` : ''}`;
    }
  }
  throw new Error(`Failed to download 106-animation pack from ${url}: ${lastErr}`);
}

function extractWhitelistZip(archivePath, targetDir) {
  const webmDir = path.join(targetDir, 'webm');
  const spritesDir = path.join(targetDir, 'sprites');
  fs.mkdirSync(webmDir, { recursive: true });
  fs.mkdirSync(spritesDir, { recursive: true });

  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = $env:OPP_PET_ZIP
$webmDir = $env:OPP_PET_WEBM_DIR
$spritesDir = $env:OPP_PET_SPRITES_DIR
$extractedWebm = 0
$extractedSprite = 0
$zip = [System.IO.Compression.ZipFile]::OpenRead($archive)
try {
  foreach ($entry in $zip.Entries) {
    $norm = ($entry.FullName -replace '\\\\', '/').TrimStart('/')
    if (-not $norm -or $norm.EndsWith('/')) { continue }
    if ($norm -match '^(?:assets/)?webm/([a-z0-9_]{1,40}\\.webm)$') {
      $dest = Join-Path $webmDir $Matches[1]
      [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
      $extractedWebm++
    } elseif ($norm -match '^(?:assets/)?sprites/(idle\\.png)$') {
      $dest = Join-Path $spritesDir $Matches[1]
      [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $dest, $true)
      $extractedSprite++
    }
  }
} finally {
  $zip.Dispose()
}
Write-Output ("RESULT_JSON=" + (@{ extractedWebm = $extractedWebm; extractedSprite = $extractedSprite } | ConvertTo-Json -Compress))
`;

  const res = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
    env: {
      ...process.env,
      OPP_PET_ZIP: archivePath,
      OPP_PET_WEBM_DIR: webmDir,
      OPP_PET_SPRITES_DIR: spritesDir,
    },
    encoding: 'utf8',
    timeout: 5 * 60 * 1000,
  });

  if (res.status !== 0) {
    throw new Error(`Zip extraction failed (status ${res.status}): ${(res.stderr || res.stdout || '').trim()}`);
  }
  const match = String(res.stdout || '').match(/RESULT_JSON=(\{[^\r\n]+\})/);
  if (!match) {
    throw new Error(`Unexpected extractor output: ${String(res.stdout || '').trim()}`);
  }
  const parsed = JSON.parse(match[1]);
  const totalWebm = fs.readdirSync(webmDir).filter((f) => /^[a-z0-9_]{1,40}\.webm$/i.test(f)).length;
  return {
    extractedWebm: Number(parsed.extractedWebm || 0),
    extractedSprite: Number(parsed.extractedSprite || 0),
    totalWebm,
  };
}

function installGeminiPetPack(opts = {}) {
  const targetDir = path.resolve(opts.targetDir || getDefaultTargetDir());
  const url = String(opts.url || DEFAULT_RELEASE_URL).trim();
  const proxy = opts.proxy !== undefined ? String(opts.proxy || '').trim() : (process.env.HTTPS_PROXY || process.env.HTTP_PROXY || DEFAULT_PROXY);
  let archivePath = opts.zipPath ? path.resolve(opts.zipPath) : '';
  let tempZip = '';

  try {
    if (archivePath) {
      if (!fs.existsSync(archivePath)) {
        throw new Error(`Archive not found: ${archivePath}`);
      }
      const size = fs.statSync(archivePath).size;
      if (size < MIN_ARCHIVE_BYTES) {
        throw new Error(`Archive too small: ${size} bytes (expected >= ${MIN_ARCHIVE_BYTES})`);
      }
    } else {
      tempZip = path.join(os.tmpdir(), `gemini-pet-v4-106-hd-pack-${process.pid}-${Date.now()}.zip`);
      downloadArchive(url, tempZip, proxy);
      archivePath = tempZip;
    }

    const stats = extractWhitelistZip(archivePath, targetDir);
    return { ok: true, targetDir, ...stats };
  } finally {
    if (tempZip) {
      try { fs.rmSync(tempZip, { force: true }); } catch {}
    }
  }
}

if (require.main === module) {
  try {
    const opts = parseArgs(process.argv);
    const result = installGeminiPetPack(opts);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`[install-gemini-pet-pack] ${err && err.message ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_RELEASE_URL,
  getDefaultTargetDir,
  installGeminiPetPack,
};
