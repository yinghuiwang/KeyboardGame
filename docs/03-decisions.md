# 裁决与开发契约

本文件解决 `01-requirements.md`(规则、数值)与 `02-ui-ux.md`(外观、声音)之间的分歧,并规定模块划分。优先级:本文件 > 01(规则数值)/ 02(外观声音)> 00 基线。

## 一、分歧裁决

1. **游戏名**:《字母果冻星》,副标题"键盘切切乐"。名字集中放在一个常量里,便于日后改。
2. **主题**:采用 02 的"果冻星球的夜空"深色主题。
3. **炸弹**:外观和名字按 02 的"嘭嘭球",规则按 01。
4. **键盘顶边**:`KB_TOP = 470`(按 02)。01 第 3 节的竖直初速度是按 520 算的,不要直接抄:保留 01 给出的各难度**最高点高度范围**和重力,按 `vy = sqrt(2 × g × (发射点y − 最高点y))` 重新计算初速度。算完核对宝宝模式总滞空不少于 5 秒。
5. **整字旋转**:未切的整字不做整圈旋转,只左右摇摆,最大 ±15°,保证字母始终可辨认。切开后的碎片可自由旋转。
6. **暂停面板**:"重新开始""回主菜单"用长按 1.2 秒(按 02);"继续"单击。暂停面板含音乐开关。
7. **背景音乐**:默认开,音量 30(按 02)。
8. **家长入口**:只用长按,不加额外验证。
9. **F1–F12**:虚拟键盘不画这些键,发射点为主键区顶边的 12 个等分点(按 02)。
10. **存档**:在 01 的存档结构上补 `music`、`musicVolume`、`reduceMotion` 三个字段。
11. **从键位抛出**:字符从虚拟键盘上对应键的中心抛出。
12. 01 第 8 节其余待决问题一律按其"推荐"实现。

## 二、文件结构

零依赖、无构建、`file://` 下双击 `index.html` 可运行。不用 ES module,全部普通 `<script>`,共用全局命名空间 `window.KG`。

```
index.html
css/style.css          (如需要)
js/data.js             开发 A
js/audio.js            开发 A
js/…                   开发 B 自行划分(配置数值、引擎、渲染、界面、存档、主循环)
```

`index.html` 中 `js/data.js`、`js/audio.js` 必须先于 B 的脚本加载。两位开发并行工作,互不修改对方的文件;B 按下面的契约对着接口写,不等 A 的文件落盘。

## 三、开发 A 的接口契约

### js/data.js(纯数据,无逻辑,无副作用)

```js
KG.KEYBOARD = { left, top, width, height };   // 虚拟键盘整体矩形,舞台坐标(1280×720),top 为 470

KG.KEYS = {                                   // 以 event.code 为键,覆盖 01 第 2 节按键表的全部键
  KeyA: {
    code: 'KeyA',
    kind: 'letter',        // 'letter' | 'digit' | 'symbol' | 'control' | 'modifier' | 'function' | 'arrow'
    label: 'A',            // 虚拟键盘键帽上的文字
    throws: true,          // 是否抛出字符
    char: 'A',             // 抛出时显示的字符;不抛出为 null
    zh: 'A', en: 'A',      // 朗读文本
    shiftChar: null,       // 按住 Shift 时抛出的字符;没有为 null
    shiftZh: null, shiftEn: null,
    rect: { x, y, w, h },  // 虚拟键盘上该键的矩形,舞台坐标;虚拟键盘上没有的键(F1–F12)为 null
    launch: { x, y },      // 发射点,舞台坐标;所有键都有
    colorIndex: 0,         // KG.PALETTE 的下标,按 02 的映射规则
    special: null          // 01 规定的特殊行为标记,如 'pause'(Esc)、'shiftTap'(Shift);无则 null
  },
  …
};

KG.PALETTE = ['#…', … ];                      // 02 的 12 个字符色
KG.THEME = { … };                             // 02 色彩系统里的全部具名色值,键名自定并在文件头注释列出
KG.FONTS = { latin: '…', cjk: '…' };          // 02 的字体栈(CSS font-family 字符串)
KG.WORDS = { A: { emoji: '🍎', en: 'Apple', zh: '苹果' }, … , '0': { … } };   // 01 第 6 节
KG.COLLECTION = [ { id, title, items: ['A', 'B', …] }, … ];                    // 02 图鉴的四组共 77 项
KG.charInfo = { 'A': { code: 'KeyA', shift: false, zh, en, colorIndex }, '!': { code: 'Digit1', shift: true, … }, … };  // 由字符反查
```

难度、计分等玩法数值**不**在 data.js 里,由开发 B 放在自己的配置文件中。

### js/audio.js

所有方法在 Web Audio 或 speechSynthesis 不可用时都必须静默降级,绝不抛异常。

```js
KG.audio = {
  init(),                       // 幂等;在首次用户手势里调用,创建或恢复 AudioContext
  sfx(name, opts),              // 播放音效;未知 name 静默忽略
                                // name: 'launch' 'slice' 'combo' 'crit' 'miss' 'bomb' 'heartLoss' 'powder'
                                //       'finish' 'button' 'collect' 'wrong' 'correct' 'star' 'countdown' 'longpress'
                                // opts: { level: 1–15(combo 的级数), pan: -1–1, size: 0–1(碎片相对大小,越小音越高) }
                                // 02 第 7 节若还有别的事件,加进去并在文件头注释列出全部 name
  speak(text, opts),            // opts: { lang: 'zh' | 'en', interrupt: boolean };排队与丢弃策略按 01 第 5 节;返回是否已受理
  cancelSpeech(),
  speechAvailable,              // boolean
  music: { start(), stop() },   // 02 的八音盒循环;朗读时自动压低
  setMaster(v),                 // 0–100
  setMusicVolume(v),            // 0–100
  setMuted(bool),
  setMusicEnabled(bool),
  setVoiceEnabled(bool),
  suspend(), resume()           // 暂停、失焦时用
};
```

## 四、测试支持(开发 B 实现)

- `?debug=1`:按 01 验收清单的要求显示帧率、物体数、刀速等。
- 始终暴露 `KG.test`,供自动化测试用:
  - `KG.test.state()` 返回快照:`{ screen, mode, score, hearts, combo, objects: [{ id, type: 'char' | 'fragment' | 'bomb', char, x, y, r }], fragments, particles, fps }`,坐标为**页面像素坐标**(可直接用于模拟鼠标)。
  - `KG.test.start(mode)` 直接开始一局,`mode` 为 `'baby' | 'easy' | 'normal' | 'hard' | 'find'`。
