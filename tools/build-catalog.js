/*
 * 產生課程快照 data/catalog.json（一次性抓取，之後不需要每次查詢）
 *
 * 用法：node tools/build-catalog.js
 *
 * 做法（每個學期各做一次）：
 *   1. 列出全部學院與系所代碼（約 155 個單位）
 *   2. 逐一查詢各單位的開課班（全年級）
 *   3. 查詢通識領域，標記哪些開課班屬於通識
 *   4. 依開課序號去重後寫入 data/catalog.json
 *
 * 學期：
 *   - 115-1（本學期）：查詢系統 acad/
 *   - 114-2（前學期）：查詢系統 acad_last/（v1.25 重新納入；依 v1.5 的查證，學校只在這兩個入口
 *     提供資料，更早的學期沒有查詢入口，需要使用者手動輸入）
 *
 * 注意：這是某一時點的快照，學期中選課名額與時間可能變動。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createEsqueryClient } = require('../server/adapters/esquery/client.js');

const OUT_DIR = path.join(__dirname, '..', 'data');
const OUT_FILE = path.join(OUT_DIR, 'catalog.json');

/**
 * 快照包含的學期：本學期（第一筆，為 currentTerm）與上學期。
 * 更早的學期沒有查詢入口，請使用者自行手動輸入。
 * （v1.6 曾撤回 114-2，v1.25 依使用者需求重新納入，見規劃.md）
 */
const TERMS = [
  { key: '115-1', label: '115-1（本學期）', baseUrl: 'https://esquery.tku.edu.tw/acad/' },
  { key: '114-2', label: '114-2（前學期）', baseUrl: 'https://esquery.tku.edu.tw/acad_last/' },
];
const CURRENT_TERM = TERMS[0].key;

/**
 * 決定開課班屬於哪個學院、是否為「學院共同科目」。
 * - 若開課班的系所代碼本身就是查詢頁的系所（例如 TEBXB 機械系），以該系所所屬學院為準。
 * - 否則（例如 TGAEB 文學院英文、TGAXB 文學院共同科－日）以查詢它的學院共同科目單位為準（代碼 C02…C13），
 *   這類開課班不屬於任何系所，common = true。
 */
function ownerOf(s, queriedUnit, unitByCode) {
  const own = unitByCode.get(s.deptCode);
  const unit = own || queriedUnit;
  if (!unit) return { collegeCode: null, collegeName: null, common: false };
  return {
    collegeCode: unit.collegeCode,
    collegeName: unit.collegeName,
    common: !own && /^C\d+$/.test(unit.code),
  };
}

function toRecord(s, owner, termKey) {
  return {
    id: `${termKey}-${s.offeringId}`,
    term: termKey,
    dept: s.dept,
    deptCode: s.deptCode,
    collegeCode: owner.collegeCode,
    collegeName: owner.collegeName,
    common: owner.common,
    grade: s.grade || null,
    courseCode: s.courseCode,
    section: s.section,
    required: s.required,
    credits: s.credits,
    name: s.name,
    remark: s.remark || '',
    capacity: s.capacity,
    teacher: s.teacher,
    schedule: s.schedule,
    generalEd: !!s.generalEd,
    domains: (s.domains || []).map((d) => d.code),
  };
}

/** 抓取一個學期的全部開課班（系所單位 ＋ 通識），回傳記錄與統計 */
async function buildTerm(term) {
  const client = createEsqueryClient({ ttlMs: 60 * 60 * 1000, baseUrl: term.baseUrl });
  const started = Date.now();
  const depts = await client.getDepartments();
  console.log(`[${term.key}] 系所單位：${depts.length}`);

  const unitByCode = new Map(depts.map((d) => [d.code, d]));
  const byId = new Map(); // offeringId → { s, unit: 查詢它的單位 }
  let failed = 0;
  for (let i = 0; i < depts.length; i++) {
    const d = depts[i];
    try {
      const r = await client.searchDepartment(d.collegeCode, d.code);
      for (const s of r.sections) {
        if (!byId.has(s.offeringId)) byId.set(s.offeringId, { s, unit: d });
      }
      if (r.truncated) console.warn(`  注意：${d.name} 結果達 500 筆上限，可能不完整`);
    } catch (err) {
      failed += 1;
      console.warn(`  失敗：${d.name}（${d.code}）${err.code || ''} ${err.message}`);
    }
    if ((i + 1) % 40 === 0 || i === depts.length - 1) {
      console.log(`  已處理 ${i + 1}/${depts.length} 個單位，目前 ${byId.size} 個開課班`);
    }
  }

  // 通識領域：標記屬於通識的開課班（同一開課序號只保留一筆，合併領域）
  const general = await client.searchGeneralEd('all');
  let generalNew = 0;
  for (const s of general.sections) {
    const existing = byId.get(s.offeringId);
    if (existing) {
      existing.s.generalEd = true;
      existing.s.domains = s.domains;
    } else {
      byId.set(s.offeringId, { s, unit: null });
      generalNew += 1;
    }
  }
  console.log(`[${term.key}] 通識領域：${general.sections.length} 個開課班（其中 ${generalNew} 個不在系所清單中）`);

  const records = [...byId.values()].map(({ s, unit }) =>
    toRecord(s, ownerOf(s, unit, unitByCode), term.key)
  );
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`[${term.key}] 完成：${records.length} 個開課班，失敗單位 ${failed} 個，耗時 ${secs} 秒`);
  return { records, failed, depts, client };
}

async function main() {
  const built = [];
  for (const term of TERMS) {
    built.push({ term, ...(await buildTerm(term)) });
  }

  // 學院清單：依本學期的查詢頁順序，其他學期補上沒有的學院
  const colleges = [];
  for (const b of built) {
    for (const d of b.depts) {
      if (!colleges.some((c) => c.code === d.collegeCode)) colleges.push({ code: d.collegeCode, name: d.collegeName });
    }
  }

  const domains = await built[0].client.getGeneralEdDomains();
  const records = built.flatMap((b) => b.records);
  const catalog = {
    currentTerm: CURRENT_TERM,
    terms: TERMS.map((t) => ({ key: t.key, label: t.label })),
    generatedAt: new Date().toISOString(),
    sourceNote: '教務處開課查詢公開資料的快照（本學期）；選課名額與時間以學校系統為準',
    count: records.length,
    domains: domains,
    colleges: colleges,
    sections: records,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(catalog), 'utf8');

  const failed = built.reduce((n, b) => n + b.failed, 0);
  console.log(`完成：${records.length} 個開課班，失敗單位 ${failed} 個`);
  console.log(`輸出：${OUT_FILE}（${(fs.statSync(OUT_FILE).size / 1024).toFixed(0)} KB）`);
}

main().catch((err) => {
  console.error('建立快照失敗：', err.code || '', err.message);
  process.exit(1);
});
