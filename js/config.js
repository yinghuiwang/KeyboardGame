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
        MISS_HEART: false,         // 简单档不惩罚探索:漏掉的果冻只播“溜走了”,不扣心(爱心只因嘭嘭球减少)
        BOMB_P: 0.05, MAX_BOMBS: 1, BOMB_SIZE: 110, BOMB_ENDS: false, BOMB_NO_REPEAT: true, AUTO: null, ROUND_TIME: 180,
        COMBO_WINDOW: 1.5, CRIT_SPEED: 1800, MIN_PIECE: 14, PIECE_GUARD: 0.10, IDLE_GUIDE: true
      },
      normal: {
        GRAVITY: 480, APEX_Y: [110, 280], SPREAD_X: 260, CHAR_SIZE: 130, HIT_SCALE: 1.0,
        SWING: 12, CUT_POP: 40, MAX_CHARS: 5, THROW_GAP: 0.12, HEARTS: 3, MISS: true, MISS_GRACE: 1.5,
        MISS_SAFE_TIME: 30,        // 普通档开局 30 秒内遗漏不扣心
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
    /* "自动抛"模式(mode id: auto):有得分、有 8 个速度等级,得分越高越快;跟不上会自动放缓。永远不会输。01 第 4.3.1 节 */
    AUTO_MODE: {
      ROUND_TIME: 180,          // 一局时长(秒)
      FIRST: 1.0,               // 开局后多久抛第一个(秒)
      JITTER: 0.15,             // 抛出间隔随机 ±15%
      RETRY: 0.4,               // 同屏已满时多久后再试
      FLASH: 0.8,               // 键位高亮时长(秒),比普通档的 0.3 长,让孩子看得到键位
      /* 速度等级:score 达到分数;gap 抛出间隔(秒);max 同屏整字符上限;air 总滞空(秒,每次抛出按发射点和最高点反算重力,各行键一致);size 字符尺寸(lu) */
      LEVELS: [
        { score: 0,    gap: 2.8,  max: 2, air: 5.2, size: 200 },
        { score: 250,  gap: 2.4,  max: 2, air: 4.6, size: 190 },
        { score: 700,  gap: 2.0,  max: 3, air: 4.1, size: 180 },
        { score: 1500, gap: 1.7,  max: 3, air: 3.7, size: 170 },
        { score: 3000, gap: 1.4,  max: 4, air: 3.3, size: 162 },
        { score: 6500, gap: 1.2,  max: 4, air: 3.0, size: 156 },
        { score: 10000, gap: 1.0,  max: 5, air: 2.7, size: 150 },
        { score: 18000, gap: 0.85, max: 5, air: 2.5, size: 146 }
      ],
      /* 各级共用的物理与规则;写成 [a, b] 的项从 1 级的 a 线性过渡到最高级的 b */
      BASE: {
        APEX_Y: [160, 260],     // 最高点范围(各级相同);APEX_FIT:再按贴图实际高度下压,保证不出上沿(变大大时也是)
        APEX_FIT: 10,
        SPREAD_X: [120, 240], HIT_SCALE: [1.3, 1.1], SWING: [0, 10], CUT_POP: [120, 60],
        THROW_GAP: 0.15, HEARTS: 0, MISS: false, MISS_GRACE: 0,
        BOMB_P: 0, MAX_BOMBS: 0, BOMB_SIZE: 110, BOMB_ENDS: false, AUTO: null, IDLE_GUIDE: false,
        COMBO_WINDOW: 2.0, CRIT_SPEED: 1800, MIN_PIECE: 14, PIECE_GUARD: 0.10
      },
      BREATH: 1.5,              // 升级后的喘息:这么久不抛新字符
      /* 自动放缓:连续 MISS_N 个整字符一刀没切就落出 → 生效等级降 1(最多降 MAX 级,最低 1 级);之后连续切中 HIT_N 个整字符 → 恢复 1 级 */
      EASE: { MISS_N: 3, MAX: 2, HIT_N: 5 },
      /* 波次:若干"单发" → 一组"连发" → 一小段"休息" */
      WAVE: {
        WARMUP: 20,             // 开局这么久只有单发
        SINGLES: [3, 5],        // 每轮单发个数
        SINGLES_SPRINT: [2, 3], // 冲刺阶段的单发个数
        BURST: [                // 连发:生效等级 ≤ upTo 时取这一行;n 个数范围,minGap 连发内最短间隔
          { upTo: 2, n: [2, 2], minGap: 0.9 },
          { upTo: 5, n: [2, 3], minGap: 0.4 },
          { upTo: 8, n: [3, 3], minGap: 0.4 }
        ],
        BURST_K: 0.45,          // 连发内间隔 = 当前间隔 × 0.45(不低于 minGap)
        REST_K: 1.6             // 连发后休息 = 当前间隔 × 1.6
      },
      SPRINT: 15,               // 最后 15 秒:冲刺
      BANNER: { TIME: 1.8, Y: 150 },   // "加速啦!"提示:显示时长、位置(画在果冻后面,不遮挡)
      COMBO_Y: 215              // 连击数字的位置(给提示让出顶部)
    },
    /* 年龄档(家长设置里三选一;没设时按上次玩的模式推断)。只影响系统替孩子选的字和节奏:宝宝空闲抛、自动抛、果冻雨、找一找出题。
       孩子自己按键抛出的不受限制。没写的项沿用 AUTO_PICK / AUTO_MODE / FIND 的默认值 */
    AGE: {
      DEFAULT: '4-5',
      LIST: ['2-3', '4-5', '6-7'],
      '2-3': {
        KINDS: 'basic',         // 只出字母、数字、空格、回车
        EXTRA: ['Space', 'Enter'], OTHER_P: 0.1,
        NO_REPEAT: 2, UNLIT_P: 0.3,
        BABY_MAX_CHARS: 2,      // 宝宝档同屏整字符上限
        AUTO_TOP: 2,            // 自动抛速度等级封顶
        AUTO_MIN_AIR: 5.1,      // 自动抛滞空不低于宝宝档 MIN_AIR
        SPRINT: false,          // 不要"最后冲刺"(安静结束)
        FIND_COUNT: 5,          // 找一找每局题数
        SPELL_COUNT: 3, SPELL_MAX_LEN: 3, SPELL_PRINT: true,   // 拼一拼:3 个词、只出 3 个字母的词、盘子上印字母(全程闪键见 HINT_NOW)
        HINT_NOW: true,         // 找一找:一出题目标键就闪烁
        FIND_DIM: true          // 找一找:把非题库键压暗
      },
      '4-5': {
        KINDS: 'common',        // 字母、数字 + 一小组常见符号;功能键不出
        EXTRA: ['!', '?', '+', '-', '=', '.', ','], OTHER_P: 0.1,
        AUTO_TOP: 4, SPRINT: false, FIND_COUNT: 8,
        SPELL_COUNT: 5, SPELL_PRINT: true
      },
      '6-7': { KINDS: 'all', AUTO_TOP: 8, SPRINT: true, FIND_COUNT: 10, SPELL_COUNT: 5, SPELL_PRINT: false }   // 6–7 岁:盘子上不印字母
    },
    /* 隐形间隔重复(只在找一找里更新熟悉度 fam 0–3;对孩子不可见) */
    SRS: {
      MAX: 3,
      LEARN_P: 0.7,             // 找一找出题:约 70% 取熟悉度 1–2 的和最近答错的,其余取新的(熟悉度 0)
      REVIEW_P: 0.1,            // 熟悉度 3 的偶尔复习
      RECENT_MAX: 6,            // "最近答错"最多记 6 个
      REASK_GAP: [2, 3],        // 本局内答错过的题隔 2–3 题再出一次(每题最多重出一次)
      AUTO_P: 0.3               // 自动抛、宝宝空闲抛:约 30% 从学习集(熟悉度 1–2)里选
    },
    /* 局内事件:同一时间只有一个,和礼物泡泡互斥;找一找不出 */
    EVENT: {
      FIRST: 40,                // 每局最早第 40 秒
      GAP: 30,                  // 两次事件之间至少 30 秒(从上一个结束算起)
      JITTER: 12,               // 再随机推迟 0–12 秒
      TAIL: 4,                  // 限时的一局:剩余时间不够"事件时长 + 4 秒"就不开
      MODES: { rainbow: ['easy', 'normal', 'hard'], count: ['baby', 'easy', 'normal', 'hard', 'auto'] },
      RAINBOW: {
        STEP: 0.8,              // 每个键亮 0.8 秒,从左到右依次亮(一行 10 个键约 8 秒)
        FADE: 0.15,             // 亮起、熄灭的过渡
        MIN_KEYS: 7,
        SCORE_K: 2,             // 按中亮着的键抛出的果冻:得分 ×2
        TRAIL: 18,              // 彩虹尾巴记录的轨迹点数
        TRAIL_STEP: 14,         // 每走过 14 lu 记一个点(尾巴最长约 250 lu)
        COLORS: ['#FF5C6C', '#FF9F45', '#FFD166', '#6FDB5A', '#5BC0F8', '#B58CFF']
      },
      COUNT: {
        N: 5, TIME: 12,         // 12 秒内切开 5 个整字符
        TIME_BABY: 30,          // 宝宝档不显示计时,最长 30 秒
        SLOT: 46, GAP: 12, DY: 70,   // 格子尺寸、间距、相对连击文字的下移
        STAY: 1.6               // 结束后格子停留再淡出
      }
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
      COMBO_STEP: 4,            // 连击每到 4 的倍数判定一次
      OWE_MAX: 1,               // 判定点落在冷却里:记 1 次"欠掉落",冷却结束后下一次整字符切中时补判
      COMBO_P: [0.5, 0.7, 0.9, 1.0],   // 第 1、2、3 档的概率,第 4 档(连击 16)起 100%
      STREAK_N: 6,              // 连续切中 6 个整字符(第一刀,期间没遗漏、没碰嘭嘭球)判定一次
      STREAK_P: 0.4,
      DIFF_K: { baby: 1.0, easy: 1.2, normal: 1.0, hard: 0.8, auto: 1.0 },   // 各档概率系数(乘完封顶 1)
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
      PLAIN: ['slow', 'big', 'rain', 'fireworks'],               // 宝宝(无心无分)只出这四种
      AUTO: ['slow', 'big', 'double', 'rain', 'fireworks'],      // 自动抛(有分数、无心):多一个双倍星
      ORDER: ['slow', 'big', 'double', 'shield', 'heart', 'rain', 'fireworks'],
      ITEMS: {
        slow:      { icon: '⏳', color: '#A9E4FA', w: 3, dur: 6, k: 0.5 },     // 物理时间步长 ×0.5
        big:       { icon: '🔍', color: '#B6F09C', w: 3, dur: 8, k: 1.35 },    // 新抛出的整字符尺寸 ×1.35
        double:    { icon: '⭐', color: '#FFD166', w: 3, dur: 8, k: 2 },       // 得分 ×2(保底刀除外)
        shield:    { icon: '🛡️', color: '#8FB8FF', w: 3, dur: 8 },             // 遗漏、嘭嘭球不扣心不结束
        heart:     { icon: '❤️', color: '#FF8E9A', w: 2, wFull: 0, bonus: 50 },     // +1 心;满心时不再抽到(权重 0;测试强制掉落时改为 +50 分)
        rain:      { icon: '🌈', color: '#D7CBFF', w: 2, count: 6, gap: 0.25 },     // 依次抛 6 个安全字母
        fireworks: { icon: '🎆', color: '#FF9F45', w: 2, bonus: 30, speed: 900 }    // 场上整字符各切一刀;没有则 +30 分
      },
      SHIELD_RING: { R: 90, DUR: 0.3, COLOR: '#8FB8FF', Y_MAX: 470 },   // 保护罩挡下遗漏/嘭嘭球:蓝色气浪(遗漏的画在键盘上沿附近)
      POP_RING: { R: 120, DUR: 0.25 },                                  // 戳破礼物泡泡:一圈道具色气浪
      END_WARN: 1.5, END_PULSE_HZ: 1.5, END_PULSE_K: 1.12,              // 持续道具最后 1.5 秒:HUD 图标 1.0↔1.12 缩放脉冲(1.5Hz)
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
      CRUMB_N: 2,               // 切出的小块里看得见的果冻不超过 2 个采样格(贴图宽的 1/36 见方):直接化粉
      MIN_HIT_K: 0.35           // 命中圆半径下限 = CHAR_SIZE × 0.35
    },
    PIECES: { MAX: 150, SMALL_D: 40, BAKE_MIN_D: 24, EXIT_Y: 780 },
    MAX_PARTICLES: 400,

    SCORE: {
      BASE: [10, 6, 4, 3, 2], FLOOR: 1, NEW_CHAR: 30, CRIT_MULT: 2.0,      // NEW_CHAR:本局首次切中,吃连击倍率和双倍星
      COMBO_ROOT_MAX: 3,        // 每个字符对连击数最多贡献 3 次(整字符第一刀 + 2 刀碎片);超出的刀只续连击计时
      COMBO_MULT: [[12, 2.5], [8, 2.0], [5, 1.5], [3, 1.2], [1, 1.0]],
      COMBO_SHOW: 3, COMBO_TIERS: [3, 5, 8, 12]
    },
    CRIT: { COOLDOWN: 1.5, MULTI_WINDOW: 0.2, MULTI_ROOTS: 3 },

    FIND: {
      COUNT: 10,                // 每局题数的默认值;实际按年龄档 AGE[..].FIND_COUNT(5 / 8 / 10)
      MAX_CHARS: 2, COMBO_WINDOW: 2.0, GAP: 1.5, WRONG_GAP: 1.0, DROPS_TO_BABY: 2,
      HINT_ROW: 3,              // 出题 3 秒后:目标所在的那一行柔和发亮
      HINT_BLINK: 6,            // 出题 6 秒后:目标键闪烁(2–3 岁档一出题就闪)
      ROW_ALPHA: 0.16,          // 行提示的亮度(缓慢呼吸 ±0.05,周期 2.4 秒)
      DIM_ALPHA: 0.4,           // 2–3 岁档:非题库键的透明度
      BONUS: 30, SELF_BONUS: 20 // 每题完成的内部得分;闪烁前自己找到的再加(找一找不显示分数)
    },
    /* 拼一拼:看 emoji 拼 3–4 个字母的短词(词表 KG.SPELL_WORDS);状态机和提示照搬找一找(逐级提示用 FIND.HINT_ROW / HINT_BLINK) */
    SPELL: {
      COUNT: 5,                 // 每局词数的默认值;实际按年龄档 AGE[..].SPELL_COUNT(3 / 5 / 5)
      MAX_CHARS: 2, COMBO_WINDOW: 2.0, WRONG_GAP: 1.0, DROPS_TO_BABY: 2,
      LETTER_GAP: 0.35,         // 一个字母进盘子后,隔这么久轮到下一个字母
      WORD_GAP: 1.3,            // 一个词结束到下一个词
      FLY: 0.45,                // 切开后那一半飞进盘子的时长(秒)
      JOIN: 0.8,                // 拼完:盘子里的字母弹一下、合成奖励果冻前的时长
      BONUS_SIZE: 190,          // 奖励果冻(大号 emoji)的尺寸
      BONUS_AIR: 4.6,           // 奖励果冻的滞空(秒)
      BONUS_POINTS: 30,         // 切开奖励果冻的加分(拼一拼不显示分数)
      LETTER_POINTS: 10, SELF_POINTS: 10,
      CONFETTI: 26,             // 切开奖励果冻撒的纸屑(减弱动效 10)
      PLATE: { W: 62, GAP: 12, Y: 128, EMOJI: 60, LETTER: 40 }   // 上方的 emoji 和一排盘子(lu)
    },
    /* 果冻长大:按图鉴里的累计切中次数分形态。1 点亮;3 睁眼微笑;10 戴小配饰;25 金边 */
    GROW: {
      STEPS: [1, 3, 10, 25],
      PICK_P: 0.2,              // 自动选字:范围内全部点亮后,这个概率改选"离下一形态最近"的字符
      GOLD: '#FFC531',          // 金边颜色
      ACC_K: 0.26               // 配饰大小 = 字符尺寸 × 0.26
    },
    /* 专属切开效果(整字符第一刀;字母保持原样) */
    SPECIAL: {
      DIGIT_STAR_R: [13, 17], DIGIT_STAR_V: [150, 260], DIGIT_LIFE: [0.7, 1.0],   // 数字 N:额外喷 N 颗大四角星
      ZERO_RING: { R: 70, DUR: 0.45 },                                            // 0:一个空心圈
      ARROW: { N: 16, SPREAD: 30, V: [200, 420] },                                 // 方向键:果汁朝箭头方向 ±30°
      SPACE: { N: 20, SPREAD: 7, V: [220, 520] },                                  // 空格:沿水平向两边喷一条宽带
      ENTER: { R: 80, DIP: 26, DUR: 0.6, FLAT: 0.32 }                              // 回车:一圈扁波纹先下沉再弹起
    },
    /* 闪亮果冻:手动和自动抛出都有小概率(找一找、拼一拼不出) */
    SHINY: {
      P: 0.04,
      ORBIT_N: 4, ORBIT_R: 0.62, ORBIT_PERIOD: 2.4, STAR_R: 11,    // 4 颗小四角星绕字公转(半径 = 尺寸 × 0.62;2.4 秒一圈)
      DUST_EVERY: 0.12,         // 每隔这么久掉一粒星尘
      JUICE_K: 1.5,             // 切开时果汁 ×1.5
      GOLD_STARS: 12,           // 12 颗金星
      BONUS: 20,                // 加分(吃双倍星)
      COLOR: '#FFD166'
    },
    /* 家长区"学习情况":键盘热力图的 4 档颜色(从浅到深) */
    HEAT: {
      COLORS: ['#3A4080', '#6C8FD8', '#63C7B2', '#FFD166'],
      COUNT_STEPS: [1, 3, 10]          // "切中次数"视图的分档:0 次 / 1–2 次 / 3–9 次 / 10 次以上
    },
    IDLE: { FIRST: 10, REPEAT: 20, MAX: 3, BLINK: 3 },
    REST: { SECONDS: 20, AWAY_RESET: 300 },
    WORD: {
      STAY: 1.5, MAX: 2,
      STAY_SLOW: 2.5,           // 宝宝/简单档(含找一找)联想词气泡停留 2.5 秒
      SAY_GAP: 4,               // 第一刀读“A, Apple”:全局最小间隔(秒)
      SAY_MAX_CHARS: 1          // 场上剩余整字符不超过 1 个才读
    },
    /* 趣味性第一期:切中反馈 */
    JUICE: {
      CUT_FLASH: 0.25,          // 整字符第一刀:对应键位点亮(秒)
      SWEEP: 0.6,               // 连击到 SWEEP_COMBOS 或暴击:键盘扫光时长(秒)
      SWEEP_COMBOS: [5, 8, 12],
      SWEEP_GAP: 1.0,           // 两次扫光的最小间隔(秒)
      CLEAN: { BONUS: 5, STARS: 10, STARS_REDUCED: 4, STAR_R: [10, 13], STAR_V: [130, 170], STAR_LIFE: 0.7, CHAR_SIZE: 44, RISE: 70, DUR: 0.9 },   // “吃干净了”
      GOAL: { NEAR: 3, BEST_RATIO: 0.8, MAX_CAPS: 3 }             // 结算页“下一个小目标”
    },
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
