// 執行方式：npm test
// 通識課程（Q-06）：解析下拉選單、客戶端通識查詢、API 路由，以及通識課歸類
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { parseSelectOptions, parseSearchResult } = require('../../server/adapters/esquery/parser.js');
const {
  createEsqueryClient,
  AdapterError,
  buildGeneralEdForm,
  GENERAL_ED_OTHER,
} = require('../../server/adapters/esquery/client.js');
const { createApp } = require('../../server/api/server.js');
const L = require('../../core/lookup.js');

const fixtureDir = path.join(__dirname, '..', 'fixtures');
const formHtml = fs.readFileSync(path.join(fixtureDir, 'esquery-query-form-sample.html'), 'utf8');
const generalEdHtml = fs.readFileSync(path.join(fixtureDir, 'esquery-general-ed-sample.html'), 'utf8');

// ---------- 解析器 ----------

test('parseSelectOptions：讀出 18 個通識領域，代碼與名稱正確', () => {
  const domains = parseSelectOptions(formHtml, 'others');
  assert.equal(domains.length, 18);
  assert.deepEqual(domains[0], { value: 'A16', label: '人工智慧導論' });
  assert.ok(domains.some((d) => d.value === 'A02' && d.label.includes('文學經典')));
});

test('parseSelectOptions：類別選單中有「核心課程」（◎通識教育課程◎）', () => {
  const cats = parseSelectOptions(formHtml, 'other');
  const core = cats.find((c) => c.value === GENERAL_ED_OTHER);
  assert.ok(core, '應包含核心課程');
  assert.equal(core.label, '◎通識教育課程◎');
});

test('parseSelectOptions：name 必須完全相符，dept 不會誤中 depts（回歸測試）', () => {
  const html = '<select name="depts"><option value="TA">文學院</option></select>' +
    '<select name="dept"><option value="TABAJ">資圖系</option></select>';
  assert.deepEqual(parseSelectOptions(html, 'dept'), [{ value: 'TABAJ', label: '資圖系' }]);
  assert.deepEqual(parseSelectOptions(html, 'depts'), [{ value: 'TA', label: '文學院' }]);
});

test('parseSelectOptions：找不到的選單回傳空陣列', () => {
  assert.deepEqual(parseSelectOptions(formHtml, 'no-such-select'), []);
});

test('通識結果頁可解析出開課班（與課名查詢共用同一解析器）', () => {
  const r = parseSearchResult(generalEdHtml);
  assert.equal(r.total, 19);
  assert.ok(r.sections.length > 0);
  assert.ok(r.sections.every((s) => typeof s.credits === 'number'));
});

// ---------- 客戶端 ----------

/** 依 URL 與表單內容回應的假 fetch；記錄所有呼叫 */
function fakeFetch({ generalEdBody = generalEdHtml } = {}) {
  const calls = [];
  const res = (body, cookies = []) => ({
    ok: true,
    status: 200,
    headers: { getSetCookie: () => cookies },
    arrayBuffer: async () => new TextEncoder().encode(body).buffer,
  });
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const u = String(url);
    if (u.endsWith('main.asp')) return res('<html>main</html>', ['s=1; path=/']);
    if (u.endsWith('query.asp')) return res(formHtml, ['cok=1; path=/acad']);
    if (u.endsWith('query_result.asp')) return res(generalEdBody);
    throw new Error('unexpected ' + u);
  };
  fn.calls = calls;
  return fn;
}

test('getGeneralEdDomains：從查詢頁讀取 18 個領域，並快取', async () => {
  const f = fakeFetch();
  const client = createEsqueryClient({ fetchImpl: f });
  const d1 = await client.getGeneralEdDomains();
  assert.equal(d1.length, 18);
  await client.getGeneralEdDomains();
  assert.equal(f.calls.length, 2, '第二次不應再連線（main + query 只做一次）');
});

test('searchGeneralEd：POST 使用 R1=5、other=核心課程、others=領域代碼，並以 UTF-8 送出', async () => {
  const f = fakeFetch();
  const client = createEsqueryClient({ fetchImpl: f });
  const r = await client.searchGeneralEd('A02');
  const post = f.calls.find((c) => c.url.endsWith('query_result.asp'));
  const body = new URLSearchParams(post.init.body);
  assert.equal(body.get('R1'), '5');
  assert.equal(body.get('other'), GENERAL_ED_OTHER);
  assert.equal(body.get('others'), 'A02');
  assert.ok(r.sections.length > 0);
  assert.ok(r.sections.every((s) => s.generalEd === true));
  assert.equal(r.sections[0].domains[0].code, 'A02');
  assert.ok(r.sections[0].domains[0].label.includes('文學經典'));
});

test('searchGeneralEd：未知領域代碼 → INVALID_INPUT，且不送出查詢', async () => {
  const f = fakeFetch();
  const client = createEsqueryClient({ fetchImpl: f });
  await assert.rejects(client.searchGeneralEd('ZZ'), { code: 'INVALID_INPUT' });
  assert.equal(f.calls.some((c) => c.url.endsWith('query_result.asp')), false);
});

test('searchGeneralEd("all")：合併 18 個領域並依開課序號去重', async () => {
  const f = fakeFetch();
  const client = createEsqueryClient({ fetchImpl: f });
  const all = await client.searchGeneralEd('all');
  const unique = new Set(parseSearchResult(generalEdHtml).sections.map((s) => s.offeringId));
  assert.equal(all.sections.length, unique.size, '同一開課班只出現一次');
  // 假資料每個領域都回傳同一批課，所以每門課應該屬於 18 個領域
  assert.ok(all.sections.every((s) => s.domains.length === 18));
});

test('通識頁面格式改變 → UNEXPECTED_PAGE', async () => {
  const f = fakeFetch({ generalEdBody: '<html>維護中</html>' });
  const client = createEsqueryClient({ fetchImpl: f });
  await assert.rejects(client.searchGeneralEd('A02'), { code: 'UNEXPECTED_PAGE' });
});

test('buildGeneralEdForm：欄位與值正確', () => {
  const form = buildGeneralEdForm('A07');
  assert.equal(form.get('R1'), '5');
  assert.equal(form.get('others'), 'A07');
  assert.equal(form.get('other'), GENERAL_ED_OTHER);
});

// ---------- API ----------

function fakeAdapter() {
  const sections = parseSearchResult(generalEdHtml).sections.map((s) => ({
    ...s,
    generalEd: true,
    domains: [{ code: 'A02', label: '人文領域：文學經典學門 (L群)' }],
  }));
  return {
    getGeneralEdDomains: async () => [{ code: 'A02', label: '人文領域：文學經典學門 (L群)' }],
    searchGeneralEd: async (code) => {
      if (code === 'ZZ') throw new AdapterError('INVALID_INPUT', '未知的通識領域代碼');
      if (code === 'boom') throw new Error('secret');
      return { total: 19, truncated: false, sections, fetchedAt: '2026-11-25T00:00:00.000Z', cached: false };
    },
  };
}

async function withServer(adapter, fn) {
  const server = http.createServer(createApp({ adapter, allowedOrigin: '*' }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('API：/api/general-ed/domains 回傳領域清單', async () => {
  await withServer(fakeAdapter(), async (base) => {
    const r = await fetch(base + '/api/general-ed/domains');
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.domains[0].code, 'A02');
  });
});

test('API：/api/general-ed/search 必須指定 domain；可依系所與必選過濾', async () => {
  await withServer(fakeAdapter(), async (base) => {
    assert.equal((await fetch(base + '/api/general-ed/search')).status, 400);
    const ok = await (await fetch(base + '/api/general-ed/search?domain=A02')).json();
    assert.ok(ok.matched > 0);
    assert.equal(ok.query.domain, 'A02');
    const none = await (await fetch(base + '/api/general-ed/search?domain=A02&required=選&dept=不存在')).json();
    assert.equal(none.matched, 0);
  });
});

test('API：通識查詢的錯誤對應（INVALID_INPUT → 400、未知錯誤 → 500 不洩漏）', async () => {
  await withServer(fakeAdapter(), async (base) => {
    const bad = await fetch(base + '/api/general-ed/search?domain=ZZ');
    assert.equal(bad.status, 400);
    const boom = await fetch(base + '/api/general-ed/search?domain=boom');
    const text = await boom.text();
    assert.equal(boom.status, 500);
    assert.ok(!text.includes('secret'));
  });
});

// ---------- 通識歸類 ----------

test('通識課（generalEd）加入時歸為「通識」，不依必選修對應', () => {
  const sec = {
    dept: '核心課程Ｌ群－日', deptCode: 'X', offeringId: '1', courseCode: 'A1', name: '文學名篇選讀', required: '必',
    credits: 2, generalEd: true, domains: [{ code: 'A02', label: 'L群' }],
  };
  const built = L.buildCourseFromSection(sec);
  assert.equal(built.course.category, '通識');
  assert.equal(built.course.credits, 2);
});

test('一般課程（非通識）仍依必選修對應', () => {
  const built = L.buildCourseFromSection({
    dept: '統計系（日）', deptCode: 'ULSXB', offeringId: '3090', courseCode: 'M0517', name: '統計學', required: '必', credits: 4,
  });
  assert.equal(built.course.category, '必修');
});
