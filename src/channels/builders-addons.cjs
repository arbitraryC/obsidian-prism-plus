// 扩展功能独立通道构建器：通道 5（思维链转译）、通道 17（侧边栏项目三级分区目录）
'use strict';

const fs = require('fs');
const path = require('path');
const {
  getFileSig,
  sha256Text,
  computeHash,
  serializeJsonForEval,
} = require('../utils/fs-safe.cjs');
const { VALIDATORS, PARTITIONS_BINDING, reconcileConfigAliases } = require('../config/schema.cjs');
const { resolveBundleCachePathOption } = require('../compiler/cache-validate.cjs');
const { minifySingleSource } = require('../compiler/js-string-pool.cjs');
const { CHANNEL_MAIN_FRAME_HOST_GUARD } = require('./host-guard.cjs');
const { tagChannelExpressionHash } = require('./channel-spec.cjs');

function createAddonChannelBuilders({ rootDir, readConfig, readProjectPartitionsData = null, bundleCache }) {
  function shouldEnableThought(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (cfg.features && cfg.features.ai === false) return false;
    const raw = typeof cfg.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : '';
    if (!raw || raw === 'off' || raw === 'false' || raw === '0' || raw === 'none') {
      return false;
    }
    return VALIDATORS.thoughtTranslate.includes(raw) || raw === 'on' || raw === 'auto';
  }

  function readCompiledThoughtAssets(opts = null) {
    const verbsPath = path.join(rootDir, 'vendor', 'thought-translator', 'tool-step-verbs.js');
    const clientPath = path.join(rootDir, 'vendor', 'thought-translator', 'thought-client.js');
    if (!fs.existsSync(clientPath)) {
      return { sig: '', minCode: '', codeHash: '' };
    }
    const hasVerbs = fs.existsSync(verbsPath);
    const sig = `${hasVerbs ? getFileSig(verbsPath) : '0'}|${getFileSig(clientPath)}`;
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('thought');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) {
      return curMem;
    }
    const fileEntries = [];
    if (hasVerbs) fileEntries.push({ rel: 'vendor/thought-translator/tool-step-verbs.js', fullPath: verbsPath });
    fileEntries.push({ rel: 'vendor/thought-translator/thought-client.js', fullPath: clientPath });
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'thought',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const minClientParts = [];
        if (hasVerbs) minClientParts.push(minifySingleSource(fs.readFileSync(verbsPath, 'utf8'), { allowMemberProps: false }));
        minClientParts.push(minifySingleSource(fs.readFileSync(clientPath, 'utf8'), { allowMemberProps: false }));
        const minCode = minClientParts.join(';\n');
        const codeHash = computeHash(minCode);
        return { minCode, codeHash };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minCode: assets.minCode,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minCode}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({
        minCode: entry.minCode,
        codeHash: entry.codeHash,
      }),
    });
  }

  // 第五通道独立注入（思维链实时转译；设置面板 UI 由常驻 Ch25 统一承载）：默认 off 态 0 B Fail-Closed，支持零刷新热插拔与无损卸载
  function buildThoughtExpression(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    if (!shouldEnableThought(cfg)) {
      return '';
    }
    const { minCode, codeHash } = readCompiledThoughtAssets(opts);
    if (!minCode) {
      return '';
    }
    const rawMode = String(cfg.thoughtTranslate || '').trim().toLowerCase();
    const normalizedBootMode = rawMode === 'machine' ? 'machine' : 'ai';
    const bootCfg = {
      ...cfg,
      thoughtTranslate: normalizedBootMode,
    };
    const bootCfgJson = serializeJsonForEval(bootCfg);
    const hashJson = serializeJsonForEval(codeHash);

    return tagChannelExpressionHash(`(() => {
  try {
${CHANNEL_MAIN_FRAME_HOST_GUARD}

    const getSettingsSec = () => {
      try {
        return document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec') || null;
      } catch {
        return null;
      }
    };
    const cleanupThought = () => {
      try { window.__agPrismThought?.destroy?.(); } catch {}
      try {
        document.querySelectorAll?.('[data-testid="prism-thought-ai-config"], [data-testid="prism-thought-general-config"]')?.forEach?.((el) => {
          if (!el.closest?.('#opp-settings-backdrop')) el.remove();
        });
      } catch {}
      try { delete window.__agPrismThought; } catch {}
      try { delete globalThis.__agPrismThought; } catch {}
      try { delete window.__agPrismToolStepVerbs; } catch {}
      try { delete globalThis.__agPrismToolStepVerbs; } catch {}
      try {
        const sec = getSettingsSec();
        if (sec) {
          sec.__prismThoughtUiHandle = null;
          sec.__prismMountThoughtUi?.();
        }
      } catch {}
    };
    const getLiveCfg = () => {
      try {
        const st = window.__agPrism?.getState?.();
        return st && st.cfg && typeof st.cfg === 'object' ? st.cfg : null;
      } catch {
        return null;
      }
    };

    const bootCfg = ${bootCfgJson};
    const initialLiveCfg = getLiveCfg();
    if (initialLiveCfg && initialLiveCfg.thoughtTranslate === 'off') {
      cleanupThought();
      return { ok: true, status: 'off', skippedByLiveCfg: true };
    }

    const targetHash = ${hashJson};
    const mountOrReuse = () => {
      if (needDomMarkerOnReady && !hasDomMarker() && (isPlainHttpLocalhost || !/\\bantigravity\\b/i.test(String(document.title || '')))) {
        return { ok: false, status: 'skipped-non-host' };
      }
      const liveCfg = getLiveCfg();
      if (liveCfg && liveCfg.thoughtTranslate === 'off') {
        cleanupThought();
        return { ok: true, status: 'off', skippedByLiveCfg: true };
      }
      const effectiveCfg = liveCfg || bootCfg;
      const existingThought = window.__agPrismThought;
      if (existingThought && existingThought.__prismCodeHash === targetHash) {
        try { existingThought.sync?.(effectiveCfg); } catch {}
        try { window.__agPrism?.syncAbsorbed?.(); } catch {}
        try { getSettingsSec()?.__prismMountThoughtUi?.(); } catch {}
        return { ok: true, reused: true, codeHash: targetHash };
      }

      cleanupThought();
      ;${minCode};

      const mountedThought = window.__agPrismThought || globalThis.__agPrismThought;
      if (mountedThought && typeof mountedThought === 'object') {
        mountedThought.__prismCodeHash = targetHash;
        try { window.__agPrismThought = mountedThought; } catch {}
        try { globalThis.__agPrismThought = mountedThought; } catch {}
      }
      try { mountedThought?.sync?.(effectiveCfg); } catch {}
      try { window.__agPrism?.syncAbsorbed?.(); } catch {}
      try { getSettingsSec()?.__prismMountThoughtUi?.(); } catch {}
      return { ok: true, status: 'mounted', codeHash: targetHash };
    };

    if ((needDomMarkerOnReady || !document.documentElement) && typeof document.addEventListener === 'function') {
      document.addEventListener('DOMContentLoaded', () => { try { mountOrReuse(); } catch {} }, { once: true });
      return { ok: true, status: 'deferred', codeHash: targetHash };
    }
    return mountOrReuse();
  } catch (err) {
    return { ok: false, status: 'error', channel: 'thought', error: String(err && err.message || err).slice(0, 300), stack: String(err && err.stack || '').slice(0, 600) };
  }
  })()`, codeHash);
  }

  function shouldEnableProjectPartitions(config = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    return cfg.sidebarFolderGroups !== false || cfg.projectPartitions === 'on' || cfg.projectPartitions === true;
  }

  function readCompiledProjectPartitionsAssets(opts = null) {
    const rels = [
      'vendor/project-partitions/partitions-ui.js',
      'vendor/project-partitions/partitions-host.js',
      'vendor/project-partitions/partitions-client.js',
    ];
    const absPaths = rels.map((rel) => path.join(rootDir, ...rel.split('/')));
    if (absPaths.some((p) => !fs.existsSync(p))) return { sig: '', minRuntime: '', codeHash: '' };
    const sig = absPaths.map((p) => getFileSig(p)).join('|');
    const cachePath = resolveBundleCachePathOption(opts);
    const curMem = bundleCache.getChannelMemCache('projectPartitions');
    if (!cachePath && curMem && curMem.sig === sig && curMem.codeHash) return curMem;
    const fileEntries = rels.map((rel, i) => ({ rel, fullPath: absPaths[i] }));
    return bundleCache.resolveChannelAssetsWithDiskCache({
      channelName: 'projectPartitions',
      sig,
      fileEntries,
      opts,
      compileFn: () => {
        const rawBody = absPaths.map((p) => fs.readFileSync(p, 'utf8')).join(';\n');
        const minBody = minifySingleSource(rawBody, { allowMemberProps: false });
        const wTpl = `(() => {try{${CHANNEL_MAIN_FRAME_HOST_GUARD}
const D=document,W=window,T=(f)=>{try{return f();}catch{}},gP=(k)=>W[k]||globalThis[k],P='__agPrismProjectPartitions',PK=P+'Pending';
const clr=()=>{T(()=>gP(PK)?.());T(()=>gP(P)?.destroy?.());T(()=>D.documentElement?.removeAttribute?.('data-ag-prism-project-partitions'));for(const id of['ag-prism-project-partitions-css','ag-prism-part-hide-css'])T(()=>D.getElementById?.(id)?.remove?.());for(const s of['','Factory','Ui','Host','Pending']){const k=P+s;T(()=>{delete W[k];});T(()=>{delete globalThis[k];});}};
const bootCfg=__BC__,th=__TH__,bp=__BP__,bpe=__BPE__,pb=__PB__;
const mnt=()=>{if(needDomMarkerOnReady&&!hasDomMarker()&&(isPlainHttpLocalhost||!/\\bantigravity\\b/i.test(String(D.title||''))))return{ok:false,status:'skipped-non-host'};const bx={liveCfg:null};T(()=>{const st=gP('__agPrism')?.getState?.()||gP('__agClaudeStyle')?.getState?.();if(st&&st.cfg&&typeof st.cfg==='object')bx.liveCfg=st.cfg;});if(bx.liveCfg&&bx.liveCfg.sidebarFolderGroups===false&&bx.liveCfg.projectPartitions!=='on'&&bx.liveCfg.projectPartitions!=='true'&&bx.liveCfg.projectPartitions!==true){clr();return{ok:true,status:'off',skippedByLiveCfg:true};}const ec=bx.liveCfg||bootCfg,ex=gP(P);if(ex&&ex.__prismCodeHash===th&&ex.getStatus?.()?.status!=='destroyed'){T(()=>ex.sync?.(ec));return{ok:true,reused:true,codeHash:th};}clr();
__RAW_BODY__;
const fa=gP(P+'Factory');let md=null;if(fa&&typeof fa.mountProjectPartitions==='function')md=fa.mountProjectPartitions({root:W,doc:D,config:ec,initialState:bp,hasPersistedState:bpe,persistBinding:pb});if(md&&typeof md==='object'){md.__prismCodeHash=th;T(()=>{W[P]=md;});T(()=>{globalThis[P]=md;});}return{ok:true,status:'mounted',codeHash:th};};
if((needDomMarkerOnReady||!D.documentElement)&&typeof D.addEventListener==='function'){let cn=false;const onR=()=>{T(()=>{delete W[PK];delete globalThis[PK];});if(!cn)T(mnt);};const cap=()=>{cn=true;T(()=>D.removeEventListener('DOMContentLoaded',onR));T(()=>{delete W[PK];delete globalThis[PK];});};T(()=>{W[PK]=cap;globalThis[PK]=cap;});D.addEventListener('DOMContentLoaded',onR,{once:true});return{ok:true,status:'deferred',codeHash:th};}return mnt();}catch(err){return __ERR_BND__(err);}})()`;
        const minWrap = minifySingleSource(wTpl, { allowMemberProps: false })
          .replace(/liveCfg\.projectPartitions!==void 0/g, 'liveCfg.projectPartitions!==undefined')
          .replace(/__ERR_BND__\(([^)]+)\)/, (_, v) => `{ ok: false, status: 'error', channel: 'projectPartitions', error: String(${v} && ${v}.message || ${v}).slice(0, 300), stack: String(${v} && ${v}.stack || '').slice(0, 600) }`);
        const minRuntime = minWrap.replace('__RAW_BODY__', () => minBody);
        return { minRuntime, codeHash: computeHash(minRuntime) };
      },
      toCacheEntry: (assets, sourceHash) => ({
        sourceHash,
        codeHash: assets.codeHash,
        minRuntime: assets.minRuntime,
        payloadSha256: sha256Text(`${assets.codeHash}\0${assets.minRuntime}`),
        updatedAt: Date.now(),
      }),
      fromCacheEntry: (entry) => ({ minRuntime: entry.minRuntime, codeHash: entry.codeHash }),
    });
  }

  // 第十七通道独立注入（侧边栏项目三级分区目录）：默认 off 态 0 B，零 Ch1 负担，支持热插拔与无损卸载
  function buildProjectPartitionsExpression(config = null, opts = null) {
    let resolvedCfg = config;
    let resolvedOpts = opts;
    if (
      !resolvedOpts &&
      config &&
      typeof config === 'object' &&
      ('cachePath' in config || 'noDiskCache' in config || 'deferCacheWrite' in config) &&
      !('projectPartitions' in config) &&
      !('sidebarFolderGroups' in config)
    ) {
      resolvedOpts = config;
      resolvedCfg = null;
    }
    const cfg = resolvedCfg && typeof resolvedCfg === 'object' ? reconcileConfigAliases(resolvedCfg) : readConfig();
    if (!shouldEnableProjectPartitions(cfg)) return '';
    const { minRuntime, codeHash } = readCompiledProjectPartitionsAssets(resolvedOpts);
    if (!minRuntime || !codeHash) return '';

    const bootCfgJson = serializeJsonForEval({
      projectPartitions: cfg.projectPartitions,
      sidebarFolderGroups: cfg.sidebarFolderGroups !== false,
      language: cfg.language || cfg.lang || 'auto',
    });
    const hashJson = serializeJsonForEval(codeHash);
    const persisted = typeof readProjectPartitionsData === 'function' ? readProjectPartitionsData() : { exists: false, data: null };
    const bootPartitionsJson = serializeJsonForEval(persisted && persisted.exists ? persisted.data : null);
    const bootPartitionsExists = Boolean(persisted && persisted.exists);
    const persistBindingJson = serializeJsonForEval(PARTITIONS_BINDING);

    return tagChannelExpressionHash(
      minRuntime
        .replace('__BC__', () => bootCfgJson)
        .replace('__TH__', () => hashJson)
        .replace('__BP__', () => bootPartitionsJson)
        .replace('__BPE__', () => (bootPartitionsExists ? 'true' : 'false'))
        .replace('__PB__', () => persistBindingJson),
      codeHash
    );
  }

  return {
    shouldEnableThought,
    buildThoughtExpression,
    shouldEnableProjectPartitions,
    buildProjectPartitionsExpression,
  };
}

module.exports = {
  createAddonChannelBuilders,
};
