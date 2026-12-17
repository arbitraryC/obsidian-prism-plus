// Obsidian Prism Plus — Docked Hakimi Pet WebP Asset Loader (Strictly Allowlisted, Base64 Data-URI Cached)
import fs from 'node:fs';
import path from 'node:path';

export const HAKIMI_OUTFITS = Object.freeze(['dynamic', 'kanagawa', 'claude', 'everforest']);
export const HAKIMI_POSES_BY_OUTFIT = Object.freeze({
  dynamic: Object.freeze(['idle', 'think', 'type', 'done']),
  kanagawa: Object.freeze(['muse-idle', 'muse-write1', 'muse-write2', 'muse-laptop1', 'muse-laptop2', 'muse-done', 'muse-sleepy']),
  claude: Object.freeze(['muse-idle', 'muse-write1', 'muse-write2', 'muse-laptop1', 'muse-laptop2', 'muse-done', 'muse-sleepy']),
  everforest: Object.freeze(['muse-idle', 'muse-write1', 'muse-write2', 'muse-laptop1', 'muse-laptop2', 'muse-done', 'muse-sleepy']),
});

export function normalizeOutfit(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return HAKIMI_OUTFITS.includes(s) ? s : 'dynamic';
}

export function isAllowedPose(outfit, pose) {
  const allowed = HAKIMI_POSES_BY_OUTFIT[outfit];
  return Boolean(Array.isArray(allowed) && typeof pose === 'string' && allowed.includes(pose));
}

export class HakimiAssetStore {
  constructor(rootDir = '') {
    this._rootDir = rootDir ? path.resolve(rootDir) : '';
    this._cache = new Map();
  }

  setRootDir(dir) {
    const next = dir ? path.resolve(dir) : '';
    if (next !== this._rootDir) {
      this._rootDir = next;
      this._cache.clear();
    }
  }

  getAsset(outfitInput, poseInput) {
    const outfit = normalizeOutfit(outfitInput);
    const pose = typeof poseInput === 'string' ? poseInput.trim() : '';
    if (!isAllowedPose(outfit, pose)) {
      return { ok: false, error: 'invalid_pose', outfit, pose };
    }
    if (!this._rootDir) {
      return { ok: false, error: 'missing_root_dir', outfit, pose };
    }
    const cacheKey = `${outfit}/${pose}`;
    if (this._cache.has(cacheKey)) {
      return { ok: true, outfit, pose, dataUri: this._cache.get(cacheKey) };
    }
    const filePath = path.join(this._rootDir, 'assets', 'hakimi', outfit, `${pose}.webp`);
    try {
      const st = fs.lstatSync(filePath);
      if (st.isSymbolicLink() || !st.isFile() || st.size > 4 * 1024 * 1024) {
        return { ok: false, error: 'invalid_asset_file', outfit, pose };
      }
      const b64 = fs.readFileSync(filePath).toString('base64');
      const dataUri = `data:image/webp;base64,${b64}`;
      this._cache.set(cacheKey, dataUri);
      return { ok: true, outfit, pose, dataUri };
    } catch (err) {
      return { ok: false, error: err?.code === 'ENOENT' ? 'not_found' : 'read_failed', outfit, pose };
    }
  }

  getOutfitBundle(outfitInput) {
    const outfit = normalizeOutfit(outfitInput);
    const poses = HAKIMI_POSES_BY_OUTFIT[outfit] || [];
    const assets = {};
    let loaded = 0;
    for (const pose of poses) {
      const res = this.getAsset(outfit, pose);
      if (res.ok && res.dataUri) {
        assets[pose] = res.dataUri;
        loaded += 1;
      }
    }
    if (loaded === 0) {
      return { ok: false, outfit, error: 'outfit_assets_unavailable', assets: {} };
    }
    return { ok: true, outfit, assets };
  }
}
