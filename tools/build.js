#!/usr/bin/env node
// 把 index.html 引用的 CSS 和 JS 压缩后全部内联,生成单个可独立分发的 HTML 文件。
//
// 用法:
//   node tools/build.js              压缩并生成 dist/字母果冻星.html
//   node tools/build.js --no-minify  不压缩,只内联(不需要联网,便于排查问题)
//
// 压缩用 esbuild,通过 npx 调用(首次运行需要联网下载,之后走本地缓存);
// 游戏本身仍是零依赖,项目目录里不会留下 node_modules。
// 脚本顺序与 index.html 中的 <script> 标签顺序一致;
// 新增 js 或 css 文件只需在 index.html 里加标签,这里不用改。

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ESBUILD = 'esbuild@0.28.2';
const minify = !process.argv.includes('--no-minify');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'dist');
const outFile = path.join(outDir, '字母果冻星.html');

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
let html = read('index.html');

// 核对 sw.js 的预缓存清单:index.html 引用的每个文件都应在里面,否则装成 PWA 后离线会缺文件。
{
  const sw = read('sw.js');
  const refs = [];
  html.replace(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/g, (_, u) => refs.push(u));
  const missing = refs.filter((u) => !sw.includes(`'${u}'`));
  if (missing.length) throw new Error(`sw.js 的 PRECACHE 缺少:${missing.join('、')}`);
}

// 单文件版不需要 PWA 相关的标签(清单、图标、service worker 注册)。
html = html.replace(/[ \t]*<(?:link|script)\b[^>]*\bdata-pwa\b[^>]*>(?:<\/script>)?\n?/g, '');

// 语音片段在开发版里由加载层异步下载(index.html 里的 <meta name="kg-voice">)。
// 单文件版没有网络请求,改成普通脚本直接内联,放在 audio.js 之前。
{
  const m = html.match(/[ \t]*<meta name="kg-voice" content="([^"]+)">\n?/);
  if (m) {
    if (!read('sw.js').includes(`'${m[1]}'`)) throw new Error(`sw.js 的 PRECACHE 缺少:${m[1]}`);
    html = html.replace(m[0], '');
    const anchor = '<script src="js/audio.js"></script>';
    if (!html.includes(anchor)) throw new Error('index.html 里找不到 js/audio.js 的标签,无法插入语音片段');
    html = html.replace(anchor, `<script src="${m[1]}"></script>\n${anchor}`);
  }
}

const cssRefs = [];
const jsRefs = [];
html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*>/g, (_, href) => cssRefs.push(href));
html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (_, src) => jsRefs.push(src));

const sources = {};
for (const rel of [...cssRefs, ...jsRefs]) sources[rel] = read(rel);

for (const rel of cssRefs) {
  if (/url\(\s*['"]?(?!data:)/.test(sources[rel])) {
    throw new Error(`${rel} 引用了外部资源(url(...)),无法内联`);
  }
}

let rawBytes = 0;
for (const rel in sources) rawBytes += Buffer.byteLength(sources[rel]);

if (minify) {
  // 一次调用压缩全部文件。不打包(不加 --bundle、不指定 --format),
  // 这样各脚本顶层的全局名字不会被改名,脚本之间通过 window.KG 的引用保持有效。
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kg-build-'));
  try {
    execFileSync('npx', [
      '--yes', ESBUILD,
      ...Object.keys(sources),
      '--minify',
      '--charset=utf8',            // 中文保持原样,不转成 \uXXXX
      '--legal-comments=none',
      '--target=es2019',
      '--log-level=warning',
      '--outbase=.',
      `--outdir=${tmp}`,
    ], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
    for (const rel in sources) sources[rel] = fs.readFileSync(path.join(tmp, rel), 'utf8').trim();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// 用函数做替换值,避免内容里的 $& 之类被当作替换模式。
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*>/g, (_, href) =>
  `<style>${sources[href].replace(/<\/style/gi, '<\\/style')}</style>`);

// 内联脚本里出现 </script 会提前结束标签,需转义。
html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (_, src) =>
  `<script>${sources[src].replace(/<\/script/gi, '<\\/script')}</script>`);

const leftover = html.match(/<(?:script|link)\b[^>]*\b(?:src|href)=/g);
if (leftover) {
  throw new Error(`仍有未内联的外部引用:${leftover.join(' ')}`);
}

if (minify) {
  // 压缩 HTML 骨架:只处理 <style>/<script> 之外的部分,去掉注释和标签之间的空白。
  html = html
    .split(/(<(?:style|script)>[\s\S]*?<\/(?:style|script)>)/)
    .map((part, i) => (i % 2 ? part : part.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s*\n\s*/g, '')))
    .join('');
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html);

const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';
const outBytes = fs.statSync(outFile).size;
console.log(`已生成 ${path.relative(root, outFile)}:${mb(outBytes)}` +
  `(内联 ${cssRefs.length} 个 CSS、${jsRefs.length} 个 JS;源文件合计 ${mb(rawBytes)}${minify ? '' : ',未压缩'})`);
