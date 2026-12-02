// 執行方式：npm test
// API 測試：使用假的 adapter（以 fixture 解析結果為資料），不連外部網站
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createApp, filterSections, parseLimit } = require('../../server/api/server.js');
const { parseSearchResult } = require('../../server/adapters/esquery/parser.js');
const { AdapterError } = require('../../server/adapters/esquery/client.js');

const parsed = parseSearchResult(
  fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'esquery-search-calculus-sample.html'), 'utf8')
);

function fakeAdapter(impl) {
  return {
    searchByName: impl || (async () => ({
      total: parsed.total,
      truncated: false,
      sections: parsed.sections,
      fetchedAt: '2026-11-25T00:00:00.000Z',
      cached: false,
    })),
  };
}

/** 啟動暫時的 HTTP 伺服器，回傳 base URL 與關閉函式 */
async function start(adapter) {
  const server = http.createServer(createApp({ adapter, allowedOrigin: 'http://example.test' }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function get(base, p, init = {}) {
  const res = await fetch(base + p, init);
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

test('健康檢查與 CORS 標頭', async () => {
  const s = await start(fakeAdapter());
  try {
    const r = await get(s.base, '/api/health');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true });
    assert.equal(r.headers.get('access-control-allow-origin'), 'http://example.test');
  } finally {
    await s.close();
  }
});

test('課名查詢：回傳開課班，並可依系所過濾（代碼或名稱皆可）', async () => {
  const s = await start(fakeAdapter());
  try {
    const all = await get(s.base, '/api/courses/search?name=' + encodeURIComponent('微積分'));
    assert.equal(all.status, 200);
    assert.equal(all.body.total, 106);
    assert.equal(all.body.matched, 10);

    const byName = await get(s.base, '/api/courses/search?name=微積分&dept=' + encodeURIComponent('機械'));
    assert.equal(byName.body.matched, 2);
    assert.ok(byName.body.sections.every((x) => x.deptCode === 'TEBXB'));

    const byCode = await get(s.base, '/api/courses/search?name=微積分&dept=tebxb');
    assert.equal(byCode.body.matched, 2);
  } finally {
    await s.close();
  }
});

test('必選修過濾與 limit：選修為 0 筆；limit 限制回傳數量但保留 matched 總數', async () => {
  const s = await start(fakeAdapter());
  try {
    const elective = await get(s.base, '/api/courses/search?name=微積分&required=選');
    assert.equal(elective.body.matched, 0);
    assert.deepEqual(elective.body.sections, []);

    const limited = await get(s.base, '/api/courses/search?name=微積分&limit=3');
    assert.equal(limited.body.returned, 3);
    assert.equal(limited.body.matched, 10);
    assert.equal(limited.body.sections.length, 3);
  } finally {
    await s.close();
  }
});

test('輸入驗證：limit 與 required 不合法 → 400', async () => {
  const s = await start(fakeAdapter());
  try {
    assert.equal((await get(s.base, '/api/courses/search?name=x&limit=0')).status, 400);
    assert.equal((await get(s.base, '/api/courses/search?name=x&limit=abc')).status, 400);
    assert.equal((await get(s.base, '/api/courses/search?name=x&required=通')).status, 400);
  } finally {
    await s.close();
  }
});

test('錯誤對應：TIMEOUT → 504、UNEXPECTED_PAGE → 502、其他錯誤 → 500（不洩漏細節）', async () => {
  const cases = [
    [new AdapterError('TIMEOUT', '連線逾時'), 504, 'TIMEOUT'],
    [new AdapterError('UNEXPECTED_PAGE', '格式改版'), 502, 'UNEXPECTED_PAGE'],
    [new Error('secret internal detail'), 500, 'INTERNAL'],
  ];
  for (const [err, status, code] of cases) {
    const s = await start(fakeAdapter(async () => { throw err; }));
    try {
      const r = await get(s.base, '/api/courses/search?name=微積分');
      assert.equal(r.status, status);
      assert.equal(r.body.error, code);
      if (code === 'INTERNAL') assert.ok(!JSON.stringify(r.body).includes('secret'));
    } finally {
      await s.close();
    }
  }
});

test('只接受 GET（POST → 405）；未知路徑 → 404', async () => {
  const s = await start(fakeAdapter());
  try {
    const post = await get(s.base, '/api/courses/search?name=x', { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal((await get(s.base, '/api/nope')).status, 404);
  } finally {
    await s.close();
  }
});

test('工具函式：filterSections 與 parseLimit', () => {
  assert.equal(filterSections(parsed.sections, {}).length, 10);
  assert.equal(filterSections(parsed.sections, { dept: '不存在的系' }).length, 0);
  assert.equal(parseLimit(''), 100);
  assert.equal(parseLimit('9999'), 500);
  assert.equal(parseLimit('-1'), null);
});
