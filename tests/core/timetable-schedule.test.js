// 執行方式：npm test
// v1.21：手動輸入時段（normalizeSchedule），取代已移除的開課查詢自動帶入
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../core/timetable.js');

test('normalizeSchedule：空白代表沒有時段，合法', () => {
  assert.deepEqual(T.normalizeSchedule(''), { value: '', error: '' });
  assert.deepEqual(T.normalizeSchedule('   '), { value: '', error: '' });
  assert.deepEqual(T.normalizeSchedule(undefined), { value: '', error: '' });
});

test('normalizeSchedule：完整格式整理為「星期 / 節次 / 教室」', () => {
  assert.deepEqual(T.normalizeSchedule('五 / 8,9 / T 404'), { value: '五 / 8,9 / T 404', error: '' });
  assert.deepEqual(T.normalizeSchedule('  五/8, 9/T404 '), { value: '五 / 8,9 / T404', error: '' });
});

test('normalizeSchedule：教室可省略', () => {
  assert.deepEqual(T.normalizeSchedule('二 / 3'), { value: '二 / 3', error: '' });
  assert.deepEqual(T.normalizeSchedule('二 / 3 /'), { value: '二 / 3', error: '' });
});

test('normalizeSchedule：節次去重並由小到大排序', () => {
  assert.equal(T.normalizeSchedule('一 / 9,6,6,7').value, '一 / 6,7,9');
});

test('normalizeSchedule：格式錯誤回傳 error，不回傳 value', () => {
  const bad = '時段格式：星期 / 節次 / 教室，例如 五 / 8,9 / T 404';
  assert.equal(T.normalizeSchedule('五').error, bad);
  assert.equal(T.normalizeSchedule('X / 1 / A').error, bad);
  assert.equal(T.normalizeSchedule('五 / 8,x / A').error, bad);
  assert.equal(T.normalizeSchedule('五 / 99 / A').error, bad);
  assert.equal(T.normalizeSchedule('五 / 0').error, bad);
  assert.equal(T.normalizeSchedule('五 / ').error, bad);
  assert.equal(T.normalizeSchedule('五 / 8,9 / T 404').value === '', false);
  assert.equal(T.normalizeSchedule('X / 1 / A').value, '');
});

test('normalizeSchedule 的輸出可直接被 buildTimetable 排入課表', () => {
  const { value } = T.normalizeSchedule('三 / 2,3 / A 101');
  const t = T.buildTimetable([{ name: '手動課', schedule: value }]);
  assert.deepEqual(t.cells['三-2'], [{ name: '手動課', room: 'A 101' }]);
  assert.deepEqual(t.cells['三-3'], [{ name: '手動課', room: 'A 101' }]);
  assert.deepEqual(t.unscheduled, []);
});
