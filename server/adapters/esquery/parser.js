/*
 * 解析 esquery 課程查詢結果（純函式，不含網路）
 * 對應規劃.md 的 US-007a、第 7.5 節的實測結果
 *
 * 網站特性（已實測）：
 *   - 回應為 UTF-8 的 HTML 表格，沒有 JSON API
 *   - 每個系所前有一列「系別(Department)：代碼.名稱」作為分組標題
 *   - 開課班列：第 3 欄為 4 位數開課序號；助教或實習子列沒有開課序號、學分為空
 *   - 子列併入上一個開課班的 subSessions，不當成獨立課程
 */
'use strict';

const ENTITY_MAP = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

function decodeEntities(text) {
  return text.replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITY_MAP[m] || m);
}

/** 取出每個 <td> 的純文字（去標籤、壓縮空白） */
function extractCells(rowHtml) {
  const cells = [];
  const re = /<td[^>]*>([\s\S]*?)<\/td>/gi;
  let m;
  while ((m = re.exec(rowHtml)) !== null) {
    const text = decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    cells.push(text);
  }
  return cells;
}

/** 「黃明杰 (169***)」→「黃明杰」；「助 教 (999***)」→「助 教」 */
function cleanTeacher(text) {
  return text.replace(/\s*\(.*$/, '').trim();
}

/** 「微積分（一） A、B合班」→ { name: '微積分（一）', remark: 'A、B合班' } */
function splitCourseName(text) {
  const idx = text.search(/\s/);
  if (idx === -1) return { name: text, remark: '' };
  return { name: text.slice(0, idx), remark: text.slice(idx).trim() };
}

function parseCredits(text) {
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
}

/**
 * @param {string} html 查詢結果頁（UTF-8）
 * @returns {{
 *   total: number|null,            // 頁面宣告的筆數（「共 N 筆資料」）
 *   truncated: boolean,            // 是否達到 500 筆上限
 *   sections: Array<object>        // 每個開課班
 * }}
 */
function parseSearchResult(html) {
  const sections = [];
  let dept = null;

  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = rowRe.exec(html)) !== null) {
    const rowHtml = m[1];

    const deptMatch = rowHtml.match(/系別\(Department\)：(\w+)\.([^　<\s]+)/);
    if (deptMatch) {
      dept = { code: deptMatch[1], name: deptMatch[2] };
      continue;
    }

    const cells = extractCells(rowHtml);
    // 真正的資料列有 15 或 16 欄，且第 2 欄是序號
    if (cells.length < 15 || !/^\d+$/.test(cells[1] || '')) continue;

    const offeringId = cells[2];
    if (/^\d{4}$/.test(offeringId)) {
      const { name, remark } = splitCourseName(cells[11]);
      sections.push({
        dept: dept ? dept.name : null,
        deptCode: dept ? dept.code : null,
        // 第 2 欄「年級」：1～4，同一門課不同年級會有不同的必選修與學分
        grade: /^[1-4]$/.test(cells[1]) ? cells[1] : null,
        offeringId,
        courseCode: cells[3],
        section: cells[6],
        required: cells[8], // 「必」或「選」
        credits: parseCredits(cells[9]),
        name,
        remark,
        capacity: /^\d+$/.test(cells[12]) ? Number(cells[12]) : null,
        teacher: cleanTeacher(cells[13]),
        schedule: cells[14],
        subSessions: [],
      });
    } else if (sections.length > 0) {
      // 助教或實習子列：併入上一個開課班
      sections[sections.length - 1].subSessions.push({
        teacher: cleanTeacher(cells[13]),
        schedule: cells[14],
      });
    }
  }

  const countMatch = html.match(/共\s*(\d+)\s*筆/);
  const total = countMatch ? Number(countMatch[1]) : null;
  // 注意：頁尾「資料最多列出 500 筆」每次都會出現，不能用來判斷是否截斷，只能看筆數
  const truncated = total !== null && total >= 500;

  return { total, truncated, sections };
}

/**
 * 取出查詢表單中某個下拉選單的選項（例如 others＝通識領域）
 * @returns {Array<{value:string, label:string}>}
 */
function parseSelectOptions(html, selectName) {
  const escaped = selectName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 名稱後面必須接空白或 >，避免 "dept" 誤中 "depts"
  const selectMatch = html.match(new RegExp(`<select[^>]*name=["']?${escaped}["']?(?=[\\s>])[^>]*>([\\s\\S]*?)<\\/select>`, 'i'));
  if (!selectMatch) return [];
  const options = [];
  const optRe = /<option[^>]*value=["']?([^"'\s>]*)["']?[^>]*>([\s\S]*?)<\/option>/gi;
  let m;
  while ((m = optRe.exec(selectMatch[1])) !== null) {
    const value = m[1].trim();
    const label = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (value) options.push({ value, label });
  }
  return options;
}

module.exports = { parseSearchResult, parseSelectOptions, splitCourseName, cleanTeacher, parseCredits };
