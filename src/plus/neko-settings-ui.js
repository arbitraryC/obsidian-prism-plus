// Obsidian Prism Plus — Neko Pet Standalone Settings Tab UI (5th Tab Module, Zero-innerHTML)
// Exposes window.__agPrismNekoSettingsUi = { render(container, ctx) }
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'opp-neko-settings-css';
  const MAX_FILE_BYTES = Math.floor(2.5 * 1024 * 1024);
  const FRAMES = [['idle', '待机主形象'], ['eat', '吃大米思考'], ['grin', '完成呲牙笑'], ['xd', '被戳一下 ><'], ['wait', '等待确认']];
  const SKINS = [['purple', '经典紫瞳', '紫曜双瞳 · 原版配色'], ['heterochromia', '粉金异瞳', '粉金异色瞳 · 限定配色']];
  const SOUNDS = [['boing', 'Q弹叮咚'], ['nya', '软萌喵呜'], ['duck', '小黄鸭'], ['custom', '自定义音频']];

  const UI_CSS = `
.opp-neko-set-root{display:flex;flex-direction:column;gap:12px}
.opp-neko-badge{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:2px 9px;border-radius:99px;background:rgba(167,139,250,.18);border:1px solid rgba(167,139,250,.36);color:#ddd6fe;font-variant-numeric:tabular-nums}
html[data-ag-cs-theme="light"] .opp-neko-badge{background:rgba(124,58,237,.11);border-color:rgba(124,58,237,.28);color:#6d28d9}
.opp-neko-skin-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
@media (max-width:560px){.opp-neko-skin-grid{grid-template-columns:1fr}}
.opp-neko-skin-card{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:11px;border:1px solid rgba(148,163,184,.2);background:rgba(15,23,42,.38);color:inherit;cursor:pointer;text-align:left;transition:border-color .16s,background .16s,box-shadow .16s}
html[data-ag-cs-theme="light"] .opp-neko-skin-card{background:rgba(255,255,255,.85);border-color:rgba(15,23,42,.12)}
.opp-neko-skin-card:hover{border-color:rgba(92,198,252,.55);background:rgba(56,189,248,.1)}
.opp-neko-skin-card[data-active="1"]{border-color:rgba(92,198,252,.72);background:linear-gradient(180deg,rgba(92,198,252,.18),rgba(49,134,255,.1));box-shadow:0 0 0 1px rgba(92,198,252,.28)}
html[data-ag-cs-theme="light"] .opp-neko-skin-card[data-active="1"]{border-color:#0284c7;background:rgba(2,132,199,.1)}
.opp-neko-skin-thumb{width:52px;height:52px;border-radius:9px;object-fit:contain;background:rgba(148,163,184,.1);flex-shrink:0;padding:2px}
.opp-neko-skin-meta{display:flex;flex-direction:column;gap:2px;min-width:0}
.opp-neko-skin-name{font-size:12.5px;font-weight:650}
.opp-neko-skin-sub{font-size:11px;opacity:.68}
.opp-neko-sliders{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}
@media (max-width:600px){.opp-neko-sliders{grid-template-columns:1fr}}
.opp-neko-slider-box{display:flex;flex-direction:column;gap:4px}
.opp-neko-slider-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px}
.opp-neko-slider-val{font-variant-numeric:tabular-nums;opacity:.85;font-size:11px;font-weight:600}
.opp-neko-actions{display:flex;align-items:center;flex-wrap:wrap;gap:7px}
.opp-neko-dlg-form{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.opp-neko-dlg-form .opp-input{flex:1;min-width:180px}
.opp-neko-dlg-list{display:flex;flex-direction:column;gap:5px;max-height:150px;overflow-y:auto}
.opp-neko-dlg-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 9px;border-radius:8px;background:rgba(148,163,184,.08);border:1px solid rgba(148,163,184,.14);font-size:11.5px}
.opp-neko-dlg-txt{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1}
.opp-neko-dlg-del{border:none;background:transparent;color:inherit;opacity:.65;cursor:pointer;font-size:14px;line-height:1;padding:0 4px;border-radius:5px}
.opp-neko-dlg-del:hover{opacity:1;color:#f87171;background:rgba(248,113,113,.14)}
.opp-neko-frames-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}
@media (max-width:640px){.opp-neko-frames-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.opp-neko-frame-card{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 6px;border-radius:10px;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.34)}
html[data-ag-cs-theme="light"] .opp-neko-frame-card{background:rgba(255,255,255,.82);border-color:rgba(15,23,42,.12)}
.opp-neko-frame-card[data-custom="1"]{border-color:rgba(167,139,250,.55)}
.opp-neko-frame-img{width:58px;height:58px;object-fit:contain;border-radius:8px;background:rgba(148,163,184,.1);padding:2px}
.opp-neko-frame-lbl{font-size:11px;font-weight:600;text-align:center}
.opp-neko-frame-btns{display:flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:center}
.opp-neko-note{font-size:11px;opacity:.7;line-height:1.4}
.opp-neko-file-hidden{display:none !important}
`;

  function readFileAsDataUri(win, file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('未选择文件'));
      if (typeof file.size === 'number' && file.size > MAX_FILE_BYTES) return reject(new Error('文件超过 2.5MB 上限'));
      const FR = (win && win.FileReader) || G.FileReader;
      if (typeof FR !== 'function') return reject(new Error('当前环境不支持文件读取'));
      const reader = new FR();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取文件失败'));
      reader.readAsDataURL(file);
    });
  }

  function render(container, ctx) {
    if (!container) return null;
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const doc = c.doc || container.ownerDocument || G.document;
    const win = c.win || (typeof window !== 'undefined' ? window : G);
    if (!doc) return null;

    if (!doc.getElementById(STYLE_ID)) {
      const st = doc.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-opp-owned', '1');
      st.textContent = UI_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }

    const callBridge = typeof c.callBridge === 'function'
      ? c.callBridge
      : (p) => {
          const br = (win && win.__agPrismPlusBridge) || G.__agPrismPlusBridge;
          return br && typeof br.call === 'function' ? br.call(p) : Promise.resolve({ ok: false, offline: true });
        };
    const patchSetting = typeof c.patchSetting === 'function' ? c.patchSetting : () => {};
    const getNekoPet = typeof c.getNekoPet === 'function'
      ? c.getNekoPet
      : () => (win && win.__agPrismNekoPet) || G.__agPrismNekoPet || null;
    const showToast = typeof c.showToast === 'function' ? c.showToast : () => {};

    const el = (tag, cls, text) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };
    const mkBtn = (cls, text, onClick, attrKey, attrVal) => {
      const b = el('button', cls, text);
      b.type = 'button';
      if (attrKey) b.setAttribute(attrKey, attrVal);
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };

    const state = {
      enabled: c.cfg ? c.cfg.nekoPetEnabled !== false : true,
      prefs: {
        enabled: true, skin: 'purple', size: 112, bubbleScale: 1, opacity: 1,
        soundEnabled: true, soundSet: 'boing', volume: 0.78,
        completionEasterEgg: true, completionSound: false, turnCostBubble: true,
        reviewAlertEnabled: true, reviewAlertSound: true, patCount: 0,
        customDialogues: [], customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' }, customAudioPath: '',
      },
      skins: { purple: {}, heterochromia: {} },
      activeFrames: {},
      sounds: {},
      disposed: false,
    };

    const liveState = getNekoPet()?.getState?.();
    if (liveState && liveState.prefs) state.prefs = { ...state.prefs, ...liveState.prefs };

    container.textContent = '';
    const rootEl = el('div', 'opp-neko-set-root');
    rootEl.setAttribute('data-opp-neko-settings', '1');
    container.appendChild(rootEl);

    const updaters = [];
    const refreshUi = () => {
      if (state.disposed) return;
      for (const fn of updaters) { try { fn(); } catch {} }
    };

    const applyPrefs = (patch, opts) => {
      const o = opts || {};
      state.prefs = {
        ...state.prefs,
        ...patch,
        ...(patch.customFrames ? { customFrames: { ...state.prefs.customFrames, ...patch.customFrames } } : {}),
      };
      refreshUi();
      try { getNekoPet()?.syncPrefs?.(state.prefs); } catch {}
      if (o.skipPersist) return Promise.resolve({ ok: true, prefs: state.prefs });
      return Promise.resolve(callBridge({ action: 'neko-save-prefs', patch })).then((res) => {
        if (!state.disposed && res && res.ok && res.prefs) {
          state.prefs = { ...state.prefs, ...res.prefs };
          refreshUi();
          try { getNekoPet()?.syncPrefs?.(state.prefs); } catch {}
          if (o.reloadAfter) { try { void getNekoPet()?.reloadBoot?.(); } catch {} }
        }
        return res;
      });
    };

    const mkSec = (id, title, rightNode) => {
      const sec = el('div', 'opp-sec');
      sec.setAttribute('data-neko-sec', id);
      const hdr = el('div', 'opp-row');
      hdr.appendChild(el('div', 'opp-sec-title', title));
      if (rightNode) hdr.appendChild(rightNode);
      sec.appendChild(hdr);
      rootEl.appendChild(sec);
      return sec;
    };

    const mkSegRow = (parent, title, desc, options, getVal, onPick, key) => {
      const row = el('div', 'opp-row');
      if (key) row.setAttribute('data-neko-row', key);
      const left = el('div');
      left.appendChild(el('div', 'opp-row-lbl', title));
      if (desc) left.appendChild(el('div', 'opp-row-desc', desc));
      const seg = el('div', 'opp-seg');
      const items = options.map(([val, label]) => {
        const b = mkBtn('opp-seg-btn', label, () => onPick(val), key ? 'data-neko-opt' : '', key ? `${key}:${String(val)}` : '');
        b.setAttribute('data-val', String(val));
        seg.appendChild(b);
        return { b, val };
      });
      updaters.push(() => {
        const cur = getVal();
        for (const it of items) it.b.setAttribute('data-active', it.val === cur ? '1' : '0');
      });
      row.appendChild(left);
      row.appendChild(seg);
      parent.appendChild(row);
    };

    const mkSlider = (parent, label, min, max, step, getVal, fmt, onLive, onCommit, key) => {
      const box = el('div', 'opp-neko-slider-box');
      const hdr = el('div', 'opp-neko-slider-hdr');
      hdr.appendChild(el('span', '', label));
      const valSpan = el('span', 'opp-neko-slider-val');
      hdr.appendChild(valSpan);
      const inp = el('input', 'opp-range');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      if (key) inp.setAttribute('data-neko-range', key);
      inp.addEventListener('input', () => { const v = Number(inp.value); valSpan.textContent = fmt(v); onLive(v); });
      inp.addEventListener('change', () => { const v = Number(inp.value); valSpan.textContent = fmt(v); onCommit(v); });
      updaters.push(() => { const v = getVal(); inp.value = String(v); valSpan.textContent = fmt(v); });
      box.appendChild(hdr);
      box.appendChild(inp);
      parent.appendChild(box);
    };

    // 1. 总控与外观
    const patBadge = el('span', 'opp-neko-badge');
    patBadge.setAttribute('data-neko-pat-badge', '1');
    updaters.push(() => { patBadge.textContent = `摸头 ${state.prefs.patCount || 0} 次`; });
    const sec1 = mkSec('general', '总控与外观', patBadge);

    mkSegRow(sec1, '启用猫娘挂件', '独立 Ch26 悬浮挂件，支持贴边拖拽、额度/语录气泡与审查确认提醒', [[true, '开启'], [false, '关闭']],
      () => state.enabled,
      (val) => {
        state.enabled = Boolean(val);
        patchSetting('nekoPetEnabled', state.enabled);
        void applyPrefs({ enabled: state.enabled });
        try { getNekoPet()?.sync?.({ nekoPetEnabled: state.enabled }); } catch {}
        showToast(state.enabled ? '已开启猫娘挂件' : '已隐藏猫娘挂件');
      }, 'enabled');

    const skinGrid = el('div', 'opp-neko-skin-grid');
    const skinCards = SKINS.map(([skinId, name, sub]) => {
      const card = mkBtn('opp-neko-skin-card', '', () => {
        const nextSkin = skinId === 'heterochromia' ? 'heterochromia' : 'purple';
        const cf = state.prefs.customFrames || {};
        for (const [fk] of FRAMES) {
          if (!cf[fk] && state.skins[nextSkin]?.[fk]) state.activeFrames[fk] = state.skins[nextSkin][fk];
        }
        void applyPrefs({ skin: nextSkin }, { reloadAfter: true });
      }, 'data-neko-skin', skinId);
      const thumb = el('img', 'opp-neko-skin-thumb');
      thumb.setAttribute('alt', name);
      const meta = el('div', 'opp-neko-skin-meta');
      meta.appendChild(el('div', 'opp-neko-skin-name', name));
      meta.appendChild(el('div', 'opp-neko-skin-sub', sub));
      card.appendChild(thumb);
      card.appendChild(meta);
      skinGrid.appendChild(card);
      return { skinId, card, thumb };
    });
    updaters.push(() => {
      for (const it of skinCards) {
        it.card.setAttribute('data-active', state.prefs.skin === it.skinId ? '1' : '0');
        const src = state.skins[it.skinId]?.idle || '';
        if (src && it.thumb.getAttribute('src') !== src) it.thumb.setAttribute('src', src);
      }
    });
    sec1.appendChild(skinGrid);

    const sliders = el('div', 'opp-neko-sliders');
    mkSlider(sliders, '挂件尺寸', 64, 200, 4, () => state.prefs.size, (v) => `${Math.round(v)}px`,
      (v) => { void applyPrefs({ size: Math.round(v) }, { skipPersist: true }); },
      (v) => { void applyPrefs({ size: Math.round(v) }); }, 'size');
    mkSlider(sliders, '气泡缩放', 0.65, 1.6, 0.05, () => state.prefs.bubbleScale, (v) => `${Math.round(v * 100)}%`,
      (v) => { void applyPrefs({ bubbleScale: Math.round(v * 100) / 100 }, { skipPersist: true }); },
      (v) => { void applyPrefs({ bubbleScale: Math.round(v * 100) / 100 }); }, 'bubbleScale');
    mkSlider(sliders, '透明度', 0.35, 1, 0.05, () => state.prefs.opacity, (v) => `${Math.round(v * 100)}%`,
      (v) => { void applyPrefs({ opacity: Math.round(v * 100) / 100 }, { skipPersist: true }); },
      (v) => { void applyPrefs({ opacity: Math.round(v * 100) / 100 }); }, 'opacity');
    sec1.appendChild(sliders);

    const posRow = el('div', 'opp-row');
    posRow.appendChild(el('div', 'opp-row-desc', '可直接拖拽猫娘到任意角落贴边吸附；右键点击猫娘可直达本设置页。'));
    posRow.appendChild(mkBtn('opp-btn', '重置右下角位置', () => {
      const defAnchor = { v: 2, hAnchor: 'right', hDist: 0, vAnchor: 'bottom', vDist: 0 };
      const pet = getNekoPet();
      const done = () => { state.prefs.anchor = defAnchor; refreshUi(); showToast('已重置到右下角 (0, 0)'); };
      if (pet && typeof pet.resetPosition === 'function') void Promise.resolve(pet.resetPosition()).then(done);
      else void applyPrefs({ anchor: defAnchor }).then(done);
    }, 'data-neko-action', 'reset-pos'));
    sec1.appendChild(posRow);

    // 2. 气泡与提醒
    const sec2 = mkSec('bubbles', '气泡与提醒');
    mkSegRow(sec2, '轮次结束 10 秒增量播报', '每轮思考结束后自动弹出本轮额度变化与新增 Token 气泡', [[true, '开启'], [false, '关闭']],
      () => state.prefs.turnCostBubble !== false, (v) => { void applyPrefs({ turnCostBubble: Boolean(v) }); }, 'turnCostBubble');
    mkSegRow(sec2, '思考完成表情彩蛋', '回答完成瞬间切换呲牙笑表情庆祝', [[true, '开启'], [false, '关闭']],
      () => state.prefs.completionEasterEgg !== false, (v) => { void applyPrefs({ completionEasterEgg: Boolean(v) }); }, 'completionEasterEgg');
    mkSegRow(sec2, '审查 / 权限 / 提问 4 秒提醒', '检测到待确认权限、提问或方案审查时切等待帧并弹出穿透琥珀气泡', [[true, '开启'], [false, '关闭']],
      () => state.prefs.reviewAlertEnabled !== false, (v) => { void applyPrefs({ reviewAlertEnabled: Boolean(v) }); }, 'reviewAlertEnabled');

    const previewRow = el('div', 'opp-row');
    previewRow.appendChild(el('div', 'opp-row-lbl', '一键预览气泡效果'));
    const previewBtns = el('div', 'opp-neko-actions');
    for (const [kind, lbl] of [['quota', '预览额度气泡'], ['dialogue', '预览语录气泡'], ['review', '预览审查提醒气泡']]) {
      previewBtns.appendChild(mkBtn('opp-btn', lbl, () => getNekoPet()?.previewBubble?.(kind), 'data-neko-preview', kind));
    }
    previewRow.appendChild(previewBtns);
    sec2.appendChild(previewRow);

    // 3. 音效设置
    const sec3 = mkSec('sound', '音效设置');
    mkSegRow(sec3, '启用互动音效', '点击猫娘与连击彩蛋时通过 WebAudio 播放轻量化音效', [[true, '开启'], [false, '静音']],
      () => state.prefs.soundEnabled !== false, (v) => { void applyPrefs({ soundEnabled: Boolean(v) }); }, 'soundEnabled');
    mkSegRow(sec3, '审查确认提示音', '检测到待确认权限/审查时播放提醒音', [[true, '开启'], [false, '关闭']],
      () => state.prefs.reviewAlertSound !== false, (v) => { void applyPrefs({ reviewAlertSound: Boolean(v) }); }, 'reviewAlertSound');
    mkSegRow(sec3, '音效包选择', '内置 3 套萌系音效或使用本地上传的自定义音频', SOUNDS,
      () => state.prefs.soundSet || 'boing',
      (v) => { void applyPrefs({ soundSet: v, soundEnabled: true }).then(() => getNekoPet()?.testSound?.(v)); }, 'soundSet');

    mkSlider(sec3, '音效音量', 0, 100, 5, () => Math.round((state.prefs.volume ?? 0.78) * 100), (v) => `${Math.round(v)}%`,
      (v) => { void applyPrefs({ volume: Math.round(v) / 100 }, { skipPersist: true }); },
      (v) => { void applyPrefs({ volume: Math.round(v) / 100 }); }, 'volume');

    const audioRow = el('div', 'opp-row');
    const audioNote = el('div', 'opp-neko-note');
    updaters.push(() => {
      const name = (state.prefs.customAudioPath || '').split(/[\\/]/).pop();
      audioNote.textContent = name ? `自定义音频：${name}` : '未上传自定义音频（wav/mp3/ogg/m4a/aac/webm，<=2.5MB）';
    });
    const audioBtns = el('div', 'opp-neko-actions');
    const audioInp = el('input', 'opp-neko-file-hidden');
    audioInp.type = 'file';
    audioInp.accept = 'audio/*';
    audioInp.setAttribute('data-neko-audio-input', '1');
    audioInp.addEventListener('change', async () => {
      const file = audioInp.files?.[0];
      audioInp.value = '';
      if (!file) return;
      try {
        const dataUri = await readFileAsDataUri(win, file);
        const res = await callBridge({ action: 'neko-upload-audio', dataUri, fileName: file.name || 'custom_sfx' });
        if (res && res.ok) {
          if (res.prefs) state.prefs = { ...state.prefs, ...res.prefs };
          if (res.sounds) state.sounds = { ...state.sounds, ...res.sounds };
          refreshUi();
          await Promise.resolve(getNekoPet()?.reloadBoot?.());
          getNekoPet()?.testSound?.('custom');
          showToast('自定义音效已保存并切换');
        } else {
          showToast(`上传失败：${res?.error || '未知错误'}`);
        }
      } catch (err) {
        showToast(err?.message || '音频读取失败');
      }
    });
    audioBtns.appendChild(audioInp);
    audioBtns.appendChild(mkBtn('opp-btn', '上传自定义音频', () => audioInp.click(), 'data-neko-action', 'upload-audio'));
    audioBtns.appendChild(mkBtn('opp-btn', '试听当前音效', () => getNekoPet()?.testSound?.(state.prefs.soundSet || 'poke'), 'data-neko-action', 'test-sound'));
    audioBtns.appendChild(mkBtn('opp-btn', '试听审查提醒音', () => getNekoPet()?.testSound?.('review_alert'), 'data-neko-action', 'test-review-sound'));
    audioRow.appendChild(audioNote);
    audioRow.appendChild(audioBtns);
    sec3.appendChild(audioRow);

    // 4. 自定义气泡语录
    const dlgBadge = el('span', 'opp-neko-note');
    updaters.push(() => { dlgBadge.textContent = `已添加 ${(state.prefs.customDialogues || []).length} 条`; });
    const sec4 = mkSec('dialogues', '自定义气泡语录', dlgBadge);
    sec4.appendChild(el('div', 'opp-neko-note', '第 2 次单击气泡时随机展示；可用变量：{quota_5h}、{ctx_pct}、{tokens}。'));

    const dlgForm = el('div', 'opp-neko-dlg-form');
    const dlgInp = el('input', 'opp-input');
    dlgInp.type = 'text';
    dlgInp.maxLength = 120;
    dlgInp.placeholder = '输入新语录，例如：5h 还有 {quota_5h}%，继续冲喵！';
    dlgInp.setAttribute('data-neko-dialogue-input', '1');
    const addDialogue = () => {
      const text = String(dlgInp.value || '').trim().slice(0, 120);
      if (!text) return;
      const prev = Array.isArray(state.prefs.customDialogues) ? state.prefs.customDialogues : [];
      dlgInp.value = '';
      if (prev.includes(text)) return;
      void applyPrefs({ customDialogues: [text, ...prev].slice(0, 60) });
    };
    dlgInp.addEventListener('keydown', (ev) => { if (ev?.key === 'Enter') { ev.preventDefault?.(); addDialogue(); } });
    dlgForm.appendChild(dlgInp);
    dlgForm.appendChild(mkBtn('opp-btn', '添加语录', addDialogue, 'data-neko-action', 'add-dialogue'));
    sec4.appendChild(dlgForm);

    const dlgList = el('div', 'opp-neko-dlg-list');
    dlgList.setAttribute('data-neko-dialogue-list', '1');
    updaters.push(() => {
      dlgList.textContent = '';
      const list = Array.isArray(state.prefs.customDialogues) ? state.prefs.customDialogues : [];
      if (!list.length) {
        dlgList.appendChild(el('div', 'opp-neko-note', '暂未添加自定义语录（当前使用内置语录）。'));
        return;
      }
      list.forEach((line, idx) => {
        const item = el('div', 'opp-neko-dlg-item');
        const txt = el('span', 'opp-neko-dlg-txt', line);
        txt.title = line;
        const del = mkBtn('opp-neko-dlg-del', '×', () => void applyPrefs({ customDialogues: list.filter((_, i) => i !== idx) }), 'data-neko-del-dialogue', String(idx));
        del.title = '删除';
        item.appendChild(txt);
        item.appendChild(del);
        dlgList.appendChild(item);
      });
    });
    sec4.appendChild(dlgList);

    // 5. 自定义 5 帧形象
    const resetAllBtn = mkBtn('opp-mini-btn', '全部恢复默认', async () => {
      const res = await callBridge({ action: 'neko-reset-frames', frameKey: '' });
      if (res && res.ok) {
        if (res.prefs) state.prefs = { ...state.prefs, ...res.prefs };
        if (res.activeFrames) state.activeFrames = { ...res.activeFrames };
        refreshUi();
        await Promise.resolve(getNekoPet()?.reloadBoot?.());
        showToast('已恢复全部 5 帧为内置皮肤');
      }
    }, 'data-neko-action', 'reset-all-frames');
    const sec5 = mkSec('frames', '自定义 5 帧形象', resetAllBtn);

    const framesGrid = el('div', 'opp-neko-frames-grid');
    const frameCards = FRAMES.map(([fKey, fLabel]) => {
      const card = el('div', 'opp-neko-frame-card');
      card.setAttribute('data-neko-frame-card', fKey);
      const img = el('img', 'opp-neko-frame-img');
      img.setAttribute('alt', fLabel);
      const fileInp = el('input', 'opp-neko-file-hidden');
      fileInp.type = 'file';
      fileInp.accept = 'image/png,image/webp,image/jpeg,image/gif';
      fileInp.setAttribute('data-neko-frame-input', fKey);
      fileInp.addEventListener('change', async () => {
        const file = fileInp.files?.[0];
        fileInp.value = '';
        if (!file) return;
        try {
          const dataUri = await readFileAsDataUri(win, file);
          const res = await callBridge({ action: 'neko-upload-frame', frameKey: fKey, dataUri, fileName: file.name || `frame_${fKey}` });
          if (res && res.ok) {
            if (res.prefs) state.prefs = { ...state.prefs, ...res.prefs };
            if (res.activeFrames) state.activeFrames = { ...res.activeFrames };
            refreshUi();
            await Promise.resolve(getNekoPet()?.reloadBoot?.());
            showToast(`已替换「${fLabel}」`);
          } else {
            showToast(`替换失败：${res?.error || '未知错误'}`);
          }
        } catch (err) {
          showToast(err?.message || '图片读取失败');
        }
      });
      const btns = el('div', 'opp-neko-frame-btns');
      btns.appendChild(fileInp);
      btns.appendChild(mkBtn('opp-mini-btn', '替换', () => fileInp.click(), 'data-neko-upload-frame', fKey));
      const rstBtn = mkBtn('opp-mini-btn', '重置', async () => {
        const res = await callBridge({ action: 'neko-reset-frames', frameKey: fKey });
        if (res && res.ok) {
          if (res.prefs) state.prefs = { ...state.prefs, ...res.prefs };
          if (res.activeFrames) state.activeFrames = { ...res.activeFrames };
          refreshUi();
          await Promise.resolve(getNekoPet()?.reloadBoot?.());
          showToast(`已重置「${fLabel}」`);
        }
      }, 'data-neko-reset-frame', fKey);
      btns.appendChild(rstBtn);
      card.appendChild(img);
      card.appendChild(el('div', 'opp-neko-frame-lbl', fLabel));
      card.appendChild(btns);
      framesGrid.appendChild(card);
      return { fKey, card, img, rstBtn };
    });
    updaters.push(() => {
      const cf = state.prefs.customFrames || {};
      const skinMap = state.skins[state.prefs.skin] || state.skins.purple || {};
      for (const it of frameCards) {
        const isCustom = Boolean(cf[it.fKey]);
        it.card.setAttribute('data-custom', isCustom ? '1' : '0');
        it.rstBtn.disabled = !isCustom;
        const src = state.activeFrames[it.fKey] || skinMap[it.fKey] || '';
        if (src && it.img.getAttribute('src') !== src) it.img.setAttribute('src', src);
      }
    });
    sec5.appendChild(framesGrid);

    refreshUi();
    Promise.resolve(callBridge({ action: 'neko-get-boot' })).then((boot) => {
      if (state.disposed || !boot || !boot.ok) return;
      if (boot.prefs) state.prefs = { ...state.prefs, ...boot.prefs };
      if (boot.skins) state.skins = boot.skins;
      if (boot.activeFrames) state.activeFrames = { ...boot.activeFrames };
      if (boot.sounds) state.sounds = { ...boot.sounds };
      refreshUi();
    });

    return {
      refresh: refreshUi,
      syncCfg(nextCfg) {
        if (nextCfg && typeof nextCfg === 'object' && Object.prototype.hasOwnProperty.call(nextCfg, 'nekoPetEnabled')) {
          state.enabled = nextCfg.nekoPetEnabled !== false;
          refreshUi();
        }
      },
      destroy() { state.disposed = true; },
    };
  }

  const mod = { render };
  try { if (typeof window !== 'undefined') window.__agPrismNekoSettingsUi = mod; } catch {}
  G.__agPrismNekoSettingsUi = mod;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
