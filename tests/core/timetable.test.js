// 執行方式：npm test
// v1.8：週課表（時段解析、衝堂、沒有時段的課程）
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../core/timetable.js');

test('parseSchedule：星期／節次／教室', () => {
  assert.deepEqual(T.parseSchedule('五 / 8,9 / T 404'), { day: '五', periods: [8, 9], room: 'T 404' });
  assert.deepEqual(T.parseSchedule('一 / 6,7 / E 416'), { day: '一', periods: [6, 7], room: 'E 416' });
});

test('parseSchedule：沒有時段或格式不對時回傳 null', () => {
  assert.equal(T.parseSchedule('/ /'), null);
  assert.equal(T.parseSchedule(''), null);
  assert.equal(T.parseSchedule(undefined), null);
  assert.equal(T.parseSchedule('X / 1 / A'), null);
  assert.equal(T.parseSchedule('一 / 99 / A'), null);
});

test('parseSchedule：教室空白時仍可解析', () => {
  assert.deepEqual(T.parseSchedule('二 / 3 /'), { day: '二', periods: [3], room: '' });
});

test('buildTimetable：每個節次都放入對應的格子', () => {
  const courses = [{ name: '工程數學', schedule: '一 / 6,7 / E 416' }];
  const t = T.buildTimetable(courses);
  assert.deepEqual(t.cells['一-6'], [{ name: '工程數學', room: 'E 416' }]);
  assert.deepEqual(t.cells['一-7'], [{ name: '工程數學', room: 'E 416' }]);
  assert.equal(t.cells['一-8'], undefined);
});

test('buildTimetable：同一時段兩門課列為衝堂', () => {
  const courses = [
    { name: '工程數學', schedule: '一 / 6,7 / E 416' },
    { name: '統計學', schedule: '一 / 7 / T 201' },
  ];
  const t = T.buildTimetable(courses);
  assert.equal(t.conflicts.length, 1);
  assert.equal(t.conflicts[0].day, '一');
  assert.equal(t.conflicts[0].period, 7);
  assert.deepEqual(t.conflicts[0].names, ['工程數學', '統計學']);
});

test('buildTimetable：沒有時段的課程列在 unscheduled', () => {
  const courses = [{ name: '手動課', schedule: '' }, { name: '線上課', schedule: '/ /' }];
  const t = T.buildTimetable(courses);
  assert.deepEqual(t.unscheduled, ['手動課', '線上課']);
  assert.deepEqual(t.cells, {});
});

test('buildTimetable：預設顯示週一到週五；有週末課程時加入該天', () => {
  assert.deepEqual(T.buildTimetable([]).days, ['一', '二', '三', '四', '五']);
  const t = T.buildTimetable([{ name: '週末課', schedule: '六 / 2 / A 101' }]);
  assert.deepEqual(t.days, ['一', '二', '三', '四', '五', '六']);
});
