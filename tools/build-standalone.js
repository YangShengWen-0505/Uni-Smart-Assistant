/*
 * 產生單一 HTML 檔：把 frontend/index.html 引用的 CSS 與 JavaScript 全部內嵌，
 * 並把離線快照（data/catalog.json）放進 window.CATALOG。
 *
 * 內嵌規則（依 index.html 中的標籤順序處理，路徑相對於 frontend/）：
 *   <link rel="stylesheet" href="…">   → <style>
 *   <script src="…"></script>          → <script>
 * 只內嵌專案內的檔案；引用到專案外的檔案會失敗。
 *
 * 用法：node tools/build-standalone.js
 * 產出：dist/大學生智慧管理助手.html（雙擊即可使用，不需要伺服器）
 *
 * 前置：請先執行 node tools/build-catalog.js 產生 data/catalog.json
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');
const SRC = path.join(FRONTEND, 'index.html');
const CATALOG = path.join(ROOT, 'data', 'catalog.json');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT = path.join(OUT_DIR, '大學生智慧管理助手.html');

const LS = String.fromCharCode(0x2028); // 行分隔符
const PS = String.fromCharCode(0x2029); // 段落分隔符

/** 內嵌 <script> 時避免提早結束標籤，並轉義行分隔符 */
function safeInline(text) {
  return text
    .split('</').join('<\\/')
    .split(LS).join(' ')
    .split(PS).join(' ');
}

/** 讀取 frontend/ 底下引用的檔案；不允許讀取專案以外的檔案 */
function readLocal(ref) {
  const file = path.resolve(FRONTEND, ref);
  if (!file.startsWith(ROOT + path.sep)) throw new Error('不可內嵌專案以外的檔案：' + ref);
  if (!fs.existsSync(file)) throw new Error('找不到引用的檔案：' + ref);
  return fs.readFileSync(file, 'utf8');
}

function main() {
  if (!fs.existsSync(CATALOG)) {
    throw new Error('找不到 data/catalog.json，請先執行 node tools/build-catalog.js');
  }
  const catalogJson = fs.readFileSync(CATALOG, 'utf8');
  JSON.parse(catalogJson); // 確認快照是有效的 JSON

  let html = fs.readFileSync(SRC, 'utf8');

  // 樣式表
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, ref) => {
    const css = readLocal(ref);
    if (css.indexOf('</style') !== -1) throw new Error('樣式表含有 </style>：' + ref);
    return '<style>\n/* frontend/' + ref + ' */\n' + css + '\n</style>';
  });

  // 腳本：第一個腳本之前插入快照資料（core 會在載入時讀取 window.CATALOG 的部分）
  let injected = false;
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, ref) => {
    const code = readLocal(ref);
    const block = '<script>\n/* frontend/' + ref + ' */\n' + safeInline(code) + '\n</script>';
    if (!injected) {
      injected = true;
      return '<script>window.CATALOG = ' + safeInline(catalogJson) + ';</script>\n' + block;
    }
    return block;
  });

  if (!injected) throw new Error('frontend/index.html 中找不到任何 script 標籤');
  if (/<script src="|<link rel="stylesheet"/.test(html)) throw new Error('仍有未內嵌的外部檔案');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, html, 'utf8');
  console.log('產出：' + OUT);
  console.log('大小：' + (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB');
}

try {
  main();
} catch (err) {
  console.error('產生失敗：', err.message);
  process.exit(1);
}
