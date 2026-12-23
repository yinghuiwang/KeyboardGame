/* keyboard.js —— 虚拟键盘(02 第 5 章):Canvas 绘制、按下/拒绝/修饰键/自动抛出/按错抖动/目标闪烁等状态。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, SP = KG.sprites, I = KG.items;
  var C = CFG.C;

  var st = {};        // code -> {kind, t0, until, held}
  var spots = [];     // 没有键位的键(F 键、小键盘)的光斑
  var kb = KG.kb = {
    shiftHeld: false,
    sticky: false,      // 触屏的一次性上档:Shift 保持高亮
    compact: false,     // 紧凑键盘(手机)
    page: 0,            // 紧凑键盘当前页:0 字母 / 1 数字与常用符号 / 2 其余符号与功能键
    down: function (code, kind) {
      st[code] = { kind: kind, t0: U.now(), until: Infinity, held: true };
    },
    up: function (code) {
      var s = st[code];
      if (s && s.held) { s.held = false; s.until = Math.max(U.now(), s.t0 + 0.15); }
    },
    flash: function (code, kind, dur) {
      st[code] = { kind: kind, t0: U.now(), until: U.now() + dur, held: false };
    },
    setKind: function (code, kind) { if (st[code]) st[code].kind = kind; },
    isHeld: function (code) { var s = st[code]; return !!(s && s.held); },
    isLit: function (code) { var s = st[code]; return !!(s && U.now() < s.until); },
    clear: function () { st = {}; kb.shiftHeld = false; kb.sticky = false; },
    spot: function (x, y, color) { spots.push({ x: x, y: y, color: color, t0: U.now() }); },
    litCodes: function () { var n = U.now(); return Object.keys(st).filter(function (c) { return n < st[c].until; }); }
  };

  /* ---------- 紧凑键盘:三页放大的键位(键位矩形和发射点另算,不改 KG.KEYS) ---------- */
  var pages = null, pagesFor = null;
  function buildPages() {
    var K = KG.KEYS || {}, P = CFG.COMPACT, out = [[], [], []];
    function row(pg, r, items) {
      var total = 0, i;
      for (i = 0; i < items.length; i++) total += items[i].w;
      total += (items.length - 1) * P.GAP;
      var x = P.X + ((10 * P.KEY_W + 9 * P.GAP) - total) / 2, y = P.Y + r * (P.KEY_H + P.GAP_Y);
      for (i = 0; i < items.length; i++) {
        var it = items[i], e;
        if (it.go !== undefined) {
          e = { code: 'Page' + it.go, label: it.label, pageKey: true, go: it.go, throws: false, special: 'page', kind: 'modifier', colorIndex: 7 };
        } else {
          var key = K[it.code];
          if (!key) { x += it.w + P.GAP; continue; }
          e = Object.create(key);
          e.shiftE = !!it.shift;
          if (it.shift) { e.label = key.shiftChar; e.shiftChar = null; }
          if (it.code === 'Space') { e.label = '␣'; e.showLabel = true; }
        }
        e.rect = { x: x, y: y, w: it.w, h: P.KEY_H };
        e.launch = { x: x + it.w / 2, y: y + P.KEY_H / 2 };
        e.page = pg; e.big = true;
        out[pg].push(e);
        x += it.w + P.GAP;
      }
    }
    function keys(codes, shift) { return codes.map(function (c) { return { code: c, shift: shift, w: P.KEY_W }; }); }
    function k1(code, shift, units) { return { code: code, shift: shift, w: P.KEY_W * (units || 1) + P.GAP * ((units || 1) - 1) }; }
    function pg(n, label) { return { go: n, label: label, w: P.PAGE_W }; }
    var L = function (str) { return str.split('').map(function (c) { return 'Key' + c; }); };
    var D = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
    var S = ['Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period'];
    row(0, 0, keys(L('QWERTYUIOP'), false));
    row(0, 1, keys(L('ASDFGHJKL'), false));
    row(0, 2, [pg(1, '123')].concat(keys(L('ZXCVBNM'), false), [pg(2, '#+=')]));
    row(1, 0, keys(D, false));
    row(1, 1, keys(S, false));
    row(1, 2, [pg(0, 'ABC'), k1('ShiftLeft'), k1('Slash'), k1('Space', false, 3), k1('Backspace'), k1('Enter'), pg(2, '#+=')]);
    row(2, 0, keys(D, true));
    row(2, 1, keys(S, true));
    row(2, 2, [pg(0, 'ABC'), k1('Slash', true), k1('Tab', false, 2), k1('ArrowLeft'), k1('ArrowUp'), k1('ArrowDown'), k1('ArrowRight'), pg(1, '123')]);
    pages = out; pagesFor = K.KeyA && K.KeyA.label + '|' + (K.MetaLeft ? K.MetaLeft.label : '');
  }
  function getPages() { if (!pages) buildPages(); return pages; }
  function findEntry(code, shift, preferPage) {
    var P = getPages(), best = null;
    if (code === 'ShiftRight') code = 'ShiftLeft';
    if (code === 'NumpadEnter') code = 'Enter';
    for (var p = 0; p < P.length; p++) for (var i = 0; i < P[p].length; i++) {
      var e = P[p][i];
      if (e.pageKey || e.code !== code) continue;
      var exact = !!e.shiftE === !!shift;
      var score = (exact ? 2 : 0) + (p === preferPage ? 3 : 0);     // 先看是不是在当前页,再看上下档是否一致
      if (preferPage === undefined || preferPage === null) score = exact ? 2 : 1;
      if (!best || score > best.score) best = { e: e, score: score };
    }
    return best ? best.e : null;
  }
  kb.setCompact = function (on) {
    on = !!on;
    if (on === kb.compact) return;
    kb.compact = on; kb.page = 0; st = {};
  };
  kb.setPage = function (n) { if (kb.compact && n >= 0 && n < 3) kb.page = n; };
  kb.pageEntries = function (n) { return getPages()[n === undefined ? kb.page : n]; };
  /* 某个字符现在该从哪里发射、点亮哪个键:{rect, launch}。紧凑键盘下优先用当前页上的键位 */
  kb.place = function (spec) {
    if (!kb.compact) return { rect: spec.rect, launch: spec.launch };
    var e = findEntry(spec.code, spec.shift, kb.page);
    return e ? { rect: e.rect, launch: e.launch, page: e.page } : { rect: null, launch: spec.launch };
  };
  /* 自动抛出、找一找出题、图鉴详情:翻到这个字符所在的那一页 */
  kb.showFor = function (code, shift) {
    if (!kb.compact || kb.onPage(code, shift)) return;
    var e = findEntry(code, shift, null);
    if (e) kb.page = e.page;
  };
  kb.onPage = function (code, shift) {
    if (!kb.compact) return true;
    var list = getPages()[kb.page];
    if (code === 'ShiftRight') code = 'ShiftLeft';
    for (var i = 0; i < list.length; i++) if (!list[i].pageKey && list[i].code === code && !!list[i].shiftE === !!shift) return true;
    return false;
  };
  /* 触点落在哪个键上(舞台坐标):返回 {code, shift, go} 或 null */
  kb.hit = function (x, y) {
    var pad = CFG.TOUCH.KEY_PAD, list, i, r;
    if (kb.compact) list = getPages()[kb.page];
    else { var K = KG.KEYS || {}; list = Object.keys(K).map(function (c) { return K[c]; }); }
    for (i = 0; i < list.length; i++) {
      r = list[i] && list[i].rect;
      if (!r) continue;
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad)
        return { code: list[i].code, shift: !!list[i].shiftE, go: list[i].go };
    }
    return null;
  };
  /* 键盘区域(用于判断触点是否起始于键盘面板内) */
  kb.top = function () { return kb.compact ? CFG.COMPACT.PANEL.y : CFG.KB_TOP; };

  function label(key) {
    if (kb.shiftHeld && key.shiftChar && key.kind !== 'letter') return key.shiftChar;
    return key.label;
  }
  function labelFont(key, txt) {
    var k = key.big ? CFG.COMPACT.FONT_K : 1;
    if (key.big && !/^[\x00-\x7f]+$/.test(txt)) k *= 1.3;          // 功能键的图形符号笔画细,再放大一点
    if (key.pageKey) return SP.font(30, 'latin');
    if (!key.throws && key.special !== 'shiftTap') return SP.font((/^[\x00-\x7f]+$/.test(txt) ? 14 : 18) * k, /^[\x00-\x7f]+$/.test(txt) ? 'latin' : 'sym');
    if (/^[\x00-\x7f]+$/.test(txt)) return SP.font((txt.length > 1 ? 15 : 22) * k, 'latin');
    return SP.font(20 * k, 'sym');
  }

  /* o: {alpha, target:[codes], targetArrow:bool, dim:bool, guide:code, sweep:0..1|null, reduce:bool, heat:{code:{c,t}}, full:bool} */
  kb.draw = function (ctx, now, o) {
    o = o || {};
    var K = KG.KEYS || {}, KB = KG.KEYBOARD || {};
    var main = KB.main || { x: 228, y: 470, w: 824, h: 244 };
    var arrows = KB.arrows || CFG.ARROW_PANEL;
    ctx.save();
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    var baseAlpha = ctx.globalAlpha;
    if (kb.compact && !o.full) { drawCompact(ctx, now, o, baseAlpha); ctx.restore(); return; }   // o.full:家长区热力图总是画完整键盘
    [main, arrows].forEach(function (p) {
      U.rr(ctx, p.x, p.y, p.w, p.h, 24);
      ctx.fillStyle = C.kbPanel; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = C.kbBorder; ctx.stroke();
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var targets = o.target || [];
    var pulseAmp = o.reduce ? 0.08 : 0.14;
    var ph = U.ease.inOutSine((Math.sin(now * Math.PI * 2 / 0.9) + 1) / 2);
    var later = [];
    Object.keys(K).forEach(function (code) {
      var key = K[code];
      if (!key || !key.rect) return;
      var isTarget = targets.indexOf(code) >= 0 || o.guide === code;
      if (isTarget) { later.push(key); return; }
      drawKey(ctx, key, now, o, baseAlpha, false, 0);
    });
    later.forEach(function (key) { drawKey(ctx, key, now, o, baseAlpha, true, 1 + pulseAmp * ph, ph); });
    if (o.rowGlow && K[o.rowGlow.code] && K[o.rowGlow.code].rect) {
      var ty = K[o.rowGlow.code].rect.y;
      drawRowGlow(ctx, now, o, baseAlpha, Object.keys(K).map(function (c) { return K[c] && K[c].rect; }).filter(function (r) { return r && r.y === ty && r.x >= main.x && r.x + r.w <= main.x + main.w; }));
    }
    drawSpots(ctx, now, baseAlpha);
    ctx.restore();
  };
  /* 找一找的第二级提示:目标所在的那一行柔和发亮(缓慢呼吸,不闪;减弱动效时静态) */
  function drawRowGlow(ctx, now, o, baseAlpha, rects) {
    if (!rects.length) return;
    var x0 = 1e9, x1 = -1e9, y = rects[0].y, h = rects[0].h, i;
    for (i = 0; i < rects.length; i++) { x0 = Math.min(x0, rects[i].x); x1 = Math.max(x1, rects[i].x + rects[i].w); }
    var a = CFG.FIND.ROW_ALPHA * o.rowGlow.k + (o.reduce ? 0 : 0.05 * o.rowGlow.k * Math.sin(now * Math.PI * 2 / 2.4));
    ctx.save();
    ctx.globalAlpha = baseAlpha * Math.max(0, a);
    U.rr(ctx, x0 - 5, y - 5, x1 - x0 + 10, h + 12, 14);
    ctx.fillStyle = '#FFF3B0'; ctx.fill();
    ctx.globalAlpha = baseAlpha * Math.min(1, a * 3.2);
    ctx.lineWidth = 3; ctx.strokeStyle = '#FFF3B0'; ctx.stroke();
    ctx.restore();
  }
  function drawCompact(ctx, now, o, baseAlpha) {
    var p = CFG.COMPACT.PANEL, list = getPages()[kb.page], targets = o.target || [], later = [], i;
    U.rr(ctx, p.x, p.y, p.w, p.h, 28);
    ctx.fillStyle = C.kbPanel; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = C.kbBorder; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var pulseAmp = o.reduce ? 0.05 : 0.08;
    var ph = U.ease.inOutSine((Math.sin(now * Math.PI * 2 / 0.9) + 1) / 2);
    for (i = 0; i < list.length; i++) {
      var e = list[i];
      var isT = !e.pageKey && ((targets.indexOf(e.code) >= 0 && !!e.shiftE === !!o.targetShift) || (o.guide === e.code && !e.shiftE));
      if (isT) later.push(e); else drawKey(ctx, e, now, o, baseAlpha, false, 0);
    }
    for (i = 0; i < later.length; i++) drawKey(ctx, later[i], now, o, baseAlpha, true, 1 + pulseAmp * ph, ph);
    if (o.rowGlow) {
      var te = null;
      for (i = 0; i < list.length; i++) if (!list[i].pageKey && list[i].code === o.rowGlow.code && !!list[i].shiftE === !!o.rowGlow.shift) te = list[i];
      if (te) drawRowGlow(ctx, now, o, baseAlpha, list.filter(function (e2) { return !e2.pageKey && e2.rect.y === te.rect.y; }).map(function (e2) { return e2.rect; }));
    }
    drawSpots(ctx, now, baseAlpha);
  }
  function drawSpots(ctx, now, baseAlpha) {
    // 光斑
    for (var i = spots.length - 1; i >= 0; i--) {
      var sp = spots[i], t = (now - sp.t0) / 0.3;
      if (t >= 1) { spots.splice(i, 1); continue; }
      ctx.globalAlpha = baseAlpha * (1 - t);
      ctx.fillStyle = sp.color;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 20 * (1 + 0.6 * t), 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawKey(ctx, key, now, o, baseAlpha, isTarget, scale, ph) {
    var r = key.rect, col = I.colorOf(key), code = key.code;
    var s = st[code];
    if (s && now >= s.until) { delete st[code]; s = null; }
    if (o.heat) s = null;                              // 热力图:不显示按下状态
    var throwable = !!key.throws || key.special === 'shiftTap';
    var face = throwable ? C.keyFace : C.keyFaceMod;
    var thick = throwable ? C.keyThick : C.keyThickMod;
    var txtCol = throwable ? col.main : C.keyTextMod;
    var sink = 0, glow = null, dx = 0, topLine = throwable;
    if (o.sweep !== null && o.sweep !== undefined && throwable) {
      var kx = (r.x + r.w / 2 - 238) / 990;        // 键中心 x 归一化
      var d = o.sweep - kx;
      if (d >= 0 && d < 0.18) { face = col.main; txtCol = C.ink; topLine = false; }
    }
    if (s) {
      var k = s.kind;
      if (k === 'throw') { sink = 3; face = col.main; txtCol = C.ink; glow = col.light; topLine = false; }
      else if (k === 'reject') { sink = 3; face = col.dark; topLine = false; }
      else if (k === 'mod') { sink = 3; face = C.keyModDown; txtCol = '#FFFFFF'; topLine = false; }
      else if (k === 'auto') { face = col.main; txtCol = C.ink; glow = col.light; topLine = false; }
      else if (k === 'wrong') {
        var t = (now - s.t0) / 0.25;
        face = C.keyModDown; topLine = false;
        if (t < 1) dx = Math.sin(t * Math.PI * 6) * 4;
      }
      if (sink) sink *= U.clamp((now - s.t0) / 0.06, 0, 1);
    }
    var litK = 0;
    if (o.lit && o.lit.code === code && !key.pageKey && (!kb.compact || !!key.shiftE === !!o.lit.shift) && !s) {   // 彩虹时刻:当前亮着的键(缓慢亮起、熄灭)
      litK = o.lit.k;
      face = U.mix(face, o.lit.color, litK); topLine = false;
      if (litK > 0.5) txtCol = C.ink;
    }
    if (key.pageKey) { face = C.keyModDown; txtCol = '#FFFFFF'; topLine = false; }          // 翻页键:醒目的实心底
    if (kb.sticky && key.special === 'shiftTap' && !s) { face = col.main; txtCol = C.ink; glow = col.light; topLine = false; }   // 上档粘滞:Shift 一直亮着
    if (isTarget) { face = col.main; txtCol = C.ink; topLine = false; }
    if (o.heat) {                                      // 家长区热力图:键面按档位上色,不参与的键保持灰底
      var hc = o.heat[code]; topLine = false; glow = null;
      face = hc ? hc.c : C.keyFaceMod; txtCol = hc ? hc.t : C.keyTextMod; thick = hc ? U.mix(hc.c, '#000000', 0.4) : C.keyThickMod;
    }
    var rad = key.big ? 16 : 10;
    ctx.save();
    ctx.globalAlpha = baseAlpha * ((o.dim && !isTarget) ? 0.55 : 1) * ((o.only && !o.only[code] && !key.pageKey && !isTarget) ? CFG.FIND.DIM_ALPHA : 1);   // only:找一找 2–3 岁档把非题库键压暗
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.translate(cx + dx, cy);
    if (isTarget) ctx.scale(scale, scale);
    var x = -r.w / 2, y = -r.h / 2;
    U.rr(ctx, x, y + 4, r.w, r.h, rad); ctx.fillStyle = thick; ctx.fill();
    if (glow) { ctx.shadowColor = U.rgba(glow, 0.6); ctx.shadowBlur = 14 * (KG.view ? KG.view.s * KG.view.dpr : 1); }
    U.rr(ctx, x, y + sink, r.w, r.h, rad); ctx.fillStyle = face; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    if (topLine) {
      ctx.beginPath(); ctx.moveTo(x + 9, y + 0.75); ctx.lineTo(x + r.w - 9, y + 0.75);
      ctx.lineWidth = 1.5; ctx.strokeStyle = C.keyEdge; ctx.stroke();
    }
    var txt = label(key);
    if (txt && (code !== 'Space' || key.showLabel)) {
      ctx.fillStyle = txtCol; ctx.font = labelFont(key, txt);
      ctx.fillText(txt, 0, sink + 1);
    }
    if (litK > 0) {
      ctx.globalAlpha = baseAlpha * litK;
      U.rr(ctx, x - 3, y - 3, r.w + 6, r.h + 6, rad + 2);
      ctx.lineWidth = 3; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    }
    if (isTarget) {
      ctx.globalAlpha = baseAlpha * (0.4 + 0.6 * ph);
      U.rr(ctx, x - 4, y - 4, r.w + 8, r.h + 8, rad + 3);
      ctx.lineWidth = 4; ctx.strokeStyle = C.glowTarget; ctx.stroke();
    }
    ctx.restore();
    if (isTarget && o.targetArrow && o.arrowFor === code) {
      var by = r.y - 6 - 8 * ph - (scale - 1) * r.h / 2;
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.beginPath();
      ctx.moveTo(cx - 11, by - 16); ctx.lineTo(cx + 11, by - 16); ctx.lineTo(cx, by); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.fillStyle = C.glowTarget; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = C.ink; ctx.stroke();
      ctx.restore();
    }
  }
})();
