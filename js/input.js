/* input.js —— 键盘与指针输入(01 第 2.1、5 节)。
 * 键盘:只认 event.code;忽略 repeat 并自带"已按下集合";修饰键穿透;Shift 单击松开时抛出;
 *       不读 event.key / keyCode / isComposing,所以输入法开着(key 为 "Process"、keyCode 为 229)也照常。
 * 鼠标:不用按下,相邻两次位置连成线段交给引擎求交;刀速取最近 80ms;离开窗口或间隔超过 100ms 断开轨迹。
 * 触屏(含触控笔):按住拖动才切,每根手指一条独立轨迹;起点落在虚拟键盘的键上算按键(不出刀光),
 *       走和实体键盘同一套规则;Shift 为一次性上档(粘滞);紧凑键盘的翻页键只翻页。
 * 输入方式:inp.mode 跟随最近一次输入('touch' | 'desk'),提示文案和悬停效果随之切换。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, kb = KG.kb, G = KG.game, snd = KG.snd, fx = KG.fx, I = KG.items;

  var down = {};                 // 已按下集合
  var shiftRec = {};             // code -> {t, clean}
  var MENU_BLOCK = { Tab: 1, Space: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Backspace: 1, Quote: 1, Slash: 1 };
  var PASS_MODS = { ControlLeft: 1, ControlRight: 1, AltLeft: 1, AltRight: 1, MetaLeft: 1, MetaRight: 1, CapsLock: 1 };

  var keyTouch = {};             // pointerId -> 这根手指按着的虚拟键 {code, shift}
  var inp = KG.input = {
    trail: [], head: null, speed: 0, lastMove: -9, dust: 0,       // 鼠标的那条轨迹(inp 自身就是一条 stroke)
    touches: {},                                                  // pointerId -> 手指的轨迹 {trail, head, speed, lastMove, dust}
    mode: 'desk',                                                 // 最近一次输入方式:'touch' | 'desk'
    clearKeys: function () { down = {}; shiftRec = {}; keyTouch = {}; kb.clear(); },
    breakTrail: function () { breakMouse(); inp.touches = {}; },
    resetTrail: function () {
      inp.trail = []; inp.speed = 0;
      for (var id in inp.touches) { inp.touches[id].trail = []; inp.touches[id].speed = 0; }
    },
    /* 所有正在画的轨迹(鼠标 + 每根手指) */
    strokes: function () {
      var out = [inp];
      for (var id in inp.touches) out.push(inp.touches[id]);
      return out;
    },
    /* 当前最快的刀速(lu/s);超过 0.1s 没动的不算 */
    liveSpeed: function () {
      var now = U.now(), v = 0, list = inp.strokes();
      for (var i = 0; i < list.length; i++) if (now - list[i].lastMove < 0.1 && list[i].speed > v) v = list[i].speed;
      return v;
    },
    /* 是不是触屏设备(主指针是手指):决定横屏提示、紧凑键盘、"窗口太小"规则。不看 UA */
    touchDevice: function () {
      try { if (window.matchMedia) return window.matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
      return (navigator.maxTouchPoints || 0) > 0;
    }
  };
  function breakMouse() { inp.trail = []; inp.speed = 0; inp.head = null; }
  function setMode(m) {
    if (inp.mode === m) return;
    inp.mode = m;
    try { document.documentElement.classList.toggle('touch', m === 'touch'); } catch (e) { /* ignore */ }
    if (KG.ui && KG.ui.inputModeChanged) KG.ui.inputModeChanged();
  }
  inp.setMode = setMode;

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
      if (!e.virtual) app.unlock('keydown');
      if (!(e.metaKey || e.ctrlKey || e.altKey)) {
        if (MENU_BLOCK[code]) e.preventDefault();
        down[code] = true;
        app.bootDone();
      }
      return;
    }
    if (!e.virtual) app.unlock('keydown');          // 虚拟键来自触摸的按下,不算用户激活:触摸在抬起时解锁
    if (!e.virtual) {
      setMode('desk');
      if (kb.sticky) { kb.sticky = false; kb.shiftHeld = !!e.shiftKey; }     // 用上实体键盘:屏幕上的一次性上档作废
    }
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
      if (G.mode === 'find' || G.mode === 'spell') {               // 拼一拼同样:Shift 不抛、不算错。找一找:目标是 Shift 时按下即算;否则 Shift 不算错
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
      if (I.isMacPlatform && !(e.metaKey || e.ctrlKey || e.altKey) && U.now() - capsAt > 0.4) capsPress(key);   // 紧跟 keydown 的 keyup 是同一次按键(外接键盘),不重复算
      return;
    }
    delete down[code];
    kb.up(code);
    if (code === 'MetaLeft' || code === 'MetaRight') { down = {}; shiftRec = {}; kb.clear(); return; }
    if (key && key.special === 'shiftTap') {
      kb.shiftHeld = !!e.shiftKey || kb.sticky;
      var rec = shiftRec[code];
      delete shiftRec[code];
      if (rec && rec.clean && U.now() - rec.t <= CFG.SHIFT_TAP && KG.app.state === 'playing' && G.mode !== 'find' && G.mode !== 'spell') {
        var r = G.press(key, false);
        if (r === 'thrown') kb.flash(code, 'throw', 0.18); else if (r === 'rejected') kb.flash(code, 'reject', 0.18);
      }
    }
  }

  /* ---------- 虚拟键盘上的点按(触屏) ---------- */
  function vEvent(code, shift) { return { code: code, shiftKey: !!shift, repeat: false, virtual: true, preventDefault: function () {} }; }
  function stickyOff() { kb.sticky = false; kb.shiftHeld = false; }
  function vkeyDown(h) {
    var app = KG.app, st = app.state;
    if (h.go !== undefined) {                                      // 翻页键:只翻页,不抛东西
      kb.setPage(h.go); stickyOff(); snd.sfx('button');
      if (st === 'playing') G.noteKey();
      return false;
    }
    var key = (KG.KEYS || {})[h.code];
    if (!key) return false;
    if (key.special === 'shiftTap') {
      /* 一次性上档:点一下 Shift 进入上档(Shift 亮着、键帽换成上档字符),下一个键抛上档符号后自动退出;
       * 上档中再点一下 Shift = 取消,并按"单独点一下 Shift"抛出 ⇧(所以连点两下 Shift 就是抛 ⇧)。
       * 找一找:目标是 Shift 时点一下就算对;否则 Shift 只切换上档,不算错。主菜单:只切换,不抛。 */
      if (st === 'playing' && G.mode === 'find' && G.find && G.find.spec && G.find.spec.id === 'Shift') {
        stickyOff(); G.noteKey();
        showResult(key, G.press(key, false));
        return true;
      }
      if (!kb.sticky) {
        kb.sticky = true; kb.shiftHeld = true;
        kb.flash(h.code, 'throw', 0.18); snd.sfx('button');
        if (st === 'playing') G.noteKey();
        return false;
      }
      stickyOff();
      if (st === 'playing' && G.mode !== 'find' && G.mode !== 'spell') {
        G.noteKey();
        var r = G.press(key, false);
        kb.flash(h.code, r === 'thrown' ? 'throw' : 'reject', 0.18);
      } else { kb.flash(h.code, 'throw', 0.18); snd.sfx('button'); }
      return false;
    }
    var shift = h.shift || kb.sticky;
    onKeyDown(vEvent(h.code, shift));
    if (kb.sticky && key.throws) stickyOff();                      // 抛出一个字符后退出上档;修饰键不消耗上档
    return true;
  }
  function vkeyUp(h) {
    var key = (KG.KEYS || {})[h.code];
    if (!key || key.special === 'capsLock') return;                // CapsLock 按下时已处理,抬起不再算一次
    onKeyUp(vEvent(h.code, kb.sticky));
  }
  inp.sticky = function () { return kb.sticky; };

  /* ---------- 指针 ---------- */
  function addPoint(S, cx, cy, t) {
    var v = KG.view;
    var x = (cx - v.ox) / v.s, y = (cy - v.oy) / v.s;
    var tr = S.trail, last = tr.length ? tr[tr.length - 1] : null;
    S.head = { x: x, y: y };
    S.lastMove = t;
    if (!last || t - last.t > CFG.CUT.TRAIL_BREAK) {            // 新轨迹:不与旧点连线
      S.trail = [{ x: x, y: y, t: t }]; S.speed = 0;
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
    S.speed = len / Math.max(t - first.t, 0.008);
    if (KG.app.state === 'playing') {
      G.addSegment(last.x, last.y, x, y, S.speed, x - first.x, y - first.y);
      S.dust += seg;
      if (S.dust >= 36) { S.dust = 0; if (S.speed >= CFG.CUT.MIN_SPEED) fx.stardust(x, y); }
    }
  }
  function feed(S, e) {
    var list = null, now = U.now();
    try { if (e.getCoalescedEvents) list = e.getCoalescedEvents(); } catch (x) { list = null; }
    if (!list || !list.length) list = [e];
    for (var i = 0; i < list.length; i++) {
      var ev = list[i], t = ev.timeStamp / 1000;
      if (!(Math.abs(t - now) < 1)) t = now;                     // 时间戳不可信就用当前时间
      addPoint(S, ev.clientX, ev.clientY, t);
    }
  }
  function isMouse(e) { return !e.pointerType || e.pointerType === 'mouse'; }
  function onPointerMove(e) {
    if (isMouse(e)) { setMode('desk'); feed(inp, e); return; }
    var S = inp.touches[e.pointerId];
    if (S) feed(S, e);                                           // 没有按下记录的手指(起点在键或按钮上):不切
  }
  function onPointerDown(e) {
    var app = KG.app;
    if (isMouse(e)) app.unlock('pointerdown');      // 触摸的按下在 iOS 上不算用户激活:手指在 touchend / pointerup / click 里解锁
    setMode(isMouse(e) ? 'desk' : 'touch');
    if (app.state === 'boot') {
      app.bootDone();
      if (!isMouse(e)) app.focusAt = U.now();                    // 手指:这一下随后的 click 会落在刚出现的菜单卡片上,挡掉它
      return;
    }
    if (isMouse(e)) return;                                      // 鼠标:不用按下,点键盘也不算按键(电脑上的体验不变)
    if (e.target && e.target.id !== 'cv') return;                // 落在按钮、面板上的手指:交给界面
    var v = KG.view, x = (e.clientX - v.ox) / v.s, y = (e.clientY - v.oy) / v.s, st = app.state;
    if (st === 'playing' || st === 'menu') {
      var h = kb.hit(x, y);
      if (h) {                                                   // 起点在键上:这根手指是按键,全程不出刀光
        if (vkeyDown(h)) keyTouch[e.pointerId] = h;
        else keyTouch[e.pointerId] = null;
        return;
      }
    }
    var S = inp.touches[e.pointerId] = { trail: [], head: null, speed: 0, lastMove: -9, dust: 0 };
    feed(S, e);                                                  // 起点在键盘外:是一刀,滑进键盘区域也继续切
  }
  function onPointerEnd(e) {
    if (isMouse(e)) return;
    var id = e.pointerId;
    if (keyTouch[id]) vkeyUp(keyTouch[id]);
    delete keyTouch[id];
    delete inp.touches[id];                                      // 抬起:这条轨迹断开
  }

  inp.init = function () {
    window.addEventListener('keydown', onKeyDown, false);
    window.addEventListener('keyup', onKeyUp, false);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, false);
    window.addEventListener('pointerup', onPointerEnd, false);
    window.addEventListener('pointercancel', onPointerEnd, false);
    /* iOS:音频要在"手指抬起"这类手势里解锁才稳,按下、抬起、点击都试一次 */
    ['pointerup', 'touchend', 'click'].forEach(function (n) {
      window.addEventListener(n, function () { KG.app.unlock(n); }, { passive: true });
    });
    function mouseGone(e) { if (!e || isMouse(e)) breakMouse(); }
    document.documentElement.addEventListener('pointerleave', mouseGone, false);
    document.addEventListener('mouseleave', function () { breakMouse(); }, false);
    window.addEventListener('mouseout', function (e) { if (!e.relatedTarget) breakMouse(); }, false);
    window.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    /* 屏蔽系统手势:双指缩放、双击放大、长按菜单、选中文字、拖图、页面滚动与回弹 */
    ['gesturestart', 'gesturechange', 'gestureend', 'contextmenu', 'dragstart', 'selectstart', 'dblclick'].forEach(function (n) {
      document.addEventListener(n, function (e) { e.preventDefault(); }, false);
    });
    document.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
    if (inp.touchDevice()) setMode('touch');                     // 初始提示按设备猜一次,之后跟随实际输入
  };
})();
