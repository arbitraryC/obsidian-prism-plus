// Obsidian Prism Plus — Ch26 Floating Neko Pet Runtime (Zero-ASAR, Zero-innerHTML)
// 5-frame state machine, Q-elastic press/drag-snap, WebAudio SFX, 3-step click bubble,
// 10s turn-end quota delta bubble, 4s passthrough review/permission alert bubble, right-click settings jump.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const ROOT_ID = 'opp-neko-pet-root';
  const STYLE_ID = 'opp-neko-pet-style';
  const PARTICLE_CLS = 'opp-neko-particle';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FRAME_KEYS = ['idle', 'eat', 'grin', 'xd', 'wait'];
  const REVIEW_AUTO_HIDE_MS = 4000;
  const REVIEW_GRACE_MS = 2500;
  const TURN_BUBBLE_MS = 10000;
  const AUDIO_IDLE_MS = 60000;
  const RELEASE_LEAD_MS = 28;
  const BRIDGE_MAX_RETRY = 20;
  const BRIDGE_RETRY_MS = 250;

  const DEFAULT_ANCHOR = Object.freeze({
    v: 2,
    hAnchor: 'right',
    hDist: 0,
    vAnchor: 'bottom',
    vDist: 0,
  });

  const DEFAULT_PREFS = Object.freeze({
    prefsVersion: 2,
    enabled: true,
    size: 112,
    bubbleScale: 1,
    opacity: 1,
    soundEnabled: true,
    soundSet: 'boing',
    volume: 0.78,
    customAudioPath: '',
    completionEasterEgg: true,
    completionSound: false,
    turnCostBubble: true,
    reviewAlertEnabled: true,
    reviewAlertSound: true,
    skin: 'purple',
    anchor: DEFAULT_ANCHOR,
    patCount: 0,
    customDialogues: [],
    customFrames: { idle: '', eat: '', grin: '', xd: '', wait: '' },
  });

  const BUILTIN_DIALOGUES = [
    '好猫猫... ♥',
    '好模型... ↓',
    'token 自由喵～',
    '今天也要一起写厉害的代码喵！',
    'Gemini 5h 还有 {quota_5h}% 呢，放心使唤本喵～',
    '上下文才占 {ctx_pct}%，本喵还很有精神喵！',
    '本对话已用 {tokens} token 啦，真能聊喵～',
    '吃饱大米就继续干活喵！',
    '不知道用户有什么用…反正本喵很可爱喵！',
    '别戳太用力啦……会变笨的喵 ><',
  ];

  const PAT_CURSOR_SVG = encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 28 28">' +
      '<path d="M12.5 4.2c-.9 0-1.6.7-1.6 1.6v6.7l-.9-.9c-.7-.7-1.8-.7-2.4 0-.7.7-.6 1.8.1 2.4l4.1 4.2c1.1 1.1 2.5 1.8 4.1 1.8h2.6c2.7 0 4.9-2.2 4.9-4.9V9.8c0-.8-.7-1.5-1.5-1.5s-1.5.7-1.5 1.5v1.6h-.5V7.1c0-.8-.7-1.5-1.5-1.5s-1.5.7-1.5 1.5v3.6h-.5V5.8c0-.9-.7-1.6-1.6-1.6s-1.6.7-1.6 1.6v4.9h-.5V5.8c0-.9-.7-1.6-1.6-1.6z" fill="#fff" stroke="#3b2d5e" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  );

  const PET_CSS = `
#${ROOT_ID}{position:fixed;z-index:9930;user-select:none;-webkit-user-select:none;-webkit-user-drag:none;-webkit-app-region:no-drag;app-region:no-drag;pointer-events:none;transition:left .22s cubic-bezier(.22,1,.36,1),top .22s cubic-bezier(.22,1,.36,1),opacity .2s ease;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
#${ROOT_ID}.is-dragging,#${ROOT_ID}.is-resizing{transition:none !important}
#${ROOT_ID}[hidden]{display:none !important}
#${ROOT_ID} *{box-sizing:border-box;-webkit-app-region:no-drag;app-region:no-drag}
#${ROOT_ID},#${ROOT_ID}:focus,#${ROOT_ID}:focus-visible,#${ROOT_ID} *,#${ROOT_ID} *:focus,#${ROOT_ID} *:focus-visible{outline:none !important;outline-width:0 !important;-webkit-focus-ring-color:transparent !important;-webkit-tap-highlight-color:transparent !important}
#${ROOT_ID} .opp-neko-stage,#${ROOT_ID} .opp-neko-avatar-btn,#${ROOT_ID} .opp-neko-frame{border:0 !important;box-shadow:none !important}
#${ROOT_ID} .opp-neko-stage{position:relative;pointer-events:auto;width:var(--opp-neko-size,112px);height:var(--opp-neko-size,112px);display:flex;align-items:flex-end;justify-content:flex-end}
#${ROOT_ID}.is-left .opp-neko-stage{justify-content:flex-start}
#${ROOT_ID}.is-top .opp-neko-stage{align-items:flex-start}
#${ROOT_ID} .opp-neko-avatar-btn{position:relative;width:100%;height:100%;padding:0;margin:0;border:0;background:transparent;cursor:url("data:image/svg+xml,${PAT_CURSOR_SVG}") 13 9,pointer;touch-action:none;transform-origin:50% 100%;transition:transform .24s cubic-bezier(.34,1.56,.64,1),filter .2s ease;filter:drop-shadow(0 4px 12px rgba(15,13,38,.28))}
#${ROOT_ID}.is-top .opp-neko-avatar-btn{transform-origin:50% 0%}
#${ROOT_ID} .opp-neko-avatar-btn:hover{filter:drop-shadow(0 6px 16px rgba(109,40,217,.36))}
#${ROOT_ID}.is-dragging .opp-neko-avatar-btn{cursor:grabbing;transform:scale(1.04) rotate(-2deg)}
#${ROOT_ID} .opp-neko-avatar-btn.is-pressed{transform:scaleX(1.06) scaleY(.87) !important;transition:transform .07s ease-out !important}
#${ROOT_ID} .opp-neko-avatar-flip{width:100%;height:100%;position:relative;transition:transform .26s ease;pointer-events:none}
#${ROOT_ID}.is-left .opp-neko-avatar-flip{transform:scaleX(-1)}
#${ROOT_ID} .opp-neko-avatar-anim{width:100%;height:100%;position:relative;pointer-events:none;animation:oppNekoFloat 4.4s ease-in-out infinite}
#${ROOT_ID}[data-pose="eat"] .opp-neko-avatar-anim{animation:oppNekoEat .68s ease-in-out infinite}
#${ROOT_ID}[data-pose="xd"] .opp-neko-avatar-anim{animation:oppNekoPoke .38s ease-out}
#${ROOT_ID}[data-pose="grin"] .opp-neko-avatar-anim{animation:oppNekoGrin .55s ease-in-out infinite}
#${ROOT_ID}[data-pose="wait"] .opp-neko-avatar-anim{animation:oppNekoWait .9s ease-in-out infinite}
@keyframes oppNekoFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-2.5px)}}
@keyframes oppNekoEat{0%,100%{transform:translateY(0) scale(1,1)}35%{transform:translateY(1px) scale(1.02,.98)}70%{transform:translateY(-2px) scale(.99,1.02)}}
@keyframes oppNekoPoke{0%{transform:scale(1.04,.94) rotate(-2deg)}45%{transform:scale(.97,1.04) rotate(2deg)}100%{transform:scale(1,1) rotate(0)}}
@keyframes oppNekoGrin{0%,100%{transform:translateY(0) rotate(-1deg)}50%{transform:translateY(-3px) rotate(1.5deg)}}
@keyframes oppNekoWait{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-3.5px) rotate(-1.6deg)}50%{transform:translateY(0) rotate(0)}75%{transform:translateY(-2.5px) rotate(1.6deg)}}
#${ROOT_ID} .opp-neko-frame{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom right;opacity:0;pointer-events:none;-webkit-user-drag:none;user-select:none}
#${ROOT_ID} .opp-neko-frame.is-active{opacity:1}
#${ROOT_ID} .opp-neko-thought-wrap{position:absolute;bottom:calc(100% - 4px);right:12px;width:min(calc(222px * var(--opp-neko-bubble-scale,1)),calc(100vw - 24px));height:calc(152px * var(--opp-neko-bubble-scale,1));pointer-events:none;opacity:0;transform:translateY(8px) scale(.92);transform-origin:76% 96%;transition:opacity .2s ease,transform .22s cubic-bezier(.34,1.4,.64,1),width .16s ease,height .16s ease;z-index:9}
#${ROOT_ID}.is-left .opp-neko-thought-wrap{right:auto;left:12px;transform-origin:24% 96%}
#${ROOT_ID}.is-top .opp-neko-thought-wrap{bottom:auto;top:calc(100% - 4px);transform:translateY(-8px) scale(.92);transform-origin:76% 4%}
#${ROOT_ID}.is-top.is-left .opp-neko-thought-wrap{transform-origin:24% 4%}
#${ROOT_ID}.is-bubble-open .opp-neko-thought-wrap{opacity:1;pointer-events:auto;transform:translateY(0) scale(1)}
#${ROOT_ID}.is-bubble-passthrough .opp-neko-thought-wrap,#${ROOT_ID}.is-bubble-passthrough .opp-neko-thought-wrap *,#${ROOT_ID}.is-bubble-passthrough .opp-neko-thought-hit{pointer-events:none !important;cursor:default !important}
#${ROOT_ID} .opp-neko-thought-svg{width:100%;height:100%;display:block;overflow:visible;filter:drop-shadow(0 8px 20px rgba(15,23,42,.22));transition:transform .25s ease}
#${ROOT_ID}.is-left .opp-neko-thought-svg{transform:scaleX(-1)}
#${ROOT_ID}.is-top .opp-neko-thought-svg{transform:scaleY(-1)}
#${ROOT_ID}.is-top.is-left .opp-neko-thought-svg{transform:scale(-1,-1)}
#${ROOT_ID}.is-review-alert .opp-neko-thought-svg ellipse{stroke:#d97706}
#${ROOT_ID} .opp-neko-thought-hit{position:absolute;left:8%;top:5%;width:84%;height:65%;border-radius:999px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:calc(8px * var(--opp-neko-bubble-scale,1)) calc(18px * var(--opp-neko-bubble-scale,1));overflow:hidden;transition:opacity .16s ease}
#${ROOT_ID}.is-top .opp-neko-thought-hit{top:30%}
#${ROOT_ID} .opp-neko-thought-hit.is-fading{opacity:0}
#${ROOT_ID} .opp-neko-th-label{font-size:calc(11px * var(--opp-neko-bubble-scale,1));font-weight:700;color:#3b4b8c;line-height:1.2}
#${ROOT_ID} .opp-neko-th-hero{font-size:calc(21px * var(--opp-neko-bubble-scale,1));font-weight:900;line-height:1.1;margin:1px 0 2px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
#${ROOT_ID} .opp-neko-th-sub{font-size:calc(10px * var(--opp-neko-bubble-scale,1));font-weight:600;color:#5b6b88;line-height:1.25;font-variant-numeric:tabular-nums}
#${ROOT_ID} .opp-neko-th-line{font-size:calc(13px * var(--opp-neko-bubble-scale,1));font-weight:800;color:#33418c;line-height:1.35;word-break:break-word;max-width:100%;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
#${ROOT_ID} .opp-neko-th-proj{font-size:calc(14px * var(--opp-neko-bubble-scale,1));font-weight:900;color:#b45309;line-height:1.25;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${ROOT_ID} .opp-neko-th-hint{margin-top:3px;font-size:calc(9px * var(--opp-neko-bubble-scale,1));color:#94a3b8;font-weight:600}
.${PARTICLE_CLS}{position:fixed;z-index:9932;pointer-events:none;font-size:14px;font-weight:700;animation:oppNekoParticleRise .92s cubic-bezier(.22,1,.36,1) forwards}
@keyframes oppNekoParticleRise{0%{opacity:0;transform:translate(-50%,0) scale(.6)}20%{opacity:1;transform:translate(-50%,-10px) scale(1.12)}100%{opacity:0;transform:translate(-50%,-48px) scale(.88)}}
@media (prefers-reduced-motion:reduce){#${ROOT_ID} .opp-neko-avatar-anim{animation:none !important}}
`;

  function fmtTok(n) {
    const v = Number(n) || 0;
    if (v <= 0) return '0';
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v >= 10_000_000 ? 1 : 2).replace(/\.0+$/, '')}M`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(v));
  }

  function fmtResetCompact(isoOrMs) {
    const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs || '');
    if (!ms || !Number.isFinite(ms)) return '';
    const diff = Math.max(0, ms - Date.now());
    if (diff <= 0) return '即将重置';
    const mins = Math.floor(diff / 60000);
    const hrs = Math.floor(mins / 60);
    const days = Math.floor(hrs / 24);
    if (days > 0) return `${days}d${hrs % 24}h`;
    if (hrs > 0) return `${hrs}h${mins % 60}m`;
    return `${Math.max(1, mins)}m`;
  }

  function pctColor(pct, invertForRemaining) {
    const val = Number(pct) || 0;
    if (invertForRemaining) {
      if (val <= 15) return '#ef4444';
      if (val <= 35) return '#f59e0b';
      return '#10b981';
    }
    if (val >= 90) return '#ef4444';
    if (val >= 78) return '#f97316';
    if (val >= 62) return '#eab308';
    return '#10b981';
  }

  function stripDataUriBase64(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    const idx = s.indexOf(';base64,');
    return idx >= 0 ? s.slice(idx + 8).trim() : s;
  }

  function normalizeAnchor(raw) {
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_ANCHOR };
    const hAnchor = raw.hAnchor === 'left' ? 'left' : 'right';
    const vAnchor = raw.vAnchor === 'top' ? 'top' : 'bottom';
    const hDist = Number.isFinite(Number(raw.hDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.hDist)))) : 0;
    const vDist = Number.isFinite(Number(raw.vDist)) ? Math.max(0, Math.min(4000, Math.round(Number(raw.vDist)))) : 0;
    return { v: 2, hAnchor, hDist, vAnchor, vDist };
  }

  function mergePrefs(base, patch) {
    const src = { ...DEFAULT_PREFS, ...(base || {}), ...(patch && typeof patch === 'object' ? patch : {}) };
    src.enabled = src.enabled !== false;
    src.size = Math.max(64, Math.min(200, Math.round(Number(src.size) || DEFAULT_PREFS.size)));
    src.bubbleScale = Math.max(0.65, Math.min(1.6, Math.round((Number(src.bubbleScale) || 1) * 100) / 100));
    const op = Number(src.opacity);
    src.opacity = Number.isFinite(op) ? Math.max(0.35, Math.min(1, Math.round(op * 100) / 100)) : 1;
    src.soundEnabled = src.soundEnabled !== false;
    src.soundSet = ['boing', 'nya', 'duck', 'custom'].includes(src.soundSet) ? src.soundSet : 'boing';
    const vol = Number(src.volume);
    src.volume = Number.isFinite(vol) ? Math.max(0, Math.min(1, Math.round(vol * 100) / 100)) : DEFAULT_PREFS.volume;
    src.customAudioPath = typeof src.customAudioPath === 'string' ? src.customAudioPath.trim() : '';
    src.completionEasterEgg = src.completionEasterEgg !== false;
    src.completionSound = Boolean(src.completionSound);
    src.turnCostBubble = src.turnCostBubble !== false;
    src.reviewAlertEnabled = src.reviewAlertEnabled !== false;
    src.reviewAlertSound = src.reviewAlertSound !== false;
    src.skin = src.skin === 'heterochromia' ? 'heterochromia' : 'purple';
    src.anchor = normalizeAnchor(src.anchor);
    const pats = Number(src.patCount);
    src.patCount = Number.isFinite(pats) && pats >= 0 ? Math.floor(pats) : 0;
    src.customDialogues = Array.isArray(src.customDialogues)
      ? src.customDialogues.map((x) => String(x || '').trim().slice(0, 120)).filter(Boolean).slice(0, 60)
      : [];
    const cf = src.customFrames && typeof src.customFrames === 'object' ? src.customFrames : {};
    src.customFrames = {
      idle: typeof cf.idle === 'string' ? cf.idle.trim() : '',
      eat: typeof cf.eat === 'string' ? cf.eat.trim() : '',
      grin: typeof cf.grin === 'string' ? cf.grin.trim() : '',
      xd: typeof cf.xd === 'string' ? cf.xd.trim() : '',
      wait: typeof cf.wait === 'string' ? cf.wait.trim() : '',
    };
    return src;
  }

  function mountNekoPet(initialCfg, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const win = options.win || (typeof window !== 'undefined' ? window : G);
    const doc = options.doc || (win && win.document) || G.document;
    if (!doc) return null;

    // Tear down any existing instance cleanly before mounting fresh
    try {
      const prevInst = win.__agPrismNekoPet || G.__agPrismNekoPet;
      if (prevInst && typeof prevInst.destroy === 'function') prevInst.destroy();
    } catch {}

    let hostCfg = initialCfg && typeof initialCfg === 'object' ? { ...initialCfg } : {};
    let destroyed = false;
    let hasBooted = false;
    let bridgeRetryTimer = null;
    let bridgeRetryCount = 0;
    let pollTimer = null;
    let resizeTimer = null;
    let fadeTimer = null;
    let refreshInFlight = false;
    let rafScheduled = false;
    let domMo = null;
    const cleanups = [];
    const pendingTimers = new Set();

    const hud = {
      prefs: mergePrefs(DEFAULT_PREFS, { enabled: hostCfg.nekoPetEnabled !== false }),
      frames: {},
      defaultFrames: {},
      skins: { purple: {}, heterochromia: {} },
      soundsB64: {},
      activeConvId: '__init__',
      refreshSeq: 0,
      state: null,
      composing: false,
      bubbleStage: 0, // 0=closed, 1=quota/ctx, 2=dialogue, 3=turn-end(10s), 4=review-alert(4s passthrough)
      currentDialogue: '',
      lastDialogueText: '',
      pokeUntil: 0,
      pokeTimer: null,
      celebrateUntil: 0,
      celebrateTimer: null,
      pokeCombo: 0,
      lastPokeAt: 0,
      lastPointerClickAt: 0,
      wasThinking: false,
      turnBaseline: null,
      turnEndTimer: null,
      turnBubbleTimer: null,
      reviewBubbleTimer: null,
      turnSummary: null,
      activeReview: null,
      alertedReviewKeys: new Set(),
      dismissedReviewKeys: new Set(),
      reviewClearGrace: new Map(),
      curPose: 'idle',
    };

    // ---- Timer & Listener Registry ----
    function trackTimeout(fn, ms) {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        if (!destroyed) fn();
      }, ms);
      pendingTimers.add(id);
      return id;
    }

    function onEvent(target, type, fn, capture) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, capture);
      cleanups.push(() => {
        try {
          target.removeEventListener?.(type, fn, capture);
        } catch {}
      });
    }

    // ---- Bridge Helper ----
    function resolveBridge() {
      if (options.bridge && typeof options.bridge.call === 'function') return options.bridge;
      const b = (win && win.__agPrismPlusBridge) || G.__agPrismPlusBridge || null;
      return b && typeof b.call === 'function' ? b : null;
    }

    async function callBridge(payload, timeoutMs) {
      if (destroyed) return { ok: false, destroyed: true };
      const br = resolveBridge();
      if (!br) return { ok: false, offline: true, error: 'plus_bridge_offline' };
      try {
        const res = await br.call(payload, timeoutMs || 10000);
        return res && typeof res === 'object' ? res : { ok: false };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

    // ---- WebAudio Sound Engine ----
    let audioCtx = null;
    let audioSuspendTimer = null;
    const decodedAudio = Object.create(null);
    const decodingAudio = Object.create(null);
    let lastPressPlayback = { startedAt: 0, duration: 0, key: '' };

    function suspendAudioNow() {
      if (audioSuspendTimer) {
        clearTimeout(audioSuspendTimer);
        audioSuspendTimer = null;
      }
      if (audioCtx && audioCtx.state === 'running') {
        try { audioCtx.suspend(); } catch {}
      }
    }

    function armAudioIdle() {
      if (audioSuspendTimer) clearTimeout(audioSuspendTimer);
      audioSuspendTimer = setTimeout(() => {
        audioSuspendTimer = null;
        suspendAudioNow();
      }, AUDIO_IDLE_MS);
    }

    function getAudioCtx(createIfNeeded) {
      if (!hud.prefs.soundEnabled) return null;
      if (!audioCtx && createIfNeeded !== false) {
        const AC = (win && (win.AudioContext || win.webkitAudioContext)) || G.AudioContext || G.webkitAudioContext;
        if (!AC) return null;
        try {
          audioCtx = new AC({ latencyHint: 'interactive' });
        } catch {
          return null;
        }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        try { audioCtx.resume(); } catch {}
      }
      if (audioCtx) armAudioIdle();
      return audioCtx;
    }

    function base64ToArrayBuffer(raw) {
      const b64 = stripDataUriBase64(raw);
      if (!b64) return null;
      const atobFn = (win && win.atob) || G.atob;
      if (typeof atobFn === 'function') {
        const bin = atobFn(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes.buffer;
      }
      return null;
    }

    function decodeSoundKey(key, b64) {
      if (!key || !b64) return Promise.resolve(null);
      if (decodedAudio[key]) return Promise.resolve(decodedAudio[key]);
      if (decodingAudio[key]) return decodingAudio[key];
      const ctx = getAudioCtx(true);
      if (!ctx || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(null);
      try {
        const rawBuf = base64ToArrayBuffer(b64);
        if (!rawBuf) return Promise.resolve(null);
        decodingAudio[key] = new Promise((resolve) => {
          try {
            ctx.decodeAudioData(
              rawBuf,
              (buf) => {
                decodedAudio[key] = buf;
                delete decodingAudio[key];
                resolve(buf);
              },
              () => {
                delete decodingAudio[key];
                resolve(null);
              }
            );
          } catch {
            delete decodingAudio[key];
            resolve(null);
          }
        });
        return decodingAudio[key];
      } catch {
        return Promise.resolve(null);
      }
    }

    function warmActiveSounds() {
      if (!hud.prefs.soundEnabled || hud.composing) return;
      const set = hud.prefs.soundSet || 'boing';
      if (set === 'custom' && hud.soundsB64.custom) {
        void decodeSoundKey('custom', hud.soundsB64.custom);
      } else {
        const activeSet = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';
        if (hud.soundsB64[`${activeSet}_press`]) void decodeSoundKey(`${activeSet}_press`, hud.soundsB64[`${activeSet}_press`]);
        if (hud.soundsB64[`${activeSet}_release`]) void decodeSoundKey(`${activeSet}_release`, hud.soundsB64[`${activeSet}_release`]);
      }
      if (hud.soundsB64.combo_chime) void decodeSoundKey('combo_chime', hud.soundsB64.combo_chime);
      if (hud.soundsB64.review_alert) void decodeSoundKey('review_alert', hud.soundsB64.review_alert);
    }

    function playOscFallback(kind) {
      const ctx = getAudioCtx(true);
      if (!ctx || typeof ctx.createOscillator !== 'function') return;
      try {
        const now = ctx.currentTime || 0;
        const vol = Math.max(0, Math.min(1, Number(hud.prefs.volume) || 0.78)) * 0.22;
        if (vol <= 0.001) return;
        if (kind === 'alert') {
          [880, 1108.73, 1318.51].forEach((freq, idx) => {
            const t0 = now + idx * 0.095;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.15);
          });
          return;
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        if (kind === 'press') {
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(240, now + 0.055);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(vol, now + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.065);
        } else {
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(860, now + 0.09);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(vol, now + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.15);
        }
      } catch {}
    }

    function playDecodedBuffer(buf, delaySec) {
      const ctx = getAudioCtx(true);
      if (!ctx || !buf || typeof ctx.createBufferSource !== 'function') return false;
      const vol = Math.max(0, Math.min(1, Number(hud.prefs.volume) ?? 0.78));
      if (vol <= 0.001) return true;
      try {
        const gain = ctx.createGain();
        gain.gain.value = vol;
        gain.connect(ctx.destination);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(gain);
        src.start(delaySec > 0 ? (ctx.currentTime || 0) + delaySec : 0);
        return true;
      } catch {
        return false;
      }
    }

    function playKeyedSound(key, b64, delaySec, fallbackKind) {
      if (!hud.prefs.soundEnabled) return;
      const vol = Math.max(0, Math.min(1, Number(hud.prefs.volume) ?? 0.78));
      if (vol <= 0.001) return;
      if (decodedAudio[key]) {
        playDecodedBuffer(decodedAudio[key], delaySec || 0);
        return;
      }
      if (b64) {
        decodeSoundKey(key, b64).then((buf) => {
          if (destroyed) return;
          if (buf) playDecodedBuffer(buf, 0);
          else playOscFallback(fallbackKind || 'release');
        });
        return;
      }
      playOscFallback(fallbackKind || 'release');
    }

    function nowPerf() {
      try {
        if (win && win.performance && typeof win.performance.now === 'function') return win.performance.now();
      } catch {}
      return Date.now();
    }

    function playPressSound() {
      if (!hud.prefs.soundEnabled) return;
      const set = hud.prefs.soundSet || 'boing';
      if (set === 'custom') return;
      const key = `${set}_press`;
      const b64 = hud.soundsB64[key];
      const buf = decodedAudio[key];
      if (buf) {
        lastPressPlayback = { startedAt: nowPerf(), duration: buf.duration || 0.06, key };
        playDecodedBuffer(buf, 0);
      } else {
        lastPressPlayback = { startedAt: nowPerf(), duration: 0.06, key };
        playKeyedSound(key, b64, 0, 'press');
      }
    }

    function playPokeReleaseSound(isCombo) {
      if (!hud.prefs.soundEnabled) return;
      if (isCombo && hud.soundsB64.combo_chime) {
        playKeyedSound('combo_chime', hud.soundsB64.combo_chime, 0.02, 'release');
        return;
      }
      const set = hud.prefs.soundSet || 'boing';
      if (set === 'custom' && hud.soundsB64.custom) {
        playKeyedSound('custom', hud.soundsB64.custom, 0, 'release');
        return;
      }
      const activeSet = ['boing', 'nya', 'duck'].includes(set) ? set : 'boing';
      const key = `${activeSet}_release`;
      let delaySec = 0;
      if (lastPressPlayback.startedAt > 0 && lastPressPlayback.duration > 0) {
        const elapsed = (nowPerf() - lastPressPlayback.startedAt) / 1000;
        const remain = lastPressPlayback.duration - elapsed;
        if (remain > 0.005) delaySec = Math.max(0, remain - RELEASE_LEAD_MS / 1000);
      }
      playKeyedSound(key, hud.soundsB64[key], delaySec, 'release');
    }

    function playCompletionSound() {
      if (!hud.prefs.soundEnabled || !hud.prefs.completionSound) return;
      if (hud.soundsB64.combo_chime) {
        playKeyedSound('combo_chime', hud.soundsB64.combo_chime, 0, 'release');
      }
    }

    function playReviewAlertSound() {
      if (!hud.prefs.soundEnabled || hud.prefs.reviewAlertSound === false) return;
      playKeyedSound('review_alert', hud.soundsB64.review_alert, 0, 'alert');
    }

    // ---- DOM Visibility & Probing Helpers (Handbook 7.3 Safe) ----
    function isVisibleEl(el) {
      if (!el) return false;
      if (el.isConnected === false) return false;
      if (el.hidden === true) return false;
      if (typeof el.hasAttribute === 'function' && el.hasAttribute('hidden')) return false;
      if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') return false;
      if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
      if (typeof el.closest === 'function') {
        if (el.closest('[hidden]') || el.closest('[aria-hidden="true"]')) return false;
      }
      if (typeof el.getClientRects === 'function') {
        try {
          if (el.getClientRects().length === 0) return false;
        } catch {}
      }
      if (win && typeof win.getComputedStyle === 'function') {
        try {
          const st = win.getComputedStyle(el);
          if (st && (st.display === 'none' || st.visibility === 'hidden')) return false;
        } catch {}
      }
      return true;
    }

    function queryVisibleAll(selector, scope) {
      const rootNode = scope || doc;
      if (!rootNode) return [];
      if (typeof rootNode.querySelectorAll === 'function') {
        return Array.from(rootNode.querySelectorAll(selector)).filter((el) => isVisibleEl(el));
      }
      if (typeof rootNode.querySelector === 'function') {
        const single = rootNode.querySelector(selector);
        return single && isVisibleEl(single) ? [single] : [];
      }
      return [];
    }

    function isLikelyVisibleEl(el) {
      if (!el || el.isConnected === false || el.hidden === true) return false;
      if (typeof el.hasAttribute === 'function' && el.hasAttribute('hidden')) return false;
      if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') return false;
      if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
      if (typeof el.closest === 'function' && (el.closest('[hidden]') || el.closest('[aria-hidden="true"]'))) return false;
      return true;
    }

    function findLikelyVisibleEl(selector, scope) {
      const rootNode = scope || doc;
      if (!rootNode) return null;
      if (typeof rootNode.querySelectorAll === 'function') {
        const list = rootNode.querySelectorAll(selector);
        for (let i = 0; i < list.length; i += 1) {
          if (isLikelyVisibleEl(list[i])) return list[i];
        }
        return null;
      }
      const single = rootNode.querySelector?.(selector);
      return single && isLikelyVisibleEl(single) ? single : null;
    }

    function findVisibleEl(selector, scope) {
      const list = queryVisibleAll(selector, scope);
      return list.length > 0 ? list[0] : null;
    }

    let cachedConvView = null;
    let cachedConvId = '';
    let cachedConvKey = '';
    let convDomDirty = true;

    function detectActiveConvId() {
      const locPath = win && win.location && win.location.pathname ? String(win.location.pathname) : '';
      const locHash = win && win.location && win.location.hash ? String(win.location.hash) : '';
      const urlMatch = `${locPath} ${locHash}`.match(/\/c\/([0-9a-f-]{8,})/i);
      const urlConvId = urlMatch ? urlMatch[1].toLowerCase() : '';
      const docTitle = typeof doc.title === 'string' ? doc.title.trim() : '';
      const navKey = `${locPath}|${locHash}|${docTitle}`;

      if (
        domMo &&
        !convDomDirty &&
        cachedConvKey === navKey &&
        cachedConvView &&
        cachedConvView.isConnected !== false &&
        cachedConvView.hidden !== true &&
        cachedConvView.getAttribute?.('aria-hidden') !== 'true'
      ) {
        return cachedConvId;
      }

      const visibleViews = queryVisibleAll('[data-testid="conversation-view"]');
      let activeView = null;
      if (visibleViews.length > 0) {
        activeView =
          (urlConvId && visibleViews.find((v) => (v.getAttribute('data-cascade-id') || '').trim().toLowerCase() === urlConvId)) ||
          visibleViews[visibleViews.length - 1];
      }

      if (activeView) {
        const attr = (activeView.getAttribute('data-cascade-id') || '').trim();
        if (!attr || attr === 'conversation') {
          cachedConvView = activeView; cachedConvId = ''; cachedConvKey = navKey; convDomDirty = false;
          return '';
        }
        if (/^[0-9a-f-]{8,}$/i.test(attr)) {
          const domId = attr.toLowerCase();
          if (!urlConvId && locPath) {
            const hasMsg = Boolean(activeView.querySelector?.('[data-testid="user-input-step"], [data-testid="planner-response-text"]'));
            if (!hasMsg && (!docTitle || docTitle === 'Antigravity')) {
              cachedConvView = activeView; cachedConvId = ''; cachedConvKey = navKey; convDomDirty = false;
              return '';
            }
          }
          cachedConvView = activeView; cachedConvId = domId; cachedConvKey = navKey; convDomDirty = false;
          return domId;
        }
      }

      const hasAnyMsg = Boolean(doc.querySelector?.('[data-testid="user-input-step"], [data-testid="planner-response-text"]'));
      const inputBox = findVisibleEl('[data-testid="agent-input-box"]') || doc.querySelector?.('[data-testid="agent-input-box"]');
      const ancestor = inputBox && typeof inputBox.closest === 'function' ? inputBox.closest('[data-cascade-id]') : null;
      if (ancestor && isVisibleEl(ancestor)) {
        const a = (ancestor.getAttribute('data-cascade-id') || '').trim();
        if (!a || a === 'conversation') {
          cachedConvView = ancestor; cachedConvId = ''; cachedConvKey = navKey; convDomDirty = false;
          return '';
        }
        if (/^[0-9a-f-]{8,}$/i.test(a)) {
          if (!urlConvId && locPath && !hasAnyMsg && (!docTitle || docTitle === 'Antigravity')) {
            cachedConvView = ancestor; cachedConvId = ''; cachedConvKey = navKey; convDomDirty = false;
            return '';
          }
          cachedConvView = ancestor; cachedConvId = a.toLowerCase(); cachedConvKey = navKey; convDomDirty = false;
          return a.toLowerCase();
        }
      }

      if (visibleViews.length === 0 && !hasAnyMsg && (!docTitle || docTitle === 'Antigravity')) {
        cachedConvView = null; cachedConvId = ''; cachedConvKey = navKey; convDomDirty = false;
        return '';
      }
      cachedConvView = null; cachedConvId = urlConvId; cachedConvKey = navKey; convDomDirty = false;
      return urlConvId;
    }

    function detectDomBusy() {
      const btn = doc.querySelector?.('[data-tooltip-id="input-send-button-cancel-tooltip"]');
      return Boolean(btn && btn.isConnected !== false && !btn.hidden && btn.getAttribute?.('aria-hidden') !== 'true' && btn.style?.display !== 'none');
    }

    function isThinkingNow() {
      const conv = hud.state && hud.state.conv;
      return detectDomBusy() || Boolean(conv && conv.isThinking);
    }

    // ---- Metrics Extraction ----
    function normalizeConv(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const ctxTok = Number(raw.contextTokens ?? raw.currentTokens) || 0;
      const ctxMax = Number(raw.contextMaxTokens ?? raw.observedCeiling) || 0;
      const rawPct = raw.contextPct !== undefined ? raw.contextPct : raw.pct;
      const ctxPct =
        rawPct !== null && rawPct !== undefined && Number.isFinite(Number(rawPct))
          ? Math.round(Number(rawPct) * 10) / 10
          : ctxMax > 0
            ? Math.min(100, Math.round((ctxTok / ctxMax) * 1000) / 10)
            : null;
      return {
        ...raw,
        contextTokens: ctxTok,
        contextMaxTokens: ctxMax,
        contextPct: ctxPct,
        totalTokens: Number(raw.totalTokens) || 0,
      };
    }

    function normalizeBucket(b, fallbackKind) {
      if (!b || typeof b !== 'object') return null;
      const remPct =
        typeof b.remainingPct === 'number'
          ? b.remainingPct
          : typeof b.remaining === 'number'
            ? Math.round(Math.max(0, Math.min(1, b.remaining)) * 1000) / 10
            : typeof b.remainingFraction === 'number'
              ? Math.round(Math.max(0, Math.min(1, b.remainingFraction)) * 1000) / 10
              : null;
      const usedPct =
        typeof b.usedPct === 'number'
          ? b.usedPct
          : remPct !== null
            ? Math.round((100 - remPct) * 10) / 10
            : null;
      return {
        windowKind: b.windowKind || b.window || fallbackKind || '5h',
        windowLabel: b.windowLabel || (fallbackKind === 'weekly' ? 'Weekly' : '5-hour'),
        remainingPct: remPct,
        usedPct,
        resetMs: b.resetMs || b.resetAtMs || 0,
        resetAtIso: b.resetAtIso || b.resetAt || b.resetTime || '',
      };
    }

    function getQuotaMetrics() {
      const conv = normalizeConv(hud.state && hud.state.conv);
      const quota = (hud.state && hud.state.quota) || null;
      const groups = Array.isArray(quota && quota.groups)
        ? quota.groups
        : Array.isArray(hud.state && hud.state.groups)
          ? hud.state.groups
          : [];
      const activeModel = (conv && conv.modelLabel) || '';
      const activeGrp =
        (activeModel && /claude|gpt|anthropic|openai/i.test(activeModel)
          ? groups.find((g) => /claude|gpt/i.test(String(g.label || g.key || '')))
          : groups.find((g) => /gemini/i.test(String(g.label || g.key || '')) && !/argon/i.test(String(g.label || g.key || '')))) ||
        groups[0] ||
        null;

      let fiveH = null;
      let weekly = null;
      if (activeGrp) {
        if (Array.isArray(activeGrp.buckets) && activeGrp.buckets.length > 0) {
          const raw5 = activeGrp.buckets.find((b) => b.windowKind === '5h' || b.window === '5h') || activeGrp.buckets[0];
          const rawW = activeGrp.buckets.find((b) => b.windowKind === 'weekly' || b.window === 'weekly') || null;
          fiveH = normalizeBucket(raw5, '5h');
          weekly = normalizeBucket(rawW, 'weekly');
        } else if (activeGrp.windows && typeof activeGrp.windows === 'object') {
          fiveH = normalizeBucket(activeGrp.windows['5h'], '5h');
          weekly = normalizeBucket(activeGrp.windows.weekly, 'weekly');
        }
      }
      return { conv, groups, activeGrp, fiveH, weekly };
    }

    // ---- Review / Permission / Question Dual Detector ----
    let reviewDomDirty = true;
    let cachedReviewSignal = null;
    let cachedReviewKey = '';

    function detectDomProjectName() {
      for (const sel of ['[data-testid="project-header"]', '[data-testid="project-selector-trigger"]']) {
        const el = findLikelyVisibleEl(sel);
        const txt = el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : '';
        if (txt && !/^(Select|Choose|Projects?|选择项目|切换项目)$/i.test(txt)) {
          return txt.slice(0, 60);
        }
      }
      const conv = hud.state && hud.state.conv;
      if (conv && conv.projectName) return String(conv.projectName).trim();
      if (conv && conv.title) return String(conv.title).trim();
      const dt = typeof doc.title === 'string' ? doc.title.replace(/\s*[-—–|·]\s*Antigravity.*$/i, '').trim() : '';
      return dt && !/^Antigravity$/i.test(dt) ? dt : '当前项目';
    }

    function detectDomPendingReview() {
      const activeConvId = detectActiveConvId();
      const convKey = activeConvId || 'win';
      if (domMo && !reviewDomDirty && cachedReviewKey === convKey) {
        return cachedReviewSignal;
      }
      const convTitle = hud.state && hud.state.conv && hud.state.conv.title ? String(hud.state.conv.title).trim() : '';
      const projName = detectDomProjectName();

      const makeHit = (kind, label) => ({
        key: `dom:${convKey}:${kind}`,
        convId: activeConvId || '',
        projectName: projName,
        convTitle,
        kind,
        label,
        source: 'dom',
        extraCount: 0,
      });

      const cacheRet = (val) => {
        cachedReviewKey = convKey;
        cachedReviewSignal = val;
        reviewDomDirty = false;
        return val;
      };

      if (findLikelyVisibleEl('[data-testid="inline-permission-card"]')) {
        return cacheRet(makeHit('permission', '权限/命令待确认'));
      }
      if (findLikelyVisibleEl('[data-testid="ask-question-header-text"]') || findLikelyVisibleEl('[data-testid="ask-question-option"]')) {
        return cacheRet(makeHit('question', '提问等待主人回答'));
      }
      if (findLikelyVisibleEl('[data-testid="subagent-approve"]')) {
        return cacheRet(makeHit('permission', '子代理请求批准'));
      }
      if (findLikelyVisibleEl('[data-testid="interaction-takeover-card"]')) {
        return cacheRet(makeHit('review', '需要主人接管确认'));
      }
      const inlineCards = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll('[data-testid="inline-card"]') : [];
      for (let i = 0; i < inlineCards.length; i += 1) {
        const card = inlineCards[i];
        if (!isLikelyVisibleEl(card)) continue;
        if (findLikelyVisibleEl('[data-testid="inline-card-submit"]', card) || findLikelyVisibleEl('[data-testid="inline-card-next"]', card)) {
          return cacheRet(makeHit('review', '审查需求待确认'));
        }
      }
      const permSels = [
        '[data-testid="webview-prompt-card"]',
        '[data-testid="declared-permissions-modal"]',
        '[data-testid="computer-permissions-card"]',
        '[data-testid="external-link-confirm-modal"]',
        '[data-testid="toast-permission"]',
      ];
      for (const sel of permSels) {
        if (findLikelyVisibleEl(sel)) return cacheRet(makeHit('permission', '操作权限待确认'));
      }
      const reviewCardSels = [
        '[data-testid="artifact-card"]',
        '[data-testid="bubble-artifact-card"]',
        '[data-testid="changed-files-card"]',
      ];
      for (const sel of reviewCardSels) {
        const containers = typeof doc.querySelectorAll === 'function' ? doc.querySelectorAll(sel) : [];
        const startIdx = Math.max(0, containers.length - 4);
        for (let i = startIdx; i < containers.length; i += 1) {
          const box = containers[i];
          if (!isLikelyVisibleEl(box)) continue;
          const btns = typeof box.querySelectorAll === 'function' ? box.querySelectorAll('button') : [];
          for (let j = 0; j < btns.length; j += 1) {
            const btn = btns[j];
            const txt = String(btn.textContent || '').trim();
            if (!/^(Proceed|Approve|Allow|继续|批准|允许|确认)(\s*•.*)?$/i.test(txt)) continue;
            if (isLikelyVisibleEl(btn)) return cacheRet(makeHit('review', '方案/改动待审查确认'));
          }
        }
      }
      return cacheRet(null);
    }

    function isGraceSuppressed(item) {
      if (!item) return false;
      const now = Date.now();
      for (const [k, exp] of hud.reviewClearGrace.entries()) {
        if (exp <= now) hud.reviewClearGrace.delete(k);
      }
      if (item.key && (hud.reviewClearGrace.get(item.key) || 0) > now) return true;
      if (item.convId && (hud.reviewClearGrace.get(`conv:${item.convId}`) || 0) > now) return true;
      return false;
    }

    function resolveActiveReview() {
      if (hud.prefs.reviewAlertEnabled === false) return null;
      const activeConvId = detectActiveConvId();
      const domHit = detectDomPendingReview();
      const rpcList = hud.state && Array.isArray(hud.state.waitingProjects) ? hud.state.waitingProjects : [];

      const byConv = new Map();
      for (const raw of rpcList) {
        if (!raw || !raw.convId) continue;
        const item = {
          key: raw.key || `${raw.convId}:${raw.stepIndex ?? 0}`,
          convId: String(raw.convId).trim().toLowerCase(),
          projectName: String(raw.projectName || raw.convTitle || '当前项目').trim(),
          convTitle: String(raw.convTitle || '').trim(),
          kind: raw.kind || 'review',
          label: raw.label || '审查需求待确认',
          source: 'rpc',
          extraCount: 0,
        };
        if (!isGraceSuppressed(item)) byConv.set(item.convId, item);
      }

      if (domHit && !isGraceSuppressed(domHit)) {
        const domKeyId = domHit.convId || '__dom__';
        const rpcExisting = domHit.convId ? byConv.get(domHit.convId) : null;
        if (rpcExisting) {
          byConv.set(domKeyId, {
            ...rpcExisting,
            kind: domHit.kind || rpcExisting.kind,
            label: domHit.label || rpcExisting.label,
            projectName: rpcExisting.projectName || domHit.projectName,
            source: 'both',
          });
        } else {
          byConv.set(domKeyId, domHit);
        }
      }

      const uniqueConvs = Array.from(byConv.values());
      if (uniqueConvs.length === 0) return null;

      let chosen = null;
      if (activeConvId && byConv.has(activeConvId)) chosen = byConv.get(activeConvId);
      else if (byConv.has('__dom__')) chosen = byConv.get('__dom__');
      else chosen = uniqueConvs[0];

      return {
        ...chosen,
        extraCount: Math.max(0, uniqueConvs.length - 1),
        _allKeys: uniqueConvs.map((x) => x.key),
        _allConvTags: uniqueConvs.filter((x) => x.convId).map((x) => `conv:${x.convId}`),
      };
    }

    function clearReviewBubbleTimer() {
      if (hud.reviewBubbleTimer) {
        clearTimeout(hud.reviewBubbleTimer);
        hud.reviewBubbleTimer = null;
      }
    }

    function clearTurnBubbleTimer() {
      if (hud.turnBubbleTimer) {
        clearTimeout(hud.turnBubbleTimer);
        hud.turnBubbleTimer = null;
      }
    }

    const CONFIRM_TESTIDS = [
      '[data-testid="inline-permission-allow"]',
      '[data-testid="inline-permission-deny"]',
      '[data-testid="inline-card-submit"]',
      '[data-testid="inline-card-skip"]',
      '[data-testid="subagent-approve"]',
      '[data-testid="subagent-deny"]',
      '[data-testid="interaction-continue-button"]',
      '[data-testid="interaction-skip-button"]',
      '[data-testid="ask-question-option"]',
      '[data-testid="ask-question-dismiss-button"]',
      '[data-testid="webview-prompt-ok"]',
      '[data-testid="webview-prompt-cancel"]',
      '[data-testid="declared-permissions-confirm"]',
      '[data-testid="computer-permissions-continue"]',
      '[data-testid="external-link-confirm-open"]',
      '[data-testid="external-link-confirm-cancel"]',
    ];

    function isConfirmControlTarget(target) {
      if (!target || typeof target.closest !== 'function') return false;
      for (const sel of CONFIRM_TESTIDS) {
        if (target.closest(sel)) return true;
      }
      const btn = target.closest('button');
      if (btn && typeof btn.closest === 'function') {
        const inCard =
          btn.closest('[data-testid="artifact-card"]') ||
          btn.closest('[data-testid="bubble-artifact-card"]') ||
          btn.closest('[data-testid="changed-files-card"]');
        if (inCard) {
          const txt = String(btn.textContent || '').trim();
          if (/^(Proceed|Approve|Allow|Reject|Deny|Skip|继续|批准|允许|拒绝|跳过|确认)(\s*•.*)?$/i.test(txt)) {
            return true;
          }
        }
      }
      return false;
    }

    function syncReviewAlertState() {
      const rootEl = doc.getElementById(ROOT_ID);
      const next = resolveActiveReview();
      const prev = hud.activeReview;
      hud.activeReview = next;

      if (!next) {
        clearReviewBubbleTimer();
        hud.alertedReviewKeys.clear();
        hud.dismissedReviewKeys.clear();
        if (rootEl) rootEl.classList.remove('is-review-alert');
        if (hud.bubbleStage === 4) {
          hud.bubbleStage = 0;
          renderThoughtBubbleContent(false);
        }
        return false;
      }

      const liveSet = new Set([...(next._allKeys || []), ...(next._allConvTags || [])]);
      for (const k of Array.from(hud.alertedReviewKeys)) {
        if (!liveSet.has(k)) hud.alertedReviewKeys.delete(k);
      }

      if (rootEl) rootEl.classList.add('is-review-alert');

      const convTag = next.convId ? `conv:${next.convId}` : '';
      const alreadyAlerted = hud.alertedReviewKeys.has(next.key) || (convTag && hud.alertedReviewKeys.has(convTag));
      const isDismissed = hud.dismissedReviewKeys.has(next.key) || (convTag && hud.dismissedReviewKeys.has(convTag));

      if (!alreadyAlerted) {
        hud.alertedReviewKeys.add(next.key);
        if (convTag) hud.alertedReviewKeys.add(convTag);
        clearTurnBubbleTimer();
        clearReviewBubbleTimer();
        hud.turnSummary = null;
        hud.bubbleStage = 4;
        renderThoughtBubbleContent(false);
        const autoKey = next.key;
        const autoConvTag = convTag;
        hud.reviewBubbleTimer = trackTimeout(() => {
          hud.reviewBubbleTimer = null;
          if (autoKey) hud.dismissedReviewKeys.add(autoKey);
          if (autoConvTag) hud.dismissedReviewKeys.add(autoConvTag);
          if (hud.bubbleStage === 4) {
            hud.bubbleStage = 0;
            renderThoughtBubbleContent(false);
          }
        }, REVIEW_AUTO_HIDE_MS);

        playReviewAlertSound();
        if (rootEl && typeof rootEl.getBoundingClientRect === 'function') {
          const rect = rootEl.getBoundingClientRect();
          spawnParticles(rect.left + (rect.width || 112) * 0.48, rect.top + (rect.height || 112) * 0.25, true);
        }
      } else if (hud.bubbleStage === 4 && !isDismissed) {
        renderThoughtBubbleContent(false);
      }

      return !prev || prev.key !== next.key || prev.projectName !== next.projectName || prev.extraCount !== next.extraCount;
    }

    function markActiveReviewConfirmed() {
      if (!hud.activeReview) return;
      clearReviewBubbleTimer();
      const exp = Date.now() + REVIEW_GRACE_MS;
      const curConvId = detectActiveConvId();
      if (hud.activeReview.key) hud.reviewClearGrace.set(hud.activeReview.key, exp);
      const targetConv = hud.activeReview.convId || curConvId;
      if (targetConv) {
        hud.reviewClearGrace.set(`conv:${targetConv}`, exp);
        hud.reviewClearGrace.set(`dom:${targetConv}:${hud.activeReview.kind || 'review'}`, exp);
      } else {
        hud.reviewClearGrace.set(`dom:win:${hud.activeReview.kind || 'review'}`, exp);
      }

      const belongsToCurrent = !hud.activeReview.convId || !curConvId || hud.activeReview.convId === curConvId;
      if (belongsToCurrent) {
        hud.activeReview = null;
        const rootEl = doc.getElementById(ROOT_ID);
        if (rootEl) rootEl.classList.remove('is-review-alert');
        if (hud.bubbleStage === 4) {
          hud.bubbleStage = 0;
          renderThoughtBubbleContent(false);
        }
      }
      syncReviewAlertState();
      syncThinkingTransition();
      updatePetPoseDom();
      trackTimeout(() => {
        void refreshTelemetry(true);
      }, 450);
    }

    // ---- Pose & Thinking Transition ----
    function computePetPose() {
      const now = Date.now();
      if (now < hud.pokeUntil) return 'xd';
      if (hud.activeReview && hud.prefs.reviewAlertEnabled !== false) return 'wait';
      if (now < hud.celebrateUntil) return 'grin';
      if (isThinkingNow()) return 'eat';
      return 'idle';
    }

    function updatePetPoseDom() {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      const pose = computePetPose();
      if (hud.curPose !== pose || rootEl.getAttribute('data-pose') !== pose) {
        hud.curPose = pose;
        rootEl.setAttribute('data-pose', pose);
        const imgs = rootEl.querySelectorAll('.opp-neko-frame');
        for (const img of imgs) {
          const active = img.getAttribute('data-frame') === pose;
          if (active) img.classList.add('is-active');
          else img.classList.remove('is-active');
        }
      }
    }

    function triggerCelebrate(ms) {
      const dur = Number(ms) || 2200;
      hud.celebrateUntil = Date.now() + dur;
      if (hud.celebrateTimer) clearTimeout(hud.celebrateTimer);
      hud.celebrateTimer = trackTimeout(() => {
        hud.celebrateTimer = null;
        updatePetPoseDom();
      }, dur + 30);
      updatePetPoseDom();
    }

    function captureTurnBaseline() {
      const { conv, activeGrp, fiveH, weekly } = getQuotaMetrics();
      hud.turnBaseline = {
        convId: hud.activeConvId || (conv && conv.id) || '',
        startedAt: Date.now(),
        totalTokens: conv ? Number(conv.totalTokens) || 0 : 0,
        groupKey: (activeGrp && activeGrp.key) || '',
        groupLabel: (activeGrp && activeGrp.label) || 'Gemini',
        quota5hUsed: fiveH && typeof fiveH.usedPct === 'number' ? fiveH.usedPct : null,
        quotaWeekUsed: weekly && typeof weekly.usedPct === 'number' ? weekly.usedPct : null,
      };
    }

    function showTurnCompletionBubble(summary) {
      if (hud.activeReview || hud.bubbleStage === 4) return;
      clearTurnBubbleTimer();
      clearReviewBubbleTimer();
      hud.turnSummary = summary;
      hud.bubbleStage = 3;
      hud.currentDialogue = '';
      renderThoughtBubbleContent(false);
      hud.turnBubbleTimer = trackTimeout(() => {
        hud.turnBubbleTimer = null;
        if (hud.bubbleStage === 3) {
          hud.bubbleStage = 0;
          hud.turnSummary = null;
          renderThoughtBubbleContent(false);
        }
      }, TURN_BUBBLE_MS);
    }

    function scheduleTurnCompletionSummary() {
      const base = hud.turnBaseline;
      hud.turnBaseline = null;
      if (hud.prefs.turnCostBubble === false || !base) return;
      const targetConvId = base.convId || detectActiveConvId();
      if (hud.turnEndTimer) clearTimeout(hud.turnEndTimer);
      hud.turnEndTimer = trackTimeout(async () => {
        hud.turnEndTimer = null;
        if (isThinkingNow()) return;
        if (targetConvId && detectActiveConvId() !== targetConvId) return;
        const data = await callBridge({
          action: 'neko-get-state',
          convId: targetConvId,
          forceRefresh: 'turn-end',
        });
        if (destroyed || isThinkingNow()) return;
        if (targetConvId && detectActiveConvId() !== targetConvId) return;
        if (data && data.ok) {
          if (!targetConvId) data.conv = null;
          hud.state = data;
        }

        const { conv, groups, activeGrp, fiveH, weekly } = getQuotaMetrics();
        const matchedGrp = (base.groupKey && groups.find((g) => g.key === base.groupKey)) || activeGrp;
        let mFiveH = fiveH;
        let mWeekly = weekly;
        if (matchedGrp && Array.isArray(matchedGrp.buckets)) {
          mFiveH = normalizeBucket(matchedGrp.buckets.find((b) => b.windowKind === '5h') || matchedGrp.buckets[0], '5h') || fiveH;
          mWeekly = normalizeBucket(matchedGrp.buckets.find((b) => b.windowKind === 'weekly'), 'weekly') || weekly;
        }

        const after5 = mFiveH && typeof mFiveH.usedPct === 'number' ? mFiveH.usedPct : null;
        const afterW = mWeekly && typeof mWeekly.usedPct === 'number' ? mWeekly.usedPct : null;
        const delta5h = base.quota5hUsed !== null && after5 !== null ? Math.max(0, Math.round((after5 - base.quota5hUsed) * 10) / 10) : null;
        const deltaWeek = base.quotaWeekUsed !== null && afterW !== null ? Math.max(0, Math.round((afterW - base.quotaWeekUsed) * 10) / 10) : null;
        const afterTok = conv ? Number(conv.totalTokens) || 0 : base.totalTokens;
        const deltaTokens = Math.max(0, afterTok - (base.totalTokens || 0));

        showTurnCompletionBubble({
          groupShort: matchedGrp ? String(matchedGrp.label || 'Gemini').replace(/\s*models?\s*/gi, '').trim() : 'Gemini',
          delta5h,
          deltaWeek,
          rem5h: mFiveH && typeof mFiveH.remainingPct === 'number' ? mFiveH.remainingPct : null,
          remWeek: mWeekly && typeof mWeekly.remainingPct === 'number' ? mWeekly.remainingPct : null,
          deltaTokens,
          ctxPct: conv && conv.contextPct !== null && conv.contextPct !== undefined ? conv.contextPct : null,
        });
      }, 360);
    }

    function syncThinkingTransition() {
      const thinking = isThinkingNow();
      const curConvId = detectActiveConvId();
      if (!hud.wasThinking && thinking) {
        if (hud.turnEndTimer) {
          clearTimeout(hud.turnEndTimer);
          hud.turnEndTimer = null;
        }
        if (!hud.turnBaseline || (hud.turnBaseline.convId || '') !== (curConvId || '')) {
          captureTurnBaseline();
        }
      } else if (hud.wasThinking && !thinking) {
        if (hud.activeReview && (!hud.activeReview.convId || hud.activeReview.convId === curConvId)) {
          hud.wasThinking = false;
          return;
        }
        if (hud.prefs.completionEasterEgg !== false) {
          triggerCelebrate(2400);
          playCompletionSound();
        }
        scheduleTurnCompletionSummary();
      }
      hud.wasThinking = thinking;
    }

    // ---- Positioning & Anchor ----
    function computeAnchorFromRect(left, top, size) {
      const vw = Math.max(200, (win && win.innerWidth) || 1280);
      const vh = Math.max(200, (win && win.innerHeight) || 800);
      const leftDist = Math.max(0, left);
      const rightDist = Math.max(0, vw - (left + size));
      const topDist = Math.max(0, top);
      const bottomDist = Math.max(0, vh - (top + size));
      return {
        v: 2,
        hAnchor: leftDist <= rightDist ? 'left' : 'right',
        hDist: Math.round(Math.min(leftDist, rightDist)),
        vAnchor: topDist <= bottomDist ? 'top' : 'bottom',
        vDist: Math.round(Math.min(topDist, bottomDist)),
      };
    }

    function anchorToLeftTop(anchor, size) {
      const vw = Math.max(200, (win && win.innerWidth) || 1280);
      const vh = Math.max(200, (win && win.innerHeight) || 800);
      const a = anchor || DEFAULT_ANCHOR;
      const maxLeft = Math.max(0, vw - size);
      const maxTop = Math.max(0, vh - size);
      const hDist = Math.min(Math.max(0, Number(a.hDist) || 0), maxLeft);
      const vDist = Math.min(Math.max(0, Number(a.vDist) || 0), maxTop);
      return {
        left: a.hAnchor === 'left' ? hDist : Math.max(0, vw - size - hDist),
        top: a.vAnchor === 'top' ? vDist : Math.max(0, vh - size - vDist),
      };
    }

    function setToggleClass(el, cls, on) {
      if (!el || !el.classList) return;
      if (on) el.classList.add(cls);
      else el.classList.remove(cls);
    }

    function updateOrientationClasses(left, top, size) {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      const vw = Math.max(200, (win && win.innerWidth) || 1280);
      const vh = Math.max(200, (win && win.innerHeight) || 800);
      setToggleClass(rootEl, 'is-left', left + size / 2 < vw * 0.5);
      setToggleClass(rootEl, 'is-top', top + size / 2 < vh * 0.42);
    }

    function setPetLeftTop(left, top) {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return null;
      const sz = hud.prefs.size || 112;
      const vw = Math.max(200, (win && win.innerWidth) || 1280);
      const vh = Math.max(200, (win && win.innerHeight) || 800);
      const clampedL = Math.min(Math.max(0, Math.round(left)), Math.max(0, vw - sz));
      const clampedT = Math.min(Math.max(0, Math.round(top)), Math.max(0, vh - sz));
      rootEl.style.left = `${clampedL}px`;
      rootEl.style.top = `${clampedT}px`;
      rootEl.style.right = 'auto';
      rootEl.style.bottom = 'auto';
      updateOrientationClasses(clampedL, clampedT, sz);
      return { left: clampedL, top: clampedT };
    }

    function applyPetPositionFromAnchor() {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      const sz = Math.max(64, Math.min(200, Number(hud.prefs.size) || 112));
      const bs = Math.max(0.65, Math.min(1.6, Number(hud.prefs.bubbleScale) || 1));
      rootEl.style.setProperty('--opp-neko-size', `${sz}px`);
      rootEl.style.setProperty('--opp-neko-bubble-scale', String(bs));
      rootEl.style.opacity = String(Math.max(0.35, Math.min(1, Number(hud.prefs.opacity) ?? 1)));
      const pos = anchorToLeftTop(hud.prefs.anchor, sz);
      setPetLeftTop(pos.left, pos.top);
    }

    // ---- Dialogue Interpolation & Thought Bubble Rendering (Zero-innerHTML) ----
    function pickRandomDialogue() {
      const { conv, fiveH, weekly } = getQuotaMetrics();
      const custom = Array.isArray(hud.prefs.customDialogues) ? hud.prefs.customDialogues : [];
      const pool = [...custom, ...BUILTIN_DIALOGUES];
      let chosen = pool[Math.floor(Math.random() * pool.length)] || '好猫猫... ♥';
      if (pool.length > 1 && chosen === hud.lastDialogueText) {
        chosen = pool[(pool.indexOf(chosen) + 1) % pool.length];
      }
      hud.lastDialogueText = chosen;

      const ctxPct = conv && conv.contextPct !== null && conv.contextPct !== undefined ? String(conv.contextPct) : '0';
      const q5h = fiveH && typeof fiveH.remainingPct === 'number' ? String(fiveH.remainingPct) : '—';
      const qWeek = weekly && typeof weekly.remainingPct === 'number' ? String(weekly.remainingPct) : '—';
      return String(chosen)
        .replace(/\{quota_5h\}/g, q5h)
        .replace(/\{quota_week\}/g, qWeek)
        .replace(/\{ctx_pct\}/g, ctxPct)
        .replace(/\{ctx_used\}/g, conv ? fmtTok(conv.contextTokens) : '0')
        .replace(/\{ctx_max\}/g, conv && conv.contextMaxTokens ? fmtTok(conv.contextMaxTokens) : '?')
        .replace(/\{tokens\}/g, conv ? fmtTok(conv.totalTokens) : '0')
        .replace(/\{model\}/g, (conv && conv.modelLabel) || 'Gemini');
    }

    function mkDiv(cls, text, styles) {
      const el = doc.createElement('div');
      if (cls) el.className = cls;
      if (text !== undefined && text !== null) el.textContent = String(text);
      if (styles) {
        for (const [k, v] of Object.entries(styles)) el.style[k] = v;
      }
      return el;
    }

    function buildBubbleNodes() {
      const { conv, activeGrp, fiveH, weekly } = getQuotaMetrics();
      if (hud.bubbleStage === 1) {
        const grpShort = activeGrp ? String(activeGrp.label || 'Gemini').replace(/\s*models?\s*/gi, '').trim() : 'Gemini';
        const rem5 = fiveH && typeof fiveH.remainingPct === 'number' ? fiveH.remainingPct : null;
        const remCol = rem5 !== null ? pctColor(rem5, true) : '#3b4b8c';
        const heroStr = rem5 !== null ? `剩 ${rem5}%` : conv && conv.contextPct !== null ? `${conv.contextPct}%` : '同步中…';
        const reset5 = fiveH ? fmtResetCompact(fiveH.resetMs || fiveH.resetAtIso) : '';
        const weekStr = weekly && typeof weekly.remainingPct === 'number' ? `周剩 ${weekly.remainingPct}%` : '';
        const ctxStr = conv
          ? `上下文 ${conv.contextPct ?? '?'}% (${fmtTok(conv.contextTokens)}/${conv.contextMaxTokens ? fmtTok(conv.contextMaxTokens) : '?'})`
          : '暂无活跃对话';
        const tokStr = conv ? `已用 ${fmtTok(conv.totalTokens)} tok` : reset5 ? `${reset5} 重置` : '';
        const sub1 = [weekStr, reset5 ? `${reset5}重置` : ''].filter(Boolean).join(' · ');
        const sub2 = [ctxStr, tokStr].filter(Boolean).join(' · ');
        const nodes = [
          mkDiv('opp-neko-th-label', `${grpShort} 5h 额度`),
          mkDiv('opp-neko-th-hero', heroStr, { color: remCol }),
        ];
        if (sub1) nodes.push(mkDiv('opp-neko-th-sub', sub1));
        nodes.push(mkDiv('opp-neko-th-sub', sub2));
        return { sig: `1|${grpShort}|${heroStr}|${sub1}|${sub2}`, nodes };
      }
      if (hud.bubbleStage === 3 && hud.turnSummary) {
        const ts = hud.turnSummary;
        let heroText = '额度 <0.1%';
        let heroCol = '#10b981';
        if (typeof ts.delta5h === 'number' && ts.delta5h > 0) {
          heroText = `5h -${ts.delta5h}%`;
          heroCol = ts.delta5h >= 5 ? '#ef4444' : '#7c3aed';
        } else if (typeof ts.deltaWeek === 'number' && ts.deltaWeek > 0) {
          heroText = `周 -${ts.deltaWeek}%`;
          heroCol = ts.deltaWeek >= 5 ? '#ef4444' : '#7c3aed';
        }
        const remParts = [];
        if (ts.rem5h !== null) remParts.push(`5h 剩 ${ts.rem5h}%`);
        if (ts.remWeek !== null) remParts.push(`周剩 ${ts.remWeek}%`);
        const tokParts = [];
        if (ts.deltaTokens > 0) tokParts.push(`本轮 +${fmtTok(ts.deltaTokens)} tok`);
        if (ts.ctxPct !== null) tokParts.push(`上下文 ${ts.ctxPct}%`);
        const nodes = [
          mkDiv('opp-neko-th-label', `对话完成 · ${ts.groupShort || 'Gemini'}`),
          mkDiv('opp-neko-th-hero', heroText, { color: heroCol }),
        ];
        if (remParts.length) nodes.push(mkDiv('opp-neko-th-sub', remParts.join(' · ')));
        if (tokParts.length) nodes.push(mkDiv('opp-neko-th-sub', tokParts.join(' · ')));
        nodes.push(mkDiv('opp-neko-th-hint', '10秒后自动关闭 · 点击关闭'));
        return { sig: `3|${heroText}|${remParts.join(',')}|${tokParts.join(',')}`, nodes };
      }
      if (hud.bubbleStage === 4 && hud.activeReview) {
        const r = hud.activeReview;
        const headText = r.extraCount > 0 ? `⚠️ 待确认 (${r.extraCount + 1}个项目)` : '⚠️ 审查确认提醒';
        const detailParts = [r.label || '审查需求待确认'];
        if (r.convTitle && r.convTitle !== r.projectName) detailParts.push(r.convTitle.slice(0, 18));
        const projEl = mkDiv('opp-neko-th-proj', `【${r.projectName || '当前项目'}】`);
        projEl.title = r.projectName || '';
        const nodes = [
          mkDiv('opp-neko-th-label', headText, { color: '#d97706' }),
          projEl,
          mkDiv('opp-neko-th-sub', '请求主人确认啦！', { color: '#1e293b', fontWeight: '800' }),
          mkDiv('opp-neko-th-sub', detailParts.join(' · ')),
          mkDiv('opp-neko-th-hint', '4秒后自动收起 · 不遮挡点击'),
        ];
        return { sig: `4|${headText}|${r.projectName}|${detailParts.join(',')}`, nodes };
      }
      const text = hud.currentDialogue || pickRandomDialogue();
      hud.currentDialogue = text;
      return { sig: `2|${text}`, nodes: [mkDiv('opp-neko-th-line', text)] };
    }

    function applyBubbleNodes(hit, spec) {
      hit.__oppBubbleSig = spec.sig;
      hit.textContent = '';
      for (const n of spec.nodes) hit.appendChild(n);
    }

    function renderThoughtBubbleContent(withFade) {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      setToggleClass(rootEl, 'is-bubble-open', hud.bubbleStage > 0);
      setToggleClass(rootEl, 'is-bubble-passthrough', hud.bubbleStage === 4);
      rootEl.setAttribute('data-bubble-stage', String(hud.bubbleStage));
      if (hud.bubbleStage === 0) return;

      const hit = rootEl.querySelector('.opp-neko-thought-hit');
      if (!hit) return;

      const spec = buildBubbleNodes();
      if (withFade) {
        hit.classList.add('is-fading');
        if (fadeTimer) clearTimeout(fadeTimer);
        fadeTimer = trackTimeout(() => {
          fadeTimer = null;
          applyBubbleNodes(hit, spec);
          hit.classList.remove('is-fading');
        }, 120);
      } else if (hit.__oppBubbleSig !== spec.sig) {
        applyBubbleNodes(hit, spec);
      }
    }

    // ---- Floating Particles ----
    function spawnParticles(clientX, clientY, isCombo) {
      if (!doc.body) return;
      const glyphs = isCombo ? ['✦', '♥', '✨', '♪', '★'] : ['><', '✦', '♥'];
      const colors = ['#a78bfa', '#f472b6', '#60a5fa', '#fbbf24'];
      const count = isCombo ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const el = doc.createElement('span');
        el.className = PARTICLE_CLS;
        el.setAttribute('data-opp-owned', '1');
        el.textContent = glyphs[(i + Math.floor(Math.random() * glyphs.length)) % glyphs.length];
        el.style.color = colors[(i + Math.floor(Math.random() * colors.length)) % colors.length];
        el.style.left = `${Math.round(clientX + (Math.random() - 0.5) * 44)}px`;
        el.style.top = `${Math.round(clientY - 12 + (Math.random() - 0.5) * 20)}px`;
        doc.body.appendChild(el);
        trackTimeout(() => {
          try { el.remove(); } catch {}
        }, 950);
      }
    }

    // ---- Interactions ----
    function savePrefsPatch(patch) {
      hud.prefs = mergePrefs(hud.prefs, patch);
      applyPetPositionFromAnchor();
      updatePetWidget();
      return callBridge({ action: 'neko-save-prefs', patch }).then((res) => {
        if (!destroyed && res && res.ok && res.prefs && typeof res.prefs === 'object') {
          hud.prefs = mergePrefs(hud.prefs, res.prefs);
        }
        return hud.prefs;
      });
    }

    function handleCharacterLeftClick(e) {
      const now = Date.now();
      if (now - hud.lastPokeAt <= 1600) hud.pokeCombo += 1;
      else hud.pokeCombo = 1;
      hud.lastPokeAt = now;

      const isCombo = hud.pokeCombo >= 3;
      if (isCombo) {
        hud.pokeCombo = 0;
        hud.pokeUntil = 0;
        triggerCelebrate(2200);
      } else {
        hud.pokeUntil = now + 1150;
        if (hud.pokeTimer) clearTimeout(hud.pokeTimer);
        hud.pokeTimer = trackTimeout(() => {
          hud.pokeTimer = null;
          updatePetPoseDom();
        }, 1170);
      }

      playPokeReleaseSound(isCombo);

      const nextPat = (hud.prefs.patCount || 0) + 1;
      hud.prefs.patCount = nextPat;
      void callBridge({ action: 'neko-save-prefs', patch: { patCount: nextPat } });

      const rootEl = doc.getElementById(ROOT_ID);
      const rect = rootEl && typeof rootEl.getBoundingClientRect === 'function' ? rootEl.getBoundingClientRect() : null;
      const px = e && Number.isFinite(e.clientX) ? e.clientX : rect ? rect.left + (rect.width || 112) * 0.5 : 800;
      const py = e && Number.isFinite(e.clientY) ? e.clientY : rect ? rect.top + (rect.height || 112) * 0.3 : 600;
      spawnParticles(px, py, isCombo);

      clearTurnBubbleTimer();
      clearReviewBubbleTimer();
      hud.turnSummary = null;
      hud.bubbleStage = 1;
      hud.currentDialogue = '';
      updatePetPoseDom();
      renderThoughtBubbleContent(false);
      void refreshTelemetry(true);
    }

    function handleBubbleLeftClick(e) {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      if (hud.bubbleStage === 4) return;
      clearTurnBubbleTimer();
      clearReviewBubbleTimer();
      if (hud.bubbleStage === 1) {
        hud.bubbleStage = 2;
        hud.currentDialogue = pickRandomDialogue();
        renderThoughtBubbleContent(false);
      } else {
        hud.bubbleStage = 0;
        hud.currentDialogue = '';
        hud.turnSummary = null;
        renderThoughtBubbleContent(false);
      }
    }

    // ---- Frame & Skin Application ----
    function applyBuiltinSkinFrames(skinId) {
      const skin = skinId === 'heterochromia' ? 'heterochromia' : 'purple';
      const skinMap = (hud.skins && hud.skins[skin]) || {};
      const fallbackMap = (hud.skins && hud.skins.purple) || {};
      const cf = hud.prefs.customFrames || {};
      for (const k of FRAME_KEYS) {
        const defSrc = skinMap[k] || fallbackMap[k] || hud.defaultFrames[k] || '';
        if (defSrc) hud.defaultFrames[k] = defSrc;
        if (!cf[k] && defSrc) hud.frames[k] = defSrc;
      }
      updatePetFrameSrcs();
    }

    function updatePetFrameSrcs() {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      const imgs = rootEl.querySelectorAll('.opp-neko-frame');
      for (const img of imgs) {
        const k = img.getAttribute('data-frame');
        const src = hud.frames[k] || hud.frames.idle || hud.defaultFrames[k] || hud.defaultFrames.idle || '';
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      }
    }

    function updatePetWidget() {
      const rootEl = doc.getElementById(ROOT_ID);
      if (!rootEl) return;
      syncReviewAlertState();
      syncThinkingTransition();
      updatePetPoseDom();
      if (hud.bubbleStage > 0) renderThoughtBubbleContent(false);
    }

    // ---- Style & DOM Mounting ----
    function injectStyles() {
      if (doc.getElementById(STYLE_ID)) return;
      const st = doc.createElement('style');
      st.id = STYLE_ID;
      st.setAttribute('data-opp-owned', '1');
      st.textContent = PET_CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }

    function isPetEnabled() {
      return hostCfg.nekoPetEnabled !== false && hud.prefs.enabled !== false;
    }

    function mountPetDom() {
      if (!isPetEnabled()) {
        const old = doc.getElementById(ROOT_ID);
        if (old) old.remove();
        return null;
      }
      const existing = doc.getElementById(ROOT_ID);
      if (existing || !doc.body) return existing;

      const rootEl = doc.createElement('div');
      rootEl.id = ROOT_ID;
      rootEl.setAttribute('data-opp-owned', '1');
      rootEl.setAttribute('data-pose', 'idle');
      rootEl.setAttribute('data-bubble-stage', '0');
      rootEl.setAttribute('data-ag-no-i18n', '');
      rootEl.setAttribute('translate', 'no');

      const stage = doc.createElement('div');
      stage.className = 'opp-neko-stage';

      // SVG Oval Thought Bubble
      const thoughtWrap = doc.createElement('div');
      thoughtWrap.className = 'opp-neko-thought-wrap';

      const svg = doc.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'opp-neko-thought-svg');
      svg.setAttribute('viewBox', '0 0 222 152');
      svg.setAttribute('aria-hidden', 'true');
      const ellipses = [
        { cx: '111', cy: '57', rx: '102', ry: '50', sw: '4' },
        { cx: '150', cy: '116', rx: '11', ry: '7.5', sw: '3.2' },
        { cx: '168', cy: '134', rx: '7', ry: '5', sw: '3' },
      ];
      for (const ep of ellipses) {
        const el = doc.createElementNS(SVG_NS, 'ellipse');
        el.setAttribute('cx', ep.cx);
        el.setAttribute('cy', ep.cy);
        el.setAttribute('rx', ep.rx);
        el.setAttribute('ry', ep.ry);
        el.setAttribute('fill', '#ffffff');
        el.setAttribute('fill-opacity', '0.96');
        el.setAttribute('stroke', '#293978');
        el.setAttribute('stroke-width', ep.sw);
        svg.appendChild(el);
      }
      thoughtWrap.appendChild(svg);

      const thoughtHit = doc.createElement('div');
      thoughtHit.className = 'opp-neko-thought-hit';
      thoughtHit.addEventListener('click', (e) => handleBubbleLeftClick(e));
      thoughtWrap.appendChild(thoughtHit);
      stage.appendChild(thoughtWrap);

      // Avatar Button + 5 Frames
      const avatarBtn = doc.createElement('div');
      avatarBtn.className = 'opp-neko-avatar-btn';
      avatarBtn.setAttribute('role', 'button');
      avatarBtn.setAttribute('aria-label', 'Obsidian 猫娘挂件');

      const flip = doc.createElement('div');
      flip.className = 'opp-neko-avatar-flip';
      const anim = doc.createElement('div');
      anim.className = 'opp-neko-avatar-anim';

      for (const k of FRAME_KEYS) {
        const img = doc.createElement('img');
        img.className = k === 'idle' ? 'opp-neko-frame is-active' : 'opp-neko-frame';
        img.setAttribute('data-frame', k);
        img.setAttribute('alt', `Neko ${k}`);
        img.setAttribute('draggable', 'false');
        const src = hud.frames[k] || hud.frames.idle || hud.defaultFrames[k] || hud.defaultFrames.idle || '';
        if (src) img.setAttribute('src', src);
        anim.appendChild(img);
      }
      flip.appendChild(anim);
      avatarBtn.appendChild(flip);
      stage.appendChild(avatarBtn);
      rootEl.appendChild(stage);
      doc.body.appendChild(rootEl);

      applyPetPositionFromAnchor();

      // Right-click jumps directly to Obsidian+ Settings 'nekoPet' tab
      avatarBtn.addEventListener('contextmenu', (e) => {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const plus = (win && win.__agPrismPlus) || G.__agPrismPlus;
        try {
          plus?.openSettingsTab?.('nekoPet');
        } catch {}
      });

      // Fallback click listener (for synthetic .click() in tests or keyboard activation)
      avatarBtn.addEventListener('click', (e) => {
        if (Date.now() - hud.lastPointerClickAt < 250) return;
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        handleCharacterLeftClick(e);
      });

      // Pointer drag + quarter-edge snap + Q-elastic press
      let drag = null;
      avatarBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e && typeof e.preventDefault === 'function') e.preventDefault();
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        const r = typeof rootEl.getBoundingClientRect === 'function' ? rootEl.getBoundingClientRect() : { left: 0, top: 0 };
        drag = {
          id: e.pointerId ?? 1,
          sx: Number(e.clientX) || 0,
          sy: Number(e.clientY) || 0,
          ox: Number(r.left) || 0,
          oy: Number(r.top) || 0,
          moved: false,
          t: Date.now(),
        };
        avatarBtn.classList.add('is-pressed');
        try { avatarBtn.setPointerCapture?.(e.pointerId); } catch {}
        playPressSound();
      });

      avatarBtn.addEventListener('pointermove', (e) => {
        if (!drag || (e.pointerId ?? 1) !== drag.id) return;
        const dx = (Number(e.clientX) || 0) - drag.sx;
        const dy = (Number(e.clientY) || 0) - drag.sy;
        if (!drag.moved && dx * dx + dy * dy >= 16) {
          drag.moved = true;
          avatarBtn.classList.remove('is-pressed');
          rootEl.classList.add('is-dragging');
        }
        if (!drag.moved) return;
        setPetLeftTop(drag.ox + dx, drag.oy + dy);
      });

      function finishDragOrPoke(e, canceled) {
        if (!drag || (e.pointerId ?? 1) !== drag.id) return;
        const curDrag = drag;
        drag = null;
        avatarBtn.classList.remove('is-pressed');
        rootEl.classList.remove('is-dragging');
        try { avatarBtn.releasePointerCapture?.(e.pointerId); } catch {}
        if (canceled) return;

        if (!curDrag.moved && Date.now() - curDrag.t < 750) {
          hud.lastPointerClickAt = Date.now();
          handleCharacterLeftClick(e);
          return;
        }

        const vw = Math.max(200, (win && win.innerWidth) || 1280);
        const vh = Math.max(200, (win && win.innerHeight) || 800);
        const sz = hud.prefs.size || 112;
        const r = typeof rootEl.getBoundingClientRect === 'function' ? rootEl.getBoundingClientRect() : { left: curDrag.ox, top: curDrag.oy };
        const cx = r.left + sz / 2;
        const cy = r.top + sz / 2;

        let targetL = r.left;
        let targetT = r.top;
        if (cx < vw * 0.25) targetL = 0;
        else if (cx > vw * 0.75) targetL = vw - sz;
        if (cy < vh * 0.25) targetT = 36;
        else if (cy > vh * 0.75) targetT = vh - sz;

        const finalPos = setPetLeftTop(targetL, targetT) || { left: targetL, top: targetT };
        const newAnchor = computeAnchorFromRect(finalPos.left, finalPos.top, sz);
        void savePrefsPatch({ anchor: newAnchor });
      }

      avatarBtn.addEventListener('pointerup', (e) => finishDragOrPoke(e, false));
      avatarBtn.addEventListener('pointercancel', (e) => finishDragOrPoke(e, true));

      updatePetWidget();
      return rootEl;
    }

    // ---- Conversation Sync & Telemetry Polling ----
    function syncActiveConversation() {
      const nextId = detectActiveConvId();
      if (nextId === hud.activeConvId) return false;
      const prevId = hud.activeConvId;
      hud.activeConvId = nextId;
      hud.refreshSeq += 1;
      if (hud.state) hud.state = { ...hud.state, conv: null };
      hud.wasThinking = false;
      hud.turnBaseline = null;
      if (hud.turnEndTimer) {
        clearTimeout(hud.turnEndTimer);
        hud.turnEndTimer = null;
      }
      updatePetWidget();
      if (prevId !== '__init__') void refreshTelemetry(true);
      return true;
    }

    async function refreshTelemetry(force) {
      if (destroyed) return;
      syncActiveConversation();
      reviewDomDirty = true;
      if (refreshInFlight && !force) return;
      refreshInFlight = true;
      const reqConvId = detectActiveConvId();
      const reqSeq = hud.refreshSeq;
      try {
        const data = await callBridge({
          action: 'neko-get-state',
          convId: reqConvId,
          forceRefresh: force || false,
        });
        if (destroyed || reqSeq !== hud.refreshSeq || detectActiveConvId() !== reqConvId) return;
        if (data && data.ok) {
          if (reqConvId) {
            if (data.conv && data.conv.id && String(data.conv.id).toLowerCase() !== reqConvId) data.conv = null;
          } else {
            data.conv = null;
          }
          hud.state = data;
          updatePetWidget();
        }
      } finally {
        refreshInFlight = false;
      }
    }

    function applyBootPayload(boot) {
      if (!boot || typeof boot !== 'object') return;
      if (boot.prefs && typeof boot.prefs === 'object') {
        hud.prefs = mergePrefs(hud.prefs, boot.prefs);
      }
      const skins = boot.skins || boot.builtinSkins;
      if (skins && typeof skins === 'object') {
        hud.skins = {
          purple: { ...(skins.purple || {}) },
          heterochromia: { ...(skins.heterochromia || {}) },
        };
      }
      const activeSkin = hud.prefs.skin === 'heterochromia' ? 'heterochromia' : 'purple';
      const skinMap = (hud.skins && hud.skins[activeSkin]) || (hud.skins && hud.skins.purple) || {};
      const framesSrc = boot.activeFrames || boot.frames || {};
      for (const k of FRAME_KEYS) {
        const defUrl = (boot.defaultFrames && boot.defaultFrames[k]) || skinMap[k] || '';
        if (defUrl) hud.defaultFrames[k] = defUrl;
        const actUrl = framesSrc[k] || defUrl;
        if (actUrl) hud.frames[k] = actUrl;
      }
      if (boot.sounds && typeof boot.sounds === 'object') {
        const nextSounds = {};
        for (const [k, v] of Object.entries(boot.sounds)) {
          if (typeof v === 'string' && v.trim()) nextSounds[k] = stripDataUriBase64(v);
        }
        if (boot.customAudio && typeof boot.customAudio.b64 === 'string' && boot.customAudio.b64) {
          nextSounds.custom = stripDataUriBase64(boot.customAudio.b64);
        }
        hud.soundsB64 = nextSounds;
        delete decodedAudio.custom;
        delete decodingAudio.custom;
      }
      hasBooted = true;
      if (!isPetEnabled()) {
        doc.getElementById(ROOT_ID)?.remove?.();
      } else {
        if (!doc.getElementById(ROOT_ID)) mountPetDom();
        updatePetFrameSrcs();
        applyPetPositionFromAnchor();
        updatePetWidget();
      }
    }

    async function loadBootWithRetry() {
      if (destroyed) return { ok: false, destroyed: true };
      const br = resolveBridge();
      if (!br) {
        if (bridgeRetryCount < BRIDGE_MAX_RETRY) {
          bridgeRetryCount += 1;
          bridgeRetryTimer = trackTimeout(() => {
            bridgeRetryTimer = null;
            void loadBootWithRetry();
          }, BRIDGE_RETRY_MS);
        }
        return { ok: false, offline: true };
      }
      bridgeRetryCount = 0;
      const boot = await callBridge({ action: 'neko-get-boot' }, 12000);
      if (destroyed) return { ok: false, destroyed: true };
      if (boot && boot.ok) {
        applyBootPayload(boot);
        void refreshTelemetry(true);
      }
      return boot;
    }

    // ---- Start DOM & Observers ----
    function startRuntime() {
      if (destroyed || !doc.body) return;
      syncActiveConversation();
      injectStyles();
      mountPetDom();

      onEvent(doc, 'compositionstart', () => { hud.composing = true; }, true);
      onEvent(doc, 'compositionend', () => { hud.composing = false; }, true);

      const audioUnlock = (ev) => {
        if (hud.composing || (ev && (ev.isComposing === true || ev.keyCode === 229))) return;
        if (!hud.prefs.soundEnabled) return;
        warmActiveSounds();
        try {
          doc.removeEventListener?.('pointerdown', audioUnlock, true);
          doc.removeEventListener?.('keydown', audioUnlock, true);
        } catch {}
      };
      onEvent(doc, 'pointerdown', audioUnlock, true);
      onEvent(doc, 'keydown', audioUnlock, true);

      onEvent(doc, 'visibilitychange', () => {
        if (doc.hidden) suspendAudioNow();
        else void refreshTelemetry(false);
      });

      onEvent(win, 'resize', () => {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = trackTimeout(() => {
          resizeTimer = null;
          applyPetPositionFromAnchor();
        }, 90);
      });

      const scheduleNavSync = () => {
        syncActiveConversation();
        trackTimeout(syncActiveConversation, 40);
        trackTimeout(syncActiveConversation, 160);
      };
      onEvent(win, 'popstate', scheduleNavSync);
      onEvent(win, 'hashchange', scheduleNavSync);

      onEvent(
        doc,
        'click',
        (e) => {
          const petRoot = doc.getElementById(ROOT_ID);
          if (petRoot && typeof petRoot.contains === 'function' && petRoot.contains(e.target)) return;
          if (hud.activeReview && isConfirmControlTarget(e.target)) {
            markActiveReviewConfirmed();
          }
          if (e.target && typeof e.target.closest === 'function') {
            if (
              e.target.closest('[data-testid="new-conversation-button"]') ||
              e.target.closest('[data-testid="conversation-row-sidebar"]') ||
              e.target.closest('[data-testid="project-group"]')
            ) {
              scheduleNavSync();
            }
          }
        },
        true
      );

      onEvent(
        doc,
        'keydown',
        (e) => {
          if (e && e.key === 'Escape' && hud.bubbleStage > 0) {
            clearTurnBubbleTimer();
            clearReviewBubbleTimer();
            hud.bubbleStage = 0;
            hud.turnSummary = null;
            renderThoughtBubbleContent(false);
          }
        },
        true
      );

      const MO = (win && win.MutationObserver) || G.MutationObserver;
      if (typeof MO === 'function') {
        try {
          domMo = new MO((mutations) => {
            if (destroyed || doc.hidden || rafScheduled) return;
            const onlyNoise = Array.isArray(mutations) && mutations.length > 0 && mutations.every((m) => {
              const t = m?.target;
              const node = t?.closest ? t : t?.parentElement;
              return Boolean(node?.closest?.('#opp-neko-pet-root, [data-opp-owned="1"], #agy-gemini-pet-root, #agy-gemini-pet-particles, #agy-gemini-pet-fx, #agy-gemini-pet-menu, #hagemi-pet-host, .ag-cs-ripple-host, #opp-capsule-strip, [id^="opp-capsule-pop-"], #opp-bookmarks-fab, [data-testid="model-selector-panel"], .ces-ag-section'));
            });
            if (onlyNoise) return;
            convDomDirty = true;
            reviewDomDirty = true;
            rafScheduled = true;
            trackTimeout(() => {
              rafScheduled = false;
              if (destroyed || doc.hidden) return;
              syncActiveConversation();
              if (isPetEnabled() && !doc.getElementById(ROOT_ID)) mountPetDom();
              syncReviewAlertState();
              syncThinkingTransition();
              updatePetPoseDom();
            }, 300);
          });
          domMo.observe(doc.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-cascade-id', 'hidden', 'aria-hidden'],
          });
        } catch {}
      }

      let pollTick = 0;
      pollTimer = setInterval(() => {
        if (destroyed || doc.hidden) return;
        pollTick += 1;
        const switched = syncActiveConversation();
        syncReviewAlertState();
        syncThinkingTransition();
        updatePetPoseDom();
        if (!switched && pollTick % 2 === 0) {
          const busy = isThinkingNow() || Boolean(hud.activeReview);
          void refreshTelemetry(busy);
        }
      }, 1000);
      pollTimer?.unref?.();

      void loadBootWithRetry();
    }

    if (doc.readyState === 'loading' && typeof doc.addEventListener === 'function') {
      const onReady = () => startRuntime();
      doc.addEventListener('DOMContentLoaded', onReady, { once: true });
      cleanups.push(() => {
        try { doc.removeEventListener?.('DOMContentLoaded', onReady); } catch {}
      });
    } else {
      startRuntime();
    }

    // ---- Public API ----
    const api = {
      sync(nextCfg) {
        if (destroyed) return;
        if (nextCfg && typeof nextCfg === 'object') {
          hostCfg = { ...hostCfg, ...nextCfg };
        }
        if (!isPetEnabled()) {
          doc.getElementById(ROOT_ID)?.remove?.();
        } else if (!doc.getElementById(ROOT_ID)) {
          injectStyles();
          mountPetDom();
        } else {
          applyPetPositionFromAnchor();
          updatePetWidget();
        }
      },
      syncPrefs(nextPrefs) {
        if (destroyed || !nextPrefs || typeof nextPrefs !== 'object') return;
        const prevSkin = hud.prefs.skin;
        const prevSound = hud.prefs.soundEnabled;
        hud.prefs = mergePrefs(hud.prefs, nextPrefs);
        if (hud.prefs.skin !== prevSkin) applyBuiltinSkinFrames(hud.prefs.skin);
        if (hud.prefs.soundEnabled && !prevSound) warmActiveSounds();
        else if (!hud.prefs.soundEnabled && prevSound) suspendAudioNow();
        if (!isPetEnabled()) {
          doc.getElementById(ROOT_ID)?.remove?.();
        } else {
          if (!doc.getElementById(ROOT_ID)) mountPetDom();
          applyPetPositionFromAnchor();
          updatePetWidget();
        }
      },
      reloadBoot() {
        bridgeRetryCount = 0;
        return loadBootWithRetry();
      },
      previewBubble(kind) {
        if (destroyed) return;
        if (!doc.getElementById(ROOT_ID) && isPetEnabled()) mountPetDom();
        clearTurnBubbleTimer();
        clearReviewBubbleTimer();
        const mode = String(kind || 'quota');
        const rootEl = doc.getElementById(ROOT_ID);
        if (mode === 'dialogue') {
          if (rootEl) rootEl.classList.remove('is-review-alert');
          hud.bubbleStage = 2;
          hud.currentDialogue = pickRandomDialogue();
          renderThoughtBubbleContent(false);
        } else if (mode === 'review') {
          const prevActive = hud.activeReview;
          hud.activeReview = prevActive || {
            key: 'preview:review',
            convId: '',
            projectName: detectDomProjectName() || '示例项目',
            convTitle: '',
            kind: 'review',
            label: '权限/审查确认预览',
            source: 'preview',
            extraCount: 0,
          };
          if (rootEl) rootEl.classList.add('is-review-alert');
          hud.bubbleStage = 4;
          updatePetPoseDom();
          renderThoughtBubbleContent(false);
          hud.reviewBubbleTimer = trackTimeout(() => {
            hud.reviewBubbleTimer = null;
            if (hud.activeReview && hud.activeReview.source === 'preview') {
              hud.activeReview = null;
              if (rootEl) rootEl.classList.remove('is-review-alert');
            }
            if (hud.bubbleStage === 4) {
              hud.bubbleStage = 0;
              renderThoughtBubbleContent(false);
            }
            updatePetPoseDom();
          }, REVIEW_AUTO_HIDE_MS);
        } else if (mode === 'turn') {
          if (rootEl) rootEl.classList.remove('is-review-alert');
          showTurnCompletionBubble({
            groupShort: 'Gemini',
            delta5h: 0.4,
            deltaWeek: 0.1,
            rem5h: 92,
            remWeek: 88,
            deltaTokens: 12400,
            ctxPct: 18,
          });
        } else {
          if (rootEl) rootEl.classList.remove('is-review-alert');
          hud.bubbleStage = 1;
          renderThoughtBubbleContent(false);
        }
      },
      testSound(kind) {
        if (destroyed) return;
        const k = String(kind || 'poke');
        const wasMuted = !hud.prefs.soundEnabled;
        if (wasMuted) hud.prefs.soundEnabled = true;
        try {
          if (k === 'review' || k === 'review_alert') {
            playKeyedSound('review_alert', hud.soundsB64.review_alert, 0, 'alert');
          } else if (k === 'combo' || k === 'combo_chime') {
            playKeyedSound('combo_chime', hud.soundsB64.combo_chime, 0, 'release');
          } else if (['boing', 'nya', 'duck'].includes(k)) {
            playKeyedSound(`${k}_release`, hud.soundsB64[`${k}_release`], 0, 'release');
          } else if (k === 'custom' && hud.soundsB64.custom) {
            playKeyedSound('custom', hud.soundsB64.custom, 0, 'release');
          } else {
            warmActiveSounds();
            playPokeReleaseSound(false);
          }
        } finally {
          if (wasMuted) hud.prefs.soundEnabled = false;
        }
      },
      resetPosition() {
        if (destroyed) return Promise.resolve(hud.prefs);
        return savePrefsPatch({ anchor: { ...DEFAULT_ANCHOR } });
      },
      refreshNow() {
        if (destroyed) return;
        convDomDirty = true;
        reviewDomDirty = true;
        syncActiveConversation();
        updatePetWidget();
      },
      getState() {
        return {
          destroyed,
          hasBooted,
          mounted: Boolean(doc.getElementById(ROOT_ID)),
          pose: hud.curPose,
          bubbleStage: hud.bubbleStage,
          prefs: { ...hud.prefs, anchor: { ...hud.prefs.anchor }, customFrames: { ...hud.prefs.customFrames } },
          activeReview: hud.activeReview ? { ...hud.activeReview } : null,
          state: hud.state,
        };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (bridgeRetryTimer) { clearTimeout(bridgeRetryTimer); bridgeRetryTimer = null; }
        if (resizeTimer) { clearTimeout(resizeTimer); resizeTimer = null; }
        if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = null; }
        if (hud.pokeTimer) { clearTimeout(hud.pokeTimer); hud.pokeTimer = null; }
        if (hud.celebrateTimer) { clearTimeout(hud.celebrateTimer); hud.celebrateTimer = null; }
        if (hud.turnEndTimer) { clearTimeout(hud.turnEndTimer); hud.turnEndTimer = null; }
        clearTurnBubbleTimer();
        clearReviewBubbleTimer();
        for (const id of pendingTimers) clearTimeout(id);
        pendingTimers.clear();
        suspendAudioNow();
        if (audioCtx && typeof audioCtx.close === 'function') {
          try { audioCtx.close(); } catch {}
        }
        audioCtx = null;
        try { domMo?.disconnect?.(); } catch {}
        domMo = null;
        while (cleanups.length) {
          const fn = cleanups.pop();
          try { fn(); } catch {}
        }
        try { doc.getElementById(ROOT_ID)?.remove?.(); } catch {}
        try { doc.getElementById(STYLE_ID)?.remove?.(); } catch {}
        try {
          for (const p of Array.from(doc.querySelectorAll?.(`.${PARTICLE_CLS}`) || [])) {
            p.remove?.();
          }
        } catch {}
        try {
          if (win && win.__agPrismNekoPet === api) delete win.__agPrismNekoPet;
          if (G.__agPrismNekoPet === api) delete G.__agPrismNekoPet;
        } catch {}
      },
    };

    try { if (win) win.__agPrismNekoPet = api; } catch {}
    try { G.__agPrismNekoPet = api; } catch {}
    return api;
  }

  try { if (typeof window !== 'undefined') window.__agPrismNekoPetFactory = mountNekoPet; } catch {}
  G.__agPrismNekoPetFactory = mountNekoPet;

  const noAuto = (typeof window !== 'undefined' && window.__agPrismNekoPetDisableAutoBoot) || G.__agPrismNekoPetDisableAutoBoot;
  if (!noAuto && G.document && G.document.documentElement) {
    mountNekoPet(G.__agPrismNekoPetBootCfg || {});
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
