// PWA:注册 service worker(装到主屏幕后可离线运行),并在移动设备的浏览器里给出"安装到主屏幕"的引导。
// 只在 http(s) 下生效;file:// 双击打开和单文件构建不受影响(构建时会去掉本文件)。
// 本文件自带样式和中英文文案,不依赖游戏的其他模块,只读取 <html lang> 和 KG.test.state().screen。
(function () {
  'use strict';

  if (location.protocol === 'file:') return;
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  // 网址带 ?install 时强制弹出引导(即使之前点过"不再提示"),方便家长随时查看。
  var force = /[?&]install\b/.test(location.search);

  if (secure && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 注册失败不影响游戏 */ });
    });
  }

  // ---------- 环境判断 ----------
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // iPadOS 会伪装成 Mac
  var isAndroid = /Android/i.test(ua);
  var inApp = /MicroMessenger|QQ\/|Weibo|DingTalk|Lark|AlipayClient|FBAN|FBAV|Instagram|Line\//i.test(ua);          // 微信等应用内浏览器装不了
  var iosSafari = isIOS && !inApp && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);

  function standalone() {
    return navigator.standalone === true ||
      (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches));
  }

  if (!(isIOS || isAndroid) || standalone()) return;

  // Android Chrome 满足条件时会派发这个事件,留着它就能用一个按钮直接弹出安装框。
  var deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (panel) render();
  });
  window.addEventListener('appinstalled', function () { deferredPrompt = null; close(); hideChip(true); });

  // ---------- 文案 ----------
  var TEXT = {
    en: {
      chip: 'Install app',
      title: 'Add Jelly Letters to your Home Screen',
      lead: 'It opens full screen like an app and works without internet.',
      iosSteps: [
        'Tap the Share button {share} in Safari’s toolbar.',
        'Scroll down and tap “Add to Home Screen” {plus}.',
        'Tap “Add”, then open Jelly Letters from your Home Screen.'
      ],
      iosOther: 'On iPhone and iPad, installing works best in Safari. Open this page in Safari, then come back to this guide.',
      androidSteps: [
        'Tap the menu button {menu} at the top right of your browser.',
        'Tap “Install app” or “Add to Home screen”.',
        'Confirm, then open Jelly Letters from your Home screen.'
      ],
      androidOneTap: 'Your browser can install it in one tap:',
      install: 'Install now',
      inApp: 'This in-app browser cannot install apps. Tap the {menu} menu and choose “Open in browser”, then come back to this guide.',
      tip: 'Tip: turn your device sideways to play.',
      ok: 'Got it',
      never: 'Don’t show again',
      insecure: 'This address is not https, so the app cannot be installed or played offline from here. Open the https address instead.'
    },
    zh: {
      chip: '安装到主屏幕',
      title: '把《字母果冻星》装到主屏幕',
      lead: '装好后像 App 一样全屏打开，没有网络也能玩。',
      iosSteps: [
        '点 Safari 工具栏上的“分享”按钮 {share}。',
        '向下滑动，点“添加到主屏幕” {plus}。',
        '点右上角“添加”，然后从主屏幕打开《字母果冻星》。'
      ],
      iosOther: '在 iPhone 和 iPad 上，请用 Safari 安装。先在 Safari 里打开这个网页，再回到这个引导。',
      androidSteps: [
        '点浏览器右上角的菜单按钮 {menu}。',
        '点“安装应用”或“添加到主屏幕”。',
        '确认后，从主屏幕打开《字母果冻星》。'
      ],
      androidOneTap: '你的浏览器可以一键安装：',
      install: '立即安装',
      inApp: '当前是应用内置的浏览器，无法安装。请点 {menu} 菜单，选择“在浏览器中打开”，再回到这个引导。',
      tip: '提示：把设备横过来玩。',
      ok: '知道了',
      never: '不再提示',
      insecure: '当前网址不是 https，无法安装，也不能离线使用。请改用 https 地址打开。'
    }
  };
  function lang() { return /^zh/i.test(document.documentElement.lang || '') ? 'zh' : 'en'; }

  var ICON = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>'
  };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function fill(s) {
    return esc(s).replace(/\{(share|plus|menu)\}/g, function (_, k) { return '<span class="pwa-ico">' + ICON[k] + '</span>'; });
  }

  // ---------- 存储(与游戏存档分开) ----------
  var KEY = 'kbslice.pwaGuide';   // 'seen':已自动弹过一次;'never':不再提示
  function getFlag() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function setFlag(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* 忽略 */ } }

  // ---------- 样式 ----------
  var css =
    '#pwa-chip{position:fixed;left:calc(10px + env(safe-area-inset-left));bottom:calc(10px + env(safe-area-inset-bottom));z-index:9000;display:none;' +
      'align-items:center;gap:6px;height:40px;padding:0 14px;border:0;border-radius:20px;background:#FFF8EC;color:#2B2D5C;' +
      'font:700 15px/1 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 3px 0 rgba(0,0,0,.25);touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '#pwa-chip.on{display:inline-flex}' +
    '#pwa-chip.mini{width:40px;padding:0;justify-content:center;font-size:18px}' +
    '#pwa-guide{position:fixed;inset:0;z-index:9001;display:none;align-items:center;justify-content:center;background:rgba(15,17,48,.72);' +
      'padding:calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));' +
      'box-sizing:border-box;touch-action:pan-y;-webkit-user-select:none;user-select:none}' +
    '#pwa-guide.on{display:flex}' +
    '#pwa-guide .pwa-card{box-sizing:border-box;width:100%;max-width:760px;max-height:100%;overflow:auto;-webkit-overflow-scrolling:touch;background:#FFF8EC;color:#2B2D5C;border-radius:22px;padding:18px 20px 16px;' +
      'font:400 15px/1.45 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 8px 0 rgba(0,0,0,.25)}' +
    '#pwa-guide h2{margin:0 0 4px;font-size:20px;line-height:1.25}' +
    '#pwa-guide .pwa-lead{margin:0 0 12px;color:#5A5E8C}' +
    '#pwa-guide ol{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:8px;counter-reset:s}' +
    '#pwa-guide li{counter-increment:s;display:flex;gap:10px;align-items:flex-start;background:#F1E9FF;border-radius:14px;padding:10px 12px;flex:1}' +
    '#pwa-guide li::before{content:counter(s);flex:none;width:26px;height:26px;border-radius:13px;background:#5560E0;color:#fff;font-weight:700;text-align:center;line-height:26px}' +
    '#pwa-guide .pwa-note{margin:0 0 12px;background:#F1E9FF;border-radius:14px;padding:10px 12px}' +
    '#pwa-guide .pwa-ico{display:inline-block;width:22px;height:22px;vertical-align:-5px;color:#3B82F6}' +
    '#pwa-guide .pwa-ico svg{width:100%;height:100%;display:block}' +
    '#pwa-guide .pwa-tip{margin:0 0 12px;color:#5A5E8C;font-size:13px}' +
    '#pwa-guide .pwa-row{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}' +
    '#pwa-guide button{height:44px;padding:0 20px;border:0;border-radius:22px;font:700 16px/1 inherit;font-family:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '#pwa-guide .pwa-ok{background:#5560E0;color:#fff;box-shadow:0 3px 0 #3A43B0}' +
    '#pwa-guide .pwa-never{background:transparent;color:#5A5E8C}' +
    '#pwa-guide .pwa-install{background:#2FC9A0;color:#fff;box-shadow:0 3px 0 #1E9E7C;margin:0 0 12px}' +
    '@media (orientation:landscape) and (min-width:560px){#pwa-guide ol{flex-direction:row}#pwa-guide li{flex-direction:column;gap:6px}}';

  var chip = null, panel = null, chipOff = false;

  function build() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    chip = document.createElement('button');
    chip.id = 'pwa-chip';
    chip.type = 'button';
    document.body.appendChild(chip);
    tap(chip, open);

    panel = document.createElement('div');
    panel.id = 'pwa-guide';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    document.body.appendChild(panel);

    // 引导层打开时,触摸和指针事件不要传给游戏(否则会在后面开局、切果冻)。
    ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'contextmenu'].forEach(function (t) {
      panel.addEventListener(t, function (e) { e.stopPropagation(); });
      chip.addEventListener(t, function (e) { e.stopPropagation(); });
    });
  }

  // 游戏可能在 document 上对触摸事件 preventDefault,那样 click 不会触发;所以同时听 pointerup。
  function tap(el, fn) {
    var last = 0;
    function go(e) {
      var now = Date.now();
      if (now - last < 400) return;
      last = now;
      e.preventDefault();
      fn();
    }
    el.addEventListener('pointerup', go);
    el.addEventListener('click', go);
  }

  function render() {
    var T = TEXT[lang()];
    var h = '<div class="pwa-card"><h2>' + esc(T.title) + '</h2><p class="pwa-lead">' + esc(T.lead) + '</p>';
    if (inApp) {
      h += '<p class="pwa-note">' + fill(T.inApp) + '</p>';
    } else if (isIOS) {
      if (iosSafari) h += steps(T.iosSteps);
      else h += '<p class="pwa-note">' + esc(T.iosOther) + '</p>' + steps(T.iosSteps);
    } else {
      if (!secure) h += '<p class="pwa-note">' + esc(T.insecure) + '</p>';
      if (deferredPrompt) h += '<p class="pwa-lead">' + esc(T.androidOneTap) + '</p><button type="button" class="pwa-install">' + esc(T.install) + '</button>';
      h += steps(T.androidSteps);
    }
    h += '<p class="pwa-tip">' + esc(T.tip) + '</p>' +
      '<div class="pwa-row"><button type="button" class="pwa-never">' + esc(T.never) + '</button><button type="button" class="pwa-ok">' + esc(T.ok) + '</button></div></div>';
    panel.innerHTML = h;
    tap(panel.querySelector('.pwa-ok'), close);
    tap(panel.querySelector('.pwa-never'), function () { setFlag('never'); close(); hideChip(true); });
    var ins = panel.querySelector('.pwa-install');
    if (ins) tap(ins, function () {
      var p = deferredPrompt;
      if (!p) return;
      deferredPrompt = null;
      p.prompt();
      if (p.userChoice && p.userChoice.then) p.userChoice.then(function () { close(); }, function () { close(); });
    });
    chip.textContent = '📲 ' + T.chip;
  }
  function steps(list) {
    return '<ol>' + list.map(function (s) { return '<li><span>' + fill(s) + '</span></li>'; }).join('') + '</ol>';
  }

  function open() { render(); panel.classList.add('on'); }
  function close() { if (panel) panel.classList.remove('on'); }
  function hideChip(forever) { if (forever) chipOff = true; if (chip) chip.classList.remove('on'); }

  // 入口按钮只在启动页和主菜单显示,游戏进行中不打扰孩子。
  function screen() {
    try { return window.KG && KG.test && KG.test.state().screen; } catch (e) { return null; }
  }
  function tick() {
    if (!chip || chipOff) return;
    if (standalone()) { hideChip(true); close(); return; }
    var s = screen();
    var show = s === 'boot' || s === 'menu';
    chip.classList.toggle('on', show);
    if (show) {
      // 主菜单底部是虚拟键盘:入口缩成一个图标,落在左侧留白里;启动页显示完整文字。
      chip.classList.toggle('mini', s === 'menu');
      chip.textContent = s === 'menu' ? '📲' : '📲 ' + TEXT[lang()].chip;
      chip.setAttribute('aria-label', TEXT[lang()].chip);
    }
  }

  function start() {
    var flag = getFlag();
    build();
    if (flag === 'never' && !force) { chipOff = true; return; }
    setInterval(tick, 500);
    tick();
    if (flag !== 'seen' || force) {          // 第一次用浏览器打开时自动弹一次,之后靠左下角的入口按钮
      setFlag('seen');
      // 等加载层消失后再弹,不要盖在加载进度上
      var show = function () { setTimeout(open, 600); };
      if (!window.KGLoad || window.KGLoad.finished) show();
      else window.addEventListener('kgloaded', function once() { window.removeEventListener('kgloaded', once); show(); });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // 供调试和测试用
  window.KGPWA = { open: function () { if (panel) open(); }, close: close };
})();
