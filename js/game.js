/* game.js —— 玩法引擎:抛出与物理、真实切分(凸多边形 + 共享贴图)、碎片/粉末、计分、连击、暴击、
 * 遗漏与爱心、嘭嘭球、自动抛出、道具(礼物泡泡)、一局的开始与结束、找一找、空闲引导。全部在 lu 空间里计算。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, SP = KG.sprites, I = KG.items, fx = KG.fx, kb = KG.kb;
  var DEG = Math.PI / 180;

  /* 声音包装:任何音频异常都不得中断游戏 */
  var snd = KG.snd = {
    sfx: function (name, opts) { try { return KG.audio && KG.audio.sfx(name, opts); } catch (e) { return false; } },
    say: function (text, opts) { try { return KG.audio && KG.audio.speak(text, opts); } catch (e) { return false; } },
    hush: function () { try { if (KG.audio) KG.audio.cancelSpeech(); } catch (e) { /* ignore */ } }
  };
  function pan(x) { return U.clamp((x - 640) / 640, -1, 1) * 0.6; }

  var uid = 0;
  var G = KG.game = {
    mode: null, diff: 'baby', D: CFG.DIFF.baby, objs: [], segs: [],
    t: 0, score: 0, hearts: 0, combo: 0, comboT: 0, maxCombo: 0, sliced: 0, misses: 0, grace: 0,
    ending: null, find: null, running: false, knifeSpeed: 0
  };

  G.start = function (mode) {
    var d = KG.store.data;
    G.mode = mode;
    KG.store.noteMode(mode);                                  // 年龄档的推断值跟着上次玩的模式走(家长设过就用设的)
    G.age = KG.store.age(); G.A = CFG.AGE[G.age] || CFG.AGE[CFG.AGE.DEFAULT];
    if (mode === 'find') {
      G.diff = d.lastDiff === 'baby' ? 'baby' : 'easy';
      var base = CFG.DIFF[G.diff], D = {};
      Object.keys(base).forEach(function (k) { D[k] = base[k]; });
      D.MAX_CHARS = CFG.FIND.MAX_CHARS; D.COMBO_WINDOW = CFG.FIND.COMBO_WINDOW;
      D.HEARTS = 0; D.MISS = false; D.BOMB_P = 0; D.MAX_BOMBS = 0; D.AUTO = null; D.ROUND_TIME = 0; D.IDLE_GUIDE = true;
      G.D = D;
    } else if (mode === 'spell') {           // 拼一拼:物理同找一找(2–3 岁档用宝宝档);无心、无球、不限时
      G.diff = G.age === '2-3' ? 'baby' : 'easy';
      var baseS = CFG.DIFF[G.diff], DS = {};
      Object.keys(baseS).forEach(function (k) { DS[k] = baseS[k]; });
      DS.MAX_CHARS = CFG.SPELL.MAX_CHARS; DS.COMBO_WINDOW = CFG.SPELL.COMBO_WINDOW;
      DS.HEARTS = 0; DS.MISS = false; DS.BOMB_P = 0; DS.MAX_BOMBS = 0; DS.AUTO = null; DS.ROUND_TIME = 0; DS.IDLE_GUIDE = true;
      G.D = DS;
    } else if (mode === 'auto') {            // 自动抛:所有人从 1 级开始,物理由速度等级决定;无心、无球、不计遗漏、180 秒
      G.diff = 'auto';
      G.D = autoD(1);
    } else {
      G.diff = mode; G.D = CFG.DIFF[mode];
      d.lastDiff = mode;
      if (mode === 'baby' && G.A.BABY_MAX_CHARS) {            // 2–3 岁档:宝宝模式同屏整字符更少
        var Db = {};
        Object.keys(G.D).forEach(function (k) { Db[k] = G.D[k]; });
        Db.MAX_CHARS = G.A.BABY_MAX_CHARS; G.D = Db;
      }
    }
    d.lastMode = mode; KG.store.save();
    G.objs = []; G.segs = [];
    G.t = 0; G.score = 0; G.hearts = G.D.HEARTS; G.combo = 0; G.comboT = 0; G.maxCombo = 0; G.tone = 0;
    G.sliced = 0; G.misses = 0; G.grace = 0; G.ending = null;
    G.lastThrow = -9; G.keyLast = {}; G.lastHadBomb = false;
    G.seen = {}; G.seenList = []; G.newItems = []; G.grown = []; G.shinyCut = 0;
    G.cutLog = []; G.lastCrit = -9; G.multiUntil = -9;
    G.sweepT = 0; G.lastSweep = -9; G.wordSaid = {}; G.lastWordSay = -99; G.cleans = 0; G.fxLog = [];
    G.autoT = G.D.AUTO ? G.D.AUTO.START : 0;
    G.autoM = mode === 'auto' ? { t: CFG.AUTO_MODE.FIRST, phase: 'single', left: autoSingles(false), n: 0, i: 0, prev: null, dir: 0, log: [] } : null;   // 自动抛模式:波次计时
    G.lv = mode === 'auto' ? { score: 1, ease: 0, eff: 1, top: 1, missRun: 0, hitRun: 0, sprint: false, log: [] } : null;                     // 自动抛模式:速度等级
    G.babyAuto = mode === 'baby' ? { idle: 0, next: 0, on: false } : null;  // 宝宝档空闲自动抛
    G.autoRecent = []; G.autoCount = 0; G.autoLog = [];
    G.idle = { t: 0, n: 0, until: -1, code: null };
    G.timeUpDone = false;
    pwReset(); evtReset();
    G.running = true;
    fx.reset(); kb.clear();
    fx.comboY = (mode === 'find' || mode === 'spell') ? 215 : (mode === 'auto' ? CFG.AUTO_MODE.COMBO_Y : 150);
    G.find = null; G.spell = null;
    if (mode === 'find') initFind();
    if (mode === 'spell') initSpell();
  };

  G.hideScore = function () { return G.mode === 'baby'; };
  G.counts = function () {
    var c = { chars: 0, frags: 0, bombs: 0, free: 0 };      // free:果冻雨的安全字符,不占同屏名额
    for (var i = 0; i < G.objs.length; i++) {
      var q = G.objs[i], t = q.type;
      if (q.dead) continue;
      if (t === 'char') { if (q.free) c.free++; else if (!q.safe) c.chars++; } else if (t === 'fragment') { if (q.dying === undefined) c.frags++; } else c.bombs++;
    }
    return c;
  };

  /* ================= 抛出 ================= */
  function flight(x0, y0, D, S, xEndFn, fitMin) {
    var g = D.GRAVITY;
    var yApex = U.rand(D.APEX_Y[0], D.APEX_Y[1]);
    if (fitMin !== undefined && yApex < fitMin) yApex = fitMin;               // 自动抛:按贴图实际高度下压最高点,不出上沿
    if (yApex > y0 - 60) yApex = y0 - 60;
    var yExit = CFG.H + S / 2;
    if (D.AIR) {                             // 自动抛:总滞空固定,按这次的发射点和最高点反算重力(各行键一致)
      var q = Math.sqrt(2 * (y0 - yApex)) + Math.sqrt(2 * (yExit - yApex));
      g = q * q / (D.AIR * D.AIR);
    }
    if (D.MIN_AIR) {                         // 发射点偏高时把最高点抬高,保证总滞空
      while (yApex > D.APEX_Y[0] && Math.sqrt(2 * (y0 - yApex) / g) + Math.sqrt(2 * (yExit - yApex) / g) < D.MIN_AIR) yApex -= 4;
      if (yApex < D.APEX_Y[0]) yApex = D.APEX_Y[0];
    }
    var vy0 = -Math.sqrt(2 * g * (y0 - yApex));
    var tUp = -vy0 / g;
    var tDown = Math.sqrt(2 * (yExit - yApex) / g);
    var xEnd = xEndFn();
    return { vx: (xEnd - x0) / (tUp + tDown), vy: vy0, g: g, yExit: yExit, yApex: yApex, tUp: tUp, tDown: tDown };
  }

  function launch(spec, D, opt) {
    opt = opt || {};
    var S = D.CHAR_SIZE;
    if (pwOn('big')) S = Math.round(S * CFG.POWER.ITEMS.big.k);                // 变大大:新抛出的整字符放大(发射边距按放大后的贴图算)
    var tex = SP.get(spec, S, I.form(spec.id));          // 果冻长大:贴图带上当前形态(配饰、金边)
    if (opt.auto) kb.showFor(spec.code, spec.shift);       // 紧凑键盘:自动抛出的先翻到它所在的那一页
    var place = kb.place(spec);                                              // 发射点和键位:紧凑键盘下另算
    var x0 = place.launch.x, y0 = place.launch.y;
    var M = Math.max(S / 2 + 40, Math.max(-tex.ox, tex.ox + tex.w) + 6);      // 宽字形按贴图实际半宽留边
    var xs = U.clamp(x0, M, CFG.W - M);                                        // 贴边的键:起飞后很快滑回舞台内
    var f = flight(xs, y0, D, S, function () { return U.clamp(xs + U.rand(-D.SPREAD_X, D.SPREAD_X), M, CFG.W - M); },
      D.APEX_FIT ? Math.max(-tex.oy, tex.oy + tex.h) * 1.06 + D.APEX_FIT : undefined);
    var poly = SP.rectPoly(tex), id = ++uid;
    var o = {
      id: id, type: 'char', spec: spec, tex: tex, S: S, x: x0, y: y0, vx: f.vx, vy: f.vy, g: f.g, yExit: f.yExit,
      ang: 0, av: 0, swingA: D.SWING * DEG, swingPh: U.rand(0, Math.PI * 2),
      poly: poly, cx: 0, cy: 0, area: U.polyArea(poly), R: Math.max(tex.w, tex.h) * 0.75,
      hitR: tex.baseR * D.HIT_SCALE, guard: 0, age: 0, root: { id: id, cuts: 0 }, alpha: 1, safe: false, free: !!opt.free,
      wobT: 0, wobAmp: 0.04, wobTau: 0.6, minPiece: D.MIN_PIECE, cutPop: D.CUT_POP, guardTime: D.PIECE_GUARD,
      findTarget: !!opt.findTarget, findIdx: (opt.findTarget && G.find) ? G.find.idx : -1, bake: null, xFix: xs - x0,
      spellTarget: !!opt.spellTarget
    };
    // 闪亮果冻:手动和自动抛出都有小概率(找一找、拼一拼不出)
    if (G.mode !== 'find' && G.mode !== 'spell' && (G.shinyNext || Math.random() < CFG.SHINY.P)) { o.shiny = true; o.dustT = 0; G.shinyNext = false; }
    o.d = Math.sqrt(o.area);
    G.objs.push(o);
    G.lastThrow = G.t; G.keyLast[spec.code] = G.t;
    if (KG.debug) {
      try { console.log('[throw] ' + spec.char + ' vy0=' + f.vy.toFixed(1) + ' tUp=' + f.tUp.toFixed(2) + ' tDown=' + f.tDown.toFixed(2) + ' total=' + (f.tUp + f.tDown).toFixed(2) + ' yApex=' + f.yApex.toFixed(0)); } catch (e) { /* ignore */ }
    }
    // 表现
    snd.sfx('launch', { pan: pan(x0) });
    if (place.rect) fx.sparks(x0, place.rect.y, spec.color); else kb.spot(x0, y0, spec.color.main);
    var sp = I.speech(spec);
    var so = { lang: sp.lang, priority: 'char' };
    if (opt.auto && G.D.AUTO && G.D.AUTO.SPEAK_IDLE_ONLY) so.onlyIfIdle = true;
    if (!opt.quiet) snd.say(sp.text, so);
    fx.subtitle(I.caption(spec), spec.color.main);
    if ((opt.auto || opt.free) && place.rect) {
      kb.flash(spec.code, 'auto', opt.flash || 0.3);
      if (spec.shift && !kb.compact) kb.flash('ShiftLeft', 'auto', opt.flash || 0.3);       // 上档符号:同时点亮 Shift
    }
    if (!opt.free) maybeBomb(x0, D);
    return o;
  }

  function maybeBomb(charX, D) {
    var spawned = false;
    if (D.BOMB_P > 0 && G.t >= CFG.BOMB_SAFE_TIME && G.counts().bombs < D.MAX_BOMBS &&
      !(D.BOMB_NO_REPEAT && G.lastHadBomb) && Math.random() < D.BOMB_P) {
      var a = charX - CFG.BOMB_OFFSET, b = charX + CFG.BOMB_OFFSET;
      var okA = a >= 100 && a <= 1180, okB = b >= 100 && b <= 1180, x;
      if (okA && okB) x = Math.abs(a - 640) < Math.abs(b - 640) ? a : b;
      else x = okA ? a : (okB ? b : U.clamp(b, 100, 1180));
      var dir = x >= charX ? 1 : -1, R = D.BOMB_SIZE / 2;
      var f = flight(x, CFG.KB_TOP, D, D.BOMB_SIZE, function () {
        return U.clamp(x + dir * U.rand(CFG.BOMB_SPREAD[0], CFG.BOMB_SPREAD[1]), R, CFG.W - R);
      });
      G.objs.push({
        id: ++uid, type: 'bomb', x: x, y: CFG.KB_TOP, vx: f.vx, vy: f.vy, g: f.g, yExit: CFG.H + D.BOMB_SIZE,
        R: R, hitR: D.BOMB_SIZE * CFG.BOMB_HIT, age: 0, guard: 0, alpha: 1, burst: -1
      });
      spawned = true;
    }
    G.lastHadBomb = spawned;
  }

  /* 返回 'thrown' | 'rejected' */
  function tryThrow(spec, D, opt) {
    var c = G.counts();
    if (c.chars >= G.D.MAX_CHARS || G.t - G.lastThrow < D.THROW_GAP ||
      G.t - (G.keyLast[spec.code] === undefined ? -9 : G.keyLast[spec.code]) < CFG.KEY_COOLDOWN) {
      snd.sfx('wrong');
      return 'rejected';
    }
    var o = launch(spec, D, opt);
    evtOnThrow(o, spec);
    return 'thrown';
  }

  /* 输入层调用:按下了一个可抛出的键。返回 'thrown' | 'rejected' | 'wrong' | 'ignored' */
  G.press = function (key, shift) {
    if (!G.running || G.ending) return 'ignored';
    var spec = I.spec(key, shift);
    if (!spec || !spec.launch) return 'ignored';
    if (G.mode === 'find') return findPress(spec);
    if (G.mode === 'spell') return spellPress(spec);
    return tryThrow(spec, G.D);
  };
  G.noteKey = function () {
    if (G.idle) { G.idle.t = 0; G.idle.n = 0; G.idle.until = -1; }
    if (G.babyAuto) { G.babyAuto.idle = 0; G.babyAuto.on = false; }          // 一按键:空闲清零,自动抛停下
  };

  /* ================= 切割 ================= */
  G.addSegment = function (x0, y0, x1, y1, speed, dx, dy) {
    if (G.segs.length < 64) G.segs.push({ x0: x0, y0: y0, x1: x1, y1: y1, speed: speed, dx: dx, dy: dy });
  };

  function centroidAndRadius(o) {
    var c = U.polyCentroid(o.poly), r = 0;
    for (var i = 0; i < o.poly.length; i++) {
      var dx = o.poly[i].x - c.x, dy = o.poly[i].y - c.y;
      r = Math.max(r, Math.sqrt(dx * dx + dy * dy));
    }
    o.cx = c.x; o.cy = c.y; o.R = r;
  }

  function processSegments() {
    var segs = G.segs;
    G.segs = [];
    pwHit(segs);                             // 礼物泡泡:划过即戳破(不看刀速)
    if (G.ending && G.ending.kind !== 'time' && G.ending.kind !== 'find') return;
    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      if (seg.speed < CFG.CUT.MIN_SPEED) continue;
      var n = G.objs.length;                 // 本段新生成的碎片不参与(且有保护期)
      for (var i = 0; i < n; i++) {
        var o = G.objs[i];
        if (o.dead || o.guard > 0 || o.safe || o.dying !== undefined) continue;
        if (o.type === 'bomb') {
          if (o.burst < 0 && U.segHitsCircle(seg.x0, seg.y0, seg.x1, seg.y1, o.x, o.y, o.hitR)) explode(o);
          if (G.ending && G.ending.kind === 'bomb') return;
        } else if (o.type === 'char') {
          if (U.segHitsCircle(seg.x0, seg.y0, seg.x1, seg.y1, o.x, o.y, o.hitR)) cut(o, seg);
        } else {
          if (U.distPtSeg(o.x, o.y, seg.x0, seg.y0, seg.x1, seg.y1) > o.R + CFG.CUT.TOL) continue;
          var ca = Math.cos(-o.ang), sa = Math.sin(-o.ang);
          var ax = (seg.x0 - o.x) * ca - (seg.y0 - o.y) * sa + o.cx, ay = (seg.x0 - o.x) * sa + (seg.y0 - o.y) * ca + o.cy;
          var bx = (seg.x1 - o.x) * ca - (seg.y1 - o.y) * sa + o.cx, by = (seg.x1 - o.x) * sa + (seg.y1 - o.y) * ca + o.cy;
          if (U.segPolyDist(o.poly, ax, ay, bx, by) <= CFG.CUT.TOL) cut(o, seg);
        }
      }
    }
  }

  function cut(o, seg) {
    var whole = o.type === 'char', col = o.spec.color;
    var dx = seg.x1 - seg.x0, dy = seg.y1 - seg.y0, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) { dx = seg.dx; dy = seg.dy; len = Math.sqrt(dx * dx + dy * dy); }
    if (len < 1e-6) { dx = 1; dy = 0; len = 1; }
    dx /= len; dy /= len;
    // 小碎片:化成糖粉
    if (!whole && o.d < o.minPiece) {
      o.dying = 0;
      fx.powder(o.x, o.y, col, true);
      snd.sfx('powder', { pan: pan(o.x) });
      award(o, false, seg.speed, o.x, o.y, true);
      checkClean(o);
      return;
    }
    var ca = Math.cos(-o.ang), sa = Math.sin(-o.ang);
    var px = (seg.x0 - o.x) * ca - (seg.y0 - o.y) * sa + o.cx, py = (seg.x0 - o.x) * sa + (seg.y0 - o.y) * ca + o.cy;
    var ldx = dx * ca - dy * sa, ldy = dx * sa + dy * ca;
    var nx = -ldy, ny = ldx;
    var res = U.splitPoly(o.poly, px, py, nx, ny), covA = null, covB = null;
    if (res) { covA = SP.coverage(o.tex, res.a); covB = SP.coverage(o.tex, res.b); }
    if (!res || Math.min(U.polyArea(res.a), U.polyArea(res.b)) < CFG.CUT.MIN_RATIO * o.area || covA.n === 0 || covB.n === 0) {
      // 没穿过、太偏、或有一块是全透明的边角:改为过"看得见的部分"的重心切,保证两块都有果冻
      var all = SP.coverage(o.tex, o.poly);
      var qx = all.n > 0 ? all.cx : o.cx, qy = all.n > 0 ? all.cy : o.cy;
      var res2 = U.splitPoly(o.poly, qx, qy, nx, ny) || U.splitPoly(o.poly, o.cx, o.cy, nx, ny);
      if (res2) { res = res2; covA = SP.coverage(o.tex, res.a); covB = SP.coverage(o.tex, res.b); }
    }
    if (!res) return;
    var covs = [covA, covB];
    o.dead = true;
    var cb = Math.cos(o.ang), sb = Math.sin(o.ang);
    function toWorld(lx, ly) {
      var qx = lx - o.cx, qy = ly - o.cy;
      return { x: o.x + qx * cb - qy * sb, y: o.y + qx * sb + qy * cb };
    }
    var w0 = toWorld(res.i0.x, res.i0.y), w1 = toWorld(res.i1.x, res.i1.y);
    var mx = (w0.x + w1.x) / 2, my = (w0.y + w1.y) / 2;
    var wnx = -dy, wny = dx;                       // 世界坐标里的刀口法向(a 块所在一侧)
    var along = Math.min(seg.speed * CFG.CUT.ALONG_K, CFG.CUT.ALONG_MAX);
    var spinSign = U.sign(), red = KG.reduced();
    var parts = [res.a, res.b], kids = [];
    for (var k = 0; k < 2; k++) {
      var poly = parts[k], side = k === 0 ? 1 : -1;
      var area = U.polyArea(poly);
      var child = {
        id: ++uid, type: 'fragment', spec: o.spec, tex: o.tex, S: o.S, poly: poly, area: area, d: Math.sqrt(area),
        g: o.g, ang: o.ang, guard: o.guardTime, guardTime: o.guardTime, age: 0, root: o.root, alpha: o.alpha, safe: false,
        wobT: 0, wobAmp: red ? 0 : 0.06, wobTau: 0.4, minPiece: o.minPiece, bake: null
      };
      centroidAndRadius(child);
      var wp = toWorld(child.cx, child.cy);
      child.x = wp.x; child.y = wp.y;
      if (area < CFG.CUT.TINY_AREA) { fx.powder(wp.x, wp.y, col, false); continue; }
      if (covs[k].n === 0) continue;                     // 仍然全透明的边角料(极少),直接丢弃
      if (covs[k].n <= CFG.CUT.CRUMB_N) { fx.powder(wp.x, wp.y, col, false); continue; }   // 几乎看不见的碎屑:直接化粉(否则切不动、也挡住"吃干净了")
      var sep = U.rand(CFG.CUT.SEP[0], CFG.CUT.SEP[1]);
      child.vx = o.vx + wnx * side * sep + dx * along;
      child.vy = o.vy + wny * side * sep + dy * along - (whole ? o.cutPop : 0);
      child.av = (whole ? 0 : o.av) + side * spinSign * U.rand(CFG.CUT.SPIN[0], CFG.CUT.SPIN[1]);
      if (child.d >= CFG.PIECES.BAKE_MIN_D) {
        try { child.bake = SP.bake(o.tex, poly); } catch (e) { child.bake = null; }
      }
      G.objs.push(child); kids.push(child);
    }
    if (whole && o.spellTarget) spellCut(o, kids, mx, my);      // 拼一拼:切开的一半飞进盘子
    // 表现
    fx.flash(w0.x, w0.y, w1.x, w1.y, col);
    var shiny = whole && o.shiny, special = whole && cutSpecial(o.spec, mx, my);      // 专属切开效果(数字、方向键、空格、回车)
    if (!special) fx.juice(mx, my, wnx, wny, Math.round((whole ? 14 : (o.d > 60 ? 10 : (o.d >= 24 ? 6 : 3))) * (shiny ? CFG.SHINY.JUICE_K : 1)), col);
    if (whole && !red) fx.stars(mx, my, 3, '#FFF3B0', 80, 200, 8, 8, 0.5, 0.5, 0.4, 180);
    if (shiny) {                                 // 闪亮果冻:金星 + 高八度钟琴(加分在 award 里)
      fx.stars(mx, my, fx.n(CFG.SHINY.GOLD_STARS, 5), CFG.SHINY.COLOR, 160, 380, 8, 13, 0.6, 0.95, 0.5, 240);
      snd.sfx('shiny', { pan: pan(mx) });
      G.shinyCut++; pwNote(G.fxLog, { t: G.t, ev: 'shiny', id: o.spec.id });
    }
    award(o, whole, seg.speed, mx, my, false);
    checkClean(o, mx, my);                       // 两块都是碎屑、直接化粉的情况
  }

  /* 专属切开效果(整字符第一刀)。返回 true 表示它已经代替了普通的果汁 */
  function cutSpecial(spec, x, y) {
    var K = CFG.SPECIAL, col = spec.color, id = spec.id;
    if (spec.kind === 'digit' && !spec.shift && /^[0-9]$/.test(id)) {           // 数字 N:额外 N 颗大四角星(0:一个空心圈)。数量有含义,减弱动效时也保留
      var n = Number(id);
      if (n === 0) fx.ring(x, y, K.ZERO_RING.R, K.ZERO_RING.DUR, col.light, 9, 0.95);
      else fx.stars(x, y, n, [col.light, '#FFF3B0'], K.DIGIT_STAR_V[0], K.DIGIT_STAR_V[1], K.DIGIT_STAR_R[0], K.DIGIT_STAR_R[1], K.DIGIT_LIFE[0], K.DIGIT_LIFE[1], 0.3, 200, true);
      pwNote(G.fxLog, { t: G.t, ev: 'special', id: id, kind: 'digit', n: n });
      return false;
    }
    var ARROW = { ArrowUp: -90, ArrowDown: 90, ArrowLeft: 180, ArrowRight: 0 };
    if (ARROW[id] !== undefined) {                                             // 方向键:果汁朝箭头方向 ±30°
      fx.juiceDir(x, y, ARROW[id] * DEG, K.ARROW.SPREAD, K.ARROW.N, col, K.ARROW.V[0], K.ARROW.V[1]);
      pwNote(G.fxLog, { t: G.t, ev: 'special', id: id, kind: 'arrow', ang: ARROW[id] });
      return true;
    }
    if (id === 'Space') {                                                      // 空格:沿水平向两边喷一条宽带
      fx.juiceDir(x, y, 0, K.SPACE.SPREAD, K.SPACE.N / 2, col, K.SPACE.V[0], K.SPACE.V[1]);
      fx.juiceDir(x, y, Math.PI, K.SPACE.SPREAD, K.SPACE.N / 2, col, K.SPACE.V[0], K.SPACE.V[1]);
      pwNote(G.fxLog, { t: G.t, ev: 'special', id: id, kind: 'space' });
      return true;
    }
    if (id === 'Enter') {                                                      // 回车:一圈小波纹向下沉再弹起
      fx.ripple(x, y, K.ENTER.R, K.ENTER.DIP, K.ENTER.DUR, col.light, K.ENTER.FLAT);
      pwNote(G.fxLog, { t: G.t, ev: 'special', id: id, kind: 'enter' });
    }
    return false;
  }

  /* "吃干净了":同一个字符的最后一块碎片化成糖粉,且没有任何碎片掉出屏幕(root.lost) */
  function checkClean(o, x, y) {
    var root = o.root, objs = G.objs, i, q;
    if (!root || root.lost || root.clean || G.ending) return;
    for (i = 0; i < objs.length; i++) {
      q = objs[i];
      if (q.root === root && !q.dead && q.dying === undefined) return;       // 还有没化粉的
    }
    root.clean = true; G.cleans++;
    if (x === undefined) { x = o.x; y = o.y; }
    fx.clean(x, y, o.spec);
    snd.sfx('clean', { pan: pan(x) });
    var K = CFG.JUICE.CLEAN, n = K.BONUS * (pwOn('double') ? CFG.POWER.ITEMS.double.k : 1);
    if (n > 0) { G.score += n; if (!G.hideScore()) fx.score(x, y - 34, n, o.spec.color); }
    pwNote(G.fxLog, { t: G.t, ev: 'clean', id: o.spec.id, pts: n });
  }

  function comboMult(n) {
    var T = CFG.SCORE.COMBO_MULT;
    for (var i = 0; i < T.length; i++) if (n >= T[i][0]) return T[i][1];
    return 1;
  }

  /* 一刀的计分、连击、暴击、图鉴、联想词 */
  function award(o, whole, speed, mx, my, powder) {
    var S = CFG.SCORE, J = CFG.JUICE, root = o.root, now = G.t, spec = o.spec;
    var n = ++root.cuts;
    // 连击:每个字符最多贡献 COMBO_ROOT_MAX 次;超出的刀只续计时。音阶按刀数走(G.tone),和连击数解耦
    var up = (root.comboN || 0) < S.COMBO_ROOT_MAX;
    if (up) { root.comboN = (root.comboN || 0) + 1; G.combo++; }
    G.comboT = G.D.COMBO_WINDOW; G.tone++;
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    // 暴击判定
    var log = G.cutLog, win = CFG.CRIT.MULTI_WINDOW;
    while (log.length && now - log[0].t > win) log.shift();
    var roots = {}, distinct = 0, prior = 0, i;
    for (i = 0; i < log.length; i++) { if (!roots[log[i].root]) { roots[log[i].root] = 1; distinct++; } prior += log[i].pts; }
    var isNewRoot = !roots[root.id];
    if (isNewRoot) distinct++;
    var cool = now - G.lastCrit >= CFG.CRIT.COOLDOWN;
    var crit = false, showFx = false, bonus = 0;
    if (whole && speed >= G.D.CRIT_SPEED && cool) { crit = true; showFx = true; }
    if (isNewRoot && distinct >= CFG.CRIT.MULTI_ROOTS) {
      if (now <= G.multiUntil) crit = true;                       // 同一窗口内第 4、5 个:翻倍但不再播特效
      else if (cool) { crit = true; showFx = true; bonus = prior; G.multiUntil = now + win; }
    }
    if (showFx) G.lastCrit = now;
    var pts, dbl = pwOn('double') ? CFG.POWER.ITEMS.double.k : 1;            // 双倍星:与连击、暴击倍率相乘;保底刀不翻倍
    if (powder || n > S.BASE.length) pts = S.FLOOR;
    else pts = Math.round(S.BASE[n - 1] * comboMult(G.combo) * (crit ? S.CRIT_MULT : 1)) * dbl * (root.rainbow ? EV.RAINBOW.SCORE_K : 1);   // 彩虹果冻:再 ×2
    log.push({ t: now, root: root.id, pts: pts });
    var extra = bonus;
    if (whole) {
      G.sliced++;
      autoHit();
      var id = spec.id;
      if (spec.bonus) { spellBonusCut(o, mx, my); extra += CFG.SPELL.BONUS_POINTS; }      // 拼一拼的奖励果冻:不进图鉴、不算新字符
      else if (!G.seen[id]) { G.seen[id] = 1; G.seenList.push(id); extra += Math.round(S.NEW_CHAR * comboMult(G.combo)) * dbl; }   // 本局首次切中:吃连击倍率和双倍星
      if (o.shiny) extra += CFG.SHINY.BONUS * dbl;                               // 闪亮果冻:加分(吃双倍星)
      if (I.byId(id) && !/^F\d+$/.test(id)) {
        var cdx = KG.store.data.codex, was = cdx[id] || 0;
        cdx[id] = was + 1;
        if (!was) {
          G.newItems.push(id);
          if (KG.ui) KG.ui.discover(id);
          fx.stars(mx, my, fx.n(10, 0), '#FFF3B0', 80, 200, 8, 8, 0.5, 0.5, 0.4, 180);
          snd.sfx('collect');
          KG.store.save();
        } else if (I.formOfCount(was + 1) > I.formOfCount(was)) {                // 果冻长大:跨过形态阈值(和"新发现"同级的小提示)
          var gf = I.formOfCount(was + 1);
          G.grown = G.grown.filter(function (g) { return g.id !== id; });
          G.grown.push({ id: id, form: gf });
          if (KG.ui && KG.ui.grow) KG.ui.grow(id, gf);
          fx.stars(mx, my, fx.n(8, 0), gf >= 4 ? CFG.GROW.GOLD : '#FFF3B0', 80, 200, 8, 8, 0.5, 0.5, 0.4, 180);
          snd.sfx('grow');
          pwNote(G.fxLog, { t: G.t, ev: 'grow', id: id, form: gf });
          KG.store.save();
        }
      }
      if ((spec.letter || spec.kind === 'digit') && !spec.shift && G.mode !== 'spell') {
        fx.word(spec, mx, my, (G.diff === 'baby' || G.diff === 'easy') ? CFG.WORD.STAY_SLOW : CFG.WORD.STAY);
        snd.sfx('word');
      }
      // 切中点亮键位(上档符号同时亮 Shift);减弱动效时保留
      if (spec.code && kb.onPage(spec.code, spec.shift)) {                                         // 紧凑键盘:只点亮当前页上的
        if (!kb.isHeld(spec.code)) kb.flash(spec.code, 'auto', J.CUT_FLASH);               // 还按着的键保持按下的样子
        if (spec.shift && !kb.compact && !kb.isHeld('ShiftLeft')) kb.flash('ShiftLeft', 'auto', J.CUT_FLASH);
      }
      if (!o.findTarget && G.mode !== 'spell') sayWord(spec);
      evtOnSlice(spec);                  // 找一找答对的那一刀不读(让给表扬语)
    }
    if ((showFx || (up && J.SWEEP_COMBOS.indexOf(G.combo) >= 0)) && now - G.lastSweep >= J.SWEEP_GAP) {     // 两次扫光至少隔 1 秒(护眼:每个键每秒最多亮一次)
      G.sweepT = J.SWEEP; G.lastSweep = now; pwNote(G.fxLog, { t: G.t, ev: 'sweep', combo: G.combo, crit: showFx }); }
    G.score += pts + extra;
    if (!G.hideScore()) fx.score(mx, my, pts + extra, spec.color);
    snd.sfx('slice', { level: G.tone, size: whole ? 1 : U.clamp(o.d / (o.S || 100), 0.05, 0.95), speed: U.clamp((speed || 0) / G.D.CRIT_SPEED, 0, 1), pan: pan(mx) });
    if (up && CFG.SCORE.COMBO_TIERS.indexOf(G.combo) >= 0) snd.sfx('combo', { level: G.tone });
    if (showFx) { fx.crit(mx, my); snd.sfx('crit'); }
    if (up) fx.comboSet(G.combo);
    if (whole && o.findTarget && G.find && o.findIdx === G.find.idx && (G.find.phase === 'flying' || G.find.phase === 'ask')) findComplete(mx, my);
    pwAfterCut(whole, up);
  }

  /* 字母整字符第一刀:读"A, Apple"。每个字母每局一次;全局最小间隔;朗读通道空闲、场上剩余整字符不超过 1 个才读;
     只用预生成片段(没有就不读)。联想词和图鉴详情一样读英文单词;字母名按界面语言的现有读法。 */
  function sayWord(spec) {
    if (!spec.letter || spec.shift || G.wordSaid[spec.id]) return;
    var W = (KG.WORDS || {})[spec.id], A = KG.audio;
    if (!W || !A || !A.speechBusy || G.t - G.lastWordSay < CFG.WORD.SAY_GAP) return;
    var left = 0, i;
    for (i = 0; i < G.objs.length; i++) { var q = G.objs[i]; if (!q.dead && q.type === 'char' && !q.safe) left++; }
    if (left > CFG.WORD.SAY_MAX_CHARS || A.speechBusy()) return;
    // 一条里只能有一种语言的片段:字母名和单词都用英文片段(英文字母名两种界面语言下本来就读英文)
    var ok = snd.say([spec.en, W.en], { lang: 'en', priority: 'char', onlyIfIdle: true, clipOnly: true });
    pwNote(G.fxLog, { t: G.t, ev: 'say', id: spec.id, ok: !!ok });
    if (ok) { G.wordSaid[spec.id] = 1; G.lastWordSay = G.t; }
  }

  /* ================= 爱心、遗漏、嘭嘭球 ================= */
  function loseHeart() {
    G.combo = 0; G.comboT = 0; G.tone = 0; fx.comboSet(0);
    if (G.D.HEARTS <= 0) return;
    G.hearts = Math.max(0, G.hearts - 1);
    snd.sfx('heartLoss');
    fx.vignette();
    if (G.hearts <= 0 && !G.ending) { G.ending = { kind: 'hearts', t: 0 }; snd.hush(); }
  }

  function explode(o) {
    o.burst = 0;
    snd.sfx('bomb', { pan: pan(o.x) });
    if (G.ending) return;                         // 时间到之后的等待期:只冒烟,不扣心、不结束
    G.pw.streak = 0;                              // 碰了嘭嘭球:连续切中清零
    if (pwOn('shield')) { shieldBlock(o.x, o.y); return; }   // 保护罩:照常"噗"掉,不扣心、不结束、不吹走别的
    if (G.D.BOMB_ENDS) {
      G.combo = 0; G.tone = 0; fx.comboSet(0);
      G.ending = { kind: 'bomb', t: 0 }; snd.hush();
      return;
    }
    for (var i = 0; i < G.objs.length; i++) {
      var q = G.objs[i];
      if (q === o || q.dead) continue;
      if (q.type === 'char') {
        var dx = q.x - o.x, dy = q.y - o.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
        q.safe = true; q.alpha = 0.6; q.safeT = 0;
        q.vx += dx / l * CFG.BLOW_SPEED; q.vy += dy / l * CFG.BLOW_SPEED;
      } else if (q.type === 'bomb' && q.burst < 0) {
        q.dead = true; fx.puff(q.x, q.y, true);
      }
    }
    loseHeart();
    G.grace = G.D.MISS_GRACE;
  }

  function onCharExit(o) {
    fx.missDust(U.clamp(o.x, 10, CFG.W - 10));
    if (o.spec.bonus) { if (G.spell) G.spell.bonusDone = true; return; }       // 拼一拼的奖励果冻没切到:没有任何后果
    if (o.spellTarget && G.spell) { spellDrop(); return; }
    if (o.findTarget && G.find) { if (o.findIdx === G.find.idx) findDrop(); return; }
    if (G.lv && !o.safe && !o.free && !G.ending) autoMiss();    // 自动抛:只用来判断要不要放缓,没有任何惩罚和提示
    if (o.safe || o.free || !G.D.MISS || G.ending) return;      // 果冻雨的字符落出不算遗漏
    G.misses++;
    G.pw.streak = 0;
    snd.sfx('miss', { pan: pan(o.x) });
    if (G.D.MISS_HEART === false) return;         // 简单档:漏掉只播"溜走了",不扣心(爱心只因嘭嘭球减少)
    if (G.D.MISS_SAFE_TIME && G.t < G.D.MISS_SAFE_TIME) return;   // 普通档:开局 30 秒内遗漏不扣心
    if (pwOn('shield')) { shieldBlock(o.x, CFG.H); return; }      // 保护罩:遗漏不扣心
    if (G.grace <= 0) { loseHeart(); G.grace = G.D.MISS_GRACE; }
  }
  /* 保护罩挡下一次:蓝色气浪 + 短音(状态提示,减弱动效时保留) */
  function shieldBlock(x, y) {
    var R = PW.SHIELD_RING;
    x = U.clamp(x, R.R, CFG.W - R.R); y = U.clamp(y, R.R, Math.min(R.Y_MAX, kb.top() - 10));
    fx.ring(x, y, R.R, R.DUR, R.COLOR, 8, 0.9);
    snd.sfx('shield', { pan: pan(x) });
    pwNote(G.fxLog, { t: G.t, ev: 'shield', x: x, y: y });
  }

  /* ================= 自动抛出 ================= */
  function autoInterval() {
    var A = G.D.AUTO;
    if (A.KIND === 'range') {
      var k = Math.floor(G.t / A.STEP_EVERY) * A.STEP;
      return U.rand(Math.max(A.MIN_LO, A.LO - k), Math.max(A.MIN_HI, A.HI - k));
    }
    return Math.max(A.MIN, A.BASE - Math.floor(G.t / A.STEP_EVERY) * A.STEP);
  }
  function autoOne() {
    var onScreen = {};
    G.objs.forEach(function (o) { if (o.type === 'char') onScreen[o.spec.id] = 1; });
    var pool = I.pool(G.D.AUTO.POOL).filter(function (id) { return !onScreen[id]; });
    if (!pool.length) return false;
    launch(I.byId(U.pick(nearPage(pool))), G.D, { auto: true });
    return true;
  }
  function updateAuto(dt) {
    var A = G.D.AUTO;
    if (!A || G.ending) return;
    G.autoT -= dt;
    if (G.autoT > 0) return;
    if (G.counts().chars >= G.D.MAX_CHARS - 1) { G.autoT = CFG.AUTO_RETRY; return; }
    autoOne();
    if (A.DOUBLE_P > 0 && G.t >= A.DOUBLE_AFTER && Math.random() < A.DOUBLE_P && G.counts().chars < G.D.MAX_CHARS - 1) autoOne();
    G.autoT = autoInterval();
  }
  G.autoInterval = function () { return G.D.AUTO ? autoInterval() : 0; };

  /* ---------- 自动选字(自动抛模式、宝宝档空闲自动抛共用) ----------
   * 字母数字约 80%,其余为符号(含上档)和功能键;优先没点亮的;最近几个和场上已有的不重复;只取虚拟键盘上有键位的 */
  /* 紧凑键盘:自动选字大多留在当前页,少翻页(找不到就不限) */
  function nearPage(list) {
    if (!kb.compact || Math.random() >= CFG.COMPACT.STAY_P) return list;
    var here = list.filter(function (id) { var sp = I.byId(id); return sp && kb.onPage(sp.code, sp.shift); });
    return here.length ? here : list;
  }
  var autoPools = null, autoPoolsFor = null;
  function buildAutoPools() {
    var al = [], ot = [], seen = {};
    function add(list, id) { var sp = I.byId(id); if (sp && sp.rect && sp.launch && !seen[id]) { seen[id] = 1; list.push(id); } }
    I.pool('alnum').forEach(function (id) { add(al, id); });
    I.groups().forEach(function (g) { (g.items || []).forEach(function (id) { add(ot, id); }); });
    I.FN_IDS.forEach(function (id) { add(ot, id); });
    autoPools = { alnum: al, other: ot }; autoPoolsFor = I.byId('A');
  }
  function autoBlock() {                      // 场上已有的、最近抛过的:不重复
    var block = {}, i;
    for (i = 0; i < G.objs.length; i++) if (!G.objs[i].dead && G.objs[i].type === 'char') block[G.objs[i].spec.id] = 1;
    for (i = 0; i < G.autoRecent.length; i++) block[G.autoRecent[i]] = 1;
    return block;
  }
  /* 年龄档允许系统替孩子选的字:2–3 岁只有字母、数字、空格、回车;4–5 岁字母、数字加一小组常见符号;6–7 岁不限 */
  function ageAllows(id) {
    var A = G.A || CFG.AGE[CFG.AGE.DEFAULT];
    if (A.KINDS === 'all') return true;
    var sp = I.byId(id);
    if (!sp) return false;
    if (sp.letter || (sp.kind === 'digit' && !sp.shift)) return true;
    return (A.EXTRA || []).indexOf(id) >= 0;
  }
  G.ageAllows = ageAllows;
  /* 学习集:找一找里熟悉度 1–2 的(见 SRS) */
  function learnSet() {
    var fam = KG.store.data.fam || {}, out = [];
    for (var id in fam) if (fam[id] >= 1 && fam[id] <= 2) out.push(id);
    return out;
  }
  function pickAuto(stay) {                   // stay:紧凑键盘下只取当前页(连发用,避免中途翻页)
    if (!autoPools || autoPoolsFor !== I.byId('A')) buildAutoPools();          // 键盘样式切换后索引会重建
    var P = CFG.AUTO_PICK, A = G.A, codex = KG.store.data.codex, block = autoBlock();
    var unlitP = A.UNLIT_P === undefined ? P.UNLIT_P : A.UNLIT_P;
    function from(list, plain) {
      var ok = list.filter(function (id) { return !block[id] && ageAllows(id); });
      if (!ok.length) return null;
      if (stay && kb.compact) {
        var here = ok.filter(function (id) { var sp = I.byId(id); return kb.onPage(sp.code, sp.shift); });
        if (here.length) ok = here;
      } else ok = nearPage(ok);
      if (plain) return U.pick(ok);
      var unlit = ok.filter(function (id) { return !(codex[id] > 0); });
      if (!unlit.length && Math.random() < CFG.GROW.PICK_P) {                   // 这一类全点亮了:小概率改选"离下一形态最近"的
        var near = [], best = 1e9;
        ok.forEach(function (id) { var left = I.toGrow(id); if (left > 0 && left < best) { best = left; near = [id]; } else if (left === best) near.push(id); });
        if (near.length) { G.autoGrow = (G.autoGrow || 0) + 1; return U.pick(near); }
      }
      return U.pick(unlit.length && Math.random() < unlitP ? unlit : ok);
    }
    var id = null;
    if (Math.random() < CFG.SRS.AUTO_P) {     // 隐形间隔重复:约 30% 从学习集里选
      id = from(learnSet().filter(function (q) { var sp = I.byId(q); return sp && sp.rect && sp.launch; }), true);
      if (id) G.autoSrs = (G.autoSrs || 0) + 1;
    }
    if (!id) {
      var alnumP = A.OTHER_P === undefined ? P.ALNUM_P : 1 - A.OTHER_P;
      var first = Math.random() < alnumP ? 'alnum' : 'other';
      id = from(autoPools[first]) || from(autoPools[first === 'alnum' ? 'other' : 'alnum']);
    }
    return id ? I.byId(id) : null;
  }
  function autoThrow(spec, quiet) {
    spec = spec || pickAuto();
    if (!spec) return null;
    launch(spec, G.D, { auto: true, flash: CFG.AUTO_MODE.FLASH, quiet: !!quiet });   // 朗读走正常优先级(不带 onlyIfIdle)
    G.autoRecent.push(spec.id);
    while (G.autoRecent.length > (G.A.NO_REPEAT || CFG.AUTO_PICK.NO_REPEAT)) G.autoRecent.shift();
    G.autoCount++; G.autoLog.push({ t: G.t, id: spec.id, shift: !!spec.shift });
    if (G.autoLog.length > 200) G.autoLog.shift();
    return spec;
  }

  /* ---------- 自动抛模式:速度等级、自动放缓、波次 ----------
   * 等级由本局得分决定(CFG.AUTO_MODE.LEVELS);生效等级 = 分数等级 − 放缓档数。
   * 新参数只作用于之后抛出的字符(每个物体自带重力和尺寸),场上已有的不变。 */
  var AM = CFG.AUTO_MODE;
  function randInt(r) { return r[0] + Math.floor(Math.random() * (r[1] - r[0] + 1)); }
  function autoSingles(sprint) { return randInt(sprint ? AM.WAVE.SINGLES_SPRINT : AM.WAVE.SINGLES); }
  function autoTop() { return Math.min(AM.LEVELS.length, (G.A && G.A.AUTO_TOP) || AM.LEVELS.length); }
  function autoLevelOf(score) {
    var L = AM.LEVELS, n = 1;
    for (var i = 1; i < L.length; i++) if (score >= L[i].score) n = i + 1;
    return Math.min(n, autoTop());                            // 年龄档封顶
  }
  function autoD(lv) {
    var L = AM.LEVELS[lv - 1], B = AM.BASE, D = {}, k = AM.LEVELS.length > 1 ? (lv - 1) / (AM.LEVELS.length - 1) : 0;
    Object.keys(B).forEach(function (key) { D[key] = B[key]; });
    ['SPREAD_X', 'HIT_SCALE', 'SWING', 'CUT_POP'].forEach(function (key) { D[key] = U.lerp(B[key][0], B[key][1], k); });
    D.CHAR_SIZE = L.size; D.MAX_CHARS = L.max; D.AIR = Math.max(L.air, (G.A && G.A.AUTO_MIN_AIR) || 0); D.ROUND_TIME = AM.ROUND_TIME;   // 2–3 岁档:滞空不低于宝宝档
    var y0 = CFG.KB_TOP + 100, yA = (B.APEX_Y[0] + B.APEX_Y[1]) / 2, q = Math.sqrt(2 * (y0 - yA)) + Math.sqrt(2 * (CFG.H + L.size / 2 - yA));
    D.GRAVITY = q * q / (D.AIR * D.AIR);     // 名义重力(粒子、道具用);字符自身的重力在抛出时按实际发射点反算
    return D;
  }
  function autoNote(list, e) { list.push(e); if (list.length > 400) list.shift(); }
  /* 只用预先生成的朗读片段;没有片段就不读 */
  function sayClip(text) {
    var lang = KG.i18n.lang(), V = KG.VOICE, key = String(text).toLowerCase().replace(/[!！。.]+$/, '');
    if (!V || !V[lang] || !Object.prototype.hasOwnProperty.call(V[lang], key)) return;
    snd.say(text, { lang: lang, priority: 'task' });
  }
  function autoMiss() {                       // 一个整字符一刀没切就落出
    var V = G.lv, E = AM.EASE;
    V.hitRun = 0; V.missRun++;
    if (V.missRun >= E.MISS_N) {
      V.missRun = 0;
      if (V.ease < E.MAX && V.score - V.ease > 1) { V.ease++; autoNote(V.log, { t: G.t, ev: 'ease', ease: V.ease }); }
    }
  }
  function autoHit() {                        // 切中一个整字符(第一刀)
    var V = G.lv, E = AM.EASE;
    if (!V) return;
    V.missRun = 0; V.hitRun++;
    if (V.hitRun >= E.HIT_N) {
      V.hitRun = 0;
      if (V.ease > 0) { V.ease--; autoNote(V.log, { t: G.t, ev: 'recover', ease: V.ease }); }
    }
  }
  function autoLevelCheck() {
    var V = G.lv, M = G.autoM, sl = autoLevelOf(G.score);
    if (sl > V.score) {                                       // 分数等级上升:喘息一下
      V.score = sl;
      M.t = Math.max(M.t, AM.BREATH);
      autoNote(V.log, { t: G.t, ev: 'score-level', lv: sl, score: G.score });
    }
    if (V.ease > V.score - 1) V.ease = V.score - 1;
    var eff = Math.max(1, V.score - V.ease);
    if (eff === V.eff) return;
    V.eff = eff;
    G.D = autoD(eff);
    autoNote(V.log, { t: G.t, ev: 'level', lv: eff });
    if (eff > V.top) {                                        // 本局新到达的等级才提示;放缓后的恢复只改 HUD
      V.top = eff;
      fx.banner(KG.t('auto.speedup'), KG.t('auto.lv', { n: eff }), '#FFD166');
      snd.sfx('levelUp');
      sayClip(KG.t('say.speedup'));
    }
  }
  /* 连发里的下一个:尽量取上一个键在键盘同一行上相邻的键(紧凑键盘只看当前页),让孩子看到键位关系 */
  function pickNeighbor(prev) {
    if (!autoPools || autoPoolsFor !== I.byId('A')) buildAutoPools();
    var M = G.autoM, pr = prev && (!kb.compact || kb.onPage(prev.code, prev.shift)) && kb.place(prev).rect;
    if (!pr) return null;
    var block = autoBlock(), ids = autoPools.alnum.concat(autoPools.other), best = null, bestD = 1e9, i;
    var px = pr.x + pr.w / 2, py = pr.y + pr.h / 2;
    for (i = 0; i < ids.length; i++) {
      var sp = I.byId(ids[i]);
      if (!sp || sp.code === prev.code || block[sp.id] || !ageAllows(sp.id)) continue;
      if (kb.compact ? !kb.onPage(sp.code, sp.shift) : sp.shift) continue;   // 紧凑键盘:只取当前页;完整键盘:不取上档符号(和原键是同一个键位)
      var r = kb.place(sp).rect;
      if (!r) continue;
      var dx = r.x + r.w / 2 - px, dy = r.y + r.h / 2 - py;
      var d = Math.abs(dx) + Math.abs(dy) * 6;                // 同一行优先
      if (M.dir && dx * M.dir < 0) d += 400;                  // 尽量沿同一个方向走(Q → W → E)
      d += Math.random();
      if (d < bestD) { bestD = d; best = sp; M._dx = dx; }
    }
    if (best) M.dir = M._dx >= 0 ? 1 : -1;
    return best;
  }
  function autoBurstRow(lv) {
    var B = AM.WAVE.BURST;
    for (var i = 0; i < B.length; i++) if (lv <= B[i].upTo) return B[i];
    return B[B.length - 1];
  }
  function updateAutoMode(dt) {
    var M = G.autoM, V = G.lv, W = AM.WAVE;
    if (!M || G.ending) return;
    autoLevelCheck();
    var sprint = G.A.SPRINT !== false && G.t >= AM.ROUND_TIME - AM.SPRINT;     // 2–3、4–5 岁档没有"最后冲刺",安静结束
    if (sprint && !V.sprint) {                                // 最后冲刺:单发减少、连发更频繁
      V.sprint = true;
      if (M.phase === 'single') M.left = Math.min(M.left, autoSingles(true));
      fx.banner(KG.t('auto.sprint'), '', '#FF9F45');
      snd.sfx('ready');
      sayClip(KG.t('say.sprint'));
      autoNote(V.log, { t: G.t, ev: 'sprint' });
    }
    M.t -= dt;
    if (M.t > 0) return;
    if (G.counts().chars >= G.D.MAX_CHARS) { M.t = AM.RETRY; return; }         // 同屏已满:顺延,不硬塞
    var L = AM.LEVELS[V.eff - 1], gap = L.gap * U.rand(1 - AM.JITTER, 1 + AM.JITTER), spec;
    if (M.phase === 'burst') {
      spec = M.i === 0 ? pickAuto(true) : (pickNeighbor(M.prev) || pickAuto(true));
      if (!autoThrow(spec, M.i > 0)) { M.t = AM.RETRY; return; }               // 连发只朗读第一个
      autoNote(M.log, { t: G.t, kind: 'burst', i: M.i, n: M.n, id: spec.id, lv: V.eff, page: kb.page });
      M.prev = spec; M.i++;
      if (M.i >= M.n) {                                                        // 连发结束:休息,再回到单发
        M.phase = 'single'; M.left = autoSingles(sprint);
        M.t = gap * W.REST_K;
      } else M.t = Math.max(M.bGap, gap * W.BURST_K);
      return;
    }
    spec = autoThrow();
    if (!spec) { M.t = AM.RETRY; return; }
    autoNote(M.log, { t: G.t, kind: 'single', id: spec.id, lv: V.eff, page: kb.page });
    M.left--;
    if (M.left <= 0) {
      if (G.t < W.WARMUP) M.left = autoSingles(false);                         // 开局只有单发
      else {
        var row = autoBurstRow(V.eff);
        M.phase = 'burst'; M.n = randInt(row.n); M.i = 0; M.prev = null; M.dir = 0; M.bGap = row.minGap;
      }
    }
    M.t = gap;
  }
  /* HUD 用:{ lv 生效等级, top 本局最高, frac 到下一级的进度(按得分), max 是否满级, sprint } */
  G.autoInfo = function () {
    var V = G.lv;
    if (!V) return null;
    var L = AM.LEVELS, cur = L[V.score - 1], nxt = V.score < autoTop() ? L[V.score] : null;
    return { lv: V.eff, top: V.top, max: !nxt, frac: nxt ? U.clamp((G.score - cur.score) / (nxt.score - cur.score), 0, 1) : 1, sprint: V.sprint && !G.ending && G.running };
  };
  /* 距离空闲引导语(10/30/50 秒)前后 GUIDE_QUIET 秒之内 */
  function guideIn() {                        // 距下一次引导语还有几秒;不会再有则 Infinity
    var Id = G.idle;
    if (!G.D.IDLE_GUIDE || Id.n >= CFG.IDLE.MAX) return Infinity;
    return (Id.n === 0 ? CFG.IDLE.FIRST : CFG.IDLE.REPEAT) - Id.t;
  }
  function updateBabyAuto(dt) {
    var B = G.babyAuto, C = CFG.BABY_AUTO;
    if (!B || G.ending) return;
    B.idle += dt;
    if (B.idle < C.IDLE) return;
    if (!B.on) { B.on = true; B.next = 0; }
    B.next -= dt;
    if (B.next > 0) return;
    var q = C.GUIDE_QUIET, gi = guideIn();
    if (gi < q || (G.idle.n > 0 && G.idle.t < q)) return;                     // 引导语前后:先不抛
    if (G.counts().chars > 0) return;                                         // 场上还有整字符:等它走完
    if (!autoThrow()) return;
    var r = U.rand(C.LO, C.HI);
    gi = guideIn();
    if (r > gi - q && r < gi + q) {                                           // 下一次正好撞上引导语:在 6–9 秒内挪开
      if (gi - q - 0.05 >= C.LO) r = gi - q - 0.05; else if (gi + q + 0.05 <= C.HI) r = gi + q + 0.05;
    }
    B.next = r;
  }

  /* ================= 找一找 ================= */
  /* 出题(隐形间隔重复):约 70% 取"学习中"的(熟悉度 1–2 和最近答错的),其余取新的(熟悉度 0);熟悉度 3 的偶尔复习。
     题库 = 家长选的范围 ∩ 年龄档允许的字符;题数按年龄档 5 / 8 / 10 */
  function initFind() {
    var d = KG.store.data, R = CFG.SRS, pool = I.pool(d.settings.findPool).filter(ageAllows), list = [], used = {}, src = [];
    if (!pool.length) pool = I.pool('letters');
    var n = Math.min(G.A.FIND_COUNT || CFG.FIND.COUNT, pool.length), recent = {}, only = {};
    (d.findRecent || []).forEach(function (id) { recent[id] = 1; });
    function fam(id) { return d.fam[id] || 0; }
    function bucket(test) { return pool.filter(function (id) { return !used[id] && test(id); }); }
    while (list.length < n) {
      var learn = bucket(function (id) { return recent[id] || (fam(id) >= 1 && fam(id) < R.MAX); });
      var fresh = bucket(function (id) { return !recent[id] && fam(id) === 0; });
      var known = bucket(function (id) { return !recent[id] && fam(id) >= R.MAX; });
      var from, kind;
      if (known.length && Math.random() < R.REVIEW_P) { from = known; kind = 'review'; }
      else if (learn.length && (!fresh.length || Math.random() < R.LEARN_P)) { from = learn; kind = 'learn'; }
      else if (fresh.length) { from = fresh; kind = 'new'; }
      else if (known.length) { from = known; kind = 'review'; }
      else break;
      var id = U.pick(from);
      used[id] = 1; list.push(id); src.push(kind);
    }
    pool.forEach(function (id) { var sp = I.byId(id); if (sp) { only[sp.code] = 1; if (sp.shift) { only.ShiftLeft = 1; only.ShiftRight = 1; } } });
    G.find = { list: list, src: src, idx: -1, spec: null, errors: 0, drops: 0, lastWrong: -9, phase: 'gap', gapT: 0.4, blinkFrom: 0, rowFrom: 0, self: null,
      results: [], stars: 0, doneAt: -9, shakeAt: -9, askAt: 0, reasked: {}, only: only, lastSelf: false };
  }
  /* "请按 X""这是 X"这类带字符名的句子:英文是一整句(有对应片段),中文分两段读 */
  function sayWith(key, spec, priority) {
    if (KG.i18n.en()) snd.say(KG.t(key, { x: spec.en }), { lang: 'en', priority: priority });
    else snd.say([KG.t(key), spec.zh], { lang: 'zh', priority: priority });
  }
  function findPrompt(priority) {
    var F = G.find, s = F.spec;
    sayWith('say.press', s, priority || 'task');
  }
  G.findRepeat = function () { if (G.find && G.find.spec && G.find.phase !== 'gap') findPrompt('task'); };
  function findNext() {
    var F = G.find;
    F.idx++;
    if (F.idx >= F.list.length) { F.phase = 'done'; F.spec = null; return; }
    F.spec = I.byId(F.list[F.idx]);
    F.errors = 0; F.drops = 0; F.phase = 'ask'; F.askAt = U.now(); F.self = null;
    // 逐级提示:0–3 秒只有朗读和大字;3–6 秒目标所在的那一行柔和发亮;6 秒后目标键闪烁。2–3 岁档一出题就闪
    F.rowFrom = G.t + CFG.FIND.HINT_ROW;
    F.blinkFrom = G.A.HINT_NOW ? G.t : G.t + CFG.FIND.HINT_BLINK;
    F.paged = false;
    kb.showFor(F.spec.code, F.spec.shift);                                   // 紧凑键盘:出题时就翻到目标所在的页(难度略降)
    snd.sfx('task');
    findPrompt();
    G.noteKey();
  }
  function findPress(spec) {
    var F = G.find;
    if (!F.spec || F.phase === 'gap' || F.phase === 'done') return 'ignored';
    if (spec.id === F.spec.id) {
      var D = G.D;
      if (F.drops >= CFG.FIND.DROPS_TO_BABY && G.diff !== 'baby') {
        var B = CFG.DIFF.baby; D = {};
        Object.keys(G.D).forEach(function (k) { D[k] = G.D[k]; });
        ['GRAVITY', 'APEX_Y', 'SPREAD_X', 'CHAR_SIZE', 'HIT_SCALE', 'SWING', 'CUT_POP', 'MIN_PIECE'].forEach(function (k) { D[k] = B[k]; });
      }
      var r = tryThrow(spec, D, { findTarget: true });
      if (r === 'thrown') {
        F.phase = 'flying';
        if (F.self === null) F.self = G.A.HINT_NOW ? F.errors === 0 : G.t < F.blinkFrom;   // "自己找到的":目标键开始闪烁之前按对(2–3 岁档一直在闪:没按错就算)
      }
      return r;
    }
    if (G.t - F.lastWrong >= CFG.FIND.WRONG_GAP) {
      F.lastWrong = G.t; F.errors++;
      sayWith('say.thisIs', spec, 'char');
      fx.subtitle(KG.t('find.thisIs', { x: I.caption(spec) }), spec.color.main);
    }
    snd.sfx('wrong');
    return 'wrong';
  }
  function findDrop() {
    var F = G.find;
    if (F.phase !== 'flying') return;
    for (var i = 0; i < G.objs.length; i++) { var q = G.objs[i]; if (!q.dead && q.type === 'char' && q.findTarget && q.findIdx === F.idx && q.y <= q.yExit) return; }
    F.drops++; F.phase = 'ask'; F.blinkFrom = G.t; F.shakeAt = U.now();
    snd.say(KG.t('say.again'), { lang: KG.i18n.lang(), priority: 'task' });
  }
  /* 每题都算完成,不按错误次数评星;闪烁前自己找到的给一个 ⭐ 徽记。熟悉度只在这里更新 */
  function findComplete(mx, my) {
    var F = G.find, d = KG.store.data, R = CFG.SRS, id = F.spec.id, self = !!F.self, clean = self && F.errors === 0, k;
    for (var j = 0; j < G.objs.length; j++) if (G.objs[j].findTarget) G.objs[j].findTarget = false;   // 多按出来的不再算目标
    var f0 = d.fam[id] || 0, f1 = clean ? Math.min(R.MAX, f0 + 1) : Math.max(0, f0 - 1);            // 闪烁前一次找对 +1;按错过或靠闪烁才找到 −1
    if (f1 > 0) d.fam[id] = f1; else delete d.fam[id];
    k = d.findRecent.indexOf(id);
    if (k >= 0) d.findRecent.splice(k, 1);
    if (F.errors > 0) { d.findRecent.push(id); while (d.findRecent.length > R.RECENT_MAX) d.findRecent.shift(); }
    F.results.push({ id: id, self: self, errors: F.errors, fam: f1 });
    var last = {}, stars = 0;
    F.results.forEach(function (r) { last[r.id] = r.self; });
    for (k in last) if (last[k]) stars++;
    F.stars = stars;
    G.score += CFG.FIND.BONUS + (self ? CFG.FIND.SELF_BONUS : 0);
    if (F.errors > 0 && !F.reasked[id] && F.idx < F.list.length - 1) {       // 答错过的题:隔 2–3 题再出一次(本局内最多重出一次)
      F.reasked[id] = 1;
      F.list.splice(Math.min(F.list.length, F.idx + 1 + randInt(R.REASK_GAP)), 0, id);
    }
    F.phase = 'gap'; F.gapT = CFG.FIND.GAP; F.doneAt = U.now(); F.lastSelf = self;
    KG.store.save();
    snd.sfx('correct');
    fx.stars(mx, my, fx.n(16), '#FFD166', 200, 480, 6, 12, 0.6, 0.9, 0.5, 240);
  }
  function findUnique() {                      // 结算用:每个字符一项(重出过的取最后一次)
    var F = G.find, seen = {}, out = [];
    F.results.forEach(function (r) { if (seen[r.id] === undefined) { seen[r.id] = out.length; out.push({ id: r.id, self: r.self }); } else out[seen[r.id]].self = r.self; });
    return out;
  }
  function updateFind(dt) {
    var F = G.find;
    if (F.phase === 'gap') {
      F.gapT -= dt;
      if (F.gapT <= 0) {
        if (F.idx >= F.list.length - 1 && F.idx >= 0) { F.phase = 'done'; finish('done'); }
        else findNext();
      }
    }
  }
  G.findTargetCodes = function () {
    var F = G.find || G.spell;
    if (!F || !F.spec) return [];
    return F.spec.id === 'Shift' ? ['ShiftLeft', 'ShiftRight'] : [F.spec.code];
  };

  /* ================= 拼一拼 =================
   * 看 emoji 拼 3–4 个字母的短词。状态机照搬找一找:ask(等按当前字母,逐级提示)→ flying(字母果冻在飞)→ fill(切开的一半飞进盘子)
   * → lgap(下一个字母前的小停顿)…… → join(拼完,盘子里的字母弹一下)→ bonus(大号 emoji 奖励果冻)→ gap(下一个词)→ done。
   * 不计时、不扣分;按错只读"这是 X"。徽记 = 提示闪烁之前自己按对的字母数。 */
  var SPL = CFG.SPELL;
  function hasClip(lang, text) {
    var V = KG.VOICE, k = String(text).toLowerCase();
    if (!V || !V[lang]) return false;
    var own = Object.prototype.hasOwnProperty;
    return own.call(V[lang], k) || !!(V.alias && V.alias[lang] && own.call(V.alias[lang], k));
  }
  function initSpell() {
    var all = (KG.SPELL_WORDS || []).filter(function (w) {
      return w.w.split('').every(function (c) { var sp = I.byId(c); return sp && sp.launch; });
    });
    var maxLen = G.A.SPELL_MAX_LEN || 99, pool = all.filter(function (w) { return w.w.length <= maxLen; });
    if (!pool.length) pool = all;
    var n = Math.min(G.A.SPELL_COUNT || SPL.COUNT, pool.length), last = G.spellLast || [];
    var fresh = pool.filter(function (w) { return last.indexOf(w.w) < 0; });      // 尽量不和上一局重复
    if (fresh.length >= n) pool = fresh;
    pool = pool.slice();
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp; }
    var list = pool.slice(0, n);
    list.sort(function (a, b) { return a.w.length - b.w.length; });               // 短的在前
    G.spellLast = list.map(function (w) { return w.w; });
    G.spell = { list: list, wi: -1, word: null, li: 0, spec: null, idx: -1, phase: 'gap', gapT: 0.4, errors: 0, drops: 0, lastWrong: -9,
      blinkFrom: 0, rowFrom: 0, self: null, plates: [], done: [], stars: 0, letters: 0, doneAt: -9, shakeAt: -9, only: null,
      bonus: null, bonusDone: false, joinAt: -9, print: G.A.SPELL_PRINT !== false };
  }
  function spellSayWord(priority) {
    var S = G.spell;
    if (S && S.word) snd.say(S.word.w.toLowerCase(), { lang: 'en', priority: priority || 'task' });      // 单词读英文(中文界面也是,和联想词一致)
  }
  G.spellRepeat = function () { if (G.spell && G.spell.word && G.spell.phase === 'ask') spellSayWord('task'); };
  function spellCaption(full) {
    var W = G.spell.word, name = W.w.charAt(0) + W.w.slice(1).toLowerCase();
    return W.emoji + ' ' + (full ? W.w.split('').join('-') + '  ' + name : (G.spell.print ? name : '')) + (KG.i18n.en() ? '' : ' ' + W.zh);
  }
  function spellNextWord() {
    var S = G.spell;
    S.wi++; S.word = S.list[S.wi]; S.li = 0; S.plates = []; S.bonus = null; S.bonusDone = false; S.joinAt = -9;
    snd.sfx('task');
    spellSayWord('task');
    fx.subtitle(spellCaption(false), '#FFF3B0');
    spellAsk();
  }
  function spellAsk() {
    var S = G.spell;
    S.spec = I.byId(S.word.w.charAt(S.li));
    S.errors = 0; S.drops = 0; S.phase = 'ask'; S.self = null; S.idx++;
    S.rowFrom = G.t + CFG.FIND.HINT_ROW;                                           // 逐级提示和找一找相同;2–3 岁档全程闪键
    S.blinkFrom = G.A.HINT_NOW ? G.t : G.t + CFG.FIND.HINT_BLINK;
    S.paged = false;
    kb.showFor(S.spec.code, false);
    G.noteKey();
  }
  function spellPress(spec) {
    var S = G.spell;
    if (!S.spec || S.phase !== 'ask' || spec.id === 'Shift') return 'ignored';
    if (spec.id === S.spec.id) {
      var D = G.D;
      if (S.drops >= SPL.DROPS_TO_BABY && G.diff !== 'baby') {
        var B = CFG.DIFF.baby; D = {};
        Object.keys(G.D).forEach(function (k) { D[k] = G.D[k]; });
        ['GRAVITY', 'APEX_Y', 'SPREAD_X', 'CHAR_SIZE', 'HIT_SCALE', 'SWING', 'CUT_POP', 'MIN_PIECE'].forEach(function (k) { D[k] = B[k]; });
      }
      var r = tryThrow(spec, D, { findTarget: true, spellTarget: true, quiet: true });   // 字母进盘子时再读,抛出时不读
      if (r === 'thrown') {
        S.phase = 'flying';
        if (S.self === null) S.self = G.A.HINT_NOW ? S.errors === 0 : G.t < S.blinkFrom;
      }
      return r;
    }
    if (G.t - S.lastWrong >= SPL.WRONG_GAP) {                                      // 按错:不抛、不扣,只告诉他"这是 X"
      S.lastWrong = G.t; S.errors++;
      sayWith('say.thisIs', spec, 'char');
      fx.subtitle(KG.t('find.thisIs', { x: I.caption(spec) }), spec.color.main);
    }
    snd.sfx('wrong');
    return 'wrong';
  }
  function spellDrop() {
    var S = G.spell;
    if (S.phase !== 'flying') return;
    for (var i = 0; i < G.objs.length; i++) { var q = G.objs[i]; if (!q.dead && q.type === 'char' && q.spellTarget && q.y <= q.yExit) return; }
    S.drops++; S.phase = 'ask'; S.blinkFrom = G.t; S.shakeAt = U.now();
    snd.say(KG.t('say.again'), { lang: KG.i18n.lang(), priority: 'task' });
  }
  function spellLayout() {
    var S = G.spell, P = SPL.PLATE, n = S.word.w.length, w = P.EMOJI + 18 + n * P.W + (n - 1) * P.GAP;
    return { x0: 640 - w / 2, w: w, y: P.Y, px: function (i) { return 640 - w / 2 + P.EMOJI + 18 + i * (P.W + P.GAP) + P.W / 2; } };
  }
  /* 目标字母被切开:较大的那一半飞进盘子(两块都成了碎屑就直接进盘子) */
  function spellCut(o, kids, mx, my) {
    var S = G.spell;
    if (!S || S.phase !== 'flying') return;
    for (var j = 0; j < G.objs.length; j++) if (G.objs[j].spellTarget) { G.objs[j].spellTarget = false; G.objs[j].findTarget = false; }
    S.phase = 'fill';
    var big = null, i;
    for (i = 0; i < kids.length; i++) if (!big || kids[i].area > big.area) big = kids[i];
    if (!big) { spellFill(S.li); return; }
    var L = spellLayout();
    big.fly = { x0: big.x, y0: big.y, tx: L.px(S.li), ty: L.y, t: 0, a0: big.ang, s1: SPL.PLATE.LETTER / o.S, li: S.li };
    big.safe = true; big.vx = 0; big.vy = 0; big.av = 0;
    if (o.root) o.root.lost = true;                                               // 不参与"吃干净了"
  }
  /* 字母进了盘子:读字母;整词拼完 → join */
  function spellFill(li) {
    var S = G.spell;
    if (!S || S.phase !== 'fill' || li !== S.li) return;
    var spec = S.spec, W = S.word, last = S.li >= W.w.length - 1;
    S.plates[S.li] = { at: U.now(), self: !!S.self };
    S.letters++;
    if (S.self) S.stars++;
    G.score += SPL.LETTER_POINTS + (S.self ? SPL.SELF_POINTS : 0);
    snd.sfx('star', { level: S.li + 1 });
    var L = spellLayout();
    fx.stars(L.px(S.li), L.y, fx.n(6, 2), spec.color.light, 60, 160, 5, 8, 0.4, 0.6, 0.3, 200);
    S.li++;
    if (!last) {
      snd.say(spec.en, { lang: 'en', priority: 'char' });                          // 字母名一律读英文
      S.phase = 'lgap'; S.gapT = SPL.LETTER_GAP;
      return;
    }
    // 拼完了:逐字母 + 单词("C, A, T, cat!")。只用片段拼接,缺哪个就跳过哪个;片段还没准备好时只读单词
    S.done.push({ w: W.w, emoji: W.emoji, zh: W.zh });
    S.phase = 'join'; S.gapT = SPL.JOIN; S.joinAt = U.now(); S.spec = null;
    var seq = W.w.toLowerCase().split('').concat([W.w.toLowerCase()]).filter(function (x) { return hasClip('en', x); });
    var ok = seq.length ? snd.say(seq, { lang: 'en', priority: 'task', clipOnly: true, interrupt: true }) : false;
    if (!ok) snd.say(W.w.toLowerCase(), { lang: 'en', priority: 'task' });
    pwNote(G.fxLog, { t: G.t, ev: 'spell', w: W.w, seq: seq, clip: !!ok });
    snd.sfx('correct');
    fx.subtitle(spellCaption(true), '#FFF3B0');
  }
  /* 奖励:一个大号 emoji 果冻从键盘上沿抛起,切开撒纸屑;没切到也没关系 */
  function spellBonus() {
    var S = G.spell, W = S.word, Sz = SPL.BONUS_SIZE;
    var spec = { id: 'word:' + W.w, char: W.emoji, emoji: true, bonus: true, code: null, shift: false, kind: 'bonus', letter: false,
      zh: W.zh, en: W.w.toLowerCase(), sub: null, color: I.paletteColor(S.wi * 3 + 1) };
    var tex = SP.get(spec, Sz), x0 = 640, y0 = kb.top();
    var f = flight(x0, y0, { GRAVITY: G.D.GRAVITY, APEX_Y: [190, 240], AIR: SPL.BONUS_AIR }, Sz, function () { return 640 + U.rand(-120, 120); });
    var poly = SP.rectPoly(tex), id = ++uid;
    var o = {
      id: id, type: 'char', spec: spec, tex: tex, S: Sz, x: x0, y: y0, vx: f.vx, vy: f.vy, g: f.g, yExit: f.yExit,
      ang: 0, av: 0, swingA: 6 * DEG, swingPh: U.rand(0, Math.PI * 2),
      poly: poly, cx: 0, cy: 0, area: U.polyArea(poly), R: Math.max(tex.w, tex.h) * 0.75,
      hitR: tex.baseR * 1.2, guard: 0, age: 0, root: { id: id, cuts: 0 }, alpha: 1, safe: false, free: true,
      wobT: 0, wobAmp: 0.04, wobTau: 0.6, minPiece: G.D.MIN_PIECE, cutPop: G.D.CUT_POP, guardTime: G.D.PIECE_GUARD,
      findTarget: false, findIdx: -1, bake: null, xFix: 0, spellTarget: false
    };
    o.d = Math.sqrt(o.area);
    G.objs.push(o);
    S.bonus = o; S.bonusDone = false;
    snd.sfx('launch', { pan: 0 });
    return o;
  }
  function spellBonusCut(o, mx, my) {
    var S = G.spell;
    fx.stars(mx, my, fx.n(SPL.CONFETTI, 10), PW.DOT_COLORS, 160, 460, 5, 11, 0.6, 1.0, 0.5, 240);     // 纸屑
    snd.sfx('collect');
    if (S) S.bonusDone = true;
  }
  function updateSpell(dt) {
    var S = G.spell;
    if (S.phase === 'gap') {
      S.gapT -= dt;
      if (S.gapT <= 0) {
        if (S.wi >= S.list.length - 1 && S.wi >= 0) { S.phase = 'done'; finish('done'); }
        else spellNextWord();
      }
    } else if (S.phase === 'lgap') {
      S.gapT -= dt;
      if (S.gapT <= 0) spellAsk();
    } else if (S.phase === 'join') {
      S.gapT -= dt;
      if (S.gapT <= 0) { spellBonus(); S.phase = 'bonus'; }
    } else if (S.phase === 'bonus') {
      if (S.bonusDone || !S.bonus || (S.bonus.dead && !S.bonusDone)) { S.phase = 'gap'; S.gapT = SPL.WORD_GAP; S.doneAt = U.now(); }
    }
  }
  /* 上方的 emoji 和一排盘子(画在果冻后面) */
  function spellDraw(ctx, now, fade, red) {
    var S = G.spell;
    if (!S || !S.word || !G.running) return;
    var P = SPL.PLATE, L = spellLayout(), W = S.word, n = W.w.length, i;
    var joinK = S.joinAt > 0 ? (now - S.joinAt) : -1;
    ctx.save();
    ctx.globalAlpha = fade;
    U.rr(ctx, L.x0 - 20, L.y - 46, L.w + 40, 92, 46);
    ctx.fillStyle = 'rgba(20,23,61,0.6)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(106,114,200,0.9)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var ek = (!red && joinK >= 0 && joinK < 0.5) ? 1 + 0.18 * Math.sin(joinK / 0.5 * Math.PI) : 1;
    ctx.save(); ctx.translate(L.x0 + P.EMOJI / 2, L.y + 2); ctx.scale(ek, ek);
    ctx.font = '400 ' + Math.round(P.EMOJI * 0.82) + 'px ' + SP.EMOJI; ctx.fillStyle = '#FFFFFF'; ctx.fillText(W.emoji, 0, 0);
    ctx.restore();
    for (i = 0; i < n; i++) {
      var x = L.px(i), pl = S.plates[i], cur = i === S.li && (S.phase === 'ask' || S.phase === 'flying' || S.phase === 'fill' || S.phase === 'lgap');
      ctx.beginPath(); ctx.ellipse(x, L.y + 22, P.W * 0.46, 9, 0, 0, Math.PI * 2);                // 盘子:一个浅色的椭圆托
      ctx.fillStyle = pl ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.14)'; ctx.fill();
      ctx.lineWidth = cur ? 3 : 2; ctx.strokeStyle = cur ? '#FFF3B0' : 'rgba(255,255,255,0.5)'; ctx.stroke();
      var sp = I.byId(W.w.charAt(i));
      if (pl && sp) {
        var tex = SP.get(sp, P.LETTER, I.form(sp.id)), age = now - pl.at, k = 1;
        tex.used = now;
        if (!red && age < 0.25) k = 1 + 0.3 * Math.sin(age / 0.25 * Math.PI);                    // 进盘子:弹一下
        if (!red && joinK >= 0) { var jt = joinK - i * 0.09; if (jt > 0 && jt < 0.3) k = 1 + 0.28 * Math.sin(jt / 0.3 * Math.PI); }   // 拼完:依次弹一下
        ctx.save(); ctx.translate(x, L.y - 2); ctx.scale(k, k);
        ctx.drawImage(tex.canvas, tex.ox, tex.oy, tex.w, tex.h);
        ctx.restore();
        if (pl.self) { ctx.fillStyle = '#FFD166'; ctx.beginPath(); U.star4(ctx, x + P.W * 0.36, L.y - 30, 8, 3.5, 0); ctx.fill(); }   // 自己找到的:右上角一颗小星
      } else if (S.print && sp) {                                                               // 淡淡印着的字母(6–7 岁档不印)
        ctx.font = SP.font(38, 'latin'); ctx.fillStyle = cur ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.26)';
        ctx.fillText(sp.char, x, L.y - 2);
      } else if (cur) {
        ctx.font = SP.font(30, 'latin'); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillText('?', x, L.y - 2);
      }
    }
    ctx.restore();
  }
  function shinyPhase(o) { return o.age * Math.PI * 2 / CFG.SHINY.ORBIT_PERIOD; }

  /* 键盘绘制参数(目标闪烁、空闲引导、时间到变暗) */
  G.kbOpts = function () {
    var o = { reduce: KG.reduced() };
    if (!G.running) return o;
    if (G.ending && G.ending.kind === 'time') o.alpha = 0.5;
    var F = G.find || G.spell;                   // 拼一拼沿用找一找的逐级提示(当前要按的字母)
    if (F && F.spec && F.phase === 'ask' && G.t >= F.blinkFrom) {
      o.target = G.findTargetCodes(); o.targetArrow = true; o.arrowFor = o.target[0]; o.dim = true;
      o.targetShift = !!F.spec.shift;
      if (!F.paged) { F.paged = true; kb.showFor(F.spec.code, F.spec.shift); }   // 开始闪烁提示时再确保一次在目标页(孩子可能翻走了)
    } else if (F && F.spec && F.phase === 'ask' && G.t >= F.rowFrom) {          // 第二级提示:目标所在的那一行柔和发亮
      o.rowGlow = { code: F.spec.code, shift: !!F.spec.shift, k: U.clamp((G.t - F.rowFrom) / 0.6, 0, 1) };
      if (!F.rowPaged || F.rowPaged !== F.idx + 1) { F.rowPaged = F.idx + 1; kb.showFor(F.spec.code, F.spec.shift); }
    } else if (G.idle && G.idle.code && G.idle.until > G.t) o.guide = G.idle.code;
    if (F && G.A.FIND_DIM && F.only) o.only = F.only;                            // 2–3 岁档:非题库键压暗
    var E = G.evt;
    if (E && E.kind === 'rainbow' && E.phase === 'run') {                        // 彩虹时刻:当前亮着的键
      var ri = Math.floor(E.t / EV.RAINBOW.STEP), rk = E.keys[ri], tau = E.t - ri * EV.RAINBOW.STEP;
      if (rk && (!kb.compact || kb.page === E.page)) o.lit = { code: rk.code, shift: !!rk.shift, k: U.clamp(Math.min(tau, EV.RAINBOW.STEP - tau) / EV.RAINBOW.FADE, 0, 1), color: EV.RAINBOW.COLORS[ri % EV.RAINBOW.COLORS.length] };
    }
    if (G.sweepT > 0 && !o.reduce && !o.dim && !G.ending) o.sweep = (1 - G.sweepT / CFG.JUICE.SWEEP) * 1.18;   // 连击 6/10/20、暴击:键盘扫光(纯装饰)
    return o;
  };

  function updateIdle(dt) {
    var D = G.D, Id = G.idle;
    if (!D.IDLE_GUIDE || G.ending) return;
    if (G.find && G.find.phase !== 'ask') return;
    if (G.spell && G.spell.phase !== 'ask') return;
    Id.t += dt;
    if (Id.n >= CFG.IDLE.MAX) return;
    if (Id.t < (Id.n === 0 ? CFG.IDLE.FIRST : CFG.IDLE.REPEAT)) return;
    Id.n++; Id.t = 0;
    if (G.find) {
      G.find.blinkFrom = Math.min(G.find.blinkFrom, G.t);
      findPrompt('idle');
    } else if (G.spell) {
      G.spell.blinkFrom = Math.min(G.spell.blinkFrom, G.t);
      spellSayWord('idle');
    } else {
      Id.code = 'Key' + String.fromCharCode(65 + Math.floor(Math.random() * 26));
      Id.until = G.t + CFG.IDLE.BLINK;
      kb.showFor(Id.code, false);
      snd.say(KG.t('say.try'), { lang: KG.i18n.lang(), priority: 'idle' });
      fx.subtitle(KG.t('idle.try'), '#FFF3B0');
    }
  }

  /* ================= 结束 ================= */
  function finish(kind) {
    if (!G.running) return;
    G.running = false;
    var d = KG.store.data, record = false;
    pwClear(); G.evt = null;                      // 一局结束:道具、事件全部清空
    if (G.mode === 'find') {
      if (G.find.stars > d.best.findStars) { d.best.findStars = G.find.stars; d.best.findV = 2; record = true; }   // 最多的"自己找到的"徽记数
    } else if (G.mode === 'spell') {
      if (G.spell.stars > (d.best.spellStars || 0)) { d.best.spellStars = G.spell.stars; record = true; }   // 拼一拼:最多的字母徽记数
    } else if (G.mode !== 'baby') {
      if (G.score > (d.best[G.mode] || 0)) { d.best[G.mode] = G.score; record = true; }
    }
    KG.store.save();
    snd.hush();
    KG.app.roundEnded({
      mode: G.mode, kind: kind,
      score: G.score, maxCombo: G.maxCombo, sliced: G.sliced, misses: G.misses,
      newItems: G.newItems.slice(), seenList: G.seenList.slice(), record: record,
      stars: G.find ? G.find.stars : (G.spell ? G.spell.stars : 0), findResults: G.find ? findUnique() : [],
      spell: G.spell ? { words: G.spell.done.slice(), letters: G.spell.letters, total: G.spell.list.length } : null,
      grown: G.grown.slice(), shiny: G.shinyCut,
      powerups: G.pw.got, topLevel: G.lv ? G.lv.top : 0
    });
  }

  /* ================= 每帧 ================= */
  function physics(dt, passive) {
    var objs = G.objs, i, o;
    for (i = 0; i < objs.length; i++) {
      o = objs[i];
      if (o.dead) continue;
      o.age += dt; if (o.guard > 0) o.guard -= dt;
      o.vy += o.g * dt;
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.type === 'char') {
        o.wobT += dt;
        if (o.xFix) { var stp = o.xFix * (1 - Math.exp(-dt * 9)); o.x += stp; o.xFix -= stp; if (Math.abs(o.xFix) < 0.5) { o.x += o.xFix; o.xFix = 0; } }
        if (o.safe) {                         // 被吹走的:淡出,飞出舞台或 1.5 秒后移除,不占名额
          o.safeT = (o.safeT || 0) + dt;
          o.alpha = 0.6 * Math.max(0, 1 - o.safeT / CFG.BLOWN_LIFE);
          if (o.safeT >= CFG.BLOWN_LIFE || o.x < -150 || o.x > CFG.W + 150 || o.y < -200) { o.dead = true; continue; }
        }
        o.ang = o.swingA * Math.sin(Math.PI * 2 * o.age / CFG.SWING_PERIOD + o.swingPh) * Math.min(1, o.age / 0.4);
        if (o.shiny && !passive) {               // 闪亮果冻:公转的小星星掉星尘(减弱动效时 fx.stardust 自己不出)
          o.dustT -= dt;
          if (o.dustT <= 0) {
            o.dustT = CFG.SHINY.DUST_EVERY;
            var sa = shinyPhase(o) + Math.floor(Math.random() * CFG.SHINY.ORBIT_N) * Math.PI * 2 / CFG.SHINY.ORBIT_N, sr = o.S * CFG.SHINY.ORBIT_R;
            fx.stardust(o.x + Math.cos(sa) * sr, o.y + Math.sin(sa) * sr * 0.9);
          }
        }
        if (o.trail) {                           // 彩虹尾巴:按走过的距离记点(和帧率无关)
          var tl = o.trail.length, tdx = tl ? o.x - o.trail[tl - 2] : 0, tdy = tl ? o.y - o.trail[tl - 1] : 0, ts = EV.RAINBOW.TRAIL_STEP;
          if (!tl || tdx * tdx + tdy * tdy >= ts * ts) { o.trail.push(o.x, o.y); if (o.trail.length > EV.RAINBOW.TRAIL * 2) o.trail.splice(0, 2); }
        }
        if (o.y > o.yExit) { o.dead = true; if (!passive) onCharExit(o); }
      } else if (o.type === 'fragment') {
        if (o.fly) {                             // 拼一拼:切开的一半飞进盘子(不受重力,不能再切)
          var fl = o.fly; fl.t += dt;
          var fk = U.ease.outCubic(U.clamp(fl.t / CFG.SPELL.FLY, 0, 1));
          o.x = U.lerp(fl.x0, fl.tx, fk); o.y = U.lerp(fl.y0, fl.ty, fk) - Math.sin(fk * Math.PI) * 40; o.ang = fl.a0 * (1 - fk); o.flyS = U.lerp(1, fl.s1, fk);
          if (fl.t >= CFG.SPELL.FLY) { o.dead = true; if (!passive) spellFill(fl.li); }
          continue;
        }
        o.wobT += dt; o.ang += o.av * dt;
        if (o.dying !== undefined) { o.dying += dt; if (o.dying >= CFG.POWDER_SHRINK) o.dead = true; }
        if (o.y > Math.max(CFG.PIECES.EXIT_Y, CFG.H + o.R + 10) || o.x < -400 || o.x > CFG.W + 400) { o.dead = true; if (o.dying === undefined && o.root) o.root.lost = true; }   // 有碎片掉出屏幕:这个字符不算"吃干净"
      } else {
        if (o.burst >= 0) {
          o.burst += dt;
          if (o.burst >= (KG.reduced() ? 0 : 0.12)) { o.dead = true; fx.puff(o.x, o.y, false); }
        } else if (o.y > o.yExit) o.dead = true;
      }
    }
  }
  function evict() {
    var objs = G.objs, frags = 0, i;
    for (i = 0; i < objs.length; i++) if (!objs[i].dead && objs[i].type === 'fragment' && objs[i].dying === undefined) frags++;
    while (frags > CFG.PIECES.MAX) {
      var pickI = -1, anyI = -1;
      for (i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead || o.type !== 'fragment' || o.dying !== undefined) continue;
        if (anyI < 0) anyI = i;
        if (o.d < CFG.PIECES.SMALL_D) { pickI = i; break; }
      }
      if (pickI < 0) pickI = anyI;
      if (pickI < 0) break;
      objs[pickI].dead = true;
      fx.powder(objs[pickI].x, objs[pickI].y, objs[pickI].spec.color, false);
      frags--;
    }
  }
  function sweep() {
    var objs = G.objs, j = 0;
    for (var i = 0; i < objs.length; i++) {
      if (!objs[i].dead) objs[j++] = objs[i];
      else if (objs[i].bake) { objs[i].bake.canvas.width = 0; objs[i].bake.canvas.height = 0; objs[i].bake = null; }   // 及时释放烘焙贴图
    }
    objs.length = j;
  }

  /* active = true:完整玩法;false:只让场上的东西继续飘落(结算、回主菜单后的余韵) */
  G.update = function (dt, active) {
    if (!active || !G.running) {
      G.segs.length = 0;
      physics(dt, true); sweep();
      fx.update(dt, G.D.GRAVITY);
      return;
    }
    G.t += dt;
    if (G.grace > 0) G.grace -= dt;
    if (G.sweepT > 0) G.sweepT -= dt;
    if (G.combo > 0) { G.comboT -= dt; if (G.comboT <= 0) { G.combo = 0; G.tone = 0; fx.comboSet(0); } }
    processSegments();                      // 先结算本帧切割
    physics(pwOn('slow') ? dt * CFG.POWER.ITEMS.slow.k : dt, false);          // 再判遗漏(慢慢来:只把物理的时间步长减半)
    evict(); sweep();
    updateAuto(dt);
    updateIdle(dt);
    updateAutoMode(dt);
    updateBabyAuto(dt);
    pwUpdate(dt);
    evtUpdate(dt);
    if (G.find && G.running) updateFind(dt);
    if (G.spell && G.running) updateSpell(dt);
    fx.update(dt, G.D.GRAVITY);
    if (!G.running) return;
    // 一局时长
    if (!G.ending && G.D.ROUND_TIME > 0 && G.t >= G.D.ROUND_TIME) {
      G.ending = { kind: 'time', t: 0 };
      snd.sfx('timeup');
    }
    if (G.ending) {
      var E = G.ending;
      E.t += dt;
      if (E.kind === 'time') {
        var cc = G.counts();
        if (cc.chars + cc.free === 0 || E.t >= CFG.ROUND_END_WAIT) finish('done');
      } else if (E.kind === 'hearts' || E.kind === 'bomb') {
        if (E.t >= CFG.HEARTS_FADE) { G.objs.length = 0; finish('over'); }
      }
    }
  };

  /* ================= 绘制 ================= */
  G.draw = function (ctx, now) {
    var objs = G.objs, fade = 1, red = KG.reduced();
    if (G.ending && (G.ending.kind === 'hearts' || G.ending.kind === 'bomb')) fade = 1 - U.ease.inQuad(U.clamp(G.ending.t / CFG.HEARTS_FADE, 0, 1));
    evtDraw(ctx, now, fade, red);              // 事件的格子、标题、彩虹尾巴:画在果冻后面
    spellDraw(ctx, now, fade, red);            // 拼一拼:上方的 emoji 和盘子,也画在果冻后面
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i];
      if (o.dead) continue;
      ctx.save();
      ctx.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * fade;
      ctx.translate(o.x, o.y);
      if (o.type === 'bomb') {
        var bs = o.burst >= 0 ? 1 + 0.35 * U.ease.outCubic(Math.min(1, o.burst / 0.12)) : Math.min(1, 0.35 + 0.65 * o.age / 0.18);
        ctx.scale(bs, bs);
        SP.drawBomb(ctx, o.R, o.age, o.burst >= 0);
        ctx.restore();
        continue;
      }
      o.tex.used = now;
      var w = (red || !o.wobAmp) ? 0 : o.wobAmp * Math.sin(Math.PI * 2 * o.wobT / 0.33) * Math.exp(-o.wobT / o.wobTau);
      if (o.type === 'char') {
        var ap = o.age < 0.18 ? 0.35 + 0.65 * (red ? o.age / 0.18 : U.ease.outBack(o.age / 0.18)) : 1;
        if (o.age < 0.08) ctx.globalAlpha *= o.age / 0.08;
        if (o.findTarget) {
          ctx.save();
          ctx.rotate(now * 60 * DEG); ctx.setLineDash([16, 12]);
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,209,102,0.8)';
          ctx.beginPath(); ctx.arc(0, 0, o.S * 0.65 * ap, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
        if (o.shiny) {                           // 闪亮果冻:4 颗小四角星绕字公转(减弱动效时静止)
          var SH = CFG.SHINY, sph = red ? Math.PI / 4 : shinyPhase(o), srr = o.S * SH.ORBIT_R * ap;
          ctx.fillStyle = SH.COLOR;
          for (var si = 0; si < SH.ORBIT_N; si++) {
            var san = sph + si * Math.PI * 2 / SH.ORBIT_N;
            ctx.beginPath(); U.star4(ctx, Math.cos(san) * srr, Math.sin(san) * srr * 0.9, SH.STAR_R, SH.STAR_R * 0.44, san); ctx.fill();
          }
        }
        ctx.rotate(o.ang);
        ctx.scale(ap * (1 + w), ap * (1 - w));
        ctx.drawImage(o.tex.canvas, o.tex.ox, o.tex.oy, o.tex.w, o.tex.h);
      } else {
        ctx.rotate(o.ang);
        if (o.flyS) ctx.scale(o.flyS, o.flyS);
        if (o.dying !== undefined) { var ds = 1 - U.ease.inQuad(Math.min(1, o.dying / CFG.POWDER_SHRINK)); ctx.scale(ds, ds); }
        else if (w) ctx.scale(1 + w, 1 - w);
        if (o.bake) {
          ctx.drawImage(o.bake.canvas, o.bake.x - o.cx, o.bake.y - o.cy, o.bake.w, o.bake.h);
        } else {
          var p = o.poly;
          ctx.beginPath();
          for (var k = 0; k < p.length; k++) { if (k === 0) ctx.moveTo(p[k].x - o.cx, p[k].y - o.cy); else ctx.lineTo(p[k].x - o.cx, p[k].y - o.cy); }
          ctx.closePath(); ctx.clip();
          ctx.drawImage(o.tex.canvas, o.tex.ox - o.cx, o.tex.oy - o.cy, o.tex.w, o.tex.h);
        }
      }
      ctx.restore();
    }
    pwDraw(ctx, now, fade);
  };

  /* ================= 道具(礼物泡泡) =================
   * 掉落:连击每到 5 的倍数、连续切中每满 6 个整字符各判定一次;冷却、同屏上限、开局保护见 CFG.POWER。
   * 泡泡不在 G.objs 里:不占名额、不参与连击、不受嘭嘭球影响;飘走没有任何惩罚。 */
  var PW = CFG.POWER, EV = CFG.EVENT;
  function pwReset() {
    G.pw = {
      bubble: null, lastDrop: -99, lastKind: null, streak: 0, got: 0, tint: 0,
      act: { slow: 0, big: 0, double: 0, shield: 0 },        // 持续类道具的剩余秒数
      rain: null,                                             // 果冻雨:{ list, i, t }
      owed: null,                                             // 欠掉落:{ why, p }
      log: [], rolls: []                                      // 调试与自动化测试用
    };
  }
  function pwClear() { if (!G.pw) return; G.pw.bubble = null; G.pw.rain = null; G.pw.act = { slow: 0, big: 0, double: 0, shield: 0 }; }
  function pwOn(kind) { return !!G.pw && G.pw.act[kind] > 0; }
  function pwEnabled() { return G.mode !== 'find' && G.mode !== 'spell' && KG.store.data.settings.powerups !== false; }
  function pwKinds() { return G.mode === 'auto' ? PW.AUTO : (G.mode === 'baby' ? PW.PLAIN : PW.ORDER); }
  function pwNote(list, e) { list.push(e); if (list.length > 300) list.shift(); }
  pwReset();

  /* 一刀之后:看连击里程碑和连续切中 */
  function pwAfterCut(whole, up) {
    var k = PW.DIFF_K[G.diff] === undefined ? 1 : PW.DIFF_K[G.diff];
    if (whole && G.pw.owed && G.t - G.pw.lastDrop >= PW.COOLDOWN && !G.pw.bubble && !G.evt) {   // 补判上次落在冷却里的那一次
      var ow = G.pw.owed; G.pw.owed = null;
      pwRoll('owed', ow.p);
      if (G.pw.bubble) { G.pw.streak++; return; }
    }
    if (whole) {
      G.pw.streak++;
      if (G.pw.streak % PW.STREAK_N === 0) pwRoll('streak', Math.min(1, PW.STREAK_P * k));
    }
    if (up && G.combo > 0 && G.combo % PW.COMBO_STEP === 0) {
      var tier = G.combo / PW.COMBO_STEP;
      pwRoll('combo', Math.min(1, PW.COMBO_P[Math.min(tier, PW.COMBO_P.length) - 1] * k));
    }
  }
  function pwRoll(why, p) {
    if (!pwEnabled() || !G.running || G.ending) return;
    if (G.evt) return;                                       // 局内事件期间不生成泡泡
    if (G.t < PW.SAFE_TIME) return;
    if (G.t - G.pw.lastDrop < PW.COOLDOWN) {                 // 判定点落在冷却里:记一次"欠掉落"(最多 OWE_MAX 次)
      if (PW.OWE_MAX > 0 && !G.pw.owed && why !== 'owed') { G.pw.owed = { why: why, p: p, t: G.t }; pwNote(G.pw.log, { t: G.t, ev: 'owe', why: why }); }
      return;
    }
    if (G.pw.bubble && PW.MAX_ON_SCREEN <= 1) return;
    var hit = Math.random() < p;
    pwNote(G.pw.rolls, { t: G.t, why: why, p: p, hit: hit, combo: G.combo, streak: G.pw.streak });
    if (hit) pwSpawn(pwPick(), why);
  }
  /* 带权重随机;同一种不连出两次;满心时爱心的权重降低 */
  function pwPick() {
    var kinds = pwKinds(), bag = [], sum = 0, i;
    for (i = 0; i < kinds.length; i++) {
      var id = kinds[i], it = PW.ITEMS[id], w = it.w;
      if (id === G.pw.lastKind) continue;
      if (id === 'heart' && G.hearts >= G.D.HEARTS && it.wFull !== undefined) w = it.wFull;
      if (w > 0) { bag.push([id, w]); sum += w; }
    }
    var r = Math.random() * sum;
    for (i = 0; i < bag.length; i++) { r -= bag[i][1]; if (r <= 0) return bag[i][0]; }
    return bag.length ? bag[bag.length - 1][0] : kinds[0];
  }
  function pwSpawn(kind, why, x, y) {
    var B = PW.BUBBLE;
    var b = {
      kind: kind, x0: x === undefined ? U.rand(B.X[0], B.X[1]) : x, yT: y === undefined ? U.rand(B.Y[0], B.Y[1]) : y,
      y0: kb.top() - 6, t: 0, stay: G.diff === 'baby' ? B.STAY_BABY : B.STAY, ph: U.rand(0, 6.28), x: 0, y: 0, a: 0
    };
    pwPlace(b);
    G.pw.bubble = b; G.pw.lastDrop = G.t; G.pw.lastKind = kind;
    pwNote(G.pw.log, { t: G.t, ev: 'drop', kind: kind, why: why || 'force' });
    snd.sfx('item', { pan: pan(b.x0) });
    return b;
  }
  function pwPlace(b) {                              // 按存在时间算出位置和透明度
    var B = PW.BUBBLE, t = b.t;
    b.x = b.x0 + B.SWAY * Math.sin(Math.PI * 2 * t / B.SWAY_PERIOD + b.ph);
    if (t < B.RISE) { b.y = b.y0 + (b.yT - b.y0) * U.ease.outCubic(t / B.RISE); b.a = Math.min(1, t / 0.3); }
    else if (t < B.RISE + b.stay) { b.y = b.yT + B.BOB * Math.sin(Math.PI * 2 * (t - B.RISE) / B.BOB_PERIOD); b.a = 1; }
    else { var u = Math.min(1, (t - B.RISE - b.stay) / B.LEAVE); b.y = b.yT - B.LEAVE_DY * U.ease.inQuad(u); b.a = 1 - u; }
  }
  function pwHit(segs) {
    var b = G.pw.bubble;
    if (!b || G.ending || !segs.length) return;
    var r = PW.BUBBLE.R * PW.BUBBLE.HIT_K;
    for (var i = 0; i < segs.length; i++) {
      if (U.segHitsCircle(segs[i].x0, segs[i].y0, segs[i].x1, segs[i].y1, b.x, b.y, r)) { pwPop(b); return; }
    }
  }
  function pwName(kind) { return KG.t('pw.' + kind); }
  /* 道具名只用预先生成的朗读片段;没有片段就不读(不退回系统语音) */
  function pwSay(kind) {
    var lang = KG.i18n.lang(), text = pwName(kind), V = KG.VOICE;
    var key = String(text).toLowerCase();
    if (!V || !V[lang] || !Object.prototype.hasOwnProperty.call(V[lang], key)) return;
    snd.say(text, { lang: lang, priority: 'task' });
  }
  function pwAddScore(n, x, y, col) {
    if (pwOn('double')) n *= PW.ITEMS.double.k;
    G.score += n;
    if (!G.hideScore()) fx.score(x, y, n, col);
  }
  function pwPop(b) {
    var it = PW.ITEMS[b.kind], col = { main: it.color, light: '#FFFFFF', dark: it.color };
    G.pw.bubble = null; G.pw.got++;
    pwNote(G.pw.log, { t: G.t, ev: 'pop', kind: b.kind });
    snd.sfx('itemGet', { pan: pan(b.x) });
    fx.stars(b.x, b.y, fx.n(18, 8), PW.DOT_COLORS, 160, 380, 5, 10, 0.5, 0.9, 0.5, 240);
    if (!KG.reduced()) fx.ring(b.x, b.y, PW.POP_RING.R, PW.POP_RING.DUR, it.color, 7, 0.8);     // 一圈道具色气浪(纯装饰)
    if (it.dur) G.pw.act[b.kind] = it.dur;                      // 持续类:同类再得只刷新时长,不叠加(先生效,浮字好避开 HUD 图标条)
    fx.itemText(b.x, b.y, it.icon, pwName(b.kind), it.color);
    fx.subtitle(it.icon + ' ' + pwName(b.kind), it.color);
    pwSay(b.kind);
    if (it.dur) return;
    if (b.kind === 'heart') {
      if (G.D.HEARTS > 0 && G.hearts < G.D.HEARTS) { G.hearts++; snd.sfx('collect'); }
      else pwAddScore(it.bonus, b.x, b.y, col);                 // 已满:改为加分
    } else if (b.kind === 'rain') {
      G.pw.rain = { list: pwRainList(it.count), i: 0, t: 0 };
    } else if (b.kind === 'fireworks') pwFireworks(b, it, col);
  }
  /* 果冻雨的字母:紧凑键盘只取当前页上的(当前页没有字母就取这一页能抛的键),避免翻页 */
  function pwRainList(n) {
    var pool = [], i, onScreen = {};
    for (i = 0; i < G.objs.length; i++) if (!G.objs[i].dead && G.objs[i].type === 'char') onScreen[G.objs[i].spec.id] = 1;
    if (kb.compact) {
      var es = kb.pageEntries(), any = [];
      for (i = 0; i < es.length; i++) {
        var e = es[i];
        if (e.pageKey || !e.throws) continue;
        var sp = I.spec(KG.KEYS[e.code], !!e.shiftE);
        if (!sp || !sp.launch || !ageAllows(sp.id)) continue;
        any.push(sp);
        if (sp.letter) pool.push(sp);
      }
      if (!pool.length) pool = any;
    }
    if (!kb.compact || !pool.length) {
      for (i = 0; i < 26; i++) { var s2 = I.byId(String.fromCharCode(65 + i)); if (s2 && s2.launch) pool.push(s2); }
    }
    var fresh = pool.filter(function (q) { return !onScreen[q.id]; });
    if (fresh.length >= n) pool = fresh;
    pool = pool.slice();
    var out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }
  function pwFireworks(b, it, col) {
    var list = [], i;
    for (i = 0; i < G.objs.length; i++) { var q = G.objs[i]; if (!q.dead && q.type === 'char' && !q.safe) list.push(q); }
    if (!list.length) {                                          // 场上没有整字符:加分 + 一小团烟花
      pwAddScore(it.bonus, b.x, b.y, col);
      fx.stars(b.x, b.y - 30, fx.n(30, 10), PW.DOT_COLORS, 200, 460, 5, 11, 0.6, 1.0, 0.5, 240);
      return;
    }
    for (i = 0; i < list.length; i++) {
      var o = list[i], a = U.rand(0, Math.PI * 2), dx = Math.cos(a), dy = Math.sin(a), L = o.R + 20;
      fx.stars(o.x, o.y, fx.n(10, 4), PW.DOT_COLORS, 160, 380, 5, 10, 0.5, 0.9, 0.5, 240);
      cut(o, { x0: o.x - dx * L, y0: o.y - dy * L, x1: o.x + dx * L, y1: o.y + dy * L, speed: it.speed, dx: dx, dy: dy });   // 真实切分,按正常规则计分
    }
  }
  function pwUpdate(dt) {
    var S = G.pw, B = PW.BUBBLE, k;
    for (k in S.act) if (S.act[k] > 0) { S.act[k] -= dt; if (S.act[k] <= 0) { S.act[k] = 0; pwNote(S.log, { t: G.t, ev: 'end', kind: k }); if (!G.ending) snd.sfx('itemEnd'); } }
    S.tint += ((S.act.slow > 0 ? 1 : 0) - S.tint) * Math.min(1, dt * 4);     // 蓝色晕影缓缓进出,不闪
    var b = S.bubble;
    if (b) {
      b.t += dt;
      if (G.ending || b.t >= B.RISE + b.stay + B.LEAVE) { S.bubble = null; pwNote(S.log, { t: G.t, ev: 'gone', kind: b.kind }); }   // 飘走:没有任何惩罚
      else pwPlace(b);
    }
    var R = S.rain;
    if (R) {
      if (G.ending) { S.rain = null; return; }
      R.t -= dt;
      if (R.t <= 0) {
        if (R.i < R.list.length) { launch(R.list[R.i], G.D, { free: true, quiet: R.i > 0 }); R.i++; R.t = PW.ITEMS.rain.gap; }
        if (R.i >= R.list.length) S.rain = null;
      }
    }
  }
  /* HUD 用:生效中的持续类道具 [{kind, icon, color, left, frac}] */
  G.pwActive = function () {
    var out = [];
    if (!G.pw || !G.running) return out;
    for (var i = 0; i < PW.ORDER.length; i++) {
      var k = PW.ORDER[i], it = PW.ITEMS[k];
      if (it.dur && G.pw.act[k] > 0) out.push({ kind: k, icon: it.icon, color: it.color, left: G.pw.act[k], frac: G.pw.act[k] / it.dur, ending: G.pw.act[k] <= PW.END_WARN });
    }
    return out;
  };
  G.shielded = function () { return pwOn('shield') && G.running; };
  function pwDraw(ctx, now, fade) {
    var S = G.pw, b = S && S.bubble, B = PW.BUBBLE, red = KG.reduced(), i;
    if (b && b.a > 0) {
      var it = PW.ITEMS[b.kind], R = B.R;
      var pulse = red ? 1 : 1 + 0.04 * Math.sin(now * Math.PI * 2 / 1.4);
      var pop = b.t < 0.25 ? 0.5 + 0.5 * (red ? b.t / 0.25 : U.ease.outBack(b.t / 0.25)) : 1;
      ctx.save();
      ctx.globalAlpha = b.a * fade;
      ctx.translate(b.x, b.y); ctx.scale(pulse * pop, pulse * pop);
      var g = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 1.7);          // 柔光
      g.addColorStop(0, U.rgba ? U.rgba(it.color, 0.45) : it.color); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2);                       // 半透明泡泡
      var g2 = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
      g2.addColorStop(0, 'rgba(255,255,255,0.55)'); g2.addColorStop(0.6, 'rgba(255,255,255,0.20)'); g2.addColorStop(1, 'rgba(255,255,255,0.34)');
      ctx.fillStyle = g2; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      ctx.font = Math.round(R * 1.05) + 'px ' + SP.EMOJI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000'; ctx.fillText(it.icon, 0, R * 0.06);
      ctx.beginPath(); ctx.ellipse(-R * 0.42, -R * 0.5, R * 0.26, R * 0.13, -0.6, 0, Math.PI * 2);   // 高光
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
      var rot = red ? 0 : now * B.DOT_SPIN * DEG;                              // 外圈缓慢旋转的彩色光点
      for (i = 0; i < B.DOTS; i++) {
        var a = rot + i * Math.PI * 2 / B.DOTS;
        ctx.beginPath(); ctx.arc(Math.cos(a) * (R + 14), Math.sin(a) * (R + 14), B.DOT_R, 0, Math.PI * 2);
        ctx.fillStyle = PW.DOT_COLORS[i % PW.DOT_COLORS.length]; ctx.fill();
      }
      ctx.restore();
    }
    if (S && S.tint > 0.01) {                                                  // 慢慢来:很淡的蓝色边缘晕影(透明度 ≤ 0.2,缓进缓出)
      var al = PW.SLOW_TINT * S.tint * fade, W = CFG.W, H = CFG.H, c0 = 'rgba(140,200,255,' + al.toFixed(3) + ')', c1 = 'rgba(140,200,255,0)', lg, E = 130;
      lg = ctx.createLinearGradient(0, 0, 0, E); lg.addColorStop(0, c0); lg.addColorStop(1, c1); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, E);
      lg = ctx.createLinearGradient(0, H, 0, H - E); lg.addColorStop(0, c0); lg.addColorStop(1, c1); ctx.fillStyle = lg; ctx.fillRect(0, H - E, W, E);
      lg = ctx.createLinearGradient(0, 0, E, 0); lg.addColorStop(0, c0); lg.addColorStop(1, c1); ctx.fillStyle = lg; ctx.fillRect(0, 0, E, H);
      lg = ctx.createLinearGradient(W, 0, W - E, 0); lg.addColorStop(0, c0); lg.addColorStop(1, c1); ctx.fillStyle = lg; ctx.fillRect(W - E, 0, E, H);
    }
  }
  /* ================= 局内事件(彩虹时刻、数到五) =================
   * 同一时间只有一个;和礼物泡泡互斥(事件期间不掉泡泡,有泡泡或果冻雨时不开事件);每局最早 FIRST 秒,两次间隔至少 GAP 秒;找一找不出。 */
  function evtReset() { G.evt = null; G.evtNext = EV.FIRST + U.rand(0, EV.JITTER); G.evtLast = null; G.evtLog = []; }
  function evtKinds() {
    var out = [];
    for (var k in EV.MODES) if (EV.MODES[k].indexOf(G.mode) >= 0) out.push(k);
    return out;
  }
  function evtY() { return fx.comboY + EV.COUNT.DY; }
  function evtDur(kind, keys) { return kind === 'rainbow' ? keys.length * EV.RAINBOW.STEP : (G.mode === 'baby' ? EV.COUNT.TIME_BABY : EV.COUNT.TIME); }
  /* 彩虹时刻用的一行键:完整键盘取数字行或三行字母之一;紧凑键盘取当前页上够长的一行 */
  function rainbowRow() {
    var rows = [], i;
    if (kb.compact) {
      var by = {}, es = kb.pageEntries();
      for (i = 0; i < es.length; i++) { var e = es[i]; if (e.pageKey || !e.throws || !e.rect) continue; (by[e.rect.y] = by[e.rect.y] || []).push({ code: e.code, shift: !!e.shiftE, x: e.rect.x }); }
      for (var y in by) rows.push(by[y]);
    } else {
      ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach(function (str) {
        var r = [];
        str.split('').forEach(function (c) { var sp = I.byId(c); if (sp && sp.rect && sp.launch) r.push({ code: sp.code, shift: false, x: sp.rect.x }); });
        rows.push(r);
      });
    }
    rows = rows.filter(function (r) { return r.length >= EV.RAINBOW.MIN_KEYS; });
    if (!rows.length) return null;
    var row = U.pick(rows);
    row.sort(function (a, b) { return a.x - b.x; });
    return row;
  }
  function evtStart(kind) {
    var E = { kind: kind, t: 0, phase: 'run', n: 0, outT: 0 }, name = KG.t('evt.' + kind);
    if (kind === 'rainbow') {
      E.keys = rainbowRow();
      if (!E.keys) return null;
      E.hit = {}; E.page = kb.page;
    } else E.fills = [];
    E.dur = evtDur(kind, E.keys);
    G.evt = E; G.evtLast = kind;
    pwNote(G.evtLog, { t: G.t, ev: 'start', kind: kind, dur: E.dur });
    fx.subtitle((kind === 'rainbow' ? '🌈 ' : '🖐 ') + name, '#FFF3B0');
    snd.sfx('task');
    sayClip(KG.t('say.evt.' + kind));          // 没有片段就不读
    return E;
  }
  function evtEnd(E, full) {
    if (E.phase !== 'run') return;
    E.phase = 'out'; E.outT = 0; E.full = !!full;
    G.evtNext = G.t + EV.GAP + U.rand(0, EV.JITTER);
    pwNote(G.evtLog, { t: G.t, ev: 'end', kind: E.kind, n: E.n, full: !!full });
    var y = evtY();
    if (E.kind === 'rainbow') {
      if (E.n > 0) {
        fx.subtitle('🌈 ' + KG.t(E.n === 1 ? 'evt.rainbow.one' : 'evt.rainbow.done', { n: E.n }), '#FFF3B0');
        snd.sfx('correct');
        sayClip(KG.t('say.praise'));
      }
    } else if (full) {                         // 数满了:一个小烟花
      fx.stars(640, y, fx.n(30, 10), PW.DOT_COLORS, 200, 460, 5, 11, 0.6, 1.0, 0.5, 240);
      fx.subtitle('🎉 ' + KG.t('evt.count.done'), '#FFF3B0');
      snd.sfx('correct');
      sayClip(KG.t('say.praise'));
    } else if (E.n > 0) {                      // 没数满:少量纸屑,不提示失败
      fx.stars(640, y, fx.n(8, 3), PW.DOT_COLORS, 80, 200, 5, 8, 0.6, 0.9, 0.6, 180);
      fx.subtitle(KG.t('evt.count.part', { n: E.n }), '#FFF3B0');
    }
  }
  function evtUpdate(dt) {
    var E = G.evt;
    if (E) {
      if (G.ending) { G.evt = null; return; }
      if (E.phase === 'run') { E.t += dt; if (E.t >= E.dur) evtEnd(E, false); }
      else { E.outT += dt; if (E.outT >= EV.COUNT.STAY) G.evt = null; }
      return;
    }
    if (G.mode === 'find' || G.mode === 'spell' || G.ending || G.t < G.evtNext) return;
    if (G.pw.bubble || G.pw.rain) return;                     // 有礼物泡泡、果冻雨时不开事件
    var kinds = evtKinds();
    if (!kinds.length) { G.evtNext = Infinity; return; }
    var kind = kinds.length > 1 ? U.pick(kinds.filter(function (k) { return k !== G.evtLast; })) : kinds[0];
    if (G.D.ROUND_TIME > 0 && G.t + evtDur(kind, { length: 10 }) + EV.TAIL > G.D.ROUND_TIME) { G.evtNext = Infinity; return; }   // 快结束了:不再开
    if (!evtStart(kind)) G.evtNext = G.t + 5;
  }
  /* 按键抛出时:彩虹时刻里按到当前亮着的键 → 这颗果冻拖彩虹尾巴、得分 ×2(每个键只算一次) */
  function evtOnThrow(o, spec) {
    var E = G.evt;
    if (!o || !E || E.kind !== 'rainbow' || E.phase !== 'run') return;
    var i = Math.floor(E.t / EV.RAINBOW.STEP), k = E.keys[i];
    if (!k || E.hit[i] || k.code !== spec.code || !!k.shift !== !!spec.shift) return;
    E.hit[i] = 1; E.n++;
    o.root.rainbow = true; o.rainbow = true; o.trail = [];
    snd.sfx('star', { pan: pan(o.x) });
    pwNote(G.evtLog, { t: G.t, ev: 'rainbow-hit', id: spec.id, i: i });
  }
  /* 切开一个整字符时:数到五填一格并读数字(只用片段) */
  function evtOnSlice(spec) {
    var E = G.evt;
    if (!E || E.kind !== 'count' || E.phase !== 'run' || E.n >= EV.COUNT.N) return;
    E.n++; E.fills.push({ color: spec.color.main, t: E.t });
    var num = I.byId(String(E.n));
    if (num) { var sp = I.speech(num); snd.say(sp.text, { lang: sp.lang, priority: 'task', clipOnly: true }); }
    snd.sfx('star');
    pwNote(G.evtLog, { t: G.t, ev: 'count', n: E.n, id: spec.id });
    if (E.n >= EV.COUNT.N) evtEnd(E, true);
  }
  function evtDraw(ctx, now, fade, red) {
    var E = G.evt, i, R = EV.RAINBOW, C = EV.COUNT;
    // 彩虹尾巴(事件结束后,还在飞的彩虹果冻照样拖着)
    for (i = 0; i < G.objs.length; i++) {
      var o = G.objs[i];
      if (o.dead || !o.rainbow || o.type !== 'char') continue;
      ctx.save();
      ctx.lineCap = 'round';
      if (red) {                               // 减弱动效:静态的彩色描边
        for (var a = 0; a < R.COLORS.length; a++) {
          ctx.beginPath(); ctx.arc(o.x, o.y, o.S * 0.62, a * Math.PI * 2 / R.COLORS.length, (a + 1) * Math.PI * 2 / R.COLORS.length);
          ctx.lineWidth = 6; ctx.strokeStyle = R.COLORS[a]; ctx.globalAlpha = 0.8 * fade * (o.alpha === undefined ? 1 : o.alpha); ctx.stroke();
        }
      } else if (o.trail && o.trail.length >= 2) {
        var T = o.trail.concat([o.x, o.y]), n = T.length / 2, w = Math.max(4, o.S * 0.045);
        for (var c = 0; c < R.COLORS.length; c++) {
          var off = (c - (R.COLORS.length - 1) / 2) * w;
          ctx.strokeStyle = R.COLORS[c]; ctx.lineWidth = w + 0.5; ctx.lineCap = 'butt';
          for (var k = 1; k < n; k++) {
            var x0 = T[k * 2 - 2], y0 = T[k * 2 - 1], x1 = T[k * 2], y1 = T[k * 2 + 1], dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy) || 1;
            var nx = -dy / l * off, ny = dx / l * off;
            ctx.globalAlpha = 0.9 * (k / n) * fade;
            ctx.beginPath(); ctx.moveTo(x0 + nx, y0 + ny); ctx.lineTo(x1 + nx, y1 + ny); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
    if (!E) return;
    var y = evtY(), al = (E.phase === 'out' ? Math.max(0, 1 - E.outT / C.STAY) : Math.min(1, E.t / 0.3)) * fade;
    if (al <= 0) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var titleA = E.phase === 'run' ? U.clamp((2.6 - E.t) / 0.4, 0, 1) : 0;      // 事件名:开始后显示约 2.5 秒
    if (E.kind === 'count') {
      var S = C.SLOT, W = C.N * S + (C.N - 1) * C.GAP, x0s = 640 - W / 2;
      for (i = 0; i < C.N; i++) {
        var f = E.fills[i], cx = x0s + i * (S + C.GAP) + S / 2, sc = 1;
        if (f && !red) { var ft = (E.t - f.t) / 0.22; if (E.phase === 'run' && ft < 1) sc = 1 + 0.25 * Math.sin(Math.PI * U.clamp(ft, 0, 1)); }
        ctx.save();
        ctx.translate(cx, y); ctx.scale(sc, sc);
        ctx.globalAlpha = al * (f ? 0.95 : 0.7);
        U.rr(ctx, -S / 2, -S / 2, S, S, 12);
        ctx.fillStyle = f ? f.color : 'rgba(255,255,255,0.10)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = f ? '#FFFFFF' : 'rgba(255,255,255,0.55)'; ctx.stroke();
        if (f) { ctx.font = SP.font(30, 'num'); ctx.fillStyle = '#1E2152'; ctx.fillText(String(i + 1), 0, 2); }
        ctx.restore();
      }
      if (G.mode !== 'baby' && E.phase === 'run') {            // 剩余时间:格子下面一条细线(匀速缩短,不闪)
        var fr = U.clamp(1 - E.t / E.dur, 0, 1);
        ctx.globalAlpha = al * 0.6;
        U.rr(ctx, x0s, y + S / 2 + 10, W, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
        if (fr > 0.01) { U.rr(ctx, x0s, y + S / 2 + 10, Math.max(6, W * fr), 6, 3); ctx.fillStyle = '#FFD166'; ctx.fill(); }
      }
      if (titleA > 0) { ctx.globalAlpha = al * titleA; ctx.font = SP.uiFont(28); fx.strokeFill(ctx, KG.t('evt.count'), 640, y + S / 2 + 44, '#FFF3B0', '#1E2152', 6); }
    } else if (titleA > 0) {
      ctx.globalAlpha = al * titleA; ctx.font = SP.uiFont(40);
      fx.strokeFill(ctx, KG.t('evt.rainbow'), 640, y, '#FFF3B0', '#1E2152', 8);
    }
    ctx.restore();
  }
  /* 测试与调试用:立即开始一个事件 */
  G.evtForce = function (kind) { if (!G.running || G.evt) return null; return evtStart(kind); };

  /* 测试与调试用:强制掉落一个道具(可指定位置,直接进入停留阶段) */
  G.pwForce = function (kind, x, y) {
    if (!G.running || !PW.ITEMS[kind]) return null;
    var b = pwSpawn(kind, 'force', x, y);
    if (x !== undefined) { b.t = PW.BUBBLE.RISE; b.ph = 0; pwPlace(b); }
    return b;
  };

  /* 测试与调试用:手动抛出 */
  G.debugThrow = function (code, shift) {
    var key = (KG.KEYS || {})[code];
    return key ? G.press(key, !!shift) : 'ignored';
  };
})();
