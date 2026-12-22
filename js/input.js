/* input.js —— 键盘与指针输入(01 第 2.1、5 节)。
 * 键盘:只认 event.code;忽略 repeat 并自带"已按下集合";修饰键穿透;Shift 单击松开时抛出;
 *       不读 event.key / keyCode / isComposing,所以输入法开着(key 为 "Process"、keyCode 为 229)也照常。
 * 指针:不用按下,相邻两次位置连成线段交给引擎求交;刀速取最近 80ms;离开窗口或间隔超过 100ms 断开轨迹。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, kb = KG.kb, G = KG.game, snd = KG.snd, fx = KG.fx, I = KG.items;

  var down = {};                 // 已按下集合
  var shiftRec = {};             // code -> {t, clean}
  var MENU_BLOCK = { Tab: 1, Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Backspace: 1, Quote: 1, Slash: 1 };
  var PASS_MODS = { ControlLeft: 1, ControlRight: 1, AltLeft: 1, AltRight: 1, MetaLeft: 1, MetaRight: 1, CapsLock: 1 };

  var inp = KG.input = {
    trail: [], head: null, speed: 0, lastMove: -9,
    clearKeys: function () { down = {}; shiftRec = {}; kb.clear(); },
    breakTrail: function () { inp.trail = []; inp.speed = 0; inp.head = null; },
    resetTrail: function () { inp.trail = []; inp.speed = 0; }
  };

  function modName(key) {
    return KG.store.data.settings.lang === 'en' ? I.val(key.en) : I.val(key.zh);
  }
  function modSpeak(key) {
    var name = modName(key);
    if (!name) return;
    snd.say(name, { lang: KG.store.data.settings.lang === 'en' ? 'en' : 'zh', priority: 'modifier' });
    fx.subtitle(name, '#C9CDF2');
  }
  var capsAt = -9;
  function capsPress(key) {
    var st = KG.app.state;
    if (st !== 'playing' && st !== 'menu') return;
    dirtyShift();
    kb.flash(key.code, 'mod', CFG.CAPS_FLASH);
    if (st === 'playing') { G.noteKey(); modSpeak(key); }
  }
  function dirtyShift() { for (var c in shiftRec) if (shiftRec[c]) shiftRec[c].clean = false; }

  function onKeyDown(e) {
    var app = KG.app, st = app.state, code = e.code;
    if (st === 'boot') {
      app.unlock();
      if (!(e.metaKey || e.ctrlKey || e.altKey)) {
        if (MENU_BLOCK[code]) e.preventDefault();
        down[code] = true;
        app.bootDone();
      }
      return;
    }
    app.unlock();
    var key = (KG.KEYS || {})[code];
    if (!key) return;                                              // 不认识的键:不处理、不拦截
    if ((e.metaKey || e.ctrlKey || e.altKey) && !PASS_MODS[code]) return;   // 修饰键穿透
    var inGame = st === 'playing' || st === 'paused' || st === 'ready';
    if (inGame || MENU_BLOCK[code]) e.preventDefault();
    if (e.repeat || down[code]) return;
    if (key.special === 'capsLock') capsAt = U.now(); else down[code] = true;          // CapsLock 在 macOS 上没有成对的 keyup,不进已按下集合
    if (key.special === 'pause') { app.escape(); return; }
    if (key.special === 'block') return;
    if (st !== 'playing' && st !== 'menu') return;                 // 暂停、准备、结算、图鉴、设置、休息:键盘不响应
    var isShift = key.special === 'shiftTap';
    if (!isShift) dirtyShift();

    if (st === 'menu') {                                           // 主菜单:只亮键和出声,不触发任何入口
      if (isShift) kb.shiftHeld = true;
      if (key.special === 'capsLock') kb.flash(code, 'mod', CFG.CAPS_FLASH);
      else if (key.rect) kb.down(code, (key.throws || isShift) ? 'throw' : 'mod');
      if (key.throws || isShift) snd.sfx('launch');
      return;
    }

    G.noteKey();
    if (key.special === 'capsLock') { kb.flash(code, 'mod', CFG.CAPS_FLASH); modSpeak(key); return; }
    if (key.special === 'modifier') { kb.down(code, 'mod'); modSpeak(key); return; }
    if (isShift) {
      kb.shiftHeld = true;
      if (G.mode === 'find') {                                     // 找一找:目标是 Shift 时按下即算;否则 Shift 不算错
        var F = G.find;
        if (F && F.spec && F.spec.id === 'Shift') showResult(key, G.press(key, false));
        else kb.down(code, 'throw');
        return;
      }
      dirtyShift();
      shiftRec[code] = { t: U.now(), clean: true };
      kb.down(code, 'throw');
      return;
    }
    showResult(key, G.press(key, e.shiftKey));
  }
  function showResult(key, r) {
    if (!key.rect) return;
    if (r === 'thrown') kb.down(key.code, 'throw');
    else if (r === 'wrong') kb.flash(key.code, 'wrong', 0.3);
    else kb.down(key.code, 'reject');
  }

  function onKeyUp(e) {
    var code = e.code, key = (KG.KEYS || {})[code];
    if (key && key.special === 'capsLock') {
      // macOS:开启只发 keydown、关闭只发 keyup,所以 keyup 也当一次按下;其他平台 keydown 已处理过
      if (I.isMacPlatform && !(e.metaKey || e.ctrlKey || e.altKey) && U.now() - capsAt > 0.12) capsPress(key);   // 紧跟 keydown 的 keyup 是同一次按键(外接键盘),不重复算
      return;
    }
    delete down[code];
    kb.up(code);
    if (code === 'MetaLeft' || code === 'MetaRight') { down = {}; shiftRec = {}; kb.clear(); return; }
    if (key && key.special === 'shiftTap') {
      kb.shiftHeld = !!e.shiftKey;
      var rec = shiftRec[code];
      delete shiftRec[code];
      if (rec && rec.clean && U.now() - rec.t <= CFG.SHIFT_TAP && KG.app.state === 'playing' && G.mode !== 'find') {
        var r = G.press(key, false);
        if (r === 'thrown') kb.flash(code, 'throw', 0.18); else if (r === 'rejected') kb.flash(code, 'reject', 0.18);
      }
    }
  }

  /* ---------- 指针 ---------- */
  var touchDown = false, dustAcc = 0;
  function addPoint(cx, cy, t) {
    var v = KG.view;
    var x = (cx - v.ox) / v.s, y = (cy - v.oy) / v.s;
    var tr = inp.trail, last = tr.length ? tr[tr.length - 1] : null;
    inp.head = { x: x, y: y };
    inp.lastMove = t;
    if (!last || t - last.t > CFG.CUT.TRAIL_BREAK) {            // 新轨迹:不与旧点连线
      inp.trail = [{ x: x, y: y, t: t }]; inp.speed = 0;
      return;
    }
    if (t < last.t) t = last.t;
    var dx = x - last.x, dy = y - last.y, seg = Math.sqrt(dx * dx + dy * dy);
    if (seg < 0.01) return;
    if (seg < 4 && t - last.t < 0.03 && tr.length > 1) return;       // 抽稀:高回报率鼠标不必每个点都成段(下一段仍从上一个保留点连起,不会漏切)
    tr.push({ x: x, y: y, t: t });
    while (tr.length > 2 && t - tr[0].t > 0.32) tr.shift();
    // 最近 80ms 的轨迹长度 / 时间跨度
    var len = 0, i = tr.length - 1, first = tr[i];
    while (i > 0 && t - tr[i - 1].t <= CFG.CUT.SPEED_WINDOW) {
      len += Math.sqrt(Math.pow(tr[i].x - tr[i - 1].x, 2) + Math.pow(tr[i].y - tr[i - 1].y, 2));
      i--; first = tr[i];
    }
    if (first === tr[tr.length - 1]) { first = last; len = seg; }
    inp.speed = len / Math.max(t - first.t, 0.008);
    if (KG.app.state === 'playing') {
      G.addSegment(last.x, last.y, x, y, inp.speed, x - first.x, y - first.y);
      dustAcc += seg;
      if (dustAcc >= 36) { dustAcc = 0; if (inp.speed >= CFG.CUT.MIN_SPEED) fx.stardust(x, y); }
    }
  }
  function onPointerMove(e) {
    if (e.pointerType === 'touch' && !touchDown) return;
    var list = null, now = U.now();
    try { if (e.getCoalescedEvents) list = e.getCoalescedEvents(); } catch (x) { list = null; }
    if (!list || !list.length) list = [e];
    for (var i = 0; i < list.length; i++) {
      var ev = list[i], t = ev.timeStamp / 1000;
      if (!(Math.abs(t - now) < 1)) t = now;                     // 时间戳不可信就用当前时间
      addPoint(ev.clientX, ev.clientY, t);
    }
  }

  inp.init = function () {
    window.addEventListener('keydown', onKeyDown, false);
    window.addEventListener('keyup', onKeyUp, false);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', function (e) {
      var app = KG.app;
      app.unlock();
      if (e.pointerType === 'touch') { touchDown = true; inp.breakTrail(); }
      if (app.state === 'boot') app.bootDone();
    }, false);
    function touchEnd(e) { if (e.pointerType === 'touch') { touchDown = false; inp.breakTrail(); } }
    window.addEventListener('pointerup', touchEnd, false);
    window.addEventListener('pointercancel', touchEnd, false);
    document.documentElement.addEventListener('pointerleave', inp.breakTrail, false);
    document.addEventListener('mouseleave', inp.breakTrail, false);
    window.addEventListener('mouseout', function (e) { if (!e.relatedTarget) inp.breakTrail(); }, false);
    window.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dragstart', 'selectstart'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); }, false);
    });
  };
})();
