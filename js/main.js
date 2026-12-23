/* main.js —— 舞台缩放、状态机(01 第 4.1 节)、主循环、Canvas 分层绘制、失焦/隐藏/全屏处理、
 * 休息提醒累计、?debug=1 调试面板、KG.test 自动化接口。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG, SP = KG.sprites, fx = KG.fx, kb = KG.kb, G = KG.game, ui = KG.ui, inp = KG.input, snd = KG.snd, I = KG.items;
  var C = CFG.C;
  var cv, ctx;
  var view = KG.view = { s: 1, ox: 0, oy: 0, dpr: 1, w: 1280, h: 720, portrait: false, touch: false, small: false };
  KG.debug = /[?&]debug=1/.test(location.search);

  function audio(fn) { try { if (KG.audio) fn(KG.audio); } catch (e) { /* 音频出错不影响游戏 */ } }

  /* ================= 状态机 ================= */
  var app = KG.app = {
    state: 'boot', readyT: 0, readyKind: 'new', readyTotal: 1.5, unlocked: false, focusAt: -9,
    playAccum: 0, restT: 0, awayAt: 0, pendingMode: null, summary: null, fps: 60
  };

  /* 每一次用户手势都调(键盘 keydown;鼠标 pointerdown;触摸 touchend / pointerup / click——iOS 上触摸的按下不算用户激活)。
   * "解锁了没有"以 AudioContext 是否 running 为准,由音频模块自己判断;这里不设一次性的标记,也不看游戏状态。 */
  app.unlock = function (evType) {
    audio(function (a) {
      if (a.unlock) a.unlock(evType || 'gesture'); else a.init();
      if (!app.unlocked) { app.unlocked = true; a.music.start(); }
    });
  };
  app.applySettings = function () {
    var s = KG.store.data.settings;
    audio(function (a) {
      a.setMaster(s.volume); a.setMusicVolume(s.musicVolume); a.setMuted(s.muted);
      a.setMusicEnabled(s.music); a.setVoiceEnabled(s.speech);
    });
    I.applyKbStyle();
  };
  /* 切换语言:界面和朗读一起换,立即生效并存档 */
  app.setLang = function (lang) {
    var s = KG.store.data.settings;
    lang = lang === 'zh' ? 'zh' : 'en';
    if (s.lang !== lang) snd.hush();
    s.lang = lang; s.langSet = true;     // 用户明确选过:此后不再跟随浏览器语言
    KG.store.save();
    I.resetIndex();                      // 功能键果冻下方的小字随语言变
    ui.applyLang();
  };
  function scene() {
    var st = app.state;
    audio(function (a) { if (a.music && a.music.setScene) a.music.setScene((st === 'playing' || st === 'ready') ? 'game' : (st === 'paused' ? 'pause' : 'menu')); });
  }
  app.go = function (state) {
    var prev = app.state;
    app.state = state;
    if (state !== 'playing' && state !== 'ready') { kb.clear(); }
    if (state === 'playing' || state === 'ready') { try { cv.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    if (state === 'menu' || state === 'boot') { G.running = false; G.objs.length = 0; fx.reset(); }
    if (state === 'codex' || state === 'settings') snd.hush();
    inp.resetTrail();
    ui.sync(state, prev);
    scene();
    wakeSync();
  };
  /* 游戏进行中不让屏幕自动熄灭(支持 Screen Wake Lock 的浏览器);暂停、离开、隐藏时放开 */
  var wake = null, wakeBusy = false;
  function wakeSync() {
    var want = (app.state === 'playing' || app.state === 'ready') && !document.hidden;
    try {
      if (want && !wake && !wakeBusy && navigator.wakeLock && navigator.wakeLock.request) {
        wakeBusy = true;
        navigator.wakeLock.request('screen').then(function (l) {
          wakeBusy = false; wake = l;
          l.addEventListener('release', function () { if (wake === l) wake = null; });
          wakeSync();
        }, function () { wakeBusy = false; });
      } else if (!want && wake) { var w = wake; wake = null; w.release().catch(function () {}); }
    } catch (e) { wakeBusy = false; }
  }
  app.bootDone = function () {
    if (app.state !== 'boot') return;
    snd.sfx('button');
    app.go('menu');
  };
  app.toMenu = function () {
    KG.store.save();                     // 暂停回主菜单也把图鉴计数落盘
    snd.hush();
    audio(function (a) { a.resume(); });
    app.go('menu');
  };
  app.startMode = function (mode, direct) {
    audio(function (a) { a.resume(); });
    G.start(mode);
    ui.hudReset();
    if (tooSmall()) { holdForSmall(); return; }      // 窗口过小:不进游戏,停在暂停面板
    if (direct) { app.go('playing'); return; }
    app.readyKind = 'new'; app.readyTotal = CFG.READY_TIME; app.readyT = CFG.READY_TIME;
    app.go('ready');
    snd.sfx('ready');
  };
  /* "窗口太小,请拉大":只对电脑生效;触屏设备的屏幕拉不大,改用紧凑键盘和放大的界面 */
  function tooSmall() { return !view.touch && view.s < CFG.MIN_SCALE; }
  app.tooSmall = tooSmall;
  function holdForSmall() {
    snd.hush(); inp.clearKeys();
    app.go('paused');
    audio(function (a) { a.suspend(); });
  }
  app.pause = function (reason) {
    if (app.state !== 'playing' && app.state !== 'ready') return;
    if (!G.running) return;
    snd.hush();
    inp.clearKeys();
    app.go('paused');
    audio(function (a) { a.suspend(reason === 'blur'); });        // 窗口失焦:硬挂起(彻底没声);其余暂停只压低音乐
  };
  app.resume = function () {
    if (app.state !== 'paused' || tooSmall() || view.portrait) return;
    audio(function (a) { a.resume(); });
    inp.clearKeys();
    app.readyKind = 'resume'; app.readyTotal = CFG.RESUME_TIME; app.readyT = CFG.RESUME_TIME;
    app.go('ready');
  };
  app.restart = function () {
    if (app.state !== 'paused') return;
    app.startMode(G.mode);
  };
  app.escape = function () {
    var st = app.state;
    if (U.now() < (app.escIgnoreUntil || 0)) return;      // 刚因退出全屏而暂停:同一次 Esc 不再把它恢复
    if (st === 'playing' || (st === 'ready' && G.running)) app.pause('esc');
    else if (st === 'paused') app.resume();
    else if (st === 'settings' && ui.statsOpen && ui.statsOpen()) { snd.sfx('button'); ui.openStats(false); }   // 学习情况页:先退回设置
    else if (st === 'codex' || st === 'settings') { snd.sfx('button'); app.go('menu'); }
  };
  app.roundEnded = function (summary) {
    app.summary = summary;
    inp.clearKeys();
    app.go('result');
    ui.showResult(summary);
    snd.sfx(summary.kind === 'over' ? 'finishSoft' : 'finish');
  };
  app.resultAction = function (what) {
    if (app.state !== 'result') return;
    var mins = KG.store.data.settings.restMinutes;
    if (mins > 0 && app.playAccum >= mins * 60) {
      app.restT = CFG.REST.SECONDS;
      G.objs.length = 0; fx.reset();
      app.go('rest');
      audio(function (a) { a.music.stop(); });
      snd.sfx('rest');
      snd.say(KG.t('say.rest'), { lang: KG.i18n.lang(), priority: 'task' });
      return;
    }
    if (what === 'again') app.startMode(G.mode); else app.toMenu();
  };
  app.restDone = function () {
    if (app.state !== 'rest') return;
    app.playAccum = 0;
    audio(function (a) { a.music.start(); });
    app.toMenu();
  };

  /* ================= 失焦、隐藏、全屏 ================= */
  function away() {
    inp.clearKeys(); inp.breakTrail();
    if (!app.awayAt) app.awayAt = Date.now();
    if (app.state === 'playing' || app.state === 'ready') app.pause('blur');
    else { snd.hush(); audio(function (a) { a.suspend(true); }); }
  }
  function back() {
    app.focusAt = U.now();
    if (app.awayAt && Date.now() - app.awayAt > CFG.REST.AWAY_RESET * 1000) app.playAccum = 0;
    app.awayAt = 0;
    audio(function (a) {
      a.resume();
      if (app.state === 'paused') a.suspend();      // 回到暂停面板:音乐保持压低,按钮音照常
    });
    scene();
  }
  function onResize() {
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var dpr = Math.min(window.devicePixelRatio || 1, CFG.MAX_DPR);
    var sa = safeArea(), aw = Math.max(1, w - sa.l - sa.r), ah = Math.max(1, h - sa.t - sa.b);   // 避开刘海和手势条
    view.w = w; view.h = h; view.dpr = dpr;
    view.s = Math.min(aw / CFG.W, ah / CFG.H);
    view.ox = sa.l + (aw - CFG.W * view.s) / 2; view.oy = sa.t + (ah - CFG.H * view.s) / 2;
    view.touch = inp.touchDevice();
    view.portrait = view.touch && h > w;                          // 触屏竖着拿:盖一层"请横过来"
    view.small = view.touch && view.s < CFG.TOUCH.SMALL_SCALE;
    if (!view.portrait) {                                         // 键帽在屏幕上太窄(按实际缩放算,不看 UA):换成分页的紧凑键盘
      var kw = ((KG.KEYS || {}).KeyA || {}).rect ? KG.KEYS.KeyA.rect.w : 48;
      kb.setCompact(view.touch && kw * view.s < CFG.COMPACT.MIN_KEY_PX);
    }
    var bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    ui.layout();
    if (view.portrait && (app.state === 'playing' || app.state === 'ready')) app.pause('rotate');
    if (tooSmall()) {
      if (app.state === 'playing' || app.state === 'ready') app.pause('small');
      if (app.state === 'paused') ui.pauseSmall(true);
    } else if (app.state === 'paused') ui.pauseSmall(false);
  }
  /* 安全区(刘海、圆角、底部手势条):用一个带 env() 内边距的探针元素读出来 */
  var probe = null;
  function safeArea() {
    var z = { l: 0, r: 0, t: 0, b: 0 };
    try {
      if (!probe) {
        probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
          'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
        document.body.appendChild(probe);
      }
      var cs = getComputedStyle(probe);
      z.t = parseFloat(cs.paddingTop) || 0; z.r = parseFloat(cs.paddingRight) || 0;
      z.b = parseFloat(cs.paddingBottom) || 0; z.l = parseFloat(cs.paddingLeft) || 0;
    } catch (e) { /* 不支持 env():按 0 */ }
    if (KG.debugSafe) z = KG.debugSafe;                            // 自动化测试用:模拟刘海
    return z;
  }

  /* ================= 背景 ================= */
  var stars = [];
  (function () {
    var r = U.rng(20240611);
    for (var i = 0; i < 60; i++) stars.push({ x: r(), y: r() * 0.65, rad: 1 + r() * 1.5, a: 0.3 + r() * 0.4, per: 3 + r() * 3, ph: r() * 6.28 });
  })();
  function drawBackground(now) {
    var w = view.w, h = view.h, s = view.s, red = KG.reduced();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, C.skyTop); g.addColorStop(0.55, C.skyMid); g.addColorStop(1, C.skyBot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.star;
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      ctx.globalAlpha = U.clamp(st.a + (red ? 0 : 0.15 * Math.sin(now * 6.283 / st.per + st.ph)), 0, 1);
      ctx.beginPath(); ctx.arc(st.x * w, st.y * h, st.rad * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 山丘(贴窗口底边)
    var lw = w / s, lh = h / s;
    ctx.save(); ctx.scale(s, s);
    ctx.fillStyle = C.hillBack; ctx.beginPath(); ctx.ellipse(lw * 0.25, lh + 60, lw * 0.42, 220, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.hillFront; ctx.beginPath(); ctx.ellipse(lw * 0.78, lh + 90, lw * 0.48, 240, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // 远处星球(舞台坐标)
    stageTransform(0, 0);
    ctx.fillStyle = C.planet; ctx.beginPath(); ctx.arc(190, 170, 46, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.planetRing; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(190, 170, 70, 14, -18 * Math.PI / 180, 0, Math.PI * 2); ctx.stroke();
  }
  function stageTransform(dx, dy) {
    var k = view.dpr * view.s;
    ctx.setTransform(k, 0, 0, k, view.dpr * (view.ox + dx * view.s), view.dpr * (view.oy + dy * view.s));
  }

  function drawReady(now) {
    var t = app.readyTotal - app.readyT, red = KG.reduced();
    var text = KG.t(app.readyKind === 'resume' ? 'ready.resume' : (G.mode === 'find' ? 'ready.find' : (G.mode === 'spell' ? 'ready.spell' : (G.mode === 'auto' ? 'ready.auto' : 'ready.keys'))));
    var emoji = app.readyKind === 'resume' ? '' : (G.mode === 'find' ? '🔍' : (G.mode === 'spell' ? '🧩' : (G.mode === 'auto' ? '☄️' : '⌨️')));
    var size = app.readyKind === 'resume' ? 72 : 52;
    var sc = (red || t >= 0.25) ? 1 : 0.6 + 0.4 * U.ease.outBack(t / 0.25);
    var a = Math.min(1, t / 0.12, app.readyT / 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, a); ctx.translate(640, 250); ctx.scale(sc, sc);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = SP.uiFont(size);
    var tw = ctx.measureText(text).width, ew = emoji ? size + 14 : 0;
    fx.strokeFill(ctx, text, ew / 2, 0, '#FFFFFF', C.ink, 10);
    if (emoji) { ctx.font = size + 'px ' + SP.EMOJI; ctx.fillStyle = '#000'; ctx.fillText(emoji, -tw / 2 - 7, 2); }
    ctx.restore();
  }

  /* ================= 一帧 ================= */
  function render(now) {
    var st = app.state;
    drawBackground(now);
    var sh = (st === 'playing') ? fx.shakeOffset() : { x: 0, y: 0 };
    stageTransform(sh.x, sh.y);
    ctx.lineJoin = 'round';
    if (st !== 'boot' && st !== 'rest') {
      var o;
      if (st === 'codex' && ui.codexSel) {
        var sel = ui.codexSel, codes = sel.id === 'Shift' ? ['ShiftLeft', 'ShiftRight'] : [sel.code];
        if (sel.shift && !kb.compact) codes = codes.concat(['ShiftLeft', 'ShiftRight']);
        kb.showFor(sel.code, sel.shift);                               // 紧凑键盘:翻到这个字符所在的页
        o = { target: codes, targetArrow: true, arrowFor: codes[0], targetShift: !!sel.shift, dim: true, reduce: KG.reduced() };
      } else if (st === 'playing' || st === 'paused' || st === 'ready') {
        o = G.kbOpts();
        if (st === 'ready' && app.readyKind === 'new') o.sweep = (app.readyTotal - app.readyT) / 1.0 * 1.18;
      } else o = { reduce: KG.reduced() };
      kb.draw(ctx, now, o);
    }
    if (st === 'playing' || st === 'paused' || st === 'ready' || st === 'result') {
      fx.drawSubtitle(ctx);
      fx.drawBanner(ctx);                      // 自动抛的升级、冲刺提示:在果冻后面
      G.draw(ctx, now);
      fx.drawParticles(ctx);
      if (st === 'playing') {
        var strokes = inp.strokes();                                   // 鼠标一条,每根手指各一条
        for (var si = 0; si < strokes.length; si++) {
          var S = strokes[si], live = now - S.lastMove < 0.1;
          var spd = live ? S.speed : 0;
          fx.drawTrail(ctx, S.trail, S.head, now, S.trail.length >= 2 && (spd >= CFG.CUT.MIN_SPEED || now - S.lastMove < 0.22), spd >= G.D.CRIT_SPEED);
        }
      }
      fx.drawTexts(ctx, { hideScore: G.hideScore(), comboFrac: G.D.COMBO_WINDOW > 0 ? G.comboT / G.D.COMBO_WINDOW : 0 });
      fx.drawBubbles(ctx);                     // 联想词气泡在飘分、连击、暴击文字之上
      fx.drawVignette(ctx);
      if (st === 'ready') drawReady(now);
    }
  }

  var reported = {};
  function reportOnce(where, e) {
    var k = where + ':' + (e && e.message);
    if (reported[k]) return;
    reported[k] = 1;
    try { console.error('[KG] ' + where + ' error', e); } catch (x) { /* ignore */ }
  }
  var lastTs = 0, fpsAcc = 0, fpsN = 0, dbgEl = null, dbgLast = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var now = U.now();
    var raw = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
    lastTs = ts;
    if (raw > CFG.LONG_FRAME && (app.state === 'playing' || app.state === 'ready')) app.pause('long');
    var dt = Math.min(Math.max(raw, 0), CFG.MAX_DT);
    fpsAcc += raw; fpsN++;
    if (fpsAcc >= 0.5) { app.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    step(dt);
    ctx.save();                                   // 配对的 save/restore:即使绘制中途出错也不会把 clip 留到下一帧
    try { render(now); } catch (e) { reportOnce('render', e); }
    ctx.restore();
    try { ui.frame(now); } catch (e2) { reportOnce('ui', e2); }
    if (KG.debug && now - dbgLast > 0.2) { dbgLast = now; debugPanel(); }
  }
  function step(dt) {
    var st = app.state;
    if (st === 'playing') {
      app.playAccum += dt;
      G.knifeSpeed = inp.liveSpeed();
      G.update(dt, true);
    } else if (st === 'ready') {
      if (app.readyKind === 'new') G.update(dt, false);
      app.readyT -= dt;
      if (app.readyT <= 0) { inp.resetTrail(); if (tooSmall()) holdForSmall(); else app.go('playing'); }
    } else if (st === 'result') {
      G.update(dt, false);
    } else if (st === 'rest') {
      app.restT -= dt;
      ui.restUpdate(app.restT);
      if (app.restT <= 0) app.restDone();
    }
  }
  var dbgTxt = null, dbgRes = null;
  function debugPanel() {
    if (!dbgEl) {
      dbgEl = document.getElementById('debug'); dbgEl.style.display = 'block';
      dbgEl.innerHTML = '<div id="dbgTxt"></div><button id="dbgBeep" type="button">🔊 Test sound</button> <span id="dbgRes"></span>';
      dbgTxt = document.getElementById('dbgTxt'); dbgRes = document.getElementById('dbgRes');
      document.getElementById('dbgBeep').addEventListener('click', function () {      // 在点击手势里:完整解锁 + 0.5 秒蜂鸣
        dbgRes.textContent = '…';
        audio(function (a) { a.testBeep(function (m) { dbgRes.textContent = m; }); });
      }, false);
    }
    var c = G.counts(), q = '-';
    try { if (window.speechSynthesis) q = (speechSynthesis.speaking ? 1 : 0) + (speechSynthesis.pending ? 1 : 0); } catch (e) { q = '-'; }
    var txt = 'fps ' + app.fps + '  state ' + app.state + (G.mode ? '/' + G.mode : '') +
      '\n整字 ' + c.chars + '  碎片 ' + c.frags + '  嘭嘭球 ' + c.bombs + '  粒子 ' + fx.count() +
      '\n刀速 ' + Math.round(G.knifeSpeed || 0) + ' lu/s  s=' + view.s.toFixed(3) + '  dpr=' + view.dpr +
      '\n连击 ' + G.combo + '  连击计时 ' + Math.max(0, G.comboT).toFixed(2) + 's  朗读队列 ' + q +
      '\nt=' + G.t.toFixed(1) + '  分 ' + G.score + '  心 ' + G.hearts + '  保护 ' + Math.max(0, G.grace).toFixed(1) + '  累计 ' + Math.round(app.playAccum) + 's';
    audio(function (a) {
      if (!a.diag) return;
      var d = a.diag();
      txt += '\n— audio —' +
        '\nctx ' + d.ctx + '  ' + d.sampleRate + 'Hz  t=' + d.time + '  log ' + (d.stateLog || '-') +
        '\nhard ' + (d.hardSuspended ? 1 : 0) + '  soft ' + (d.softSuspended ? 1 : 0) + '  needUnlock ' + (d.needUnlock ? 1 : 0) + '  muted ' + (d.muted ? 1 : 0) + '  vol ' + d.master + '  music ' + d.music +
        '\nsfx ' + (d.lastSfx || '-') + ' ' + (d.lastSfxOk === null ? '' : (d.lastSfxOk ? 'ok' : 'REJECT ' + d.lastSfxWhy)) + '  speech ' + d.lastSpeech + '  clips ' + d.clips.ok + '/' + d.clips.bad +
        '\nsilent<audio> ' + d.silentAudio + (d.silentErr ? ' (' + d.silentErr + ')' : '') + '  session ' + d.audioSession + '  ios ' + (d.ios ? 1 : 0) + '  standalone ' + (d.standalone ? 1 : 0) +
        '\nhidden ' + (d.hidden ? 1 : 0) + '  focus ' + (d.hasFocus ? 1 : 0) + '  unlock ×' + d.unlockTries + ' ' + d.lastUnlockEv + '  primed ' + d.primed +
        '\n' + d.os;
    });
    dbgTxt.textContent = txt;
  }

  /* ================= 自动化测试接口 ================= */
  KG.test = {
    state: function () {
      var c = G.counts(), objs = [];
      for (var i = 0; i < G.objs.length; i++) {
        var o = G.objs[i];
        if (o.dead) continue;
        objs.push({
          id: o.id, type: o.type, char: o.spec ? o.spec.char : null,
          x: view.ox + o.x * view.s, y: view.oy + o.y * view.s,
          r: (o.type === 'fragment' ? o.R : o.hitR) * view.s,
          d: o.d === undefined ? null : o.d, guard: o.guard > 0, root: o.root ? o.root.id : null
        });
      }
      return {
        screen: app.state, mode: G.mode, score: G.score, hearts: G.D.HEARTS > 0 && G.mode !== 'find' && G.mode !== 'spell' ? G.hearts : null,
        combo: G.combo, objects: objs, fragments: c.frags, particles: fx.count(), fps: app.fps,
        time: G.t, misses: G.misses, sliced: G.sliced, maxCombo: G.maxCombo, scale: view.s,
        find: G.find ? { index: G.find.idx, target: G.find.spec ? G.find.spec.id : null, code: G.find.spec ? G.find.spec.code : null, phase: G.find.phase, stars: G.find.stars } : null,
        spell: G.spell ? { word: G.spell.word ? G.spell.word.w : null, wi: G.spell.wi, li: G.spell.li, total: G.spell.list.length, phase: G.spell.phase, stars: G.spell.stars, letters: G.spell.letters,
          target: G.spell.spec ? G.spell.spec.id : null, code: G.spell.spec ? G.spell.spec.code : null, done: G.spell.done.map(function (w) { return w.w; }), print: G.spell.print } : null,
        diff: G.diff, autoThrows: G.autoCount || 0,
        level: G.lv ? { lv: G.lv.eff, scoreLv: G.lv.score, ease: G.lv.ease, top: G.lv.top, missRun: G.lv.missRun, hitRun: G.lv.hitRun, sprint: G.lv.sprint, phase: G.autoM.phase, left: G.autoM.left, wait: G.autoM.t, maxChars: G.D.MAX_CHARS } : null,
        litKeys: kb.litCodes(),
        power: (function () {
          var P = G.pw || {}, b = P.bubble, R = CFG.POWER.BUBBLE.R;
          return {
            bubble: b ? { kind: b.kind, x: view.ox + b.x * view.s, y: view.oy + b.y * view.s, r: R * view.s, t: b.t, a: b.a } : null,
            active: P.act ? { slow: P.act.slow, big: P.act.big, double: P.act.double, shield: P.act.shield } : {},
            got: P.got || 0, streak: P.streak || 0, lastDrop: P.lastDrop, rain: !!P.rain
          };
        })(),
        input: inp.mode, compact: kb.compact, page: kb.page, sticky: kb.sticky, portrait: view.portrait, strokes: inp.strokes().filter(function (S) { return S.trail.length > 0; }).length
      };
    },
    start: function (mode) {
      if (['baby', 'easy', 'normal', 'hard', 'find', 'auto', 'spell'].indexOf(mode) < 0) mode = 'easy';
      app.unlock();
      app.startMode(mode, true);
      return true;
    }
  };

  /* ================= 启动 ================= */
  function init() {
    cv = document.getElementById('cv'); ctx = cv.getContext('2d');
    KG.store.load();
    I.applyKbStyle();
    ui.init();
    app.applySettings();
    inp.init();
    onResize();
    ui.sync('boot', null);
    window.addEventListener('resize', onResize, false);
    window.addEventListener('blur', away, false);
    window.addEventListener('focus', back, false);
    window.addEventListener('pageshow', function (e) { if (e && e.persisted) back(); }, false);      // 从往返缓存回来
    document.addEventListener('visibilitychange', function () { if (document.hidden) away(); else back(); wakeSync(); }, false);
    window.addEventListener('orientationchange', function () { onResize(); setTimeout(onResize, 300); }, false);   // iOS 转屏后尺寸稍晚才稳定
    try { if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize, false); } catch (e0) { /* ignore */ }
    try { window.matchMedia('(pointer: coarse)').addEventListener('change', onResize); } catch (e1) { /* 旧浏览器 */ }
    function fsChange() {
      var fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (!fs && (app.state === 'playing' || app.state === 'ready') && U.now() - (app.fsExitByButton || -9) > 1.5) {
        app.pause('fullscreen');             // 只有 Esc(或系统)导致的退出才暂停;按钮主动退出不暂停
        app.escIgnoreUntil = U.now() + 0.3;
      }
      ui.refreshControls(); onResize();
    }
    document.addEventListener('fullscreenchange', fsChange, false);
    document.addEventListener('webkitfullscreenchange', fsChange, false);
    try { if (window.matchMedia) window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', ui.refreshControls); } catch (e) { /* 旧浏览器 */ }
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
