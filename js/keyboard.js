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
    isLit: function (code) { var s = st[code]; return !!(s && U.now() < s.until); },
    clear: function () { st = {}; kb.shiftHeld = false; },
    spot: function (x, y, color) { spots.push({ x: x, y: y, color: color, t0: U.now() }); },
    litCodes: function () { var n = U.now(); return Object.keys(st).filter(function (c) { return n < st[c].until; }); }
  };

  function label(key) {
    if (kb.shiftHeld && key.shiftChar && key.kind !== 'letter') return key.shiftChar;
    return key.label;
  }
  function labelFont(key, txt) {
    if (!key.throws && key.special !== 'shiftTap') return SP.font(/^[\x00-\x7f]+$/.test(txt) ? 14 : 18, /^[\x00-\x7f]+$/.test(txt) ? 'latin' : 'sym');
    if (/^[\x00-\x7f]+$/.test(txt)) return SP.font(txt.length > 1 ? 15 : 22, 'latin');
    return SP.font(20, 'sym');
  }

  /* o: {alpha, target:[codes], targetArrow:bool, dim:bool, guide:code, sweep:0..1|null, reduce:bool} */
  kb.draw = function (ctx, now, o) {
    o = o || {};
    var K = KG.KEYS || {}, KB = KG.KEYBOARD || {};
    var main = KB.main || { x: 228, y: 470, w: 824, h: 244 };
    var arrows = KB.arrows || CFG.ARROW_PANEL;
    ctx.save();
    ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    var baseAlpha = ctx.globalAlpha;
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
    // 光斑
    for (var i = spots.length - 1; i >= 0; i--) {
      var sp = spots[i], t = (now - sp.t0) / 0.3;
      if (t >= 1) { spots.splice(i, 1); continue; }
      ctx.globalAlpha = baseAlpha * (1 - t);
      ctx.fillStyle = sp.color;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 20 * (1 + 0.6 * t), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

  function drawKey(ctx, key, now, o, baseAlpha, isTarget, scale, ph) {
    var r = key.rect, col = I.colorOf(key), code = key.code;
    var s = st[code];
    if (s && now >= s.until) { delete st[code]; s = null; }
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
    if (isTarget) { face = col.main; txtCol = C.ink; topLine = false; }
    ctx.save();
    ctx.globalAlpha = baseAlpha * ((o.dim && !isTarget) ? 0.55 : 1);
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.translate(cx + dx, cy);
    if (isTarget) ctx.scale(scale, scale);
    var x = -r.w / 2, y = -r.h / 2;
    U.rr(ctx, x, y + 4, r.w, r.h, 10); ctx.fillStyle = thick; ctx.fill();
    if (glow) { ctx.shadowColor = U.rgba(glow, 0.6); ctx.shadowBlur = 14 * (KG.view ? KG.view.s * KG.view.dpr : 1); }
    U.rr(ctx, x, y + sink, r.w, r.h, 10); ctx.fillStyle = face; ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    if (topLine) {
      ctx.beginPath(); ctx.moveTo(x + 9, y + 0.75); ctx.lineTo(x + r.w - 9, y + 0.75);
      ctx.lineWidth = 1.5; ctx.strokeStyle = C.keyEdge; ctx.stroke();
    }
    var txt = label(key);
    if (txt && code !== 'Space') {
      ctx.fillStyle = txtCol; ctx.font = labelFont(key, txt);
      ctx.fillText(txt, 0, sink + 1);
    }
    if (isTarget) {
      ctx.globalAlpha = baseAlpha * (0.4 + 0.6 * ph);
      U.rr(ctx, x - 4, y - 4, r.w + 8, r.h + 8, 13);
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
