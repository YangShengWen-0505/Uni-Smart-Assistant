/*
 * 最小 API（node:http，無外部套件）
 * 對應規劃.md 的 US-007a。前端不可直接連 esquery（無 CORS），統一經由這裡。
 *
 * 檔案分工：
 *   server.js   ← 本檔：啟動伺服器，並匯出測試會用到的函式
 *   routes.js   ← URL 對應與回應格式
 *   query.js    ← 參數解析與過濾（純函式）
 *   http.js     ← JSON 回應與錯誤轉換
 *   ../adapters/esquery/ ← 與教務系統溝通（client）與 HTML 解析（parser）
 *
 * 端點：
 *   GET /api/health
 *   GET /api/courses/search?name=微積分&dept=統計系&required=必&limit=100
 *   GET /api/general-ed/domains                     通識領域清單（從查詢頁讀取）
 *   GET /api/general-ed/search?domain=A02&dept=&required=&limit=100
 *                                                    domain 可為領域代碼或 all
 *
 * 環境變數：
 *   PORT            預設 8787
 *   ALLOWED_ORIGIN  CORS 允許的來源，預設 *（僅供本機開發；上線前請改成實際前端網址）
 *
 * 啟動：node server/api/server.js
 */
'use strict';

const http = require('node:http');
const { createEsqueryClient } = require('../adapters/esquery/client.js');
const { createApp } = require('./routes.js');
const { filterSections, parseLimit } = require('./query.js');

module.exports = { createApp, filterSections, parseLimit };

// 直接執行時啟動伺服器
if (require.main === module) {
  const port = Number(process.env.PORT) || 8787;
  const adapter = createEsqueryClient();
  http.createServer(createApp({ adapter })).listen(port, () => {
    console.log(`API listening on http://localhost:${port}`);
  });
}
