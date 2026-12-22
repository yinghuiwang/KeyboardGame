/* store.js —— 存档(localStorage 键 kbslice.v1)。读写全部 try/catch,损坏或缺字段用默认值补齐;
 * localStorage 不可用时退化为内存存档。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var KEY = KG.CFG.SAVE_KEY;

  /* 浏览器语言:按 navigator.languages 依次匹配,先遇到 zh* 用中文、先遇到 en* 用英文;都没有用英文 */
  function browserLang() {
    var list = [];
    try {
      if (navigator.languages && navigator.languages.length) list = Array.prototype.slice.call(navigator.languages);
      else if (navigator.language) list = [navigator.language];
    } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) {
      var l = String(list[i] || '').toLowerCase();
      if (l.indexOf('zh') === 0) return 'zh';
      if (l.indexOf('en') === 0) return 'en';
    }
    return 'en';
  }
  function defaults() {
    return {
      settings: {
        volume: 70, muted: false, speech: true,
        lang: browserLang(), langSet: false,   // 界面和朗读共用;用户没明确选过(langSet 为 false)时跟随浏览器语言
        findPool: 'letters', findHintDelay: 0, restMinutes: 15, kbStyle: 'auto',
        music: true, musicVolume: 30, reduceMotion: 'auto',
        powerups: true                         // 道具(礼物泡泡)开关;旧存档没有这个字段时按开
      },
      lastMode: 'baby',
      lastDiff: 'baby',          // 上次玩的四档难度(找一找据此选物理档)
      codex: {},
      best: { easy: 0, normal: 0, hard: 0, findStars: 0, auto: 0 },
      findWrong: {},
      first: true                // 是否首次打开(全屏气泡只出一次)
    };
  }

  var ENUMS = {
    lang: ['zh', 'en'], findPool: ['letters', 'digits', 'alnum', 'all'], findHintDelay: [0, 4],
    restMinutes: [10, 15, 20, 0], kbStyle: ['auto', 'mac', 'win'], reduceMotion: ['auto', 'on', 'off']
  };
  var MODES = ['baby', 'easy', 'normal', 'hard', 'find', 'auto'];

  function num(v, d, lo, hi) { v = Number(v); return (isFinite(v) && v >= lo && v <= hi) ? v : d; }
  function counts(o) {
    var out = {};
    if (o && typeof o === 'object') {
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) {
        var n = Math.floor(Number(o[k]));
        if (isFinite(n) && n > 0) out[k] = n;
      }
    }
    return out;
  }
  function sanitize(raw) {
    var d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    var s = (raw.settings && typeof raw.settings === 'object') ? raw.settings : {};
    var ds = d.settings;
    ds.volume = Math.round(num(s.volume, 70, 0, 100) / 10) * 10;
    ds.musicVolume = Math.round(num(s.musicVolume, 30, 0, 100) / 10) * 10;
    ['muted', 'speech', 'music', 'powerups'].forEach(function (k) { if (typeof s[k] === 'boolean') ds[k] = s[k]; });
    Object.keys(ENUMS).forEach(function (k) { if (ENUMS[k].indexOf(s[k]) >= 0) ds[k] = s[k]; });
    // 语言:只有用户明确切换过(langSet)才沿用存档;旧存档里的 lang 可能只是当时的默认值,按浏览器语言重新判定
    if (s.langSet === true && (s.lang === 'en' || s.lang === 'zh')) { ds.lang = s.lang; ds.langSet = true; }
    else { ds.lang = browserLang(); ds.langSet = false; }
    if (MODES.indexOf(raw.lastMode) >= 0) d.lastMode = raw.lastMode;
    if (MODES.indexOf(raw.lastDiff) >= 0 && raw.lastDiff !== 'find' && raw.lastDiff !== 'auto') d.lastDiff = raw.lastDiff;
    d.codex = counts(raw.codex);
    d.findWrong = counts(raw.findWrong);
    var b = (raw.best && typeof raw.best === 'object') ? raw.best : {};
    ['easy', 'normal', 'hard', 'findStars', 'auto'].forEach(function (k) { d.best[k] = Math.floor(num(b[k], 0, 0, 1e9)); });   // 旧存档没有 auto:按 0
    d.first = raw.first === true;
    if (raw.first === undefined) d.first = false;
    return d;
  }

  var store = KG.store = {
    data: defaults(),
    persistent: true,
    load: function () {
      var raw = null, had = false;
      try {
        var txt = window.localStorage.getItem(KEY);
        if (txt) { had = true; raw = JSON.parse(txt); }
      } catch (e) { raw = null; }
      try { window.localStorage.setItem(KEY + '.probe', '1'); window.localStorage.removeItem(KEY + '.probe'); }
      catch (e2) { store.persistent = false; }
      store.data = raw ? sanitize(raw) : defaults();
      if (!had) store.data.first = true;
      return store.data;
    },
    save: function () {
      if (!store.persistent) return;
      try { window.localStorage.setItem(KEY, JSON.stringify(store.data)); } catch (e) { /* 内存存档 */ }
    },
    browserLang: browserLang,
    clearProgress: function () {
      var d = store.data;
      d.codex = {}; d.findWrong = {};
      d.best = { easy: 0, normal: 0, hard: 0, findStars: 0, auto: 0 };
      store.save();
    }
  };
})();
