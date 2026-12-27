import test from 'node:test';
import assert from 'node:assert/strict';
import { activityYear, formatDuration, hourLevel, workByType } from '../../../client/src/lib/profileActivity.js';

test('equal session counts with different elapsed times receive different shares', () => {
  const categories = workByType([
    { eventType: 'general', sessionCount: 1, timeLoggedSeconds: 1800 },
    { eventType: 'focus', sessionCount: 1, timeLoggedSeconds: 600 },
  ]);
  assert.deepEqual(categories.map(row => row.count), [1, 0, 1]);
  assert.deepEqual(categories.map(row => row.share), [.25, 0, .75]);
  assert.deepEqual(categories.map(row => formatDuration(row.seconds)), ['10 min', '0 min', '30 min']);
});

test('empty and zero-duration categories remain visible without dividing by zero', () => {
  assert.deepEqual(workByType([]).map(row => row.label), ['Just focus', 'My events', 'General events']);
  const rows = workByType([{ eventType: 'personal', sessionCount: 1, timeLoggedSeconds: 0 }]);
  assert.ok(rows.every(row => row.share === 0));
  assert.equal(rows[1].count, 1);
  assert.equal(formatDuration(15), '< 1 min');
  assert.equal(formatDuration(3670), '1 h 1 min');
});

test('hourly intensity adapts to the peak while zeros remain empty', () => {
  assert.equal(hourLevel(0, 0), 0);
  assert.equal(hourLevel(1, 1), 4);
  assert.deepEqual([0, 1, 4, 6, 8].map(n => hourLevel(n, 8)), [0, 1, 2, 3, 4]);
});

test('annual activity includes the local end date and leap day in Monday-first weeks', () => {
  const { days } = activityYear('2024-03-04', [{ localDate: '2024-02-29', sessionCount: 3 }]);
  assert.equal(days.length, 365);
  assert.equal(days.at(-1).date, '2024-03-04');
  assert.equal(days.at(-1).row, 2);
  assert.equal(days.at(-5).count, 3);
  assert.equal(days.at(-5).row, 5);
  assert.equal(new Set(days.map(day => day.column + '/' + day.row)).size, 365);
});

test('month labels stay inside 53 weeks and do not overlap on partial weeks', () => {
  for (let i = 0; i < 366; i++) {
    const today = new Date(Date.UTC(2028, 0, 1 + i)).toISOString().slice(0, 10);
    const { months } = activityYear(today, []);
    assert.ok(months.length >= 12);
    assert.ok(months[0].column >= 1 && months.at(-1).column <= 51);
    assert.equal(months.at(-1).date.slice(0, 7), today.slice(0, 7));
    assert.ok(months.every((month, j) => !j || month.column >= months[j - 1].column + 3));
  }
});
