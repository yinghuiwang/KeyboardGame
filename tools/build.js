#!/usr/bin/env node
// 把 index.html 引用的 CSS 和 JS 全部内联,生成单个可独立分发的 HTML 文件。
//
// 用法:node tools/build.js
// 产物:dist/字母果冻星.html
//
// 零依赖。脚本顺序与 index.html 中的 <script> 标签顺序一致;
// 新增 js 或 css 文件只需在 index.html 里加标签,这里不用改。

'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'dist');
const outFile = path.join(outDir, '字母果冻星.html');

const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
let html = read('index.html');
let cssCount = 0;
let jsCount = 0;

// 用函数做替换值,避免内容里的 $& 之类被当作替换模式。
html = html.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*>/g, (_, href) => {
  const css = read(href);
  if (/url\(\s*['"]?(?!data:)/.test(css)) {
    throw new Error(`${href} 引用了外部资源(url(...)),无法内联`);
  }
  cssCount++;
  return `<style>\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
});

html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (_, src) => {
  // 内联脚本里出现 </script 会提前结束标签,需转义。
  const js = read(src).replace(/<\/script/gi, '<\\/script');
  jsCount++;
  return `<script>/* ${src} */\n${js}\n</script>`;
});

const leftover = html.match(/<(?:script|link)\b[^>]*\b(?:src|href)=/g);
if (leftover) {
  throw new Error(`仍有未内联的外部引用:${leftover.join(' ')}`);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html);
const mb = (fs.statSync(outFile).size / 1024 / 1024).toFixed(2);
console.log(`已生成 ${path.relative(root, outFile)}(${mb} MB,内联 ${cssCount} 个 CSS、${jsCount} 个 JS)`);
