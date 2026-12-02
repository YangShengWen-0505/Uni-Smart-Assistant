/*
 * 週課表（純邏輯，不含 DOM）（v1.8）
 * 教務查詢的時段格式：「五 / 8,9 / T 404」＝ 星期 / 節次 / 教室。
 * 沒有時段（例如 「/ /」）的開課班無法排入課表。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var DAYS = ['一', '二', '三', '四', '五', '六', '日'];
  var MAX_PERIOD = 14;

  /**
   * @param {string} schedule 例如 "五 / 8,9 / T 404"
   * @returns {{day:string, periods:number[], room:string}|null} 無法解析時回傳 null
   */
  function parseSchedule(schedule) {
    var text = String(schedule || '').trim();
    if (!text) return null;
    var parts = text.split('/').map(function (s) { return s.trim(); });
    if (parts.length < 2) return null;
    var day = parts[0];
    if (DAYS.indexOf(day) === -1) return null;
    var periods = (parts[1] || '').split(',')
      .map(function (p) { return Number(p.trim()); })
      .filter(function (n) { return Number.isInteger(n) && n >= 1 && n <= MAX_PERIOD; });
    if (periods.length === 0) return null;
    var room = parts.slice(2).join(' / ').trim();
    return { day: day, periods: periods, room: room };
  }

  /**
   * 使用者手動輸入的時段（v1.21，取代已移除的開課查詢自動帶入）。
   * 格式與教務查詢相同：「星期 / 節次 / 教室」，教室可省略，例如 "五 / 8,9 / T 404"、"二 / 3"。
   * 空白代表「沒有時段」（合法，課程仍保留在清單中，只是不排入課表）。
   * @returns {{value:string, error:string}} value 為整理後的時段；error 有值時代表格式錯誤
   */
  function normalizeSchedule(input) {
    var text = String(input == null ? '' : input).trim();
    if (!text) return { value: '', error: '' };
    var bad = { value: '', error: '時段格式：星期 / 節次 / 教室，例如 五 / 8,9 / T 404' };
    var parts = text.split('/').map(function (s) { return s.trim(); });
    if (parts.length < 2) return bad;
    var day = parts[0];
    if (DAYS.indexOf(day) === -1) return bad;
    var tokens = parts[1].split(',').map(function (p) { return p.trim(); });
    var periods = [];
    for (var i = 0; i < tokens.length; i++) {
      var n = Number(tokens[i]);
      if (!/^\d+$/.test(tokens[i]) || !Number.isInteger(n) || n < 1 || n > MAX_PERIOD) return bad;
      if (periods.indexOf(n) === -1) periods.push(n);
    }
    if (periods.length === 0) return bad;
    periods.sort(function (a, b) { return a - b; });
    var room = parts.slice(2).join(' / ').trim();
    var value = day + ' / ' + periods.join(',') + (room ? ' / ' + room : '');
    return { value: value, error: '' };
  }

  /**
   * 依課程的 schedule 欄位排成課表。
   * @param {Array<{name:string, schedule?:string}>} courses
   * @returns {{
   *   cells: Object<string, Array<{name:string, room:string}>>,  // key 為 "星期-節次"
   *   conflicts: Array<{day:string, period:number, names:string[]}>,
   *   unscheduled: string[],
   *   days: string[]   // 有課的星期（至少含一到五）
   * }}
   */
  function buildTimetable(courses) {
    var cells = {};
    var unscheduled = [];
    var usedDays = { '一': true, '二': true, '三': true, '四': true, '五': true };
    (courses || []).forEach(function (c) {
      var parsed = parseSchedule(c.schedule);
      if (!parsed) { unscheduled.push(c.name); return; }
      if (DAYS.indexOf(parsed.day) > 4) usedDays[parsed.day] = true;
      parsed.periods.forEach(function (p) {
        var key = parsed.day + '-' + p;
        cells[key] = cells[key] || [];
        cells[key].push({ name: c.name, room: parsed.room });
      });
    });
    var conflicts = [];
    Object.keys(cells).forEach(function (key) {
      if (cells[key].length < 2) return;
      var pos = key.split('-');
      conflicts.push({
        day: pos[0],
        period: Number(pos[1]),
        names: cells[key].map(function (x) { return x.name; })
      });
    });
    conflicts.sort(function (a, b) {
      return DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.period - b.period;
    });
    return {
      cells: cells,
      conflicts: conflicts,
      unscheduled: unscheduled,
      days: DAYS.filter(function (d) { return usedDays[d]; })
    };
  }

  var api = { DAYS: DAYS, MAX_PERIOD: MAX_PERIOD, parseSchedule: parseSchedule, normalizeSchedule: normalizeSchedule, buildTimetable: buildTimetable };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TimetableCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
