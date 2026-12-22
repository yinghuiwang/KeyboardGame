// Service worker:联网时取最新文件并更新缓存,断网时用缓存。
// 采用"网络优先",所以发布新版本后不需要改这里的版本号。
'use strict';

const CACHE = 'jelly-letters-v1';

// 安装时预先缓存运行所需的全部文件,保证第一次打开后即可离线。
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/pwa.js',
  'js/data.js',
  'js/voice-data.js',
  'js/audio.js',
  'js/config.js',
  'js/i18n.js',
  'js/util.js',
  'js/store.js',
  'js/items.js',
  'js/sprites.js',
  'js/keyboard.js',
  'js/fx.js',
  'js/game.js',
  'js/ui.js',
  'js/input.js',
  'js/main.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // 单个文件失败不应让整个安装失败(例如以后删掉了某个文件)。
      .then((cache) => Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      // 忽略查询串匹配,这样 ?debug=1 之类在离线时也能打开。
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
