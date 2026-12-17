"use strict";
(function (root, factory) {
  var api = factory();
  try {
    if (typeof module === "object" && module && typeof module.exports === "object") {
      module.exports = api;
    }
  } catch (err) {}
  try {
    if (root && typeof root === "object") {
      root.__agPrismSparkEffort = api;
    }
  } catch (err) {}
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  var GEMINI_PALETTES = Object.freeze({
    neon: Object.freeze({
      id: "neon",
      family: "gemini",
      stops: Object.freeze(["#3d0d26", "#7a193f", "#a82c52", "#bd534a"]),
      accent: "#e14d67",
      accentLow: "#c9788b",
      accentMax: "#f06a82",
      back: Object.freeze([135, 42, 76]),
      core: Object.freeze([228, 92, 118]),
      glow: Object.freeze([248, 198, 192]),
      sec: Object.freeze([224, 146, 108]),
      speedMul: 1.0,
    }),
    argon: Object.freeze({
      id: "argon",
      family: "gemini",
      stops: Object.freeze(["#19163c", "#342c7a", "#533ba6", "#6f58ba"]),
      accent: "#7c5ce6",
      accentLow: "#7982d9",
      accentMax: "#9d86f5",
      back: Object.freeze([74, 56, 152]),
      core: Object.freeze([148, 126, 232]),
      glow: Object.freeze([214, 218, 250]),
      sec: Object.freeze([118, 132, 224]),
      speedMul: 0.9,
    }),
    hydrogen: Object.freeze({
      id: "hydrogen",
      family: "gemini",
      stops: Object.freeze(["#0d2e45", "#155275", "#217c9e", "#3c9cb5"]),
      accent: "#38a3c7",
      accentLow: "#5a99b5",
      accentMax: "#5ec6e6",
      back: Object.freeze([32, 108, 142]),
      core: Object.freeze([96, 192, 218]),
      glow: Object.freeze([204, 238, 248]),
      sec: Object.freeze([212, 128, 166]),
      speedMul: 1.55,
    }),
    carbon: Object.freeze({
      id: "carbon",
      family: "gemini",
      stops: Object.freeze(["#151518", "#1f1f24", "#2b2b32", "#383840"]),
      accent: "#c78c3c",
      accentLow: "#9e8d76",
      accentMax: "#e0ab58",
      back: Object.freeze([88, 72, 48]),
      core: Object.freeze([206, 162, 92]),
      glow: Object.freeze([238, 222, 186]),
      sec: Object.freeze([192, 118, 66]),
      speedMul: 0.95,
    }),
    flash: Object.freeze({
      id: "flash",
      family: "gemini",
      stops: Object.freeze(["#3a2d0a", "#6e5412", "#a37b18", "#cca024"]),
      accent: "#eab308",
      accentLow: "#c9a230",
      accentMax: "#facc15",
      back: Object.freeze([138, 102, 18]),
      core: Object.freeze([234, 184, 36]),
      glow: Object.freeze([254, 244, 188]),
      sec: Object.freeze([248, 212, 72]),
      speedMul: 1.45,
    }),
  });

  var CLAUDE_PALETTES = Object.freeze({
    opus: Object.freeze({
      id: "opus",
      family: "claude",
      stops: Object.freeze(["#3a1d10", "#843b1c", "#bc5a2e", "#e07b53"]),
      accent: "#e07b53",
      accentLow: "#b59385",
      accentMax: "#f4a37f",
      back: Object.freeze([152, 72, 38]),
      core: Object.freeze([224, 123, 83]),
      glow: Object.freeze([255, 226, 206]),
      sec: Object.freeze([238, 152, 108]),
      speedMul: 0.94,
    }),
    sonnet: Object.freeze({
      id: "sonnet",
      family: "claude",
      stops: Object.freeze(["#33221d", "#6e3c2e", "#9c5640", "#ba7256"]),
      accent: "#d47c5d",
      accentLow: "#a8968f",
      accentMax: "#e8a287",
      back: Object.freeze([132, 74, 56]),
      core: Object.freeze([212, 134, 102]),
      glow: Object.freeze([248, 224, 210]),
      sec: Object.freeze([224, 152, 118]),
      speedMul: 1.08,
    }),
    haiku: Object.freeze({
      id: "haiku",
      family: "claude",
      stops: Object.freeze(["#1a2d2d", "#2b5452", "#3f7874", "#5b9690"]),
      accent: "#5ea8a0",
      accentLow: "#8ba3a0",
      accentMax: "#88cdc5",
      back: Object.freeze([52, 104, 100]),
      core: Object.freeze([112, 184, 176]),
      glow: Object.freeze([212, 242, 238]),
      sec: Object.freeze([132, 204, 196]),
      speedMul: 1.35,
    }),
  });

  var CODEX_PALETTE = Object.freeze({
    id: "codex",
    family: "codex",
    stops: Object.freeze(["#2563eb", "#6d28d9", "#5b21b6", "#4c1d95"]),
    accent: "#8b5cf6",
    accentLow: "#4d93f8",
    accentMax: "#8b5cf6",
    back: Object.freeze([82, 48, 162]),
    core: Object.freeze([139, 92, 246]),
    glow: Object.freeze([224, 231, 255]),
    sec: Object.freeze([96, 165, 250]),
    speedMul: 1.0,
  });

  var SPARK_ORBIT = [];
  for (var idx = 0; idx < 24; idx += 1) {
    SPARK_ORBIT.push({
      phase: (idx / 24) * Math.PI * 2,
      lane: (idx % 3) - 1,
      speed: 0.72 + ((idx * 31) % 100) / 280,
      size: idx % 3 === 0 ? 3.1 : 1.5,
      isStar: idx % 3 === 0,
      spin: (idx % 2 === 0 ? 1 : -1) * (0.6 + ((idx * 19) % 50) / 70),
      yOff: (((idx * 43) % 100) / 100 - 0.5) * 3.2,
    });
  }

  var PRISM_ORCH_ICON_SVG =
    '<svg class="dk-orch-svg ico-prism" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M1.2 8H4.6"/><path d="M7.6 4.4L10.6 8L7.6 11.6L4.6 8Z"/>' +
    '<path class="ray ray-1" d="M11.6 4.8H14.8"/><path class="ray ray-2" d="M11.9 8H14.8"/><path class="ray ray-3" d="M11.6 11.2H14.8"/></svg>';

  function clamp01(v) {
    var n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    if (n >= 1) return 1;
    return n;
  }

  function easeOutCubic(t) {
    var u = clamp01(t);
    return 1 - Math.pow(1 - u, 3);
  }

  function hash2(a, b, s) {
    var v = Math.sin(a * 127.1 + b * 311.7 + (s || 0) * 74.7) * 43758.5453123;
    return v - Math.floor(v);
  }

  function classifyModel(name) {
    var raw = String(name || "").replace(/^Orchestrator\s*(?:\u2192|->|:)\s*/i, "").trim();
    if (!raw) return { family: "codex", element: "codex" };
    if (/claude/i.test(raw)) {
      if (/sonnet/i.test(raw)) return { family: "claude", element: "sonnet" };
      if (/haiku/i.test(raw)) return { family: "claude", element: "haiku" };
      return { family: "claude", element: "opus" };
    }
    if (/\bneon\b/i.test(raw)) return { family: "gemini", element: "neon" };
    if (/\bargon\b/i.test(raw)) return { family: "gemini", element: "argon" };
    if (/\bhydrogen\b/i.test(raw)) return { family: "gemini", element: "hydrogen" };
    if (/\bcarbon\b/i.test(raw)) return { family: "gemini", element: "carbon" };
    if (/gemini|\bflash\b/i.test(raw)) return { family: "gemini", element: "flash" };
    return { family: "codex", element: "codex" };
  }

  function resolvePalette(baseName, themePref) {
    if (baseName && typeof baseName === "object" && baseName.stops && baseName.core && baseName.glow) {
      return baseName;
    }
    var cls = classifyModel(baseName);
    if (cls.family === "gemini") {
      return GEMINI_PALETTES[cls.element] || GEMINI_PALETTES.flash;
    }
    if (cls.family === "claude") {
      return CLAUDE_PALETTES[cls.element] || CLAUDE_PALETTES.opus;
    }
    if (themePref === "claude") return CLAUDE_PALETTES.opus;
    return CODEX_PALETTE;
  }

  function resolveExecPalette(primaryPal) {
    var pal = primaryPal || CODEX_PALETTE;
    if (pal.family !== "gemini") return pal;
    return Object.assign({}, pal, {
      core: pal.core.map(function (channel, i) {
        return Math.round(channel * 0.65 + pal.glow[i] * 0.35);
      }),
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function drawFourPointStar(ctx, cx, cy, r, rot) {
    if (!ctx.save || !ctx.translate || !ctx.rotate) {
      if (ctx.fillRect) ctx.fillRect(cx - r * 0.5, cy - r * 0.5, r, r);
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    var inner = r * 0.28;
    for (var i = 0; i < 8; i += 1) {
      var ang = (i * Math.PI) / 4;
      var rad = i % 2 === 0 ? r : inner;
      var px = Math.cos(ang) * rad;
      var py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function fillBaseGradient(ctx, w, h, stops, flow, shift) {
    if (!ctx.createLinearGradient) {
      ctx.fillStyle = stops[0] || "#2563eb";
      ctx.fillRect(0, 0, w, h);
      return;
    }
    var g = ctx.createLinearGradient(0, 0, Math.max(1, w), 0);
    var n = stops.length;
    for (var i = 0; i < n; i += 1) {
      var basePos = i / (n - 1);
      var wobble = i > 0 && i < n - 1 && shift ? Math.sin(flow * 0.9 + i * 2.1) * shift : 0;
      g.addColorStop(clamp01(basePos + wobble), stops[i]);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawGlassSheen(ctx, w, h, coreRgb, strength, isQuartz) {
    var s = strength === undefined ? 0.65 : strength;
    if (!ctx.createLinearGradient) return;
    if (isQuartz) {
      var wall = ctx.createLinearGradient(0, 0, 0, h);
      wall.addColorStop(0, "rgba(0,0,0,0.16)");
      wall.addColorStop(0.16, "rgba(0,0,0,0)");
      wall.addColorStop(0.84, "rgba(0,0,0,0)");
      wall.addColorStop(1, "rgba(0,0,0,0.22)");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);
    }
    var topArc = ctx.createLinearGradient(0, 1, 0, h * 0.42);
    topArc.addColorStop(0, "rgba(255,255,255," + ((isQuartz ? 0.22 : 0.18) * s).toFixed(3) + ")");
    topArc.addColorStop(0.35, "rgba(255,255,255," + ((isQuartz ? 0.08 : 0.05) * s).toFixed(3) + ")");
    topArc.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = topArc;
    ctx.fillRect(0, 1, w, h * 0.42);

    if (coreRgb) {
      var bot = ctx.createLinearGradient(0, h, 0, h * 0.68);
      bot.addColorStop(0, "rgba(" + coreRgb[0] + "," + coreRgb[1] + "," + coreRgb[2] + "," + ((isQuartz ? 0.2 : 0.16) * s).toFixed(3) + ")");
      bot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bot;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
    }
  }

  /**
   * Paints the Spark Scatter ("星芒散落") effort slider track effect across all model palettes.
   */
  function paintSparkSlider(ctx, palOrName, w, h, flow, clock, energy, opts) {
    if (!ctx || !(w > 0 && h > 0)) return;
    var p = resolvePalette(palOrName);
    var e = clamp01(energy);
    var gr = p.glow[0], gg = p.glow[1], gb = p.glow[2];
    var cr = p.core[0], cg = p.core[1], cb = p.core[2];
    var f = Number.isFinite(Number(flow)) ? Number(flow) : 0;
    var clk = Number.isFinite(Number(clock)) ? Number(clock) : 0;

    if (!opts || opts.fillBase !== false) {
      fillBaseGradient(ctx, w, h, p.stops, f * 0.5, 0.02);
    }

    if (ctx.save) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
    }
    if (ctx.createRadialGradient) {
      var mx = ((f * 48) % (w + 90)) - 45;
      var mg = ctx.createRadialGradient(mx, h * 0.5, 0, mx, h * 0.5, h * 1.45);
      mg.addColorStop(0, "rgba(" + cr + "," + cg + "," + cb + "," + (0.16 + 0.16 * e).toFixed(3) + ")");
      mg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, w, h);
    }
    var visS = 6 + e * 12;
    for (var si = 0; si < 18; si += 1) {
      var vis = clamp01(visS - si);
      if (vis <= 0.01) continue;
      var spd = 24 + hash2(si, 2, 11) * 34;
      var px = w - (((f * spd + hash2(si, 3, 19) * (w + 26)) % (w + 26)) - 13);
      var py = h * (0.2 + 0.6 * hash2(si, 4, 29)) + Math.sin(clk * 2.2 + si) * 1.4;
      ctx.fillStyle = "rgba(" + gr + "," + gg + "," + gb + "," + ((0.28 + 0.44 * e) * vis).toFixed(3) + ")";
      if (si % 3 === 0) {
        var sr2 = (h >= 24 ? 2.4 : 2.1) + hash2(si, 5, 37) * 1.8 * (0.65 + 0.4 * e);
        drawFourPointStar(ctx, px, py, sr2, clk * (si % 2 ? 0.75 : -0.75) + si);
      } else {
        var sq = 1.5 + hash2(si, 6, 41) * 1.3;
        roundRectPath(ctx, px - sq * 0.5, py - sq * 0.5, sq, sq, 0.65);
        ctx.fill();
      }
    }
    if (ctx.restore) ctx.restore();

    if (!opts || opts.glass !== false) {
      drawGlassSheen(ctx, w, h, p.core, opts && typeof opts.glassStrength === "number" ? opts.glassStrength : 0.56, false);
    }
  }

  /**
   * Paints the locked 3D Star-Orbit ("✦ 星花轨" / c-spark) Orchestrator capsule.
   */
  function paintStarOrbitOrchestrator(ctx, opts) {
    if (!ctx || !opts) return;
    var w = opts.w, h = opts.h;
    if (!(w > 0 && h > 0)) return;
    var primaryPal = resolvePalette(opts.primaryPal || opts.modelName);
    var execPal = primaryPal;
    var reach = clamp01(opts.reach === undefined ? 1 : opts.reach);
    var bgRev = clamp01(opts.bgReveal === undefined ? 1 : opts.bgReveal);
    var oPhase = Number(opts.oPhase) || 0;
    var clock = Number(opts.clock) || 0;
    var energy = clamp01(opts.energy === undefined ? 0.85 : opts.energy);
    var isLight = Boolean(opts.isLight);

    var cx = w * 0.5;
    var cy = h * 0.5;
    var inset = Math.min(14, w * 0.12);
    var halfL = Math.max(8, cx - inset);
    var cylR = h * 0.34;
    var cornerR = 9;
    var cr = primaryPal.core[0], cg = primaryPal.core[1], cb = primaryPal.core[2];
    var gr = primaryPal.glow[0], gg = primaryPal.glow[1], gb = primaryPal.glow[2];

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = isLight ? "rgba(0,0,0,0.042)" : "rgba(255,255,255,0.05)";
    ctx.fillRect(0, 0, w, h);

    var restA = (1 - bgRev) * 0.42;
    if (restA > 0.01 && ctx.stroke) {
      var pins = [
        { x: inset, col: primaryPal.core },
        { x: w - inset, col: execPal.core },
      ];
      for (var pi = 0; pi < pins.length; pi += 1) {
        ctx.strokeStyle = "rgba(" + pins[pi].col[0] + "," + pins[pi].col[1] + "," + pins[pi].col[2] + "," + restA.toFixed(3) + ")";
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, pins[pi].x - 2.4, cy - 2.4, 4.8, 4.8, 1.3);
        ctx.stroke();
      }
    }

    if (bgRev <= 0.005 && reach <= 0.005) {
      drawGlassSheen(ctx, w, h, null, 0.32, false);
      return;
    }

    if (reach > 0.005) {
      if (ctx.save) ctx.save();
      var spanHalf = Math.max(12, cx * Math.max(reach, bgRev * 0.24));
      roundRectPath(ctx, cx - spanHalf, 0, spanHalf * 2, h, cornerR);
      if (ctx.clip) ctx.clip();
      ctx.globalAlpha = bgRev;
      fillBaseGradient(ctx, w, h, primaryPal.stops, oPhase * 0.35, 0.025);
      var veil = 0.16 + (1 - energy) * 0.34;
      ctx.fillStyle = "rgba(8, 10, 20, " + veil.toFixed(3) + ")";
      ctx.fillRect(0, 0, w, h);
      if (ctx.restore) ctx.restore();
    }

    var spPos = function (alpha, lane, yOff) {
      return {
        x: cx + Math.sin(alpha) * (halfL * 0.92) * reach,
        y: cy + Math.sin(alpha * 2 + lane * 0.35) * cylR * (0.72 + lane * 0.14) * (0.35 + 0.65 * reach) + yOff * reach,
        z: Math.cos(alpha + lane * 0.4),
      };
    };

    var i, d, a;
    for (var spPass = 0; spPass < 2; spPass += 1) {
      var isFSp = spPass === 1;
      if (ctx.save) {
        ctx.save();
        ctx.globalCompositeOperation = isFSp ? "screen" : "source-over";
      }
      var visSp = 9 + energy * 15;
      for (i = 0; i < SPARK_ORBIT.length; i += 1) {
        var vsp = clamp01(visSp - i);
        if (vsp <= 0.01) continue;
        var spItem = SPARK_ORBIT[i];
        var pos = spPos(spItem.phase + oPhase * spItem.speed * 0.8, spItem.lane, spItem.yOff);
        if (isFSp ? pos.z < 0 : pos.z >= 0) continue;
        d = (pos.z + 1) * 0.5;
        a = (isFSp ? 0.28 + 0.48 * pos.z : 0.12 + 0.18 * d) * vsp * bgRev;
        ctx.fillStyle = isFSp
          ? "rgba(" + gr + "," + gg + "," + gb + "," + a.toFixed(3) + ")"
          : "rgba(" + cr + "," + cg + "," + cb + "," + a.toFixed(3) + ")";
        var sz = spItem.size * (0.58 + 0.56 * d) * (0.78 + 0.28 * energy);
        if (spItem.isStar) {
          drawFourPointStar(ctx, pos.x, pos.y, sz, clock * spItem.spin + i);
        } else {
          roundRectPath(ctx, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz, 0.7);
          ctx.fill();
        }
      }
      if (ctx.restore) ctx.restore();
    }

    if (reach < 0.92) {
      if (ctx.save) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
      }
      ctx.fillStyle = "rgba(" + gr + "," + gg + "," + gb + "," + (Math.sin(reach * Math.PI) * 0.62 * bgRev).toFixed(3) + ")";
      drawFourPointStar(ctx, cx, cy, 3.8 + (1 - reach) * 4.5, clock * 1.4);
      if (ctx.restore) ctx.restore();
    }

    var arriveCoreS = easeOutCubic(clamp01((reach - 0.70) / 0.30));
    if (arriveCoreS > 0.01) {
      if (ctx.save) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
      }
      var ends = [
        { x: inset, pal: primaryPal, cs: arriveCoreS },
        { x: w - inset, pal: execPal, cs: arriveCoreS },
      ];
      for (var ei = 0; ei < 2; ei += 1) {
        var nd = ends[ei];
        var pls = 0.9 + 0.1 * Math.sin(oPhase * 1.35 + ei * Math.PI);
        var hr = (4.8 + 3.6 * energy) * pls * nd.cs;
        if (ctx.createRadialGradient) {
          var hg = ctx.createRadialGradient(nd.x, cy, 0, nd.x, cy, Math.max(1, hr));
          hg.addColorStop(0, "rgba(255,255,255," + ((0.50 + 0.28 * energy) * nd.cs).toFixed(3) + ")");
          hg.addColorStop(0.42, "rgba(" + nd.pal.glow[0] + "," + nd.pal.glow[1] + "," + nd.pal.glow[2] + "," + ((0.26 + 0.22 * energy) * nd.cs).toFixed(3) + ")");
          hg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = hg;
          ctx.beginPath();
          if (ctx.arc) ctx.arc(nd.x, cy, Math.max(1, hr), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255," + ((0.52 + 0.34 * energy) * nd.cs).toFixed(3) + ")";
        drawFourPointStar(ctx, nd.x, cy, (2.4 + 1.0 * energy) * nd.cs, clock * (ei === 0 ? 0.9 : -0.9));
      }
      if (ctx.restore) ctx.restore();
    }

    drawGlassSheen(ctx, w, h, primaryPal.core, 0.50 + 0.42 * bgRev, false);
  }

  return {
    GEMINI_PALETTES: GEMINI_PALETTES,
    CLAUDE_PALETTES: CLAUDE_PALETTES,
    CODEX_PALETTE: CODEX_PALETTE,
    SPARK_ORBIT: SPARK_ORBIT,
    PRISM_ORCH_ICON_SVG: PRISM_ORCH_ICON_SVG,
    clamp01: clamp01,
    easeOutCubic: easeOutCubic,
    classifyModel: classifyModel,
    resolvePalette: resolvePalette,
    resolveExecPalette: resolveExecPalette,
    roundRectPath: roundRectPath,
    drawFourPointStar: drawFourPointStar,
    drawGlassSheen: drawGlassSheen,
    paintSparkSlider: paintSparkSlider,
    paintStarOrbitOrchestrator: paintStarOrbitOrchestrator,
  };
});
