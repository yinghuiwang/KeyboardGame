/* sprites.js —— 代码绘制的全部"素材":果冻字贴图(02 第 3.3 节五步画法,带缓存与透明度掩码)、
 * 碎片截面烘焙(3.4)、嘭嘭球(3.5)、嘟嘟(4.12)。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG;
  var SP = KG.sprites = {};
  var DEG = Math.PI / 180;

  var mcv = document.createElement('canvas');
  var mctx = mcv.getContext('2d');
  var rounded = null;
  function hasFont(name) {
    try {
      mctx.font = '72px monospace';
      var w0 = mctx.measureText('BESbswy').width;
      mctx.font = '72px "' + name + '", monospace';
      return mctx.measureText('BESbswy').width !== w0;
    } catch (e) { return false; }
  }
  function F() { return KG.FONTS || {}; }
  SP.family = function (kind) {
    if (kind === 'sym') return F().symbol || '"Segoe UI Symbol", "Apple Symbols", "Arial Unicode MS", sans-serif';
    if (kind === 'cjk') return F().cjk || '"Yuanti SC", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
    if (kind === 'num') return F().latin || ('"Arial Rounded MT Bold", ' + SP.family('cjk'));
    return F().jellyFallback || '"Segoe UI", "Verdana", "Arial", sans-serif';
  };
  /* kind: 'latin' 果冻字符 | 'sym' 箭头类符号 | 'cjk' 粗中文 | 'ui' 界面中文 | 'num' 界面数字与拉丁 */
  /* 界面文案用的字体:英文界面一律走圆体拉丁栈;中文界面按 kind('cjk' 粗 | 'ui' 常规) */
  SP.uiFont = function (size, kind) {
    return (KG.i18n && KG.i18n.en()) ? SP.font(size, 'num') : SP.font(size, kind || 'cjk');
  };
  SP.font = function (size, kind) {
    if (rounded === null) rounded = hasFont('Arial Rounded MT Bold');
    if (kind === 'sym') return '800 ' + size + 'px ' + SP.family('sym');
    if (kind === 'cjk') return '800 ' + size + 'px ' + SP.family('cjk');
    if (kind === 'ui') return '700 ' + size + 'px ' + SP.family('cjk');
    if (kind === 'num') return (rounded ? '400 ' : '800 ') + size + 'px ' + SP.family('num');
    return rounded ? ('400 ' + size + 'px ' + (F().jelly || '"Arial Rounded MT Bold"') + ', ' + SP.family('latin'))
      : ('800 ' + size + 'px ' + SP.family('latin'));
  };
  SP.EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  SP.rounded = function () { if (rounded === null) rounded = hasFont('Arial Rounded MT Bold'); return rounded; };

  var SMALL = { '-': 1, '_': 1, '.': 1, ',': 1, '\'': 1, '`': 1 };
  var ARROWISH = { '↵': 1, '⇥': 1, '⌫': 1, '↑': 1, '↓': 1, '←': 1, '→': 1, '⇧': 1 };

  /* 把一个规格排版成若干部件,原点在字形包围盒中心 */
  function layout(spec, S) {
    var parts = [], box = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    mctx.textAlign = 'center'; mctx.textBaseline = 'alphabetic';
    function measure(text, font) {
      mctx.font = font;
      var m = mctx.measureText(text);
      var l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, a = m.actualBoundingBoxAscent, d = m.actualBoundingBoxDescent;
      if (!isFinite(l + r + a + d) || (l + r) <= 0) { l = r = m.width / 2; a = S * 0.36; d = 0; }
      return { l: l, r: r, a: a, d: d, w: l + r, h: a + d };
    }
    function grow(x0, y0, x1, y1) {
      box.x0 = Math.min(box.x0, x0); box.y0 = Math.min(box.y0, y0);
      box.x1 = Math.max(box.x1, x1); box.y1 = Math.max(box.y1, y1);
    }
    function put(text, font, m, cx, cy, k) {
      parts.push({ t: text, f: font, x: cx + (m.l - m.r) / 2, y: cy + (m.a - m.d) / 2, k: k });
      grow(cx - m.w / 2, cy - m.h / 2, cx + m.w / 2, cy + m.h / 2);
    }
    var ch = spec.char;
    if (spec.sub) {
      var subSize = Math.max(24, S * 0.2);
      if (S < 80) subSize = S * 0.26;
      var subFont = SP.font(subSize, /^[\x00-\x7f]+$/.test(spec.sub) ? 'latin' : 'cjk');
      var ms = measure(spec.sub, subFont);
      var gap = S * 0.06, symH, symW;
      var isSpace = spec.id === 'Space';
      var mm = null, symFont = null;
      var barW = Math.min(S * 1.4, S + 30), barT = S * 0.24;      // 空格条限宽,不比其他字符大太多
      if (isSpace) { symH = barT + S * 0.2; symW = barW; }
      else { symFont = SP.font(S * 0.8, 'sym'); mm = measure(ch, symFont); symH = mm.h; symW = mm.w; }
      var total = symH + gap + ms.h;
      var symCy = -total / 2 + symH / 2, subCy = total / 2 - ms.h / 2;
      if (isSpace) {
        var by = symCy + S * 0.10, hx = (barW - barT) / 2;             // 横条中线
        parts.push({ pts: [[-hx, by - S * 0.2], [-hx, by], [hx, by], [hx, by - S * 0.2]], w: barT, k: 1 });
        grow(-symW / 2, symCy - symH / 2, symW / 2, symCy + symH / 2);
      } else {
        put(ch, symFont, mm, 0, symCy, 1);
      }
      put(spec.sub, subFont, ms, 0, subCy, 0.42);
    } else {
      var size = S, kind = 'latin';
      if (spec.cjk) kind = 'cjk';
      else if (/^F\d+$/.test(ch)) size = S * 0.7;
      else if (SMALL[ch]) size = S * 1.6;
      else if (ARROWISH[ch]) { kind = 'sym'; size = S * 0.8; }
      var f = SP.font(size, kind);
      var m1 = measure(ch, f);
      put(ch, f, m1, 0, 0, 1);
    }
    return { parts: parts, box: box };
  }

  function paint(ctx, parts, dx, dy, style, lw, fill) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], k = p.k || 1, oy = dy * (k < 1 ? 0.6 : 1);
      if (p.t !== undefined) {
        ctx.font = p.f;
        if (fill) { ctx.fillStyle = style; ctx.fillText(p.t, p.x + dx, p.y + oy); }
        if (lw > 0) { ctx.strokeStyle = style; ctx.lineWidth = lw * k; ctx.strokeText(p.t, p.x + dx, p.y + oy); }
      } else {
        ctx.strokeStyle = style; ctx.lineWidth = p.w + lw;
        ctx.beginPath();
        for (var j = 0; j < p.pts.length; j++) {
          if (j === 0) ctx.moveTo(p.pts[j][0] + dx, p.pts[j][1] + oy); else ctx.lineTo(p.pts[j][0] + dx, p.pts[j][1] + oy);
        }
        ctx.stroke();
      }
    }
  }

  /* 画一张果冻贴图。返回 {canvas, ox, oy, w, h, scale, S, box, baseR, mask, poly()} —— 坐标单位 lu,原点为字形中心 */
  /* opt(果冻长大的形态):{ acc: 'hat'|'bow'|'flower'|null 小配饰, gold: 金边, face: 眼睛和微笑(只在图鉴里用) } */
  function build(spec, S, scale, opt) {
    opt = opt || {};
    var L = layout(spec, S), b = L.box, col = spec.color, edge = opt.gold ? CFG.GROW.GOLD : '#FFFDF5';
    var pad = S * 0.2, padB = S * 0.28;
    var ox = b.x0 - pad, oy = b.y0 - pad;
    var w = (b.x1 - b.x0) + pad * 2, h = (b.y1 - b.y0) + pad + padB;
    var cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.ceil(w * scale)); cv.height = Math.max(2, Math.ceil(h * scale));
    var ctx = cv.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
    var bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    // 1 厚度层
    paint(ctx, L.parts, 0, S * 0.045, col.dark, S * 0.05, true);
    // 2 表面层
    var g = ctx.createLinearGradient(0, b.y0, 0, b.y1);
    g.addColorStop(0, U.mix(col.main, '#FFFFFF', 0.25));
    g.addColorStop(0.5, col.main);
    g.addColorStop(1, U.mix(col.main, col.dark, 0.5));
    paint(ctx, L.parts, 0, 0, g, S * 0.05, true);
    // 3 高光
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.ellipse(b.x0 + bw * 0.35, b.y0 + bh * 0.22, Math.max(1, bw * 0.38), Math.max(1, bh * 0.16), -20 * DEG, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(b.x0 + bw * 0.24, b.y0 + bh * 0.15, S * 0.035, 0, Math.PI * 2); ctx.fill();
    // 3b 小配饰(形态 3 起):坐在字形顶上,不盖住笔画的主体
    ctx.globalCompositeOperation = 'source-over';
    if (opt.acc) drawAccessory(ctx, cv, opt.acc, S, scale, ox, oy, b, edge);
    // 4 白色外描边(形态 4:金边)
    ctx.globalCompositeOperation = 'destination-over';
    paint(ctx, L.parts, 0, 0, edge, S * 0.14, false);
    paint(ctx, L.parts, 0, S * 0.045, edge, S * 0.14, false);
    // 5 投影
    ctx.shadowColor = 'rgba(10,12,40,0.40)'; ctx.shadowBlur = S * 0.06 * scale;
    paint(ctx, L.parts, 0, S * 0.09, 'rgba(10,12,40,0.40)', S * 0.14, false);
    ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
    ctx.globalCompositeOperation = 'source-over';
    if (opt.face) drawFace(ctx, S, b, col);

    var tex = {
      canvas: cv, body: null, L: L, ox: ox, oy: oy, w: w, h: h, scale: scale, S: S, box: b, color: col,
      baseR: Math.max(Math.sqrt(bw * bw + bh * bh) / 2, S * CFG.CUT.MIN_HIT_K),
      mask: null
    };
    return tex;
  }

  /* 字形在若干列上最靠上的不透明像素(lu);取不到的是 null。整张只读回一次(多次读回会让浏览器把画布转成软件渲染) */
  function inkTops(ctx, cv, scale, ox, oy, xs) {
    var out = xs.map(function () { return null; });
    try {
      var d = ctx.getImageData(0, 0, cv.width, cv.height).data, w = cv.width, h = cv.height;
      xs.forEach(function (x, k) {
        var px = Math.round((x - ox) * scale);
        if (px < 0 || px >= w) return;
        for (var i = 0; i < h; i++) if (d[(i * w + px) * 4 + 3] > 128) { out[k] = oy + i / scale; return; }
      });
    } catch (e) { /* ignore */ }
    return out;
  }
  /* 小配饰:派对帽 / 蝴蝶结 / 小花。放在字形顶部有笔画的地方(右、中、左三处里最高的一处),只压住一点点边 */
  function drawAccessory(ctx, cv, kind, S, scale, ox, oy, b, edge) {
    var bw = b.x1 - b.x0, a = Math.max(9, S * CFG.GROW.ACC_K), best = null, cand = [0.72, 0.5, 0.28], i;
    var tops = inkTops(ctx, cv, scale, ox, oy, cand.map(function (c) { return b.x0 + bw * c; }));
    for (i = 0; i < cand.length; i++) {
      var x = b.x0 + bw * cand[i], y = tops[i];
      if (y !== null && (!best || y < best.y - S * 0.04)) best = { x: x, y: y };
    }
    if (!best) best = { x: b.x0 + bw * 0.7, y: b.y0 };
    var cx = best.x, base = Math.max(best.y + a * 0.22, b.y0 - S * 0.2 + a + S * 0.03), lw = Math.max(1.5, S * 0.028);
    ctx.save();
    ctx.translate(cx, base); ctx.rotate(12 * DEG);
    ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = edge;
    if (kind === 'hat') {
      ctx.beginPath(); ctx.moveTo(-a * 0.42, 0); ctx.lineTo(0, -a * 0.92); ctx.lineTo(a * 0.42, 0); ctx.closePath();
      ctx.stroke(); ctx.fillStyle = '#FF7EC0'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.strokeStyle = '#FFE9A8'; ctx.lineWidth = a * 0.12;
      ctx.beginPath(); ctx.moveTo(-a * 0.5, -a * 0.28); ctx.lineTo(a * 0.5, -a * 0.44); ctx.moveTo(-a * 0.5, -a * 0.6); ctx.lineTo(a * 0.5, -a * 0.76); ctx.stroke(); ctx.restore();
      ctx.beginPath(); ctx.arc(0, -a * 0.92, a * 0.15, 0, Math.PI * 2); ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke(); ctx.fillStyle = '#FFE066'; ctx.fill();
    } else if (kind === 'bow') {
      ctx.translate(0, -a * 0.36);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-a * 0.5, -a * 0.32); ctx.lineTo(-a * 0.5, a * 0.32); ctx.closePath();
      ctx.moveTo(0, 0); ctx.lineTo(a * 0.5, -a * 0.32); ctx.lineTo(a * 0.5, a * 0.32); ctx.closePath();
      ctx.stroke(); ctx.fillStyle = '#FF5C8A'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, a * 0.15, 0, Math.PI * 2); ctx.stroke(); ctx.fillStyle = '#FFB3CB'; ctx.fill();
    } else {
      ctx.translate(0, -a * 0.4);
      ctx.beginPath();
      for (var p = 0; p < 5; p++) { var an = p * Math.PI * 2 / 5 - Math.PI / 2; ctx.moveTo(Math.cos(an) * a * 0.26 + a * 0.2, Math.sin(an) * a * 0.26); ctx.arc(Math.cos(an) * a * 0.26, Math.sin(an) * a * 0.26, a * 0.2, 0, Math.PI * 2); }
      ctx.stroke(); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, a * 0.17, 0, Math.PI * 2); ctx.fillStyle = '#FFC531'; ctx.fill();
    }
    ctx.restore();
  }
  /* 眼睛和微笑(形态 2 起,只在图鉴里):画在字形下方探出来的一张小脸上,不压在笔画上,不影响认字 */
  function drawFace(ctx, S, b, col) {
    var cx = (b.x0 + b.x1) / 2, w = S * 0.4, h = S * 0.22, cy = b.y1 + S * 0.05 + h / 2, e = S * 0.032;
    ctx.save();
    U.rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fillStyle = col.light; ctx.fill();
    ctx.lineWidth = Math.max(1, S * 0.022); ctx.strokeStyle = '#FFFDF5'; ctx.stroke();
    ctx.fillStyle = '#1E2152';
    ctx.beginPath(); ctx.arc(cx - w * 0.22, cy - h * 0.1, e, 0, Math.PI * 2); ctx.arc(cx + w * 0.22, cy - h * 0.1, e, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1E2152'; ctx.lineWidth = Math.max(1, S * 0.022); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy - h * 0.06, w * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();
  }
  SP.ACC = ['hat', 'bow', 'flower'];
  /* 这个字符戴哪一种配饰:按 id 固定 */
  SP.accOf = function (id) {
    var h = 0, s = String(id);
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
    return SP.ACC[h % SP.ACC.length];
  };
  /* 形态 → 贴图选项。局内贴图不画脸(眼睛会和笔画抢视线),只体现配饰和金边;图鉴里(face = true)才画脸 */
  function formOpt(spec, form, face) {
    form = form | 0;
    return { acc: form >= 3 ? SP.accOf(spec.id) : null, gold: form >= 4, face: !!face && form >= 2 };
  }

  /* 果冻"果肉"掩码(只含厚度层与表面层):碎片截面只画在这上面。首次烘焙时才生成 */
  function bodyOf(tex) {
    if (tex.body) return tex.body;
    var c = document.createElement('canvas');
    c.width = tex.canvas.width; c.height = tex.canvas.height;
    var x = c.getContext('2d'), S = tex.S;
    x.setTransform(tex.scale, 0, 0, tex.scale, -tex.ox * tex.scale, -tex.oy * tex.scale);
    x.lineJoin = 'round'; x.lineCap = 'round'; x.textBaseline = 'alphabetic'; x.textAlign = 'center';
    paint(x, tex.L.parts, 0, S * 0.045, '#000', S * 0.05, true);
    paint(x, tex.L.parts, 0, 0, '#000', S * 0.05, true);
    tex.body = c;
    return c;
  }

  function makeMask(tex) {
    var gw = 36, gh = Math.max(8, Math.round(gw * tex.h / tex.w));
    var c = document.createElement('canvas'); c.width = gw; c.height = gh;
    var x = c.getContext('2d');
    var data = null;
    try {
      x.drawImage(tex.canvas, 0, 0, gw, gh);
      var img = x.getImageData(0, 0, gw, gh).data;
      data = new Uint8Array(gw * gh);
      for (var i = 0; i < gw * gh; i++) data[i] = img[i * 4 + 3];
    } catch (e) { data = null; }
    tex.mask = { gw: gw, gh: gh, data: data };
  }
  /* 多边形(贴图局部坐标)里的不透明采样格:返回 {n, cx, cy}(个数与它们的重心)。掩码不可用时 n = 1 */
  SP.coverage = function (tex, poly) {
    if (!tex.mask) makeMask(tex);
    var m = tex.mask;
    if (!m.data) { var c0 = U.polyCentroid(poly); return { n: 1, cx: c0.x, cy: c0.y }; }
    var n = 0, sx = 0, sy = 0, cw = tex.w / m.gw, chh = tex.h / m.gh;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
    for (i = 0; i < poly.length; i++) {
      x0 = Math.min(x0, poly[i].x); x1 = Math.max(x1, poly[i].x);
      y0 = Math.min(y0, poly[i].y); y1 = Math.max(y1, poly[i].y);
    }
    var gx0 = Math.max(0, Math.floor((x0 - tex.ox) / cw)), gx1 = Math.min(m.gw - 1, Math.floor((x1 - tex.ox) / cw));
    var gy0 = Math.max(0, Math.floor((y0 - tex.oy) / chh)), gy1 = Math.min(m.gh - 1, Math.floor((y1 - tex.oy) / chh));
    for (var gy = gy0; gy <= gy1; gy++) {
      for (var gx = gx0; gx <= gx1; gx++) {
        if (m.data[gy * m.gw + gx] <= 48) continue;
        var px = tex.ox + (gx + 0.5) * cw, py = tex.oy + (gy + 0.5) * chh;
        if (U.pointInPoly(poly, px, py)) { n++; sx += px; sy += py; }
      }
    }
    return { n: n, cx: n ? sx / n : 0, cy: n ? sy / n : 0 };
  };

  /* 贴图缓存:LRU,最多 CFG.TEX_CACHE 张。淘汰时把 canvas 置 0 立即释放内存;
   * 仍被场上物体使用的(tex.used 由 game.draw 每帧刷新)不淘汰。 */
  var cache = {}, cacheN = 0;
  function release(tex) {
    tex.canvas.width = 0; tex.canvas.height = 0;
    if (tex.body) { tex.body.width = 0; tex.body.height = 0; tex.body = null; }
    tex.mask = null;
  }
  /* form:果冻长大的形态(0–4)。局内只有"没配饰 / 有配饰 / 配饰加金边"三种贴图,缓存键只分这三档 */
  SP.get = function (spec, S, form) {
    var fo = formOpt(spec, form, false), fk = fo.gold ? 'g4' : (fo.acc ? 'g3' : '');
    var key = spec.id + '|' + S + '|' + spec.color.main + '|' + (spec.sub || '') + '|' + fk, now = U.now();
    var tex = cache[key];
    if (!tex) {
      tex = cache[key] = spec.emoji ? buildEmoji(spec, S, CFG.TEX_SCALE) : build(spec, S, CFG.TEX_SCALE, fo);
      cacheN++;
    }
    tex.used = now;
    if (cacheN > CFG.TEX_CACHE) {            // 超额:从最久没用的开始淘汰(2 秒内用过的视为还在场上,不动)
      var keys = Object.keys(cache).filter(function (k) { return k !== key && now - cache[k].used > 2; });
      keys.sort(function (a, b) { return cache[a].used - cache[b].used; });
      for (var i = 0; i < keys.length && cacheN > CFG.TEX_CACHE; i++) { release(cache[keys[i]]); delete cache[keys[i]]; cacheN--; }
    }
    return tex;
  };
  SP.cacheSize = function () { return cacheN; };
  SP.rectPoly = function (tex) {
    return [
      { x: tex.ox, y: tex.oy, cut: false }, { x: tex.ox + tex.w, y: tex.oy, cut: false },
      { x: tex.ox + tex.w, y: tex.oy + tex.h, cut: false }, { x: tex.ox, y: tex.oy + tex.h, cut: false }
    ];
  };

  /* 给界面用的独立 canvas 元素(每处一份),CSS 尺寸按 lu */
  SP.uiCanvas = function (spec, S, form) {
    var tex = build(spec, S, 2, formOpt(spec, form, true));
    var cv = tex.canvas;
    cv.style.width = tex.w + 'px'; cv.style.height = tex.h + 'px';
    cv.className = 'jelly';
    cv._tex = tex;
    return cv;
  };

  /* 拼一拼的奖励果冻:一个大号 emoji 贴纸(白色外描边)。和字符贴图同一套字段,可以照常切开 */
  function buildEmoji(spec, S, scale) {
    var fs = S * 0.8, half = fs * 0.62, pad = S * 0.12, w = (half + pad) * 2, h = w, ox = -w / 2, oy = -h / 2;
    var font = '400 ' + fs + 'px ' + SP.EMOJI, by = fs * 0.35;
    var cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.ceil(w * scale)); cv.height = Math.max(2, Math.ceil(h * scale));
    var ctx = cv.getContext('2d');
    var sil = document.createElement('canvas'); sil.width = cv.width; sil.height = cv.height;
    var sx = sil.getContext('2d');
    sx.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
    sx.textAlign = 'center'; sx.textBaseline = 'alphabetic'; sx.font = font;
    sx.fillText(spec.char, 0, by);
    sx.globalCompositeOperation = 'source-in'; sx.setTransform(1, 0, 0, 1, 0, 0);
    sx.fillStyle = '#FFFDF5'; sx.fillRect(0, 0, sil.width, sil.height);
    var r = S * 0.055 * scale;
    for (var i = 0; i < 16; i++) ctx.drawImage(sil, Math.cos(i * Math.PI / 8) * r, Math.sin(i * Math.PI / 8) * r);
    ctx.setTransform(scale, 0, 0, scale, -ox * scale, -oy * scale);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = font;
    ctx.fillText(spec.char, 0, by);
    sil.width = 0; sil.height = 0;
    var b = { x0: -half, y0: -half, x1: half, y1: half };
    return {
      canvas: cv, body: null, L: { parts: [{ t: spec.char, f: font, x: 0, y: by, k: 1 }], box: b }, ox: ox, oy: oy, w: w, h: h, scale: scale, S: S, box: b,
      color: spec.color, baseR: Math.max(half * 1.1, S * CFG.CUT.MIN_HIT_K), mask: null
    };
  }

  var scratch = null, sctx = null;
  /* 碎片烘焙:裁出自己的小贴图,并沿刀口画果肉带和反光线(只画在有果冻的像素上) */
  SP.bake = function (tex, poly) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i, n = poly.length;
    for (i = 0; i < n; i++) {
      x0 = Math.min(x0, poly[i].x); x1 = Math.max(x1, poly[i].x);
      y0 = Math.min(y0, poly[i].y); y1 = Math.max(y1, poly[i].y);
    }
    var sc = tex.scale, w = x1 - x0, h = y1 - y0;
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(w * sc)); cv.height = Math.max(1, Math.ceil(h * sc));
    var ctx = cv.getContext('2d');
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    ctx.save();
    ctx.beginPath();
    for (i = 0; i < n; i++) { if (i === 0) ctx.moveTo(poly[i].x, poly[i].y); else ctx.lineTo(poly[i].x, poly[i].y); }
    ctx.closePath(); ctx.clip();
    ctx.drawImage(tex.canvas, tex.ox, tex.oy, tex.w, tex.h);
    // 截面带先画在草稿画布上,用果肉掩码裁掉投影和镂空处,再贴回来
    if (!scratch) { scratch = document.createElement('canvas'); sctx = scratch.getContext('2d'); }
    if (scratch.width < cv.width || scratch.height < cv.height) {
      scratch.width = Math.max(scratch.width, cv.width); scratch.height = Math.max(scratch.height, cv.height);
    }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.clearRect(0, 0, cv.width, cv.height);
    sctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    sctx.lineCap = 'butt';
    var band = 2 * Math.max(0.05 * tex.S, 3);
    for (var pass = 0; pass < 2; pass++) {
      sctx.strokeStyle = pass === 0 ? tex.color.light : 'rgba(255,255,255,0.8)';
      sctx.lineWidth = pass === 0 ? band : 3;
      sctx.beginPath();
      for (i = 0; i < n; i++) {
        if (!poly[i].cut) continue;
        var q = poly[(i + 1) % n];
        sctx.moveTo(poly[i].x, poly[i].y); sctx.lineTo(q.x, q.y);
      }
      sctx.stroke();
    }
    sctx.globalCompositeOperation = 'destination-in';
    sctx.drawImage(bodyOf(tex), tex.ox, tex.oy, tex.w, tex.h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(scratch, 0, 0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    ctx.restore();
    return { canvas: cv, x: x0, y: y0, w: w, h: h };
  };

  /* ---------- 嘭嘭球 ---------- */
  SP.drawBomb = function (ctx, R, t, awake) {
    var C = CFG.C;
    ctx.save();
    ctx.lineCap = 'round';
    // 警示圈
    ctx.save();
    ctx.rotate(t * 40 * DEG);
    ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = C.bombWarn;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.35, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // 刺
    ctx.save();
    ctx.rotate(t * 30 * DEG);
    ctx.strokeStyle = C.bombLine; ctx.lineWidth = R * 0.16;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      ctx.moveTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96);
      ctx.lineTo(Math.cos(a) * R * 1.24, Math.sin(a) * R * 1.24);
    }
    ctx.stroke();
    ctx.restore();
    // 身体
    var g = ctx.createRadialGradient(-0.3 * R, -0.3 * R, R * 0.05, 0, 0, R);
    g.addColorStop(0, C.bombIn); g.addColorStop(1, C.bombOut);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = C.bombLine; ctx.stroke();
    // 脸
    ctx.strokeStyle = C.cream; ctx.fillStyle = C.cream; ctx.lineWidth = R * 0.07;
    if (awake) {
      for (var s = -1; s <= 1; s += 2) {
        ctx.fillStyle = C.cream; ctx.beginPath(); ctx.arc(s * 0.25 * R, -0.1 * R, R * 0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#14173D'; ctx.beginPath(); ctx.arc(s * 0.25 * R, -0.1 * R, R * 0.055, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = C.cream;
    } else {
      ctx.beginPath(); ctx.arc(-0.25 * R, -0.14 * R, R * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(0.25 * R, -0.14 * R, R * 0.13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0.22 * R, R * 0.08, 0, Math.PI * 2); ctx.fill();
    if (!awake) {
      ctx.fillStyle = C.skyText2; ctx.font = SP.font(R * 0.4, 'num'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('z', R * 0.82, -R * 0.86 + Math.sin(t * Math.PI * 2 / 1.6) * 4);
    }
    ctx.restore();
  };

  /* ---------- 嘟嘟 ---------- */
  SP.drawDudu = function (ctx, r, sleepy, t) {
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var g = ctx.createLinearGradient(0, -r, 0, r * 0.7);
    g.addColorStop(0, '#A1EDDB'); g.addColorStop(1, '#2FD6B0');
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.lineTo(r, r * 0.35);
    ctx.arcTo(r, r * 0.7, r * 0.65, r * 0.7, r * 0.35);
    ctx.lineTo(-r * 0.65, r * 0.7);
    ctx.arcTo(-r, r * 0.7, -r, r * 0.35, r * 0.35);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = r * 0.08; ctx.strokeStyle = '#FFFDF5'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-0.4 * r, -0.5 * r, 0.28 * r, 0.14 * r, -25 * DEG, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,126,192,0.5)';
    ctx.beginPath(); ctx.arc(-0.55 * r, 0.12 * r, 0.13 * r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.55 * r, 0.12 * r, 0.13 * r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1E2152'; ctx.fillStyle = '#1E2152'; ctx.lineWidth = 0.06 * r;
    if (sleepy) {
      ctx.beginPath(); ctx.arc(-0.32 * r, -0.14 * r, 0.11 * r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(0.32 * r, -0.14 * r, 0.11 * r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.2 * r, 0.07 * r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5C6090'; ctx.font = SP.font(r * 0.4, 'num'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('z', r * 0.85, -r * 0.95 + Math.sin(t * Math.PI * 2 / 1.6) * 4);
    } else {
      var blink = ((t % 4.1) < 0.12) ? 0.1 : 1;
      for (var s = -1; s <= 1; s += 2) {
        ctx.fillStyle = '#1E2152';
        ctx.beginPath(); ctx.ellipse(s * 0.32 * r, -0.1 * r, 0.1 * r, 0.1 * r * blink, 0, 0, Math.PI * 2); ctx.fill();
        if (blink === 1) {
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath(); ctx.arc(s * 0.32 * r + 0.035 * r, -0.135 * r, 0.035 * r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.beginPath(); ctx.arc(0, 0.12 * r, 0.2 * r, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    }
    ctx.restore();
  };
})();
