/* config.js —— 全部玩法数值集中在这里(难度、计分、连击、暴击、碎片、找一找、休息提醒等)。
 * 来源:docs/01-requirements.md 第 3、4 节;docs/03-decisions.md(KB_TOP = 470、整字只摇摆)。
 * 说明:竖直初速度不存表,运行时按 vy = sqrt(2·g·(发射点y − 最高点y)) 由 APEX_Y 与 GRAVITY 现算。
 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};

  KG.CFG = {
    SAVE_KEY: 'kbslice.v1',

    W: 1280, H: 720,
    KB_TOP: 470,
    ARROW_PANEL: { x: 1066, y: 608, w: 176, h: 106 },
    NUMPAD_LAUNCH: { x: 1180, y: 470 },
    MIN_SCALE: 0.6,
    MAX_DPR: 2,
    MAX_DT: 1 / 30,
    LONG_FRAME: 1.0,            // 单帧超过 1 秒直接暂停
    TEX_SCALE: 2,               // 果冻贴图每 lu 的像素数

    READY_TIME: 1.5,
    RESUME_TIME: 1.0,
    RESULT_LOCK: 1.0,           // 结算前 1 秒按钮不可点
    FOCUS_SHIELD: 0.2,          // 获得焦点后 200ms 输入屏蔽

    DIFF: {
      baby: {
        GRAVITY: 120, APEX_Y: [170, 260], SPREAD_X: 120, CHAR_SIZE: 220, HIT_SCALE: 1.3,
        SWING: 0, CUT_POP: 120, MAX_CHARS: 4, THROW_GAP: 0.25, HEARTS: 0, MISS: false, MISS_GRACE: 0,
        BOMB_P: 0, MAX_BOMBS: 0, BOMB_SIZE: 110, BOMB_ENDS: false, AUTO: null, ROUND_TIME: 180,
        COMBO_WINDOW: 2.0, CRIT_SPEED: 1500, MIN_PIECE: 20, PIECE_GUARD: 0.10, IDLE_GUIDE: true,
        MIN_AIR: 5.1               // 03 第一节第 4 条:宝宝档总滞空不少于 5 秒(含 F 键、小键盘这类 y=470 的发射点)
      },
      easy: {
        GRAVITY: 260, APEX_Y: [140, 260], SPREAD_X: 180, CHAR_SIZE: 170, HIT_SCALE: 1.15,
        SWING: 8, CUT_POP: 80, MAX_CHARS: 3, THROW_GAP: 0.15, HEARTS: 5, MISS: true, MISS_GRACE: 2.0,
        BOMB_P: 0.05, MAX_BOMBS: 1, BOMB_SIZE: 110, BOMB_ENDS: false, BOMB_NO_REPEAT: true, AUTO: null, ROUND_TIME: 180,
        COMBO_WINDOW: 1.5, CRIT_SPEED: 1800, MIN_PIECE: 14, PIECE_GUARD: 0.10, IDLE_GUIDE: true
      },
      normal: {
        GRAVITY: 480, APEX_Y: [110, 280], SPREAD_X: 260, CHAR_SIZE: 130, HIT_SCALE: 1.0,
        SWING: 12, CUT_POP: 40, MAX_CHARS: 5, THROW_GAP: 0.12, HEARTS: 3, MISS: true, MISS_GRACE: 1.5,
        BOMB_P: 0.10, MAX_BOMBS: 2, BOMB_SIZE: 100, BOMB_ENDS: false,
        AUTO: { START: 8, KIND: 'range', LO: 6, HI: 10, STEP_EVERY: 60, STEP: 1, MIN_LO: 3, MIN_HI: 5, DOUBLE_P: 0, DOUBLE_AFTER: 0, POOL: 'alnum' },
        ROUND_TIME: 0,
        COMBO_WINDOW: 1.2, CRIT_SPEED: 2200, MIN_PIECE: 10, PIECE_GUARD: 0.10, IDLE_GUIDE: false
      },
      hard: {
        GRAVITY: 760, APEX_Y: [90, 300], SPREAD_X: 360, CHAR_SIZE: 110, HIT_SCALE: 1.0,
        SWING: 15, CUT_POP: 0, MAX_CHARS: 7, THROW_GAP: 0.12, HEARTS: 3, MISS: true, MISS_GRACE: 1.0,
        BOMB_P: 0.18, MAX_BOMBS: 3, BOMB_SIZE: 90, BOMB_ENDS: true,
        AUTO: { START: 3, KIND: 'fixed', BASE: 2.2, STEP_EVERY: 10, STEP: 0.1, MIN: 0.9, DOUBLE_P: 0.25, DOUBLE_AFTER: 60, POOL: 'alnumsym', SPEAK_IDLE_ONLY: true },
        ROUND_TIME: 0,
        COMBO_WINDOW: 1.0, CRIT_SPEED: 2600, MIN_PIECE: 8, PIECE_GUARD: 0.10, IDLE_GUIDE: false
      }
    },
    /* "自动抛"模式(mode id: auto):物理取 lastDiff(宝宝 → 宝宝档,否则简单档),其余规则如下 */
    AUTO_MODE: {
      ROUND_TIME: 180,          // 一局时长(秒)
      MAX_CHARS: 3,             // 同屏整字符上限,达到时顺延
      FIRST: 1.0,               // 开局后多久抛第一个(秒)
      INTERVAL: { baby: 2.6, easy: 2.0 },   // 抛出间隔(秒),按所用物理档
      JITTER: 0.2,              // 间隔随机 ±20%
      RETRY: 0.4,               // 同屏已满时多久后再试
      FLASH: 0.8                // 键位高亮时长(秒),比普通档的 0.3 长,让孩子看得到键位
    },
    /* 自动选字(自动抛模式、宝宝档空闲自动抛共用) */
    AUTO_PICK: {
      ALNUM_P: 0.8,             // 字母、数字占比;其余为符号(含上档)和功能键
      UNLIT_P: 0.75,            // 本类里有没点亮的图鉴项时,优先抛它们的概率
      NO_REPEAT: 6              // 最近 6 个不重复
    },
    /* 宝宝档空闲自动抛 */
    BABY_AUTO: {
      IDLE: 5,                  // 连续多少秒没按键后开始(开局头 5 秒因此也不抛)
      LO: 6, HI: 9,             // 之后每隔 6–9 秒抛一个(场上有整字符时顺延)
      GUIDE_QUIET: 1.5          // 空闲引导语前后 1.5 秒内不抛
    },
    /* 触屏 */
    TOUCH: {
      HOLD_SLOP: 12,            // 长按时手指可滑出按钮边缘的容差(CSS 像素)
      KEY_PAD: 3,               // 点键的命中外扩(lu),约为键间距的一半
      SMALL_SCALE: 0.7,         // 触屏且缩放低于此值:界面关键文字和按钮放大
      MIN_BTN_PX: 44            // 右上角圆按钮在屏幕上的最小边长(CSS 像素)
    },
    /* 紧凑键盘(手机):触屏设备上完整键盘的键帽实际宽度小于 MIN_KEY_PX 时启用,分三页 */
    COMPACT: {
      MIN_KEY_PX: 44,           // 完整键盘键帽(48 lu)在屏幕上的宽度阈值(CSS 像素)
      X: 113, Y: 462,           // 第一行第一个键的左上角(lu)
      KEY_W: 100, KEY_H: 82, GAP: 6, GAP_Y: 5,   // 键帽与间距(lu);844×390 下约 54×44 CSS 像素
      PAGE_W: 153,              // 翻页键宽
      PANEL: { x: 105, y: 456, w: 1070, h: 266 },
      FONT_K: 2.1,              // 键帽文字相对完整键盘的放大倍数
      STAY_P: 0.7               // 自动选字时留在当前页的概率(少翻页)
    },
    /* 道具(礼物泡泡):连击、连续切中时随机掉落;划过即戳破生效。01 第 4.12 节 */
    POWER: {
      SAFE_TIME: 8,             // 开局前 8 秒不出
      COOLDOWN: 12,             // 两次掉落之间至少隔 12 秒(从上一个出现时算起)
      MAX_ON_SCREEN: 1,         // 同屏最多 1 个
      COMBO_STEP: 5,            // 连击每到 5 的倍数判定一次
      COMBO_P: [0.5, 0.7, 0.9, 1.0],   // 第 1、2、3 档的概率,第 4 档(连击 20)起 100%
      STREAK_N: 6,              // 连续切中 6 个整字符(第一刀,期间没遗漏、没碰嘭嘭球)判定一次
      STREAK_P: 0.4,
      DIFF_K: { baby: 1.0, easy: 1.2, normal: 1.0, hard: 0.8 },   // 各档概率系数(乘完封顶 1)
      BUBBLE: {
        R: 52,                  // 泡泡半径(lu)
        HIT_K: 1.3,             // 判定圈 = 半径 × 1.3
        X: [150, 1130],         // 出现的水平范围
        Y: [190, 300],          // 停留高度范围
        RISE: 1.4,              // 从键盘上沿飘到停留高度的时间(秒)
        STAY: 6, STAY_BABY: 8,  // 停留时间(宝宝档物理下 8 秒)
        LEAVE: 1.2,             // 向上飘走并淡出的时间
        LEAVE_DY: 150,
        SWAY: 22, SWAY_PERIOD: 3.2, BOB: 8, BOB_PERIOD: 2.4,     // 左右摆动、上下轻浮
        DOTS: 8, DOT_R: 5, DOT_SPIN: 40                          // 外圈彩色光点:个数、半径、转速(度/秒)
      },
      PLAIN: ['slow', 'big', 'rain', 'fireworks'],               // 宝宝、自动抛(无心无分)只出这四种
      ORDER: ['slow', 'big', 'double', 'shield', 'heart', 'rain', 'fireworks'],
      ITEMS: {
        slow:      { icon: '⏳', color: '#A9E4FA', w: 3, dur: 6, k: 0.5 },     // 物理时间步长 ×0.5
        big:       { icon: '🔍', color: '#B6F09C', w: 3, dur: 8, k: 1.35 },    // 新抛出的整字符尺寸 ×1.35
        double:    { icon: '⭐', color: '#FFD166', w: 3, dur: 8, k: 2 },       // 得分 ×2(保底刀除外)
        shield:    { icon: '🛡️', color: '#8FB8FF', w: 3, dur: 8 },             // 遗漏、嘭嘭球不扣心不结束
        heart:     { icon: '❤️', color: '#FF8E9A', w: 2, wFull: 0.5, bonus: 50 },   // +1 心;满心时 +50 分且权重降到 0.5
        rain:      { icon: '🌈', color: '#D7CBFF', w: 2, count: 6, gap: 0.25 },     // 依次抛 6 个安全字母
        fireworks: { icon: '🎆', color: '#FF9F45', w: 2, bonus: 30, speed: 900 }    // 场上整字符各切一刀;没有则 +30 分
      },
      SLOW_TINT: 0.14,          // 慢慢来期间的蓝色边缘晕影透明度(≤ 0.2)
      DOT_COLORS: ['#FFD166', '#FF8FB8', '#8FB8FF', '#B6F09C', '#D7CBFF', '#FF9F45', '#A9E4FA', '#FFF3B0']
    },
    SWING_PERIOD: 1.6,          // 整字摇摆周期(秒)
    KEY_COOLDOWN: 0.3,          // 同一个键两次抛出最小间隔
    AUTO_RETRY: 0.5,
    BOMB_SAFE_TIME: 10,         // 开局 10 秒内不出嘭嘭球
    BOMB_OFFSET: 250,
    BOMB_SPREAD: [100, 200],
    BOMB_HIT: 0.4,              // 判定半径 = BOMB_SIZE × 0.4
    BLOW_SPEED: 300,
    BLOWN_LIFE: 1.5,            // 被吹走的整字最多再留 1.5 秒
    POWDER_SHRINK: 0.12,        // 粉末化时碎片本体缩小消失的时长
    TEX_CACHE: 40,              // 果冻贴图缓存上限(LRU)
    ROUND_END_WAIT: 7,          // 时间到后最多再等 7 秒
    HEARTS_FADE: 1.0,           // 心扣完后 1 秒淡出

    CUT: {
      MIN_SPEED: 60,            // 有效刀门槛 lu/s
      SPEED_WINDOW: 0.08,       // 刀速统计窗口 80ms
      TRAIL_BREAK: 0.1,         // 两次 pointermove 超过 100ms 断开
      TOL: 4,                   // 碎片命中容差
      MIN_RATIO: 0.2,           // 小块不到 20% 就改过质心切
      SEP: [120, 200],          // 法向分离速度
      ALONG_K: 0.15, ALONG_MAX: 150,
      SPIN: [2, 6],             // 角速度增量 rad/s
      TINY_AREA: 4,             // 小于 4 lu² 直接化粉
      MIN_HIT_K: 0.35           // 命中圆半径下限 = CHAR_SIZE × 0.35
    },
    PIECES: { MAX: 150, SMALL_D: 40, BAKE_MIN_D: 24, EXIT_Y: 780 },
    MAX_PARTICLES: 400,

    SCORE: {
      BASE: [10, 6, 4, 3, 2], FLOOR: 1, NEW_CHAR: 20, CRIT_MULT: 2.0,
      COMBO_MULT: [[20, 2.5], [10, 2.0], [6, 1.5], [3, 1.2], [1, 1.0]],
      COMBO_SHOW: 3, COMBO_TIERS: [3, 6, 10, 20]
    },
    CRIT: { COOLDOWN: 1.5, MULTI_WINDOW: 0.2, MULTI_ROOTS: 3 },

    FIND: {
      COUNT: 10, MAX_CHARS: 2, COMBO_WINDOW: 2.0, GAP: 1.5, WRONG_GAP: 1.0, DROPS_TO_BABY: 2,
      REWARD: [{ maxErr: 0, stars: 3, bonus: 50 }, { maxErr: 2, stars: 2, bonus: 30 }, { maxErr: Infinity, stars: 1, bonus: 10 }],
      W_UNLIT: 3, W_WRONG: 2, W_OTHER: 1
    },
    IDLE: { FIRST: 10, REPEAT: 20, MAX: 3, BLINK: 3 },
    REST: { SECONDS: 20, AWAY_RESET: 300 },
    WORD: { STAY: 1.5, MAX: 2 },
    SUBTITLE_TIME: 1.2,
    MOD_SPEAK_GAP: 3,           // 同一个修饰键 3 秒内只读一次
    SHIFT_TAP: 0.8,
    CAPS_FLASH: 0.3,
    HOLD: { PAUSE: 1200, PARENT: 1500, CLEAR: 2000, REST: 2000 },

    /* 界面色(02 第 2 节)。KG.THEME 落盘后以本表为准绘制,两者数值同源。 */
    C: {
      skyTop: '#171A45', skyMid: '#262262', skyBot: '#3A2E72', star: '#C9CDF2',
      planet: '#34307A', planetRing: '#4A4590', hillBack: '#2E2A6B', hillFront: '#332C70',
      panel: '#FFF8EC', text: '#2B2D5C', text2: '#5C6090', ink: '#1E2152',
      white: '#FFFFFF', cream: '#FFFDF5', skyText2: '#C9CDF2',
      heart: '#FF5C6C', heartEmpty: '#7A80C0',
      combo: ['#FFD166', '#FF9F45', '#FF8FB8', '#D7CBFF'],
      keyFace: '#343A7A', keyThick: '#1E2152', keyEdge: '#6A72C8',
      keyFaceMod: '#2A2F66', keyThickMod: '#1A1D48', keyTextMod: '#8088C8', keyModDown: '#4A52A8',
      kbPanel: 'rgba(20,23,61,0.85)', kbBorder: '#343A7A', glowTarget: '#FFF3B0',
      bombIn: '#5A5290', bombOut: '#2A2547', bombLine: '#B8A9D9', bombWarn: '#FF8E9A',
      smoke: ['#B8A9D9', '#8E7CC3', '#D7CBFF'],
      trail: ['#FFF6C9', '#FFD166', '#FF8FB8', '#8FB8FF'],
      critStars: ['#FFF3B0', '#FFD166', '#FF8FB8', '#A9E4FA'],
      space: { main: '#FFF1D0', light: '#FFFFFF', dark: '#A59C8C' }
    }
  };
})();
