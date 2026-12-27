// Obsidian Prism Plus — Unified UI Client (Ch25):
// 1. Top Menu Bar Launcher + Upgraded Weather Capsule (Custom City + Today/Tomorrow Toggle)
// 2. Unified Settings Modal (Alt+Shift+T, Zero-innerHTML)
// 3. Native Categorized Model Selector Tabs (Gemini / Other — Segmented Pill + Ch14 Effort Slider Compatible)
// 4. Docked In-Window Hakimi Pet Flush & Centered above Composer (Coexists cleanly with hagemi-pet-agy & gemini-neko-cockpit)
// 5. Native Electron Right-Click Context Menu zh-CN Translation (Zero-ASAR Fiber Capture)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'opp-plus-css';
  const REFINE_STYLE_ID = 'opp-refine-css';
  const TOPBAR_GROUP_ID = 'opp-topbar-group';
  const LAUNCHER_ID = 'opp-launcher-btn';
  const WEATHER_ID = 'opp-weather-btn';
  const MODAL_ID = 'opp-settings-backdrop';
  const PET_ID = 'opp-hakimi-stage';
  const PET_WRAP_ID = 'opp-hakimi-wrap';
  const PET_IMG_ID = 'opp-hakimi-img';
  const PET_RESTORE_ID = 'opp-hakimi-restore';
  const MP_TABS_CLASS = 'opp-mp-tabs';
  const MP_HIDDEN_ATTR = 'data-opp-cat-hidden';
  const PLUS_BINDING = '__agPrismPlusCall';

  const ZH_CONTEXT_MENU_DICT = Object.freeze({
    Rename: '重命名',
    Pin: '置顶',
    Unpin: '取消置顶',
    'Mark Unread': '标记为未读',
    'Mark as Unread': '标记为未读',
    'Mark Read': '标记为已读',
    'Mark as Read': '标记为已读',
    Copy: '复制',
    'Conversation Name': '会话名称',
    'Conversation ID': '会话 ID',
    'Project Name': '项目名称',
    Fork: '派生会话',
    'Fork in Current Folder': '在当前文件夹派生',
    'Fork in New Workspace': '在新工作区派生',
    'Fork in Shared Workspace': '在共享工作区派生',
    Split: '分屏',
    'Split Right': '向右分屏',
    'Split Down': '向下分屏',
    'Split Left': '向左分屏',
    'Split Up': '向上分屏',
    Archive: '归档',
    Unarchive: '取消归档',
    Delete: '删除',
    'Delete Permanently': '永久删除',
    Restore: '恢复',
    'Open in Side Panel': '在侧边栏打开',
    'Side Panel': '侧边栏',
    'Default Browser': '默认浏览器',
    'Open in Browser': '在浏览器中打开',
    'Open in External Browser': '在外部浏览器中打开',
    'Open in Default Browser': '在默认浏览器中打开',
    'Open in New Tab': '在新标签页中打开',
    'Open in Tab': '在标签页中打开',
    'Open in New Window': '在新窗口中打开',
    'Open Link in External Browser': '在外部浏览器中打开链接',
    'Open Link in New Tab': '在新标签页中打开链接',
    'Open Image in New Tab': '在新标签页中打开图片',
    'Open In': '打开方式',
    'Move to New Window': '移至新窗口',
    'Move to Group': '移动到分组',
    'New Group': '新建分组',
    'Remove from Group': '从分组移除',
    'Remove from Split': '从分屏移除',
    'Keep Open': '保持打开',
    'Copy Link': '复制链接',
    'Copy Link Address': '复制链接地址',
    'Copy Message': '复制消息',
    'Copy Image': '复制图片',
    'Copy Image Address': '复制图片地址',
    'Copy Path': '复制路径',
    'Copy Relative Path': '复制相对路径',
    'Copy debug info': '复制调试信息',
    'Reveal in Explorer': '在资源管理器中显示',
    'Reveal in Finder': '在访达中显示',
    Duplicate: '创建副本',
    Export: '导出',
    Close: '关闭',
    'Close Tab': '关闭标签页',
    'Close Other Tabs': '关闭其他标签页',
    'Close Others': '关闭其他',
    'Close Tabs to the Left': '关闭左侧标签页',
    'Close Tabs to the Right': '关闭右侧标签页',
    'Close All': '关闭全部',
    'New Conversation': '新建会话',
    'Kill Terminal': '终止终端',
    'Split Terminal': '拆分终端',
    'Find in Pane': '在窗格中查找',
    'Hide Seasonal Touches': '隐藏节日装饰',
    'Open project settings': '打开项目设置',
    'Project Settings': '项目设置',
    'Undo to Here': '撤销到此处',
    'Reply in Thread': '在话题中回复',
    Reply: '回复',
    Quote: '引用',
    'Good Response': '赞',
    'Bad Response': '踩',
    'Go Back': '后退',
    'Go Forward': '前进',
    Reload: '重新加载',
    Back: '返回',
    Forward: '前进',
    'Zoom In': '放大',
    'Zoom Out': '缩小',
    'Reset Zoom': '重置缩放',
    'Zoom in (+)': '放大 (+)',
    'Zoom out (-)': '缩小 (-)',
    Clear: '清除',
    Edit: '编辑',
    Undo: '撤销',
    Redo: '重做',
    Cut: '剪切',
    Paste: '粘贴',
    'Select All': '全选',
  });

  const PRESET_CITY_LIST = ['西安', '北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', 'Tokyo', 'Singapore'];
  const HAKIMI_SPEECHES = [
    '加油！代码一定一次过～',
    '深空黑曜视效已就绪 ✨',
    '思路顺畅，稳步推进中 🐾',
    '别忘了看一眼上下文试管哦',
    '今天天气不错，写完这行就休息一下吧～',
  ];

  const PLUS_CSS = `
#${TOPBAR_GROUP_ID}{display:inline-flex;align-items:center;gap:0;height:26px;padding:2px;margin-right:6px;border-radius:999px;border:1px solid rgba(186,214,255,.12);background:linear-gradient(180deg,rgba(22,30,46,.62),rgba(12,17,28,.62));box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 4px 14px -6px rgba(0,0,0,.6);backdrop-filter:blur(10px) saturate(1.2);-webkit-backdrop-filter:blur(10px) saturate(1.2);box-sizing:border-box;flex-shrink:0;position:relative;z-index:20;-webkit-app-region:no-drag !important;app-region:no-drag !important;pointer-events:auto !important}
#${TOPBAR_GROUP_ID} *{ -webkit-app-region:no-drag !important;app-region:no-drag !important;pointer-events:auto !important}
#${LAUNCHER_ID},#${WEATHER_ID}{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;margin-left:5px;border-radius:999px;font-size:11.5px;font-weight:500;line-height:1;cursor:pointer;user-select:none;border:1px solid rgba(186,214,255,.14);background:rgba(14,20,32,.6);color:#dbe7f5;transition:background .16s ease,border-color .16s ease,color .16s ease,transform .12s ease;white-space:nowrap;flex-shrink:0;position:relative;z-index:20;-webkit-app-region:no-drag !important;app-region:no-drag !important;pointer-events:auto !important}
#${TOPBAR_GROUP_ID} #${LAUNCHER_ID},#${TOPBAR_GROUP_ID} #${WEATHER_ID}{height:20px;margin-left:0;padding:0 9px;border:0;background:transparent;box-shadow:none}
#${TOPBAR_GROUP_ID} #${LAUNCHER_ID} + #${WEATHER_ID}{margin-left:3px}
#${TOPBAR_GROUP_ID} #${LAUNCHER_ID} + #${WEATHER_ID}::before{content:"";position:absolute;left:-2px;top:4px;bottom:4px;width:1px;background:rgba(186,214,255,.14);pointer-events:none}
#${LAUNCHER_ID} *,#${WEATHER_ID} *{-webkit-app-region:no-drag !important;app-region:no-drag !important;pointer-events:auto !important}
html[data-ag-cs-theme="light"] #${TOPBAR_GROUP_ID}{background:rgba(255,255,255,.72);border-color:rgba(15,23,42,.12);box-shadow:inset 0 1px 0 #fff,0 2px 8px -4px rgba(15,23,42,.18)}
html[data-ag-cs-theme="light"] #${LAUNCHER_ID},html[data-ag-cs-theme="light"] #${WEATHER_ID}{background:rgba(241,245,249,.86);color:#0f172a;border-color:rgba(15,23,42,.15)}
html[data-ag-cs-theme="light"] #${TOPBAR_GROUP_ID} #${LAUNCHER_ID},html[data-ag-cs-theme="light"] #${TOPBAR_GROUP_ID} #${WEATHER_ID}{background:transparent;border:0;color:#0f172a}
#${LAUNCHER_ID}:hover,#${WEATHER_ID}:hover{background:rgba(92,198,252,.14);color:#fff}
html[data-ag-cs-theme="light"] #${LAUNCHER_ID}:hover,html[data-ag-cs-theme="light"] #${WEATHER_ID}:hover{background:rgba(2,132,199,.12);color:#0f172a}
html[data-ag-cs-theme="light"] #${TOPBAR_GROUP_ID} #${LAUNCHER_ID} + #${WEATHER_ID}::before{background:rgba(15,23,42,.12)}
#${LAUNCHER_ID}:active,#${WEATHER_ID}:active{transform:scale(.97)}
#${LAUNCHER_ID} svg{width:13px;height:13px;flex-shrink:0;color:#7dd3fc;filter:drop-shadow(0 0 4px rgba(92,198,252,.5))}
html[data-ag-cs-theme="light"] #${LAUNCHER_ID} svg{color:#0284c7;filter:none}
#${WEATHER_ID} .opp-w-day{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:16px;font-size:10px;line-height:1;opacity:.9;padding:0 6px;border-radius:99px;background:rgba(92,198,252,.16);color:#9be3ff}
#${WEATHER_ID}[data-day="tomorrow"] .opp-w-day{background:rgba(155,114,203,.22);color:#d8c4ff}
html[data-ag-cs-theme="light"] #${WEATHER_ID} .opp-w-day{background:rgba(2,132,199,.12);color:#0369a1}
html[data-ag-cs-theme="light"] #${WEATHER_ID}[data-day="tomorrow"] .opp-w-day{background:rgba(124,58,237,.12);color:#6d28d9}

html[data-opp-glass12="1"][data-opp-g12-tb="1"] #${TOPBAR_GROUP_ID}{background:transparent!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;margin-right:2px!important;padding:0!important}
#${MODAL_ID}{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(3,6,12,.58);backdrop-filter:blur(14px) saturate(1.15);-webkit-backdrop-filter:blur(14px) saturate(1.15);padding:16px}
html:has(#${MODAL_ID}:not([hidden])) #hagemi-pet-host{opacity:.14!important;filter:blur(5px)!important;pointer-events:none!important;transition:opacity .18s ease,filter .18s ease!important}
#${MODAL_ID}[hidden]{display:none !important}
@keyframes opp-fade{from{opacity:0}to{opacity:1}}
@keyframes opp-pop{from{opacity:0;transform:translateY(6px) scale(.985)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:no-preference){#${MODAL_ID}:not([hidden]){animation:opp-fade .2s ease-out}#${MODAL_ID}:not([hidden]) .opp-modal{animation:opp-pop .26s cubic-bezier(.16,1,.3,1)}}
.opp-modal{position:relative;width:780px;max-width:min(780px,calc(100vw - 32px));min-height:460px;max-height:86vh;display:flex;flex-direction:column;border-radius:18px;border:1px solid rgba(186,214,255,.14);background:linear-gradient(180deg,rgba(16,22,36,.96),rgba(9,13,22,.98));color:#e2e8f0;box-shadow:0 32px 84px -20px rgba(0,0,0,.76),0 0 0 1px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.08);overflow:hidden;font-family:var(--ag-cs-ui-font,system-ui,-apple-system,"Segoe UI",sans-serif)}
.opp-modal::before{content:"";position:absolute;top:0;left:18px;right:18px;height:1px;background:linear-gradient(90deg,transparent,rgba(92,198,252,.78) 22%,rgba(155,114,203,.65) 52%,rgba(234,67,53,.48) 78%,rgba(251,188,4,.42) 90%,transparent);pointer-events:none;z-index:1}
html[data-ag-cs-theme="light"] .opp-modal{background:linear-gradient(180deg,rgba(255,255,255,.97),rgba(246,249,252,.98));color:#0f172a;border-color:rgba(15,23,42,.12);box-shadow:0 24px 60px -18px rgba(15,23,42,.28)}
.opp-modal-hdr{display:flex;align-items:center;justify-content:space-between;padding:13px 18px;border-bottom:1px solid rgba(186,214,255,.09);background:rgba(255,255,255,.015)}
html[data-ag-cs-theme="light"] .opp-modal-hdr{border-bottom-color:rgba(15,23,42,.08);background:rgba(15,23,42,.015)}
.opp-modal-title-wrap{display:flex;align-items:center;gap:9px;font-weight:650;font-size:14.5px;letter-spacing:.01em;white-space:nowrap}
.opp-modal-title-wrap svg{width:18px;height:18px;flex-shrink:0;color:#7dd3fc;filter:drop-shadow(0 0 4px rgba(92,198,252,.45))}
html[data-ag-cs-theme="light"] .opp-modal-title-wrap svg{color:#0284c7;filter:none}
.opp-modal-ver{font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:99px;background:rgba(148,163,184,.14);border:1px solid rgba(148,163,184,.2);color:rgba(226,232,240,.86);font-variant-numeric:tabular-nums}
html[data-ag-cs-theme="light"] .opp-modal-ver{background:rgba(15,23,42,.06);border-color:rgba(15,23,42,.12);color:#334155}
.opp-modal-badge{font-size:10.5px;font-weight:500;padding:2px 7px;border-radius:99px;background:linear-gradient(90deg,rgba(92,198,252,.18),rgba(155,114,203,.18));border:1px solid rgba(92,198,252,.28);color:#bfe9ff}
html[data-ag-cs-theme="light"] .opp-modal-badge{color:#0369a1;background:rgba(14,165,233,.14);border-color:rgba(14,165,233,.25)}
.opp-modal-close{border:none;background:transparent;color:inherit;opacity:.72;cursor:pointer;width:28px;height:28px;border-radius:8px;font-size:16px;display:inline-flex;align-items:center;justify-content:center;transition:background .15s,color .15s,opacity .15s}
.opp-modal-close:hover{opacity:1;background:rgba(234,67,53,.16);color:#fca5a5}
html[data-ag-cs-theme="light"] .opp-modal-close:hover{background:rgba(220,38,38,.12);color:#b91c1c}

.opp-tabs{display:flex;gap:4px;margin:12px 18px 0;padding:3px;border-radius:12px;background:rgba(8,12,20,.56);border:1px solid rgba(186,214,255,.09)}
html[data-ag-cs-theme="light"] .opp-tabs{background:rgba(15,23,42,.05);border-color:rgba(15,23,42,.08)}
.opp-tab-btn{flex:1;border:0;background:transparent;color:inherit;opacity:.72;padding:7px 10px;border-radius:9px;font-size:12.5px;font-weight:500;cursor:pointer;transition:background .18s,box-shadow .18s,opacity .15s,color .15s;white-space:nowrap}
.opp-tab-btn:hover{opacity:.95;background:rgba(160,190,255,.07)}
.opp-tab-btn[data-active="1"]{opacity:1;color:#e0f2fe;background:linear-gradient(180deg,rgba(92,198,252,.22),rgba(49,134,255,.13));box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(92,198,252,.34),0 2px 10px -3px rgba(0,0,0,.55);font-weight:600}
html[data-ag-cs-theme="light"] .opp-tab-btn[data-active="1"]{background:#0284c7;color:#fff;box-shadow:0 2px 8px -2px rgba(2,132,199,.38)}

.opp-modal-body{padding:14px 18px 20px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;scrollbar-width:thin;scrollbar-color:rgba(148,163,184,.28) transparent}
.opp-modal-body::-webkit-scrollbar{width:6px}
.opp-modal-body::-webkit-scrollbar-thumb{background:rgba(148,163,184,.28);border-radius:99px}
.opp-sec{border:1px solid rgba(186,214,255,.09);border-radius:13px;padding:13px 15px;display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,rgba(160,190,255,.048),rgba(160,190,255,.018))}
html[data-ag-cs-theme="light"] .opp-sec{background:rgba(15,23,42,.024);border-color:rgba(15,23,42,.08)}
.opp-sec-title{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:650;opacity:.92;letter-spacing:.03em;margin-bottom:2px}
.opp-sec-title::before{content:"";width:3px;height:12px;border-radius:2px;flex-shrink:0;background:linear-gradient(180deg,#5CC6FC,#3186FF);box-shadow:0 0 6px rgba(92,198,252,.5)}
.opp-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:2px 0}
.opp-row + .opp-row{padding-top:9px;border-top:1px solid rgba(186,214,255,.06)}
html[data-ag-cs-theme="light"] .opp-row + .opp-row{border-top-color:rgba(15,23,42,.06)}
.opp-row>div:first-child{flex:1;min-width:190px}
.opp-row-actions{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0}
.opp-row-lbl{font-size:12.5px;font-weight:520;line-height:1.35}
.opp-row-desc{font-size:11px;opacity:.66;margin-top:2px;line-height:1.4}
.opp-seg{display:inline-flex;flex-wrap:wrap;gap:3px;background:rgba(15,23,42,.42);padding:3px;border-radius:9px;border:1px solid rgba(148,163,184,.14);flex-shrink:0}
html[data-ag-cs-theme="light"] .opp-seg{background:rgba(15,23,42,.06);border-color:rgba(15,23,42,.08)}
.opp-seg-btn{border:none;background:transparent;color:inherit;opacity:.76;padding:4px 9px;border-radius:7px;font-size:11.5px;cursor:pointer;transition:background .14s,box-shadow .14s,opacity .14s,color .14s;white-space:nowrap}
.opp-seg-btn:hover{opacity:1;background:rgba(186,214,255,.06)}
.opp-seg-btn[data-active="1"]{background:linear-gradient(180deg,rgba(92,198,252,.22),rgba(49,134,255,.13));box-shadow:inset 0 0 0 1px rgba(92,198,252,.34),0 2px 8px -2px rgba(0,0,0,.45);color:#e0f2fe;opacity:1;font-weight:600}
html[data-ag-cs-theme="light"] .opp-seg-btn[data-active="1"]{background:#0284c7;color:#fff;box-shadow:none}

.opp-fold{margin-top:2px;border:1px solid rgba(186,214,255,.09);border-radius:10px;background:rgba(8,12,20,.26);overflow:hidden}
html[data-ag-cs-theme="light"] .opp-fold{background:rgba(15,23,42,.025);border-color:rgba(15,23,42,.08)}
.opp-fold-sum{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;font-size:11.5px;font-weight:550;cursor:pointer;user-select:none;opacity:.86;transition:background .14s,opacity .14s}
.opp-fold-sum::-webkit-details-marker{display:none}
.opp-fold-sum:hover{opacity:1;background:rgba(160,190,255,.06)}
.opp-fold-sum::after{content:"▸";font-size:10px;opacity:.65;transition:transform .16s ease}
.opp-fold[open]>.opp-fold-sum::after{transform:rotate(90deg)}
.opp-fold-body{padding:8px 11px 11px;border-top:1px solid rgba(186,214,255,.07);display:flex;flex-direction:column;gap:8px}
html[data-ag-cs-theme="light"] .opp-fold-body{border-top-color:rgba(15,23,42,.07)}
.opp-link-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 11px;margin-top:2px;border-radius:10px;border:1px dashed rgba(92,198,252,.26);background:rgba(92,198,252,.05);font-size:11.5px}
html[data-ag-cs-theme="light"] .opp-link-bar{background:rgba(2,132,199,.05);border-color:rgba(2,132,199,.25)}

.opp-weather-city-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.opp-input{height:28px;padding:0 9px;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:rgba(15,23,42,.55);color:inherit;font-size:12px;outline:none;min-width:150px;transition:border-color .15s,box-shadow .15s}
html[data-ag-cs-theme="light"] .opp-input{background:#fff;border-color:rgba(15,23,42,.2)}
.opp-input:focus{border-color:rgba(92,198,252,.6);box-shadow:0 0 0 3px rgba(92,198,252,.16)}
.opp-btn{height:28px;padding:0 11px;border-radius:8px;border:1px solid rgba(186,214,255,.18);background:rgba(148,163,184,.1);color:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background .15s,border-color .15s,color .15s;white-space:nowrap}
.opp-btn:hover{background:rgba(160,190,255,.18);border-color:rgba(186,214,255,.3)}
html[data-ag-cs-theme="light"] .opp-btn{border-color:rgba(15,23,42,.18);background:rgba(15,23,42,.04);color:#0f172a}
html[data-ag-cs-theme="light"] .opp-btn:hover{background:rgba(15,23,42,.09);border-color:rgba(15,23,42,.28)}
.opp-btn-primary{border-color:rgba(92,198,252,.42);background:linear-gradient(180deg,rgba(92,198,252,.28),rgba(49,134,255,.2));color:#e0f2fe}
.opp-btn-primary:hover{background:linear-gradient(180deg,rgba(92,198,252,.38),rgba(49,134,255,.3));border-color:rgba(92,198,252,.6)}
html[data-ag-cs-theme="light"] .opp-btn-primary{background:#0284c7;border-color:#0284c7;color:#fff}
.opp-btn-danger:hover{background:rgba(239,68,68,.18);border-color:rgba(248,113,113,.48);color:#fecaca}
html[data-ag-cs-theme="light"] .opp-btn-danger:hover{background:rgba(239,68,68,.12);color:#b91c1c}
.opp-chips{display:flex;flex-wrap:wrap;gap:5px}
.opp-chip{border:1px solid rgba(148,163,184,.2);background:rgba(148,163,184,.08);color:inherit;border-radius:99px;padding:2px 8px;font-size:11px;cursor:pointer}
.opp-chip:hover,.opp-chip[data-active="1"]{border-color:#38bdf8;background:rgba(56,189,248,.18)}
.opp-weather-preview{font-size:11.5px;opacity:.85;padding:6px 8px;border-radius:7px;background:rgba(148,163,184,.08)}

.${MP_TABS_CLASS}{padding:4px 8px 4px;margin-bottom:0;border-bottom:1px solid rgba(148,163,184,.14);flex-shrink:0}
.${MP_TABS_CLASS} .opp-mp-track{display:grid;grid-template-columns:1fr 1fr;position:relative;border-radius:9px;padding:2px;background:rgba(15,23,42,.56);border:1px solid rgba(148,163,184,.16);box-sizing:border-box;width:100%}
html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-track{background:rgba(226,232,240,.72);border-color:rgba(15,23,42,.08)}
.${MP_TABS_CLASS} .opp-mp-glider{position:absolute;top:2px;bottom:2px;left:2px;width:calc(50% - 2px);border-radius:7px;background:rgba(51,65,85,.82);border:1px solid rgba(148,163,184,.24);box-shadow:0 2px 6px rgba(0,0,0,.34),inset 0 1px 0 rgba(255,255,255,.08);transition:transform .22s cubic-bezier(.22,1,.36,1);pointer-events:none;z-index:0}
html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-glider{background:#ffffff;border-color:rgba(15,23,42,.06);box-shadow:0 1px 3px rgba(15,23,42,.10),0 1px 1px rgba(15,23,42,.05)}
.${MP_TABS_CLASS}[data-tab="other"] .opp-mp-glider,.${MP_TABS_CLASS} .opp-mp-track[data-tab="other"] .opp-mp-glider{transform:translateX(100%)}
.${MP_TABS_CLASS} .opp-mp-tab{position:relative;z-index:1;border:none;background:transparent;color:rgba(226,232,240,.68);height:24px;padding:0 10px;border-radius:7px;font-size:12px;font-weight:500;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:color .16s ease;user-select:none}
.${MP_TABS_CLASS} .opp-mp-tab:hover{color:#f8fafc}
.${MP_TABS_CLASS} .opp-mp-tab[data-active="1"]{color:#f8fafc;font-weight:600}
html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-tab{color:rgba(15,23,42,.62)}
html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-tab:hover,html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-tab[data-active="1"]{color:#0f172a}
html[data-ag-cs-theme="light"] .${MP_TABS_CLASS} .opp-mp-tab[data-active="1"]{font-weight:600}
[${MP_HIDDEN_ATTR}="1"]{display:none !important}

#${PET_ID}{position:fixed;z-index:26;pointer-events:none;display:flex;align-items:flex-end;justify-content:center;transform:translateX(calc(-50% + var(--opp-hakimi-shift-x,0px)));user-select:none;transition:left .18s ease,bottom .18s ease,transform .18s ease,opacity .18s ease}
#${PET_ID}[hidden]{display:none !important}
#${PET_WRAP_ID}{position:relative;display:inline-flex;align-items:flex-end;justify-content:center;pointer-events:auto;cursor:pointer;user-select:none}
#${PET_IMG_ID}{display:block;object-fit:contain;transform-origin:50% 80%;pointer-events:none;filter:drop-shadow(0 4px 10px rgba(0,0,0,.32))}
#${PET_ID} .opp-hakimi-bubble{position:absolute;bottom:calc(100% + 4px);left:50%;max-width:210px;padding:5px 9px;border-radius:9px;font-size:11px;line-height:1.35;background:rgba(15,23,42,.92);color:#f1f5f9;border:1px solid rgba(148,163,184,.28);box-shadow:0 6px 18px rgba(0,0,0,.35);white-space:nowrap;pointer-events:none;opacity:0;transform:translateX(calc(-50% + var(--opp-bubble-clamp-x,0px))) translateY(4px);transition:opacity .16s ease,transform .16s ease}
html[data-ag-cs-theme="light"] #${PET_ID} .opp-hakimi-bubble{background:rgba(255,255,255,.96);color:#0f172a;border-color:rgba(15,23,42,.14)}
#${PET_ID}[data-bubble="1"] .opp-hakimi-bubble{opacity:1;transform:translateX(calc(-50% + var(--opp-bubble-clamp-x,0px))) translateY(0)}
#${PET_ID} .opp-hakimi-cloud{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(calc(-50% + var(--opp-cloud-clamp-x,0px)));min-width:162px;max-width:236px;padding:7px 10px;border-radius:12px;font-size:11px;line-height:1.38;background:rgba(12,17,28,.94);color:#e2e8f0;border:1px solid rgba(148,163,184,.26);box-shadow:0 10px 26px rgba(0,0,0,.44),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);pointer-events:none;display:flex;flex-direction:column;gap:4px;z-index:2;font-variant-numeric:tabular-nums}
#${PET_ID} .opp-hakimi-cloud[hidden]{display:none !important}
html[data-ag-cs-theme="light"] #${PET_ID} .opp-hakimi-cloud{background:rgba(255,255,255,.96);color:#0f172a;border-color:rgba(15,23,42,.14);box-shadow:0 10px 24px rgba(15,23,42,.14)}
#${PET_ID} .opp-hakimi-cloud-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;font-weight:600;color:#7dd3fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html[data-ag-cs-theme="light"] #${PET_ID} .opp-hakimi-cloud-hdr{color:#0369a1}
#${PET_ID} .opp-hakimi-cloud-row{display:flex;align-items:center;justify-content:space-between;gap:10px;white-space:nowrap}
#${PET_ID} .opp-hakimi-cloud-lbl{opacity:.72;font-size:10.5px}
#${PET_ID} .opp-hakimi-cloud-val{font-weight:600;font-size:11.5px}
#${PET_ID} .opp-hakimi-cloud-val[data-warn="1"]{color:#f59e0b}
#${PET_ID} .opp-hakimi-cloud-val[data-warn="2"]{color:#f87171}
html[data-ag-cs-theme="light"] #${PET_ID} .opp-hakimi-cloud-val[data-warn="1"]{color:#d97706}
html[data-ag-cs-theme="light"] #${PET_ID} .opp-hakimi-cloud-val[data-warn="2"]{color:#dc2626}
#${PET_ID} .opp-hakimi-cloud-bar{height:4px;border-radius:99px;background:rgba(148,163,184,.2);overflow:hidden}
#${PET_ID} .opp-hakimi-cloud-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#38bdf8,#818cf8);transition:width .2s ease}
#${PET_ID} .opp-hakimi-cloud-fill[data-warn="1"]{background:#f59e0b}
#${PET_ID} .opp-hakimi-cloud-fill[data-warn="2"]{background:#f87171}
#${PET_RESTORE_ID}{position:fixed;z-index:36;transform:translateX(calc(-50% + var(--opp-hakimi-shift-x,0px)));padding:3px 9px;border-radius:99px;font-size:11px;cursor:pointer;background:rgba(15,23,42,.78);color:#e2e8f0;border:1px solid rgba(148,163,184,.28);backdrop-filter:blur(6px)}
html[data-ag-cs-theme="light"] #${PET_RESTORE_ID}{background:rgba(248,250,252,.92);color:#0f172a}
#${PET_RESTORE_ID}[hidden]{display:none !important}

.opp-glass-presets{display:flex;flex-wrap:wrap;gap:6px}
.opp-glass-preset-btn{height:28px;padding:0 11px;border-radius:9px;border:1px solid rgba(148,163,184,.22);background:rgba(15,23,42,.42);color:inherit;font-size:11.5px;font-weight:500;cursor:pointer;transition:background .14s,border-color .14s}
html[data-ag-cs-theme="light"] .opp-glass-preset-btn{background:rgba(255,255,255,.8);border-color:rgba(15,23,42,.14)}
.opp-glass-preset-btn:hover{border-color:#38bdf8;background:rgba(56,189,248,.14)}
.opp-glass-preset-btn[data-active="1"]{background:rgba(56,189,248,.24);border-color:rgba(56,189,248,.58);color:#e0f2fe;font-weight:600}
html[data-ag-cs-theme="light"] .opp-glass-preset-btn[data-active="1"]{background:#0284c7;border-color:#0284c7;color:#fff}
.opp-glass-sliders{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px}
@media (max-width:600px){.opp-glass-sliders{grid-template-columns:1fr}}
.opp-glass-slider-row{display:flex;flex-direction:column;gap:4px}
.opp-glass-slider-hdr{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px}
.opp-glass-slider-val{font-variant-numeric:tabular-nums;opacity:.85;font-size:11px;display:inline-flex;align-items:center;gap:5px}
.opp-range{width:100%;accent-color:#38bdf8;cursor:pointer;height:5px}
.opp-mini-btn{height:20px;padding:0 6px;border-radius:5px;border:1px solid rgba(148,163,184,.22);background:rgba(148,163,184,.1);color:inherit;font-size:10px;cursor:pointer}
.opp-mini-btn:hover:not(:disabled){border-color:#38bdf8;background:rgba(56,189,248,.16)}
.opp-mini-btn:disabled{opacity:.42;cursor:default}
html[data-ag-cs-theme="light"] .opp-mini-btn{border-color:rgba(15,23,42,.18);background:rgba(15,23,42,.05);color:#334155}
html[data-ag-cs-theme="light"] .opp-mini-btn:hover:not(:disabled){border-color:#0284c7;background:rgba(2,132,199,.12);color:#0369a1}
.opp-glass-groups{display:flex;flex-direction:column;gap:7px}
.opp-glass-group-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.opp-glass-group-lbl{font-size:11px;opacity:.7;min-width:64px;font-weight:600}
.opp-glass-chip{display:inline-flex;align-items:center;gap:5px;height:25px;padding:0 9px;border-radius:99px;border:1px solid rgba(148,163,184,.22);background:rgba(15,23,42,.36);color:inherit;font-size:11.5px;cursor:pointer}
html[data-ag-cs-theme="light"] .opp-glass-chip{background:rgba(255,255,255,.78);border-color:rgba(15,23,42,.15)}
.opp-glass-chip:hover{border-color:#38bdf8}
.opp-glass-chip[data-active="1"]{background:rgba(56,189,248,.22);border-color:rgba(56,189,248,.58);color:#e0f2fe;font-weight:600}
html[data-ag-cs-theme="light"] .opp-glass-chip[data-active="1"]{background:#0284c7;border-color:#0284c7;color:#fff}
.opp-glass-chip-tag{font-size:10px;opacity:.75;padding:1px 5px;border-radius:99px;background:rgba(148,163,184,.16)}
.opp-glass-inspector{border:1px solid rgba(148,163,184,.18);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:10px;background:rgba(15,23,42,.26)}
html[data-ag-cs-theme="light"] .opp-glass-inspector{background:rgba(15,23,42,.03);border-color:rgba(15,23,42,.12)}
`;

  const RP = 'html:not(#_oppR1):not(#_oppR2):not(#_oppR3)';
  const RPL = `${RP}[data-ag-cs-theme="light"]`;
  const RPG = `${RP}:not([data-opp-glass12="1"])`;
  const RPGL = `${RPG}[data-ag-cs-theme="light"]`;
  const RSB = ':is([data-testid="sidebar-split"] > div:first-child, .agy-sidebar)';
  const ROWS = ':is(.ag-prism-part-conv-row,[data-testid="conversation-row-sidebar"],.agy-sidebar-row)';
  const HDRS = ':is(.ag-prism-ag-header,[data-testid="section-header"],[data-testid="pinned-section-header"])';
  const REFINE_CSS = `
${RP}{--opp-acc:92,198,252;--opp-acc2:49,134,255;--opp-iris:155,114,203;--opp-hair:rgba(186,214,255,.08);--opp-ease:cubic-bezier(.16,1,.3,1)}
${RPL}{--opp-acc:2,132,199;--opp-acc2:37,99,235;--opp-iris:124,58,237;--opp-hair:rgba(15,23,42,.08)}
${RPG} ${RSB} ${HDRS}{isolation:isolate!important;min-height:26px!important;border-radius:8px!important;background-color:transparent!important;border:0!important;box-shadow:none!important}
${RPG} ${RSB} ${HDRS}::before{content:""!important;position:absolute!important;inset:0!important;z-index:-1!important;pointer-events:none!important;border:0!important;border-radius:8px!important;background-color:rgba(10,14,22,.74)!important;background-image:linear-gradient(90deg,rgba(var(--opp-acc),.07),transparent 70%)!important;backdrop-filter:blur(10px) saturate(1.2)!important;-webkit-backdrop-filter:blur(10px) saturate(1.2)!important;box-shadow:inset 0 -1px 0 rgba(var(--opp-acc),.12)!important}
${RP} ${RSB} .ag-prism-ag-title{font-size:10.5px!important;font-weight:600!important;letter-spacing:.06em!important;color:rgba(200,214,236,.66)!important}
${RP} ${RSB} .ag-prism-ag-title::before{content:""!important;display:inline-block!important;width:5px!important;height:5px!important;margin:0 7px 1px 1px!important;vertical-align:middle!important;transform:rotate(45deg)!important;border-radius:1px!important;background:linear-gradient(135deg,#5CC6FC,#3186FF)!important;box-shadow:0 0 6px rgba(92,198,252,.55)!important}
${RP} ${RSB} .ag-prism-part-proj-icon + .ag-prism-ag-title::before{display:none!important}
${RP} ${RSB} .ag-prism-ag-count{padding:1px 6px!important;border-radius:99px!important;line-height:14px!important;font-size:10px!important;opacity:1!important;background:rgba(var(--opp-acc),.12)!important;color:rgba(170,222,255,.9)!important}
${RP} ${RSB} ${ROWS}{border-radius:8px!important;transition:background-color .16s var(--opp-ease),box-shadow .16s var(--opp-ease),color .16s!important}
${RP} ${RSB} ${ROWS}:hover:not([data-selected="true"]){background-color:rgba(160,190,255,.055)!important;background-image:none!important}
${RP} ${RSB} ${ROWS}[data-selected="true"]{background-color:rgba(var(--opp-acc),.08)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.20),inset 0 1px 0 rgba(255,255,255,.06)!important;color:#EAF4FF!important}
${RP} ${RSB} ${ROWS}[data-selected="true"]:not([data-ag-cs-row-running="1"]){background-image:linear-gradient(90deg,rgba(var(--opp-acc),.16),rgba(var(--opp-acc2),.05) 62%,transparent)!important}
${RP} ${RSB} .ag-prism-part-conv-time{font-variant-numeric:tabular-nums!important;opacity:.5!important}
${RP} ${RSB} ${ROWS}[data-selected="true"] .ag-prism-part-conv-time{opacity:.85!important;color:rgba(170,222,255,.9)!important}
${RP} [data-testid="new-conversation-button"]{border-radius:9px!important;background:linear-gradient(90deg,rgba(var(--opp-acc),.13),rgba(var(--opp-acc2),.06))!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.24),inset 0 1px 0 rgba(255,255,255,.06)!important;color:#E6F3FF!important;transition:background .16s var(--opp-ease),box-shadow .16s var(--opp-ease)!important}
${RP} [data-testid="new-conversation-button"]:hover{background:linear-gradient(90deg,rgba(var(--opp-acc),.20),rgba(var(--opp-acc2),.10))!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.38),inset 0 1px 0 rgba(255,255,255,.08)!important}
${RP} kbd[data-testid="new-conversation-shortcut"]{background:rgba(8,12,20,.55)!important;border:1px solid rgba(var(--opp-acc),.22)!important;border-bottom-width:2px!important;border-radius:5px!important;color:rgba(190,226,255,.85)!important}
${RP} :is([data-testid="ag-sidebar-more-toggle"],[data-testid="settings-button"],[data-testid="sidebar-toggle"],[data-testid="sidebar-search-button"],[data-testid="app-logo-menu-trigger"],[data-testid="toggle-aux-sidebar"],[data-testid="pane-titlebar-toolbar"] .agy-button-icon-lg){border-radius:8px!important;transition:background-color .16s var(--opp-ease),box-shadow .16s var(--opp-ease),color .16s!important}
${RP} :is([data-testid="ag-sidebar-more-toggle"],[data-testid="settings-button"],[data-testid="sidebar-toggle"],[data-testid="sidebar-search-button"],[data-testid="app-logo-menu-trigger"],[data-testid="toggle-aux-sidebar"],[data-testid="pane-titlebar-toolbar"] .agy-button-icon-lg):hover{background-color:rgba(var(--opp-acc),.10)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.16)!important;color:#EAF4FF!important}
${RP} [data-testid="pane-titlebar-toolbar"] [data-testid="toggle-overview-panel"]{background-color:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;height:28px!important;width:28px!important;margin:0!important;border-radius:8px!important}
${RP} [data-testid="pane-titlebar-toolbar"] [data-testid="toggle-overview-panel"][aria-pressed="true"]{background-color:rgba(var(--opp-acc),.12)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.22)!important;color:#EAF4FF!important}
${RP} [data-testid="pane-titlebar-toolbar"] [data-testid="toggle-overview-panel"]:hover{background-color:rgba(var(--opp-acc),.16)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.28)!important;color:#EAF4FF!important}
${RP} ${RSB} div:has(> div > [data-testid="settings-button"]){box-shadow:inset 0 1px 0 var(--opp-hair)!important}
${RP} nav:has([data-testid="breadcrumb-segment"]) a[data-testid="breadcrumb-segment"]{color:rgba(200,214,236,.58)!important;transition:color .16s!important}
${RP} nav:has([data-testid="breadcrumb-segment"]) a[data-testid="breadcrumb-segment"]:hover{color:#9be3ff!important}
${RP} nav:has([data-testid="breadcrumb-segment"]) span[data-testid="breadcrumb-segment"]{color:#EEF5FF!important;font-weight:600!important}
${RP} nav:has([data-testid="breadcrumb-segment"]) li > span[class*="translate-y-px"]{opacity:.35!important}
${RP} [data-main-content-header]{box-shadow:inset 0 -1px 0 rgba(186,214,255,.06)!important}
${RPG} [data-testid="user-message-bubble"]{background-color:rgba(17,26,40,.72)!important;background-image:linear-gradient(155deg,rgba(var(--opp-acc),.15),rgba(var(--opp-acc2),.07) 55%,rgba(var(--opp-iris),.08))!important;border:1px solid rgba(var(--opp-acc),.24)!important;border-radius:16px 16px 6px 16px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 10px 28px -14px rgba(0,0,0,.7)!important}
${RPG} .agy-user-bubble-frame{border-radius:16px 16px 6px 16px!important}
${RP} [data-testid="conversation-view"] [data-testid="system-message-row"]{background:rgba(160,190,255,.03)!important;border:0!important;border-radius:6px!important;box-shadow:inset 2px 0 0 rgba(var(--opp-acc),.28)!important}
${RP} [data-testid="conversation-view"] :is([data-testid="thinking-collapsible-trigger"],button.group[aria-expanded]){border-radius:8px!important;transition:background-color .16s var(--opp-ease)!important}
${RP} [data-testid="conversation-view"] :is([data-testid="thinking-collapsible-trigger"],button.group[aria-expanded]):hover{background-color:rgba(var(--opp-acc),.07)!important}
${RP} [data-testid="conversation-view"] .inline-pill{background:rgba(var(--opp-acc),.09)!important;border-color:rgba(var(--opp-acc),.22)!important;color:#d6ecff!important;border-radius:6px!important}
${RPG} .surface-composer-card{border-radius:18px!important;border-color:rgba(186,214,255,.11)!important;background-color:rgba(14,20,32,.78)!important;background-image:linear-gradient(180deg,rgba(255,255,255,.055),rgba(var(--opp-acc),.025) 40%,transparent 75%)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 20px 48px -18px rgba(0,0,0,.78),0 2px 8px -2px rgba(0,0,0,.35)!important;transition:border-color .2s var(--opp-ease),box-shadow .2s var(--opp-ease)!important}
${RPG} .surface-composer-card:focus-within{border-color:rgba(var(--opp-acc),.40)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.10),0 0 0 3px rgba(var(--opp-acc),.10),0 20px 48px -18px rgba(0,0,0,.78)!important}
${RP} .agy-composer-footer{box-shadow:inset 0 1px 0 rgba(186,214,255,.06)!important}
${RP} .agy-composer-footer [data-testid="model-selector-trigger"]{border-radius:8px!important;background:rgba(255,255,255,.04)!important;transition:background-color .16s var(--opp-ease)!important}
${RP} .agy-composer-footer [data-testid="model-selector-trigger"]:hover{background:rgba(var(--opp-acc),.10)!important}
${RP} .agy-scroll-bottom{background:rgba(14,20,32,.82)!important;border:1px solid rgba(var(--opp-acc),.22)!important;border-radius:999px!important;backdrop-filter:blur(10px)!important;-webkit-backdrop-filter:blur(10px)!important;box-shadow:0 8px 20px -8px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.08)!important}
${RP} .agy-scroll-bottom:hover{border-color:rgba(var(--opp-acc),.40)!important}
${RP} [data-testid="custom-window-controls"]{top:var(--prism-workspace-pad,0px)!important;right:var(--prism-workspace-pad,0px)!important;height:46px!important;padding:4px 6px 0 0!important;box-sizing:border-box!important}
${RPG} [data-testid="custom-window-controls"]{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border-radius:0!important}
${RP}[data-prism-layout="islands"] [data-testid="custom-window-controls"]{height:47px!important;padding:5px 6px 0 0!important}
${RP} [data-testid="custom-window-controls"] :is([data-testid="window-control-minimize"],[data-testid="window-control-maximize"]){border-radius:8px!important}
${RP} [data-testid="custom-window-controls"] [data-testid="window-control-close"]{align-self:center!important;height:28px!important;width:28px!important;margin:0!important;padding:0!important;border-radius:8px!important}
${RP}[data-prism-layout="islands"] div:has(> div > [data-testid="toggle-aux-sidebar"]){padding-top:6px!important}
${RP}[data-prism-layout="islands"] [data-testid="aux-pane-split"]:has(> :last-child:is([style*="visibility: hidden"],[style*="visibility:hidden"])) > div:nth-child(2){width:0px!important}
${RP}[data-prism-layout="islands"] [data-testid="aux-pane-split"] > :last-child:is([style*="visibility: hidden"],[style*="visibility:hidden"]){border-width:0px!important;box-shadow:none!important}
${RPGL} ${RSB} ${HDRS}::before{background-color:rgba(248,250,252,.84)!important}
${RPL} ${RSB} .ag-prism-ag-title{color:rgba(15,23,42,.55)!important}
${RPL} ${RSB} .ag-prism-ag-count{color:#0369a1!important}
${RPL} ${RSB} ${ROWS}:hover:not([data-selected="true"]){background-color:rgba(15,23,42,.05)!important}
${RPL} ${RSB} ${ROWS}[data-selected="true"]{color:#0f172a!important}
${RPL} ${RSB} ${ROWS}[data-selected="true"] .ag-prism-part-conv-time{color:#0369a1!important}
${RPL} [data-testid="new-conversation-button"]{color:#0c4a6e!important}
${RPL} kbd[data-testid="new-conversation-shortcut"]{background:#fff!important;color:#0369a1!important}
${RPL} :is([data-testid="ag-sidebar-more-toggle"],[data-testid="settings-button"],[data-testid="sidebar-toggle"],[data-testid="sidebar-search-button"],[data-testid="app-logo-menu-trigger"],[data-testid="toggle-aux-sidebar"],[data-testid="pane-titlebar-toolbar"] .agy-button-icon-lg):hover{color:#0f172a!important}
${RPL} [data-testid="pane-titlebar-toolbar"] [data-testid="toggle-overview-panel"][aria-pressed="true"]{background-color:rgba(var(--opp-acc),.14)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.28)!important;color:#0f172a!important}
${RPL} [data-testid="pane-titlebar-toolbar"] [data-testid="toggle-overview-panel"]:hover{background-color:rgba(var(--opp-acc),.18)!important;box-shadow:inset 0 0 0 1px rgba(var(--opp-acc),.34)!important;color:#0f172a!important}
${RPL} nav:has([data-testid="breadcrumb-segment"]) a[data-testid="breadcrumb-segment"]{color:rgba(15,23,42,.55)!important}
${RPL} nav:has([data-testid="breadcrumb-segment"]) a[data-testid="breadcrumb-segment"]:hover{color:#0369a1!important}
${RPL} nav:has([data-testid="breadcrumb-segment"]) span[data-testid="breadcrumb-segment"]{color:#0f172a!important}
${RPL} [data-main-content-header]{box-shadow:inset 0 -1px 0 rgba(15,23,42,.08)!important}
${RPGL} [data-testid="user-message-bubble"]{background-color:rgba(255,255,255,.86)!important;box-shadow:inset 0 1px 0 #fff,0 8px 22px -12px rgba(15,23,42,.18)!important}
${RPL} [data-testid="conversation-view"] [data-testid="system-message-row"]{background:rgba(15,23,42,.03)!important}
${RPL} [data-testid="conversation-view"] .inline-pill{color:#075985!important}
${RPGL} .surface-composer-card{background-color:rgba(255,255,255,.88)!important;border-color:rgba(15,23,42,.10)!important;box-shadow:inset 0 1px 0 #fff,0 14px 36px -16px rgba(15,23,42,.25)!important}
${RPGL} .surface-composer-card:focus-within{border-color:rgba(var(--opp-acc),.45)!important;box-shadow:inset 0 1px 0 #fff,0 0 0 3px rgba(var(--opp-acc),.14),0 14px 36px -16px rgba(15,23,42,.25)!important}
${RPL} .agy-composer-footer{box-shadow:inset 0 1px 0 rgba(15,23,42,.08)!important}
${RPL} .agy-composer-footer [data-testid="model-selector-trigger"]{background:rgba(15,23,42,.04)!important}
${RPL} .agy-scroll-bottom{background:rgba(255,255,255,.92)!important}
`;

  function createBridge() {
    let nextId = 1;
    const pending = new Map();
    G.__agPrismPlusResolve = (id, res) => {
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      clearTimeout(entry.timer);
      entry.resolve(res);
    };
    const call = (payload, timeoutMs = 10000) => {
      const fn = typeof G[PLUS_BINDING] === 'function' ? G[PLUS_BINDING] : null;
      if (!fn) return Promise.resolve({ ok: false, offline: true, error: 'plus_bridge_offline' });
      const id = nextId++;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          resolve({ ok: false, timeout: true, error: 'plus_rpc_timeout' });
        }, timeoutMs);
        pending.set(id, { resolve, timer });
        try {
          fn(JSON.stringify({ id, ...(payload && typeof payload === 'object' ? payload : {}) }));
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          resolve({ ok: false, error: err?.message || String(err) });
        }
      });
    };
    return {
      call,
      dispose() {
        for (const entry of pending.values()) {
          clearTimeout(entry.timer);
          entry.resolve({ ok: false, disposed: true });
        }
        pending.clear();
      },
    };
  }

  function classifyModelLabel(text) {
    const s = String(text || '').trim().toLowerCase();
    if (!s) return 'other';
    if (/\b(?:gemini|neon|carbon|hydrogen|argon|helium)\b/.test(s)) return 'gemini';
    return 'other';
  }

  function classifyQuotaGroupKind(g) {
    if (!g || typeof g !== 'object') return 'other';
    const w = g.windows;
    const match = (s, allowFallbackArgon) => {
      if (!s) return '';
      if (!allowFallbackArgon && /argon|wtu/i.test(s)) return 'argon';
      if (/\b3p\b|claude|anthropic|gpt|openai/i.test(s)) return 'claude';
      if (/gemini|google/i.test(s)) return 'gemini';
      if (allowFallbackArgon && /argon|wtu/i.test(s)) return 'argon';
      return '';
    };
    const primary = [
      g.id,
      g.groupId,
      g.name,
      g.label,
      g.displayName,
      w?.['5h']?.id || g.fiveHour?.id,
      w?.weekly?.id || g.weekly?.id,
    ].join(' ');
    return match(primary, false) || (g.description && match(g.description, true)) || 'other';
  }

  function classifyModelFamily(modelName) {
    const ms = String(modelName || '').toLowerCase();
    if (!ms) return '';
    if (/argon/.test(ms)) return 'argon';
    if (/claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b/.test(ms)) return 'claude';
    if (/gemini|google|carbon|hydrogen|neon|pro|flash/.test(ms)) return 'gemini';
    return '';
  }

  function extractFiveHourWindow(g) {
    if (!g || typeof g !== 'object') return null;
    const w5 = (g.windows && typeof g.windows === 'object' ? g.windows['5h'] : null) || g.fiveHour || null;
    if (!w5 || typeof w5 !== 'object') return null;
    if (w5.available === false || w5.disabled === true) return null;
    if (w5.expired === true) {
      return {
        remaining: 1,
        pct: 100,
        resetAt: w5.resetAt ?? w5.resetTime ?? null,
      };
    }
    const raw = w5.remaining ?? w5.remainingFraction;
    const isNum =
      typeof raw === 'number' ||
      (typeof raw === 'string' && /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw.trim()));
    if (!isNum) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    const remaining = Math.max(0, Math.min(1, n));
    return {
      remaining,
      pct: Math.round(remaining * 100),
      resetAt: w5.resetAt ?? w5.resetTime ?? null,
    };
  }

  function pickActiveFiveHourGroup(groups, modelName) {
    const list = Array.isArray(groups) ? groups.filter((g) => g && typeof g === 'object') : [];
    if (!list.length) return null;
    const byKind = (k) => list.find((g) => classifyQuotaGroupKind(g) === k) || null;
    const fam = classifyModelFamily(modelName);
    let picked = null;
    if (fam === 'argon') {
      picked = byKind('argon') || byKind('gemini');
    } else if (fam === 'claude') {
      picked = byKind('claude');
    } else if (fam === 'gemini') {
      picked = byKind('gemini') || byKind('argon');
    }
    return picked || list.find((g) => extractFiveHourWindow(g) !== null) || list[0];
  }

  function formatHakimiTokens(n) {
    if (n === null || n === undefined || n === '') return '—';
    const v = Number(n);
    if (!Number.isFinite(v) || v < 0) return '—';
    if (v >= 1e6) return `${(v / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(v));
  }

  function createCrystalSvg(doc) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const p1 = doc.createElementNS(NS, 'polygon');
    p1.setAttribute('points', '12,2 21,9 12,22 3,9');
    p1.setAttribute('stroke', 'currentColor');
    p1.setAttribute('stroke-width', '1.8');
    p1.setAttribute('stroke-linejoin', 'round');
    const p2 = doc.createElementNS(NS, 'polyline');
    p2.setAttribute('points', '3,9 12,13 21,9');
    p2.setAttribute('stroke', 'currentColor');
    p2.setAttribute('stroke-width', '1.4');
    svg.appendChild(p1);
    svg.appendChild(p2);
    return svg;
  }

  function mountPrismPlus(initialCfg) {
    const doc = G.document;
    if (!doc || !doc.documentElement) {
      return {
        sync() {},
        destroy() {},
        getState: () => ({ destroyed: true }),
      };
    }

    const existing = G.__agPrismPlus;
    if (existing && !existing.getState?.()?.destroyed && typeof existing.sync === 'function') {
      existing.sync(initialCfg);
      return existing;
    }

    const bridge = (G.__agPrismPlusBridge = createBridge());

    let destroyed = false;
    let cfg = { ...(G.__agPrism?.getState?.()?.cfg || initialCfg || {}) };
    let activeTab = 'appearance';
    let modalOpen = false;
    let activeModelCategory = 'gemini';
    let weatherState = { ok: false, city: cfg.weatherCity || '西安', day: cfg.weatherDay === 'tomorrow' ? 'tomorrow' : 'today', data: null, timer: null, retryTimer: null };
    let hakimiCollapsed = false;
    let hakimiSleepy = false;
    let hakimiBusySinceDoneAt = 0;
    let hakimiWasBusy = false;
    let hakimiBubbleTimer = null;
    let hakimiBubbleActive = false;
    let hakimiTimer = null;
    let hakimiTick = 0;
    let hakimiAssetBundle = null;
    let hakimiLoadingOutfit = '';
    let hakimiActiveOutfit = '';
    let hakimiPose = '';
    let hakimiHovered = false;
    let hakimiMetricsSeq = 0;
    let hakimiSyncPollTimer = null;
    let hakimiMetrics = { model: '', groups: [], todayTokens: null, loaded: false, syncing: false };
    let hakimiLayoutState = { centerX: 0, shiftX: 0, imgW: 110, imgH: 90, bottomPx: 8 };
    let domMo = null;
    let composerRo = null;
    let observedComposerEl = null;
    let observedComposerRect = null;
    let observedComposerRectAt = 0;
    let observedComposerWinW = 0;
    let observedComposerWinH = 0;
    let syncScheduled = false;
    let domSyncTimer = null;
    let lastDomSyncAt = 0;
    let glassSaveTimer = null;
    let pendingGlassSerialized = null;
    let pendingGlassSyncFlag = false;
    let selectedGlassRegion = 'sidebar';
    const glassEngine = G.__agPrismGlass12Engine || null;
    const glass12Ctrl = glassEngine ? glassEngine.createGlass12Controller({ doc, win: G }) : null;
    if (glass12Ctrl) {
      G.__agPrismGlass12 = glass12Ctrl;
    }
    let glassCfg = glassEngine
      ? glassEngine.parseGlass12ConfigJson(cfg.glass12Config, cfg)
      : { enabled: cfg.sidebarLiquidGlass !== false && cfg.sidebarLiquidGlass !== 'off', preset: 'islands', layoutMode: 'islands', sidebarListStyle: 'capsule', glassSurfaces: true, borders: 'on', shadows: true, glassOpacity: 0.72, glassBlur: 16, leftCornerRadius: 'auto', rightCornerRadius: 'auto', regions: {} };
    let syncGlass12Ui = null;

    const cleanups = [];
    const on = (target, ev, fn, opts) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(ev, fn, opts);
      cleanups.push(() => {
        try {
          target.removeEventListener(ev, fn, opts);
        } catch {}
      });
    };

    const ensureStyle = () => {
      if (destroyed) return;
      if (!doc.getElementById(STYLE_ID)) {
        const st = doc.createElement('style');
        st.id = STYLE_ID;
        st.textContent = PLUS_CSS;
        (doc.head || doc.documentElement).appendChild(st);
      }
      if (!doc.getElementById(REFINE_STYLE_ID)) {
        const rf = doc.createElement('style');
        rf.id = REFINE_STYLE_ID;
        rf.setAttribute('data-opp-owned', '1');
        rf.textContent = REFINE_CSS;
        (doc.head || doc.documentElement).appendChild(rf);
      }
    };

    const markOwned = (el) => {
      if (!el || typeof el.setAttribute !== 'function') return el;
      el.setAttribute('data-opp-owned', '1');
      el.setAttribute('data-ag-i18n-skip', '1');
      el.setAttribute('data-ag-no-i18n', '');
      return el;
    };

    const syncSidebarLiquidGlassAttr = (val) => {
      const on = val !== undefined ? val !== false && val !== 'off' : cfg.sidebarLiquidGlass !== false && cfg.sidebarLiquidGlass !== 'off';
      doc.documentElement?.setAttribute?.('data-ag-cs-sidebar-glass', on ? '1' : '0');
    };

    const flushPendingGlassPersist = () => {
      const s = pendingGlassSerialized;
      const syncFlag = pendingGlassSyncFlag;
      pendingGlassSerialized = null;
      pendingGlassSyncFlag = false;
      if (s === null) return;
      if (syncFlag) {
        const fn = typeof G.__agPrismSetting === 'function' ? G.__agPrismSetting : null;
        if (fn) {
          try {
            fn(JSON.stringify({ action: 'patch-batch', entries: { glass12Config: s, sidebarLiquidGlass: Boolean(glassCfg.enabled) } }));
          } catch {}
        }
        if (typeof G.__agPrism?.sync === 'function') {
          try { G.__agPrism.sync({ glass12Config: s, sidebarLiquidGlass: Boolean(glassCfg.enabled) }); } catch {}
        }
      } else {
        saveSetting('glass12Config', s);
      }
    };

    const applyGlass12Now = (nextGlassCfg, opts = {}) => {
      if (glassEngine && nextGlassCfg) {
        glassCfg = glassEngine.sanitizeGlass12Config(nextGlassCfg, cfg);
      } else if (nextGlassCfg) {
        glassCfg = nextGlassCfg;
      }
      if (glass12Ctrl) {
        glass12Ctrl.apply(glassCfg, cfg);
      }
      syncSidebarLiquidGlassAttr(glassCfg.enabled);
      if (typeof syncGlass12Ui === 'function') {
        try { syncGlass12Ui(); } catch {}
      }
      if (opts.persist) {
        const serialized = glassEngine ? JSON.stringify(glassEngine.compactGlass12Config(glassCfg)) : JSON.stringify(glassCfg);
        cfg = { ...cfg, glass12Config: serialized, sidebarLiquidGlass: Boolean(glassCfg.enabled) };
        pendingGlassSerialized = serialized;
        pendingGlassSyncFlag = Boolean(opts.syncSidebarFlag);
        if (opts.immediate) {
          if (glassSaveTimer) {
            clearTimeout(glassSaveTimer);
            glassSaveTimer = null;
          }
          flushPendingGlassPersist();
        } else {
          if (glassSaveTimer) clearTimeout(glassSaveTimer);
          glassSaveTimer = setTimeout(() => {
            glassSaveTimer = null;
            if (destroyed) return;
            flushPendingGlassPersist();
          }, 180);
          glassSaveTimer?.unref?.();
        }
      }
    };

    const saveSetting = (key, value) => {
      cfg = { ...cfg, [key]: value };
      const fn = typeof G.__agPrismSetting === 'function' ? G.__agPrismSetting : null;
      if (fn) {
        try {
          fn(JSON.stringify({ key, value }));
        } catch {}
      }
      if (typeof G.__agPrism?.sync === 'function') {
        try {
          G.__agPrism.sync({ [key]: value });
        } catch {}
      }
      if (glass12Ctrl && (key === 'themeOverride' || key === 'cornerStyle' || key === 'palette' || key === 'lightPreset')) {
        try {
          glassCfg = glassEngine ? glassEngine.sanitizeGlass12Config(glassCfg, cfg) : glassCfg;
          glass12Ctrl.apply(glassCfg, cfg);
        } catch {}
      }
    };

    const isZh = () => {
      const l = String(cfg.language || cfg.lang || doc.documentElement.getAttribute('data-ag-prism-lang') || '').toLowerCase();
      if (!l || l === 'auto') return true;
      return l.startsWith('zh');
    };

    // ── 1. Weather Capsule & Launcher ────────────────────────────────────────
    const formatWeatherButton = () => {
      const btn = doc.getElementById(WEATHER_ID);
      if (!btn) return;
      const show = cfg.showWeather !== false;
      if (Boolean(btn.hidden) !== !show) btn.hidden = !show;
      if (!show) {
        btn._oppWeatherKey = '';
        return;
      }
      const day = weatherState.day === 'tomorrow' ? 'tomorrow' : 'today';
      const dayText = day === 'tomorrow' ? '明天' : '今天';
      const payload = weatherState.data;
      const forecast = payload && (day === 'tomorrow' ? payload.tomorrow : payload.today);
      const cityLabel = (payload && payload.city) || weatherState.city || '西安';
      const iconText = forecast?.icon || '🌤️';
      const tempText = forecast && Number.isFinite(forecast.temp)
        ? `${forecast.temp}°C ${forecast.text || ''}`.trim()
        : (payload?.error ? '离线' : '加载中…');
      let nextTitle;
      if (payload?.today && payload?.tomorrow) {
        const t0 = payload.today;
        const t1 = payload.tomorrow;
        const hiLo0 = Number.isFinite(t0.tempMin) && Number.isFinite(t0.tempMax) ? ` (${t0.tempMin}~${t0.tempMax}°C)` : '';
        const hiLo1 = Number.isFinite(t1.tempMin) && Number.isFinite(t1.tempMax) ? ` ${t1.tempMin}~${t1.tempMax}°C` : '';
        const hum = Number.isFinite(t0.humidity) ? ` · 湿度 ${t0.humidity}%` : '';
        nextTitle = `${cityLabel}天气\n今天: ${t0.icon} ${t0.text} ${t0.temp ?? '--'}°C${hiLo0}${hum}\n明天: ${t1.icon} ${t1.text}${hiLo1}\n\n左键切换今天/明天 · 右键或 Shift+左键刷新`;
      } else {
        nextTitle = `${cityLabel}天气 · 左键切换今天/明天 · 右键刷新`;
      }
      const weatherKey = `${day}|${cityLabel}|${iconText}|${tempText}|${nextTitle}`;
      const childCount = typeof btn.childElementCount === 'number' ? btn.childElementCount : (btn.children?.length || 0);
      if (btn._oppWeatherKey === weatherKey && childCount === 4) return;

      if (btn.getAttribute?.('data-day') !== day) btn.setAttribute('data-day', day);
      btn.textContent = '';

      const iconSpan = doc.createElement('span');
      iconSpan.textContent = iconText;
      const citySpan = doc.createElement('span');
      citySpan.textContent = cityLabel;
      const daySpan = doc.createElement('span');
      daySpan.className = 'opp-w-day';
      daySpan.textContent = dayText;
      const tempSpan = doc.createElement('span');
      tempSpan.textContent = tempText;

      btn.appendChild(iconSpan);
      btn.appendChild(citySpan);
      btn.appendChild(daySpan);
      btn.appendChild(tempSpan);

      if (btn.title !== nextTitle) btn.title = nextTitle;
      btn._oppWeatherKey = weatherKey;
    };

    const fetchWeather = async (force = false) => {
      if (destroyed || cfg.showWeather === false) return;
      const city = String(cfg.weatherCity || weatherState.city || '西安').trim() || '西安';
      weatherState.city = city;
      const day = cfg.weatherDay === 'tomorrow' ? 'tomorrow' : 'today';
      weatherState.day = day;
      const res = await bridge.call({ action: 'get-weather', city, day, force: Boolean(force) }, 10000);
      if (destroyed) return;
      if (res && res.ok) {
        weatherState.ok = true;
        weatherState.data = res;
        if (weatherState.retryTimer) {
          clearTimeout(weatherState.retryTimer);
          weatherState.retryTimer = null;
        }
      } else {
        weatherState.ok = false;
        weatherState.data = { error: res?.error || 'weather_error' };
        if (!weatherState.retryTimer) {
          weatherState.retryTimer = setTimeout(() => {
            weatherState.retryTimer = null;
            if (!destroyed && cfg.showWeather !== false && !weatherState.ok) {
              void fetchWeather(true);
            }
          }, 15000);
          weatherState.retryTimer?.unref?.();
        }
      }
      formatWeatherButton();
      refreshWeatherPreviewInModal();
    };

    const anchorTitleButtons = () => {
      if (destroyed) return;
      const eg = doc.getElementById(TOPBAR_GROUP_ID);
      const el = doc.getElementById(LAUNCHER_ID);
      const ew = doc.getElementById(WEATHER_ID);
      if (
        eg && eg.isConnected !== false &&
        el && el.parentElement === eg &&
        ew && ew.parentElement === eg &&
        eg.parentElement?.getAttribute?.('data-testid') === 'pane-titlebar-toolbar' &&
        eg.parentElement.firstChild === eg
      ) {
        formatWeatherButton();
        return;
      }
      const winW = Number(G.innerWidth) || 1280;
      const isElInView = (el) => {
        if (!el || el.hidden === true || el.getAttribute?.('aria-hidden') === 'true') return false;
        const r = el.getBoundingClientRect?.();
        if (!r) return true;
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < winW;
      };
      const paneToolbars =
        typeof doc.querySelectorAll === 'function'
          ? Array.from(doc.querySelectorAll('[data-testid="pane-titlebar-toolbar"]') || [])
          : [doc.querySelector?.('[data-testid="pane-titlebar-toolbar"]')].filter(Boolean);
      const paneToolbar = paneToolbars.find((el) => isElInView(el)) || paneToolbars[0] || null;
      const searchBtn = doc.querySelector?.('[data-testid="sidebar-search-button"]');
      const searchGroup = searchBtn?.parentElement && isElInView(searchBtn) ? searchBtn.parentElement : null;
      const legacyBar = doc.querySelector?.('[data-testid="title-menu-bar"]');
      if (!paneToolbar && !searchGroup && !legacyBar) return;

      let launcher = doc.getElementById(LAUNCHER_ID);
      if (!launcher) {
        launcher = markOwned(doc.createElement('button'));
        launcher.id = LAUNCHER_ID;
        launcher.type = 'button';
        launcher.title = 'Obsidian Prism Plus 设置 (Alt+Shift+T)';
        launcher.appendChild(createCrystalSvg(doc));
        const txt = doc.createElement('span');
        txt.textContent = 'Obsidian+';
        launcher.appendChild(txt);
        launcher.addEventListener('click', (ev) => {
          ev.stopPropagation();
          toggleModal();
        });
      }

      let weatherBtn = doc.getElementById(WEATHER_ID);
      if (!weatherBtn) {
        weatherBtn = markOwned(doc.createElement('button'));
        weatherBtn.id = WEATHER_ID;
        weatherBtn.type = 'button';
        weatherBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (ev.shiftKey) {
            void fetchWeather(true);
            return;
          }
          const nextDay = weatherState.day === 'tomorrow' ? 'today' : 'tomorrow';
          weatherState.day = nextDay;
          saveSetting('weatherDay', nextDay);
          formatWeatherButton();
          refreshWeatherPreviewInModal();
          if (!weatherState.ok || !weatherState.data?.today) void fetchWeather(true);
        });
        weatherBtn.addEventListener('contextmenu', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          void fetchWeather(true);
        });
      }

      if (paneToolbar || searchGroup) {
        let group = doc.getElementById(TOPBAR_GROUP_ID);
        if (!group) {
          group = markOwned(doc.createElement('div'));
          group.id = TOPBAR_GROUP_ID;
        }
        if (launcher.parentElement !== group) group.appendChild(launcher);
        if (weatherBtn.parentElement !== group) group.appendChild(weatherBtn);
        if (paneToolbar) {
          if (group.parentElement !== paneToolbar || paneToolbar.firstChild !== group) {
            paneToolbar.insertBefore(group, paneToolbar.firstChild || null);
          }
        } else if (searchGroup) {
          if (group.parentElement !== searchGroup) {
            searchGroup.appendChild(group);
          }
        }
      } else if (legacyBar) {
        doc.getElementById(TOPBAR_GROUP_ID)?.remove?.();
        const children = Array.from(legacyBar.children || []);
        let anchor = doc.getElementById('agy-inline-theme-btn');
        if (!anchor || anchor.parentElement !== legacyBar) {
          anchor = children.find((el) => el !== launcher && el !== weatherBtn && /^(Google|Claude|Default)$/i.test(String(el.textContent || '').trim())) || null;
        }
        if (anchor && anchor.parentElement === legacyBar) {
          if (launcher.previousElementSibling !== anchor) {
            legacyBar.insertBefore(launcher, anchor.nextSibling);
          }
          if (weatherBtn.previousElementSibling !== launcher) {
            legacyBar.insertBefore(weatherBtn, launcher.nextSibling);
          }
        } else {
          if (launcher.parentElement !== legacyBar) legacyBar.appendChild(launcher);
          if (weatherBtn.parentElement !== legacyBar) legacyBar.appendChild(weatherBtn);
        }
      }

      formatWeatherButton();
    };

    // ── 2. Unified Settings Modal (Alt+Shift+T) ──────────────────────────────
    let weatherPreviewEl = null;
    let cityInputEl = null;
    let splashInfoEl = null;
    let splashFeedbackEl = null;
    let switchTabRef = null;
    let nekoSettingsCtrl = null;
    let nekoToastEl = null;
    let nekoToastTimer = null;

    function showModalToast(msg) {
      if (!msg || !nekoToastEl) return;
      nekoToastEl.textContent = String(msg);
      nekoToastEl.hidden = false;
      if (nekoToastTimer) clearTimeout(nekoToastTimer);
      nekoToastTimer = setTimeout(() => {
        nekoToastTimer = null;
        if (nekoToastEl) nekoToastEl.hidden = true;
      }, 2400);
    }

    async function refreshSplashStatusInModal() {
      if (!splashInfoEl) return;
      const res = await bridge.call({ action: 'get-splash-launcher-status' }, 5000);
      if (destroyed || !splashInfoEl) return;
      if (res && res.ok) {
        const badge = res.available ? '已就绪（静音版）' : '未检测到可执行文件';
        splashInfoEl.textContent = `${badge} · ${res.exePath || res.dirPath || ''}`;
      } else {
        splashInfoEl.textContent = `状态未知（${res?.error || 'bridge_offline'}）`;
      }
    }

    function refreshWeatherPreviewInModal() {
      if (!weatherPreviewEl) return;
      const p = weatherState.data;
      if (p?.today && p?.tomorrow) {
        const hiLo0 = Number.isFinite(p.today.tempMin) && Number.isFinite(p.today.tempMax) ? ` (${p.today.tempMin}~${p.today.tempMax}°C)` : '';
        const hiLo1 = Number.isFinite(p.tomorrow.tempMin) && Number.isFinite(p.tomorrow.tempMax) ? ` ${p.tomorrow.tempMin}~${p.tomorrow.tempMax}°C` : '';
        weatherPreviewEl.textContent = `${p.city} · 今天: ${p.today.icon} ${p.today.text} ${p.today.temp ?? '--'}°C${hiLo0} ｜ 明天: ${p.tomorrow.icon} ${p.tomorrow.text}${hiLo1}`;
      } else if (p?.error) {
        weatherPreviewEl.textContent = `天气获取失败: ${p.error}`;
      } else {
        weatherPreviewEl.textContent = `当前城市: ${weatherState.city || '西安'}（等待同步天气数据…）`;
      }
    }

    const segControllers = [];

    function buildSegRow(parent, title, desc, key, options, onAfterPick) {
      const row = doc.createElement('div');
      row.className = 'opp-row';
      const left = doc.createElement('div');
      const lbl = doc.createElement('div');
      lbl.className = 'opp-row-lbl';
      lbl.textContent = title;
      left.appendChild(lbl);
      if (desc) {
        const d = doc.createElement('div');
        d.className = 'opp-row-desc';
        d.textContent = desc;
        left.appendChild(d);
      }
      const seg = doc.createElement('div');
      seg.className = 'opp-seg';
      const btns = options.map(([val, label]) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'opp-seg-btn';
        b.textContent = label;
        b.setAttribute('data-val', String(val));
        b.addEventListener('click', () => {
          saveSetting(key, val);
          syncAllSegs();
          if (typeof onAfterPick === 'function') onAfterPick(val);
        });
        seg.appendChild(b);
        return { btn: b, val };
      });
      segControllers.push(() => {
        const cur = cfg[key];
        for (const item of btns) {
          item.btn.setAttribute('data-active', item.val === cur ? '1' : '0');
        }
      });
      row.appendChild(left);
      row.appendChild(seg);
      parent.appendChild(row);
    }

    function syncAllSegs() {
      for (const fn of segControllers) {
        try {
          fn();
        } catch {}
      }
    }

    function ensureModal() {
      let backdrop = doc.getElementById(MODAL_ID);
      if (backdrop) return backdrop;

      backdrop = markOwned(doc.createElement('div'));
      backdrop.id = MODAL_ID;
      backdrop.hidden = true;
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');

      const modal = doc.createElement('div');
      modal.className = 'opp-modal';
      modal.addEventListener('click', (ev) => ev.stopPropagation());

      const hdr = doc.createElement('div');
      hdr.className = 'opp-modal-hdr';
      const titleWrap = doc.createElement('div');
      titleWrap.className = 'opp-modal-title-wrap';
      titleWrap.appendChild(createCrystalSvg(doc));
      const titleSpan = doc.createElement('span');
      titleSpan.textContent = 'Obsidian Prism Plus 设置';
      const verBadge = doc.createElement('span');
      verBadge.className = 'opp-modal-ver';
      verBadge.textContent = 'v2.3.0';
      const badge = doc.createElement('span');
      badge.className = 'opp-modal-badge';
      badge.textContent = 'Alt+Shift+T';
      titleWrap.appendChild(titleSpan);
      titleWrap.appendChild(verBadge);
      titleWrap.appendChild(badge);
      const closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'opp-modal-close';
      closeBtn.textContent = '×';
      closeBtn.title = '关闭 (Esc)';
      closeBtn.addEventListener('click', () => closeModal());
      hdr.appendChild(titleWrap);
      hdr.appendChild(closeBtn);
      modal.appendChild(hdr);

      const tabsBar = doc.createElement('div');
      tabsBar.className = 'opp-tabs';
      const tabDefs = [
        ['appearance', '外观与动效'],
        ['components', '工作区增强'],
        ['glass12', '液态玻璃'],
        ['weather', '顶部天气'],
        ['nekoPet', '伴侣桌宠'],
      ];
      const body = doc.createElement('div');
      body.className = 'opp-modal-body';

      const panes = {};
      const tabBtns = [];
      let nekoSlotEl = null;

      const ensureNekoSettingsRendered = () => {
        if (!nekoSlotEl) return;
        const nekoMod = G.__agPrismNekoSettingsUi || (typeof window !== 'undefined' ? window.__agPrismNekoSettingsUi : null);
        if (!nekoMod || typeof nekoMod.render !== 'function') return;
        if (!nekoSettingsCtrl) {
          nekoSettingsCtrl = nekoMod.render(nekoSlotEl, {
            doc,
            win: G,
            cfg,
            callBridge: (payload, timeoutMs) => bridge.call(payload, timeoutMs || 15000),
            patchSetting: (key, val) => {
              saveSetting(key, val);
              syncAllSegs();
            },
            getNekoPet: () => G.__agPrismNekoPet || (typeof window !== 'undefined' ? window.__agPrismNekoPet : null),
            showToast: showModalToast,
          });
        } else {
          nekoSettingsCtrl?.syncCfg?.(cfg);
          nekoSettingsCtrl?.refresh?.();
        }
      };

      const switchTab = (tabId) => {
        const aliasTab = tabId === 'translateWeather' ? 'weather' : tabId;
        const resolvedTab = panes[aliasTab] ? aliasTab : 'appearance';
        activeTab = resolvedTab;
        for (const [id, b] of tabBtns) {
          b.setAttribute('data-active', id === resolvedTab ? '1' : '0');
        }
        for (const [id, p] of Object.entries(panes)) {
          p.hidden = id !== resolvedTab;
          if (p.style) p.style.display = id === resolvedTab ? 'flex' : 'none';
        }
        if (resolvedTab === 'components') {
          void refreshSplashStatusInModal();
        } else if (resolvedTab === 'nekoPet') {
          ensureNekoSettingsRendered();
        }
      };
      switchTabRef = switchTab;

      for (const [id, label] of tabDefs) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'opp-tab-btn';
        b.textContent = label;
        b.addEventListener('click', () => switchTab(id));
        tabsBar.appendChild(b);
        tabBtns.push([id, b]);

        const pane = doc.createElement('div');
        pane.style.cssText = 'display:flex;flex-direction:column;gap:10px';
        panes[id] = pane;
        body.appendChild(pane);
      }

      // Tab 1: Appearance & Motion
      {
        const p = panes.appearance;
        const secTheme = doc.createElement('div');
        secTheme.className = 'opp-sec';
        const st = doc.createElement('div');
        st.className = 'opp-sec-title';
        st.textContent = '主题与语言';
        secTheme.appendChild(st);
        buildSegRow(secTheme, '主色板', '深空黑曜、暖雪花石或跟随宿主配色', 'palette', [
          ['obsidian', '深空黑曜'],
          ['warm', '暖雪花石'],
          ['host', '跟随宿主'],
        ]);
        buildSegRow(secTheme, '亮暗模式', '同步切换顶栏与主界面表面明暗', 'themeOverride', [
          ['auto', '自动'],
          ['dark', '深色'],
          ['light', '浅色'],
        ]);
        buildSegRow(secTheme, '浅色材质', '浅色外观下的光学材质预设', 'lightPreset', [
          ['crystal', '日间水晶'],
          ['alabaster', '暖白雪花石'],
        ]);
        buildSegRow(secTheme, '界面汉化', '简体中文界面本地化（含多智能体协作面板）', 'hostLocalization', [
          ['auto', '自动'],
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        buildSegRow(secTheme, '目标语言', '用于宿主界面本地化与插件提示语种', 'language', [
          ['zh-CN', '简体中文'],
          ['zh-TW', '繁體中文'],
          ['en', 'English'],
          ['auto', '自动'],
        ]);
        p.appendChild(secTheme);

        const secOpt = doc.createElement('div');
        secOpt.className = 'opp-sec';
        const so = doc.createElement('div');
        so.className = 'opp-sec-title';
        so.textContent = '光学与动效';
        secOpt.appendChild(so);
        buildSegRow(secOpt, '星芒亮度', '调整深色模式下棱镜光晕与星芒亮度', 'darkAura', [
          ['subtle', '柔和'],
          ['balanced', '均衡'],
          ['vivid', '璀璨'],
        ]);
        buildSegRow(secOpt, '页面星芒波纹', '在对话与设置等页面启用交互星芒波纹', 'convRipple', [
          ['off', '关闭'],
          ['subtle', '柔和'],
          ['medium', '标准'],
          ['full', '完整'],
        ]);
        buildSegRow(secOpt, '动效强度', '控制弹簧阻尼、流式排版与平滑光标', 'motionLevel', [
          ['ultra', '极致'],
          ['standard', '标准'],
          ['subtle', '柔和'],
          ['off', '关闭'],
        ]);
        buildSegRow(secOpt, '环境光强度', '设为 0% 可随时静默光晕层', 'ambientIntensity', [
          ['100', '100%'],
          ['70', '70%'],
          ['35', '35%'],
          ['0', '0%'],
        ]);
        buildSegRow(secOpt, '主页星芒光晕', '控制新建对话主页底部星芒地平线光晕', 'homeGlow', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(secOpt, '平滑光标', '丝滑光学输入光标尾迹', 'smoothCaret', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        p.appendChild(secOpt);
      }

      // Tab 2: Workspace Enhancements
      {
        const p = panes.components;
        const secCore = doc.createElement('div');
        secCore.className = 'opp-sec';
        const sc = doc.createElement('div');
        sc.className = 'opp-sec-title';
        sc.textContent = '对话与效率';
        secCore.appendChild(sc);

        buildSegRow(secCore, '底栏状态与提醒胶囊', '输入框底部显示上下文占比、生成速度、报错等待与一键压缩', 'capsuleDeckEnabled', [
          [true, '开启'],
          [false, '关闭'],
        ]);

        const capFold = doc.createElement('details');
        capFold.className = 'opp-fold';
        const capSum = doc.createElement('summary');
        capSum.className = 'opp-fold-sum';
        capSum.textContent = '底栏显示明细与告警阈值（11 项）';
        const capBody = doc.createElement('div');
        capBody.className = 'opp-fold-body';
        buildSegRow(capBody, '底栏 Git 分支', '显示当前会话所在 Git 分支，点击可复制分支或路径（非 Git 目录自动隐藏）', 'capsuleShowGitBranch', [
          [true, '显示'],
          [false, '隐藏'],
        ]);
        buildSegRow(capBody, '缓存命中率', '在上下文胶囊内并排显示缓存命中率', 'capsuleShowCacheHit', [
          [false, '精简'],
          [true, '显示'],
        ]);
        buildSegRow(capBody, '生成速度', '显示最近完成请求的 tok/s 与状态圆点', 'capsuleShowSpeed', [
          [true, '显示'],
          [false, '隐藏'],
        ]);
        buildSegRow(capBody, '速度呼吸动效', '生成期间圆点呼吸闪烁，完成后保持色标 15 秒', 'capsuleSpeedAnim', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(capBody, '上下文明细拆解', '浮窗显示首轮 / 读取 / 思考 / 写入四段占比', 'capsuleShowBreakdown', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(capBody, '本轮累计统计', '明细底部展示当前轮次累计请求与耗时', 'capsuleShowTurnMetrics', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(capBody, '缓存预警阈值', '超过后提示缓存可能即将过期', 'capsuleCacheWarnMin', [
          [2, '2 分钟'],
          [3, '3 分钟'],
          [5, '5 分钟'],
        ]);
        buildSegRow(capBody, '缓存转冷阈值', '超过后标红提示缓存可能已冷', 'capsuleCacheColdMin', [
          [4, '4 分钟'],
          [5, '5 分钟'],
          [6, '6 分钟'],
          [8, '8 分钟'],
        ]);
        buildSegRow(capBody, '上下文提醒阈值', '达到该占用率后胶囊变黄提醒', 'capsuleContextWarnPct', [
          [65, '65%'],
          [75, '75%'],
          [85, '85%'],
        ], (val) => {
          if (Number(cfg.capsuleContextCriticalPct || 90) <= Number(val)) {
            saveSetting('capsuleContextCriticalPct', 90);
          }
        });
        buildSegRow(capBody, '上下文过载阈值', '达到该占用率后胶囊标红告警', 'capsuleContextCriticalPct', [
          [85, '85%'],
          [90, '90%'],
          [95, '95%'],
        ]);
        buildSegRow(capBody, '首字等待阈值', '超过设定秒数时显示黄色等待提醒', 'capsuleQueueWarnSec', [
          [15, '15 秒'],
          [30, '30 秒'],
          [45, '45 秒'],
          [60, '60 秒'],
        ]);
        capFold.appendChild(capSum);
        capFold.appendChild(capBody);
        secCore.appendChild(capFold);

        buildSegRow(secCore, '推理强度滑块', '星芒散落滑条与 Orchestrator 交互开关', 'effortSliderModule', [
          ['auto', '自动'],
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        buildSegRow(secCore, '模型分类标签', '在模型面板顶部提供「Gemini / 其他模型」分段筛选', 'modelCategoryTabs', [
          [true, '开启'],
          [false, '关闭'],
        ], () => syncModelPanels());
        buildSegRow(secCore, '文件跳转与工作台联动', '聊天路径点击、右键菜单与原位图表放大，统一跳转右侧「文件工作台」', 'omniModule', [
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        buildSegRow(secCore, '行内代码对比', '对话中文件修改以行内 Diff 卡片直观预览', 'inlineDiffEnabled', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        {
          const bmRow = doc.createElement('div');
          bmRow.className = 'opp-row';
          const left = doc.createElement('div');
          const lbl = doc.createElement('div');
          lbl.className = 'opp-row-lbl';
          lbl.textContent = '对话书签 (Alt+B)';
          const d = doc.createElement('div');
          d.className = 'opp-row-desc';
          d.textContent = '消息、产物、文档与划词收藏，支持 5 色标签备注与抗漂移定位';
          left.appendChild(lbl);
          left.appendChild(d);
          const actions = doc.createElement('div');
          actions.className = 'opp-row-actions';
          const seg = doc.createElement('div');
          seg.className = 'opp-seg';
          const bmBtns = [[true, '开启'], [false, '关闭']].map(([val, label]) => {
            const b = doc.createElement('button');
            b.type = 'button';
            b.className = 'opp-seg-btn';
            b.textContent = label;
            b.setAttribute('data-val', String(val));
            b.addEventListener('click', () => { saveSetting('bookmarksEnabled', val); syncAllSegs(); });
            seg.appendChild(b);
            return { btn: b, val };
          });
          segControllers.push(() => {
            const cur = cfg.bookmarksEnabled;
            for (const it of bmBtns) it.btn.setAttribute('data-active', it.val === cur ? '1' : '0');
          });
          const openBmBtn = doc.createElement('button');
          openBmBtn.type = 'button';
          openBmBtn.className = 'opp-btn';
          openBmBtn.setAttribute('data-opp-open-bookmarks', '1');
          openBmBtn.textContent = '打开抽屉';
          openBmBtn.addEventListener('click', () => {
            closeModal();
            try {
              const bm = G.__agPrismBookmarks || (typeof window !== 'undefined' ? window.__agPrismBookmarks : null);
              bm?.openDrawer?.();
            } catch {}
          });
          actions.appendChild(seg);
          actions.appendChild(openBmBtn);
          bmRow.appendChild(left);
          bmRow.appendChild(actions);
          secCore.appendChild(bmRow);
        }
        p.appendChild(secCore);

        const secSidebar = doc.createElement('div');
        secSidebar.className = 'opp-sec';
        const ss = doc.createElement('div');
        ss.className = 'opp-sec-title';
        ss.textContent = '侧边栏布局';
        secSidebar.appendChild(ss);
        buildSegRow(secSidebar, '左侧栏主题美化', '侧栏表面、滚动条与选中指示统一重塑', 'sidebarRestyle', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(secSidebar, '左侧栏紧凑密度', '高密度紧凑显示更多项目与会话行', 'sidebarCompact', [
          [true, '紧凑'],
          [false, '标准'],
        ]);
        buildSegRow(secSidebar, '顶部导航折叠收纳', '自动收纳多余顶栏导航按钮', 'sidebarNavFold', [
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        buildSegRow(secSidebar, '左侧会话自动分组', '按「已置顶 → 项目文件夹名称 → 非项目对话」分区排列', 'sidebarFolderGroups', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        buildSegRow(secSidebar, '项目分区目录', '自定义分区 → 项目 → 会话目录树（建分区后覆盖自动分组）', 'projectPartitions', [
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        buildSegRow(secSidebar, '右侧栏垂直标签页', '右侧辅助面板竖排标签栏与拖拽调节', 'sidePanelVerticalTabs', [
          ['on', '开启'],
          ['off', '关闭'],
        ]);
        {
          const linkBar = doc.createElement('div');
          linkBar.className = 'opp-link-bar';
          const txt = doc.createElement('span');
          txt.textContent = '想单独调节各区域的通透度、模糊与圆角？';
          const goBtn = doc.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'opp-btn opp-btn-primary';
          goBtn.setAttribute('data-opp-goto-glass12', '1');
          goBtn.textContent = '前往「液态玻璃」精调 →';
          goBtn.addEventListener('click', () => switchTab('glass12'));
          linkBar.appendChild(txt);
          linkBar.appendChild(goBtn);
          secSidebar.appendChild(linkBar);
        }
        p.appendChild(secSidebar);

        const secSplash = doc.createElement('div');
        secSplash.className = 'opp-sec';
        const splashFold = doc.createElement('details');
        splashFold.className = 'opp-fold';
        const splashSum = doc.createElement('summary');
        splashSum.className = 'opp-fold-sum';
        splashSum.textContent = '破界启动器（静音预览与桌面快捷方式）';
        const splashBody = doc.createElement('div');
        splashBody.className = 'opp-fold-body';

        splashInfoEl = doc.createElement('div');
        splashInfoEl.className = 'opp-row-desc';
        splashInfoEl.textContent = '正在读取本地启动器路径与状态…';
        splashBody.appendChild(splashInfoEl);

        const splashBtnsRow = doc.createElement('div');
        splashBtnsRow.className = 'opp-weather-city-row';
        const runSplash = async (subAction, pendingText, okText, timeoutMs = 15000) => {
          if (splashFeedbackEl) splashFeedbackEl.textContent = pendingText;
          const res = await bridge.call({ action: 'run-splash-launcher-action', subAction }, timeoutMs);
          if (destroyed) return;
          if (splashFeedbackEl) {
            splashFeedbackEl.textContent = res && res.ok ? okText : `操作失败: ${res?.error || 'unknown_error'}`;
          }
          void refreshSplashStatusInModal();
        };
        const splashActions = [
          ['preview', '预览破界动画', '正在启动静音破界动画预览…', '已启动破界动画预览（无音乐，按 ESC 或双击跳过）', 8000, 'opp-btn opp-btn-primary'],
          ['install-shortcut', '安装桌面快捷方式', '正在安装桌面快捷方式…', '已安装桌面快捷方式「Antigravity 炫酷启动」', 22000, 'opp-btn'],
          ['uninstall-shortcut', '卸载快捷方式', '正在移除桌面快捷方式…', '已移除桌面快捷方式', 22000, 'opp-btn opp-btn-danger'],
          ['open-folder', '打开目录', '正在打开启动器目录…', '已打开启动器目录', 8000, 'opp-btn'],
        ];
        for (const [subAct, btnTxt, pendTxt, doneTxt, tMs, cls] of splashActions) {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = cls;
          b.setAttribute('data-opp-splash-act', subAct);
          b.textContent = btnTxt;
          b.addEventListener('click', () => {
            void runSplash(subAct, pendTxt, doneTxt, tMs);
          });
          splashBtnsRow.appendChild(b);
        }
        splashBody.appendChild(splashBtnsRow);

        splashFeedbackEl = doc.createElement('div');
        splashFeedbackEl.className = 'opp-row-desc';
        splashFeedbackEl.textContent = '保留 --remote-debugging-port=0 调试参数，不自动写入桌面，可按需手动管理。';
        splashBody.appendChild(splashFeedbackEl);
        splashFold.appendChild(splashSum);
        splashFold.appendChild(splashBody);
        secSplash.appendChild(splashFold);
        p.appendChild(secSplash);
      }

      // Tab 3: Weather Capsule
      {
        const p = panes.weather;
        const secW = doc.createElement('div');
        secW.className = 'opp-sec';
        const sw = doc.createElement('div');
        sw.className = 'opp-sec-title';
        sw.textContent = '顶部天气胶囊';
        secW.appendChild(sw);

        buildSegRow(secW, '顶部天气显示', '在顶部菜单栏显示天气胶囊', 'showWeather', [
          [true, '开启'],
          [false, '关闭'],
        ], (val) => {
          formatWeatherButton();
          if (val !== false && !weatherState.data) void fetchWeather(false);
        });
        buildSegRow(secW, '预报日期视图', '也可直接点击顶部天气胶囊切换今/明', 'weatherDay', [
          ['today', '今天'],
          ['tomorrow', '明天'],
        ], (val) => {
          weatherState.day = val === 'tomorrow' ? 'tomorrow' : 'today';
          formatWeatherButton();
          refreshWeatherPreviewInModal();
        });

        const cityRow = doc.createElement('div');
        cityRow.className = 'opp-weather-city-row';
        cityInputEl = doc.createElement('input');
        cityInputEl.type = 'text';
        cityInputEl.className = 'opp-input';
        cityInputEl.placeholder = '输入城市名（如：西安、上海、Tokyo）';
        cityInputEl.value = String(cfg.weatherCity || weatherState.city || '西安');
        const applyCityBtn = doc.createElement('button');
        applyCityBtn.type = 'button';
        applyCityBtn.className = 'opp-btn opp-btn-primary';
        applyCityBtn.textContent = '应用并刷新';
        const applyCity = () => {
          const val = String(cityInputEl.value || '').trim() || '西安';
          cityInputEl.value = val;
          weatherState.city = val;
          saveSetting('weatherCity', val);
          void fetchWeather(true);
        };
        applyCityBtn.addEventListener('click', applyCity);
        cityInputEl.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') applyCity();
        });
        cityRow.appendChild(cityInputEl);
        cityRow.appendChild(applyCityBtn);
        secW.appendChild(cityRow);

        const chips = doc.createElement('div');
        chips.className = 'opp-chips';
        const cityChipEls = [];
        const syncCityChips = () => {
          const curCity = String(cfg.weatherCity || weatherState.city || '西安').trim();
          for (const item of cityChipEls) {
            item.el.setAttribute('data-active', item.name === curCity ? '1' : '0');
          }
        };
        for (const cName of PRESET_CITY_LIST) {
          const ch = doc.createElement('button');
          ch.type = 'button';
          ch.className = 'opp-chip';
          ch.textContent = cName;
          ch.addEventListener('click', () => {
            if (cityInputEl) cityInputEl.value = cName;
            applyCity();
            syncCityChips();
          });
          cityChipEls.push({ name: cName, el: ch });
          chips.appendChild(ch);
        }
        segControllers.push(syncCityChips);
        secW.appendChild(chips);

        weatherPreviewEl = doc.createElement('div');
        weatherPreviewEl.className = 'opp-weather-preview';
        secW.appendChild(weatherPreviewEl);
        p.appendChild(secW);
      }

      // Tab 4: 12-Region Liquid Glass System
      {
        const p = panes.glass12;
        const REGION_IDS = glassEngine ? glassEngine.REGION_IDS : [
          'topbar', 'wco', 'sidebar', 'workspace', 'card', 'userBubble',
          'assistantBubble', 'codeBlock', 'controls', 'composer', 'rightPane', 'popover',
        ];
        const REGION_META = glassEngine ? glassEngine.REGION_META : {
          topbar: { label: '顶栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 },
          wco: { label: '窗口控制区', group: 'frame', minOpacity: 0, maxOpacity: 0.98 },
          sidebar: { label: '左侧边栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 },
          rightPane: { label: '右侧边栏', group: 'frame', minOpacity: 0, maxOpacity: 0.98 },
          workspace: { label: '主对话画布', group: 'frame', minOpacity: 0, maxOpacity: 0.98 },
          composer: { label: '输入框', group: 'chat', minOpacity: 0, maxOpacity: 0.98 },
          userBubble: { label: '用户气泡', group: 'chat', minOpacity: 0, maxOpacity: 0.98 },
          assistantBubble: { label: 'AI回复与任务卡', group: 'chat', minOpacity: 0, maxOpacity: 0.98 },
          codeBlock: { label: '代码块与表格', group: 'chat', minOpacity: 0, maxOpacity: 0.98 },
          card: { label: '功能卡片', group: 'controls', minOpacity: 0, maxOpacity: 0.98 },
          controls: { label: '按钮与控件', group: 'controls', minOpacity: 0, maxOpacity: 0.98 },
          popover: { label: '浮窗与菜单', group: 'controls', minOpacity: 0.50, maxOpacity: 0.99 },
        };
        const STYLE_LABELS = { '': '默认', none: '无', frosted: '毛玻璃', crystal: '水晶', tinted: '着色', solid: '纯色' };
        const PRESET_DEFS = [
          ['crisp', '清透无雾 Crisp'],
          ['crystal', '通透流光 Crystal'],
          ['islands', '浮岛画境 Islands'],
          ['focus', '沉静柔焦 Focus'],
          ['eco', '极简省电 Eco'],
        ];

        const secGlobal = doc.createElement('div');
        secGlobal.className = 'opp-sec';
        const sgTitle = doc.createElement('div');
        sgTitle.className = 'opp-sec-title';
        sgTitle.textContent = '场景预设与全局材质';
        secGlobal.appendChild(sgTitle);

        const uiUpdaters = [];
        const mkSegRowCustom = (parent, title, desc, options, getVal, onPick) => {
          const row = doc.createElement('div');
          row.className = 'opp-row';
          const left = doc.createElement('div');
          const lbl = doc.createElement('div');
          lbl.className = 'opp-row-lbl';
          lbl.textContent = title;
          left.appendChild(lbl);
          if (desc) {
            const d = doc.createElement('div');
            d.className = 'opp-row-desc';
            d.textContent = desc;
            left.appendChild(d);
          }
          const seg = doc.createElement('div');
          seg.className = 'opp-seg';
          const btns = options.map(([val, label]) => {
            const b = doc.createElement('button');
            b.type = 'button';
            b.className = 'opp-seg-btn';
            b.textContent = label;
            b.setAttribute('data-val', String(val));
            b.addEventListener('click', () => onPick(val));
            seg.appendChild(b);
            return { btn: b, val };
          });
          uiUpdaters.push(() => {
            const cur = getVal();
            for (const it of btns) it.btn.setAttribute('data-active', it.val === cur ? '1' : '0');
          });
          row.appendChild(left);
          row.appendChild(seg);
          parent.appendChild(row);
        };

        const mkSlider = (parent, label, min, max, step, getVal, formatVal, onInput, onReset) => {
          const wrap = doc.createElement('div');
          wrap.className = 'opp-glass-slider-row';
          const hdr = doc.createElement('div');
          hdr.className = 'opp-glass-slider-hdr';
          const lbl = doc.createElement('span');
          lbl.textContent = label;
          const valBox = doc.createElement('span');
          valBox.className = 'opp-glass-slider-val';
          const valText = doc.createElement('span');
          valBox.appendChild(valText);
          let rstBtn = null;
          if (onReset) {
            rstBtn = doc.createElement('button');
            rstBtn.type = 'button';
            rstBtn.className = 'opp-mini-btn';
            rstBtn.textContent = '跟随';
            rstBtn.addEventListener('click', () => onReset());
            valBox.appendChild(rstBtn);
          }
          hdr.appendChild(lbl);
          hdr.appendChild(valBox);
          const inp = doc.createElement('input');
          inp.type = 'range';
          inp.className = 'opp-range';
          inp.min = String(min);
          inp.max = String(max);
          inp.step = String(step);
          let lastEmitted = null;
          const emitVal = () => {
            const num = Number(inp.value);
            if (num === lastEmitted) return;
            lastEmitted = num;
            onInput(num);
          };
          inp.addEventListener('input', emitVal);
          inp.addEventListener('change', emitVal);
          uiUpdaters.push(() => {
            const v = getVal();
            const isFollow = v === null || v === undefined;
            const fallback = isFollow ? (min + max) / 2 : v;
            inp.value = String(fallback);
            lastEmitted = isFollow ? null : Number(fallback);
            valText.textContent = formatVal(v);
            if (rstBtn) rstBtn.disabled = isFollow;
          });
          wrap.appendChild(hdr);
          wrap.appendChild(inp);
          parent.appendChild(wrap);
        };

        mkSegRowCustom(
          secGlobal,
          '启用 12 区域液态玻璃',
          '注入深空极光舞台、透明化宿主外壳并启用 12 区域玻璃化',
          [[true, '开启'], [false, '关闭']],
          () => Boolean(glassCfg.enabled),
          (val) => applyGlass12Now({ ...glassCfg, enabled: val }, { persist: true, immediate: true, syncSidebarFlag: true })
        );

        const presetRow = doc.createElement('div');
        presetRow.className = 'opp-glass-presets';
        const presetBtns = PRESET_DEFS.map(([pid, pLabel]) => {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = 'opp-glass-preset-btn';
          b.setAttribute('data-opp-glass-preset', pid);
          b.textContent = pLabel;
          b.addEventListener('click', () => {
            const prevEnabled = Boolean(glassCfg?.enabled);
            const next = glassEngine ? glassEngine.applyScenePreset(glassCfg, pid) : { ...glassCfg, preset: pid };
            applyGlass12Now(next, { persist: true, syncSidebarFlag: Boolean(next?.enabled) !== prevEnabled });
          });
          presetRow.appendChild(b);
          return { pid, btn: b };
        });
        const resetAllBtn = doc.createElement('button');
        resetAllBtn.type = 'button';
        resetAllBtn.className = 'opp-btn';
        resetAllBtn.setAttribute('data-opp-glass-reset', 'all');
        resetAllBtn.textContent = '恢复默认';
        resetAllBtn.addEventListener('click', () => {
          const def = glassEngine ? glassEngine.createDefaultGlass12Config() : glassCfg;
          applyGlass12Now(def, { persist: true, immediate: true, syncSidebarFlag: true });
        });
        presetRow.appendChild(resetAllBtn);
        uiUpdaters.push(() => {
          for (const it of presetBtns) it.btn.setAttribute('data-active', glassCfg.preset === it.pid ? '1' : '0');
        });
        secGlobal.appendChild(presetRow);

        mkSegRowCustom(
          secGlobal,
          '布局形态',
          '浮岛画境（分体圆角卡片）或紧贴平铺',
          [['islands', '浮岛画境 Islands'], ['flush', '紧贴平铺 Flush']],
          () => glassCfg.layoutMode || 'islands',
          (val) => applyGlass12Now({ ...glassCfg, layoutMode: val }, { persist: true })
        );
        mkSegRowCustom(
          secGlobal,
          '侧栏列表样式',
          '纯 CSS 切换左侧边栏分组与项目卡片形态',
          [['capsule', '胶囊'], ['underline', '下划线'], ['accordion', '手风琴'], ['tree', '树状']],
          () => glassCfg.sidebarListStyle || 'capsule',
          (val) => applyGlass12Now({ ...glassCfg, sidebarListStyle: val, regions: { ...glassCfg.regions, sidebar: { ...(glassCfg.regions?.sidebar || {}), listStyle: val } } }, { persist: true })
        );
        mkSegRowCustom(
          secGlobal,
          '全局毛玻璃材质',
          '关闭时仅保留纯色通透表面与边框',
          [[true, '开启'], [false, '关闭']],
          () => glassCfg.glassSurfaces !== false,
          (val) => applyGlass12Now({ ...glassCfg, glassSurfaces: val }, { persist: true })
        );
        mkSegRowCustom(
          secGlobal,
          '高光边框',
          '控制玻璃边缘高光细线风格',
          [['on', '开启'], ['subtle', '柔和'], ['off', '无边框']],
          () => glassCfg.borders || 'on',
          (val) => applyGlass12Now({ ...glassCfg, borders: val }, { persist: true })
        );
        mkSegRowCustom(
          secGlobal,
          '景深投影',
          '浮岛与浮窗立体投射阴影',
          [[true, '开启'], [false, '关闭']],
          () => glassCfg.shadows !== false,
          (val) => applyGlass12Now({ ...glassCfg, shadows: val }, { persist: true })
        );

        const globalSliders = doc.createElement('div');
        globalSliders.className = 'opp-glass-sliders';
        mkSlider(
          globalSliders,
          '全局不透明度',
          0.15,
          0.98,
          0.01,
          () => glassCfg.glassOpacity ?? 0.72,
          (v) => `${Math.round(Number(v ?? 0.72) * 100)}%`,
          (v) => applyGlass12Now({ ...glassCfg, glassOpacity: v }, { persist: true })
        );
        mkSlider(
          globalSliders,
          '全局模糊半径',
          0,
          64,
          1,
          () => glassCfg.glassBlur ?? 16,
          (v) => `${Math.round(Number(v ?? 16))}px`,
          (v) => applyGlass12Now({ ...glassCfg, glassBlur: v }, { persist: true })
        );
        mkSlider(
          globalSliders,
          '左侧栏圆角',
          0,
          28,
          1,
          () => (typeof glassCfg.leftCornerRadius === 'number' ? glassCfg.leftCornerRadius : null),
          (v) => (v === null ? '自动' : `${Math.round(v)}px`),
          (v) => applyGlass12Now({ ...glassCfg, leftCornerRadius: v, regions: { ...glassCfg.regions, sidebar: { ...(glassCfg.regions?.sidebar || {}), radius: v } } }, { persist: true }),
          () => applyGlass12Now({ ...glassCfg, leftCornerRadius: 'auto', regions: { ...glassCfg.regions, sidebar: { ...(glassCfg.regions?.sidebar || {}), radius: null } } }, { persist: true })
        );
        mkSlider(
          globalSliders,
          '右侧栏圆角',
          0,
          28,
          1,
          () => (typeof glassCfg.rightCornerRadius === 'number' ? glassCfg.rightCornerRadius : null),
          (v) => (v === null ? '自动' : `${Math.round(v)}px`),
          (v) => applyGlass12Now({ ...glassCfg, rightCornerRadius: v, regions: { ...glassCfg.regions, rightPane: { ...(glassCfg.regions?.rightPane || {}), radius: v } } }, { persist: true }),
          () => applyGlass12Now({ ...glassCfg, rightCornerRadius: 'auto', regions: { ...glassCfg.regions, rightPane: { ...(glassCfg.regions?.rightPane || {}), radius: null } } }, { persist: true })
        );
        secGlobal.appendChild(globalSliders);
        p.appendChild(secGlobal);

        // 12-Region Independent Inspector
        const secRegions = doc.createElement('div');
        secRegions.className = 'opp-sec';
        const srTitle = doc.createElement('div');
        srTitle.className = 'opp-sec-title';
        srTitle.textContent = '12 区域独立精调';
        secRegions.appendChild(srTitle);

        const groupsWrap = doc.createElement('div');
        groupsWrap.className = 'opp-glass-groups';
        const regionChips = [];
        const GROUP_DEFS = [
          ['frame', '框架容器'],
          ['chat', '对话与内容'],
          ['controls', '卡片与浮窗'],
        ];
        for (const [gid, gLabel] of GROUP_DEFS) {
          const gRow = doc.createElement('div');
          gRow.className = 'opp-glass-group-row';
          const gLbl = doc.createElement('span');
          gLbl.className = 'opp-glass-group-lbl';
          gLbl.textContent = gLabel;
          gRow.appendChild(gLbl);
          for (const rid of REGION_IDS) {
            const meta = REGION_META[rid];
            if (!meta || meta.group !== gid) continue;
            const chip = doc.createElement('button');
            chip.type = 'button';
            chip.className = 'opp-glass-chip';
            chip.setAttribute('data-opp-glass-region', rid);
            const nameSpan = doc.createElement('span');
            nameSpan.textContent = meta.label;
            const tagSpan = doc.createElement('span');
            tagSpan.className = 'opp-glass-chip-tag';
            chip.appendChild(nameSpan);
            chip.appendChild(tagSpan);
            chip.addEventListener('click', () => {
              selectedGlassRegion = rid;
              if (typeof syncGlass12Ui === 'function') syncGlass12Ui();
            });
            gRow.appendChild(chip);
            regionChips.push({ rid, chip, tagSpan });
          }
          groupsWrap.appendChild(gRow);
        }
        uiUpdaters.push(() => {
          for (const it of regionChips) {
            it.chip.setAttribute('data-active', it.rid === selectedGlassRegion ? '1' : '0');
            const ent = glassCfg.regions?.[it.rid] || {};
            const sKey = ent.style || '';
            it.tagSpan.textContent = STYLE_LABELS[sKey] || '默认';
          }
        });
        secRegions.appendChild(groupsWrap);

        const insp = doc.createElement('div');
        insp.className = 'opp-glass-inspector';
        const inspHdr = doc.createElement('div');
        inspHdr.className = 'opp-row';
        const inspTitle = doc.createElement('div');
        inspTitle.className = 'opp-row-lbl';
        const resetRegBtn = doc.createElement('button');
        resetRegBtn.type = 'button';
        resetRegBtn.className = 'opp-btn';
        resetRegBtn.setAttribute('data-opp-glass-reset-region', '1');
        resetRegBtn.textContent = '重置此区域';
        resetRegBtn.addEventListener('click', () => {
          const defEntry = glassEngine ? glassEngine.createDefaultRegionEntry(selectedGlassRegion) : { style: null, opacity: null, blur: null, saturation: null, tone: 0, borderOpacity: null, elevation: null, borderStyle: null, radius: null };
          const nextRegions = { ...(glassCfg.regions || {}), [selectedGlassRegion]: defEntry };
          const patch = { ...glassCfg, regions: nextRegions };
          if (selectedGlassRegion === 'sidebar') patch.leftCornerRadius = 'auto';
          if (selectedGlassRegion === 'rightPane') patch.rightCornerRadius = 'auto';
          applyGlass12Now(patch, { persist: true });
        });
        inspHdr.appendChild(inspTitle);
        inspHdr.appendChild(resetRegBtn);
        insp.appendChild(inspHdr);

        const patchRegion = (patch) => {
          const curEntry = glassCfg.regions?.[selectedGlassRegion] || {};
          const nextEntry = { ...curEntry, ...patch };
          const nextRegions = { ...(glassCfg.regions || {}), [selectedGlassRegion]: nextEntry };
          const nextCfg = { ...glassCfg, regions: nextRegions };
          if (selectedGlassRegion === 'sidebar' && Object.prototype.hasOwnProperty.call(patch, 'radius')) {
            nextCfg.leftCornerRadius = patch.radius === null ? 'auto' : patch.radius;
          }
          if (selectedGlassRegion === 'rightPane' && Object.prototype.hasOwnProperty.call(patch, 'radius')) {
            nextCfg.rightCornerRadius = patch.radius === null ? 'auto' : patch.radius;
          }
          applyGlass12Now(nextCfg, { persist: true });
        };

        const getReg = () => glassCfg.regions?.[selectedGlassRegion] || {};
        const getRegMeta = () => REGION_META[selectedGlassRegion] || { label: selectedGlassRegion, minOpacity: 0, maxOpacity: 0.98 };
        uiUpdaters.push(() => {
          inspTitle.textContent = `当前精调：${getRegMeta().label}`;
        });

        mkSegRowCustom(
          insp,
          '材质风格',
          null,
          [[null, '跟随默认'], ['none', '无毛玻璃'], ['frosted', '毛玻璃'], ['crystal', '水晶玻璃'], ['tinted', '半透着色'], ['solid', '纯色']],
          () => getReg().style ?? null,
          (val) => patchRegion({ style: val })
        );
        mkSegRowCustom(
          insp,
          '边框风格',
          null,
          [[null, '跟随'], ['full', '全边框'], ['bottom', '仅底边'], ['none', '无边框']],
          () => getReg().borderStyle ?? null,
          (val) => patchRegion({ borderStyle: val })
        );

        const inspSliders = doc.createElement('div');
        inspSliders.className = 'opp-glass-sliders';

        // Opacity slider dynamically respects popover 0.50..0.99 vs 0..0.98
        {
          const wrap = doc.createElement('div');
          wrap.className = 'opp-glass-slider-row';
          const hdr = doc.createElement('div');
          hdr.className = 'opp-glass-slider-hdr';
          const lbl = doc.createElement('span');
          lbl.textContent = '不透明度';
          const valBox = doc.createElement('span');
          valBox.className = 'opp-glass-slider-val';
          const valText = doc.createElement('span');
          const rst = doc.createElement('button');
          rst.type = 'button';
          rst.className = 'opp-mini-btn';
          rst.textContent = '重置';
          rst.addEventListener('click', () => patchRegion({ opacity: null }));
          valBox.appendChild(valText);
          valBox.appendChild(rst);
          hdr.appendChild(lbl);
          hdr.appendChild(valBox);
          const inp = doc.createElement('input');
          inp.type = 'range';
          inp.className = 'opp-range';
          inp.step = '0.01';
          inp.addEventListener('input', () => patchRegion({ opacity: Number(inp.value) }));
          inp.addEventListener('change', () => patchRegion({ opacity: Number(inp.value) }));
          uiUpdaters.push(() => {
            const m = getRegMeta();
            inp.min = String(m.minOpacity);
            inp.max = String(m.maxOpacity);
            const v = getReg().opacity;
            const isDef = v === null || v === undefined;
            inp.value = String(isDef ? Math.max(m.minOpacity, Math.min(m.maxOpacity, glassCfg.glassOpacity ?? 0.72)) : v);
            valText.textContent = isDef ? '跟随全局' : `${Math.round(v * 100)}%`;
            rst.hidden = isDef;
            rst.disabled = isDef;
          });
          wrap.appendChild(hdr);
          wrap.appendChild(inp);
          inspSliders.appendChild(wrap);
        }

        mkSlider(
          inspSliders,
          '模糊半径 (0-64px)',
          0,
          64,
          1,
          () => getReg().blur ?? null,
          (v) => (v === null ? '跟随全局' : `${Math.round(v)}px`),
          (v) => patchRegion({ blur: v }),
          () => patchRegion({ blur: null })
        );
        mkSlider(
          inspSliders,
          '饱和度 (50-220%)',
          50,
          220,
          5,
          () => getReg().saturation ?? null,
          (v) => (v === null ? '自动' : `${Math.round(v)}%`),
          (v) => patchRegion({ saturation: v }),
          () => patchRegion({ saturation: null })
        );
        mkSlider(
          inspSliders,
          '色调偏移 (-100~+100)',
          -100,
          100,
          5,
          () => getReg().tone ?? 0,
          (v) => `${v > 0 ? '+' : ''}${Math.round(v || 0)}`,
          (v) => patchRegion({ tone: v }),
          () => patchRegion({ tone: 0 })
        );
        mkSlider(
          inspSliders,
          '边框透明度',
          0,
          1,
          0.02,
          () => getReg().borderOpacity ?? null,
          (v) => (v === null ? '自动' : `${Math.round(v * 100)}%`),
          (v) => patchRegion({ borderOpacity: v }),
          () => patchRegion({ borderOpacity: null })
        );
        mkSlider(
          inspSliders,
          '投影深度',
          0,
          2,
          0.05,
          () => getReg().elevation ?? null,
          (v) => (v === null ? '自动' : `${Number(v).toFixed(2)}x`),
          (v) => patchRegion({ elevation: v }),
          () => patchRegion({ elevation: null })
        );
        mkSlider(
          inspSliders,
          '圆角 (0-28px)',
          0,
          28,
          1,
          () => getReg().radius ?? null,
          (v) => (v === null ? '自动' : `${Math.round(v)}px`),
          (v) => patchRegion({ radius: v }),
          () => patchRegion({ radius: null })
        );

        insp.appendChild(inspSliders);
        secRegions.appendChild(insp);
        p.appendChild(secRegions);

        syncGlass12Ui = () => {
          for (const fn of uiUpdaters) {
            try { fn(); } catch {}
          }
        };
        syncGlass12Ui();
      }

      // Tab 5: Companion Pets (Unified: Hakimi + Gemini-chan + Floating Neko)
      {
        const p = panes.nekoPet;
        const secPet = doc.createElement('div');
        secPet.className = 'opp-sec';
        const sp = doc.createElement('div');
        sp.className = 'opp-sec-title';
        sp.textContent = '桌宠总览';
        secPet.appendChild(sp);

        buildSegRow(secPet, '停靠哈基米', '停靠在输入框上方，左键互动、双击打盹、右键收起为角落胶囊', 'hakimiPetMode', [
          ['dynamic', '动态'],
          ['kanagawa', '神奈川'],
          ['claude', '暖金'],
          ['everforest', '森绿'],
          ['off', '关闭'],
        ], () => {
          hakimiCollapsed = false;
          void syncHakimiStage();
        });

        const restoreRow = doc.createElement('div');
        restoreRow.className = 'opp-row';
        const rLbl = doc.createElement('div');
        rLbl.className = 'opp-row-desc';
        rLbl.textContent = '三只桌宠彼此独立共存；若哈基米被收起或遮挡，可一键复位。';
        const rBtn = doc.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'opp-btn';
        rBtn.textContent = '重置哈基米位置';
        rBtn.addEventListener('click', () => {
          hakimiCollapsed = false;
          hakimiSleepy = false;
          void syncHakimiStage();
        });
        restoreRow.appendChild(rLbl);
        restoreRow.appendChild(rBtn);
        secPet.appendChild(restoreRow);

        buildSegRow(secPet, 'Gemini 娘 720p 桌宠', '106 款透明动画与 6 态工作联动，右键宠物切换动作与装扮', 'geminiPetEnabled', [
          [true, '开启'],
          [false, '关闭'],
        ]);
        p.appendChild(secPet);

        nekoSlotEl = doc.createElement('div');
        nekoSlotEl.id = 'opp-neko-slot';
        nekoSlotEl.style.cssText = 'display:flex;flex-direction:column;gap:10px';
        p.appendChild(nekoSlotEl);
      }

      nekoToastEl = doc.createElement('div');
      nekoToastEl.className = 'opp-modal-badge';
      nekoToastEl.hidden = true;
      nekoToastEl.style.cssText = 'position:absolute;right:18px;bottom:14px;z-index:20;pointer-events:none;font-size:11.5px;padding:4px 10px';
      modal.appendChild(tabsBar);
      modal.appendChild(body);
      modal.appendChild(nekoToastEl);
      backdrop.appendChild(modal);
      backdrop.addEventListener('click', () => closeModal());
      (doc.body || doc.documentElement).appendChild(backdrop);

      switchTab(activeTab);
      syncAllSegs();
      refreshWeatherPreviewInModal();
      return backdrop;
    }

    function openModal(tab) {
      if (destroyed) return;
      if (tab) activeTab = tab;
      const backdrop = ensureModal();
      modalOpen = true;
      backdrop.hidden = false;
      try { (doc.body || doc.documentElement)?.appendChild?.(backdrop); } catch {}
      if (typeof switchTabRef === 'function') switchTabRef(activeTab);
      if (cityInputEl) cityInputEl.value = String(cfg.weatherCity || weatherState.city || '西安');
      syncAllSegs();
      refreshWeatherPreviewInModal();
      if (activeTab === 'components') void refreshSplashStatusInModal();
      void syncHakimiStage();
    }

    function openSettingsTab(tabId) {
      openModal(tabId || 'appearance');
    }

    function closeModal() {
      modalOpen = false;
      const backdrop = doc.getElementById(MODAL_ID);
      if (backdrop) backdrop.hidden = true;
      void syncHakimiStage();
    }

    function toggleModal() {
      if (modalOpen) closeModal();
      else openModal();
    }

    on(G, 'keydown', (ev) => {
      if (destroyed) return;
      if (ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 't') {
        ev.preventDefault();
        ev.stopPropagation();
        toggleModal();
      } else if (ev.key === 'Escape' && modalOpen) {
        ev.preventDefault();
        ev.stopPropagation();
        closeModal();
      }
    }, true);

    // ── 3. Native Categorized Model Selector Tabs (Gemini / Other — Segmented Pill) ──
    function detectInitialModelCategory(panel) {
      const activeName = readDomActiveModel();
      if (activeName && !/^(?:select|choose)\s+model$/i.test(activeName)) {
        return classifyModelLabel(activeName);
      }
      const selected = panel?.querySelector?.('[aria-selected="true"], [data-selected="true"]');
      if (selected) return classifyModelLabel(readNodeModelLabel(selected));
      return 'gemini';
    }

    const NON_MODEL_TID_SEL =
      '[data-testid="model-selector-orchestrator"], [data-testid="model-selector-view-usage"], [data-testid="model-selector-plan-footer"], [data-testid="model-selector-header"], [data-testid="orchestrator-effort-bar"]';

    function collectPanelModelNodes(panel) {
      const seen = new Set();
      const nodes = [];
      const addNode = (el) => {
        if (!el || seen.has(el)) return;
        if (el.matches?.(NON_MODEL_TID_SEL) || el.closest?.(NON_MODEL_TID_SEL)) return;
        seen.add(el);
        nodes.push(el);
      };
      const effortRows = Array.from(panel.querySelectorAll?.('[data-testid="model-selector-effort-group-row"]') || []);
      for (const r of effortRows) {
        addNode(r);
      }
      const groups = Array.from(panel.querySelectorAll?.('[data-testid="model-selector-effort-group"]') || []);
      for (const g of groups) {
        if (g.closest?.('[data-testid="model-selector-effort-group-row"]')) continue;
        addNode(g);
      }
      const items = Array.from(panel.querySelectorAll?.('[data-testid="model-selector-item"]') || []);
      for (const it of items) {
        if (it.closest?.('[data-testid="model-selector-effort-group"], [data-testid="model-selector-effort-group-row"]')) continue;
        addNode(it);
      }
      const fallbacks = Array.from(panel.querySelectorAll?.('[role="menuitem"], [role="option"]') || []);
      for (const fb of fallbacks) {
        if (fb.closest?.('.ces-ag-section, .opp-mp-tabs, [data-opp-owned="1"]')) continue;
        if (fb.closest?.('[data-testid="model-selector-effort-group"], [data-testid="model-selector-effort-group-row"], [data-testid="model-selector-item"]')) continue;
        if (nodes.some((n) => n === fb || n.contains?.(fb) || fb.contains?.(n))) continue;
        addNode(fb);
      }
      return nodes;
    }

    function readNodeModelLabel(node) {
      const header =
        node.querySelector?.('[data-testid="model-selector-effort-header"]') ||
        node.querySelector?.('[data-testid="model-selector-effort-group"]');
      if (header) return (header.textContent || '').trim();
      const cloneText = [];
      for (const ch of Array.from(node.childNodes || [])) {
        if (ch.nodeType === 1 && (ch.classList?.contains('ces-ag-section') || ch.getAttribute?.('data-testid') === 'orchestrator-effort-bar')) {
          continue;
        }
        cloneText.push(ch.textContent || '');
      }
      return cloneText.join(' ').trim() || node.textContent || '';
    }

    function applyModelFilterToPanel(panel) {
      if (!panel) return;
      const enabled = cfg.modelCategoryTabs !== false;
      const existingBar = panel.querySelector?.(`.${MP_TABS_CLASS}`);
      if (!enabled) {
        if (existingBar) existingBar.remove();
        for (const el of Array.from(panel.querySelectorAll?.(`[${MP_HIDDEN_ATTR}]`) || [])) {
          el.removeAttribute(MP_HIDDEN_ATTR);
        }
        return;
      }

      if (!existingBar) {
        activeModelCategory = detectInitialModelCategory(panel);
        const bar = markOwned(doc.createElement('div'));
        bar.className = MP_TABS_CLASS;
        bar.setAttribute('data-tab', activeModelCategory);
        const track = doc.createElement('div');
        track.className = 'opp-mp-track';
        track.setAttribute('role', 'tablist');
        track.setAttribute('data-tab', activeModelCategory);
        const glider = doc.createElement('div');
        glider.className = 'opp-mp-glider';
        glider.setAttribute('aria-hidden', 'true');
        track.appendChild(glider);
        const defs = [
          ['gemini', 'Gemini'],
          ['other', '其他模型'],
        ];
        for (const [cat, label] of defs) {
          const btn = doc.createElement('button');
          btn.type = 'button';
          btn.className = 'opp-mp-tab';
          btn.setAttribute('role', 'tab');
          btn.setAttribute('data-cat', cat);
          btn.textContent = label;
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            activeModelCategory = cat;
            applyModelFilterToPanel(panel);
          });
          track.appendChild(btn);
        }
        bar.appendChild(track);
        panel.insertBefore(bar, panel.firstChild);
      }

      if (activeModelCategory !== 'gemini' && activeModelCategory !== 'other') {
        activeModelCategory = 'gemini';
      }

      const tabBar = panel.querySelector?.(`.${MP_TABS_CLASS}`);
      if (tabBar) {
        tabBar.setAttribute('data-tab', activeModelCategory);
        const track = tabBar.querySelector?.('.opp-mp-track');
        if (track) track.setAttribute('data-tab', activeModelCategory);
        for (const b of Array.from(tabBar.querySelectorAll('.opp-mp-tab'))) {
          const isActive = b.getAttribute('data-cat') === activeModelCategory;
          b.setAttribute('data-active', isActive ? '1' : '0');
          b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
      }

      for (const keepEl of Array.from(panel.querySelectorAll?.(NON_MODEL_TID_SEL) || [])) {
        keepEl.removeAttribute(MP_HIDDEN_ATTR);
      }
      const nodes = collectPanelModelNodes(panel);
      const nodeSet = new Set(nodes);
      for (const innerGroup of Array.from(panel.querySelectorAll?.('[data-testid="model-selector-effort-group"]') || [])) {
        if (!nodeSet.has(innerGroup) && innerGroup.hasAttribute?.(MP_HIDDEN_ATTR)) {
          innerGroup.removeAttribute(MP_HIDDEN_ATTR);
        }
      }
      for (const node of nodes) {
        const cat = classifyModelLabel(readNodeModelLabel(node));
        if (cat === activeModelCategory) {
          node.removeAttribute(MP_HIDDEN_ATTR);
        } else {
          node.setAttribute(MP_HIDDEN_ATTR, '1');
        }
      }
    }

    function syncModelPanels() {
      if (destroyed) return;
      const panels = Array.from(doc.querySelectorAll?.('[data-testid="model-selector-panel"]') || []);
      for (const p of panels) {
        applyModelFilterToPanel(p);
      }
    }

    // ── 4. Docked In-Window Hakimi Pet Flush & Centered above Composer ──────
    function detectComposerBox() {
      const winW = Number(G.innerWidth) || 1280;
      const winH = Number(G.innerHeight) || 800;
      const isVisibleRect = (rect) =>
        Boolean(rect && rect.width >= 180 && rect.top >= 80 && rect.height > 0 && rect.right > 0 && rect.left < winW && rect.bottom > 0 && rect.top < winH);
      const now = Date.now();
      const saveRect = (box, rect) => {
        observedComposerRect = rect;
        observedComposerRectAt = now;
        observedComposerWinW = winW;
        observedComposerWinH = winH;
        return { box, rect };
      };
      if (observedComposerEl && observedComposerEl.isConnected !== false && observedComposerEl.hidden !== true && !observedComposerEl.closest?.('.agy-floating-composer-pill')) {
        if (observedComposerRect && now - observedComposerRectAt < 1500 && observedComposerWinW === winW && observedComposerWinH === winH && isVisibleRect(observedComposerRect)) {
          return { box: observedComposerEl, rect: observedComposerRect };
        }
        const cachedRect = observedComposerEl.getBoundingClientRect?.();
        if (isVisibleRect(cachedRect)) return saveRect(observedComposerEl, cachedRect);
      }
      const pickVisible = (sel, preferInnerCard = false) => {
        const list =
          typeof doc.querySelectorAll === 'function'
            ? Array.from(doc.querySelectorAll(sel) || [])
            : [doc.querySelector?.(sel)].filter(Boolean);
        for (const box of list) {
          if (!box || box.closest?.('.agy-floating-composer-pill')) continue;
          if (preferInnerCard) {
            const innerCard = box.querySelector?.('.surface-composer-card');
            if (innerCard && !innerCard.closest?.('.agy-floating-composer-pill')) {
              const cardRect = innerCard.getBoundingClientRect?.();
              if (isVisibleRect(cardRect)) return saveRect(innerCard, cardRect);
            }
          }
          const rect = box?.getBoundingClientRect?.();
          if (isVisibleRect(rect)) return saveRect(box, rect);
        }
        return null;
      };
      return (
        pickVisible('.surface-composer', true) ||
        pickVisible('.surface-composer-card', false) ||
        pickVisible('[data-testid="agent-input-box"]', true)
      );
    }

    function detectWorkActivity() {
      const rootEl = doc.documentElement;
      const streamAttr = rootEl?.getAttribute?.('data-ag-cs-stream-active') === '1';
      const stopBtn = doc.querySelector?.(
        '[data-testid="input-stop-button"], button[aria-label*="Stop" i], button[aria-label*="Cancel" i], button[aria-label*="停止"], [data-tooltip-id*="stop"]'
      );
      const runningCard = doc.querySelector?.('[data-testid="running-items-card"]');
      const busy = Boolean(streamAttr || stopBtn || runningCard);
      if (!busy) return 'idle';
      const statusNodes =
        typeof doc.querySelectorAll === 'function'
          ? Array.from(doc.querySelectorAll('[data-testid="running-items-card"], [data-testid="agent-status"], [data-testid*="status"], [data-testid*="focus"]'))
          : [doc.querySelector?.('[data-testid="agent-status"]')].filter(Boolean);
      const statusText = statusNodes
        .map((n) => String(n?.textContent || ''))
        .join(' ')
        .slice(-400);
      if (/(?:Editing|Writing|Creating|Updating|Applying|Patching|正在编辑|正在写入|正在修改)/i.test(statusText)) {
        return 'write';
      }
      return 'think';
    }

    function selectPoseForState(outfit, activity) {
      if (outfit === 'dynamic') {
        if (activity === 'write') return 'type';
        if (activity === 'think') return 'think';
        if (activity === 'done') return 'done';
        return 'idle';
      }
      if (hakimiSleepy && activity === 'idle') return 'muse-sleepy';
      const tick = hakimiTick % 2;
      if (activity === 'write') return tick === 0 ? 'muse-write1' : 'muse-write2';
      if (activity === 'think') return tick === 0 ? 'muse-laptop1' : 'muse-laptop2';
      if (activity === 'done') return 'muse-done';
      return 'muse-idle';
    }

    function computeHakimiLayout(composerRect, isCollapsed = false) {
      const winW = Number(G.innerWidth) || 1280;
      const winH = Number(G.innerHeight) || 800;
      const imgH = winH < 660 ? 76 : 90;
      const imgW = Math.round(imgH * (560 / 460));
      const overhang = isCollapsed ? 0 : Math.round(imgH * 0.20 - 1);
      const centerX = Math.round(composerRect.left + composerRect.width / 2);
      const bottomPx = Math.round(winH - composerRect.top - overhang);
      const shiftX = computeHakimiShiftX(centerX, imgW, composerRect, winW);
      return { winW, winH, imgW, imgH, overhang, centerX, bottomPx, shiftX };
    }

    function computeHakimiShiftX(centerX, imgW, composerRect, winW = Number(G.innerWidth) || 1280) {
      let shiftX = 0;
      const avoidRect = (rect) => {
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        const nearComposerTop =
          Math.abs(rect.bottom - composerRect.top) < 130 ||
          (rect.bottom >= composerRect.top - 120 && rect.top <= composerRect.top + 30);
        if (!nearComposerTop) return;
        const petLeft = centerX + shiftX - imgW / 2;
        const petRight = centerX + shiftX + imgW / 2;
        if (rect.right <= petLeft - 10 || rect.left >= petRight + 10) return;
        const leftShift = Math.round(rect.left - 12 - (centerX + imgW / 2));
        const rightShift = Math.round(rect.right + 12 - (centerX - imgW / 2));
        const canLeft = centerX + leftShift - imgW / 2 >= 8;
        const canRight = centerX + rightShift + imgW / 2 <= winW - 8;
        if (canLeft && (!canRight || Math.abs(leftShift) <= Math.abs(rightShift))) {
          shiftX = leftShift;
        } else if (canRight) {
          shiftX = rightShift;
        } else {
          shiftX = Math.abs(leftShift) <= Math.abs(rightShift) ? leftShift : rightShift;
        }
      };

      const sbSel = '.agy-scroll-bottom, [aria-label*="scroll to bottom" i], [data-testid*="scroll-bottom"], .scroll-to-bottom';
      const scrollBtns =
        typeof doc.querySelectorAll === 'function'
          ? Array.from(doc.querySelectorAll(sbSel) || [])
          : [doc.querySelector?.(sbSel)].filter(Boolean);
      for (const scrollBtn of scrollBtns) {
        if (!scrollBtn || scrollBtn.hidden === true || scrollBtn.getAttribute?.('aria-hidden') === 'true') continue;
        const sbStyle = G.getComputedStyle?.(scrollBtn);
        const sbVisible =
          scrollBtn.style?.display !== 'none' &&
          scrollBtn.style?.visibility !== 'hidden' &&
          scrollBtn.style?.opacity !== '0' &&
          scrollBtn.style?.pointerEvents !== 'none' &&
          (!sbStyle ||
            (sbStyle.display !== 'none' &&
              sbStyle.visibility !== 'hidden' &&
              sbStyle.opacity !== '0' &&
              sbStyle.pointerEvents !== 'none'));
        if (sbVisible) {
          avoidRect(scrollBtn.getBoundingClientRect?.());
        }
      }

      const hagemiHost = doc.getElementById?.('hagemi-pet-host') || doc.querySelector?.('#hagemi-pet-host');
      const hgStyle = hagemiHost ? G.getComputedStyle?.(hagemiHost) : null;
      const hgVisible =
        hagemiHost &&
        hagemiHost.hidden !== true &&
        hagemiHost.style?.display !== 'none' &&
        hagemiHost.style?.visibility !== 'hidden' &&
        (!hgStyle || (hgStyle.display !== 'none' && hgStyle.visibility !== 'hidden' && hgStyle.opacity !== '0'));
      if (hgVisible) {
        let hgRect = hagemiHost.getBoundingClientRect?.();
        if ((!hgRect || hgRect.width <= 0 || hgRect.height <= 0)) {
          const winH = Number(G.innerHeight) || 800;
          if (hgStyle?.position === 'fixed') {
            const w = parseFloat(hgStyle.width) || 0;
            const h = parseFloat(hgStyle.height) || 0;
            if (w > 0 && h > 0) {
              const l = parseFloat(hgStyle.left);
              const r = parseFloat(hgStyle.right);
              const t = parseFloat(hgStyle.top);
              const b = parseFloat(hgStyle.bottom);
              const left = Number.isFinite(l) ? l : Number.isFinite(r) ? winW - r - w : NaN;
              const top = Number.isFinite(t) ? t : Number.isFinite(b) ? winH - b - h : NaN;
              if (Number.isFinite(left) && Number.isFinite(top)) {
                hgRect = { left, top, right: left + w, bottom: top + h, width: w, height: h };
              }
            }
          }
          // 兼容 #hagemi-pet-host 0x0 closed Shadow 宿主：保留其已知右下安全带
          if (!hgRect || hgRect.width <= 0 || hgRect.height <= 0) {
            hgRect = { left: Math.max(0, winW - 360), top: Math.max(0, winH - 200), right: Math.max(0, winW - 200), bottom: Math.max(0, winH - 40), width: 160, height: 160 };
          }
        }
        if (hgRect && hgRect.width > 0 && hgRect.height > 0) avoidRect(hgRect);
      }

      // 同步避让同屏 Gemini 与 Neko 桌宠
      for (const peerId of ['agy-gemini-pet-root', 'opp-neko-pet-root']) {
        const peerEl = doc.getElementById?.(peerId);
        if (!peerEl || peerEl.hidden === true) continue;
        const pStyle = G.getComputedStyle?.(peerEl);
        if (pStyle && (pStyle.display === 'none' || pStyle.visibility === 'hidden' || pStyle.opacity === '0')) continue;
        avoidRect(peerEl.getBoundingClientRect?.());
      }

      const toolbars =
        typeof doc.querySelectorAll === 'function'
          ? Array.from(doc.querySelectorAll('[data-testid="input-box-bottom-toolbar"]') || [])
          : [doc.querySelector?.('[data-testid="input-box-bottom-toolbar"]')].filter(Boolean);
      for (const tb of toolbars) {
        if (!tb || tb.hidden === true || tb.getAttribute?.('aria-hidden') === 'true') continue;
        const tbRect = tb.getBoundingClientRect?.();
        if (!tbRect || tbRect.width <= 0 || tbRect.height <= 0) continue;
        if (tbRect.bottom < composerRect.top - 56 || tbRect.top > composerRect.top + 8) continue;
        const btns =
          typeof tb.querySelectorAll === 'function'
            ? Array.from(tb.querySelectorAll('button') || [])
            : [];
        for (const btn of btns) {
          if (!btn || btn.hidden === true) continue;
          const bRect = btn.getBoundingClientRect?.();
          if (!bRect || bRect.width <= 0 || bRect.height <= 0) continue;
          const bodyHalf = Math.round(imgW * 0.38);
          const petLeft = centerX + shiftX - bodyHalf;
          const petRight = centerX + shiftX + bodyHalf;
          if (bRect.right > petLeft && bRect.left < petRight) {
            const rightShift = Math.round(bRect.right + 10 - (centerX - bodyHalf));
            if (centerX + rightShift + imgW / 2 <= winW - 8) {
              shiftX = rightShift;
            }
          }
        }
      }

      const minShift = Math.ceil(8 + imgW / 2 - centerX);
      const maxShift = Math.floor(winW - 8 - imgW / 2 - centerX);
      if (minShift <= maxShift) {
        shiftX = Math.max(minShift, Math.min(maxShift, shiftX));
      }
      return shiftX;
    }

    function setStyleVarIfChanged(el, k, v) {
      if (!el?.style) return;
      const cur = typeof el.style.getPropertyValue === 'function' ? el.style.getPropertyValue(k) : el.style[k];
      if (cur !== v) el.style.setProperty?.(k, v);
    }

    function applyOverlayViewportClamp(stage, el, cssVar, fallbackWidth) {
      if (!stage || !el) return;
      const winW = Number(G.innerWidth) || 1280;
      const rect = el.getBoundingClientRect?.();
      const width = rect && rect.width > 0 && rect.width <= 320 ? rect.width : fallbackWidth;
      const effCenterX = (hakimiLayoutState.centerX || 0) + (hakimiLayoutState.shiftX || 0);
      const halfW = width / 2;
      let clampX = 0;
      if (effCenterX - halfW < 8) {
        clampX = Math.round(8 - (effCenterX - halfW));
      } else if (effCenterX + halfW > winW - 8) {
        clampX = Math.round(winW - 8 - (effCenterX + halfW));
      }
      setStyleVarIfChanged(stage, cssVar, `${clampX}px`);
    }

    async function loadOutfitAssetsIfNeeded(outfit) {
      if (outfit === 'off') return null;
      if (hakimiAssetBundle && hakimiActiveOutfit === outfit) return hakimiAssetBundle;
      if (hakimiLoadingOutfit === outfit) return null;
      hakimiLoadingOutfit = outfit;
      const res = await bridge.call({ action: 'get-hakimi-outfit', outfit }, 10000);
      hakimiLoadingOutfit = '';
      if (!destroyed && res && res.ok && res.assets) {
        hakimiAssetBundle = res.assets;
        hakimiActiveOutfit = outfit;
        return hakimiAssetBundle;
      }
      return null;
    }

    function showHakimiBubble(text, durationMs = 2800) {
      const stage = doc.getElementById(PET_ID);
      if (!stage) return;
      const bubble = stage.querySelector('.opp-hakimi-bubble');
      if (bubble) {
        bubble.textContent = text;
        applyOverlayViewportClamp(stage, bubble, '--opp-bubble-clamp-x', 180);
      }
      hakimiBubbleActive = true;
      stage.setAttribute('data-bubble', '1');
      renderHakimiCloud();
      if (hakimiBubbleTimer) clearTimeout(hakimiBubbleTimer);
      hakimiBubbleTimer = setTimeout(() => {
        hakimiBubbleTimer = null;
        hakimiBubbleActive = false;
        stage.removeAttribute('data-bubble');
        renderHakimiCloud();
      }, durationMs);
    }

    function readDomActiveModel(compBox) {
      const scoped = compBox?.querySelector?.('[data-testid="model-selector-trigger"]');
      let trig = scoped || null;
      if (!trig && typeof doc.querySelectorAll === 'function') {
        const winW = Number(G.innerWidth) || 1280;
        const winH = Number(G.innerHeight) || 800;
        const all = Array.from(doc.querySelectorAll('[data-testid="model-selector-trigger"]') || []);
        trig =
          all.find((el) => {
            const r = el?.getBoundingClientRect?.();
            return r && r.width > 0 && r.height > 0 && r.right > 0 && r.left < winW && r.bottom > 0 && r.top < winH;
          }) ||
          all[0] ||
          null;
      }
      if (!trig) trig = doc.querySelector?.('[data-testid="model-selector-trigger"]') || null;
      const lbl = trig?.getAttribute?.('aria-label') || trig?.textContent || '';
      return String(lbl).trim();
    }

    function resolveActiveModelName(snapshotModel, compBox) {
      const domModel = readDomActiveModel(compBox);
      if (domModel && classifyModelFamily(domModel)) return domModel;
      return String(snapshotModel || domModel || '').trim();
    }

    function resolveActiveConversationId(latest) {
      const fromLatest = latest?.speed?.conversationId;
      if (typeof fromLatest === 'string' && fromLatest.trim()) return fromLatest.trim();
      const cidAttr = doc.querySelector?.('[data-cascade-id]')?.getAttribute?.('data-cascade-id');
      if (typeof cidAttr === 'string' && /^[0-9a-f-]{36}$/i.test(cidAttr.trim())) return cidAttr.trim();
      const locStr = String(G.location?.pathname || '') + ' ' + String(G.location?.href || '');
      const m = locStr.match(/\/c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      return m ? m[1] : undefined;
    }

    function hideHakimiCloud() {
      hakimiHovered = false;
      hakimiMetricsSeq += 1;
      if (hakimiSyncPollTimer) {
        clearTimeout(hakimiSyncPollTimer);
        hakimiSyncPollTimer = null;
      }
      const stage = doc.getElementById(PET_ID);
      const cloud = stage?.querySelector?.('.opp-hakimi-cloud');
      if (cloud) cloud.hidden = true;
    }

    function renderHakimiCloud() {
      const stage = doc.getElementById(PET_ID);
      if (!stage) return;
      const cloud = stage.querySelector?.('.opp-hakimi-cloud');
      if (!cloud) return;
      if (!hakimiHovered || hakimiCollapsed || modalOpen || destroyed || hakimiBubbleActive) {
        cloud.hidden = true;
        return;
      }
      cloud.hidden = false;

      const winW = Number(G.innerWidth) || 1280;
      const effCenterX = (hakimiLayoutState.centerX || 0) + (hakimiLayoutState.shiftX || 0);
      if (effCenterX < 170) stage.setAttribute('data-cloud-align', 'left');
      else if (effCenterX > winW - 170) stage.setAttribute('data-cloud-align', 'right');
      else stage.removeAttribute('data-cloud-align');
      applyOverlayViewportClamp(stage, cloud, '--opp-cloud-clamp-x', 210);

      const latest = G.__agPrismMetricsBridge?.getLatestSnapshot?.() || null;
      const groups =
        Array.isArray(hakimiMetrics.groups) && hakimiMetrics.groups.length
          ? hakimiMetrics.groups
          : Array.isArray(latest?.groups)
          ? latest.groups
          : [];
      const snapModel =
        latest?.speed?.context?.model ||
        latest?.speed?.model ||
        hakimiMetrics.model ||
        '';
      const modelName = resolveActiveModelName(snapModel, detectComposerBox()?.box);

      const grp = pickActiveFiveHourGroup(groups, modelName);
      const five = extractFiveHourWindow(grp);

      const hdrEl = cloud.querySelector('.opp-hakimi-cloud-hdr');
      const fiveEl = cloud.querySelector('[data-role="5h"]');
      const fillEl = cloud.querySelector('[data-role="bar-fill"]');
      const tokEl = cloud.querySelector('[data-role="tokens"]');

      if (hdrEl) {
        hdrEl.textContent = grp?.name || grp?.id || '5h 配额';
      }
      if (fiveEl) {
        if (five) {
          fiveEl.textContent = `${five.pct}%`;
          if (five.remaining <= 0.15) fiveEl.setAttribute('data-warn', '2');
          else if (five.remaining <= 0.35) fiveEl.setAttribute('data-warn', '1');
          else fiveEl.removeAttribute('data-warn');
        } else {
          fiveEl.textContent = '—';
          fiveEl.removeAttribute('data-warn');
        }
      }
      if (fillEl) {
        if (five) {
          fillEl.style.width = `${five.pct}%`;
          if (five.remaining <= 0.15) fillEl.setAttribute('data-warn', '2');
          else if (five.remaining <= 0.35) fillEl.setAttribute('data-warn', '1');
          else fillEl.removeAttribute('data-warn');
        } else {
          fillEl.style.width = '0%';
          fillEl.removeAttribute('data-warn');
        }
      }
      if (tokEl) {
        const latestTok = latest?.usage?.todayTokens;
        const tokVal =
          hakimiMetrics.todayTokens !== null && hakimiMetrics.todayTokens !== undefined
            ? hakimiMetrics.todayTokens
            : typeof latestTok === 'number' && Number.isFinite(latestTok)
            ? latestTok
            : null;
        tokEl.textContent =
          tokVal !== null
            ? formatHakimiTokens(tokVal)
            : hakimiMetrics.loaded
            ? '—'
            : '…';
      }
    }

    async function refreshHakimiMetrics() {
      if (destroyed || !hakimiHovered) return;
      const reqSeq = ++hakimiMetricsSeq;
      const mb = G.__agPrismMetricsBridge;
      const latest = mb?.getLatestSnapshot?.() || null;
      const cid = resolveActiveConversationId(latest);

      let bridgeSnap = null;
      if (mb && typeof mb.getMetrics === 'function') {
        try {
          bridgeSnap = await mb.getMetrics({
            ...(cid ? { conversationId: cid } : {}),
            includeUsage: true,
          });
        } catch {}
      }
      if (destroyed || reqSeq !== hakimiMetricsSeq || !hakimiHovered) return;

      let groups =
        Array.isArray(bridgeSnap?.groups) && bridgeSnap.groups.length
          ? bridgeSnap.groups
          : Array.isArray(latest?.groups)
          ? latest.groups
          : [];
      let snapModel = String(
        bridgeSnap?.speed?.context?.model ||
          bridgeSnap?.speed?.model ||
          latest?.speed?.context?.model ||
          latest?.speed?.model ||
          ''
      ).trim();
      let model = resolveActiveModelName(snapModel, detectComposerBox()?.box);
      let todayTokens =
        typeof bridgeSnap?.usage?.todayTokens === 'number' && Number.isFinite(bridgeSnap.usage.todayTokens)
          ? bridgeSnap.usage.todayTokens
          : typeof latest?.usage?.todayTokens === 'number' && Number.isFinite(latest.usage.todayTokens)
          ? latest.usage.todayTokens
          : null;
      let syncing = Boolean(bridgeSnap?.usage?.syncing);

      if (groups.length || todayTokens !== null) {
        hakimiMetrics = { model, groups, todayTokens, loaded: todayTokens !== null, syncing };
        renderHakimiCloud();
      }

      if ((todayTokens === null || !groups.length) && typeof G[PLUS_BINDING] === 'function') {
        const rpcRes = await bridge.call(
          { action: 'get-hakimi-metrics', ...(cid ? { conversationId: cid } : {}) },
          6000
        );
        if (destroyed || reqSeq !== hakimiMetricsSeq || !hakimiHovered) return;
        if (rpcRes && rpcRes.ok) {
          if (Array.isArray(rpcRes.groups) && rpcRes.groups.length) groups = rpcRes.groups;
          if (rpcRes.model) snapModel = String(rpcRes.model).trim();
          model = resolveActiveModelName(snapModel, detectComposerBox()?.box);
          if (typeof rpcRes.todayTokens === 'number' && Number.isFinite(rpcRes.todayTokens)) {
            todayTokens = rpcRes.todayTokens;
          }
          syncing = Boolean(rpcRes.syncing);
        }
      }

      hakimiMetrics = { model, groups, todayTokens, loaded: true, syncing };
      renderHakimiCloud();

      if (syncing && hakimiHovered && !destroyed && reqSeq === hakimiMetricsSeq) {
        if (hakimiSyncPollTimer) clearTimeout(hakimiSyncPollTimer);
        hakimiSyncPollTimer = setTimeout(() => {
          hakimiSyncPollTimer = null;
          if (!destroyed && hakimiHovered) void refreshHakimiMetrics();
        }, 1500);
        hakimiSyncPollTimer?.unref?.();
      }
    }

    function teardownHakimiDom() {
      hakimiBubbleActive = false;
      hideHakimiCloud();
      if (hakimiBubbleTimer) clearTimeout(hakimiBubbleTimer);
      hakimiBubbleTimer = null;
      observedComposerRect = null;
      observedComposerRectAt = 0;
      doc.getElementById(PET_ID)?.remove?.();
      doc.getElementById(PET_RESTORE_ID)?.remove?.();
    }

    async function syncHakimiStage() {
      if (destroyed) return;
      const mode = String(cfg.hakimiPetMode || 'dynamic').toLowerCase();
      if (mode === 'off') {
        teardownHakimiDom();
        return;
      }
      const comp = detectComposerBox();
      if (typeof G.ResizeObserver === 'function') {
        if (comp?.box && comp.box !== observedComposerEl) {
          if (!composerRo) {
            composerRo = new G.ResizeObserver(() => {
              observedComposerRectAt = 0;
              scheduleDomSync();
            });
          } else {
            try { composerRo.disconnect(); } catch {}
          }
          observedComposerEl = comp.box;
          try { composerRo.observe(comp.box); } catch {}
        } else if (!comp?.box && observedComposerEl) {
          try { composerRo?.disconnect?.(); } catch {}
          observedComposerEl = null;
          observedComposerRect = null;
          observedComposerRectAt = 0;
        }
      }
      if (!comp || modalOpen) {
        hideHakimiCloud();
        const st = doc.getElementById(PET_ID);
        if (st) st.hidden = true;
        const rb = doc.getElementById(PET_RESTORE_ID);
        if (rb) rb.hidden = true;
        return;
      }

      const layout = computeHakimiLayout(comp.rect, hakimiCollapsed);
      hakimiLayoutState = layout;

      if (hakimiCollapsed) {
        hideHakimiCloud();
        const st = doc.getElementById(PET_ID);
        if (st) st.hidden = true;
        let rb = doc.getElementById(PET_RESTORE_ID);
        if (!rb) {
          rb = markOwned(doc.createElement('button'));
          rb.id = PET_RESTORE_ID;
          rb.type = 'button';
          rb.textContent = '🐾 哈基米';
          rb.title = '点击展开停靠版哈基米';
          rb.addEventListener('click', (ev) => {
            ev.stopPropagation();
            hakimiCollapsed = false;
            void syncHakimiStage();
          });
          (doc.body || doc.documentElement).appendChild(rb);
        }
        const rbLeft = `${layout.centerX}px`;
        const rbBottom = `${Math.max(8, layout.bottomPx)}px`;
        const rbShift = `${layout.shiftX}px`;
        if (rb.hidden) rb.hidden = false;
        if (rb.style.left !== rbLeft) rb.style.left = rbLeft;
        if (rb.style.bottom !== rbBottom) rb.style.bottom = rbBottom;
        setStyleVarIfChanged(rb, '--opp-hakimi-shift-x', rbShift);
        return;
      }

      doc.getElementById(PET_RESTORE_ID)?.remove?.();

      const bundle =
        hakimiAssetBundle && hakimiActiveOutfit === mode
          ? hakimiAssetBundle
          : await loadOutfitAssetsIfNeeded(mode);
      if (destroyed || !bundle) return;

      const rawAct = detectWorkActivity();
      const isBusyNow = rawAct !== 'idle';
      if (hakimiWasBusy && !isBusyNow) {
        hakimiBusySinceDoneAt = Date.now();
      }
      hakimiWasBusy = isBusyNow;
      const effectiveAct = isBusyNow
        ? rawAct
        : Date.now() - hakimiBusySinceDoneAt < 3200
        ? 'done'
        : 'idle';

      const pose = selectPoseForState(mode, effectiveAct);
      const dataUri = bundle[pose] || Object.values(bundle)[0] || '';
      if (!dataUri) return;

      let stage = doc.getElementById(PET_ID);
      if (!stage) {
        stage = markOwned(doc.createElement('div'));
        stage.id = PET_ID;

        const wrap = doc.createElement('div');
        wrap.id = PET_WRAP_ID;
        wrap.title = '左键互动 · 双击打盹 · 右键收起';

        const bubble = doc.createElement('div');
        bubble.className = 'opp-hakimi-bubble';
        const cloud = doc.createElement('div');
        cloud.className = 'opp-hakimi-cloud';
        cloud.setAttribute('data-opp-hakimi-cloud', '1');
        cloud.hidden = true;
        const cloudHdr = doc.createElement('div');
        cloudHdr.className = 'opp-hakimi-cloud-hdr';
        cloudHdr.textContent = '5h 配额';
        const row5h = doc.createElement('div');
        row5h.className = 'opp-hakimi-cloud-row';
        const lbl5h = doc.createElement('span');
        lbl5h.className = 'opp-hakimi-cloud-lbl';
        lbl5h.textContent = '5h 剩余';
        const val5h = doc.createElement('span');
        val5h.className = 'opp-hakimi-cloud-val';
        val5h.setAttribute('data-role', '5h');
        val5h.textContent = '—';
        row5h.appendChild(lbl5h);
        row5h.appendChild(val5h);
        const barWrap = doc.createElement('div');
        barWrap.className = 'opp-hakimi-cloud-bar';
        const barFill = doc.createElement('div');
        barFill.className = 'opp-hakimi-cloud-fill';
        barFill.setAttribute('data-role', 'bar-fill');
        barWrap.appendChild(barFill);
        const rowTok = doc.createElement('div');
        rowTok.className = 'opp-hakimi-cloud-row';
        const lblTok = doc.createElement('span');
        lblTok.className = 'opp-hakimi-cloud-lbl';
        lblTok.textContent = '今日 Token';
        const valTok = doc.createElement('span');
        valTok.className = 'opp-hakimi-cloud-val';
        valTok.setAttribute('data-role', 'tokens');
        valTok.textContent = '—';
        rowTok.appendChild(lblTok);
        rowTok.appendChild(valTok);
        cloud.appendChild(cloudHdr);
        cloud.appendChild(row5h);
        cloud.appendChild(barWrap);
        cloud.appendChild(rowTok);

        const img = doc.createElement('img');
        img.id = PET_IMG_ID;
        img.alt = 'Hakimi Pet';
        wrap.appendChild(bubble);
        wrap.appendChild(cloud);
        wrap.appendChild(img);
        stage.appendChild(wrap);

        stage.addEventListener('mouseenter', () => {
          if (destroyed || hakimiCollapsed || modalOpen) return;
          hakimiHovered = true;
          hakimiBubbleActive = false;
          if (hakimiBubbleTimer) {
            clearTimeout(hakimiBubbleTimer);
            hakimiBubbleTimer = null;
          }
          stage.removeAttribute('data-bubble');
          renderHakimiCloud();
          void refreshHakimiMetrics();
        });
        stage.addEventListener('mouseleave', () => {
          hideHakimiCloud();
        });
        stage.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const msg = HAKIMI_SPEECHES[Math.floor(Math.random() * HAKIMI_SPEECHES.length)];
          showHakimiBubble(msg);
        });
        stage.addEventListener('dblclick', (ev) => {
          ev.stopPropagation();
          hakimiSleepy = !hakimiSleepy;
          showHakimiBubble(hakimiSleepy ? '呼呼…打个小盹 💤' : '满血复活！继续干活 ✨', 2000);
          void syncHakimiStage();
        });
        stage.addEventListener('contextmenu', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          hakimiCollapsed = true;
          hideHakimiCloud();
          void syncHakimiStage();
        });
        (doc.body || doc.documentElement).appendChild(stage);
      }

      const leftPx = `${layout.centerX}px`;
      const bottomPx = `${layout.bottomPx}px`;
      const shiftPx = `${layout.shiftX}px`;
      if (stage.hidden) stage.hidden = false;
      if (stage.style.left !== leftPx) stage.style.left = leftPx;
      if (stage.style.bottom !== bottomPx) stage.style.bottom = bottomPx;
      setStyleVarIfChanged(stage, '--opp-hakimi-shift-x', shiftPx);

      const img = doc.getElementById(PET_IMG_ID) || stage.querySelector('img');
      if (img) {
        const imgW = `${layout.imgW}px`;
        const imgH = `${layout.imgH}px`;
        if (img.style.width !== imgW) img.style.width = imgW;
        if (img.style.height !== imgH) img.style.height = imgH;
        if (hakimiPose !== `${mode}:${pose}`) {
          img.src = dataUri;
          hakimiPose = `${mode}:${pose}`;
        }
      }
      if (hakimiHovered) renderHakimiCloud();
    }

    // ── 5. Native Electron Right-Click Context Menu zh-CN Translation ────────
    function isZhContextMenuEnabled() {
      const mode = String(cfg.hostLocalization || 'on').toLowerCase();
      if (mode === 'off') return false;
      const rawLang = String(cfg.language || cfg.lang || doc.documentElement?.getAttribute?.('data-ag-prism-lang') || '')
        .trim()
        .toLowerCase()
        .replace(/_/g, '-');
      if (rawLang && rawLang !== 'auto') {
        return rawLang === 'zh' || /^zh-(?:cn|hans|sg)(?:-|$)/.test(rawLang);
      }
      const navLang = String(
        (G.navigator && ((G.navigator.languages && G.navigator.languages[0]) || G.navigator.language)) || ''
      )
        .trim()
        .split(/[.@]/)[0]
        .toLowerCase()
        .replace(/_/g, '-');
      if (navLang) {
        if (navLang === 'zh' || /^zh-(?:cn|hans|sg)(?:-|$)/.test(navLang)) return true;
        return mode === 'on';
      }
      return true;
    }

    function translateContextMenuLabel(label) {
      if (typeof label !== 'string' || !/[A-Za-z]/.test(label)) return label;
      const m = /^(\s*)(.*?)(\s*)$/.exec(label);
      const lead = m ? m[1] : '';
      const core = m ? m[2] : label.trim();
      const tail = m ? m[3] : '';
      if (!core) return label;
      if (Object.prototype.hasOwnProperty.call(ZH_CONTEXT_MENU_DICT, core)) {
        return `${lead}${ZH_CONTEXT_MENU_DICT[core]}${tail}`;
      }
      const hostLookup = G.__agPrismHostI18n?.translateText;
      if (typeof hostLookup === 'function') {
        try {
          const hit = hostLookup(core);
          if (typeof hit === 'string' && hit && hit !== core) {
            return `${lead}${hit}${tail}`;
          }
        } catch {}
      }
      const defMatch = /^(.+?)\s+\(Default\)$/i.exec(core);
      if (defMatch) {
        const inner = translateContextMenuLabel(defMatch[1]);
        return `${lead}${inner} (默认)${tail}`;
      }
      const openInMatch = /^Open in (.+)$/i.exec(core);
      if (openInMatch) {
        const targetMap = {
          'Side Panel': '侧边栏',
          Browser: '浏览器',
          'External Browser': '外部浏览器',
          'Default Browser': '默认浏览器',
          'New Tab': '新标签页',
          'New Window': '新窗口',
          Tab: '标签页',
        };
        const rawTarget = openInMatch[1].trim();
        const mappedTarget = targetMap[rawTarget] || rawTarget;
        return `${lead}在${mappedTarget}中打开${tail}`;
      }
      return label;
    }

    function formatContextMenuAccelerator(acc) {
      if (typeof acc !== 'string' || !acc) return acc;
      return acc
        .replace(/\u2303/g, 'Control+')
        .replace(/\u2325/g, 'Alt+')
        .replace(/\u21e7/g, 'Shift+')
        .replace(/\u2318/g, 'CmdOrCtrl+')
        .replace(/\u23ce/g, 'Enter');
    }

    function isEditableContextTarget(target) {
      if (!target || typeof target !== 'object') return false;
      const tag = String(target.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (target.isContentEditable) return true;
      if (typeof target.closest === 'function') {
        if (target.closest('[contenteditable="true"], [contenteditable=""], .monaco-editor, .xterm')) {
          return true;
        }
      }
      return false;
    }

    function looksLikeContextMenuArray(raw) {
      if (!Array.isArray(raw) || raw.length === 0) return false;
      let hasMenuEntry = false;
      for (const it of raw) {
        if (!it) continue;
        if (typeof it !== 'object') return false;
        if (it.type === 'section-header' || it.type === 'row' || it.type === 'show-more') {
          return false;
        }
        if (
          typeof it.label === 'string' ||
          typeof it.onClick === 'function' ||
          typeof it.click === 'function' ||
          it.type === 'submenu'
        ) {
          hasMenuEntry = true;
        }
      }
      return hasMenuEntry;
    }

    function normalizeContextMenuItems(rawList, ev) {
      if (!Array.isArray(rawList)) return [];
      const mapped = [];
      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const type = item.type;
        if (type === 'separator') {
          if (mapped.length === 0 || mapped[mapped.length - 1].type === 'separator') continue;
          mapped.push({ type: 'separator' });
          continue;
        }
        let subItems;
        if (Array.isArray(item.items)) {
          subItems = normalizeContextMenuItems(item.items, ev);
        } else if (typeof item.items === 'function') {
          try {
            subItems = normalizeContextMenuItems(item.items(ev), ev);
          } catch {
            subItems = undefined;
          }
        }
        mapped.push({
          ...item,
          onClick: typeof item.onClick === 'function' ? item.onClick : typeof item.click === 'function' ? item.click : undefined,
          disabled: item.disabled !== undefined ? Boolean(item.disabled) : item.enabled !== undefined ? !item.enabled : false,
          items: subItems,
        });
      }
      while (mapped.length > 0 && mapped[mapped.length - 1].type === 'separator') {
        mapped.pop();
      }
      return mapped;
    }

    function findFiberHostNode(fiber) {
      if (fiber?.stateNode && typeof fiber.stateNode.contains === 'function') return fiber.stateNode;
      let child = fiber?.child;
      for (let i = 0; child && i < 10; i += 1, child = child.child) {
        if (child.stateNode && typeof child.stateNode.contains === 'function') {
          return child.stateNode;
        }
      }
      return null;
    }

    function findContextMenuFiber(target, ev) {
      if (!target || typeof target !== 'object') return null;
      if (typeof target.closest === 'function' && (target.closest('[data-opp-owned="1"]') || target.closest(`#${MODAL_ID}`))) {
        return null;
      }
      if (isEditableContextTarget(target)) return null;
      const hoverPopup = typeof target.closest === 'function' ? target.closest('[data-hover-card-popup]') : null;

      let curEl = target;
      let startFiber = null;
      for (let hops = 0; curEl && hops < 16; hops += 1) {
        const keys = Object.keys(curEl);
        const fk = keys.find((k) => k.startsWith('__reactFiber$'));
        if (fk && curEl[fk]) {
          startFiber = curEl[fk];
          break;
        }
        curEl = curEl.parentElement || curEl.parentNode || null;
      }
      if (!startFiber) return null;

      let f = startFiber;
      let crossedPortal = false;
      for (let depth = 0; f && depth < 60; depth += 1, f = f.return) {
        if (f.tag === 4) {
          crossedPortal = true;
        }
        const p = f.memoizedProps;
        if (!p || typeof p !== 'object' || p.disabled === true) continue;
        if (!Array.isArray(p.items) && typeof p.items !== 'function') continue;
        if (hoverPopup) {
          if (crossedPortal) continue;
          const hostNode = findFiberHostNode(f);
          if (hostNode && !hoverPopup.contains(hostNode)) {
            continue;
          }
        }
        let rawItems;
        try {
          rawItems = typeof p.items === 'function' ? p.items(ev) : p.items;
        } catch {
          continue;
        }
        if (!looksLikeContextMenuArray(rawItems)) continue;
        const normalized = normalizeContextMenuItems(rawItems, ev);
        if (normalized.length > 0) {
          return { props: p, items: normalized };
        }
      }
      return null;
    }

    function buildNativeMenuTemplate(items, clickMap, prefix = 'cmi') {
      const out = [];
      for (let i = 0; i < items.length; i += 1) {
        const d = items[i];
        const id = d.id || `${prefix}-${i}`;
        if (typeof d.onClick === 'function') {
          clickMap.set(id, d.onClick);
        }
        const entry = {
          id,
          label: typeof d.label === 'string' ? translateContextMenuLabel(d.label) : d.label,
          type: d.type && d.type !== 'item' && d.type !== 'label' ? d.type : 'normal',
          checked: d.checked,
          disabled: d.type === 'label' ? true : Boolean(d.disabled),
          accelerator: d.accelerator ? formatContextMenuAccelerator(d.accelerator) : undefined,
        };
        if (Array.isArray(d.items) && d.items.length > 0) {
          entry.submenu = buildNativeMenuTemplate(d.items, clickMap, `${id}-sub`);
        }
        out.push(entry);
      }
      return out;
    }

    function handleNativeContextMenu(ev) {
      if (destroyed || !ev || ev.defaultPrevented) return;
      if (!isZhContextMenuEnabled()) return;
      const showFn = G.electronNative?.showContextMenu;
      if (typeof showFn !== 'function') return;

      const found = findContextMenuFiber(ev.target, ev);
      if (!found) return;

      const clickMap = new Map();
      const template = buildNativeMenuTemplate(found.items, clickMap);
      if (!template.length) return;

      ev.preventDefault?.();
      ev.stopPropagation?.();
      ev.stopImmediatePropagation?.();

      try {
        Promise.resolve(showFn.call(G.electronNative, template))
          .then((clickedId) => {
            try {
              if (clickedId && clickMap.has(clickedId)) {
                clickMap.get(clickedId)();
              }
            } catch {}
          })
          .catch(() => {});
      } catch {}
    }

    // ── Lifecycle & Observers ────────────────────────────────────────────────
    function scheduleDomSync() {
      if (destroyed || domSyncTimer || doc.hidden) return;
      const elapsed = Date.now() - lastDomSyncAt;
      const delay = elapsed >= 280 ? 80 : Math.max(80, 280 - elapsed);
      domSyncTimer = setTimeout(() => {
        domSyncTimer = null;
        if (destroyed || doc.hidden) return;
        lastDomSyncAt = Date.now();
        ensureStyle();
        anchorTitleButtons();
        glass12Ctrl?.syncLayoutFlags?.();
        syncModelPanels();
        void syncHakimiStage();
      }, delay);
      domSyncTimer?.unref?.();
    }

    const start = () => {
      ensureStyle();
      applyGlass12Now(glassCfg, { persist: false });
      anchorTitleButtons();
      syncModelPanels();
      void fetchWeather(false);
      void syncHakimiStage();

      if (typeof G.MutationObserver === 'function') {
        domMo = new G.MutationObserver((mutations) => {
          if (destroyed || doc.hidden || domSyncTimer) return;
          for (const m of mutations) {
            const t = m.target;
            if (t && typeof t.closest === 'function' && t.closest(`[data-opp-owned="1"],#${MODAL_ID},#opp-neko-pet-root,#agy-gemini-pet-root,#agy-gemini-pet-particles,#agy-gemini-pet-fx,#agy-gemini-pet-menu,#hagemi-pet-host,.ag-cs-ripple-host,#opp-capsule-strip,[id^="opp-capsule-pop-"],#opp-bookmarks-fab,[data-testid="model-selector-panel"],.ces-ag-section`)) {
              if (m.type === 'childList' && m.addedNodes?.length && t.closest('[data-testid="model-selector-panel"]')) {
                syncModelPanels();
              }
              continue;
            }
            scheduleDomSync();
            break;
          }
        });
        try {
          domMo.observe(doc.body || doc.documentElement, { childList: true, subtree: true });
        } catch {}
      }

      on(G, 'resize', () => {
        observedComposerRectAt = 0;
        scheduleDomSync();
      });
      on(G, 'contextmenu', handleNativeContextMenu, true);

      weatherState.timer = setInterval(() => {
        if (!destroyed && cfg.showWeather !== false) void fetchWeather(true);
      }, 30 * 60 * 1000);
      weatherState.timer?.unref?.();

      hakimiTimer = setInterval(() => {
        if (!destroyed && !doc.hidden) {
          hakimiTick = (hakimiTick + 1) % 2;
          void syncHakimiStage();
        }
      }, 1200);
      hakimiTimer?.unref?.();
    };

    start();

    const api = {
      sync(nextCfg) {
        if (destroyed) return;
        const prevCity = cfg.weatherCity;
        const prevShow = cfg.showWeather;
        const prevDay = cfg.weatherDay;
        const hasNext = nextCfg && typeof nextCfg === 'object';
        const nextHasGlassJson = hasNext && Object.prototype.hasOwnProperty.call(nextCfg, 'glass12Config');
        const nextHasSbGlass = hasNext && Object.prototype.hasOwnProperty.call(nextCfg, 'sidebarLiquidGlass');
        const prevGlassStr = cfg.glass12Config;
        cfg = { ...cfg, ...(hasNext ? nextCfg : {}) };
        if (glassSaveTimer && pendingGlassSerialized !== null) {
          cfg.glass12Config = prevGlassStr;
        } else if (nextHasGlassJson) {
          glassCfg = glassEngine
            ? glassEngine.parseGlass12ConfigJson(cfg.glass12Config, cfg)
            : { ...glassCfg, enabled: cfg.sidebarLiquidGlass !== false && cfg.sidebarLiquidGlass !== 'off' };
        } else if (nextHasSbGlass) {
          const nextOn = cfg.sidebarLiquidGlass !== false && cfg.sidebarLiquidGlass !== 'off';
          glassCfg = glassEngine
            ? glassEngine.sanitizeGlass12Config({ ...glassCfg, enabled: nextOn }, cfg)
            : { ...glassCfg, enabled: nextOn };
        }
        applyGlass12Now(glassCfg, { persist: false });
        if (cfg.weatherDay === 'today' || cfg.weatherDay === 'tomorrow') {
          weatherState.day = cfg.weatherDay;
        }
        if (cfg.weatherCity && cfg.weatherCity !== prevCity) {
          weatherState.city = cfg.weatherCity;
          void fetchWeather(true);
        } else if (cfg.showWeather !== prevShow || cfg.weatherDay !== prevDay) {
          formatWeatherButton();
          if (cfg.showWeather !== false && !weatherState.data) void fetchWeather(false);
        }
        if (modalOpen) {
          syncAllSegs();
          if (cityInputEl && doc.activeElement !== cityInputEl) {
            cityInputEl.value = String(cfg.weatherCity || weatherState.city || '西安');
          }
          refreshWeatherPreviewInModal();
        }
        nekoSettingsCtrl?.syncCfg?.(cfg);
        syncModelPanels();
        void syncHakimiStage();
      },
      openModal,
      openSettingsTab,
      closeModal,
      toggleModal,
      setModelCategory(cat) {
        if (cat === 'gemini' || cat === 'other') {
          activeModelCategory = cat;
          syncModelPanels();
        }
      },
      refreshWeather: () => fetchWeather(true),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (domSyncTimer) { clearTimeout(domSyncTimer); domSyncTimer = null; }
        if (weatherState.timer) clearInterval(weatherState.timer);
        if (weatherState.retryTimer) clearTimeout(weatherState.retryTimer);
        if (hakimiTimer) clearInterval(hakimiTimer);
        if (hakimiBubbleTimer) clearTimeout(hakimiBubbleTimer);
        if (nekoToastTimer) clearTimeout(nekoToastTimer);
        try { nekoSettingsCtrl?.destroy?.(); } catch {}
        nekoSettingsCtrl = null;
        doc.getElementById('opp-neko-settings-css')?.remove?.();
        if (glassSaveTimer) {
          clearTimeout(glassSaveTimer);
          glassSaveTimer = null;
          flushPendingGlassPersist();
        }
        try {
          glass12Ctrl?.destroy?.();
        } catch {}
        try {
          domMo?.disconnect?.();
        } catch {}
        try {
          composerRo?.disconnect?.();
          observedComposerEl = null;
          observedComposerRect = null;
          observedComposerRectAt = 0;
        } catch {}
        while (cleanups.length) {
          const fn = cleanups.pop();
          try {
            fn();
          } catch {}
        }
        try {
          bridge.dispose();
        } catch {}
        doc.getElementById(STYLE_ID)?.remove?.();
        doc.getElementById(REFINE_STYLE_ID)?.remove?.();
        doc.getElementById(TOPBAR_GROUP_ID)?.remove?.();
        doc.getElementById(LAUNCHER_ID)?.remove?.();
        doc.getElementById(WEATHER_ID)?.remove?.();
        doc.getElementById(MODAL_ID)?.remove?.();
        teardownHakimiDom();
        for (const bar of Array.from(doc.querySelectorAll?.(`.${MP_TABS_CLASS}`) || [])) {
          bar.remove();
        }
        for (const el of Array.from(doc.querySelectorAll?.(`[${MP_HIDDEN_ATTR}]`) || [])) {
          el.removeAttribute(MP_HIDDEN_ATTR);
        }
        try {
          delete G.__agPrismPlus;
          delete G.__agPrismPlusBridge;
          delete G.__agPrismPlusResolve;
          delete G.__agPrismGlass12;
        } catch {}
      },
      getState: () => ({
        destroyed,
        modalOpen,
        activeTab,
        activeModelCategory,
        weatherCity: weatherState.city,
        weatherDay: weatherState.day,
        hakimiMode: cfg.hakimiPetMode || 'dynamic',
        hakimiCollapsed,
      }),
      __classifyModelLabel: classifyModelLabel,
    };

    G.__agPrismPlus = api;
    return api;
  }

  G.__agPrismPlusFactory = mountPrismPlus;
  if (!G.__agPrismPlusDisableAutoBoot && G.document?.documentElement) {
    mountPrismPlus(G.__agPrismPlusBootCfg || {});
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
