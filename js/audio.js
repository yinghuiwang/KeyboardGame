/*
 * js/audio.js —— 《字母果冻星》音效、背景音乐、朗读(开发 A)
 *
 * 普通脚本,挂在 window.KG.audio 上。接口契约见 docs/03-decisions.md 第三节;
 * 合成配方见 docs/02-ui-ux.md 第 7 节;朗读规则见 docs/01-requirements.md 第 5.7–5.9 节。
 * AudioContext 只在 init() 里创建。任何方法在 init() 之前、或 Web Audio / speechSynthesis
 * 不可用时调用,都静默返回,不抛异常。
 *
 * ── KG.audio 方法 ───────────────────────────────────────────────────────────
 * init()                 幂等。必须在用户手势的处理函数里同步调用(等同 unlock('init')):
 *                        创建或恢复 AudioContext。
 * unlock(evType)         【附加】每一次用户手势都调:只要 AudioContext 还没 running(含 iOS 的 'interrupted'),
 *                        就再试一次 resume + 1 帧静音 buffer;iOS 上同时启动循环的无声 <audio>,
 *                        让静音拨片不影响 Web Audio。触摸请在 touchend / pointerup / click 里调
 *                        (iOS 上 touchstart / pointerdown 不算用户激活)。
 * diag()                 【附加】音频现场状态(调试面板用),见函数处注释。
 * testBeep(cb)           【附加】在点击手势里走一遍完整解锁并直接向输出播 0.5 秒蜂鸣;cb(结果文字)。
 * sfx(name, opts)        播放音效,返回是否真的排入了声音。未知 name 静默忽略。
 * speak(text, opts)      朗读,返回是否已受理。
 * cancelSpeech()         取消正在读的和等待的。
 * speechBusy()           【附加】朗读通道当前是否有一条在读。
 * speechAvailable        boolean。有朗读片段(js/voice-data.js)或有系统语音时为 true;两者都没有为 false。
 * music.start() / music.stop()      八音盒循环;init() 之前调用 start() 会记住,init() 后自动开始。
 * music.setScene(s)      【附加】'menu'(音乐 100%,默认)| 'game'(70%)| 'pause'(30%)。
 * setMaster(v) setMusicVolume(v)    0–100。
 * setMuted(b) setMusicEnabled(b) setVoiceEnabled(b)
 * suspend(hard) / resume()   成对使用。suspend():取消朗读;hard 为 true(窗口失焦,由 main.js 的 blur 事件
 *                        显式传入)或页面已隐藏 → 挂起 AudioContext(彻底没声);否则(Esc 或点按钮暂停)
 *                        → 只把音乐压到 30%,音效照常,
 *                        这样暂停面板上的按钮仍有声音。resume():恢复 AudioContext 和音乐音量;
 *                        若之前被挂起过,音乐从头开始。非暂停状态下重新获得焦点时也请调一次 resume()。
 * voiceInfo()            【附加】{ available, loaded, zh, en, clips, last }:zh / en = 该语言能不能读
 *                        (有片段或有系统语音);clips = 片段数据是否已加载;
 *                        last = 最近一条是怎么读的:'clip'(片段)| 'synth'(系统语音)| null。
 * state()                【附加】'none'(未 init 或不支持)| 'running' | 'suspended' | 'closed';
 *                        主菜单据此决定是否显示"点一下打开声音"。
 * SFX_NAMES              【附加】全部 sfx name 的数组。
 *
 * ── sfx 的全部 name ─────────────────────────────────────────────────────────
 * 契约里的 16 个:
 *   'launch'     按键抛出"咻"
 *   'slice'      切中"啵"。opts.level = 当前连击数(决定音高,>15 不再升高);
 *                opts.size = 碎片相对大小 0–1,省略或 ≥1 表示整字符第一刀,<1 按"碎片的后续刀"
 *                (音量 ×0.7、更短),越小噪声层越亮。自带 45ms 节流。
 *   'combo'      连击跨档(到 3、5、8、12 时调用)。opts.level = 当前音阶级数(连击期间的刀数)。
 *   'crit'       暴击琶音
 *   'miss'       遗漏"咕咚"
 *   'bomb'       嘭嘭球"噗"
 *   'heartLoss'  扣心(下行小三度)。已内置 150ms 延迟,和 'miss' / 'bomb' 同一时刻调用即可。
 *   'powder'     变糖粉。自带 80ms 节流。
 *   'finish'     结算开场。opts.soft = true 用"这一局结束啦"的轻柔版(等同 'finishSoft')。
 *   'button'     按钮点击
 *   'collect'    图鉴点亮"叮咚"
 *   'wrong'      轻提示(抛出被拒绝、找一找按错)。自带 150ms 节流。
 *   'correct'    找一找任务成功
 *   'star'       结算里小键帽 / 小星星弹出。opts.level = 第 k 个(从 1 起),音高逐个升高。
 *   'countdown'  准备音"预备——"(等同 'ready')
 *   'longpress'  长按进行中的上升音。三种用法:
 *                  sfx('longpress', { duration: 1200 })  开始,duration 毫秒内 300→600Hz,到时自动停;
 *                  sfx('longpress', { progress: 0–1 })   逐帧报进度(300ms 没有新进度自动停);
 *                  sfx('longpress', { stop: true })      松手取消(等同 'longpressCancel')。
 * 02 第 7.3 节另有的事件(附加):
 *   'longpressDone'    长按完成(同时停掉上升音)
 *   'longpressCancel'  停掉上升音
 *   'hover'            按钮悬停
 *   'word'             联想词弹出
 *   'task'             找一找:新任务
 *   'ready'            准备音(同 'countdown')
 *   'item'             道具(礼物泡泡)出现:清脆的上行三连音
 *   'itemGet'          戳破礼物泡泡,道具生效
 *   'clean'            "吃干净了":同一个字符的碎片全部化粉(两音钟琴)
 *   'shield'           保护罩挡下一次遗漏或嘭嘭球
 *   'itemEnd'          持续类道具到期(两音下行)
 *   'levelUp'          自动抛模式升到新的速度等级
 *   'timeup'           时间到(宝宝、简单的进度条走完)
 *   'finishSoft'       结算开场的轻柔版
 *   'tick'             结算分数滚动滴答
 *   'record'           新纪录
 *   'rest'             休息提醒
 * 通用 opts:pan(-1–1,立体声位置)、level、size。同时最多 12 个音效声部,超出丢弃最老的。
 *
 * ── speak(text, opts) ───────────────────────────────────────────────────────
 * text   字符串,或字符串数组(数组算一条,按顺序读完,如 ['请按', 'A'])。
 * opts   lang      'zh'(默认)| 'en'
 *        interrupt true 则打断正在读的并清空等待位,立即读
 *        priority  【附加】'task'(找一找提示)> 'char'(字符名,默认)> 'modifier'(修饰键名)> 'idle'(空闲引导)
 *        onlyIfIdle【附加】true 则只在朗读空闲时才读、不进等待位(挑战模式自动抛出的字符用)
 *        clipOnly  【附加】true 则只用预生成片段:查不到片段就不读(返回 false),不退回系统语音(第一刀读"A, Apple"用)
 * 声音来源:优先播放 js/voice-data.js 里预生成的神经语音片段(KG.VOICE,由 tools/gen-voice.py 生成;
 *   中文 zh-CN-XiaoyiNeural 活泼女声,英文 en-US-AnaNeural 小女孩声),片段经 Web Audio 播放,
 *   受主音量、静音控制。一条里的每一段都查得到片段才用片段(如 ['请按', 'A']、'Press A'、'这是 B'
 *   会拆开逐段拼接);查不到、AudioContext 没在运行、voice-data.js 没加载或解码失败时,
 *   整条退回 speechSynthesis(同档内优先女声,pitch 1.25,rate 0.85)。
 *   查片段前会把文本归一化(小写、去掉标点和首尾空白),所以"太棒啦"和"太棒啦!"是同一条。
 *   voice-data.js 是可选的,放在 audio.js 之前或之后加载都可以(建议之前)。
 * 规则(01 第 5.8、5.9 节;对片段和系统语音同样生效):
 *   · 最多"1 条在读 + 1 条等待"。忙时新请求替换等待位(优先级低于等待位的被拒绝)。
 *   · 在读的那条超过 2.5 秒且有等待项:取消它,读等待项。
 *   · priority 为 'modifier' 的同一文本 3 秒内只读一次。
 *   · 中文模式下,文本里单独出现的一个拉丁字母(如 'A'、'请按 A' 里的 A)交给英文语音,没有英文语音就用中文语音。
 *   · 中文模式没有中文语音但有英文语音:按英文读(键名通过 KG.KEYS 的 zh→en 对照翻译;
 *     "请按""这是""再按一次""按一个键试试"等内置短语也会翻译;翻译不了的非 ASCII 文本不读)。
 *   · 英文模式没有英文语音但有中文语音:按中文文本和中文语音读(同样通过对照表翻译,翻译不了就原样读)。
 *   · 以上两条降级只针对系统语音;有片段时两种语言都能读,不会触发。
 *   · 静音、朗读关闭、既没有片段也没有系统语音:不读,返回 false。
 *   · 朗读期间背景音乐压到 40%,读完 300ms 内恢复。
 */
(function () {
  'use strict';

  var W = window;
  var KG = W.KG = W.KG || {};

  function noop() {}
  function clamp(v, lo, hi) { v = +v; if (!(v === v)) v = lo; return v < lo ? lo : v > hi ? hi : v; }
  function later(fn, ms) { try { return setTimeout(fn, ms); } catch (e) { return 0; } }
  function unlater(id) { try { if (id) clearTimeout(id); } catch (e) {} }
  /* 页面是否在前台:只看 document.hidden。不用 document.hasFocus()——iOS 装到主屏幕后和一些应用内
   * WebView 里它可能长期返回 false;"窗口失焦即挂起"由 main.js 在 blur 事件里显式传给 suspend(true)。 */
  function pageActive() {
    try {
      if (typeof document === 'undefined' || !document) return true;
      if (document.hidden) return false;
    } catch (e) {}
    return true;
  }
  /* iOS / iPadOS(含伪装成 Mac 的 iPad) */
  function isIOS() {
    try {
      var n = W.navigator || {};
      if (/iP(hone|ad|od)/.test(String(n.userAgent || '') + ' ' + String(n.platform || ''))) return true;
      return n.platform === 'MacIntel' && (n.maxTouchPoints || 0) > 1;
    } catch (e) { return false; }
  }

  /* ───────────────────────── 状态 ───────────────────────── */

  var st = { master: 70, musicVol: 30, muted: false, musicOn: true, voiceOn: true };

  var ctx = null;            // AudioContext,只在 init() 里创建
  var master = null, comp = null, sfxBus = null, musicBus = null, voiceBus = null, bassFilter = null, noiseBuf = null;
  var hardSuspended = false; // suspend() 时页面不在前台:AudioContext 已挂起
  var softSuspended = false; // suspend() 之后、resume() 之前:音乐压到 30%
  var needUnlock = true;     // AudioContext 还没 running(或被系统打断):下一次用户手势要重新解锁
  var D = {                  // 诊断(diag() 用)
    tries: 0, lastEv: '', lastSfx: '', lastSfxOk: null, lastSfxWhy: '', silentErr: '', primed: 0, beep: '', stateLog: []
  };
  var scene = 'menu';
  var SCENE_GAIN = { menu: 1.0, game: 0.7, pause: 0.3 };
  var ducked = false;        // 朗读中

  /* ───────────────────────── 音频图(02 第 7.1 节) ───────────────────────── */

  function buildGraph() {
    master = ctx.createGain();
    master.gain.value = st.muted ? 0 : st.master / 100;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 6;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    master.connect(comp);
    comp.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);

    voiceBus = ctx.createGain();                   // 朗读片段
    voiceBus.gain.value = 1;
    voiceBus.connect(master);

    bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 600;
    bassFilter.connect(musicBus);

    var len = Math.floor(ctx.sampleRate);          // 1 秒白噪声
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function rampTo(param, value, secs) {
    try {
      var t = ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(value, t + Math.max(0.005, secs));
    } catch (e) {
      try { param.value = value; } catch (e2) {}
    }
  }

  function tryResumeCtx() {
    try {
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) {
        var p = ctx.resume();
        if (p && p.catch) p.catch(noop);
      }
    } catch (e) {}
  }

  function applyMaster(secs) {
    if (!ctx) return;
    rampTo(master.gain, st.muted ? 0 : st.master / 100, secs == null ? 0.05 : secs);
  }

  function musicTarget() {
    if (!st.musicOn || !music.playing) return 0;
    var k = softSuspended ? SCENE_GAIN.pause : (SCENE_GAIN[scene] || 1);
    return (st.musicVol / 100) * k * (ducked ? 0.4 : 1);
  }
  function applyMusicGain(secs) {
    if (!ctx) return;
    rampTo(musicBus.gain, musicTarget(), secs);
  }

  /* ───────────────────────── 音效声部 ───────────────────────── */

  var MAX_VOICES = 12;
  var voices = [];           // 活着的声部,老的在前
  var dying = [];            // 被掐掉、等着断开连接的声部

  function disposeVoice(v) {
    try { v.out.disconnect(); } catch (e) {}
    try { if (v.pan) v.pan.disconnect(); } catch (e) {}
  }
  function pruneVoices() {
    var t = ctx.currentTime, i;
    for (i = voices.length - 1; i >= 0; i--) {
      if (voices[i].end + 0.05 < t) { disposeVoice(voices[i]); voices.splice(i, 1); }
    }
    for (i = dying.length - 1; i >= 0; i--) {
      if (dying[i].end + 0.05 < t) { disposeVoice(dying[i]); dying.splice(i, 1); }
    }
  }
  function killVoice(v) {
    var t = ctx.currentTime;
    try {
      v.out.gain.cancelScheduledValues(t);
      v.out.gain.setValueAtTime(v.out.gain.value, t);
      v.out.gain.linearRampToValueAtTime(0, t + 0.012);
    } catch (e) {}
    for (var i = 0; i < v.srcs.length; i++) {
      try { v.srcs[i].stop(t + 0.03); } catch (e) {}
    }
    v.end = t + 0.03;
    dying.push(v);
  }
  function newVoice(opts) {
    while (voices.length >= MAX_VOICES) killVoice(voices.shift());
    var out = ctx.createGain();
    out.gain.value = 1;
    var v = { out: out, pan: null, srcs: [], end: ctx.currentTime };
    var pan = opts && typeof opts.pan === 'number' && opts.pan === opts.pan ? clamp(opts.pan, -1, 1) : 0;
    if (pan !== 0 && ctx.createStereoPanner) {
      v.pan = ctx.createStereoPanner();
      v.pan.pan.value = pan;
      out.connect(v.pan);
      v.pan.connect(sfxBus);
    } else {
      out.connect(sfxBus);
    }
    voices.push(v);
    return v;
  }

  // 包络:线性起音到 peak,再指数衰减到 0.001
  function envelope(param, t, attack, decay, peak) {
    peak = Math.max(0.002, peak);
    param.setValueAtTime(0.0001, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(0.001, t + attack + decay);
    return t + attack + decay + 0.02;
  }

  // 一个振荡器层。o: { to, glide(秒), dest, vib: { rate, depth } }
  function tone(v, type, freq, t, attack, decay, peak, o) {
    o = o || {};
    var osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.glide);
    var g = ctx.createGain();
    g.gain.value = 0;
    var end = envelope(g.gain, t, attack, decay, peak);
    osc.connect(g);
    g.connect(o.dest || v.out);
    if (o.vib) {
      var lfo = ctx.createOscillator();
      var lg = ctx.createGain();
      lfo.frequency.value = o.vib.rate;
      lg.gain.value = o.vib.depth;
      lfo.connect(lg);
      lg.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(end);
      v.srcs.push(lfo);
    }
    osc.start(t);
    osc.stop(end);
    v.srcs.push(osc);
    if (end > v.end) v.end = end;
  }

  // 一个噪声层。o: { to, glide(秒), q }
  function noise(v, filterType, freq, t, attack, decay, peak, o) {
    o = o || {};
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.glide);
    if (o.q) f.Q.value = o.q;
    var g = ctx.createGain();
    g.gain.value = 0;
    var end = envelope(g.gain, t, attack, decay, peak);
    src.connect(f);
    f.connect(g);
    g.connect(v.out);
    src.start(t, Math.random() * 0.8);
    src.stop(end);
    v.srcs.push(src);
    if (end > v.end) v.end = end;
  }

  // 钟琴音色:基频 + 2 倍频 ×0.3 + 3.01 倍频 ×0.12
  function bell(v, freq, t, attack, decay, peak) {
    tone(v, 'sine', freq, t, attack, decay, peak);
    tone(v, 'sine', freq * 2, t, attack, decay, peak * 0.3);
    tone(v, 'sine', freq * 3.01, t, attack, decay, peak * 0.12);
  }

  /* ───────────────────────── 音高 ───────────────────────── */

  // 连击音阶:C 大调五声,C4 起 15 级(02 第 7.2 节)
  var SCALE = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00,
               1046.50, 1174.66, 1318.51, 1567.98, 1760.00];
  var N = {
    F2: 87.31, G2: 98.00, A2: 110.00, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.00,
    C4: 261.63, E4: 329.63, G4: 392.00, A4: 440.00,
    C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.00,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.00, C7: 2093.00
  };
  function scaleFreq(level) {
    var n = Math.round(clamp(level == null ? 1 : level, 1, 15));
    return SCALE[n - 1];
  }

  /* ───────────────────────── 各事件的配方(02 第 7.3 节) ───────────────────────── */

  var SFX = {
    launch: function (v, t) {
      var k = 1 + (Math.random() * 2 - 1) * 0.03;
      tone(v, 'triangle', 330 * k, t, 0.005, 0.16, 0.12, { to: 660 * k, glide: 0.12 });
    },
    slice: function (v, t, o) {
      var level = o.level == null ? 1 : +o.level || 1;
      // 超过 15 级:不钉在最高音上,而是在最高五级(11–15,C6–A6)里循环
      if (level > 15) level = 11 + (level - 11) % 5;
      var f = scaleFreq(level);                    // 基音最高 A6 = 1760Hz
      var size = o.size == null ? 1 : clamp(o.size, 0, 1);
      var frag = size < 1;
      var vol = frag ? 0.7 : 1;
      var bright = 1 + (1 - size) * 0.5;           // 碎片越小,噪声层越亮
      var sp = o.speed == null ? 0.33 : clamp(+o.speed || 0, 0, 1);   // 刀速 / 暴击速度:越快,"嚓"越亮、越长
      var nDecay = 0.05 + 0.05 * sp;
      // 三层名义峰值合计 0.075 + 0.165 + 0.045 = 0.285(≤ 0.30)
      noise(v, 'bandpass', (1800 + 1800 * sp) * bright, t, 0.002, nDecay, 0.075 * vol, { to: 900 * bright, glide: nDecay, q: 1.2 });
      tone(v, 'sine', Math.max(f, Math.min(f * 1.5, 1760)), t, 0.003, frag ? 0.12 : 0.18, 0.165 * vol, { to: f, glide: 0.04 });   // 起音的滑音也不超过 1760Hz
      if (f <= 880) tone(v, 'sine', f * 2, t, 0.003, 0.09, 0.045 * vol);     // 2 倍频泛音:基音超过 880Hz 就不加(避免 1760Hz 以上的高音)
    },
    combo: function (v, t, o) {
      tone(v, 'triangle', Math.min(scaleFreq(o.level) * 2, 1760), t, 0.005, 0.25, 0.10);   // 高八度,但不超过 1760Hz
    },
    crit: function (v, t) {
      var seq = [N.C6, N.E6, N.G6, N.C7];
      for (var i = 0; i < seq.length; i++) tone(v, 'triangle', seq[i], t + i * 0.055, 0.004, 0.2, 0.18);
      noise(v, 'highpass', 6000, t, 0.01, 0.32, 0.05);
    },
    powder: function (v, t) {
      noise(v, 'highpass', 4000, t, 0.003, 0.12, 0.05);
    },
    wrong: function (v, t) {
      tone(v, 'sine', N.G4, t, 0.005, 0.09, 0.07);
    },
    miss: function (v, t) {
      tone(v, 'sine', 300, t, 0.01, 0.26, 0.16, { to: 140, glide: 0.22 });
    },
    heartLoss: function (v, t) {
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      lp.connect(v.out);
      t += 0.15;
      tone(v, 'triangle', N.E4, t, 0.008, 0.14, 0.18, { dest: lp });
      tone(v, 'triangle', N.C4, t + 0.14, 0.008, 0.26, 0.18, { dest: lp });
    },
    bomb: function (v, t) {
      tone(v, 'sine', 160, t, 0.012, 0.32, 0.30, { to: 55, glide: 0.28 });
      noise(v, 'lowpass', 500, t, 0.012, 0.35, 0.18);
      tone(v, 'sine', 220, t + 0.15, 0.01, 0.3, 0.10, { vib: { rate: 18, depth: 40 } });
    },
    word: function (v, t) {
      tone(v, 'sine', 500, t, 0.003, 0.09, 0.10, { to: 900, glide: 0.05 });
    },
    collect: function (v, t) {
      bell(v, N.G5, t, 0.002, 0.5, 0.20);
      bell(v, N.C6, t + 0.11, 0.002, 0.5, 0.20);
    },
    grow: function (v, t) {                        // 果冻长大(跨过形态阈值):三音上行 C5→E5→G5(基音 + 八度泛音,最高 1568Hz)
      [[N.C5, 0, 0.3, 0.14], [N.E5, 0.1, 0.3, 0.14], [N.G5, 0.2, 0.55, 0.16]].forEach(function (n) {
        tone(v, 'sine', n[0], t + n[1], 0.002, n[2], n[3]);
        tone(v, 'sine', n[0] * 2, t + n[1], 0.002, n[2], n[3] * 0.3);
      });
    },
    shiny: function (v, t) {                       // 切开闪亮果冻:高八度的两音(纯正弦,不带泛音,最高 1760Hz)
      tone(v, 'sine', N.G6, t, 0.002, 0.3, 0.13);
      tone(v, 'sine', 1760, t + 0.09, 0.002, 0.5, 0.13);
      tone(v, 'sine', N.C6, t + 0.09, 0.002, 0.5, 0.04);
    },
    clean: function (v, t) {                       // "吃干净了":一个字符的碎片全部化粉,两音钟琴 G5→C6
      bell(v, N.G5, t, 0.002, 0.35, 0.12);
      bell(v, N.C6, t + 0.09, 0.002, 0.5, 0.12);
    },
    shield: function (v, t) {                      // 保护罩挡下一次遗漏或嘭嘭球:短促上滑
      tone(v, 'sine', 500, t, 0.004, 0.14, 0.10, { to: 700, glide: 0.09 });
    },
    itemEnd: function (v, t) {                     // 持续道具到期:两音下行 E5→C5
      tone(v, 'sine', N.E5, t, 0.005, 0.16, 0.08);
      tone(v, 'sine', N.C5, t + 0.12, 0.005, 0.24, 0.08);
    },
    item: function (v, t) {                        // 礼物泡泡出现:清脆的上行三连音
      bell(v, N.E6, t, 0.002, 0.25, 0.13);
      bell(v, N.G6, t + 0.07, 0.002, 0.25, 0.13);
      bell(v, N.C7, t + 0.14, 0.002, 0.5, 0.13);
    },
    itemGet: function (v, t) {                     // 戳破礼物泡泡:"啵"一声加上行琶音
      tone(v, 'sine', 420, t, 0.003, 0.09, 0.16, { to: 980, glide: 0.07 });
      bell(v, N.C6, t + 0.05, 0.002, 0.3, 0.16);
      bell(v, N.E6, t + 0.12, 0.002, 0.3, 0.16);
      bell(v, N.G6, t + 0.19, 0.002, 0.3, 0.16);
      bell(v, N.C7, t + 0.26, 0.002, 0.6, 0.16);
    },
    levelUp: function (v, t) {                     // 自动抛升级:上行的四个音,像小火箭加速
      tone(v, 'triangle', N.C5, t, 0.004, 0.16, 0.14);
      tone(v, 'triangle', N.E5, t + 0.09, 0.004, 0.16, 0.14);
      tone(v, 'triangle', N.G5, t + 0.18, 0.004, 0.16, 0.14);
      bell(v, N.C6, t + 0.27, 0.003, 0.5, 0.17);
    },
    task: function (v, t) {
      bell(v, N.E5, t, 0.002, 0.35, 0.16);
      bell(v, N.G5, t + 0.12, 0.002, 0.35, 0.16);
    },
    correct: function (v, t) {
      bell(v, N.C6, t, 0.002, 0.3, 0.20);
      bell(v, N.E6, t + 0.08, 0.002, 0.3, 0.20);
      bell(v, N.G6, t + 0.16, 0.002, 0.6, 0.20);
    },
    hover: function (v, t) {
      tone(v, 'sine', 880, t, 0.002, 0.03, 0.04);
    },
    button: function (v, t) {
      tone(v, 'sine', 660, t, 0.003, 0.11, 0.15, { to: 990, glide: 0.06 });
    },
    longpressDone: function (v, t) {
      tone(v, 'sine', 660, t, 0.003, 0.11, 0.15, { to: 990, glide: 0.06 });
      tone(v, 'triangle', N.G5, t + 0.06, 0.003, 0.2, 0.15);
    },
    ready: function (v, t) {
      tone(v, 'triangle', N.C5, t, 0.005, 0.22, 0.14);
      tone(v, 'triangle', N.G5, t + 0.18, 0.005, 0.22, 0.14);
    },
    timeup: function (v, t) {
      bell(v, N.G5, t, 0.003, 0.4, 0.14);
      bell(v, N.E5, t + 0.16, 0.003, 0.4, 0.14);
      bell(v, N.C5, t + 0.32, 0.003, 0.4, 0.14);
    },
    finish: function (v, t, o) {
      if (o.soft) { SFX.finishSoft(v, t); return; }
      var seq = [N.C5, N.E5, N.G5, N.C6], i;
      for (i = 0; i < 4; i++) {
        tone(v, 'triangle', seq[i], t + i * 0.14, 0.005, 0.22, 0.18);
        tone(v, 'sine', seq[i] * 2, t + i * 0.14, 0.005, 0.22, 0.18 * 0.4);
      }
      for (i = 0; i < 4; i++) {
        tone(v, 'triangle', seq[i], t + 0.56, 0.008, 0.9, 0.10);
        tone(v, 'sine', seq[i] * 2, t + 0.56, 0.008, 0.9, 0.10 * 0.4);
      }
    },
    finishSoft: function (v, t) {
      var seq = [N.C5, N.E5, N.G5];
      for (var i = 0; i < 3; i++) tone(v, 'sine', seq[i], t + i * 0.22, 0.01, 0.4, 0.13);
    },
    star: function (v, t, o) {
      var k = Math.round(clamp(o.level == null ? 1 : o.level, 1, 10));
      tone(v, 'sine', scaleFreq(5 + k), t, 0.002, 0.1, 0.06);
    },
    tick: function (v, t) {
      tone(v, 'sine', 1200, t, 0.001, 0.02, 0.03);
    },
    record: function (v, t) {
      var seq = [N.C6, N.D6, N.E6, N.G6, N.A6, N.C7];
      for (var i = 0; i < seq.length; i++) tone(v, 'sine', seq[i], t + i * 0.045, 0.002, 0.12, 0.12);
    },
    rest: function (v, t) {
      bell(v, N.G4, t, 0.01, 0.7, 0.14);
      bell(v, N.E4, t + 0.35, 0.01, 0.7, 0.14);
      bell(v, N.C4, t + 0.70, 0.01, 0.7, 0.14);
    }
  };
  SFX.countdown = SFX.ready;

  // 同名音效的最小间隔(秒)。slice / powder / wrong 是 02 规定的;其余是防乱拍的保险。
  var MIN_GAP = {
    slice: 0.045, powder: 0.08, wrong: 0.15,
    launch: 0.03, combo: 0.045, hover: 0.05, button: 0.03, tick: 0.04, star: 0.03,
    miss: 0.08, word: 0.06, crit: 0.2, bomb: 0.1, heartLoss: 0.2, collect: 0.08,
    item: 0.3, itemGet: 0.15, levelUp: 0.5, clean: 0.25, shield: 0.2, itemEnd: 0.3, grow: 0.3, shiny: 0.15
  };
  var lastPlayed = {};

  /* ───────────────────────── 长按上升音 ───────────────────────── */

  var lp = null;             // { osc, gain, timer }

  function longpressStop() {
    var cur = lp;
    lp = null;
    if (!cur) return;
    unlater(cur.timer);
    try {
      var t = ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
      cur.gain.gain.linearRampToValueAtTime(0, t + 0.05);
      cur.osc.stop(t + 0.07);
      later(function () { try { cur.gain.disconnect(); } catch (e) {} }, 200);
    } catch (e) {}
  }
  function longpressBegin() {
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(300, t);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.03);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    lp = { osc: osc, gain: g, timer: 0 };
  }
  function longpress(o) {
    if (o.stop) { longpressStop(); return false; }
    if (!canPlay()) return false;
    var t = ctx.currentTime;
    if (typeof o.progress === 'number') {
      if (!lp) longpressBegin();
      var p = clamp(o.progress, 0, 1);
      lp.osc.frequency.setTargetAtTime(300 + 300 * p, t, 0.03);
      unlater(lp.timer);
      lp.timer = later(longpressStop, p >= 1 ? 60 : 300);
      return true;
    }
    longpressStop();
    var dur = clamp(o.duration == null ? 1200 : o.duration, 100, 10000) / 1000;
    longpressBegin();
    lp.osc.frequency.linearRampToValueAtTime(600, t + dur);
    lp.timer = later(longpressStop, dur * 1000 + 30);
    return true;
  }

  /* ───────────────────────── sfx 入口 ───────────────────────── */

  // 现在能不能排入声音。AudioContext 尚未运行时最多允许 2 个声部"预排",避免解锁那一刻一起炸出来。
  var whyNot = '';
  function canPlay() {
    whyNot = '';
    if (!ctx) { whyNot = 'no-ctx'; return false; }
    if (st.muted) { whyNot = 'muted'; return false; }
    if (ctx.state === 'closed') { whyNot = 'closed'; return false; }
    if (hardSuspended) { whyNot = 'hard-suspended'; return false; }      // 只有 resume() 或用户手势(unlock)能叫醒
    if (ctx.state !== 'running') {
      tryResumeCtx();
      if (voices.length >= 2) { whyNot = 'ctx-' + ctx.state; return false; }
    }
    return true;
  }
  function noteSfx(name, ok, why) { D.lastSfx = name; D.lastSfxOk = ok; D.lastSfxWhy = ok ? '' : why; return ok; }

  function sfx(name, opts) {
    try {
      var o = opts || {};
      if (name === 'longpressCancel') { longpressStop(); return false; }
      if (name === 'longpress') return longpress(o);
      if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(SFX, name)) return false;
      if (name === 'longpressDone') longpressStop();
      if (!canPlay()) return noteSfx(name, false, whyNot);
      var t = ctx.currentTime;
      var gap = MIN_GAP[name];
      if (gap && lastPlayed[name] != null && t - lastPlayed[name] < gap && t >= lastPlayed[name]) return name === 'hover' ? false : noteSfx(name, false, 'throttled');
      lastPlayed[name] = t;
      pruneVoices();
      var v = newVoice(o);
      SFX[name](v, t + 0.002, o);
      return name === 'hover' ? true : noteSfx(name, true, '');
    } catch (e) {
      return noteSfx(name, false, 'error: ' + (e && e.message));
    }
  }

  /* ───────────────────────── 背景音乐(02 第 7.4 节) ───────────────────────── */

  var STEP = 60 / 96 / 2;    // 一个八分音符 0.3125 秒
  var LOOKAHEAD = 0.2;       // 每 50ms 把未来 200ms 的音符排入
  var MELODY = [
    ['E5', 0, 'G5', 0, 'A5', 0, 'G5', 0],
    ['E5', 0, 'D5', 0, 'C5', 0, 0, 0],
    ['A4', 0, 'C5', 0, 'D5', 0, 'C5', 0],
    ['D5', 0, 'E5', 0, 'D5', 0, 0, 0],
    ['E5', 0, 'G5', 0, 'A5', 0, 'C6', 0],
    ['A5', 0, 'G5', 0, 'E5', 0, 0, 0],
    ['D5', 0, 'C5', 0, 'A4', 0, 'C5', 0],
    ['D5', 0, 0, 0, 'C5', 0, 0, 0]
  ];
  var BASS_ROOT = ['C3', 'A2', 'F2', 'G2', 'C3', 'A2', 'F2', 'G2'];
  var BASS_FIFTH = ['G3', 'E3', 'C3', 'D3', 'G3', 'E3', 'C3', 'D3'];

  var music = {
    wanted: false,           // start() 之后、stop() 之前
    playing: false,          // 调度器在跑
    timer: 0,
    step: 0,
    nextTime: 0
  };

  function musicNote(type, freq, t, attack, decay, peak, dest) {
    var osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.value = 0;
    var end = envelope(g.gain, t, attack, decay, peak);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(end);
    osc.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  function scheduleStep(step, t) {
    var bar = (step >> 3) % 8, pos = step & 7;
    var m = MELODY[bar][pos];
    if (m) {
      musicNote('sine', N[m], t, 0.004, 0.6, 0.16, musicBus);
      musicNote('sine', N[m] * 2, t, 0.004, 0.6, 0.16 * 0.25, musicBus);
    }
    if (pos === 0) musicNote('triangle', N[BASS_ROOT[bar]], t, 0.02, 1.1, 0.14, bassFilter);
    else if (pos === 4) musicNote('triangle', N[BASS_FIFTH[bar]], t, 0.02, 1.1, 0.14, bassFilter);
  }
  function musicTick() {
    try {
      if (!ctx || !music.playing || ctx.state !== 'running') return;
      var now = ctx.currentTime;
      // 定时器被长时间卡住(后台标签页等):不补排过去的音符,从现在接着走
      if (music.nextTime < now - 0.05) music.nextTime = now + 0.05;
      while (music.nextTime < now + LOOKAHEAD) {
        scheduleStep(music.step, music.nextTime);
        music.step = (music.step + 1) % 64;
        music.nextTime += STEP;
      }
    } catch (e) {}
  }
  function musicBegin() {
    if (!ctx || music.playing || !music.wanted || !st.musicOn) return;
    music.playing = true;
    music.step = 0;
    music.nextTime = ctx.currentTime + 0.1;
    try { music.timer = setInterval(musicTick, 50); } catch (e) {}
    applyMusicGain(0.15);
    musicTick();
  }
  function musicHalt(fade) {
    if (!music.playing) return;
    music.playing = false;
    try { clearInterval(music.timer); } catch (e) {}
    music.timer = 0;
    if (ctx) rampTo(musicBus.gain, 0, fade);       // 已排入的音符在淡出里自然收尾
  }

  /* ───────────────────────── 朗读(01 第 5.7–5.9 节) ───────────────────────── */

  var synth = null, Utter = null;
  try {
    synth = W.speechSynthesis || null;
    Utter = W.SpeechSynthesisUtterance || null;
    if (!synth || !Utter || typeof synth.speak !== 'function') { synth = null; Utter = null; }
  } catch (e) { synth = null; Utter = null; }

  var zhVoice = null, enVoice = null;
  var voicesLoaded = false;  // getVoices() 拿到过非空列表
  var speechUnlocked = false;

  var synthDead = false;     // 等了 2 秒仍没有任何系统语音
  var lastSource = null;     // 最近一条怎么读的:'clip' | 'synth'

  // 兜底的系统语音尽量接近女孩声音:同档内优先女声,避开男声和搞怪音色
  var GOOD_VOICE = /samantha|ava|allison|susan|karen|victoria|zoe|nicky|moira|tessa|fiona|kate|serena|google us english|aria|jenny|zira|michelle|\bana\b|ting-?ting|婷婷|lili|li-?mu|mei-?jia|sin-?ji|google 普通话|xiaoxiao|xiaoyi|huihui|yaoyao|hanhan|female|女/i;
  var MALE_VOICE = /alex|daniel|fred|\btom\b|aaron|arthur|oliver|gordon|ralph|bruce|junior|eddy|reed|rocko|grandpa|david|\bmark\b|\bguy\b|george|kangkang|yunxi|yunyang|yunjian|\bmale\b|男/i;
  var SYNTH_RATE = 0.85, SYNTH_PITCH = 1.25;
  var NOVELTY_VOICE = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|deranged|hysterical|pipe organ/i;

  function scoreVoice(v, exact, prefix) {
    var lang = String(v.lang || '').replace('_', '-').toLowerCase();
    var s;
    if (lang.indexOf(exact) === 0) s = 200;
    else if (lang.indexOf(prefix) === 0) s = 100;
    else return -1;
    if (v.localService) s += 20;                   // 01:同等条件下本地语音优先
    var name = String(v.name || '');
    if (NOVELTY_VOICE.test(name)) s -= 15;         // 同一档里避开 macOS 的搞怪音色
    else if (GOOD_VOICE.test(name)) s += 8;
    else if (MALE_VOICE.test(name)) s -= 8;
    if (v['default']) s += 2;
    return s;
  }
  function pickVoice(list, exact, prefix) {
    var best = null, bestScore = -1;
    for (var i = 0; i < list.length; i++) {
      var s = scoreVoice(list[i], exact, prefix);
      if (s > bestScore) { best = list[i]; bestScore = s; }
    }
    return best;
  }
  function loadVoices() {
    if (!synth) return;
    try {
      var list = synth.getVoices() || [];
      if (!list.length) return;
      voicesLoaded = true;
      zhVoice = pickVoice(list, 'zh-cn', 'zh');
      enVoice = pickVoice(list, 'en-us', 'en');
      synthDead = false;
      refreshAvailable();
    } catch (e) {}
  }
  function synthUsable() { return !!synth && !synthDead; }
  function refreshAvailable() {
    api.speechAvailable = synthUsable() || clipsPossible();
  }

  /* ───────────────────────── 朗读片段(KG.VOICE,来自 js/voice-data.js) ───────────────────────── */

  var CLIP_GAP = 0.07;       // 拼接时片段之间的停顿(秒)
  var CLIP_PUNCT = /[\s!-\/:-@\[-`{-~\u2010-\u2027\u3000-\u303F\uFF00-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]+/g;
  var clipCache = {};        // 'zh|键' → AudioBuffer | false(解码失败)
  var clipPending = {};      // 正在解码的:'zh|键' → [回调]
  var clipOk = 0, clipBad = 0;
  var clipFails = {};        // 单条片段的解码失败次数(失败两次才把这一条判死)

  function voiceData() {
    try { var V = KG.VOICE; return V && typeof V === 'object' ? V : null; } catch (e) { return null; }
  }
  function clipsPossible() {
    return !!voiceData() && !!(W.AudioContext || W.webkitAudioContext) && !clipsBroken();
  }
  // 解码失败只影响那一条(那一条退回系统语音),不把整个片段系统判死:
  // 旧 Safari 上头几次解码可能因为 AudioContext 还没放开而失败,之后是能解的
  function clipsBroken() { return false; }
  function clipsReady() {
    return !!ctx && ctx.state === 'running' && !!voiceData() && !clipsBroken();
  }
  // 归一化(与 tools/gen-voice.py 的 norm_key 一致):小写;标点和空白——中文整个去掉,英文压成一个空格
  function clipKey(s, lang) {
    return String(s).toLowerCase().replace(CLIP_PUNCT, lang === 'zh' ? '' : ' ').replace(/^ +| +$/g, '');
  }
  function clipRef(lang, key) {
    var V = voiceData();
    var table = V && V[lang];
    if (!table || !key) return null;
    var own = Object.prototype.hasOwnProperty;
    if (own.call(table, key)) return { lang: lang, key: key };
    var al = V.alias && V.alias[lang];
    if (al && own.call(al, key) && own.call(table, al[key])) return { lang: lang, key: al[key] };
    return null;
  }
  var CLIP_PREFIX = { zh: ['请按', '这是'], en: ['press ', 'this is '] };
  // 一段文本 → 追加到 out 的片段引用;有任何一处查不到返回 false
  function clipsForString(s, lang, out) {
    var key = clipKey(s, lang);
    if (!key) return true;
    var ref = clipRef(lang, key);
    if (!ref && /^[a-z]$/.test(key)) ref = clipRef('en', key);   // 单个字母一律用英文片段
    if (ref) { out.push(ref); return true; }
    var pre = CLIP_PREFIX[lang];
    for (var i = 0; i < pre.length; i++) {
      if (key.indexOf(pre[i]) === 0 && key.length > pre[i].length) {
        var head = clipRef(lang, clipKey(pre[i], lang));
        if (!head) return false;
        out.push(head);
        return clipsForString(key.slice(pre[i].length), lang, out);
      }
    }
    if (lang === 'zh') {
      // 中文里夹着单个字母:'制表键 A' 之类,逐段查
      var tokens = key.match(/[a-z0-9]+|[^a-z0-9]+/g) || [];
      if (tokens.length < 2) return false;
      for (var j = 0; j < tokens.length; j++) {
        var r = clipRef('zh', tokens[j]) || (/^[a-z]$/.test(tokens[j]) ? clipRef('en', tokens[j]) : null);
        if (!r) return false;
        out.push(r);
      }
      return true;
    }
    return false;
  }
  function resolveClips(text, lang) {
    var list = Array.isArray(text) ? text : [text];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] == null) continue;
      if (!clipsForString(list[i], lang, out)) return null;
    }
    return out.length ? out : null;
  }
  function decodeClip(ref, cb) {
    var id = ref.lang + '|' + ref.key;
    if (Object.prototype.hasOwnProperty.call(clipCache, id)) { cb(clipCache[id] || null); return; }
    if (clipPending[id]) { clipPending[id].push(cb); return; }
    clipPending[id] = [cb];
    function settle(buf) {
      var list = clipPending[id] || [];
      delete clipPending[id];
      if (buf) { clipOk++; clipCache[id] = buf; }
      else {
        clipBad++;
        clipFails[id] = (clipFails[id] || 0) + 1;
        if (clipFails[id] >= 2) clipCache[id] = false;            // 这一条连着两次解不出:以后这一条走系统语音
      }
      for (var i = 0; i < list.length; i++) { try { list[i](buf || null); } catch (e) {} }
    }
    try {
      var bin = W.atob(voiceData()[ref.lang][ref.key]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      // 回调形式和 Promise 形式都兼容:旧 Safari 只有回调、返回 undefined;settle 只生效一次
      var settled = false;
      var once = function (buf) { if (settled) return; settled = true; settle(buf); };
      var p = ctx.decodeAudioData(bytes.buffer, function (buf) { once(buf); }, function () { once(null); });
      if (p && p.then) p.then(function (buf) { once(buf); }, function () { once(null); });
    } catch (e) {
      if (clipPending[id]) settle(null);
    }
  }
  function stopClips(item) {
    if (!item || !item.srcs) return;
    var srcs = item.srcs, g = item.clipGain;
    item.srcs = null;
    item.clipGain = null;
    try {
      var t = ctx.currentTime;
      if (g) {
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(1, t);
        g.gain.linearRampToValueAtTime(0, t + 0.015);
      }
      for (var i = 0; i < srcs.length; i++) {
        srcs[i].onended = null;
        try { srcs[i].stop(t + 0.02); } catch (e) {}
      }
      if (g) later(function () { try { g.disconnect(); } catch (e) {} }, 120);
    } catch (e) {}
  }
  // 用片段读一条;任何一步不行就整条退回系统语音
  function playClips(item) {
    var refs = item.clips, bufs = [], left = refs.length, failed = false;
    function fallback() {
      item.clips = null;
      if (cur !== item) return;
      if (item.parts && item.parts.length && synthUsable()) speakPart(item);
      else finishItem(item);
    }
    function ready() {
      if (cur !== item) return;
      if (failed || !clipsReady()) { fallback(); return; }
      try {
        var g = ctx.createGain();
        g.gain.value = 1;
        g.connect(voiceBus);
        var t = ctx.currentTime + 0.02, srcs = [];
        for (var i = 0; i < bufs.length; i++) {
          var src = ctx.createBufferSource();
          src.buffer = bufs[i];
          src.connect(g);
          src.start(t);
          srcs.push(src);
          t += bufs[i].duration + (i < bufs.length - 1 ? CLIP_GAP : 0);
        }
        item.srcs = srcs;
        item.clipGain = g;
        lastSource = 'clip';
        setDuck(true);
        var end = function () {
          if (cur !== item) return;
          item.srcs = null;
          later(function () { try { g.disconnect(); } catch (e) {} }, 60);
          finishItem(item);
        };
        srcs[srcs.length - 1].onended = end;
        item.clipTimer = later(end, (t - ctx.currentTime) * 1000 + 250);   // onended 丢失时的保险
      } catch (e) {
        stopClips(item);
        fallback();
      }
    }
    for (var i = 0; i < refs.length; i++) {
      (function (i) {
        decodeClip(refs[i], function (buf) {
          if (!buf) failed = true;
          bufs[i] = buf;
          if (--left === 0) ready();
        });
      })(i);
    }
  }

  // 对照表:键名 zh ↔ en(来自 KG.KEYS),外加几句固定提示
  var PHRASES = [
    ['再按一次', 'Press again'],
    ['按一个键试试', 'Try pressing a key'],
    ['眼睛休息一下,看看远处', 'Rest your eyes and look far away'],
    ['眼睛休息一下\uFF0C看看远处', 'Rest your eyes and look far away']
  ];
  var PREFIXES = [['请按', 'Press'], ['这是', 'This is']];
  var zh2en = null, en2zh = null;
  function buildDict() {
    zh2en = {}; en2zh = {};
    var i;
    function put(zh, en) {
      if (!zh || !en) return;
      if (!(zh in zh2en)) zh2en[zh] = en;
      var k = String(en).toLowerCase();
      if (!(k in en2zh)) en2zh[k] = zh;
    }
    try {
      var sets = [KG.KEYS, KG.KEYS_WIN];
      for (var s = 0; s < sets.length; s++) {
        var keys = sets[s];
        if (!keys) continue;
        for (var code in keys) {
          put(keys[code].zh, keys[code].en);
          put(keys[code].shiftZh, keys[code].shiftEn);
        }
      }
    } catch (e) {}
    for (i = 0; i < PHRASES.length; i++) put(PHRASES[i][0], PHRASES[i][1]);
  }
  function isAscii(s) { return /^[\x00-\x7F]*$/.test(s); }
  function toEn(s) {
    if (!zh2en) buildDict();
    if (Object.prototype.hasOwnProperty.call(zh2en, s)) return zh2en[s];
    for (var i = 0; i < PREFIXES.length; i++) {
      if (s.indexOf(PREFIXES[i][0]) === 0) {
        var rest = s.slice(PREFIXES[i][0].length).replace(/^\s+|\s+$/g, '');
        if (!rest) return PREFIXES[i][1];
        if (Object.prototype.hasOwnProperty.call(zh2en, rest)) return PREFIXES[i][1] + ' ' + zh2en[rest];
        if (isAscii(rest)) return PREFIXES[i][1] + ' ' + rest;
        return null;
      }
    }
    return isAscii(s) ? s : null;
  }
  function toZh(s) {
    if (!en2zh) buildDict();
    var k = s.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(en2zh, k)) return en2zh[k];
    for (var i = 0; i < PREFIXES.length; i++) {
      var p = PREFIXES[i][1].toLowerCase() + ' ';
      if (k.indexOf(p) === 0) {
        var rest = s.slice(p.length).replace(/^\s+|\s+$/g, '');
        var rk = rest.toLowerCase();
        return PREFIXES[i][0] + ' ' + (Object.prototype.hasOwnProperty.call(en2zh, rk) ? en2zh[rk] : rest);
      }
    }
    return s;
  }

  // 中文文本里单独出现的一个拉丁字母交给英文语音,其余归中文语音
  function splitZh(s, parts) {
    var tokens = s.match(/[A-Za-z0-9]+|[^A-Za-z0-9]+/g) || [];
    var buf = '';
    function flush() {
      if (/[^\s,。、,.!!??::;;]/.test(buf)) parts.push({ text: buf.replace(/^\s+|\s+$/g, ''), v: 'zh' });
      buf = '';
    }
    for (var i = 0; i < tokens.length; i++) {
      if (/^[A-Za-z]$/.test(tokens[i])) {
        flush();
        parts.push({ text: tokens[i].toUpperCase(), v: 'en' });
      } else {
        buf += tokens[i];
      }
    }
    flush();
  }

  function buildParts(text, lang) {
    var list = Array.isArray(text) ? text : [text];
    var parts = [];
    var useZh, useEn;                               // 实际用哪种语言读
    if (!voicesLoaded) { useZh = lang === 'zh'; }
    else if (lang === 'zh') { useZh = !!zhVoice || !enVoice; }
    else { useZh = !enVoice && !!zhVoice; }
    useEn = !useZh;
    for (var i = 0; i < list.length; i++) {
      if (list[i] == null) continue;
      var s = String(list[i]).replace(/^\s+|\s+$/g, '');
      if (!s) continue;
      if (lang === 'zh') {
        if (useZh) {
          splitZh(s, parts);
        } else {
          var e = toEn(s);
          if (e != null) parts.push({ text: e, v: 'en' });
        }
      } else if (useEn) {
        parts.push({ text: s, v: 'en' });
      } else {
        parts.push({ text: toZh(s), v: 'zh' });
      }
    }
    return parts;
  }

  var PRIORITY = { idle: 0, modifier: 1, 'char': 2, task: 3 };
  var OVERRUN_MS = 2500;     // 在读的超过这么久且有等待项:取消它
  var STUCK_MS = 7000;       // 一条怎么都读不完(end 事件丢失):强行结束
  var MODIFIER_REPEAT_MS = 3000;

  var cur = null;            // 正在读的条目 { parts, idx, pri, started, utter, overrunTimer, stuckTimer }
  var waiting = null;        // 等待位
  var lastModifier = {};     // 文本 → 上次受理时间

  function setDuck(on) {
    if (ducked === on) return;
    ducked = on;
    applyMusicGain(on ? 0.08 : 0.3);
  }
  function clearItemTimers(item) {
    if (!item) return;
    unlater(item.overrunTimer); item.overrunTimer = 0;
    unlater(item.stuckTimer); item.stuckTimer = 0;
    unlater(item.startTimer); item.startTimer = 0;
    unlater(item.clipTimer); item.clipTimer = 0;
  }
  function synthCancel() {
    try { if (synth) synth.cancel(); } catch (e) {}
  }

  function speakPart(item) {
    if (cur !== item) return;
    if (item.clips) {
      if (clipsReady()) { playClips(item); return; }
      item.clips = null;                             // AudioContext 此刻不能用:这条改走系统语音
    }
    if (!item.parts || !item.parts.length || !synthUsable()) { finishItem(item); return; }
    var idx = item.idx;
    var p = item.parts[idx];
    function done() {
      if (cur !== item || item.idx !== idx) return;  // 过期事件(已被取消或已前进)
      item.idx++;
      if (item.idx < item.parts.length) speakPart(item);
      else finishItem(item);
    }
    try {
      var u = new Utter(p.text);
      var voice = p.v === 'en' ? (enVoice || zhVoice) : (zhVoice || enVoice);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      else u.lang = p.v === 'en' ? 'en-US' : 'zh-CN';
      u.rate = SYNTH_RATE;
      u.pitch = SYNTH_PITCH;
      u.volume = clamp(st.master / 100, 0, 1);
      u.onstart = function () { if (cur === item) setDuck(true); };
      lastSource = 'synth';
      u.onend = done;
      u.onerror = done;
      item.utter = u;                                // 留住引用,防止被回收后收不到 end 事件
      if (synth.paused && synth.resume) synth.resume();
      synth.speak(u);
    } catch (e) {
      done();
    }
  }
  function startItem(item, afterCancel) {
    cur = item;
    item.idx = 0;
    item.started = Date.now();
    item.stuckTimer = later(function () {
      if (cur !== item) return;
      stopClips(item);
      synthCancel();
      finishItem(item);
    }, STUCK_MS);
    if (afterCancel && !item.clips) {
      // 刚 cancel() 完立刻 speak() 在部分浏览器里会被吞掉,错开一拍
      item.startTimer = later(function () { item.startTimer = 0; speakPart(item); }, 40);
    } else {
      speakPart(item);
    }
    if (waiting) armOverrun();
  }
  function finishItem(item) {
    if (cur !== item) return;
    clearItemTimers(item);
    cur = null;
    if (waiting) {
      var w = waiting;
      waiting = null;
      startItem(w, false);
    } else {
      setDuck(false);
    }
  }
  // 取消正在读的,换等待位上的(没有等待项就只是取消)
  function advance() {
    var old = cur, w = waiting;
    waiting = null;
    cur = null;
    clearItemTimers(old);
    stopClips(old);
    synthCancel();
    if (w) startItem(w, true);
    else setDuck(false);
  }
  function armOverrun() {
    var item = cur;
    if (!item || item.overrunTimer) return;
    var left = OVERRUN_MS - (Date.now() - item.started);
    item.overrunTimer = later(function () {
      item.overrunTimer = 0;
      if (cur === item && waiting) advance();
    }, Math.max(0, left));
  }

  function speak(text, opts) {
    try {
      var o = opts || {};
      if (!st.voiceOn || st.muted) return false;
      var lang = o.lang === 'en' ? 'en' : 'zh';
      var pri = Object.prototype.hasOwnProperty.call(PRIORITY, o.priority) ? PRIORITY[o.priority] : PRIORITY['char'];
      var busy = !!cur;
      if (busy && o.onlyIfIdle && !o.interrupt) return false;
      if (busy && !o.interrupt && waiting && pri < waiting.pri) return false;

      var clips = clipsReady() ? resolveClips(text, lang) : null;
      if (o.clipOnly && !clips) return false;                       // 只用朗读片段:没有片段就不读,不退回系统语音
      var parts = (!o.clipOnly && synthUsable()) ? buildParts(text, lang) : [];
      if (!clips && !parts.length) return false;

      if (pri === PRIORITY.modifier) {
        var key = clipKey(Array.isArray(text) ? text.join(' ') : text, lang), nowMs = Date.now();
        if (lastModifier[key] && nowMs - lastModifier[key] < MODIFIER_REPEAT_MS) return false;
        lastModifier[key] = nowMs;
      }

      var item = { parts: parts, clips: clips, idx: 0, pri: pri, started: 0, utter: null,
                   srcs: null, clipGain: null,
                   overrunTimer: 0, stuckTimer: 0, startTimer: 0, clipTimer: 0 };
      if (!busy) {
        startItem(item, false);
      } else if (o.interrupt) {
        waiting = item;
        advance();
      } else {
        waiting = item;
        if (Date.now() - cur.started >= OVERRUN_MS) advance();
        else {
          unlater(cur.overrunTimer); cur.overrunTimer = 0;
          armOverrun();
        }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function cancelSpeech() {
    try {
      var old = cur;
      cur = null;
      waiting = null;
      clearItemTimers(old);
      stopClips(old);
      synthCancel();
      setDuck(false);
    } catch (e) {}
  }

  function unlockSpeech() {
    if (speechUnlocked || !synth) return;
    speechUnlocked = true;
    try {
      if (cur) return;
      var u = new Utter(' ');
      u.volume = 0;
      u.rate = 2;
      synth.speak(u);
    } catch (e) {}
  }

  /* ───────────────────────── 解锁(iOS 加固) ───────────────────────── */

  /* 循环播放的无声 <audio>:iOS 上 Web Audio 归"环境音"类别,会被静音拨片静掉;页面里只要有一个
   * 正在播放的 <audio>,音频会话就切到"播放"类别,Web Audio 随之出声。只在 iOS 上启用。 */
  var silentEl = null, silentWanted = false;
  function silentUri() {
    var rate = 8000, n = 2000, len = 44 + n * 2, b = new Uint8Array(len), dv = new DataView(b.buffer), i;   // 0.25 秒 16 位单声道全零
    function str(o, t) { for (var k = 0; k < t.length; k++) b[o + k] = t.charCodeAt(k); }
    str(0, 'RIFF'); dv.setUint32(4, len - 8, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
    var bin = '';
    for (i = 0; i < len; i++) bin += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + W.btoa(bin);
  }
  function silentPlay() {
    if (!silentWanted) return;
    try {
      if (!silentEl) {
        silentEl = document.createElement('audio');
        silentEl.setAttribute('playsinline', ''); silentEl.setAttribute('webkit-playsinline', ''); silentEl.setAttribute('x-webkit-airplay', 'deny');
        silentEl.playsInline = true; silentEl.loop = true; silentEl.preload = 'auto'; silentEl.controls = false;
        silentEl.src = silentUri();
      }
      if (!silentEl.paused) return;
      var p = silentEl.play();
      D.silentErr = '';
      if (p && p.catch) p.catch(function (e) { D.silentErr = String((e && e.name) || e); });      // 被拒绝:静默,下次手势再试
    } catch (e) { D.silentErr = String((e && e.name) || e); }
  }
  function silentPause() { try { if (silentEl && !silentEl.paused) silentEl.pause(); } catch (e) {} }
  /* 经典解锁:在手势里启动一个 1 帧的静音 buffer,老版本 iOS 要这样才真正放开输出 */
  function primeBuffer() {
    try {
      var src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      if (src.start) src.start(0); else src.noteOn(0);
      D.primed++;
    } catch (e) {}
  }
  function watchState() {
    try {
      ctx.onstatechange = function () {
        var s = String(ctx.state);
        D.stateLog.push(s); if (D.stateLog.length > 6) D.stateLog.shift();
        if (s !== 'running' && pageActive() && !hardSuspended) needUnlock = true;     // 被系统打断(来电、切后台回来):下次手势重新解锁
        if (s === 'running') needUnlock = false;
      };
    } catch (e) {}
  }
  /* 每一次用户手势都调。只要还没 running 就重试,不看任何游戏状态。 */
  function unlock(evType) {
    D.tries++; D.lastEv = String(evType || '');
    try { if (W.navigator && W.navigator.audioSession) W.navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      if (!ctx) {
        var AC = W.AudioContext || W.webkitAudioContext;
        if (AC) {
          try {
            ctx = new AC();
            buildGraph();
            watchState();
          } catch (e) {
            try { if (ctx && ctx.close) ctx.close(); } catch (e2) {}
            ctx = null;
          }
        }
      }
      if (ctx) {
        var stuck = ctx.state !== 'running';
        if (stuck && music.playing) hardSuspended = true;          // 让 wake() 把音乐从头排,免得恢复瞬间一串旧音符
        if (hardSuspended) wake();                                 // 任何一次手势都清掉硬挂起
        else tryResumeCtx();
        if (stuck || needUnlock || D.primed < 1) primeBuffer();
        if (music.wanted && !music.playing) musicBegin();
      }
    } catch (e) {}
    if (isIOS()) { silentWanted = true; silentPlay(); }
    try { if (!clipsPossible()) unlockSpeech(); } catch (e) {}       // 朗读走内置片段时不碰 speechSynthesis(iOS 上它可能改动音频会话)
    try { loadVoices(); refreshAvailable(); } catch (e) {}
    return !!ctx;
  }
  /* 页面回到前台:标记下次手势要重新解锁(iOS 回来后 ctx 常停在 interrupted / suspended) */
  try {
    var onShow = function () { try { if (!document.hidden && (!ctx || ctx.state !== 'running')) needUnlock = true; } catch (e) {} };
    document.addEventListener('visibilitychange', function () { if (document.hidden) silentPause(); else onShow(); }, false);
    W.addEventListener('pageshow', onShow, false);
    W.addEventListener('pagehide', silentPause, false);
  } catch (e) {}

  /* 调试面板的"测试声音":完整解锁后直接向输出端播 0.5 秒蜂鸣,只受"静音"开关约束 */
  function testBeep(cb) {
    var say = function (m) { D.beep = m; try { if (cb) cb(m); } catch (e) {} };
    try {
      unlock('test');
      if (!ctx) { say('no AudioContext'); return; }
      if (st.muted) { say('muted (turn sound on)'); return; }
      var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.02); g.gain.setValueAtTime(0.25, t + 0.45); g.gain.linearRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.55);
      say('queued, ctx=' + ctx.state);
      var t0 = ctx.currentTime;
      later(function () { say((ctx.state === 'running' && ctx.currentTime > t0 + 0.2 ? 'played' : 'NOT playing') + ', ctx=' + ctx.state + ', clock +' + (ctx.currentTime - t0).toFixed(2) + 's'); }, 700);
    } catch (e) { say('error: ' + (e && e.message)); }
  }
  function osVersion() {
    try {
      var ua = String(W.navigator.userAgent || ''), m;
      if ((m = /(iPhone|iPad|iPod).*? OS (\d+[_\d]*)/.exec(ua))) return m[1] + ' ' + m[2].replace(/_/g, '.');
      if ((m = /Android (\d+[.\d]*)/.exec(ua))) return 'Android ' + m[1];
      if ((m = /Mac OS X (\d+[_.\d]*)/.exec(ua))) return 'Mac ' + m[1].replace(/_/g, '.') + ((W.navigator.maxTouchPoints || 0) > 1 ? ' (iPad?)' : '');
      if ((m = /Windows NT (\d+[.\d]*)/.exec(ua))) return 'Windows ' + m[1];
      return ua.slice(0, 40);
    } catch (e) { return '?'; }
  }
  /* 音频现场状态:ctx 状态与采样率、挂起标记、静音与音量、最近一次音效是否被接受及原因、
   * 最近一次朗读走的哪条路、无声 <audio> 是否在播、audioSession、页面可见性、解锁次数与事件、系统版本 */
  function diag() {
    var n = W.navigator || {}, as = null, o = {};
    try { as = n.audioSession ? String(n.audioSession.type) : null; } catch (e) { as = '?'; }
    o.ctx = ctx ? String(ctx.state) : 'none';
    o.sampleRate = ctx ? ctx.sampleRate : 0;
    o.time = ctx ? Math.round(ctx.currentTime * 10) / 10 : 0;
    o.hardSuspended = hardSuspended; o.softSuspended = softSuspended; o.needUnlock = needUnlock;
    o.muted = st.muted; o.master = st.master; o.music = st.musicOn ? st.musicVol : 'off'; o.voiceOn = st.voiceOn;
    o.lastSfx = D.lastSfx; o.lastSfxOk = D.lastSfxOk; o.lastSfxWhy = D.lastSfxWhy;
    o.lastSpeech = lastSource || 'none';
    o.clips = { possible: clipsPossible(), ok: clipOk, bad: clipBad };
    o.ios = isIOS();
    o.silentAudio = silentEl ? (silentEl.paused ? 'paused' : 'playing') : (silentWanted ? 'none' : 'off');
    o.silentErr = D.silentErr;
    o.audioSession = as === null ? 'absent' : as;
    try { o.hidden = !!document.hidden; o.hasFocus = typeof document.hasFocus === 'function' ? !!document.hasFocus() : null; } catch (e) {}
    try { o.standalone = n.standalone === true || !!(W.matchMedia && W.matchMedia('(display-mode: standalone)').matches); } catch (e2) { o.standalone = false; }
    o.unlockTries = D.tries; o.lastUnlockEv = D.lastEv; o.primed = D.primed;
    o.stateLog = D.stateLog.join('>');
    o.beep = D.beep;
    o.os = osVersion();
    return o;
  }

  /* ───────────────────────── 挂起与恢复 ───────────────────────── */

  // 从"页面不在前台时的挂起"里醒来:恢复 AudioContext,音乐从头开始
  // 返回 true 表示已经顺带安排好了音乐音量的渐入
  function wake() {
    if (!ctx) return false;
    var was = hardSuspended;
    hardSuspended = false;
    tryResumeCtx();
    if (was && music.playing) {
      var t = ctx.currentTime;
      music.step = 0;
      music.nextTime = t + 0.25;
      try {
        // 挂起前已排入的零星音符会在恢复的一瞬间响,先静音 0.2 秒把它们盖过去
        var g = musicBus.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(0, t);
        g.setValueAtTime(0, t + 0.2);
        g.linearRampToValueAtTime(musicTarget(), t + 0.5);
        return true;
      } catch (e) {}
    }
    return false;
  }

  /* ───────────────────────── 对外接口 ───────────────────────── */

  var api = {
    speechAvailable: false,

    init: function () { return unlock('init'); },
    unlock: unlock,
    diag: diag,
    testBeep: testBeep,

    sfx: sfx,
    speak: speak,
    cancelSpeech: cancelSpeech,
    speechBusy: function () { return !!cur; },

    music: {
      start: function () {
        try {
          music.wanted = true;
          musicBegin();
        } catch (e) {}
      },
      stop: function () {
        try {
          music.wanted = false;
          musicHalt(0.5);
        } catch (e) {}
      },
      setScene: function (s) {
        try {
          if (!Object.prototype.hasOwnProperty.call(SCENE_GAIN, s) || s === scene) return;
          scene = s;
          applyMusicGain(0.3);
        } catch (e) {}
      }
    },

    setMaster: function (v) {
      try {
        st.master = clamp(v, 0, 100);
        applyMaster(0.05);
      } catch (e) {}
    },
    setMusicVolume: function (v) {
      try {
        st.musicVol = clamp(v, 0, 100);
        applyMusicGain(0.1);
      } catch (e) {}
    },
    setMuted: function (b) {
      try {
        st.muted = !!b;
        applyMaster(0.05);                           // 50ms 内降到 0
        if (st.muted) { cancelSpeech(); longpressStop(); }
      } catch (e) {}
    },
    setMusicEnabled: function (b) {
      try {
        st.musicOn = !!b;
        if (st.musicOn) { musicBegin(); applyMusicGain(0.15); }
        else musicHalt(0.2);
      } catch (e) {}
    },
    setVoiceEnabled: function (b) {
      try {
        st.voiceOn = !!b;
        if (!st.voiceOn) cancelSpeech();
      } catch (e) {}
    },

    suspend: function (hard) {
      try {
        cancelSpeech();
        longpressStop();
        softSuspended = true;
        if (!ctx) return;
        if (hard === true || !pageActive()) {                    // 硬挂起:窗口失焦(调用方明说)或页面已隐藏
          hardSuspended = true;
          silentPause();
          if (ctx.state === 'running' && ctx.suspend) {
            var p = ctx.suspend();
            if (p && p.catch) p.catch(noop);
          }
        } else {
          applyMusicGain(0.2);
        }
      } catch (e) {}
    },
    resume: function () {
      try {
        softSuspended = false;
        if (!ctx) return;
        silentPlay();
        if (!wake()) applyMusicGain(0.3);
      } catch (e) {}
    },

    voiceInfo: function () {
      var c = false;
      try { refreshAvailable(); c = clipsPossible(); } catch (e) {}
      return { available: !!api.speechAvailable, loaded: voicesLoaded,
               zh: !!zhVoice || c, en: !!enVoice || c, clips: c, last: lastSource };
    },
    state: function () {
      try { return ctx ? String(ctx.state) : 'none'; } catch (e) { return 'none'; }
    },

    SFX_NAMES: Object.keys(SFX).concat(['longpress', 'longpressCancel'])
  };

  KG.audio = api;

  // 语音列表异步加载:现在取一次,voiceschanged 再取;两秒后仍为空视为没有语音
  if (synth) {
    try {
      loadVoices();
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', loadVoices);
      else synth.onvoiceschanged = loadVoices;
      later(function () {
        loadVoices();
        if (!voicesLoaded) synthDead = true;
        refreshAvailable();
      }, 2000);
    } catch (e) {}
  }
  try { refreshAvailable(); } catch (e) {}
})();
