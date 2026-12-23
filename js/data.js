/*
 * js/data.js —— 《字母果冻星》纯数据(开发 A)
 *
 * 普通脚本,挂在 window.KG 上;除了给 KG 赋值没有任何副作用,不读 DOM、不读 navigator。
 * 接口契约见 docs/03-decisions.md 第三节。数据来源:01 第 2、6 节;02 第 2、3、5 节。
 *
 * ── 导出一览 ────────────────────────────────────────────────────────────────
 * KG.KEYBOARD     { left, top, width, height }  主键区面板 + 方向键面板的外接矩形(top = 470)
 *                 另带 .main / .arrows 两个面板各自的 { x, y, w, h }(画面板底板用)
 * KG.KEYS         以 event.code 为键的按键表(默认是 Mac 样式的底行与命名)
 * KG.KEYS_WIN     Windows 样式下需要覆盖的字段:{ code: { label, zh, en, rect, launch } }
 *                 用法:kbStyle 为 Windows 时 Object.assign(KG.KEYS[code], KG.KEYS_WIN[code])
 *                 (平台判断归开发 B;data.js 不做判断)
 * KG.PALETTE      13 项主色:0–11 是 02 的 12 个字符色,**12 是空格键专用的奶油白**
 * KG.PALETTE_LIGHT / KG.PALETTE_DARK   与 PALETTE 同下标的浅色、深色(02 表里的现成值)
 * KG.THEME        02 色彩系统的全部具名色值(键名见下)
 * KG.FONTS        { latin, cjk, jelly, jellyFallback, symbol, emoji }
 * KG.WORDS        A–Z 联想词 { emoji, en, zh, mark } 与 '0'–'9' 数量图 { emoji, en, zh, count }
 * KG.COLLECTION   图鉴四组共 77 项,items 里是"项 id"(见下)
 * KG.charInfo     由字符或项 id 反查 { code, shift, zh, en, colorIndex, char, id, kind, sub, small }
 *
 * ── KG.KEYS[code] 的字段 ────────────────────────────────────────────────────
 * 契约字段:code kind label throws char zh en shiftChar shiftZh shiftEn rect launch colorIndex special
 * 附加字段:
 *   id / shiftId  图鉴与存档用的项 id(01 第 4.9 节):字母数字符号是字符本身;功能键是
 *                 'Space' 'Enter' 'Backspace' 'Tab' 'ArrowUp' 'ArrowDown' 'ArrowLeft' 'ArrowRight' 'Shift';
 *                 F 键是 'F1'…'F12'(不进图鉴);不抛出的键为 null
 *   sub           功能键果冻下方的小字(空格/回车/退格/Tab/上/下/左/右/Shift);其余 null
 *   small         true 表示字形很小(- _ . , ' `),按 1.6 倍字号画(01 第 2.4 节);仅对下档字符
 *   shiftSmall    上档字符是否小字形(只有 _ )
 * kind:  'letter' | 'digit' | 'symbol' | 'control' | 'modifier' | 'function' | 'arrow'
 *        control  = Space Enter Backspace Tab Escape Delete Insert Home End PageUp PageDown ContextMenu NumpadEnter
 *        modifier = Shift Control Alt Meta CapsLock
 * special:
 *   'pause'     Escape:不抛出不朗读,暂停/返回
 *   'shiftTap'  ShiftLeft/ShiftRight:单独敲击、松开时才抛出 ⇧
 *   'capsLock'  CapsLock:不抛出,高亮 300ms 自动熄灭,朗读
 *   'modifier'  Control/Alt/Meta:不抛出,高亮,朗读(3 秒内同键只读一次),按住时其他键穿透
 *   'numpad'    小键盘:抛出,虚拟键盘上没有键(rect 为 null),发射点固定 (1180, 470)
 *   'block'     Delete Insert Home End PageUp PageDown ContextMenu:不抛出不朗读,游戏中只 preventDefault
 *   null        普通可抛出的键(含 F1–F12:rect 为 null,发射点为主键区顶边 12 等分点)
 * 不在表里的 code(NumLock、IntlBackslash、媒体键等)= 不处理、不拦截。
 * 字母键 zh 也是大写字母本身:KG.audio.speak 在中文模式下会自动把单个拉丁字母交给英文语音。
 *
 * ── KG.THEME 的键名 ─────────────────────────────────────────────────────────
 * 背景     bgTop bgMid bgBottom star planet planetRing hillBack hillFront darkest
 * 面板     panel panelText panelSubText panelEdge overlay overlayRest chip
 * 按钮     btnPrimary btnPrimaryEdge btnPrimaryText btnSecondary btnSecondaryEdge btnSecondaryText
 *          btnCaution btnCautionEdge btnCautionText
 * 夜空文字 skyText skySubText ink
 * HUD      hudBtn hudBtnBorder hudIcon heart heartStroke heartEmpty graceRing
 *          progressTrack progressFill progressDot subtitleBg taskDotDone
 * 连击暴击 combo3 combo6 combo10 combo20 comboBarTrack critTop critBottom critGlow critStars(数组)
 * 成功     success
 * 模式卡片 modeBaby modeEasy modeNormal modeHard modeFind modeText
 * 果冻     jellyOutline jellyShadow spaceMain spaceLight spaceDark cutGloss
 * 嘭嘭球   bombBodyIn bombBodyOut bombOutline bombFace bombZ bombWarn bombSmoke(数组) puffFill puffStroke shockwave
 * 键盘     kbPanel kbPanelBorder keyFace keyEdge keyTopLine keyFaceInert keyEdgeInert keyTextInert
 *          keyPressedInert keyPressedInertText keyPressedText keyWrong targetRing
 * 图鉴     cardLocked cardLockedBorder cardSilhouette cardLitEdge detailSilhouette selectRing badge tabOff tabOffBorder
 * 设置     sliderTrack sliderFill toggleOff toggleOn
 * 彗星     cometHead cometGlow cometTail(数组,头→尾) sparkle
 * 其它     vignette(rgb 三元组字符串,用法 'rgba(' + vignette + ',α)') missDust zeroRing
 *          tooltip tooltipText longpressTrack longpressFill longpressFillCaution longpressFillSky longpressDone
 *          duduTop duduBottom duduOutline duduBlush duduFace
 */
(function () {
  'use strict';

  var KG = window.KG = window.KG || {};

  /* ───────────────────────── 颜色 ───────────────────────── */

  KG.PALETTE = [
    '#FF5C6C', // 0  草莓红
    '#FF8A3D', // 1  橘子橙
    '#FFC531', // 2  芒果黄
    '#C8E64A', // 3  柠檬绿
    '#6FDB5A', // 4  苹果绿
    '#2FD6B0', // 5  薄荷青
    '#3FC3F5', // 6  天空蓝
    '#6E9BFF', // 7  蓝莓蓝
    '#A78BFF', // 8  葡萄紫
    '#D67CF5', // 9  香芋紫
    '#FF7EC0', // 10 蜜桃粉
    '#FF9E8A', // 11 珊瑚橘
    '#FFF1D0'  // 12 奶油白(仅空格键)
  ];
  KG.PALETTE_LIGHT = [
    '#FFB6BD', '#FFCAA8', '#FFE5A2', '#E6F4AE', '#BEEFB5', '#A1EDDB',
    '#A9E4FA', '#BED2FF', '#D7CBFF', '#EDC4FA', '#FFC5E3', '#FFD3CA', '#FFFFFF'
  ];
  KG.PALETTE_DARK = [
    '#A54462', '#A56045', '#A5833E', '#84974D', '#4F9157', '#288E8A',
    '#3282B4', '#4E6ABA', '#7061BA', '#8C58B4', '#A55994', '#A56C74', '#A59C8C'
  ];

  KG.THEME = {
    // 背景(02 第 2.1 节)
    bgTop: '#171A45', bgMid: '#262262', bgBottom: '#3A2E72',
    star: '#C9CDF2', planet: '#34307A', planetRing: '#4A4590',
    hillBack: '#2E2A6B', hillFront: '#332C70', darkest: '#14173D',
    // 面板
    panel: '#FFF8EC', panelText: '#2B2D5C', panelSubText: '#5C6090', panelEdge: '#D9CFB8',
    overlay: 'rgba(15,17,48,0.72)', overlayRest: 'rgba(15,17,48,0.85)', chip: '#EDE6FF',
    // 按钮
    btnPrimary: '#FFC531', btnPrimaryEdge: '#D99A00', btnPrimaryText: '#2B2D5C',
    btnSecondary: '#4F5FE0', btnSecondaryEdge: '#3644B0', btnSecondaryText: '#FFFFFF',
    btnCaution: '#FF8E9A', btnCautionEdge: '#D96574', btnCautionText: '#5A1020',
    // 夜空上的文字;ink 是全局的"深墨色"(描边、键帽按下文字、混深色用)
    skyText: '#FFFFFF', skySubText: '#C9CDF2', ink: '#1E2152',
    // HUD
    hudBtn: 'rgba(20,23,61,0.55)', hudBtnBorder: '#6A72C8', hudIcon: '#FFFFFF',
    heart: '#FF5C6C', heartStroke: '#FFFFFF', heartEmpty: '#7A80C0', graceRing: '#A9E4FA',
    progressTrack: 'rgba(255,255,255,0.18)', progressFill: '#A9E4FA', progressDot: '#FFFFFF',
    subtitleBg: 'rgba(20,23,61,0.7)', taskDotDone: '#FFD166',
    // 连击、暴击
    combo3: '#FFD166', combo6: '#FF9F45', combo10: '#FF8FB8', combo20: '#D7CBFF',
    comboBarTrack: 'rgba(255,255,255,0.2)',
    critTop: '#FFF3B0', critBottom: '#FF9F45', critGlow: 'rgba(255,243,176,0.28)',
    critStars: ['#FFF3B0', '#FFD166', '#FF8FB8', '#A9E4FA'],
    success: '#2E7D46',
    // 模式卡片
    modeBaby: '#7EE0A1', modeEasy: '#6CC8FF', modeNormal: '#FFC531', modeHard: '#FF8A5C',
    modeFind: '#D7CBFF', modeText: '#1E2152',
    // 果冻
    jellyOutline: '#FFFDF5', jellyShadow: 'rgba(10,12,40,0.40)',
    spaceMain: '#FFF1D0', spaceLight: '#FFFFFF', spaceDark: '#A59C8C',
    cutGloss: 'rgba(255,255,255,0.8)',
    // 嘭嘭球
    bombBodyIn: '#5A5290', bombBodyOut: '#2A2547', bombOutline: '#B8A9D9', bombFace: '#FFFDF5',
    bombZ: '#C9CDF2', bombWarn: '#FF8E9A', bombSmoke: ['#B8A9D9', '#8E7CC3', '#D7CBFF'],
    puffFill: '#FFFDF5', puffStroke: '#6B5B95', shockwave: '#D7CBFF',
    // 虚拟键盘
    kbPanel: 'rgba(20,23,61,0.85)', kbPanelBorder: '#343A7A',
    keyFace: '#343A7A', keyEdge: '#1E2152', keyTopLine: '#6A72C8',
    keyFaceInert: '#2A2F66', keyEdgeInert: '#1A1D48', keyTextInert: '#8088C8',
    keyPressedInert: '#4A52A8', keyPressedInertText: '#FFFFFF', keyPressedText: '#1E2152',
    keyWrong: '#4A52A8', targetRing: '#FFF3B0',
    // 图鉴
    cardLocked: '#2A2F66', cardLockedBorder: '#4A52A8', cardSilhouette: '#8088C8',
    cardLitEdge: '#D9CFB8', detailSilhouette: '#6B6F99', selectRing: '#FFD166', badge: '#FF5C6C',
    tabOff: 'rgba(20,23,61,0.55)', tabOffBorder: '#6A72C8',
    // 设置
    sliderTrack: '#D9DCF5', sliderFill: '#4F5FE0', toggleOff: '#6B6F99', toggleOn: '#2E7D46',
    // 彗星
    cometHead: '#FFF6C9', cometGlow: '#FFD166',
    cometTail: ['#FFF6C9', '#FFD166', '#FF8FB8', '#8FB8FF'], sparkle: '#FFF3B0',
    // 其它
    vignette: '255,142,154', missDust: '#C9CDF2', zeroRing: '#8A8FB5',
    tooltip: '#2B2D5C', tooltipText: '#FFFFFF',
    longpressTrack: 'rgba(43,45,92,0.2)', longpressFill: '#4F5FE0', longpressFillCaution: '#5A1020',
    longpressFillSky: '#FFD166', longpressDone: '#6FDB5A',
    duduTop: '#A1EDDB', duduBottom: '#2FD6B0', duduOutline: '#FFFDF5',
    duduBlush: 'rgba(255,126,192,0.5)', duduFace: '#1E2152'
  };

  /* ───────────────────────── 字体(02 第 3.1 节) ───────────────────────── */

  KG.FONTS = {
    // 界面里的拉丁字母和数字
    latin: '"Arial Rounded MT Bold", "Yuanti SC", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif',
    // 界面中文
    cjk: '"Yuanti SC", "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    // 果冻字符:方案 A(探测到 Arial Rounded MT Bold,字重写 400)/ 方案 B(字重写 800)
    jelly: '"Arial Rounded MT Bold"',
    jellyFallback: '"Segoe UI", "Verdana", "Arial", sans-serif',
    // 箭头类符号(↵ ⇥ ⌫ ⇧ ␣ ↑ ↓ ← →),字重 800
    symbol: '"Segoe UI Symbol", "Apple Symbols", "Arial Unicode MS", sans-serif',
    emoji: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  };

  /* ───────────────────────── 键盘几何(02 第 5.3 节) ───────────────────────── */

  var U = 54;            // 横向键距
  var GAP = 6;           // 键间隙
  var KEY_H = 40;        // 键高
  var ROW_PITCH = 46;    // 纵向键距
  var X0 = 238;          // 每行第一个键的左边
  var Y0 = 480;          // 第 0 行键顶
  var KB_TOP = 470;
  var MAIN = { x: 228, y: 470, w: 824, h: 244 };
  var ARROWS = { x: 1066, y: 608, w: 176, h: 106 };
  var NO_KEY_LAUNCH = { x: 640, y: KB_TOP };   // 既不在键盘上、也不抛出的键

  KG.KEYBOARD = {
    left: MAIN.x,
    top: KB_TOP,
    width: ARROWS.x + ARROWS.w - MAIN.x,   // 1014
    height: MAIN.h,                        // 244
    main: MAIN,
    arrows: ARROWS
  };

  /* ───────────────────────── 按键原始表(01 第 2 节) ───────────────────────── */

  var DIGIT_ZH = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  var DIGIT_EN = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  var DIGIT_SHIFT = [
    [')', '右括号', 'right parenthesis'],
    ['!', '感叹号', 'exclamation mark'],
    ['@', '艾特', 'at'],
    ['#', '井号', 'hash'],
    ['$', '美元符号', 'dollar'],
    ['%', '百分号', 'percent'],
    ['^', '尖角号', 'caret'],
    ['&', '和号', 'and'],
    ['*', '星号', 'star'],
    ['(', '左括号', 'left parenthesis']
  ];
  var F_EN = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

  // code: [下档, 中文, 英文, 上档, 上档中文, 上档英文]
  var SYMBOLS = {
    Backquote:    ['`', '反引号', 'backtick', '~', '波浪号', 'tilde'],
    Minus:        ['-', '减号', 'minus', '_', '下划线', 'underscore'],
    Equal:        ['=', '等号', 'equals', '+', '加号', 'plus'],
    BracketLeft:  ['[', '左方括号', 'left bracket', '{', '左大括号', 'left brace'],
    BracketRight: [']', '右方括号', 'right bracket', '}', '右大括号', 'right brace'],
    Backslash:    ['\\', '反斜杠', 'backslash', '|', '竖线', 'vertical bar'],
    Semicolon:    [';', '分号', 'semicolon', ':', '冒号', 'colon'],
    Quote:        ['\'', '单引号', 'single quote', '"', '双引号', 'double quote'],
    Comma:        [',', '逗号', 'comma', '<', '小于号', 'less than'],
    Period:       ['.', '句号', 'period', '>', '大于号', 'greater than'],
    Slash:        ['/', '斜杠', 'slash', '?', '问号', 'question mark']
  };
  var SMALL = { '-': 1, '_': 1, '.': 1, ',': 1, '\'': 1, '`': 1 };

  // 抛出的功能键:code: [字形, 小字, 中文, 英文, 颜色编号, 项 id, kind]
  var FUNC = {
    Space:      ['␣', '空格', '空格', 'space', 12, 'Space', 'control'],
    Enter:      ['↵', '回车', '回车', 'enter', 5, 'Enter', 'control'],
    Backspace:  ['⌫', '退格', '退格', 'backspace', 11, 'Backspace', 'control'],
    Tab:        ['⇥', 'Tab', '制表键', 'tab', 7, 'Tab', 'control'],
    ArrowUp:    ['↑', '上', '向上', 'up', 6, 'ArrowUp', 'arrow'],
    ArrowDown:  ['↓', '下', '向下', 'down', 4, 'ArrowDown', 'arrow'],
    ArrowLeft:  ['←', '左', '向左', 'left', 2, 'ArrowLeft', 'arrow'],
    ArrowRight: ['→', '右', '向右', 'right', 9, 'ArrowRight', 'arrow'],
    ShiftLeft:  ['⇧', 'Shift', '上档键', 'shift', 8, 'Shift', 'modifier'],
    ShiftRight: ['⇧', 'Shift', '上档键', 'shift', 8, 'Shift', 'modifier']
  };

  // 不抛出但要朗读的修饰键(默认 Mac 命名):code: [键帽, 中文, 英文, special]
  var MODS = {
    CapsLock:     ['⇪', '大写锁定键', 'caps lock', 'capsLock'],
    ControlLeft:  ['⌃', '控制键', 'control', 'modifier'],
    ControlRight: ['⌃', '控制键', 'control', 'modifier'],
    AltLeft:      ['⌥', '选项键', 'option', 'modifier'],
    AltRight:     ['⌥', '选项键', 'option', 'modifier'],
    MetaLeft:     ['⌘', '命令键', 'command', 'modifier'],
    MetaRight:    ['⌘', '命令键', 'command', 'modifier']
  };
  var MODS_WIN = {
    ControlLeft:  ['Ctrl', '控制键', 'control'],
    ControlRight: ['Ctrl', '控制键', 'control'],
    AltLeft:      ['Alt', '换档键', 'alt'],
    AltRight:     ['Alt', '换档键', 'alt'],
    MetaLeft:     ['Win', '视窗键', 'windows'],
    MetaRight:    ['Win', '视窗键', 'windows'],
    ContextMenu:  ['☰', null, null]
  };

  // 各行的键与宽度(单位 u)
  var ROWS = [
    [['Backquote', 1], ['Digit1', 1], ['Digit2', 1], ['Digit3', 1], ['Digit4', 1], ['Digit5', 1], ['Digit6', 1],
     ['Digit7', 1], ['Digit8', 1], ['Digit9', 1], ['Digit0', 1], ['Minus', 1], ['Equal', 1], ['Backspace', 2]],
    [['Tab', 1.5], ['KeyQ', 1], ['KeyW', 1], ['KeyE', 1], ['KeyR', 1], ['KeyT', 1], ['KeyY', 1], ['KeyU', 1],
     ['KeyI', 1], ['KeyO', 1], ['KeyP', 1], ['BracketLeft', 1], ['BracketRight', 1], ['Backslash', 1.5]],
    [['CapsLock', 1.75], ['KeyA', 1], ['KeyS', 1], ['KeyD', 1], ['KeyF', 1], ['KeyG', 1], ['KeyH', 1], ['KeyJ', 1],
     ['KeyK', 1], ['KeyL', 1], ['Semicolon', 1], ['Quote', 1], ['Enter', 2.25]],
    [['ShiftLeft', 2.25], ['KeyZ', 1], ['KeyX', 1], ['KeyC', 1], ['KeyV', 1], ['KeyB', 1], ['KeyN', 1], ['KeyM', 1],
     ['Comma', 1], ['Period', 1], ['Slash', 1], ['ShiftRight', 2.75]]
  ];
  var ROW4_MAC = [['ControlLeft', 1.5], ['AltLeft', 1.5], ['MetaLeft', 1.75], ['Space', 5.5],
                  ['MetaRight', 1.75], ['AltRight', 1.5], ['ControlRight', 1.5]];
  var ROW4_WIN = [['ControlLeft', 1.5], ['MetaLeft', 1.25], ['AltLeft', 1.25], ['Space', 5.75],
                  ['AltRight', 1.25], ['MetaRight', 1.25], ['ContextMenu', 1.25], ['ControlRight', 1.5]];
  var ARROW_RECTS = {
    ArrowUp:    { x: 1130, y: 618, w: 48, h: KEY_H },
    ArrowLeft:  { x: 1076, y: 664, w: 48, h: KEY_H },
    ArrowDown:  { x: 1130, y: 664, w: 48, h: KEY_H },
    ArrowRight: { x: 1184, y: 664, w: 48, h: KEY_H }
  };

  /* ───────────────────────── 生成 KG.KEYS ───────────────────────── */

  function hashColor(code) {          // 02 第 2.4 节兜底规则
    var s = 0;
    for (var i = 0; i < code.length; i++) s += code.charCodeAt(i);
    return s % 12;
  }
  function centerOf(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }
  function rowRects(row, r) {         // 一行里每个 code 的矩形
    var out = {}, u = 0;
    for (var i = 0; i < row.length; i++) {
      out[row[i][0]] = { x: X0 + u * U, y: Y0 + r * ROW_PITCH, w: row[i][1] * U - GAP, h: KEY_H };
      u += row[i][1];
    }
    return out;
  }

  var KEYS = {};
  function add(code, o) {
    var k = {
      code: code, kind: o.kind, label: o.label, throws: !!o.throws,
      char: o.char == null ? null : o.char,
      zh: o.zh == null ? null : o.zh, en: o.en == null ? null : o.en,
      shiftChar: o.shiftChar == null ? null : o.shiftChar,
      shiftZh: o.shiftZh == null ? null : o.shiftZh, shiftEn: o.shiftEn == null ? null : o.shiftEn,
      rect: o.rect || null,
      launch: o.launch || (o.rect ? centerOf(o.rect) : { x: NO_KEY_LAUNCH.x, y: NO_KEY_LAUNCH.y }),
      colorIndex: o.colorIndex == null ? hashColor(code) : o.colorIndex,
      special: o.special || null,
      id: o.id == null ? null : o.id,
      shiftId: o.shiftChar == null ? null : o.shiftChar,
      sub: o.sub || null,
      small: !!(o.char != null && SMALL[o.char]),
      shiftSmall: !!(o.shiftChar != null && SMALL[o.shiftChar])
    };
    KEYS[code] = k;
    return k;
  }

  // 主键区字符键的颜色编号 = (列号 + 5 × 行号) mod 12,列号只数"可出字符的键"
  var charColor = {};
  function addMainKey(code, rect, r, colRef) {
    var m, d, s, f, md;
    if ((m = /^Key([A-Z])$/.exec(code))) {
      charColor[m[1]] = (colRef.n + 5 * r) % 12;
      add(code, { kind: 'letter', label: m[1], throws: true, char: m[1], zh: m[1], en: m[1], id: m[1],
                  rect: rect, colorIndex: (colRef.n++ + 5 * r) % 12 });
    } else if ((m = /^Digit(\d)$/.exec(code))) {
      d = +m[1]; s = DIGIT_SHIFT[d];
      charColor[m[1]] = charColor[s[0]] = (colRef.n + 5 * r) % 12;
      add(code, { kind: 'digit', label: m[1], throws: true, char: m[1], zh: DIGIT_ZH[d], en: DIGIT_EN[d], id: m[1],
                  shiftChar: s[0], shiftZh: s[1], shiftEn: s[2], rect: rect, colorIndex: (colRef.n++ + 5 * r) % 12 });
    } else if ((s = SYMBOLS[code])) {
      charColor[s[0]] = charColor[s[3]] = (colRef.n + 5 * r) % 12;
      add(code, { kind: 'symbol', label: s[0], throws: true, char: s[0], zh: s[1], en: s[2], id: s[0],
                  shiftChar: s[3], shiftZh: s[4], shiftEn: s[5], rect: rect, colorIndex: (colRef.n++ + 5 * r) % 12 });
    } else if ((f = FUNC[code])) {
      add(code, { kind: f[6], label: code === 'Space' ? '' : f[0], throws: true, char: f[0], sub: f[1],
                  zh: f[2], en: f[3], colorIndex: f[4], id: f[5], rect: rect,
                  special: f[5] === 'Shift' ? 'shiftTap' : null });
    } else if ((md = MODS[code])) {
      add(code, { kind: 'modifier', label: md[0], throws: false, zh: md[1], en: md[2], rect: rect, special: md[3] });
    }
  }

  var r, code, rects, colRef;
  for (r = 0; r < ROWS.length; r++) {
    rects = rowRects(ROWS[r], r);
    colRef = { n: 0 };
    for (var i = 0; i < ROWS[r].length; i++) addMainKey(ROWS[r][i][0], rects[ROWS[r][i][0]], r, colRef);
  }
  rects = rowRects(ROW4_MAC, 4);
  for (i = 0; i < ROW4_MAC.length; i++) addMainKey(ROW4_MAC[i][0], rects[ROW4_MAC[i][0]], 4, { n: 0 });
  for (code in ARROW_RECTS) addMainKey(code, ARROW_RECTS[code], 4, { n: 0 });

  // Escape 与只拦截不抛出的键
  add('Escape', { kind: 'control', label: 'esc', special: 'pause' });
  add('ContextMenu', { kind: 'control', label: '☰', special: 'block' });
  var BLOCKED = { Delete: 'del', Insert: 'ins', Home: 'home', End: 'end', PageUp: 'pgup', PageDown: 'pgdn' };
  for (code in BLOCKED) add(code, { kind: 'control', label: BLOCKED[code], special: 'block' });

  // F1–F12:不在虚拟键盘上,发射点为主键区顶边的 12 个等分点
  for (i = 1; i <= 12; i++) {
    add('F' + i, { kind: 'function', label: 'F' + i, throws: true, char: 'F' + i, zh: 'F' + i, en: 'F ' + F_EN[i - 1],
                   id: 'F' + i, colorIndex: (i - 1) % 12, launch: { x: 265 + (i - 1) * 68, y: KB_TOP } });
  }

  // 小键盘:抛出与主键区相同的字符,颜色相同,发射点固定
  function numpadLaunch() { return { x: 1180, y: KB_TOP }; }
  for (i = 0; i <= 9; i++) {
    add('Numpad' + i, { kind: 'digit', label: '' + i, throws: true, char: '' + i, zh: DIGIT_ZH[i], en: DIGIT_EN[i],
                        id: '' + i, colorIndex: charColor['' + i], launch: numpadLaunch(), special: 'numpad' });
  }
  var NUMPAD_OPS = {
    NumpadAdd:      ['+', '加号', 'plus'],
    NumpadSubtract: ['-', '减号', 'minus'],
    NumpadMultiply: ['*', '星号', 'star'],
    NumpadDivide:   ['/', '斜杠', 'slash'],
    NumpadDecimal:  ['.', '句号', 'period']
  };
  for (code in NUMPAD_OPS) {
    add(code, { kind: 'symbol', label: NUMPAD_OPS[code][0], throws: true, char: NUMPAD_OPS[code][0],
                zh: NUMPAD_OPS[code][1], en: NUMPAD_OPS[code][2], id: NUMPAD_OPS[code][0],
                colorIndex: charColor[NUMPAD_OPS[code][0]], launch: numpadLaunch(), special: 'numpad' });
  }
  add('NumpadEnter', { kind: 'control', label: FUNC.Enter[0], throws: true, char: FUNC.Enter[0], sub: FUNC.Enter[1],
                       zh: FUNC.Enter[2], en: FUNC.Enter[3], id: 'Enter', colorIndex: FUNC.Enter[4],
                       launch: numpadLaunch(), special: 'numpad' });

  KG.KEYS = KEYS;

  /* ───────────────────────── Windows 样式的覆盖表 ───────────────────────── */

  var WIN = {};
  rects = rowRects(ROW4_WIN, 4);
  for (i = 0; i < ROW4_WIN.length; i++) {
    code = ROW4_WIN[i][0];
    WIN[code] = { rect: rects[code], launch: centerOf(rects[code]) };
    if (MODS_WIN[code]) {
      WIN[code].label = MODS_WIN[code][0];
      WIN[code].zh = MODS_WIN[code][1];
      WIN[code].en = MODS_WIN[code][2];
    }
  }
  KG.KEYS_WIN = WIN;

  /* ───────────────────────── KG.charInfo(由字符 / 项 id 反查) ───────────────────────── */

  var info = {};
  function addInfo(key, k, shift) {
    if (info[key]) return;            // 主键区优先:小键盘、右 Shift 不覆盖
    var ch = shift ? k.shiftChar : k.char;
    info[key] = {
      code: k.code, shift: shift,
      zh: shift ? k.shiftZh : k.zh, en: shift ? k.shiftEn : k.en,
      colorIndex: k.colorIndex,
      char: ch, id: shift ? k.shiftId : k.id, kind: shift ? 'symbol' : k.kind,
      sub: shift ? null : k.sub, small: shift ? k.shiftSmall : k.small
    };
  }
  for (code in KEYS) {
    var k = KEYS[code];
    if (!k.throws || k.special === 'numpad') continue;
    addInfo(k.char, k, false);
    if (k.id !== k.char) info[k.id] = info[k.id] || info[k.char];   // 'Space' 等项 id 与字形共用同一条
    if (k.shiftChar != null) addInfo(k.shiftChar, k, true);
  }
  KG.charInfo = info;

  /* ───────────────────────── 联想词与数量图(01 第 6 节) ───────────────────────── */

  // mark:英文单词里要用主色强调的那个字母的下标(X 的 Fox 强调 x)
  KG.WORDS = {
    A: { emoji: '🍎', en: 'Apple', zh: '苹果', mark: 0 },
    B: { emoji: '🐻', en: 'Bear', zh: '熊', mark: 0 },
    C: { emoji: '🐱', en: 'Cat', zh: '猫', mark: 0 },
    D: { emoji: '🐶', en: 'Dog', zh: '狗', mark: 0 },
    E: { emoji: '🐘', en: 'Elephant', zh: '大象', mark: 0 },
    F: { emoji: '🐟', en: 'Fish', zh: '鱼', mark: 0 },
    G: { emoji: '🍇', en: 'Grapes', zh: '葡萄', mark: 0 },
    H: { emoji: '🐴', en: 'Horse', zh: '马', mark: 0 },
    I: { emoji: '🍦', en: 'Ice cream', zh: '冰淇淋', mark: 0 },
    J: { emoji: '👖', en: 'Jeans', zh: '牛仔裤', mark: 0 },
    K: { emoji: '🔑', en: 'Key', zh: '钥匙', mark: 0 },
    L: { emoji: '🦁', en: 'Lion', zh: '狮子', mark: 0 },
    M: { emoji: '🐵', en: 'Monkey', zh: '猴子', mark: 0 },
    N: { emoji: '👃', en: 'Nose', zh: '鼻子', mark: 0 },
    O: { emoji: '🍊', en: 'Orange', zh: '橙子', mark: 0 },
    P: { emoji: '🐼', en: 'Panda', zh: '熊猫', mark: 0 },
    Q: { emoji: '👸', en: 'Queen', zh: '女王', mark: 0 },
    R: { emoji: '🐰', en: 'Rabbit', zh: '兔子', mark: 0 },
    S: { emoji: '🌞', en: 'Sun', zh: '太阳', mark: 0 },
    T: { emoji: '🐯', en: 'Tiger', zh: '老虎', mark: 0 },
    U: { emoji: '☔', en: 'Umbrella', zh: '雨伞', mark: 0 },
    V: { emoji: '🎻', en: 'Violin', zh: '小提琴', mark: 0 },
    W: { emoji: '🍉', en: 'Watermelon', zh: '西瓜', mark: 0 },
    X: { emoji: '🦊', en: 'Fox', zh: '狐狸', mark: 2 },
    Y: { emoji: '💛', en: 'Yellow', zh: '黄色', mark: 0 },
    Z: { emoji: '🦓', en: 'Zebra', zh: '斑马', mark: 0 },
    // 数字:count 个同一种 emoji,按"五格"排列;0 画一个空圈
    '0': { emoji: '⭕', en: 'zero', zh: '零', count: 0 },
    '1': { emoji: '🍎', en: 'one', zh: '一', count: 1 },
    '2': { emoji: '🐤', en: 'two', zh: '二', count: 2 },
    '3': { emoji: '⭐', en: 'three', zh: '三', count: 3 },
    '4': { emoji: '🚗', en: 'four', zh: '四', count: 4 },
    '5': { emoji: '🌸', en: 'five', zh: '五', count: 5 },
    '6': { emoji: '🐟', en: 'six', zh: '六', count: 6 },
    '7': { emoji: '🍓', en: 'seven', zh: '七', count: 7 },
    '8': { emoji: '🎈', en: 'eight', zh: '八', count: 8 },
    '9': { emoji: '🍪', en: 'nine', zh: '九', count: 9 }
  };

  /* ───────────────────────── 拼一拼的短词表(01 第 4.5b 节) ─────────────────────────
   * 3–4 个字母、常见、具体、能用一个 emoji 表示;每个词里没有重复的字母(不会撞同键冷却)。
   * w 大写单词;zh 中文释义;emoji 提示图。3 个字母的排在前面(2–3 岁档只用它们)。 */
  KG.SPELL_WORDS = [
    { w: 'CAT', emoji: '🐱', zh: '猫' }, { w: 'DOG', emoji: '🐶', zh: '狗' }, { w: 'SUN', emoji: '🌞', zh: '太阳' },
    { w: 'BUS', emoji: '🚌', zh: '公交车' }, { w: 'CAR', emoji: '🚗', zh: '汽车' }, { w: 'PIG', emoji: '🐷', zh: '猪' },
    { w: 'COW', emoji: '🐮', zh: '奶牛' }, { w: 'FOX', emoji: '🦊', zh: '狐狸' }, { w: 'HAT', emoji: '🎩', zh: '帽子' },
    { w: 'BOX', emoji: '📦', zh: '盒子' }, { w: 'KEY', emoji: '🔑', zh: '钥匙' }, { w: 'BAT', emoji: '🦇', zh: '蝙蝠' },
    { w: 'ANT', emoji: '🐜', zh: '蚂蚁' }, { w: 'OWL', emoji: '🦉', zh: '猫头鹰' }, { w: 'CUP', emoji: '🥤', zh: '杯子' },
    { w: 'FISH', emoji: '🐟', zh: '鱼' }, { w: 'DUCK', emoji: '🦆', zh: '鸭子' }, { w: 'FROG', emoji: '🐸', zh: '青蛙' },
    { w: 'STAR', emoji: '⭐', zh: '星星' }, { w: 'MILK', emoji: '🥛', zh: '牛奶' }, { w: 'CAKE', emoji: '🎂', zh: '蛋糕' },
    { w: 'BIRD', emoji: '🐦', zh: '小鸟' }, { w: 'LION', emoji: '🦁', zh: '狮子' }, { w: 'BEAR', emoji: '🐻', zh: '熊' },
    { w: 'SHIP', emoji: '🚢', zh: '轮船' }, { w: 'CORN', emoji: '🌽', zh: '玉米' }, { w: 'DRUM', emoji: '🥁', zh: '鼓' },
    { w: 'BOAT', emoji: '⛵', zh: '小船' }
  ];

  /* ───────────────────────── 图鉴(01 第 2.7、4.6 节;02 第 4.9 节) ───────────────────────── */

  KG.COLLECTION = [
    { id: 'letters', title: '字母', items: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') },
    { id: 'digits', title: '数字', items: '0123456789'.split('') },
    // 01 第 2.7 节清单的顺序:下档与其上档相邻
    { id: 'symbols', title: '符号', items: '`~!@#$%^&*()-_=+[]{}\\|;:\'",<.>/?'.split('') },
    { id: 'functions', title: '功能键',
      items: ['Space', 'Enter', 'Backspace', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift'] }
  ];
})();
