// 執行方式：npm test
// 客戶端測試：以假的 fetch 模擬教務系統，不會連到外部網站
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEsqueryClient, AdapterError, normalizeName } = require('../../server/adapters/esquery/client.js');

const fixture = fs.readFileSync(
  path.join(__dirname, '..', 'fixtures', 'esquery-search-calculus-sample.html'),
  'utf8'
);

/** 建立假的 Response（含 Set-Cookie 與 UTF-8 內容） */
function fakeResponse(body, { status = 200, setCookie = [] } = {}) {
  const bytes = new TextEncoder().encode(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { getSetCookie: () => setCookie },
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

/** 依 URL 路由的假 fetch；會記錄每次呼叫 */
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init, headers: init.headers || {} });
    const route = Object.keys(routes).find((k) => String(url).endsWith(k));
    if (!route) throw new Error('unexpected url ' + url);
    const r = routes[route];
    if (typeof r === 'function') return r(init);
    return r;
  };
  fn.calls = calls;
  return fn;
}

const happyRoutes = () => ({
  'main.asp': fakeResponse('<html>main</html>', { setCookie: ['ASPSESSIONIDX=abc123; path=/'] }),
  'query.asp': fakeResponse('<html>query</html>', { setCookie: ['cok=1151; path=/acad'] }),
  'query_result.asp': fakeResponse(fixture),
});

test('成功查詢：三段流程、Cookie 會帶到 POST、表單以 UTF-8 送出', async () => {
  const f = fakeFetch(happyRoutes());
  const client = createEsqueryClient({ fetchImpl: f });
  const r = await client.searchByName('微積分');

  assert.equal(r.total, 106);
  assert.equal(r.sections.length, 10);
  assert.equal(r.cached, false);
  assert.equal(f.calls.length, 3);

  const post = f.calls[2];
  assert.equal(post.init.method, 'POST');
  assert.ok(post.init.body.includes('classname=' + encodeURIComponent('微積分')), '課名應以 UTF-8 百分比編碼');
  assert.ok(post.headers.Cookie.includes('ASPSESSIONIDX=abc123'));
  assert.ok(post.headers.Cookie.includes('cok=1151'));
});

test('快取：相同課名（去掉前後空白後相同）第二次不會再連線', async () => {
  const f = fakeFetch(happyRoutes());
  const client = createEsqueryClient({ fetchImpl: f });
  await client.searchByName('微積分');
  const again = await client.searchByName('  微積分  ');
  assert.equal(again.cached, true);
  assert.equal(f.calls.length, 3, '第二次應使用快取');
});

test('快取過期後會重新連線', async () => {
  let t = 1000;
  const f = fakeFetch(happyRoutes());
  const client = createEsqueryClient({ fetchImpl: f, ttlMs: 500, now: () => t });
  await client.searchByName('微積分');
  t += 501;
  const again = await client.searchByName('微積分');
  assert.equal(again.cached, false);
  assert.equal(f.calls.length, 6);
});

test('頁面格式改變（找不到「共 N 筆」）→ UNEXPECTED_PAGE，不可當成 0 筆', async () => {
  const routes = happyRoutes();
  routes['query_result.asp'] = fakeResponse('<html>系統維護中</html>');
  const client = createEsqueryClient({ fetchImpl: fakeFetch(routes) });
  await assert.rejects(client.searchByName('微積分'), (err) => {
    assert.ok(err instanceof AdapterError);
    assert.equal(err.code, 'UNEXPECTED_PAGE');
    return true;
  });
});

test('HTTP 錯誤 → UPSTREAM_HTTP', async () => {
  const routes = happyRoutes();
  routes['query_result.asp'] = fakeResponse('error', { status: 500 });
  const client = createEsqueryClient({ fetchImpl: fakeFetch(routes) });
  await assert.rejects(client.searchByName('微積分'), { code: 'UPSTREAM_HTTP' });
});

test('逾時 → TIMEOUT', async () => {
  const routes = happyRoutes();
  routes['query_result.asp'] = () => {
    const e = new Error('The operation was aborted due to timeout');
    e.name = 'TimeoutError';
    throw e;
  };
  const client = createEsqueryClient({ fetchImpl: fakeFetch(routes) });
  await assert.rejects(client.searchByName('微積分'), { code: 'TIMEOUT' });
});

test('輸入驗證：空白課名與過長課名都會被拒絕，且不會連線', async () => {
  const f = fakeFetch(happyRoutes());
  const client = createEsqueryClient({ fetchImpl: f });
  await assert.rejects(client.searchByName('   '), { code: 'INVALID_INPUT' });
  await assert.rejects(client.searchByName('字'.repeat(41)), { code: 'INVALID_INPUT' });
  assert.equal(f.calls.length, 0);
  assert.equal(normalizeName(' 微積分 '), '微積分');
});
