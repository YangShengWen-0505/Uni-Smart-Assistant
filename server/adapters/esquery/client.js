/*
 * esquery 課程查詢客戶端（伺服器端使用，瀏覽器不可直接呼叫：無 CORS 標頭）
 * 對應規劃.md 的 US-007a、第 7 章、Q-06（通識課程）
 *
 * 行為：
 *   - 依原站流程：GET main.asp → GET query.asp（取得 session cookie）→ POST query_result.asp
 *   - 查詢參數以 UTF-8 送出（第 7.5 節：Big5 送出會查不到資料）
 *   - 逾時、結果快取（預設 12 小時）、無法解析時明確丟錯，不回傳空資料假裝成功
 *   - 不要求、不儲存任何學生帳號或密碼
 *
 * 查詢方式：
 *   - 課名查詢：R1=3，classname=課名（子字串比對，所有系所）
 *   - 通識課程：R1=5，other=核心課程（◎通識教育課程◎），others=領域代碼（A01～A18）
 *     領域清單從查詢頁的下拉選單即時讀取，不寫死在程式裡
 */
'use strict';

const { parseSearchResult, parseSelectOptions } = require('./parser.js');

const DEFAULT_BASE_URL = 'https://esquery.tku.edu.tw/acad/';
const DEFAULT_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 15000;
const USER_AGENT = 'course-lookup-adapter/0.1 (personal study tool)';

/** 通識教育課程在「課程類別」下拉選單中的值（頁面文字：◎通識教育課程◎） */
const GENERAL_ED_OTHER = '核心課程';
const GENERAL_ED_DOMAIN_RE = /^A\d{2}$/;

class AdapterError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AdapterError';
    this.code = code; // 'INVALID_INPUT' | 'TIMEOUT' | 'UPSTREAM_HTTP' | 'UNEXPECTED_PAGE'
  }
}

/** 從 Set-Cookie 陣列建立 Cookie 標頭值（只保留 name=value） */
function cookieHeader(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

function absorbCookies(jar, res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  for (const line of list) {
    const pair = line.split(';')[0];
    const eq = pair.indexOf('=');
    if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

async function decodeUtf8(res) {
  const buf = await res.arrayBuffer();
  return new TextDecoder('utf-8').decode(buf);
}

/** 課名查詢的表單欄位（與網站預設值一致，已實測可取得資料） */
function buildNameSearchForm(name) {
  return new URLSearchParams({
    func: 'go',
    R1: '3',
    classname: name,
    ooweek: '1',
    oo1: '01',
    oo2: '04',
    classcheck: 'yes',
  });
}

/** 通識領域查詢的表單欄位（實測：R1=5 會列出全校各系所的通識課） */
function buildGeneralEdForm(domainCode) {
  return new URLSearchParams({
    func: 'go',
    R1: '5',
    depts: 'TA',
    other: GENERAL_ED_OTHER,
    others: domainCode,
    sgn2: '-',
  });
}

function normalizeName(name) {
  const trimmed = String(name ?? '').trim();
  if (trimmed.length === 0) throw new AdapterError('INVALID_INPUT', '請輸入課名');
  if (trimmed.length > 40) throw new AdapterError('INVALID_INPUT', '課名最多 40 個字');
  return trimmed;
}

/**
 * @param {object} [options]
 * @param {Function} [options.fetchImpl] 可注入（測試用），預設為全域 fetch
 * @param {string} [options.baseUrl]
 * @param {number} [options.ttlMs] 快取時間
 * @param {number} [options.timeoutMs] 單次請求逾時
 * @param {() => number} [options.now]
 */
function createEsqueryClient(options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const baseUrl = options.baseUrl || DEFAULT_BASE_URL;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now || Date.now;
  const cache = new Map(); // key → { expires, value }

  function fromCache(key) {
    const hit = cache.get(key);
    return hit && hit.expires > now() ? hit.value : null;
  }
  function toCache(key, value) {
    cache.set(key, { expires: now() + ttlMs, value });
  }

  async function request(url, init, jar) {
    const headers = { 'User-Agent': USER_AGENT, ...(init.headers || {}) };
    if (jar.size > 0) headers.Cookie = cookieHeader(jar);
    let res;
    try {
      res = await fetchImpl(url, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new AdapterError('TIMEOUT', `連線逾時（${timeoutMs} ms）`);
      }
      throw new AdapterError('UPSTREAM_HTTP', `無法連線到教務查詢系統：${err.message}`);
    }
    absorbCookies(jar, res);
    if (!res.ok) throw new AdapterError('UPSTREAM_HTTP', `教務查詢系統回應 HTTP ${res.status}`);
    return decodeUtf8(res);
  }

  /** 建立 session：回傳查詢頁（query.asp）的 HTML，同時取得 cookie */
  async function openSession(jar) {
    await request(new URL('main.asp', baseUrl).href, { method: 'GET' }, jar);
    return request(new URL('query.asp', baseUrl).href, { method: 'GET' }, jar);
  }

  /** 送出查詢表單並解析結果；頁面沒有「共 N 筆」標記時視為格式改變 */
  async function postQuery(form) {
    const jar = new Map();
    await openSession(jar);
    const html = await request(
      new URL('query_result.asp', baseUrl).href,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: form.toString(),
      },
      jar
    );
    if (!/共\s*\d+\s*筆/.test(html)) {
      throw new AdapterError('UNEXPECTED_PAGE', '查詢結果頁格式無法辨識，可能是教務系統已改版');
    }
    return parseSearchResult(html);
  }

  /**
   * 依課名查詢開課資料（子字串比對，結果可能包含多個課名）
   * @returns {Promise<{total:number, truncated:boolean, sections:Array<object>, fetchedAt:string, cached:boolean}>}
   */
  async function searchByName(rawName) {
    const name = normalizeName(rawName);
    const key = 'name:' + name;
    const hit = fromCache(key);
    if (hit) return { ...hit, cached: true };

    const parsed = await postQuery(buildNameSearchForm(name));
    const value = {
      total: parsed.total,
      truncated: parsed.truncated,
      sections: parsed.sections,
      fetchedAt: new Date(now()).toISOString(),
    };
    toCache(key, value);
    return { ...value, cached: false };
  }

  /**
   * 通識領域清單（從查詢頁的「項目」下拉選單讀取）
   * @returns {Promise<Array<{code:string, label:string}>>}
   */
  async function getGeneralEdDomains() {
    const hit = fromCache('domains');
    if (hit) return hit;
    const jar = new Map();
    const html = await openSession(jar);
    const domains = parseSelectOptions(html, 'others')
      .filter((o) => GENERAL_ED_DOMAIN_RE.test(o.value))
      .map((o) => ({ code: o.value, label: o.label }));
    if (domains.length === 0) {
      throw new AdapterError('UNEXPECTED_PAGE', '找不到通識領域選單，可能是教務系統已改版');
    }
    toCache('domains', domains);
    return domains;
  }

  /**
   * 依通識領域查詢。domainCode 為領域代碼（A02…）或 'all'（全部領域，依代碼合併去重）
   * 每個結果會標記 generalEd: true，並附上 domains（該課屬於哪些領域）
   */
  async function searchGeneralEd(domainCode) {
    const code = String(domainCode ?? '').trim();
    const domains = await getGeneralEdDomains();

    if (code === 'all') {
      const key = 'ge:all';
      const hitAll = fromCache(key);
      if (hitAll) return { ...hitAll, cached: true };
      const merged = new Map();
      let truncated = false;
      for (const d of domains) {
        const r = await searchGeneralEd(d.code);
        truncated = truncated || r.truncated;
        for (const s of r.sections) {
          const prev = merged.get(s.offeringId);
          if (prev) {
            prev.domains.push(...s.domains.filter((x) => !prev.domains.some((p) => p.code === x.code)));
          } else {
            merged.set(s.offeringId, { ...s, domains: [...s.domains] });
          }
        }
      }
      const value = {
        total: null,
        truncated,
        sections: [...merged.values()],
        fetchedAt: new Date(now()).toISOString(),
      };
      toCache(key, value);
      return { ...value, cached: false };
    }

    const domain = domains.find((d) => d.code === code);
    if (!domain) throw new AdapterError('INVALID_INPUT', '未知的通識領域代碼');

    const key = 'ge:' + code;
    const hit = fromCache(key);
    if (hit) return { ...hit, cached: true };

    const parsed = await postQuery(buildGeneralEdForm(code));
    const value = {
      total: parsed.total,
      truncated: parsed.truncated,
      sections: parsed.sections.map((s) => ({
        ...s,
        generalEd: true,
        domains: [{ code: domain.code, label: domain.label }],
      })),
      fetchedAt: new Date(now()).toISOString(),
    };
    toCache(key, value);
    return { ...value, cached: false };
  }

  /**
   * 列出全部學院與系所代碼（從查詢頁的下拉選單讀取）
   * @returns {Promise<Array<{collegeCode:string, collegeName:string, code:string, name:string}>>}
   */
  async function getDepartments() {
    const hit = fromCache('departments');
    if (hit) return hit;
    const jar = new Map();
    const base = await openSession(jar);
    const collegeOptions = parseSelectOptions(base, 'depts');
    if (collegeOptions.length === 0) throw new AdapterError('UNEXPECTED_PAGE', '找不到學院選單');

    const out = [];
    for (const college of collegeOptions) {
      const html = await request(
        new URL(`query.asp?R1=1&depts=${encodeURIComponent(college.value)}`, baseUrl).href,
        { method: 'GET' },
        jar
      );
      for (const o of parseSelectOptions(html, 'dept')) {
        out.push({ collegeCode: college.value, collegeName: college.label, code: o.value, name: o.label });
      }
    }
    if (out.length === 0) throw new AdapterError('UNEXPECTED_PAGE', '找不到系所選單');
    toCache('departments', out);
    return out;
  }

  /**
   * 列出某個系所（或共同科目單位）全部年級的開課班（R1=1，全年級 level=999）
   * 實測：同一系所用 level=999 的列數遠多於單一年級
   */
  async function searchDepartment(collegeCode, deptCode) {
    const form = new URLSearchParams({
      func: 'go',
      R1: '1',
      depts: collegeCode,
      dept: deptCode,
      level: '999',
      sgn1: '-',
    });
    return postQuery(form);
  }

  return {
    searchByName,
    getGeneralEdDomains,
    searchGeneralEd,
    getDepartments,
    searchDepartment,
    _cache: cache,
  };
}

module.exports = {
  createEsqueryClient,
  AdapterError,
  buildNameSearchForm,
  buildGeneralEdForm,
  normalizeName,
  GENERAL_ED_OTHER,
};
