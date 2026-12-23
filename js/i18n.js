/* i18n.js —— 界面双语(English / 简体中文)。全部用户可见的文案集中在这里,其他文件只用 KG.t(key, params) 取词。
 * 语言跟随存档里的 settings.lang('en' | 'zh'),同一个设置同时管界面和朗读;存档还没读到时按英文。
 * 用户没明确选过语言时,settings.lang 由 store.js 按浏览器语言判定(zh* → 中文,en* → 英文,其余英文)。
 * 占位符写作 {name},如 KG.t('hud.newMany', { n: 7 })。缺词时回落到英文,debug 模式下 console.warn。
 * 约定:中文文案用全角标点,英文用半角。朗读用的句子(say.*)必须在 voice-data.js 里有对应片段。 */
(function () {
  'use strict';
  var KG = window.KG = window.KG || {};

  var EN = {
    'name': 'Jelly Letters',
    'subtitle': 'Keyboard Slice Fun',
    'doc.title': 'Jelly Letters · Keyboard Slice Fun',

    // 启动页、主菜单
    'boot.hint': 'Click, or press any key to start',
    'pw.slow': 'Slow Motion', 'pw.big': 'Big Jellies', 'pw.double': 'Double Stars', 'pw.shield': 'Shield',
    'pw.heart': 'Extra Heart', 'pw.rain': 'Jelly Rain', 'pw.fireworks': 'Fireworks',
    'result.power': 'Power-ups ×{n}',
    'goal.group': 'Find {caps} to light up all the {group}!',
    'goal.best': 'Only {n} points from your best!', 'goal.bestOne': 'Only {n} point from your best!',
    'goal.bestStars': 'Only {n} stars from your best!', 'goal.bestStar': 'Only {n} star from your best!',
    'goal.try': 'Next time, try to find {caps}',
    'mode.spell': 'Spell', 'age.spell': 'Ages 4–7',
    'card.spell.1': 'Look and spell', 'card.spell.2': 'Short words',
    'ready.spell': 'Look, listen, and spell it',
    'result.spellSeen': 'Words you spelled today',
    'hud.grow': 'Grew up!', 'hud.growMany': 'Grew up! ×{n}', 'result.grow': 'Grew up!',
    'codex.form.1': 'Baby jelly', 'codex.form.2': 'Smiley jelly', 'codex.form.3': 'Dressed-up jelly', 'codex.form.4': 'Golden jelly',
    'codex.grow': '{n} more slices to grow', 'codex.grow.one': '1 more slice to grow', 'codex.grown': 'All grown up!',
    'set.stats': 'Progress', 'stats.title': 'Learning progress',
    'stats.fam': 'Find It familiarity', 'stats.count': 'Times sliced',
    'stats.fam.0': 'Not yet', 'stats.fam.1': 'Seen', 'stats.fam.2': 'Familiar', 'stats.fam.3': 'Knows it well',
    'stats.times': '{a} times',
    'stats.recent': 'Recently missed in Find It', 'stats.recentNone': 'None yet',
    'stats.sum': '{lit} / {total} jellies found · {m} keys known well',
    'stats.note': 'Saved only on this device. Nothing is uploaded.',
    'set.power': 'Power-ups', 'set.power.tx': 'Gift bubbles drop on combos',
    'boot.hint@touch': 'Tap to start',
    'rotate.msg': 'Please turn your device sideways',
    'ready.keys@touch': 'Tap a key below',
    'menu.fsTip@touch': 'Tap for full screen',
    'menu.soundTip@touch': 'Tap to turn on sound',
    'menu.parentTip@touch': 'Tip for parents: play together, side by side',
    'hold.tip@touch': 'Touch and hold',
    'hold.parent@touch': 'Parents: touch and hold',
    'pause.note@touch': 'Touch and hold a button to leave',
    'codex.shift@touch': 'Tap ⇧, then tap this key',
    'codex.shiftPage': 'On the #+= page',
    'menu.codex': 'Jelly Book',
    'menu.parent': 'Parents',
    'menu.parentTip': 'Tip for parents: go full screen and play together',
    'menu.last': 'Last',
    'menu.fsTip': 'Click for full screen',
    'menu.soundTip': 'Click to turn on sound',
    'menu.langSwitch': '中文',                 // 按钮上写"另一种语言"自己的名字
    'mode.baby': 'Baby', 'mode.easy': 'Easy', 'mode.normal': 'Normal', 'mode.hard': 'Hard', 'mode.find': 'Find It', 'mode.auto': 'Auto',
    'age.baby': 'Ages 2–3', 'age.easy': 'Ages 4–5', 'age.normal': 'Ages 5–6', 'age.hard': 'Ages 6–7', 'age.find': 'Ages 3–7', 'age.auto': 'Ages 2–7',
    'card.baby.1': 'No hearts', 'card.baby.2': 'No Boomballs',
    'card.find.2': 'Listen and find',
    'card.auto.1': 'Just slice!', 'card.auto.2': 'Faster and faster',
    'auto.speedup': 'Speed up!', 'auto.lv': 'Lv.{n}', 'auto.sprint': 'Final sprint!',

    // 准备页
    'ready.keys': 'Press any key on the keyboard',
    'ready.find': 'Listen and find it',
    'ready.auto': 'Look, listen, and slice!',
    'ready.resume': 'Ready…',

    // HUD、画布文字
    'hud.find': 'Find it',
    'hud.new': 'New!',
    'hud.newMany': 'New! ×{n}',
    'fx.combo': 'Combo',
    'fx.crit': 'Super!',
    'fx.critScore': 'Score ×2',
    'fx.puff': 'Poof!',
    'idle.try': 'Try pressing a key',
    'find.thisIs': 'This is {x}',

    // 朗读(英文整句都有对应片段)
    'say.press': 'Press {x}',
    'say.thisIs': 'This is {x}',
    'say.again': 'Press it again',
    'say.try': 'Try pressing a key',
    'say.speedup': 'Speed up', 'say.sprint': 'Final sprint',
    'say.rest': 'Rest your eyes. Look far away.',

    // 暂停
    'pause.title': 'Take a break',
    'pause.small': 'Make the window bigger to play',
    'pause.resume': 'Keep playing',
    'pause.restart': 'Restart',
    'pause.home': 'Home',
    'pause.note': 'Press and hold a button to leave',
    'hold.tip': 'Press and hold',
    'hold.parent': 'Parents: press and hold',

    // 结算
    'result.done': 'All done!',
    'result.over': 'Nice round!',
    'result.record': 'New record',
    'result.slicedPre': 'Sliced ', 'result.slicedPost': ' jellies', 'result.slicedPost.one': ' jelly',
    'result.seen': 'You met these', 'result.findSeen': 'Friends you found today',
    'evt.rainbow': 'Rainbow Time', 'evt.count': 'Count to Five',
    'evt.rainbow.done': '{n} rainbow keys!', 'evt.rainbow.one': '{n} rainbow key!', 'evt.count.done': 'One, two, three, four, five!', 'evt.count.part': 'Counted to {n}!',
    'say.evt.rainbow': 'Rainbow time', 'say.evt.count': 'Count to five', 'say.praise': 'Great job',
    'result.maxCombo': 'Best combo',
    'result.topLevel': 'Top speed',
    'result.sliced': 'Sliced',
    'result.missed': 'Got away',
    'result.unit': '',
    'result.new': 'New!',
    'result.again': 'Play again',
    'result.home': 'Home',

    // 图鉴
    'codex.title': 'Jelly Book',
    'codex.lit': 'Found',
    'codex.newMark': '!',
    'group.letters': 'Letters', 'group.digits': 'Numbers', 'group.symbols': 'Symbols', 'group.functions': 'Keys',
    'codex.shift': 'Hold ⇧ and press this key',
    'codex.count': 'Sliced {n} times',
    'codex.count.one': 'Sliced 1 time',
    'codex.none': 'Not sliced yet.<br>Go find its key!',

    // 家长设置
    'set.title': 'For Parents',
    'set.volume': 'Volume', 'set.mute': 'Mute',
    'set.music': 'Music',
    'set.speech': 'Voice',
    'set.lang': '语言 / Language', 'set.lang.en': 'English', 'set.lang.zh': '中文',
    'set.findPool': 'Find It keys',
    'set.findPool.letters': 'Letters', 'set.findPool.digits': 'Numbers', 'set.findPool.alnum': 'Both', 'set.findPool.all': 'All keys',
    'set.age': 'Child\'s age', 'set.age.23': '2–3', 'set.age.45': '4–5', 'set.age.67': '6–7', 'set.age.auto': 'Guessed from the last mode',
    'set.reduce': 'Less motion',
    'set.reduce.auto': 'Auto', 'set.reduce.on': 'On', 'set.reduce.off': 'Off',
    'set.rest': 'Break reminder',
    'set.rest.10': '10 min', 'set.rest.15': '15 min', 'set.rest.20': '20 min', 'set.rest.0': 'Off',
    'set.kb': 'Keyboard',
    'set.kb.auto': 'Auto', 'set.kb.mac': 'Mac', 'set.kb.win': 'Windows',
    'set.clear': 'Clear book & records',
    'set.clearBtn': 'Hold 2 s to clear',
    'set.cleared': 'Cleared ✓',
    'set.noSpeech': "This computer can't read aloud",
    'set.noZh': 'No Chinese voice on this computer',
    'set.noEn': 'No English voice on this computer',

    // 休息提醒
    'rest.msg': 'Rest your eyes. Look far away.',
    'rest.skip': 'Parent skip',

    // 功能键果冻下方的小字
    'sub.Space': 'Space', 'sub.Enter': 'Enter', 'sub.Backspace': 'Backspace', 'sub.Tab': 'Tab',
    'sub.ArrowUp': 'Up', 'sub.ArrowDown': 'Down', 'sub.ArrowLeft': 'Left', 'sub.ArrowRight': 'Right', 'sub.Shift': 'Shift'
  };

  var ZH = {
    'name': '字母果冻星',
    'subtitle': '键盘切切乐',
    'doc.title': '字母果冻星 · 键盘切切乐',

    'boot.hint': '点一下，或者按任意键开始',
    'pw.slow': '慢慢来', 'pw.big': '变大大', 'pw.double': '双倍星', 'pw.shield': '保护罩',
    'pw.heart': '加一颗心', 'pw.rain': '果冻雨', 'pw.fireworks': '烟花',
    'result.power': '获得道具 ×{n}',
    'goal.group': '再找到 {caps} 就点亮「{group}」组啦',
    'goal.best': '离最高纪录只差 {n} 分', 'goal.bestOne': '离最高纪录只差 {n} 分',
    'goal.bestStars': '离最高纪录只差 {n} 颗星', 'goal.bestStar': '离最高纪录只差 {n} 颗星',
    'goal.try': '下一局试试找到 {caps}',
    'mode.spell': '拼一拼', 'age.spell': '4–7 岁',
    'card.spell.1': '看图拼单词', 'card.spell.2': '3–4 个字母',
    'ready.spell': '看一看，听一听，拼出来',
    'result.spellSeen': '今天拼出了这些词',
    'hud.grow': '长大了', 'hud.growMany': '长大了 ×{n}', 'result.grow': '长大了',
    'codex.form.1': '小果冻', 'codex.form.2': '笑脸果冻', 'codex.form.3': '打扮果冻', 'codex.form.4': '金边果冻',
    'codex.grow': '再切 {n} 次就长大', 'codex.grow.one': '再切 1 次就长大', 'codex.grown': '已经长到最大啦',
    'set.stats': '学习情况', 'stats.title': '学习情况',
    'stats.fam': '找一找熟悉度', 'stats.count': '切中次数',
    'stats.fam.0': '还没练', 'stats.fam.1': '见过', 'stats.fam.2': '熟悉', 'stats.fam.3': '很熟',
    'stats.times': '{a} 次',
    'stats.recent': '找一找里最近答错的键', 'stats.recentNone': '还没有',
    'stats.sum': '已点亮 {lit} / {total} · 很熟的键 {m} 个',
    'stats.note': '数据只保存在这台设备上，不会上传。',
    'set.power': '道具', 'set.power.tx': '连击时会掉落礼物泡泡',
    'boot.hint@touch': '点一下开始',
    'rotate.msg': '请把设备横过来',
    'ready.keys@touch': '点下面的键',
    'menu.parentTip@touch': '家长提示：请在旁陪伴',
    'codex.shift@touch': '先点 ⇧ 再点这个键',
    'codex.shiftPage': '在 #+= 那一页',
    'menu.codex': '果冻图鉴',
    'menu.parent': '家长',
    'menu.parentTip': '家长提示：建议全屏，并在旁陪伴',
    'menu.last': '上次',
    'menu.fsTip': '点这里变大屏',
    'menu.soundTip': '点一下打开声音',
    'menu.langSwitch': 'English',
    'mode.baby': '宝宝', 'mode.easy': '简单', 'mode.normal': '普通', 'mode.hard': '挑战', 'mode.find': '找一找', 'mode.auto': '自动抛',
    'age.baby': '2–3 岁', 'age.easy': '4–5 岁', 'age.normal': '5–6 岁', 'age.hard': '6–7 岁', 'age.find': '3–7 岁', 'age.auto': '2–7 岁',
    'card.baby.1': '没有爱心', 'card.baby.2': '没有刺球',
    'card.find.2': '听到就去找',
    'card.auto.1': '只管切', 'card.auto.2': '越切越快',
    'auto.speedup': '加速啦！', 'auto.lv': 'Lv.{n}', 'auto.sprint': '最后冲刺！',

    'ready.keys': '按键盘上任意一个键',
    'ready.find': '听一听，找到它',
    'ready.auto': '看一看，听一听，切开它',
    'ready.resume': '准备…',

    'hud.find': '找一找',
    'hud.new': '新发现',
    'hud.newMany': '新发现 ×{n}',
    'fx.combo': '连击',
    'fx.crit': '暴击！',
    'fx.critScore': '得分 ×2',
    'fx.puff': '噗！',
    'idle.try': '按一个键试试',
    'find.thisIs': '这是 {x}',

    // 中文朗读:say.press / say.thisIs 是前半句,后面接字符名分两段读
    'say.press': '请按',
    'say.thisIs': '这是',
    'say.again': '再按一次',
    'say.try': '按一个键试试',
    'say.speedup': '加速啦', 'say.sprint': '最后冲刺',
    'say.rest': '眼睛休息一下，看看远处',

    'pause.title': '休息一下',
    'pause.small': '把窗口拉大一点再玩',
    'pause.resume': '继续玩',
    'pause.restart': '重新开始',
    'pause.home': '回主菜单',
    'pause.note': '按住不放才会离开',
    'hold.tip': '按住不放哦',
    'hold.parent': '家长请按住不放',

    'result.done': '完成啦！',
    'result.over': '这一局结束啦',
    'result.record': '新纪录',
    'result.slicedPre': '切开了 ', 'result.slicedPost': ' 个', 'result.slicedPost.one': ' 个',
    'result.seen': '认识了这些', 'result.findSeen': '今天找到了这些朋友',
    'evt.rainbow': '彩虹时刻', 'evt.count': '数到五',
    'evt.rainbow.done': '按中 {n} 个彩虹键！', 'evt.rainbow.one': '按中 {n} 个彩虹键！', 'evt.count.done': '一、二、三、四、五！', 'evt.count.part': '数到 {n} 啦！',
    'say.evt.rainbow': '彩虹时刻', 'say.evt.count': '数到五', 'say.praise': '太棒啦',
    'result.maxCombo': '最大连击',
    'result.topLevel': '最高速度',
    'result.sliced': '切开了',
    'result.missed': '溜走了',
    'result.unit': ' 个',
    'result.new': '新发现',
    'result.again': '再来一局',
    'result.home': '回主菜单',

    'codex.title': '果冻图鉴',
    'codex.lit': '已点亮',
    'codex.newMark': '新',
    'group.letters': '字母', 'group.digits': '数字', 'group.symbols': '符号', 'group.functions': '功能键',
    'codex.shift': '按住 ⇧ 再按这个键',
    'codex.count': '切开过 {n} 次',
    'codex.count.one': '切开过 1 次',
    'codex.none': '还没切到，<br>去键盘上找找它',

    'set.title': '家长设置',
    'set.volume': '主音量', 'set.mute': '静音',
    'set.music': '背景音乐',
    'set.speech': '朗读',
    'set.lang': '语言 / Language', 'set.lang.en': 'English', 'set.lang.zh': '中文',
    'set.findPool': '找一找范围',
    'set.findPool.letters': '字母', 'set.findPool.digits': '数字', 'set.findPool.alnum': '字母和数字', 'set.findPool.all': '全部',
    'set.age': '孩子年龄', 'set.age.23': '2–3 岁', 'set.age.45': '4–5 岁', 'set.age.67': '6–7 岁', 'set.age.auto': '按上次玩的模式估的',
    'set.reduce': '减弱动效',
    'set.reduce.auto': '跟随系统', 'set.reduce.on': '开', 'set.reduce.off': '关',
    'set.rest': '休息提醒',
    'set.rest.10': '10 分钟', 'set.rest.15': '15 分钟', 'set.rest.20': '20 分钟', 'set.rest.0': '关',
    'set.kb': '键盘样式',
    'set.kb.auto': '自动', 'set.kb.mac': 'Mac', 'set.kb.win': 'Windows',
    'set.clear': '清空图鉴和记录',
    'set.clearBtn': '按住 2 秒清空',
    'set.cleared': '已清空 ✓',
    'set.noSpeech': '这台电脑不支持朗读',
    'set.noZh': '这台电脑没有中文语音',
    'set.noEn': '这台电脑没有英文语音',

    'rest.msg': '眼睛休息一下，看看远处',
    'rest.skip': '家长跳过',

    'sub.Space': '空格', 'sub.Enter': '回车', 'sub.Backspace': '退格', 'sub.Tab': 'Tab',
    'sub.ArrowUp': '上', 'sub.ArrowDown': '下', 'sub.ArrowLeft': '左', 'sub.ArrowRight': '右', 'sub.Shift': 'Shift'
  };

  var STR = { en: EN, zh: ZH }, warned = {};

  function lang() {
    try { return KG.store.data.settings.lang === 'zh' ? 'zh' : 'en'; } catch (e) { return 'en'; }
  }
  function t(key, params) {
    var L = lang(), s, touch = !!(KG.input && KG.input.mode === 'touch');
    if (touch) s = STR[L][key + '@touch'];                // 触屏说法:最近一次输入是手指时优先用
    if (s === undefined) s = STR[L][key];
    if (s === undefined) {
      s = (touch && EN[key + '@touch']) || EN[key];
      if (KG.debug && !warned[L + ':' + key]) {
        warned[L + ':' + key] = 1;
        try { console.warn('[i18n] missing "' + key + '" for ' + L); } catch (e) { /* ignore */ }
      }
      if (s === undefined) s = key;
    }
    if (params) s = s.replace(/\{(\w+)\}/g, function (m, k) { return params[k] === undefined ? m : String(params[k]); });
    return s;
  }

  KG.i18n = {
    STR: STR, lang: lang, t: t,
    en: function () { return lang() === 'en'; },
    has: function (key) { return STR[lang()][key] !== undefined || EN[key] !== undefined; },
    htmlLang: function () { return lang() === 'zh' ? 'zh-CN' : 'en'; }
  };
  KG.t = t;
})();
