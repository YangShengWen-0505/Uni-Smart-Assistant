/*
 * 路由：把 URL 對應到 adapter 呼叫，並組出統一的回應格式。
 *
 * 端點（只接受 GET；OPTIONS 為 CORS 預檢）：
 *   GET /api/health
 *   GET /api/courses/search?name=&dept=&required=&limit=
 *   GET /api/general-ed/domains
 *   GET /api/general-ed/search?domain=&dept=&required=&limit=
 */
'use strict';

const { sendJson, sendAdapterError } = require('./http.js');
const { filterSections, parseLimit, parseRequired } = require('./query.js');

function invalid(message) {
  return { error: 'INVALID_INPUT', message };
}

/**
 * 解析兩個搜尋端點共用的參數（limit、required）。
 * @returns {{ limit: number, required: string } | { error: string }}
 */
function parseSearchOptions(url) {
  const limit = parseLimit(url.searchParams.get('limit'));
  if (limit === null) return { error: 'limit 必須是正整數' };
  const required = parseRequired(url.searchParams.get('required'));
  if (required.error) return { error: required.error };
  return { limit, required: required.value };
}

/** 兩個搜尋端點共用的回應格式 */
function searchBody(result, matched, limit, query) {
  return {
    query,
    total: result.total,
    truncated: result.truncated,
    matched: matched.length,
    returned: Math.min(limit, matched.length),
    sections: matched.slice(0, limit),
    fetchedAt: result.fetchedAt,
    cached: result.cached,
  };
}

/**
 * @param {object} options
 * @param {{searchByName: Function, getGeneralEdDomains: Function, searchGeneralEd: Function}} options.adapter
 *        注入的查詢介面（測試時可換成假的）
 * @param {string} [options.allowedOrigin]
 */
function createApp({ adapter, allowedOrigin = process.env.ALLOWED_ORIGIN || '*' } = {}) {
  const send = (res, status, body) => sendJson(res, status, body, allowedOrigin);

  async function handleCourseSearch(url, res) {
    const opts = parseSearchOptions(url);
    if (opts.error) return send(res, 400, invalid(opts.error));
    const name = url.searchParams.get('name') || '';
    const dept = url.searchParams.get('dept') || '';
    try {
      const r = await adapter.searchByName(name);
      const matched = filterSections(r.sections, { dept, required: opts.required });
      return send(res, 200, searchBody(r, matched, opts.limit, {
        name: name.trim(),
        dept: dept.trim() || null,
        required: opts.required || null,
      }));
    } catch (err) {
      return sendAdapterError(res, err, allowedOrigin);
    }
  }

  async function handleGeneralEdSearch(url, res) {
    const domain = (url.searchParams.get('domain') || '').trim();
    if (!domain) return send(res, 400, invalid('請指定 domain（領域代碼或 all）'));
    const opts = parseSearchOptions(url);
    if (opts.error) return send(res, 400, invalid(opts.error));
    const dept = url.searchParams.get('dept') || '';
    try {
      const r = await adapter.searchGeneralEd(domain);
      const matched = filterSections(r.sections, { dept, required: opts.required });
      return send(res, 200, searchBody(r, matched, opts.limit, {
        domain,
        dept: dept.trim() || null,
        required: opts.required || null,
      }));
    } catch (err) {
      return sendAdapterError(res, err, allowedOrigin);
    }
  }

  return async function handle(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      return res.end();
    }
    if (req.method !== 'GET') {
      return send(res, 405, { error: 'METHOD_NOT_ALLOWED', message: '只接受 GET' });
    }

    switch (url.pathname) {
      case '/api/health':
        return send(res, 200, { ok: true });
      case '/api/courses/search':
        return handleCourseSearch(url, res);
      case '/api/general-ed/domains':
        try {
          return send(res, 200, { domains: await adapter.getGeneralEdDomains() });
        } catch (err) {
          return sendAdapterError(res, err, allowedOrigin);
        }
      case '/api/general-ed/search':
        return handleGeneralEdSearch(url, res);
      default:
        return send(res, 404, { error: 'NOT_FOUND', message: '找不到此路徑' });
    }
  };
}

module.exports = { createApp };
