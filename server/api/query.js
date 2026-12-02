/*
 * 查詢參數的解析與過濾（純函式，不含 HTTP）。
 */
'use strict';

/** required 參數允許的值：必修 / 選修；空白表示不限 */
const REQUIRED_VALUES = ['必', '選'];

/**
 * 依系所與必選修過濾開課班。
 * dept 可以是系所代碼（TEBXB）或名稱的一部分（機械）。
 */
function filterSections(sections, { dept, required } = {}) {
  let out = sections;
  if (dept) {
    const q = dept.trim().toLowerCase();
    out = out.filter(
      (s) => (s.deptCode || '').toLowerCase() === q || (s.dept || '').toLowerCase().includes(q)
    );
  }
  if (required) {
    out = out.filter((s) => s.required === required);
  }
  return out;
}

/** limit 參數：留空為 100，最大 500；非正整數回傳 null */
function parseLimit(raw) {
  if (raw === null || raw === undefined || raw === '') return 100;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return null;
  return Math.min(n, 500);
}

/**
 * required 參數：留空表示不限，只接受 必 或 選。
 * @returns {{ value: string } | { error: string }}
 */
function parseRequired(raw) {
  const value = raw || '';
  if (value && !REQUIRED_VALUES.includes(value)) {
    return { error: 'required 只能是 必 或 選' };
  }
  return { value };
}

module.exports = { filterSections, parseLimit, parseRequired };
