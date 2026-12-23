/* items.js —— 在 KG.KEYS / KG.PALETTE(开发 A 的数据)之上做的查询层:
 * 颜色三件套、按键→抛出物规格、图鉴项 id↔键位、朗读文本、目标池。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};
  var U = KG.U, CFG = KG.CFG;
  var I = KG.items = {};

  I.isMacPlatform = /Mac/.test((navigator.platform || '') + ' ' + (navigator.userAgent || ''));
  I.mac = function () {
    var st = KG.store && KG.store.data.settings.kbStyle;
    if (st === 'mac') return true;
    if (st === 'win') return false;
    return I.isMacPlatform;
  };

  var FN_ID = {
    Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Backspace: 'Backspace', Tab: 'Tab',
    ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
    ShiftLeft: 'Shift', ShiftRight: 'Shift'
  };
  var FN_CHAR = { Space: '␣', Enter: '↵', Backspace: '⌫', Tab: '⇥', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Shift: '⇧' };
  I.FN_IDS = ['Space', 'Enter', 'Backspace', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift'];
  I.LOWER_SYMBOLS = ['`', '-', '=', '[', ']', '\\', ';', '\'', ',', '.', '/'];

  /* 平台相关文本可能是字符串,也可能是 {mac, win} */
  function val(v) {
    if (v && typeof v === 'object') return I.mac() ? (v.mac || v.Mac || v.win) : (v.win || v.Win || v.mac);
    return v;
  }
  I.val = val;

  var colorCache = {};
  function triple(main) {
    if (!colorCache[main]) colorCache[main] = { main: main, light: U.mix(main, '#FFFFFF', 0.55), dark: U.mix(main, '#1E2152', 0.4) };
    return colorCache[main];
  }
  I.paletteColor = function (idx) {
    var P = KG.PALETTE || [];
    var e = P[((idx | 0) % P.length + P.length) % P.length] || '#A78BFF';
    if (typeof e === 'object') return { main: e.main, light: e.light || U.mix(e.main, '#FFFFFF', 0.55), dark: e.dark || U.mix(e.main, '#1E2152', 0.4) };
    return triple(e);
  };
  I.colorOf = function (key) {
    if (!key) return I.paletteColor(0);
    if (key.code === 'Space') return CFG.C.space;
    if (key.color && typeof key.color === 'object' && key.color.main) return key.color;
    if (typeof key.color === 'string') return triple(key.color);
    return I.paletteColor(key.colorIndex || 0);
  };

  /* 按键(可带 Shift)→ 抛出物规格;不抛出的键返回 null */
  I.spec = function (key, shift) {
    if (!key) return null;
    var fnId = FN_ID[key.code];
    var useShift = !!(shift && key.shiftChar && !fnId);
    var ch = useShift ? key.shiftChar : (fnId ? FN_CHAR[fnId] : key.char);
    if (ch === null || ch === undefined) return null;
    var id = fnId || ch;
    return {
      id: id, char: ch, code: key.code, shift: useShift, kind: key.kind,
      letter: key.kind === 'letter',
      zh: val(useShift ? key.shiftZh : key.zh) || ch,
      en: val(useShift ? key.shiftEn : key.en) || ch,
      sub: fnId ? KG.t('sub.' + fnId) : null,          // 果冻下方的小字,随界面语言
      color: I.colorOf(key),
      launch: key.launch, rect: key.rect
    };
  };

  /* 图鉴项 id → 规格(只查主键区,不含小键盘) */
  var index = null;
  function buildIndex() {
    index = {};
    var K = KG.KEYS || {};
    Object.keys(K).forEach(function (code) {
      if (/^Numpad/.test(code)) return;
      var key = K[code];
      if (!key) return;
      var a = I.spec(key, false);
      if (a && !index[a.id]) index[a.id] = a;
      if (key.shiftChar && !FN_ID[code]) {
        var b = I.spec(key, true);
        if (b && !index[b.id]) index[b.id] = b;
      }
    });
  }
  I.byId = function (id) {
    if (!index) buildIndex();
    return index[id] || null;
  };
  I.resetIndex = function () { index = null; };

  /* 键盘样式:Windows 时用 KG.KEYS_WIN 覆盖底行与命名,切回 Mac 时还原 */
  var macBackup = null, styleNow = 'mac';
  I.applyKbStyle = function () {
    var K = KG.KEYS || {}, WIN = KG.KEYS_WIN || {};
    var want = I.mac() ? 'mac' : 'win';
    if (want === styleNow) return;
    if (!macBackup) {
      macBackup = {};
      Object.keys(WIN).forEach(function (code) {
        var k = K[code] || {}; var b = {};
        Object.keys(WIN[code]).forEach(function (f) { b[f] = k[f]; });
        macBackup[code] = b;
      });
    }
    var src = want === 'win' ? WIN : macBackup;
    Object.keys(src).forEach(function (code) { if (K[code]) Object.assign(K[code], src[code]); });
    styleNow = want; index = null;
  };

  /* 朗读:返回 {text, lang}。中文模式下字母的 zh 就是大写字母本身,KG.audio.speak 会自动交给英文语音 */
  I.speech = function (spec) {
    var lang = KG.store.data.settings.lang === 'en' ? 'en' : 'zh';
    return { text: lang === 'en' ? spec.en : spec.zh, lang: lang };
  };
  /* 英文名首字母大写(数据里的 en 是朗读用的小写,如 "left brace") */
  I.enName = function (spec) { var e = String(spec.en || ''); return e.charAt(0).toUpperCase() + e.slice(1); };
  I.caption = function (spec) {
    return KG.store.data.settings.lang === 'en' ? I.enName(spec) : spec.zh;
  };

  function letters() { var a = []; for (var i = 0; i < 26; i++) a.push(String.fromCharCode(65 + i)); return a; }
  function digits() { var a = []; for (var i = 0; i < 10; i++) a.push(String(i)); return a; }
  I.pool = function (name) {
    var out;
    if (name === 'letters') out = letters();
    else if (name === 'digits') out = digits();
    else if (name === 'alnum') out = letters().concat(digits());
    else if (name === 'alnumsym') out = letters().concat(digits(), I.LOWER_SYMBOLS);
    else out = letters().concat(digits(), I.LOWER_SYMBOLS, I.FN_IDS);
    return out.filter(function (id) { return !!I.byId(id); });
  };

  /* 图鉴分组:优先用 KG.COLLECTION,缺失时自建 */
  I.groups = function () {
    var C = KG.COLLECTION;
    if (C && C.length) return C.map(function (g) { return { id: g.id, title: KG.t('group.' + g.id), items: g.items }; });
    return [
      { id: 'letters', title: KG.t('group.letters'), items: letters() },
      { id: 'digits', title: KG.t('group.digits'), items: digits() },
      { id: 'symbols', title: KG.t('group.symbols'), items: ['`', '~', '!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '-', '_', '=', '+', '[', ']', '{', '}', '\\', '|', ';', ':', '\'', '"', ',', '<', '.', '>', '/', '?'] },
      { id: 'functions', title: KG.t('group.functions'), items: I.FN_IDS.slice() }
    ];
  };
  /* 果冻长大:按累计切中次数算形态 0–4(0 没点亮;1 点亮;2 睁眼微笑;3 戴配饰;4 金边) */
  I.formOfCount = function (n) {
    var T = CFG.GROW.STEPS, f = 0;
    for (var i = 0; i < T.length; i++) if (n >= T[i]) f = i + 1;
    return f;
  };
  I.form = function (id) { return I.formOfCount(KG.store.data.codex[id] || 0); };
  /* 离下一形态还差几次;已经是最高形态返回 0 */
  I.toGrow = function (id) {
    var n = KG.store.data.codex[id] || 0, T = CFG.GROW.STEPS;
    for (var i = 0; i < T.length; i++) if (n < T[i]) return T[i] - n;
    return 0;
  };
  /* 一个图鉴组的星级:1 全点亮;2 全部至少戴配饰;3 全金边 */
  I.groupStars = function (g) {
    var min = 9;
    g.items.forEach(function (id) { if (I.byId(id)) min = Math.min(min, I.form(id)); });
    if (min === 9) return 0;
    return min >= 4 ? 3 : (min >= 3 ? 2 : (min >= 1 ? 1 : 0));
  };
  I.totalItems = function () {
    var n = 0; I.groups().forEach(function (g) { n += g.items.length; }); return n;
  };
  I.litCount = function () {
    var c = KG.store.data.codex, n = 0;
    I.groups().forEach(function (g) { g.items.forEach(function (id) { if (c[id] > 0) n++; }); });
    return n;
  };
})();
