/* ui.js —— HTML/CSS 界面层(02 第 4、9 章):启动页、主菜单、HUD、暂停、结算、图鉴、家长设置、休息提醒、
 * 长按交互、气泡、彩纸。所有 DOM 都在 #ui 里(1280×720,由 main.js 缩放)。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, SP = KG.sprites, I = KG.items, snd = KG.snd;
  var root, G = KG.game;
  var ui = KG.ui = { sessionNew: {}, codexSel: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function S() { return KG.store.data.settings; }
  function shielded() { return U.now() - (KG.app.focusAt || -9) < CFG.FOCUS_SHIELD; }
  function isSym(ch) { return !/^[\x00-\x7f]+$/.test(ch); }

  var ICON = {
    pause: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="5" height="16" rx="2" fill="currentColor"/><rect x="14" y="4" width="5" height="16" rx="2" fill="currentColor"/></svg>',
    sndOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18.2 6.5a8 8 0 0 1 0 11"/></svg>',
    sndOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M15 5l7 14" stroke-width="2.4"/></svg>',
    fsIn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
    fsOut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5l-7 7 7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  var HEART = '<svg viewBox="0 0 24 22"><path d="M12 20.5C5.5 15 1.5 11.2 1.5 6.8A5.3 5.3 0 0 1 12 5.2 5.3 5.3 0 0 1 22.5 6.8C22.5 11.2 18.5 15 12 20.5Z" stroke-width="1.7" stroke-linejoin="round"/></svg>';
  var MODES = [
    { m: 'baby', ico: '🐌', bg: '#7EE0A1', i1: 'card.baby.1', i2: 'card.baby.2' },
    { m: 'easy', ico: '🐢', bg: '#6CC8FF', hearts: 5, bombs: 1 },
    { m: 'normal', ico: '🐇', bg: '#FFC531', hearts: 3, bombs: 2 },
    { m: 'hard', ico: '🚀', bg: '#FF8A5C', hearts: 3, bombs: 3 },
    { m: 'find', ico: '🔍', bg: '#D7CBFF', stars: 3, i2: 'card.find.2' },
    { m: 'spell', ico: '🧩', bg: '#6FE0D0', i1: 'card.spell.1', i2: 'card.spell.2' },
    { m: 'auto', ico: '☄️', bg: '#FF7EC0', i1: 'card.auto.1', i2: 'card.auto.2' }
  ];
  var t = KG.t;
  /* 静态文案:写成 <span data-i18n="key">,由 ui.applyLang 统一填字(切换语言时再填一遍) */
  function T(key, cls) { return '<span data-i18n="' + key + '"' + (cls ? ' class="' + cls + '"' : '') + '></span>'; }

  function capHtml(id, extra) {
    var sp = I.byId(id);
    if (!sp) return '';
    return '<span class="keycap ' + (isSym(sp.char) ? 'sym' : 'num') + '" style="background:' + sp.color.main + ';' + (extra || '') + '">' + esc(sp.char) + '</span>';
  }
  function dudu(r, sleepy) {
    var px = Math.ceil(r * 2.8);
    return '<canvas class="dudu" width="' + px * 2 + '" height="' + px * 2 + '" style="width:' + px + 'px;height:' + px + 'px" data-r="' + r + '" data-sleepy="' + (sleepy ? 1 : 0) + '"></canvas>';
  }
  function slider(id, key, short) {
    return '<div class="slider' + (short ? ' short' : '') + '" id="' + id + '" data-key="' + key + '"><div class="trk"><div class="fill"></div><div class="knob"></div></div><div class="val num"></div></div>';
  }
  function seg(key, opts) {
    return '<div class="seg" data-key="' + key + '">' + opts.map(function (o) { return '<span data-v="' + o[0] + '" data-i18n="' + o[1] + '"></span>'; }).join('') + '</div>';
  }

  function buildDom() {
    var h = [];
    // HUD
    h.push('<div id="hud" class="layer"><div id="grace"></div><div id="hearts"></div><div id="dots"></div>',
      '<div id="capsule"><span class="em">⭐</span><span id="capNum" class="num">0</span></div>',
      '<div id="timebar"><div id="timefill"></div><div id="timedot"></div></div>',
      '<div id="findCard"><div class="lbl"><span class="em">🔍</span> ' + T('hud.find') + '</div><div class="cap num"></div><div class="rbtn soft em" id="findSay">🔈</div><div class="stars"></div></div>',
      '<div id="toast"></div>', '<div id="pwBar"></div>',
      '<div id="lvChip"><span class="em">🚀</span><span id="lvNum" class="num"></span><div class="lvbar"><div id="lvFill"></div></div></div>',
      '<div class="rbtn" id="hudPause" style="left:1032px;top:16px">' + ICON.pause + '</div>',
      '<div class="rbtn js-mute" style="left:1112px;top:16px"></div>',
      '<div class="rbtn js-fs" style="left:1192px;top:16px"></div></div>');
    // 启动页
    h.push('<div id="boot" class="layer screen">' + dudu(64) + '<div class="title" id="bootTitle"></div>',
      '<div class="sub" data-i18n="subtitle"></div><div class="hint"><span class="em">👆</span> ' + T('boot.hint') + '</div></div>');
    // 主菜单
    h.push('<div id="menu" class="layer screen">',
      '<div class="btn secondary" id="btnCodex"><span class="em">📖</span>&nbsp;' + T('menu.codex') + '<span class="badge num" id="cdxBadge">0</span></div>',
      '<div class="title" id="menuTitle"></div>' + dudu(30),
      '<div class="langbtn" id="btnLang" data-i18n="menu.langSwitch" data-keep="1"></div>',
      '<div class="rbtn js-mute" id="menuMute" style="left:1032px;top:16px"></div>',
      '<div class="rbtn js-fs" id="menuFs" style="left:1112px;top:16px"></div>',
      '<div class="rbtn em" id="btnParent" style="left:1192px;top:16px">⚙<small data-i18n="menu.parent"></small></div>');
    MODES.forEach(function (m, i) {
      var i1 = m.i1 ? T(m.i1) : '', i2 = m.i2 ? T(m.i2) : '', k;
      if (m.hearts) { i1 = ''; for (k = 0; k < m.hearts; k++) i1 += '<span class="h" style="fill:#FF5C6C;stroke:#fff">' + HEART + '</span>'; }
      if (m.stars) { i1 = ''; for (k = 0; k < m.stars; k++) i1 += '<span class="star em">⭐</span>'; }
      if (m.bombs) { i2 = ''; for (k = 0; k < m.bombs; k++) i2 += '<span class="spiky"><i></i><i></i></span>'; }
      h.push('<div class="card" data-mode="' + m.m + '" style="left:' + (36 + 174 * i) + 'px;background:' + m.bg + ';box-shadow:0 8px 0 ' + U.mix(m.bg, '#1E2152', 0.3) + '">',
        '<div class="ico em">' + m.ico + '</div><div class="name" data-i18n="mode.' + m.m + '"></div><div class="age" data-i18n="age.' + m.m + '"></div>',
        '<div class="i1">' + i1 + '</div><div class="i2">' + i2 + '</div></div>');
    });
    h.push('<div class="parentTip" data-i18n="menu.parentTip"></div></div>');
    // 图鉴
    h.push('<div id="codex" class="layer screen"><div class="rbtn" id="cdxBack">' + ICON.back + '</div><div class="ttl" data-i18n="codex.title"></div>',
      '<div class="tabs" id="cdxTabs"></div><div class="prog" id="cdxProg"></div><div id="cdxGrid"></div>',
      '<div id="cdxDetail"></div></div>');
    h.push('<div id="mask" class="layer"></div>');
    // 暂停
    h.push('<div id="pause" class="panel">' + dudu(40, true) + '<h2 id="pauseTitle"></h2>',
      '<div class="btn primary" id="btnResume">▶&nbsp;' + T('pause.resume') + '</div>',
      '<div class="btn secondary" id="btnRestart"><span class="em">🔁</span>&nbsp;' + T('pause.restart') + '</div>',
      '<div class="btn caution" id="btnHome"><span class="em">🏠</span>&nbsp;' + T('pause.home') + '</div>',
      '<div class="note" data-i18n="pause.note"></div>',
      '<div class="rbtn soft js-mute" id="pMute"></div>' + slider('pVol', 'volume', true),
      '<div class="rbtn soft em" id="pMusic">🎵</div></div>');
    // 结算
    h.push('<div id="result" class="panel"></div>');
    // 设置
    h.push('<div id="settings" class="panel"><h2 data-i18n="set.title"></h2><div class="btn secondary" id="btnStats"><span class="em">📊</span>&nbsp;' + T('set.stats') + '</div><div class="rbtn soft" id="setClose">' + ICON.close + '</div>');
    var rows = [
      ['🎂', 'set.age', seg('age', [['2-3', 'set.age.23'], ['4-5', 'set.age.45'], ['6-7', 'set.age.67']]) + '<span class="hint" id="hintAge"></span>'],
      ['🔊', 'set.volume', slider('sVol', 'volume') + '<span class="tx" data-i18n="set.mute"></span><div class="toggle" data-key="muted"><i></i></div>'],
      ['🎵', 'set.music', '<div class="toggle" data-key="music"><i></i></div>' + slider('sMus', 'musicVolume')],
      ['🗣', 'set.speech', '<div class="toggle" data-key="speech" id="tgSpeech"><i></i></div><span class="hint" id="hintSpeech"></span>'],
      ['🌐', 'set.lang', seg('lang', [['en', 'set.lang.en'], ['zh', 'set.lang.zh']]) + '<span class="hint" id="hintLang"></span>', true],
      ['🔍', 'set.findPool', seg('findPool', [['letters', 'set.findPool.letters'], ['digits', 'set.findPool.digits'], ['alnum', 'set.findPool.alnum'], ['all', 'set.findPool.all']])],
      ['🌙', 'set.reduce', seg('reduceMotion', [['auto', 'set.reduce.auto'], ['on', 'set.reduce.on'], ['off', 'set.reduce.off']])],
      ['⏰', 'set.rest', seg('restMinutes', [[10, 'set.rest.10'], [15, 'set.rest.15'], [20, 'set.rest.20'], [0, 'set.rest.0']])],
      ['🎁', 'set.power', '<div class="toggle" data-key="powerups"><i></i></div><span class="hint" data-i18n="set.power.tx"></span>'],
      ['⌨️', 'set.kb', seg('kbStyle', [['auto', 'set.kb.auto'], ['mac', 'set.kb.mac'], ['win', 'set.kb.win']])],
      ['🗑', 'set.clear', '<div class="btn caution" id="btnClear"><span id="btnClearTxt" data-i18n="set.clearBtn"></span></div>']
    ];
    rows.forEach(function (r, i) {
      h.push('<div class="row" style="top:' + (86 + i * 55) + 'px"><div class="lb' + (r[3] ? ' keep' : '') + '"' + (r[3] ? ' data-keep="1"' : '') + '><span class="em">' + r[0] + '</span> ' + T(r[1]) + '</div>' + r[2] + '</div>');
    });
    h.push('</div>');
    // 学习情况(家长区):键盘热力图 + 最近答错的键。只在设置里能打开
    h.push('<div id="stats" class="panel"><h2><span class="em">📊</span> ' + T('stats.title') + '</h2>',
      '<div class="hseg" id="statsSeg"><span data-v="fam" data-i18n="stats.fam"></span><span data-v="count" data-i18n="stats.count"></span></div>',
      '<div class="rbtn soft" id="statsClose">' + ICON.back + '</div>',
      '<canvas id="statsCv" width="2400" height="620"></canvas><div id="statsLegend"></div><div id="statsRecent"></div><div id="statsSum"></div>',
      '<div class="note" data-i18n="stats.note"></div></div>');
    // 休息
    h.push('<div id="rest" class="panel">' + dudu(52, true) + '<div class="msg" data-i18n="rest.msg"></div>',
      '<div class="ring"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="50" fill="none" stroke="#D9DCF5" stroke-width="10"/><circle id="restArc" cx="55" cy="55" r="50" fill="none" stroke="#4F5FE0" stroke-width="10" stroke-linecap="round" stroke-dasharray="314.16"/></svg><div class="n num" id="restNum">20</div></div>',
      '<div class="btn" id="restSkip" data-i18n="rest.skip"></div></div>');
    h.push('<div id="confetti"></div>');
    root.innerHTML = h.join('');
  }

  /* ---------- 通用交互 ---------- */
  function hoverSfx() { if (!KG.input || KG.input.mode !== 'touch') snd.sfx('hover'); }      // 手指没有"悬停":触屏时不出悬停音
  function isTouchEv(e) { return !!e && !!e.pointerType && e.pointerType !== 'mouse'; }
  function click(el, fn, silent) {
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (shielded() || el.classList.contains('disabled')) return;
      if (!silent) snd.sfx('button');
      fn(e);
    });
    el.addEventListener('mouseenter', hoverSfx);
  }

  var holds = [];
  /* 长按:按下出进度环,走满执行;没按够弹气泡 */
  function hold(el, ms, fn, tipKey, color) {
    var h = { el: el, ms: ms, fn: fn, t0: 0, active: false, ring: null, bar: null };
    function start(e) {
      if (shielded() || h.active || el.classList.contains('disabled')) return;
      if (e.button !== undefined && e.button > 0) return;
      h.active = true; h.t0 = U.now();
      h.pid = isTouchEv(e) ? e.pointerId : null;
      if (h.pid !== null) { try { el.setPointerCapture(h.pid); } catch (x) { /* ignore */ } }   // 手指:滑出一点也还算按着(容差见 move)
      var w = el.offsetWidth + 12, hh = el.offsetHeight + 12;
      var rx = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, el.offsetHeight / 2) + 6;
      var d = document.createElement('div');
      d.innerHTML = '<svg class="hold-ring" viewBox="0 0 ' + w + ' ' + hh + '"><rect class="trk" x="3" y="3" width="' + (w - 6) + '" height="' + (hh - 6) + '" rx="' + rx + '"/>' +
        '<rect class="bar" x="3" y="3" width="' + (w - 6) + '" height="' + (hh - 6) + '" rx="' + rx + '" pathLength="100" stroke="' + color + '" stroke-dasharray="0 100" stroke-linecap="round"/></svg>';
      h.ring = d.firstChild; h.bar = h.ring.querySelector('.bar');
      el.appendChild(h.ring); el.classList.add('down');
      snd.sfx('longpress', { duration: ms });
      holds.push(h);
    }
    function cancel() {
      if (!h.active) return;
      h.active = false; el.classList.remove('down');
      var i = holds.indexOf(h); if (i >= 0) holds.splice(i, 1);
      if (h.ring && h.ring.parentNode) h.ring.parentNode.removeChild(h.ring);
      snd.sfx('longpressCancel');
      ui.tip(el, t(tipKey), 1500);
    }
    h.finish = function () {
      h.active = false; el.classList.remove('down');
      var i = holds.indexOf(h); if (i >= 0) holds.splice(i, 1);
      if (h.bar) h.bar.setAttribute('stroke', '#6FDB5A');
      var ring = h.ring;
      setTimeout(function () { if (ring && ring.parentNode) ring.parentNode.removeChild(ring); }, 200);
      snd.sfx('longpressDone');
      fn();
    };
    /* 手指按住时难免抖动:滑出按钮边缘 HOLD_SLOP 像素以内都不算松手;鼠标仍是移出即取消 */
    function leave(e) { if (isTouchEv(e) && h.pid !== null) return; cancel(); }
    function move(e) {
      if (!h.active || h.pid === null || e.pointerId !== h.pid) return;
      var r = el.getBoundingClientRect(), m = CFG.TOUCH.HOLD_SLOP;
      if (e.clientX < r.left - m || e.clientX > r.right + m || e.clientY < r.top - m || e.clientY > r.bottom + m) cancel();
    }
    function up(e) { if (h.pid !== null && isTouchEv(e) && e.pointerId !== h.pid) return; cancel(); }
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointercancel', up);
    el.addEventListener('mouseenter', hoverSfx);
  }
  ui.cancelHolds = function () {
    holds.slice().forEach(function (h) {
      h.active = false; h.el.classList.remove('down');
      if (h.ring && h.ring.parentNode) h.ring.parentNode.removeChild(h.ring);
    });
    holds.length = 0; snd.sfx('longpressCancel');
  };

  ui.tip = function (el, text, ms, sticky, opt) {
    var v = KG.view, r = el.getBoundingClientRect();
    var x = (r.left + r.width / 2 - v.ox) / v.s, top = (r.top - v.oy) / v.s, bottom = (r.bottom - v.oy) / v.s;
    var d = document.createElement('div');
    var below = top < 100;
    d.className = 'tip ' + (below ? 'below' : 'above');
    d.textContent = text;
    var dx = (opt && opt.dx) || 0;                       // 整体横移,小三角仍指着按钮
    if (opt && opt.compact) d.className += ' compact';
    d.style.left = U.clamp(x + dx, 90, 1190) + 'px';
    if (dx) d.style.setProperty('--ax', (-dx) + 'px');
    d.style.top = (below ? bottom + (opt && opt.compact ? 10 : 14) : top - 54) + 'px';
    root.appendChild(d);
    // 文字再长也不越过舞台(或指定的右边界);小三角仍指着按钮
    var half = d.offsetWidth / 2, c = U.clamp(x + dx, 10 + half, ((opt && opt.maxRight) || 1270) - half);
    d.style.left = c + 'px'; d.style.setProperty('--ax', U.clamp(x - c, 14 - half, half - 14) + 'px');
    void d.offsetWidth; d.classList.add('on');
    function kill() { d.classList.remove('on'); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 220); }
    if (!sticky) setTimeout(kill, ms);
    return kill;
  };

  ui.confetti = function (n, x0, x1, y0) {
    var calm = KG.reduced();
    if (calm) n = Math.min(n, 20);                     // 减弱动效:20 片、不旋转不摇摆,只下落
    var box = $('confetti'), P = KG.PALETTE || ['#FFC531'], frag = document.createDocumentFragment(), made = [];
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div'), c = document.createElement('i');
      d.className = 'cf'; d.style.left = U.rand(x0, x1) + 'px'; d.style.top = (y0 - 20) + 'px';
      d.style.animationDuration = U.rand(0.9, 1.4) + 's';
      var delay = U.rand(0, 2.2), dur = U.rand(2.2, 2.8);
      c.style.background = P[Math.floor(Math.random() * 12) % P.length];
      c.style.animationDelay = delay + 's'; c.style.animationDuration = dur + 's'; c.style.opacity = 0; c.style.animationFillMode = 'both';
      c.style.setProperty('--dy', U.rand(140, 260) * 2.5 + 'px'); c.style.setProperty('--rot', calm ? '0deg' : U.rand(180, 420) * 2.5 * U.sign() + 'deg');
      c.style.setProperty('--dl', delay + 's'); c.style.setProperty('--dur', dur + 's');
      d.appendChild(c); frag.appendChild(d); made.push(d);
    }
    box.appendChild(frag);
    setTimeout(function () { made.forEach(function (d) { if (d.parentNode) d.parentNode.removeChild(d); }); }, 5600);
  };
  function clearConfetti() { var b = $('confetti'); if (b) b.innerHTML = ''; }

  /* ---------- 设置控件 ---------- */
  var NUMERIC = { restMinutes: 1 };
  function bindSlider(el) {
    var key = el.getAttribute('data-key'), trk = el.querySelector('.trk'), drag = false;
    function set(e) {
      var r = trk.getBoundingClientRect();
      var v = Math.round(U.clamp((e.clientX - r.left) / r.width, 0, 1) * 10) * 10;
      if (v !== S()[key]) { S()[key] = v; KG.app.applySettings(); ui.refreshControls(); }
    }
    el.addEventListener('pointerdown', function (e) { drag = true; try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } set(e); });
    el.addEventListener('pointermove', function (e) { if (drag) set(e); });
    function end() { if (!drag) return; drag = false; KG.store.save(); snd.sfx('slice', { level: 1 }); try { el.blur(); } catch (x) { /* ignore */ } }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  function setSetting(key, v) {
    if (key === 'lang') { KG.app.setLang(v); return; }
    S()[key] = v; KG.app.applySettings(); KG.store.save(); ui.refreshControls();
  }
  ui.refreshControls = function () {
    var s = S(), i, list;
    list = root.querySelectorAll('.slider');
    for (i = 0; i < list.length; i++) {
      var v = s[list[i].getAttribute('data-key')];
      list[i].querySelector('.fill').style.width = v + '%';
      list[i].querySelector('.knob').style.left = v + '%';
      list[i].querySelector('.val').textContent = v;
    }
    list = root.querySelectorAll('.toggle');
    for (i = 0; i < list.length; i++) list[i].classList.toggle('on', !!s[list[i].getAttribute('data-key')]);
    list = root.querySelectorAll('.seg');
    for (i = 0; i < list.length; i++) {
      var key = list[i].getAttribute('data-key'), spans = list[i].children;
      var cur = key === 'age' ? KG.store.age() : String(s[key]);          // 年龄档没设过:高亮按上次模式推断出的那一档
      for (var j = 0; j < spans.length; j++) spans[j].classList.toggle('on', cur === spans[j].getAttribute('data-v'));
    }
    list = root.querySelectorAll('.js-mute');
    for (i = 0; i < list.length; i++) list[i].innerHTML = s.muted ? ICON.sndOff : ICON.sndOn;
    var fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    list = root.querySelectorAll('.js-fs');
    for (i = 0; i < list.length; i++) list[i].innerHTML = fs ? ICON.fsOut : ICON.fsIn;
    $('pMusic').classList.toggle('off', !s.music);
    root.classList.toggle('reduce', KG.reduced());
    // 朗读可用性说明
    var vi = null;
    try { vi = KG.audio.voiceInfo ? KG.audio.voiceInfo() : { available: KG.audio.speechAvailable, loaded: true, zh: true, en: true }; } catch (e) { vi = null; }
    var hs = '', hl = '';
    if (vi && vi.loaded !== false) {
      if (!vi.available) hs = t('set.noSpeech');
      else if (s.lang === 'zh' && !vi.zh && vi.en) hl = t('set.noZh');
      else if (s.lang === 'en' && !vi.en && vi.zh) hl = t('set.noEn');
    }
    $('hintSpeech').textContent = hs; $('hintLang').textContent = hl;
    $('hintAge').textContent = s.age ? '' : t('set.age.auto');
    $('tgSpeech').classList.toggle('disabled', !!hs);
  };

  /* ---------- 标题、嘟嘟 ---------- */
  function buildTitle(box, S0, gap) {
    var idx = [0, 2, 5, 7, 10], name = t('name'), en = KG.i18n.en(), n = 0;
    box.innerHTML = '';
    for (var i = 0; i < name.length; i++) {
      if (name[i] === ' ') { var sp = document.createElement('i'); sp.style.cssText = 'display:block;flex:none;width:' + Math.round(S0 * 0.34) + 'px'; box.appendChild(sp); continue; }
      var cv = SP.uiCanvas({ id: 'title' + i, char: name[i], cjk: !en, color: I.paletteColor(idx[n % idx.length]) }, S0);
      cv.classList.add('float'); cv.style.animationDelay = (-n * 0.3) + 's';
      if (gap !== undefined) cv.style.margin = '0 ' + gap + 'px';
      box.appendChild(cv); n++;
    }
  }
  function buildTitles() {
    var en = KG.i18n.en();
    buildTitle($('bootTitle'), en ? 104 : 112, en ? -10 : undefined);
    buildTitle($('menuTitle'), en ? 54 : 64, en ? -6 : undefined);
    // 嘟嘟紧跟在主菜单标题右边
    var box = $('menuTitle'), last = box.lastChild, dd = $('menu').querySelector('.dudu');
    if (last && dd && last.offsetWidth) dd.style.left = Math.round(box.offsetLeft + last.offsetLeft + last.offsetWidth - 6) + 'px';
  }

  /* ---------- 语言 ---------- */
  ui.applyLang = function () {
    var en = KG.i18n.en(), i;
    root.classList.toggle('en', en); root.classList.toggle('zh', !en);
    try { document.documentElement.lang = KG.i18n.htmlLang(); document.title = t('doc.title'); } catch (e) { /* ignore */ }
    var list = root.querySelectorAll('[data-i18n]');
    for (i = 0; i < list.length; i++) list[i].innerHTML = t(list[i].getAttribute('data-i18n'));
    buildTitles();
    list = root.querySelectorAll('.card .tag');
    for (i = 0; i < list.length; i++) list[i].textContent = t('menu.last');
    ui.pauseSmall($('pause').classList.contains('small'));
    if (rotEl) rotEl.querySelector('p').textContent = t('rotate.msg');
    list = root.querySelectorAll('.tip');
    for (i = 0; i < list.length; i++) if (list[i].parentNode) list[i].parentNode.removeChild(list[i]);
    soundTipKill = null;
    hud.findKey = ''; hud.cap = null;
    if (KG.app && KG.app.state === 'codex') renderCodex(true);
    ui.refreshControls();
  };
  /* 输入方式变了(手指 ↔ 键盘鼠标):提示文案跟着换。正在玩时先记下,离开游戏画面再换,免得一边按键一边切时反复重排 */
  var modeDirty = false;
  ui.inputModeChanged = function () {
    if (!root) return;
    if (KG.app && KG.app.state === 'playing') { modeDirty = true; return; }
    modeDirty = false; ui.applyLang();
  };
  /* 全屏按钮该不该有:浏览器不支持全屏(如 iPhone Safari)或已经是装到主屏幕的独立窗口,就不显示 */
  function noFs() {
    var el = document.documentElement;
    try {
      if (!(el.requestFullscreen || el.webkitRequestFullscreen)) return true;
      if (document.fullscreenEnabled === false || document.webkitFullscreenEnabled === false) return true;
      if (navigator.standalone === true) return true;
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches) &&
        !(document.fullscreenElement || document.webkitFullscreenElement)) return true;
    } catch (e) { /* ignore */ }
    return false;
  }
  ui.noFs = noFs;
  function drawDudus(now) {
    var list = root.querySelectorAll('.layer.on canvas.dudu, .panel.on canvas.dudu');
    for (var i = 0; i < list.length; i++) {
      var c = list[i], r = Number(c.getAttribute('data-r')), ctx = c.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(2, 0, 0, 2, c.width / 2, c.height / 2 + r * 0.3);
      var bob = (c.getAttribute('data-sleepy') === '1' || KG.reduced() || r < 60) ? 0 : Math.sin(now * Math.PI * 2 / 2.4) * 6;
      ctx.translate(0, bob);
      SP.drawDudu(ctx, r, c.getAttribute('data-sleepy') === '1', now);
    }
  }

  /* ---------- 主菜单 ---------- */
  var soundTipKill = null;
  ui.menuEnter = function () {
    var d = KG.store.data, cards = root.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], last = c.getAttribute('data-mode') === d.lastMode;
      c.classList.remove('chosen', 'fade');
      c.classList.toggle('last', last);
      var tag = c.querySelector('.tag');
      if (last && !tag) { tag = document.createElement('div'); tag.className = 'tag'; tag.textContent = t('menu.last'); c.appendChild(tag); }
      else if (!last && tag) c.removeChild(tag);
      // 该模式的最好成绩(小字;没有记录就不显示;宝宝模式没有纪录)
      var mode = c.getAttribute('data-mode'), bv = mode === 'find' ? d.best.findStars : (mode === 'spell' ? (d.best.spellStars || 0) : (mode === 'baby' ? 0 : (d.best[mode] || 0)));
      var be = c.querySelector('.best');
      if (bv > 0) {
        if (!be) { be = document.createElement('div'); be.className = 'best'; c.appendChild(be); }
        be.innerHTML = '<span class="em">' + ((mode === 'find' || mode === 'spell') ? '⭐' : '🏆') + '</span><span class="num">' + bv + '</span>';
      } else if (be) c.removeChild(be);
    }
    $('cdxBadge').textContent = I.litCount();
    if (d.first) {
      d.first = false; KG.store.save();
      setTimeout(fsTip, 400);
    }
  };
  /* 全屏提示:紧凑、左移,不压"家长"小字和下面的卡片;声音提示还在时先等它消失 */
  function fsTip() {
    if (KG.app.state !== 'menu' || noFs()) return;
    if (soundTipKill) { setTimeout(fsTip, 600); return; }
    ui.tip($('menuFs'), t('menu.fsTip'), 4000, false, { dx: -26, compact: true, maxRight: 1186 });
  }
  function checkSoundTip() {
    var locked = false;
    try { locked = KG.app.state === 'menu' && KG.audio.state && KG.audio.state() !== 'running' && KG.audio.state() !== 'none'; } catch (e) { locked = false; }
    if (locked && !soundTipKill) soundTipKill = ui.tip($('menuMute'), t('menu.soundTip'), 0, true);
    else if (!locked && soundTipKill) { soundTipKill(); soundTipKill = null; }
  }
  function toggleMute() {
    var locked = false;
    try { var as = KG.audio.state ? KG.audio.state() : ''; locked = as === 'suspended' || as === 'interrupted'; } catch (e) { locked = false; }
    if (locked) { KG.app.unlock('click'); try { KG.audio.resume(); } catch (e2) { /* ignore */ } return; }
    setSetting('muted', !S().muted);
  }
  function toggleFs() {
    var el = document.documentElement;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        KG.app.fsExitByButton = U.now();               // 按钮主动退出:不算"被 Esc 打断",不暂停
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      }
      else (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    } catch (e) { /* 不支持就算了 */ }
  }

  /* ---------- HUD ---------- */
  var hud = { hearts: -1, total: -1, cap: null, mode: null, dots: '', findKey: '', toastQ: [], toastUntil: 0, toastOn: false, grace: false };
  ui.discover = function (id) { ui.sessionNew[id] = 1; hud.toastQ.push(id); };
  ui.grow = function (id, form) { hud.toastQ.push({ id: id, form: form }); };      // 果冻长大:和"新发现"排同一个队
  ui.hudReset = function () {
    hud.tbShow = null; hud.tbOp = null; hud.tbF = null;
    hud.pwKey = null; hud.pwF = []; hud.pwE = []; $('pwBar').innerHTML = '';
    hud.lvKey = null; hud.lv = null; $('lvChip').style.display = 'none'; $('lvChip').classList.remove('bump'); $('timebar').classList.remove('sprint');
    hud.hearts = -1; hud.total = -1; hud.cap = null; hud.dots = ''; hud.findKey = ''; hud.toastQ = []; hud.toastOn = false; hud.toastUntil = 0;
    $('toast').classList.remove('on'); $('findCard').className = ''; $('hearts').innerHTML = ''; $('dots').innerHTML = '';
  };
  function hudUpdate(now) {
    var D = G.D, i;
    // 爱心
    var total = (G.mode === 'find' || G.mode === 'spell') ? 0 : D.HEARTS;
    if (total !== hud.total || G.hearts !== hud.hearts) {
      var box = $('hearts');
      if (total !== hud.total || G.hearts > hud.hearts || hud.hearts < 0) {
        var s = '';
        for (i = 0; i < total; i++) s += '<div class="heart ' + (i < G.hearts ? 'full' : 'empty') + '">' + HEART + '</div>';
        box.innerHTML = s;
      } else {
        for (i = G.hearts; i < hud.hearts; i++) (function (el) {
          if (!el) return;
          if (KG.reduced()) { el.className = 'heart empty'; return; }
          el.className = 'heart split';                 // 裂成左右两半分开掉落
          el.innerHTML = '<div class="hh l">' + HEART + '</div><div class="hh r">' + HEART + '</div>';
          setTimeout(function () { el.innerHTML = HEART; el.className = 'heart empty'; }, 420);
        })(box.children[i]);
        box.classList.remove('sway'); void box.offsetWidth; box.classList.add('sway');
      }
      for (i = 0; i < box.children.length; i++) box.children[i].classList.toggle('last', G.hearts === 1 && i === 0 && total > 1);
      hud.total = total; hud.hearts = G.hearts;
      $('grace').style.width = (total * 52 + 10) + 'px';
    }
    var gr = total > 0 && (G.grace > 0 || G.shielded()) && G.running;      // 扣心保护期、保护罩道具:爱心外圈的保护光圈
    if (gr !== hud.grace) { hud.grace = gr; $('grace').classList.toggle('on', gr); }
    // 生效中的道具:图标 + 环形倒计时(同类只有一个;暂停时数值不变,自然冻结)
    var act = G.pwActive(), key = '';
    for (i = 0; i < act.length; i++) key += act[i].kind + ',';
    var bar = $('pwBar');
    if (key !== hud.pwKey) {
      hud.pwKey = key;
      var ph = '';
      for (i = 0; i < act.length; i++) ph += '<div class="pw" data-k="' + act[i].kind + '" style="--c:' + act[i].color + '"><svg viewBox="0 0 64 64"><circle class="trk" cx="32" cy="32" r="28"/><circle class="arc" cx="32" cy="32" r="28" pathLength="100"/></svg><span class="em">' + act[i].icon + '</span></div>';
      bar.innerHTML = ph;
      bar.style.setProperty('--pd', (1 / CFG.POWER.END_PULSE_HZ).toFixed(3) + 's'); bar.style.setProperty('--pk', CFG.POWER.END_PULSE_K);
      hud.pwF = []; hud.pwE = [];
    }
    for (i = 0; i < act.length; i++) {
      var pf = Math.round(U.clamp(act[i].frac, 0, 1) * 100);
      if (hud.pwF[i] !== pf) { hud.pwF[i] = pf; bar.children[i].querySelector('.arc').setAttribute('stroke-dasharray', pf + ' 100'); }
      var pe = !!act[i].ending;                                             // 最后 1.5 秒:图标缩放脉冲(状态提示,减弱动效时保留)
      if (!!hud.pwE[i] !== pe) { hud.pwE[i] = pe; bar.children[i].classList.toggle('ending', pe); }
    }
    // 自动抛:速度等级(小火箭 + Lv.N + 到下一级的进度);最后冲刺时时间条变色、轻微脉动
    var AI = G.autoInfo(), lvKey = AI ? AI.lv + '|' + Math.round(AI.frac * 50) + '|' + (AI.sprint ? 1 : 0) : '';
    if (lvKey !== hud.lvKey) {
      var chip = $('lvChip');
      if (AI) {
        if (hud.lv !== AI.lv) {
          $('lvNum').textContent = KG.t('auto.lv', { n: AI.lv });
          if (hud.lv !== undefined && hud.lv !== null && AI.lv > hud.lv) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
          hud.lv = AI.lv;
        }
        $('lvFill').style.width = Math.round(AI.frac * 100) + '%';
        chip.classList.toggle('max', AI.max);
      }
      chip.style.display = AI ? 'flex' : 'none';
      $('timebar').classList.toggle('sprint', !!(AI && AI.sprint));
      hud.lvKey = lvKey;
    }
    // 胶囊
    var val = G.hideScore() ? G.sliced : (G.mode === 'find' ? (G.find ? G.find.stars : 0) : (G.mode === 'spell' ? (G.spell ? G.spell.stars : 0) : G.score));
    if (val !== hud.cap) {
      var cn = $('capNum');
      cn.textContent = val;
      $('capsule').classList.toggle('small', String(val).length > 5);
      if (hud.cap !== null) { cn.classList.remove('bump'); void cn.offsetWidth; cn.classList.add('bump'); }
      hud.cap = val;
    }
    // 进度条
    var tb = $('timebar');
    if (D.ROUND_TIME > 0) {
      var f = U.clamp(1 - G.t / D.ROUND_TIME, 0, 1);
      var fq = Math.round(f * 1000) / 10, op = (G.ending || f <= 0) ? 0 : 1;      // 0.1% 一档,没变就不写 DOM
      if (hud.tbShow !== true) { hud.tbShow = true; tb.style.display = 'block'; }
      if (op !== hud.tbOp) { hud.tbOp = op; tb.style.opacity = op; }
      if (fq !== hud.tbF) { hud.tbF = fq; $('timefill').style.width = fq + '%'; $('timedot').style.left = fq + '%'; }
    } else if (hud.tbShow !== false) { hud.tbShow = false; tb.style.display = 'none'; }
    // 找一找
    var F = G.find, card = $('findCard');
    if (F) {
      var ds = F.idx + '|' + F.phase + '|' + F.results.length + '|' + F.list.length;
      if (ds !== hud.dots) {
        hud.dots = ds;
        var dh = '';
        for (i = 0; i < F.list.length; i++) dh += '<i class="' + (i < F.results.length ? 'done' : (i === F.idx && F.phase !== 'gap' ? 'cur' : '')) + '"></i>';
        $('dots').innerHTML = dh;
      }
      var showOk = F.phase === 'gap' && now - F.doneAt < 0.9 && F.results.length > 0;
      var show = !!F.spec && (F.phase === 'ask' || F.phase === 'flying');
      var fk = (show ? F.spec.id : '') + '|' + (showOk ? 'ok' + F.results.length : '');
      if (fk !== hud.findKey) {
        hud.findKey = fk;
        if (showOk) {
          card.querySelector('.stars').innerHTML = '<span>✔</span>' + (F.lastSelf ? '<span style="animation-delay:.14s;color:#FFD166">★</span>' : '');   // 每题都算完成;闪烁前自己找到的多一颗星
          card.classList.add('ok', 'on');
        } else if (show) {
          var cap = card.querySelector('.cap');
          cap.textContent = F.spec.char; cap.className = 'cap ' + (isSym(F.spec.char) ? 'sym' : 'num');
          cap.style.background = F.spec.color.main; cap.style.boxShadow = '0 5px 0 ' + F.spec.color.dark;
          card.classList.remove('ok'); card.classList.add('on');
        } else card.classList.remove('on');
      }
      if (F.shakeAt > 0 && now - F.shakeAt < 0.05 && !card.classList.contains('shake')) {
        card.classList.add('shake'); setTimeout(function () { card.classList.remove('shake'); }, 320);
      }
    } else if (G.spell) {                                          // 拼一拼:左上角每个词一个圆点(题面画在画布上)
      var SPL = G.spell, ss = 'w' + SPL.wi + '|' + SPL.done.length + '|' + SPL.list.length;
      if (ss !== hud.dots) {
        hud.dots = ss;
        var sh = '';
        for (i = 0; i < SPL.list.length; i++) sh += '<i class="' + (i < SPL.done.length ? 'done' : (i === SPL.wi ? 'cur' : '')) + '"></i>';
        $('dots').innerHTML = sh;
      }
      if (hud.findKey !== '') { hud.findKey = ''; card.classList.remove('on', 'ok'); }
    } else if (hud.findKey !== '' || hud.dots !== '') {
      hud.findKey = ''; hud.dots = ''; card.classList.remove('on', 'ok'); $('dots').innerHTML = '';
    }
    // 新发现提示
    var t = $('toast');
    if (hud.toastOn && now >= hud.toastUntil) { hud.toastOn = false; t.classList.remove('on'); hud.toastUntil = now + 0.24; }
    else if (!hud.toastOn && hud.toastQ.length && now >= hud.toastUntil) {
      var q = hud.toastQ;
      var nNew = q.filter(function (x) { return typeof x === 'string'; }).length;
      if (q.length > 4) {
        t.innerHTML = nNew ? '<span class="em">✨</span> ' + KG.t('hud.newMany', { n: nNew }) : '<span class="em">🌱</span> ' + KG.t('hud.growMany', { n: q.length });
        q.length = 0; hud.toastUntil = now + 1.6;
      } else {
        var id = q.shift();
        if (typeof id === 'string') t.innerHTML = '<span class="em">✨</span> ' + KG.t('hud.new') + ' ' + capHtml(id);
        else t.innerHTML = '<span class="em">' + (id.form >= 4 ? '👑' : '🌱') + '</span> ' + KG.t('hud.grow') + ' ' + capHtml(id.id, id.form >= 4 ? 'box-shadow:0 0 0 3px ' + CFG.GROW.GOLD : '');
        hud.toastUntil = now + (q.length ? 0.9 : 1.6);
      }
      hud.toastOn = true; t.classList.add('on');
    }
  }

  /* ---------- 结算 ---------- */
  var res = null;
  /* "下一个小目标":只给一条。优先级:某个图鉴组只差 NEAR 个以内 → 离本模式最高纪录不远(≥ BEST_RATIO、没破纪录)→ 下一局试试找到 X。
     返回 {kind, html, ids}。prevBest = 这一局之前的最好成绩。 */
  function grayCap(id) { return capHtml(id, '').replace('class="keycap ', 'class="keycap gray '); }
  function nextGoal(sum) {
    var K = CFG.JUICE.GOAL, c = KG.store.data.codex, groups = I.groups(), best = null, i, en = KG.i18n.en();
    groups.forEach(function (g) {
      var un = g.items.filter(function (id) { return !(c[id] > 0) && I.byId(id); });
      if (un.length >= 1 && un.length <= K.NEAR && (!best || un.length < best.un.length)) best = { g: g, un: un };
    });
    if (best) {
      return { kind: 'group', ids: best.un, html: t('goal.group', { caps: best.un.map(grayCap).join(en ? ' ' : '<i>、</i>'), group: best.g.title }) };
    }
    var d = KG.store.data, find = sum.mode === 'find' || sum.mode === 'spell', cur = find ? sum.stars : sum.score, top = sum.mode === 'spell' ? (d.best.spellStars || 0) : (sum.mode === 'find' ? d.best.findStars : (d.best[sum.mode] || 0));
    if (sum.mode !== 'baby' && !sum.record && top > 0 && cur >= top * K.BEST_RATIO) {
      var gap = Math.max(1, top - cur);
      return { kind: 'best', n: gap, html: t(find ? (gap === 1 ? 'goal.bestStar' : 'goal.bestStars') : (gap === 1 ? 'goal.bestOne' : 'goal.best'), { n: '<b class="num">' + gap + '</b>' }) };
    }
    var pick = null;
    for (i = 0; i < groups.length && !pick; i++) {                 // 先字母、再数字、符号、功能键:取一个还没点亮的
      var un2 = groups[i].items.filter(function (id) { return !(c[id] > 0) && I.byId(id); });
      if (un2.length) pick = un2[Math.floor(Math.random() * un2.length)];
    }
    if (pick) return { kind: 'try', ids: [pick], html: t('goal.try', { caps: grayCap(pick) }) };
    var low = null;                                                // 全部点亮:取切中次数最少的
    groups.forEach(function (g) { g.items.forEach(function (id) { if (I.byId(id) && (low === null || (c[id] || 0) < (c[low] || 0))) low = id; }); });
    return low ? { kind: 'again', ids: [low], html: t('goal.try', { caps: capHtml(low, '') }) } : null;
  }
  ui.debugGoal = nextGoal;
  ui.showResult = function (sum) {
    var el = $('result'), h = [], i, mid = '';
    var big, target;
    var plain = sum.mode === 'baby', auto = sum.mode === 'auto';   // 宝宝:不显示分数;自动抛:得分 + 最高等级 + 认识了这些
    if (plain) { target = sum.sliced; big = '<small>' + t('result.slicedPre') + '</small><span class="n num">0</span><small>' + t(sum.sliced === 1 ? 'result.slicedPost.one' : 'result.slicedPost') + '</small>'; }
    else if (sum.mode === 'find') { target = sum.stars; big = '<span class="em" style="font-size:72px">⭐</span> <span class="n num">0</span><small class="s44 num"> / ' + sum.findResults.length + '</small>'; }
    else if (sum.mode === 'spell') { target = sum.stars; big = '<span class="em" style="font-size:72px">⭐</span> <span class="n num">0</span><small class="s44 num"> / ' + sum.spell.letters + '</small>'; }
    else { target = sum.score; big = '<span class="n num">0</span>'; }
    h.push('<h2>' + t(sum.kind === 'done' ? 'result.done' : 'result.over') + '</h2>' + dudu(44));
    h.push('<div class="rec"><span class="em">🎉</span> ' + t('result.record') + ' <span class="em">🎉</span></div>');
    h.push('<div class="big">' + big + '</div>');
    if (plain || auto) {
      var seen = sum.seenList.filter(function (id) { return !!I.byId(id); });
      if (auto) {
        var ast = [['🚀', t('result.topLevel'), t('auto.lv', { n: sum.topLevel || 1 }), ''], ['🔥', t('result.maxCombo'), sum.maxCombo, ''], ['✂️', t('result.sliced'), sum.sliced, t('result.unit')]];
        ast.forEach(function (s, k) {
          mid += '<div class="stat" style="left:' + (70 + k * 200) + 'px;animation-delay:' + (1.3 + k * 0.12) + 's"><div class="l"><span class="em">' + s[0] + '</span> ' + s[1] + '</div><div class="v num">' + s[2] + '<small>' + s[3] + '</small></div></div>';
        });
      }
      if (seen.length) {
        var maxSeen = auto ? 8 : 10;                               // 自动抛:标题和小键帽排在同一行,给上面的三格统计让位
        mid += auto ? '<div class="caps baby"><span class="lbl">' + t('result.seen') + '</span>' : '<div class="cap-title">' + t('result.seen') + '</div><div class="caps baby">';
        for (i = 0; i < Math.min(maxSeen, seen.length); i++) mid += capHtml(seen[i], 'animation-delay:' + (1.3 + i * 0.07) + 's');
        if (seen.length > maxSeen) mid += '<span class="keycap" style="color:#5C6090">…</span>';
        mid += '</div>';
      }
    } else if (sum.mode === 'find') {
      mid = '<div class="cap-title">' + t('result.findSeen') + '</div><div class="caps find">';     // "今天找到了这些朋友";自己找到的带 ★
      sum.findResults.forEach(function (r, k) {
        mid += '<div class="fcol">' + capHtml(r.id, 'animation-delay:' + (1.3 + k * 0.07) + 's') + '<div class="st">' + (r.self ? '★' : '') + '</div></div>';
      });
      mid += '</div>';
    } else if (sum.mode === 'spell') {
      mid = '<div class="cap-title">' + t('result.spellSeen') + '</div><div class="caps words">';     // "今天拼出了这些词":emoji + 单词
      sum.spell.words.forEach(function (w, k) {
        mid += '<div class="wcol" style="animation-delay:' + (1.3 + k * 0.09) + 's"><div class="em">' + w.emoji + '</div><div class="w num">' + esc(w.w.charAt(0) + w.w.slice(1).toLowerCase()) + '</div></div>';
      });
      mid += '</div>';
    } else {
      var stats = [['🔥', t('result.maxCombo'), sum.maxCombo, ''], ['✂️', t('result.sliced'), sum.sliced, t('result.unit')], ['💨', t('result.missed'), sum.misses, t('result.unit')]];
      stats.forEach(function (s, k) {
        mid += '<div class="stat" style="left:' + (70 + k * 200) + 'px;animation-delay:' + (1.3 + k * 0.12) + 's"><div class="l"><span class="em">' + s[0] + '</span> ' + s[1] + '</div><div class="v num">' + s[2] + '<small>' + s[3] + '</small></div></div>';
      });
    }
    h.push('<div class="mid' + (auto ? ' auto' : '') + '">' + mid + '</div>');
    var pwn = sum.powerups || 0, maxNew = pwn ? 6 : 9;            // 有"获得道具"时新发现少摆几个,同一行放得下
    var grown = (sum.grown || []).filter(function (g) { return !!I.byId(g.id); });                 // "长大了"并进新发现这一行
    if (grown.length) maxNew = sum.newItems.length ? (pwn ? 3 : 4) : maxNew;
    if (sum.newItems.length || pwn || grown.length) {
      var nr = '<div class="newrow">';
      if (sum.newItems.length) {
        nr += '<span><span class="em">✨</span> ' + t('result.new') + '</span>';
        for (i = 0; i < Math.min(maxNew, sum.newItems.length); i++) nr += capHtml(sum.newItems[i], 'animation-delay:' + (1.7 + i * 0.07) + 's');
        if (sum.newItems.length > maxNew) nr += '<span class="more num">+' + (sum.newItems.length - maxNew) + '</span>';
      }
      if (grown.length) {
        var maxG = sum.newItems.length ? 3 : (pwn ? 5 : 8);
        nr += '<span class="grown"><span class="em">🌱</span> ' + t('result.grow') + '</span>';
        for (i = 0; i < Math.min(maxG, grown.length); i++) nr += capHtml(grown[i].id, 'animation-delay:' + (1.8 + i * 0.07) + 's' + (grown[i].form >= 4 ? ';box-shadow:0 0 0 3px ' + CFG.GROW.GOLD : ''));
        if (grown.length > maxG) nr += '<span class="more num">+' + (grown.length - maxG) + '</span>';
      }
      if (pwn) nr += '<span class="pwgot"><span class="em">🎁</span> ' + t('result.power', { n: pwn }) + '</span>';
      h.push(nr + '</div>');
    }
    var goal = nextGoal(sum);
    if (goal) h.push('<div class="goal" data-kind="' + goal.kind + '"><span class="em">🎯</span> ' + goal.html + '</div>');
    h.push('<div class="btn primary" id="btnAgain"><span class="em">🔁</span>&nbsp;' + t('result.again') + '</div><div class="btn secondary" id="btnMenu2"><span class="em">🏠</span>&nbsp;' + t('result.home') + '</div>');
    el.innerHTML = h.join('');
    el.classList.add('locked');
    click($('btnAgain'), function () { KG.app.resultAction('again'); });
    click($('btnMenu2'), function () { KG.app.resultAction('menu'); });
    res = { t0: U.now(), target: target, n: el.querySelector('.n'), rec: sum.record, recShown: false, done: false, lastTick: 0, unlocked: false };
    clearConfetti();
    setTimeout(function () { if (KG.app.state === 'result') ui.confetti(sum.record ? 120 : (sum.kind === 'over' ? 40 : 80), 280, 1000, 60); }, 300);
  };
  function resultUpdate(now) {
    if (!res) return;
    var t = now - res.t0;
    if (!res.unlocked && t >= CFG.RESULT_LOCK) { res.unlocked = true; $('result').classList.remove('locked'); }
    if (!res.done) {
      var k = KG.reduced() ? 1 : U.clamp((t - 0.3) / 1.2, 0, 1);
      res.n.textContent = Math.round(res.target * U.ease.outCubic(k));
      if (k > 0 && k < 1 && res.target > 0 && now - res.lastTick > 0.06) { res.lastTick = now; snd.sfx('tick'); }
      if (k >= 1) { res.done = true; res.n.classList.add('bump'); }
    }
    if (res.rec && !res.recShown && t >= 1.5) {
      res.recShown = true; var r = $('result').querySelector('.rec'); if (r) r.classList.add('on'); snd.sfx('record');
    }
  }

  /* ---------- 图鉴 ---------- */
  var cdx = { group: 0 };
  ui.openCodex = function () { cdx.group = 0; renderCodex(true); };
  function groupDone(g) { var c = KG.store.data.codex; return g.items.every(function (id) { return c[id] > 0; }); }
  function renderCodex(selectFirst) {
    var groups = I.groups(), c = KG.store.data.codex, g = groups[cdx.group], i;
    var th = '';
    groups.forEach(function (gr, k) {
      var hasNew = gr.items.some(function (id) { return ui.sessionNew[id]; });
      th += '<div class="tab' + (k === cdx.group ? ' on' : '') + '" data-g="' + k + '">' + '<span class="em gs" data-n="' + I.groupStars(gr) + '">' + ['', '⭐', '⭐⭐', '⭐⭐⭐'][I.groupStars(gr)] + '</span>' + esc(gr.title) + (hasNew && k !== cdx.group ? '<i class="dot"></i>' : '') + '</div>';
    });
    $('cdxTabs').innerHTML = th;
    $('cdxProg').innerHTML = '<span class="em">✨</span> ' + t('codex.lit') + ' <span class="num">' + I.litCount() + ' / ' + I.totalItems() + '</span>';
    var grid = $('cdxGrid'); grid.innerHTML = '';
    var newCount = 0;
    g.items.forEach(function (id, k) {
      var sp = I.byId(id); if (!sp) return;
      var d = document.createElement('div'), lit = c[id] > 0;
      d.className = 'ccard' + (lit ? ' lit' : ''); d.setAttribute('data-id', id);
      d.style.left = (k % 9) * 94 + 'px'; d.style.top = Math.floor(k / 9) * 90 + 'px';
      if (lit) {
        var form = I.form(id), cv = SP.uiCanvas(sp, 44, form);
        d.appendChild(cv); d.setAttribute('data-form', form);
        if (form >= 4) d.classList.add('gold');
        if (ui.sessionNew[id]) {
          d.classList.add('flip'); d.style.animationDelay = (newCount * 0.09) + 's'; newCount++;
          var b = document.createElement('i'); b.className = 'new'; b.textContent = t('codex.newMark'); b.style.fontStyle = 'normal'; d.appendChild(b);
        }
      } else {
        d.innerHTML = '<span class="sil' + (isSym(sp.char) ? ' sym' : '') + '">' + esc(sp.char) + '</span>';
      }
      grid.appendChild(d);
    });
    if (newCount && groupDone(g)) ui.confetti(40, 290, 800, 20);
    if (newCount) snd.sfx('collect');
    g.items.forEach(function (id) { delete ui.sessionNew[id]; });      // 看过就去掉"新"
    if (selectFirst) selectItem(g.items[0], true);
  }
  function selectItem(id, quiet) {
    var sp = I.byId(id); if (!sp) return;
    ui.codexSel = sp;
    var cards = $('cdxGrid').children, i;
    for (i = 0; i < cards.length; i++) {
      var on = cards[i].getAttribute('data-id') === id;
      cards[i].classList.toggle('sel', on);
      if (on && !quiet) { cards[i].classList.remove('pop', 'flip'); void cards[i].offsetWidth; cards[i].classList.add('pop'); }
    }
    renderDetail(sp);
    if (!quiet) speakItem(sp);
  }
  function speakItem(sp) {
    var s = I.speech(sp);
    snd.say(s.text, { lang: s.lang, interrupt: true, priority: 'task' });
    var W = (KG.WORDS || {})[sp.id];
    if (sp.letter && W) snd.say(W.en, { lang: 'en', priority: 'task' });
  }
  function renderDetail(sp) {
    var el = $('cdxDetail'), n = KG.store.data.codex[sp.id] || 0, lit = n > 0, W = (KG.WORDS || {})[sp.id], h = '';
    var deep = U.mix(sp.color.main, sp.color.dark, 0.5);
    h += '<div class="bigrow" id="cdxBig">' + (lit ? '' : '<span class="sil' + (isSym(sp.char) ? ' sym' : '') + '">' + esc(sp.char) + '</span>');
    if (sp.letter) h += '<span class="lower" style="color:' + (lit ? sp.color.main : '#9A9EC0') + '">' + sp.char.toLowerCase() + '</span>';
    h += '</div>';
    if (sp.letter && W) {
      var mark = W.mark === undefined ? 0 : W.mark, word = '';
      for (var k = 0; k < W.en.length; k++) word += k === mark ? '<span style="color:' + deep + '">' + esc(W.en[k]) + '</span>' : esc(W.en[k]);
      h += '<div class="l1 emo em">' + W.emoji + '</div><div class="l2 word num">' + word + (KG.i18n.en() ? '' : '<small>' + esc(W.zh) + '</small>') + '</div>';
    } else if (sp.kind === 'digit' && W && !sp.shift) {
      var cnt = W.count === undefined ? Number(sp.char) : W.count, gs = '';
      if (cnt === 0) gs = '<span class="zero"></span>';
      else { for (var q = 0; q < cnt; q++) { gs += W.emoji; if (q === 4 && cnt > 5) gs += '<br>'; } }
      h += '<div class="l1 grid5 em"' + (cnt > 5 ? ' style="top:160px"' : '') + '>' + gs + '</div><div class="l2 dtxt"><span class="num">' + sp.char + '</span> ' + (KG.i18n.en() ? '' : esc(W.zh) + ' ') + '<span class="num">' + esc(W.en) + '</span></div>';
    } else {
      if (KG.i18n.en()) h += '<div class="l1 zh">' + esc(I.enName(sp)) + '</div>';          // 英文界面只写英文名
      else h += '<div class="l1 zh">' + esc(sp.zh) + '</div><div class="l2 en num">' + esc(sp.en) + '</div>';
      if (sp.shift) h += '<div class="l3 sh">' + t(KG.kb.compact ? 'codex.shiftPage' : 'codex.shift') + '</div>';
    }
    var form = I.formOfCount(n), left = I.toGrow(sp.id);                                   // 形态和"再切 N 次就长大"
    if (lit) h += '<div class="form f' + form + '" data-form="' + form + '">' + t('codex.form.' + form) + '</div>';
    h += '<div class="cnt">' + (lit ? t(n === 1 ? 'codex.count.one' : 'codex.count', { n: n }) + '<br><span class="grow">' + (left > 0 ? t(left === 1 ? 'codex.grow.one' : 'codex.grow', { n: left }) : t('codex.grown')) + '</span>' : t('codex.none')) + '</div><div class="rbtn soft em" id="cdxSay">🔈</div>';
    el.innerHTML = h;
    el.classList.toggle('unlit', !lit);
    if (lit) { var big = $('cdxBig'); big.insertBefore(SP.uiCanvas(sp, 110, form), big.firstChild); }
    click($('cdxSay'), function () { speakItem(sp); }, true);
  }

  /* ---------- 学习情况(家长区) ----------
   * 完整键盘热力图:每个键按"找一找熟悉度"(fam 0–3)或"图鉴切中次数"分 4 档着色;下面列出最近在找一找里答错的键。
   * 数据全部来自本机存档;入口只在家长设置里,孩子的界面不出现任何量化。 */
  var stats = { view: 'fam', on: false };
  function heatLevel(n) { var S = CFG.HEAT.COUNT_STEPS; return n >= S[2] ? 3 : (n >= S[1] ? 2 : (n >= S[0] ? 1 : 0)); }
  function heatData(view) {
    var d = KG.store.data, K = KG.KEYS || {}, H = CFG.HEAT, heat = {}, levels = {};
    Object.keys(K).forEach(function (code) {
      var key = K[code];
      if (!key || !key.rect || !(key.throws || key.special === 'shiftTap')) return;
      var sp = I.spec(key, false), sh = I.spec(key, true), lv;
      if (!sp) return;
      if (view === 'fam') lv = Math.min(3, d.fam[sp.id] || 0);
      else lv = heatLevel((d.codex[sp.id] || 0) + ((sh && sh.id !== sp.id) ? (d.codex[sh.id] || 0) : 0));
      heat[code] = { c: H.COLORS[lv], t: lv === 0 ? '#C9CCF0' : '#1E2152' };
      levels[code] = lv;
    });
    return { heat: heat, levels: levels };
  }
  function renderStats() {
    var H = CFG.HEAT, d = KG.store.data, hd = heatData(stats.view), cv = $('statsCv'), ctx = cv.getContext('2d'), K = KG.KEYS || {};
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    var KB = KG.KEYBOARD || {}, panels = [KB.main || { x: 228, y: 470, w: 824, h: 244 }, KB.arrows || CFG.ARROW_PANEL];
    panels.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); });
    var k = Math.min((cv.width - 16) / (x1 - x0), (cv.height - 16) / (y1 - y0));
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, (cv.width - (x1 - x0) * k) / 2 - x0 * k, (cv.height - (y1 - y0) * k) / 2 - y0 * k);
    var held = KG.kb.shiftHeld; KG.kb.shiftHeld = false;
    KG.kb.draw(ctx, U.now(), { heat: hd.heat, full: true, reduce: true });
    KG.kb.shiftHeld = held;
    stats.levels = hd.levels;
    var list = $('statsSeg').children, i;
    for (i = 0; i < list.length; i++) list[i].classList.toggle('on', list[i].getAttribute('data-v') === stats.view);
    var S = H.COUNT_STEPS, names = stats.view === 'fam'
      ? [t('stats.fam.0'), t('stats.fam.1'), t('stats.fam.2'), t('stats.fam.3')]
      : [t('stats.times', { a: '0' }), t('stats.times', { a: S[0] + '–' + (S[1] - 1) }), t('stats.times', { a: S[1] + '–' + (S[2] - 1) }), t('stats.times', { a: S[2] + '+' })];
    var lh = '';
    for (i = 0; i < 4; i++) lh += '<span class="lg"><i style="background:' + H.COLORS[i] + '"></i>' + names[i] + '</span>';
    $('statsLegend').innerHTML = lh;
    var rec = (d.findRecent || []).filter(function (id) { return !!I.byId(id); });
    $('statsRecent').innerHTML = '<span class="lbl">' + t('stats.recent') + '</span>' + (rec.length ? rec.map(function (id) { return capHtml(id, ''); }).join('') : '<span class="none">' + t('stats.recentNone') + '</span>');
    var m = 0; Object.keys(d.fam).forEach(function (id) { if (d.fam[id] >= 3) m++; });
    $('statsSum').textContent = t('stats.sum', { lit: I.litCount(), total: I.totalItems(), m: m });
  }
  ui.openStats = function (on) {
    stats.on = !!on;
    $('stats').classList.toggle('on', stats.on);
    $('settings').classList.toggle('on', !stats.on && KG.app.state === 'settings');
    if (stats.on) renderStats();
  };
  ui.statsOpen = function () { return stats.on; };
  ui.debugStats = function () { return { view: stats.view, on: stats.on, levels: stats.levels || {} }; };

  /* ---------- 休息提醒 ---------- */
  ui.restUpdate = function (left) {
    $('restNum').textContent = Math.max(0, Math.ceil(left));
    $('restArc').setAttribute('stroke-dashoffset', (314.16 * (1 - U.clamp(left / CFG.REST.SECONDS, 0, 1))).toFixed(1));
  };

  /* ---------- 状态同步 ---------- */
  var VIS = {
    boot: ['boot'], menu: ['menu'], ready: ['hud'], playing: ['hud'], paused: ['hud', 'mask', 'pause'],
    result: ['mask', 'result'], codex: ['codex'], settings: ['menu', 'mask', 'settings'], rest: ['mask', 'rest']
  };
  ui.sync = function (state, prev) {
    var on = VIS[state] || [];
    ['hud', 'boot', 'menu', 'codex', 'mask', 'pause', 'result', 'settings', 'rest'].forEach(function (id) {
      $(id).classList.toggle('on', on.indexOf(id) >= 0);
    });
    $('mask').classList.toggle('rest', state === 'rest');
    stats.on = false; $('stats').classList.remove('on');           // 学习情况页:离开设置就关掉
    document.body.classList.toggle('playing', state === 'playing' || state === 'ready');
    if (holds.length) ui.cancelHolds();
    if (state !== prev) {
      var tips = root.querySelectorAll('.tip');
      for (var ti = 0; ti < tips.length; ti++) if (tips[ti].parentNode) tips[ti].parentNode.removeChild(tips[ti]);
      soundTipKill = null;
    }
    if (state !== 'result') { res = null; if (prev === 'result') clearConfetti(); }
    if (state === 'menu') ui.menuEnter();
    if (state === 'codex' && prev !== 'codex') ui.openCodex();
    if (state !== 'codex') ui.codexSel = null;
    if (state === 'paused') ui.pauseSmall(KG.app.tooSmall());
    if (modeDirty && state !== 'playing') { modeDirty = false; ui.applyLang(); }
    if (state !== 'menu' && soundTipKill) { soundTipKill(); soundTipKill = null; }
    ui.refreshControls();
  };
  ui.pauseSmall = function (small) {
    $('pause').classList.toggle('small', small);
    $('pauseTitle').innerHTML = small ? '<span class="em">🔍</span> ' + t('pause.small') : t('pause.title');
  };

  var lastSlow = 0;
  ui.frame = function (now) {
    var st = KG.app.state, i;
    for (i = holds.length - 1; i >= 0; i--) {
      var h = holds[i], p = (now - h.t0) * 1000 / h.ms;
      if (h.bar) h.bar.setAttribute('stroke-dasharray', (U.clamp(p, 0, 1) * 100).toFixed(1) + ' 100');
      if (p >= 1) h.finish();
    }
    if (st === 'playing' || st === 'ready' || st === 'paused') hudUpdate(now);
    if (st === 'result') resultUpdate(now);
    drawDudus(now);
    if (now - lastSlow > 0.5) { lastSlow = now; checkSoundTip(); }
  };

  var rotEl = null;
  ui.layout = function () {
    var v = KG.view, touch = !!v.touch, nofs = noFs(), i;
    root.style.transform = 'translate(' + v.ox + 'px,' + v.oy + 'px) scale(' + v.s + ')';
    root.classList.toggle('small', !!v.small);                    // 小触屏:关键文字和按钮放大
    root.classList.toggle('compactkb', !!KG.kb.compact);
    root.classList.toggle('nofs', nofs);
    /* 右上角圆按钮:屏幕上至少 44 像素;触屏时按放大后的尺寸重新排开,没有全屏按钮就往右补位 */
    var k = Math.max(1, CFG.TOUCH.MIN_BTN_PX / (64 * v.s));
    root.style.setProperty('--bk', k.toFixed(3));
    ui.btnK = k;                                                  // fx 给文字避让右上角图标条时要用
    var step = touch ? Math.max(80, Math.ceil(64 * k) + 8) : 80;
    ['hud', 'menu'].forEach(function (id) {
      var all = $(id).querySelectorAll('.rbtn[style]'), vis = [];
      for (i = 0; i < all.length; i++) if (!(nofs && all[i].classList.contains('js-fs'))) vis.push(all[i]);
      for (i = 0; i < vis.length; i++) {
        vis[i].style.left = (1192 - (vis.length - 1 - i) * step) + 'px';
        if (id === 'hud' || touch) vis[i].style.transform = k > 1 ? 'scale(' + k + ')' : '';
        else vis[i].style.transform = '';
      }
    });
    if (rotEl) rotEl.classList.toggle('on', !!v.portrait);        // 竖屏:盖住一切,请横过来
  };

  ui.init = function () {
    root = $('ui');
    var F = KG.FONTS || {};
    if (F.cjk) root.style.setProperty('--cjk', F.cjk);
    if (F.latin) root.style.setProperty('--latin', F.latin);
    if (F.emoji) root.style.setProperty('--emoji', F.emoji);
    root.style.setProperty('--numw', SP.rounded() ? 400 : 800);
    buildDom();
    rotEl = document.createElement('div');                        // "请把设备横过来"(在 #ui 之外,不随舞台缩放)
    rotEl.id = 'rotate';
    rotEl.innerHTML = '<div class="ph"><i></i></div><p></p>';
    document.body.appendChild(rotEl);
    click($('btnLang'), function () { KG.app.setLang(KG.i18n.en() ? 'zh' : 'en'); });
    // 主菜单
    click($('btnCodex'), function () { KG.app.go('codex'); });
    var cards = root.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) (function (c) {
      click(c, function () {
        if (KG.app.state !== 'menu' || c.classList.contains('chosen')) return;
        for (var j = 0; j < cards.length; j++) cards[j].classList.add(cards[j] === c ? 'chosen' : 'fade');
        setTimeout(function () { if (KG.app.state === 'menu') KG.app.startMode(c.getAttribute('data-mode')); }, 200);
      });
    })(cards[i]);
    hold($('btnParent'), CFG.HOLD.PARENT, function () { KG.app.go('settings'); }, 'hold.parent', '#FFD166');
    var list = root.querySelectorAll('.js-mute');
    for (i = 0; i < list.length; i++) click(list[i], toggleMute, true);
    list = root.querySelectorAll('.js-fs');
    for (i = 0; i < list.length; i++) click(list[i], toggleFs);
    // HUD
    click($('hudPause'), function () { KG.app.pause('button'); });
    click($('findSay'), function () { G.findRepeat(); }, true);
    // 暂停
    click($('btnResume'), function () { KG.app.resume(); });
    hold($('btnRestart'), CFG.HOLD.PAUSE, function () { KG.app.restart(); }, 'hold.tip', '#FFD166');
    hold($('btnHome'), CFG.HOLD.PAUSE, function () { KG.app.toMenu(); }, 'hold.tip', '#5A1020');
    click($('pMusic'), function () { setSetting('music', !S().music); });
    // 设置
    click($('setClose'), function () { KG.app.go('menu'); });
    click($('btnStats'), function () { ui.openStats(true); });
    click($('statsClose'), function () { ui.openStats(false); });
    $('statsSeg').addEventListener('click', function (e) {
      var sp = e.target.closest ? e.target.closest('span[data-v]') : null;
      if (!sp || shielded()) return;
      snd.sfx('button'); stats.view = sp.getAttribute('data-v'); renderStats();
    });
    list = root.querySelectorAll('.slider');
    for (i = 0; i < list.length; i++) bindSlider(list[i]);
    list = root.querySelectorAll('.toggle');
    for (i = 0; i < list.length; i++) (function (t) { click(t, function () { var k = t.getAttribute('data-key'); setSetting(k, !S()[k]); }); })(list[i]);
    list = root.querySelectorAll('.seg span');
    for (i = 0; i < list.length; i++) (function (sp) {
      click(sp, function () {
        var k = sp.parentNode.getAttribute('data-key'), v = sp.getAttribute('data-v');
        setSetting(k, NUMERIC[k] ? Number(v) : v);
      });
    })(list[i]);
    var bc = $('btnClear');
    hold(bc, CFG.HOLD.CLEAR, function () {
      KG.store.clearProgress(); ui.sessionNew = {};
      $('btnClearTxt').textContent = t('set.cleared');
      setTimeout(function () { $('btnClearTxt').textContent = t('set.clearBtn'); }, 2000);
    }, 'hold.tip', '#5A1020');
    // 图鉴
    click($('cdxBack'), function () { KG.app.go('menu'); });
    $('cdxTabs').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.tab') : null;
      if (!t || shielded()) return;
      snd.sfx('button'); cdx.group = Number(t.getAttribute('data-g')); renderCodex(true);
    });
    $('cdxGrid').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.ccard') : null;
      if (!t || shielded()) return;
      selectItem(t.getAttribute('data-id'), false);
    });
    // 休息
    hold($('restSkip'), CFG.HOLD.REST, function () { KG.app.restDone(); }, 'hold.tip', '#4F5FE0');
    $('mask').addEventListener('pointerdown', function (e) { e.preventDefault(); });
    ui.applyLang();
  };
})();
