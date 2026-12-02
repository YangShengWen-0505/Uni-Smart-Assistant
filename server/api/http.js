/*
 * HTTP 回應工具：JSON 回應、adapter 錯誤轉換。
 * 未知錯誤只回傳一般訊息，不洩漏內部細節。
 */
'use strict';

const { AdapterError } = require('../adapters/esquery/client.js');

/** adapter 錯誤碼 → HTTP 狀態碼 */
const ERROR_STATUS = {
  INVALID_INPUT: 400,
  TIMEOUT: 504,
  UPSTREAM_HTTP: 502,
  UNEXPECTED_PAGE: 502,
};

function sendJson(res, status, body, corsOrigin) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

/** 把 adapter 的錯誤轉成 HTTP 回應；未知錯誤回傳 500 */
function sendAdapterError(res, err, corsOrigin) {
  if (err instanceof AdapterError) {
    return sendJson(res, ERROR_STATUS[err.code] || 500, { error: err.code, message: err.message }, corsOrigin);
  }
  return sendJson(res, 500, { error: 'INTERNAL', message: '伺服器發生錯誤' }, corsOrigin);
}

module.exports = { ERROR_STATUS, sendJson, sendAdapterError };
