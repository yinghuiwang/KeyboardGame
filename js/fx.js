/* fx.js —— 纯表现层(02 第 6 章):粒子、飘分、刀口亮线、彗星尾巴、连击/暴击文字、字幕、
 * 联想词气泡、气浪、柔光、边缘晕影、画面晃动。不影响任何判定。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, SP = KG.sprites;
  var C = CFG.C, DEG = Math.PI / 180;

  KG.reduced = function () {
    var v = KG.store.data.settings.reduceMotion;
    if (v === 'on') return true;
    if (v === 'off') return false;
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  };

  var P = [];            // 粒子
  var floats = [], flashes = [], rings = [], glows = [], bubbles = [];
  var shake = null, vignette = null, subtitle = null, crit = null, banner = null;
  var combo = { n: 0, shownAt: -9, bumpAt: -9, endAt: -9, endN: 0, visible: false };
  var mcv = document.createElement('canvas'), mctx = mcv.getContext('2d');

  var fx = KG.fx = {
    count: function () { return P.length; },
    reset: function () {
      P.length = 0; floats.length = 0; flashes.length = 0; rings.length = 0; glows.length = 0; bubbles.length = 0;
      shake = null; vignette = null; subtitle = null; crit = null; banner = null;
      combo.n = 0; combo.visible = false; combo.endAt = -9;
    },
    n: function (base, reducedN) {
      return KG.reduced() ? (reducedN !== undefined ? reducedN : Math.ceil(base * 0.4)) : base;
    }
  };

  function add(p) {
    if (P.length >= CFG.MAX_PARTICLES) P.shift();      // 超出上限丢最老的
    p.age = 0; P.push(p);
  }
  function budget(n) {                                   // 接近上限时按比例削减
    var room = CFG.MAX_PARTICLES - P.length;
    if (room >= n * 2) return n;
    return Math.max(1, Math.round(n * Math.max(0.25, room / (n * 2))));
  }

  fx.sparks = function (x, y, col) {
    var n = budget(fx.n(6, 2));
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + U.rand(-50, 50) * DEG, v = U.rand(120, 260);
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0.6, life: U.rand(0.3, 0.45), r: U.rand(2, 4), color: i % 2 ? col.main : col.light, shape: 'c' });
    }
  };
  fx.juice = function (x, y, nx, ny, count, col) {
    var n = budget(fx.n(count));
    for (var i = 0; i < n; i++) {
      var side = i % 2 ? 1 : -1, base = Math.atan2(ny * side, nx * side) + U.rand(-60, 60) * DEG, v = U.rand(120, 360);
      var r = Math.random();
      add({ x: x, y: y, vx: Math.cos(base) * v, vy: Math.sin(base) * v, gk: 1, life: U.rand(0.4, 0.65), r: U.rand(3, 7), color: r < 0.6 ? col.main : (r < 0.9 ? col.light : C.cream), shape: 'c' });
    }
  };
  /* 朝一个方向喷的果汁(方向键、空格的专属切开效果):ang 弧度,spread 度 */
  fx.juiceDir = function (x, y, ang, spread, count, col, v0, v1) {
    var n = budget(fx.n(count));
    for (var i = 0; i < n; i++) {
      var a = ang + U.rand(-spread, spread) * DEG, v = U.rand(v0, v1), r = Math.random();
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0.6, life: U.rand(0.45, 0.7), r: U.rand(3, 7), color: r < 0.6 ? col.main : (r < 0.9 ? col.light : C.cream), shape: 'c' });
    }
  };
  /* 回车的小波纹:一圈扁椭圆向外扩,先往下沉 dip 再弹回(减弱动效时不沉不弹) */
  fx.ripple = function (x, y, R, dip, dur, color, flat) {
    rings.push({ x: x, y: y, age: 0, dur: dur, R: R, color: color, lw: 7, a: 0.9, dip: KG.reduced() ? 0 : dip, flat: flat || 0.32 });
    if (rings.length > 8) rings.shift();
  };
  fx.stars = function (x, y, count, colors, v0, v1, R0, R1, life0, life1, gk, spin, exact) {
    if (count <= 0) return;
    var n = exact ? count : budget(count);                // exact:数量有含义(数字 N 喷 N 颗),不按余量削减
    for (var i = 0; i < n; i++) {
      var a = U.rand(0, Math.PI * 2), v = U.rand(v0, v1);
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: gk, life: U.rand(life0, life1), r: U.rand(R0, R1), color: typeof colors === 'string' ? colors : U.pick(colors), shape: 's', rot: U.rand(0, 6), vr: (spin || 180) * DEG });
    }
  };
  fx.powder = function (x, y, col, big) {
    var n = budget(big ? fx.n(18, 6) : fx.n(8, 3));
    for (var i = 0; i < n; i++) {
      var a = U.rand(0, Math.PI * 2), v = big ? U.rand(40, 170) : U.rand(30, 100), r = Math.random();
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0.35, life: U.rand(0.5, 0.85), r: (big && i < 4) ? 5 : U.rand(2, 4.5), color: r < 0.5 ? col.main : (r < 0.8 ? col.light : C.cream), shape: (big && i < 4) ? 's' : 'c', rot: 0, vr: 3 });
    }
  };
  fx.missDust = function (x) {
    var n = budget(fx.n(6));
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + U.rand(-40, 40) * DEG, v = U.rand(80, 160);
      add({ x: x, y: CFG.H - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0.3, life: 0.4, r: U.rand(3, 5), color: C.skyText2, shape: 'c' });
    }
  };
  fx.puff = function (x, y, small) {
    var red = KG.reduced();
    var n = small ? 4 : (red ? 4 : 8), i, a, v;
    for (i = 0; i < n; i++) {
      a = U.rand(0, Math.PI * 2); v = U.rand(60, 140);
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0, life: U.rand(0.55, 0.7), r: U.rand(18, 26) * (small ? 0.6 : 1), color: U.pick(C.smoke), shape: 'smoke', drag: 0.2 });
    }
    if (small) return;
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4; v = U.rand(220, 380);
      add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 1, life: 0.6, r: 6, color: C.bombLine, shape: 'stick', rot: a, vr: 6.28 });
    }
    floats.push({ kind: 'puff', x: x, y: y, age: 0, dur: 0.72 });
    if (!red) {
      fx.shake(6, 0.22, 4);
      fx.ring(x, y, 320, 0.4, '#D7CBFF');
    }
  };
  /* 一圈向外扩散的气浪:半径 0→R,dur 秒内淡出(嘭嘭球、保护罩、戳破礼物泡泡共用) */
  fx.ring = function (x, y, R, dur, color, lw, alpha) {
    rings.push({ x: x, y: y, age: 0, dur: dur || 0.4, R: R || 320, color: color || '#D7CBFF', lw: lw || 8, a: alpha || 0 });   // a > 0:起始透明度,按时间线性淡出(小气浪用,看得清)
    if (rings.length > 8) rings.shift();
  };
  fx.debugRings = function () { return rings.map(function (r) { return { x: r.x, y: r.y, R: r.R, dur: r.dur, color: r.color, age: r.age, dip: r.dip, flat: r.flat }; }); };
  fx.debugParts = function () { return P.map(function (p) { return { vx: p.vx, vy: p.vy, shape: p.shape, r: p.r, color: p.color, age: p.age }; }); };
  /* "吃干净了":一圈该字符主色的四角星向外散开 + 一个小号字符上飘淡出 */
  fx.clean = function (x, y, spec) {
    var K = CFG.JUICE.CLEAN, n = budget(fx.n(K.STARS, K.STARS_REDUCED)), ph = U.rand(0, Math.PI * 2);
    for (var i = 0; i < n; i++) {
      var a = ph + i * Math.PI * 2 / n, v = U.rand(K.STAR_V[0], K.STAR_V[1]);
      add({ x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0, drag: 0.05, life: K.STAR_LIFE, r: U.rand(K.STAR_R[0], K.STAR_R[1]), color: i % 3 === 2 ? spec.color.light : spec.color.main, shape: 's', rot: a, vr: 180 * DEG });
    }
    floats.push({ kind: 'clean', x: U.clamp(x, 40, CFG.W - 40), y: Math.max(y, 90), text: spec.char, font: (spec.letter || spec.kind === 'digit') ? 'num' : 'sym', color: spec.color.main, age: 0, dur: K.DUR });
    if (floats.length > 40) floats.shift();
    cleanN++;
  };
  var cleanN = 0;
  fx.debugClean = function () { return cleanN; };
  fx.stardust = function (x, y) {
    if (KG.reduced() || P.length > CFG.MAX_PARTICLES - 40) return;
    var a = U.rand(0, Math.PI * 2), v = U.rand(20, 60);
    add({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gk: 0.2, life: 0.35, r: U.rand(1.5, 3), color: U.pick(C.trail), shape: 'c' });
  };

  fx.score = function (x, y, n, col) {
    floats.push({ kind: 'score', x: x, y: y - 20, text: '+' + n, size: n <= 1 ? 20 : Math.min(22 + n, 40), color: col.light, a0: n <= 1 ? 0.7 : 1, age: 0, dur: 0.65 });
    if (floats.length > 40) floats.shift();
  };
  /* 道具名飘字:避开联想词气泡(气泡优先)、连击文字和暴击大字 */
  var ITEM_DUR = 1.3;
  function itemRect(f) { return { x0: f.x - f.w / 2 - 8, y0: f.y - 70, x1: f.x + f.w / 2 + 8, y1: f.y + 30 }; }
  fx.itemText = function (x, y, icon, name, color) {
    mctx.font = SP.uiFont(40);
    var w = mctx.measureText(name).width + 62, f = { kind: 'item', icon: icon, text: name, color: color, age: 0, dur: ITEM_DUR, w: w, x: x, y: y };
    var obs = bubbleRects();
    obs.push({ x0: 640 - 190, y0: fx.comboY - 48, x1: 640 + 190, y1: fx.comboY + 56 });
    if (crit) obs.push({ x0: crit.x - CRIT_W / 2, y0: crit.y - 80, x1: crit.x + CRIT_W / 2, y1: crit.y + 115 });
    var bar = pwBarRect(); if (bar) obs.push(bar);
    var bn = bannerRect(); if (bn) obs.push(bn);
    var cands = [[0, -70], [0, 90], [-220, -20], [220, -20], [-220, 90], [220, 90], [0, 170], [-380, 40], [380, 40]], best = 1e18, pos = null;
    for (var i = 0; i < cands.length; i++) {
      f.x = U.clamp(x + cands[i][0], 16 + w / 2, CFG.W - 16 - w / 2); f.y = U.clamp(y + cands[i][1], 130, 440);
      var ov = overlapSum(itemRect(f), obs) + i;               // 靠前的候选优先
      if (ov < best) { best = ov; pos = [f.x, f.y]; }
    }
    if (best >= cands.length) {                                // 候选位置全被占:整片扫一遍,找不重叠且离泡泡最近的
      var gx, gy, bc = 1e18;
      for (gy = 130; gy <= 440; gy += 31) for (gx = 16 + w / 2; gx <= CFG.W - 16 - w / 2; gx += 44) {
        f.x = gx; f.y = gy;
        var c = overlapSum(itemRect(f), obs) * 1000 + Math.abs(gx - x) + Math.abs(gy - y) * 1.3;
        if (c < bc) { bc = c; pos = [gx, gy]; }
      }
    }
    f.x = pos[0]; f.y = pos[1];
    for (i = floats.length - 1; i >= 0; i--) if (floats[i].kind === 'item') floats.splice(i, 1);
    floats.push(f);
  };
  fx.debugItemText = function () { for (var i = 0; i < floats.length; i++) if (floats[i].kind === 'item') return itemRect(floats[i]); return null; };
  fx.flash = function (x0, y0, x1, y1, col) {
    var dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= l; dy /= l;
    flashes.push({ x0: x0 - dx * 12, y0: y0 - dy * 12, x1: x1 + dx * 12, y1: y1 + dy * 12, color: col.light, age: 0 });
  };
  fx.shake = function (amp, dur, cycles) {
    if (KG.reduced()) return;
    shake = { amp: amp, dur: dur, cycles: cycles, age: 0 };
  };
  fx.shakeOffset = function () {
    if (!shake) return { x: 0, y: 0 };
    var t = shake.age / shake.dur, k = (1 - t) * shake.amp;
    return { x: Math.sin(t * Math.PI * 2 * shake.cycles) * k, y: Math.cos(t * Math.PI * 2 * shake.cycles * 0.7) * k * 0.5 };
  };
  fx.vignette = function () { if (!KG.reduced()) vignette = { age: 0 }; };
  fx.subtitle = function (text, color) { subtitle = { text: text, color: color, age: 0 }; };
  fx.clearSubtitle = function () { subtitle = null; };
  /* 顶部横幅提示(自动抛的"加速啦! Lv.3"、"最后冲刺!"):画在果冻后面,不遮挡飞行中的字符;联想词气泡、道具浮字会避开它 */
  fx.banner = function (text, sub, color) {
    mctx.font = SP.uiFont(52); var w = mctx.measureText(text).width;
    if (sub) { mctx.font = SP.font(52, 'num'); w += 22 + mctx.measureText(sub).width; }
    banner = { text: text, sub: sub || '', color: color || '#FFD166', age: 0, w: w };
  };
  function bannerRect() {
    if (!banner) return null;
    var B = CFG.AUTO_MODE.BANNER;
    return { x0: 640 - banner.w / 2 - 20, y0: B.Y - 46, x1: 640 + banner.w / 2 + 20, y1: B.Y + 46 };
  }
  fx.debugBanner = function () { return banner ? { text: banner.text, sub: banner.sub, age: banner.age, rect: bannerRect() } : null; };
  fx.drawBanner = function (ctx) {
    if (!banner) return;
    var B = CFG.AUTO_MODE.BANNER, t = banner.age, red = KG.reduced();
    var a = t < 0.2 ? t / 0.2 : (t > B.TIME - 0.4 ? Math.max(0, (B.TIME - t) / 0.4) : 1);
    var sc = red ? 1 : (t < 0.3 ? 0.7 + 0.3 * U.ease.outBack(t / 0.3) : 1);
    ctx.save();
    ctx.globalAlpha = a * 0.92;
    ctx.translate(640, B.Y); ctx.scale(sc, sc);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var x = -banner.w / 2;
    ctx.font = SP.uiFont(52);
    strokeFill(ctx, banner.text, x, 0, banner.color, C.ink, 9);
    if (banner.sub) {
      x += ctx.measureText(banner.text).width + 22;
      ctx.font = SP.font(52, 'num');
      strokeFill(ctx, banner.sub, x, 2, '#FFFFFF', C.ink, 9);
    }
    ctx.restore();
  };

  fx.crit = function (x, y) {
    var red = KG.reduced();
    // 大字避开正在显示的联想词气泡
    var cands = [[640, 300], [640, 360], [400, 300], [880, 300], [400, 360], [880, 360], [330, 250], [950, 250]], pos = cands[0], best = 1e18;
    var critObs = bubbleRects();
    for (var fi = 0; fi < floats.length; fi++) if (floats[fi].kind === 'item') critObs.push(itemRect(floats[fi]));    // 也让开道具名飘字
    for (var ci = 0; ci < cands.length; ci++) {
      var ov = overlapSum({ x0: cands[ci][0] - CRIT_W / 2, y0: cands[ci][1] - 80, x1: cands[ci][0] + CRIT_W / 2, y1: cands[ci][1] + 115 }, critObs);
      if (ov < best) { best = ov; pos = cands[ci]; }
      if (ov === 0) break;
    }
    crit = { age: 0, x: pos[0], y: pos[1] };
    fx.stars(x, y, red ? 8 : 24, C.critStars, 200, 480, 6, 12, 0.6, 0.9, 0.5, 240);
    glows.push({ x: x, y: y, age: 0, max: red ? 0.15 : 0.28 });
    fx.shake(4, 0.15, 3);
  };

  /* 连击显示状态由 game 驱动 */
  fx.comboSet = function (n) {
    var now = U.now();
    if (n >= CFG.SCORE.COMBO_SHOW) {
      if (!combo.visible) { combo.visible = true; combo.shownAt = now; }
      else if (now - combo.bumpAt > 0.08) combo.bumpAt = now;
      if (CFG.SCORE.COMBO_TIERS.indexOf(n) > 0 && !KG.reduced()) {
        fx.stars(640, fx.comboY, 8, comboColor(n), 80, 200, 8, 8, 0.5, 0.5, 0.4, 180);
      }
      combo.n = n;
    } else if (combo.visible) {
      combo.visible = false; combo.endAt = now; combo.endN = combo.n; combo.n = 0;
    }
  };
  fx.comboY = 150;
  function comboColor(n) { var T = CFG.SCORE.COMBO_TIERS; return n >= T[3] ? C.combo[3] : (n >= T[2] ? C.combo[2] : (n >= T[1] ? C.combo[1] : C.combo[0])); }

  /* ---------- 联想词气泡(认字是目的:气泡画在最上层,互不重叠,并与连击、暴击文字互相避让) ---------- */
  var CRIT_W = 400, DRIFT = 40;
  function sweptRect(b) {                    // 气泡从出现到消失扫过的区域
    return { x0: b.tx - b.w / 2 - 6, y0: b.ty - b.h / 2 - DRIFT - 6, x1: b.tx + b.w / 2 + 6, y1: b.ty + b.h / 2 + 6 };
  }
  function bubbleRects() {
    var out = [];
    for (var i = 0; i < bubbles.length; i++) if (bubbles[i].kill < 0) out.push(sweptRect(bubbles[i]));
    return out;
  }
  function overlapSum(r, list) {
    var sum = 0;
    for (var i = 0; i < list.length; i++) {
      var q = list[i], w = Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0), h = Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0);
      if (w > 0 && h > 0) sum += w * h;
    }
    return sum;
  }
  /* 右上角"生效中的道具"图标条占的区域(舞台坐标);没有生效的道具时返回 null */
  function pwBarRect() {
    var n = KG.game && KG.game.pwActive ? KG.game.pwActive().length : 0;
    if (!n) return null;
    var k = (KG.ui && KG.ui.btnK) || 1, top = 16 + 64 * k + 12;
    return { x0: CFG.W - 24 - (n * 70 - 10) * k - 8, y0: top - 6, x1: CFG.W, y1: top + 60 * k + 8 };
  }
  fx.debugPwBar = pwBarRect;
  function placeBubble(b, x, y) {
    var obs = bubbleRects();
    var bar = pwBarRect(); if (bar) obs.push(bar);
    var bn = bannerRect(); if (bn) obs.push(bn);
    obs.push({ x0: 640 - 190, y0: fx.comboY - 48, x1: 640 + 190, y1: fx.comboY + 56 });       // "连击 ×N"的固定区域
    obs.push({ x0: 0, y0: 84, x1: 276, y1: 168 });                                             // 左上"新发现"提示条的位置
    if (crit) obs.push({ x0: crit.x - CRIT_W / 2, y0: crit.y - 80, x1: crit.x + CRIT_W / 2, y1: crit.y + 115 });
    for (var fi = 0; fi < floats.length; fi++) if (floats[fi].kind === 'item') obs.push(itemRect(floats[fi]));   // 正在显示的道具名
    var xMin = 16 + b.w / 2, xMax = CFG.W - 16 - b.w / 2, yMin = 90 + b.h / 2 + DRIFT, yMax = 460 - b.h / 2;
    var wx = U.clamp(x, xMin, xMax), wy = U.clamp(y - 80, yMin, yMax);
    var best = null, bestCost = 1e18;
    for (var cy = yMin; cy <= yMax + 0.1; cy += 22) {
      for (var cx = xMin; cx <= xMax + 0.1; cx += 44) {
        b.tx = cx; b.ty = cy;
        var ov = overlapSum(sweptRect(b), obs);
        var d = Math.abs(cx - wx) + Math.abs(cy - wy) * 1.3;
        var cost = ov * 1000 + d;
        if (cost < bestCost) { bestCost = cost; best = [cx, cy]; }
      }
    }
    b.tx = wx; b.ty = wy;
    if (overlapSum(sweptRect(b), obs) > 0 && best) { b.tx = best[0]; b.ty = best[1]; }
  }

  fx.debugBubbles = function () { return bubbles.filter(function (q) { return q.kill < 0; }).map(sweptRect); };
  fx.word = function (spec, x, y, stay) {
    var W = (KG.WORDS || {})[spec.id];
    if (!W) return;
    var deep = U.mix(spec.color.main, spec.color.dark, 0.5);
    var b = { spec: spec, W: W, deep: deep, sx: x, sy: y, age: 0, dur: stay || CFG.WORD.STAY, kill: -1 };
    if (spec.letter) {
      mctx.font = SP.font(44, 'num'); var w1 = mctx.measureText(spec.char).width;
      mctx.font = SP.font(36, 'num'); var w2 = mctx.measureText(spec.char.toLowerCase()).width;
      mctx.font = SP.font(28, 'num'); var w3 = mctx.measureText(W.en).width;
      b.zh = !KG.i18n.en();                                  // 英文界面只显示 emoji 和英文单词
      var w4 = 0;
      if (b.zh) { mctx.font = SP.font(20, 'ui'); w4 = mctx.measureText(W.zh).width; }
      b.cols = [w1, w2, Math.max(w3, w4)];
      b.w = Math.max(220, w1 + 6 + w2 + 14 + 52 + 12 + Math.max(w3, w4) + 48);
      b.h = 84;
    } else {
      var cnt = W.count === undefined ? Number(spec.char) : W.count;
      var row1 = cnt === 0 ? 1 : Math.min(cnt, 5), rows = cnt > 5 ? 2 : 1;
      b.cnt = cnt;
      b.gridW = cnt === 0 ? 44 : row1 * 36 - 6; b.gridH = cnt === 0 ? 44 : rows * 34 + (rows - 1) * 8;
      b.label = KG.i18n.en() ? spec.char + ' ' + W.en : spec.char + ' ' + W.zh + ' ' + W.en;
      b.labelFont = SP.uiFont(20, 'ui');
      mctx.font = SP.font(56, 'num'); b.dw = mctx.measureText(spec.char).width;
      mctx.font = b.labelFont; var lw = mctx.measureText(b.label).width;
      b.rw = Math.max(b.gridW, lw);
      b.w = b.dw + 16 + b.rw + 48; b.h = Math.max(56, b.gridH + 6 + 24) + 28;
    }
    var live = bubbles.filter(function (q) { return q.kill < 0; });
    if (live.length >= CFG.WORD.MAX) live[0].kill = 0;
    placeBubble(b, x, y);
    bubbles.push(b);
  };

  /* ---------- 更新 ---------- */
  fx.update = function (dt, g) {
    var i, p;
    for (i = P.length - 1; i >= 0; i--) {
      p = P[i]; p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      p.vy += g * p.gk * dt;
      if (p.drag) { var k = Math.pow(p.drag, dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
    }
    for (i = floats.length - 1; i >= 0; i--) { floats[i].age += dt; if (floats[i].age >= floats[i].dur) floats.splice(i, 1); }
    for (i = flashes.length - 1; i >= 0; i--) { flashes[i].age += dt; if (flashes[i].age >= 0.15) flashes.splice(i, 1); }
    for (i = rings.length - 1; i >= 0; i--) { rings[i].age += dt; if (rings[i].age >= rings[i].dur) rings.splice(i, 1); }
    for (i = glows.length - 1; i >= 0; i--) { glows[i].age += dt; if (glows[i].age >= 0.6) glows.splice(i, 1); }
    for (i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i]; b.age += dt;
      if (b.kill >= 0) { b.kill += dt; if (b.kill >= 0.12) { bubbles.splice(i, 1); continue; } }
      if (b.age >= b.dur) bubbles.splice(i, 1);
    }
    if (shake) { shake.age += dt; if (shake.age >= shake.dur) shake = null; }
    if (vignette) { vignette.age += dt; if (vignette.age >= 0.57) vignette = null; }
    if (subtitle) { subtitle.age += dt; if (subtitle.age >= CFG.SUBTITLE_TIME + 0.15) subtitle = null; }
    if (crit) { crit.age += dt; if (crit.age >= 1.1) crit = null; }
    if (banner) { banner.age += dt; if (banner.age >= CFG.AUTO_MODE.BANNER.TIME) banner = null; }
  };

  /* ---------- 绘制 ---------- */
  fx.drawSubtitle = function (ctx) {
    if (!subtitle) return;
    var s = subtitle, a = Math.min(1, s.age / 0.15), out = s.age - CFG.SUBTITLE_TIME;
    if (out > 0) a = Math.max(0, 1 - out / 0.15);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = SP.font(26, 'ui'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var tw = ctx.measureText(s.text).width, w = tw + 40 + 26, x = 640 - w / 2, y = 440 - 22 + (1 - Math.min(1, s.age / 0.15)) * 8;
    U.rr(ctx, x, y, w, 44, 22); ctx.fillStyle = 'rgba(20,23,61,0.7)'; ctx.fill();
    ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(x + 25, y + 22, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(s.text, x + 44, y + 23);
    ctx.restore();
  };

  fx.drawParticles = function (ctx) {
    var i, p, t, a, r;
    for (i = 0; i < glows.length; i++) {
      var g = glows[i]; t = g.age;
      var rad = 240 * U.clamp(t / 0.3, 0, 1), al = t < 0.3 ? g.max : g.max * (1 - (t - 0.3) / 0.3);
      if (rad > 1) {
        var gr = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, rad);
        gr.addColorStop(0, 'rgba(255,243,176,' + al + ')'); gr.addColorStop(1, 'rgba(255,243,176,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(g.x, g.y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (i = 0; i < rings.length; i++) {
      var rg = rings[i]; t = U.ease.outCubic(rg.age / rg.dur);
      ctx.globalAlpha = rg.a ? rg.a * (1 - rg.age / rg.dur) : 0.5 * (1 - t); ctx.lineWidth = rg.lw - (rg.lw - 2) * t; ctx.strokeStyle = rg.color;
      if (rg.flat) {                              // 扁波纹:前 35% 下沉,之后带一点回弹地升回原位上方
        var q = rg.age / rg.dur, dy = q < 0.35 ? rg.dip * U.ease.outCubic(q / 0.35) : rg.dip * (1 - 1.35 * U.ease.outCubic((q - 0.35) / 0.65));
        ctx.beginPath(); ctx.ellipse(rg.x, rg.y + dy, Math.max(1, rg.R * t), Math.max(1, rg.R * t * rg.flat), 0, 0, Math.PI * 2); ctx.stroke();
        continue;
      }
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.R * t, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (i = 0; i < flashes.length; i++) {
      var f = flashes[i]; t = U.ease.outCubic(f.age / 0.15);
      ctx.globalAlpha = 0.9 * (1 - t); ctx.lineWidth = Math.max(0.5, 8 * (1 - t)); ctx.strokeStyle = f.color;
      ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.stroke();
    }
    for (i = 0; i < P.length; i++) {
      p = P[i]; t = p.age / p.life;
      if (p.shape === 'smoke') {
        ctx.globalAlpha = 0.85 * (1 - t); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + 1.4 * Math.min(1, p.age / 0.55)), 0, Math.PI * 2); ctx.fill();
        continue;
      }
      a = 1 - t; r = p.r * (1 - 0.6 * t);
      ctx.globalAlpha = a;
      if (p.shape === 'c') {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 's') {
        ctx.fillStyle = p.color; U.star4(ctx, p.x, p.y, r, r * 0.44, p.rot); ctx.fill();
      } else {
        ctx.strokeStyle = p.color; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(p.x - Math.cos(p.rot) * 6, p.y - Math.sin(p.rot) * 6); ctx.lineTo(p.x + Math.cos(p.rot) * 6, p.y + Math.sin(p.rot) * 6); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  function strokeFill(ctx, text, x, y, fill, stroke, lw) {
    ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.strokeText(text, x, y);
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
  }
  fx.strokeFill = strokeFill;

  fx.drawBubbles = function (ctx) {
    var red = KG.reduced();
    for (var i = 0; i < bubbles.length; i++) {
      var b = bubbles[i], t = b.age, a = 1, sc = 1, x = b.tx, y = b.ty;
      if (red) {
        a = Math.min(1, t / 0.15, (b.dur - t) / 0.15);
      } else {
        if (t < 0.16) { var e = U.ease.outCubic(t / 0.16); sc = 1.1 * e; x = U.lerp(b.sx, b.tx, e); y = U.lerp(b.sy, b.ty, e); }
        else if (t < 0.25) sc = 1.1 - 0.1 * (t - 0.16) / 0.09;
        y -= DRIFT * (t / b.dur);
        if (t > b.dur - 0.3) { var q = (b.dur - t) / 0.3; a = q; sc = 0.9 + 0.1 * q; }
      }
      if (b.kill >= 0) a *= Math.max(0, 1 - b.kill / 0.12);
      if (a <= 0 || sc <= 0) continue;
      ctx.save();
      ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(sc, sc);
      U.rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, b.spec.letter ? 42 : 28);
      ctx.fillStyle = 'rgba(255,248,236,0.95)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = b.spec.color.main; ctx.stroke();
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      var cx = -b.w / 2 + 24;
      if (b.spec.letter) {
        ctx.fillStyle = b.deep; ctx.font = SP.font(44, 'num'); ctx.fillText(b.spec.char, cx, 2); cx += b.cols[0] + 6;
        ctx.font = SP.font(36, 'num'); ctx.fillText(b.spec.char.toLowerCase(), cx, 4); cx += b.cols[1] + 14;
        ctx.font = '48px ' + SP.EMOJI; ctx.fillStyle = '#000'; ctx.fillText(b.W.emoji, cx, 4); cx += 52 + 12;
        ctx.font = SP.font(28, 'num');
        var word = b.W.en, mark = b.W.mark === undefined ? 0 : b.W.mark, wx = cx;
        for (var k = 0; k < word.length; k++) {
          ctx.fillStyle = k === mark ? b.deep : C.text;
          ctx.fillText(word[k], wx, b.zh ? -13 : 3); wx += ctx.measureText(word[k]).width;
        }
        if (b.zh) { ctx.font = SP.font(20, 'ui'); ctx.fillStyle = C.text2; ctx.fillText(b.W.zh, cx, 20); }
      } else {
        ctx.fillStyle = b.deep; ctx.font = SP.font(56, 'num'); ctx.fillText(b.spec.char, cx, 3); cx += b.dw + 16;
        var top = -b.h / 2 + 14;
        if (b.cnt === 0) {
          ctx.lineWidth = 5; ctx.strokeStyle = '#8A8FB5'; ctx.beginPath(); ctx.arc(cx + 22, top + 22, 19.5, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.font = '30px ' + SP.EMOJI; ctx.fillStyle = '#000';
          for (var n = 0; n < b.cnt; n++) {
            var row = n < 5 ? 0 : 1, colI = n < 5 ? n : n - 5;
            ctx.fillText(b.W.emoji, cx + colI * 36, top + 17 + row * 42);
          }
        }
        ctx.font = b.labelFont; ctx.fillStyle = C.text2; ctx.fillText(b.label, cx, b.h / 2 - 14 - 10);
      }
      ctx.restore();
    }
  };

  fx.drawTexts = function (ctx, opts) {
    var i, t, now = U.now(), red = KG.reduced();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // 飘分与拟声字
    for (i = 0; i < floats.length; i++) {
      var f = floats[i]; t = f.age / f.dur;
      ctx.save();
      if (f.kind === 'score') {
        if (opts.hideScore) { ctx.restore(); continue; }
        ctx.globalAlpha = f.a0 * (1 - t);
        ctx.font = SP.font(f.size, 'num');
        strokeFill(ctx, f.text, f.x, f.y - 44 * U.ease.outCubic(t), f.color, C.ink, 4);
      } else if (f.kind === 'clean') {                       // "吃干净了":小号字符上飘淡出
        ctx.globalAlpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.35) / 0.65);
        ctx.font = SP.font(CFG.JUICE.CLEAN.CHAR_SIZE, f.font);
        strokeFill(ctx, f.text, f.x, f.y - CFG.JUICE.CLEAN.RISE * U.ease.outCubic(t), f.color, C.ink, 6);
      } else if (f.kind === 'item') {
        var si = red ? 1 : (f.age < 0.16 ? 0.5 + 0.6 * (f.age / 0.16) : (f.age < 0.26 ? 1.1 - 0.1 * (f.age - 0.16) / 0.1 : 1));
        ctx.globalAlpha = f.age > f.dur - 0.3 ? Math.max(0, (f.dur - f.age) / 0.3) : Math.min(1, f.age / 0.08);
        ctx.translate(f.x, f.y - 26 * U.ease.outCubic(t)); ctx.scale(si, si);
        ctx.font = SP.uiFont(40);
        var tw = ctx.measureText(f.text).width;
        ctx.textAlign = 'left';
        ctx.font = '40px ' + SP.EMOJI; ctx.fillStyle = '#000'; ctx.fillText(f.icon, -(tw + 54) / 2, 2);
        ctx.font = SP.uiFont(40);
        strokeFill(ctx, f.text, -(tw + 54) / 2 + 54, 0, f.color, C.ink, 9);
        ctx.textAlign = 'center';
      } else {
        var sc = f.age < 0.13 ? 0.4 + 0.7 * (f.age / 0.13) : (f.age < 0.22 ? 1.1 - 0.1 * (f.age - 0.13) / 0.09 : 1);
        ctx.globalAlpha = f.age > 0.52 ? Math.max(0, 1 - (f.age - 0.52) / 0.2) : 1;
        ctx.translate(f.x, f.y); ctx.rotate(-8 * DEG); ctx.scale(sc, sc);
        ctx.font = SP.uiFont(72);
        strokeFill(ctx, KG.t('fx.puff'), 0, 0, C.cream, '#6B5B95', 12);
      }
      ctx.restore();
    }
    // 连击
    var cy = fx.comboY;
    if (combo.visible || now - combo.endAt < 0.3) {
      var n = combo.visible ? combo.n : combo.endN, col = comboColor(n), a = 1, sc2 = 1, dy = 0;
      if (combo.visible) {
        var ts = now - combo.shownAt, tb = now - combo.bumpAt;
        if (!red) {
          if (ts < 0.2) { sc2 = 0.5 + 0.5 * U.ease.outBack(ts / 0.2); a = Math.min(1, ts / 0.1); }
          else if (tb < 0.06) sc2 = 1 + 0.35 * (tb / 0.06);
          else if (tb < 0.16) sc2 = 1.35 - 0.35 * U.ease.outBack((tb - 0.06) / 0.1);
        }
      } else {
        var te = (now - combo.endAt) / 0.3; a = 1 - te; dy = -14 * U.ease.inQuad(te);
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, a); ctx.translate(640, cy + dy); ctx.scale(sc2, sc2);
      var comboTxt = KG.t('fx.combo') + ' ';
      ctx.font = SP.uiFont(40); var w1 = ctx.measureText(comboTxt).width;
      ctx.font = SP.font(56, 'num'); var w2 = ctx.measureText('×' + n).width;
      var x0 = -(w1 + w2) / 2;
      ctx.textAlign = 'left';
      ctx.font = SP.uiFont(40); strokeFill(ctx, comboTxt, x0, 2, col, C.ink, 10);
      ctx.font = SP.font(56, 'num'); strokeFill(ctx, '×' + n, x0 + w1, 0, col, C.ink, 10);
      if (combo.visible && opts.comboFrac !== undefined) {
        U.rr(ctx, -60, 38, 120, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill();
        var fw = 120 * U.clamp(opts.comboFrac, 0, 1);
        if (fw > 1) { U.rr(ctx, -60, 38, fw, 6, 3); ctx.fillStyle = col; ctx.fill(); }
      }
      ctx.restore();
    }
    // 暴击
    if (crit) {
      t = crit.age;
      var s3 = 1, a3 = 1, oy = 0;
      if (red) { a3 = Math.min(1, t / 0.15, (1.1 - t) / 0.15); }
      else {
        if (t < 0.18) s3 = 0.3 + 0.85 * U.ease.outCubic(t / 0.18);
        else if (t < 0.3) s3 = 1.15 - 0.15 * U.ease.inOutSine((t - 0.18) / 0.12);
        a3 = Math.min(1, t / 0.1);
        if (t > 0.3 && t <= 0.8) oy = Math.sin((t - 0.3) * Math.PI * 4) * 4;
        if (t > 0.8) { var q = (t - 0.8) / 0.3; a3 = 1 - q; oy = -24 * U.ease.inQuad(q); }
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, a3); ctx.translate(crit.x, crit.y + oy); ctx.rotate(-6 * DEG); ctx.scale(s3, s3);
      ctx.textAlign = 'center';
      var critTxt = KG.t('fx.crit');
      ctx.font = SP.uiFont(KG.i18n.en() ? 108 : 120); ctx.lineJoin = 'round';
      ctx.lineWidth = 22; ctx.strokeStyle = C.ink; ctx.strokeText(critTxt, 0, 0);
      ctx.lineWidth = 10; ctx.strokeStyle = C.cream; ctx.strokeText(critTxt, 0, 0);
      var g = ctx.createLinearGradient(0, -60, 0, 60); g.addColorStop(0, '#FFF3B0'); g.addColorStop(1, '#FF9F45');
      ctx.fillStyle = g; ctx.fillText(critTxt, 0, 0);
      if (!opts.hideScore) { ctx.font = SP.uiFont(36); strokeFill(ctx, KG.t('fx.critScore'), 0, 88, '#FFF3B0', C.ink, 8); }
      ctx.restore();
    }
  };

  fx.drawVignette = function (ctx) {
    if (!vignette) return;
    var t = vignette.age, a = t < 0.12 ? 0.18 * t / 0.12 : 0.18 * (1 - (t - 0.12) / 0.45);
    if (a <= 0) return;
    var W = CFG.W, H = CFG.H, c0 = 'rgba(255,142,154,' + a + ')', c1 = 'rgba(255,142,154,0)', g;
    g = ctx.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(0, 0, W, 120);
    g = ctx.createLinearGradient(0, H, 0, H - 120); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(0, H - 120, W, 120);
    g = ctx.createLinearGradient(0, 0, 120, 0); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(0, 0, 120, H);
    g = ctx.createLinearGradient(W, 0, W - 120, 0); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(W - 120, 0, 120, H);
  };

  var TRAIL_LUT = (function () {
    var out = [];
    for (var i = 0; i <= 24; i++) { var seg = i / 24 * 3, ci = Math.min(2, Math.floor(seg)); out.push(U.mix(C.trail[ci], C.trail[ci + 1], seg - ci)); }
    return out;
  })();
  /* 彗星尾巴:pts 为 [{x,y,t}](新→旧在数组尾→头),fast 表示达到暴击速度 */
  fx.drawTrail = function (ctx, pts, head, now, showTail, fast) {
    var keep = fast ? 0.3 : 0.22, headW = fast ? 22 : 14, i;
    if (showTail && pts.length >= 2) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var pass = fast ? 0 : 1; pass < 2; pass++) {
        if (pass === 0) { ctx.shadowColor = 'rgba(255,209,102,0.5)'; ctx.shadowBlur = 10 * (KG.view ? KG.view.s * KG.view.dpr : 1); }
        for (i = pts.length - 1; i > 0; i--) {
          var a = pts[i], b = pts[i - 1];
          var k = (now - a.t) / keep;
          if (k >= 1) break;
          ctx.strokeStyle = TRAIL_LUT[Math.floor(k * 24)];
          ctx.globalAlpha = 0.9 * (1 - k);
          ctx.lineWidth = Math.max(0.5, headW * (1 - k));
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      }
      ctx.globalAlpha = 1;
    }
    if (head) {
      ctx.save();
      ctx.shadowColor = '#FFD166'; ctx.shadowBlur = 12 * (KG.view ? KG.view.s * KG.view.dpr : 1);
      ctx.fillStyle = '#FFF6C9';
      U.star4(ctx, head.x, head.y, 14, 6, now * 90 * DEG); ctx.fill();
      ctx.restore();
    }
  };
})();
