/* util.js —— 数学、缓动、颜色、凸多边形几何(切分、求交)。无状态。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U = {};

  U.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.rand = function (a, b) { return a + Math.random() * (b - a); };
  U.sign = function () { return Math.random() < 0.5 ? -1 : 1; };
  U.pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  U.now = function () { return (window.performance && performance.now ? performance.now() : Date.now()) / 1000; };
  U.rng = function (seed) {           // mulberry32,固定种子
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.ease = {
    linear: function (t) { return t; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    inQuad: function (t) { return t * t; },
    inOutSine: function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; },
    outBack: function (t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  };

  /* ---------- 颜色 ---------- */
  U.hex2rgb = function (hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  U.mix = function (a, b, t) {
    var A = U.hex2rgb(a), B = U.hex2rgb(b), out = '#';
    for (var i = 0; i < 3; i++) {
      var v = Math.round(A[i] + (B[i] - A[i]) * t);
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  };
  U.rgba = function (hex, a) {
    var c = U.hex2rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  };

  /* ---------- 绘图小工具 ---------- */
  U.rr = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  };
  U.star4 = function (ctx, x, y, R, r, rot) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = rot + i * Math.PI / 4, rad = (i % 2 === 0) ? R : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  /* ---------- 多边形(顶点 {x,y,cut};cut 表示"从该顶点到下一顶点的边是刀口") ---------- */
  U.polyArea = function (p) {
    var s = 0;
    for (var i = 0, n = p.length; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n];
      s += a.x * b.y - b.x * a.y;
    }
    return Math.abs(s) / 2;
  };
  U.polyCentroid = function (p) {
    var s = 0, cx = 0, cy = 0, n = p.length;
    for (var i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n];
      var cr = a.x * b.y - b.x * a.y;
      s += cr; cx += (a.x + b.x) * cr; cy += (a.y + b.y) * cr;
    }
    if (Math.abs(s) < 1e-9) {
      var mx = 0, my = 0;
      for (var j = 0; j < n; j++) { mx += p[j].x; my += p[j].y; }
      return { x: mx / n, y: my / n };
    }
    return { x: cx / (3 * s), y: cy / (3 * s) };
  };
  U.pointInPoly = function (p, x, y) {
    var inside = false;
    for (var i = 0, n = p.length, j = n - 1; i < n; j = i++) {
      var a = p[i], b = p[j];
      if (((a.y > y) !== (b.y > y)) && (x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
    }
    return inside;
  };
  /* 用过点 (px,py)、法向 (nx,ny) 的直线把凸多边形分成两块。返回 {a, b, i0, i1};a 在法向正侧。 */
  U.splitPoly = function (p, px, py, nx, ny) {
    var A = [], B = [], hits = [], n = p.length, i;
    var s = new Array(n);
    for (i = 0; i < n; i++) s[i] = (p[i].x - px) * nx + (p[i].y - py) * ny;
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n, v = p[i], w = p[j], si = s[i], sj = s[j];
      if (si >= 0) A.push({ x: v.x, y: v.y, cut: v.cut }); else B.push({ x: v.x, y: v.y, cut: v.cut });
      if ((si >= 0) !== (sj >= 0)) {
        var t = si / (si - sj);
        var ix = v.x + (w.x - v.x) * t, iy = v.y + (w.y - v.y) * t;
        hits.push({ x: ix, y: iy });
        if (si >= 0) {            // 离开 A:A 从交点起沿刀口走;B 从交点起沿原边走
          A.push({ x: ix, y: iy, cut: true });
          B.push({ x: ix, y: iy, cut: v.cut });
        } else {
          B.push({ x: ix, y: iy, cut: true });
          A.push({ x: ix, y: iy, cut: v.cut });
        }
      }
    }
    if (A.length < 3 || B.length < 3 || hits.length < 2) return null;
    return { a: A, b: B, i0: hits[0], i1: hits[1] };
  };

  function distPtSeg(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    var qx = ax + dx * t - px, qy = ay + dy * t - py;
    return Math.sqrt(qx * qx + qy * qy);
  }
  U.distPtSeg = distPtSeg;
  function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
    var d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    var d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
    var d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
    var d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  }
  /* 线段到凸多边形的最短距离(相交或在内部为 0) */
  U.segPolyDist = function (p, ax, ay, bx, by) {
    if (U.pointInPoly(p, ax, ay) || U.pointInPoly(p, bx, by)) return 0;
    var best = Infinity;
    for (var i = 0, n = p.length; i < n; i++) {
      var c = p[i], d = p[(i + 1) % n];
      if (segCross(ax, ay, bx, by, c.x, c.y, d.x, d.y)) return 0;
      var m = Math.min(distPtSeg(ax, ay, c.x, c.y, d.x, d.y), distPtSeg(bx, by, c.x, c.y, d.x, d.y),
        distPtSeg(c.x, c.y, ax, ay, bx, by), distPtSeg(d.x, d.y, ax, ay, bx, by));
      if (m < best) best = m;
    }
    return best;
  };
  U.segHitsCircle = function (ax, ay, bx, by, cx, cy, r) {
    return distPtSeg(cx, cy, ax, ay, bx, by) <= r;
  };
})();
