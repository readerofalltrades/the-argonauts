import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarBoundary } from '../services/calendarRules.js';
import {
  calendarDate, calendarGroups, coversDay, dateKey, defaultStart,
  instant, localInput, reminderText, reminderValue,
} from '../../../client/src/lib/calendarTime.js';

const zone = 'America/New_York';
const iso = ms => new Date(ms).toISOString();

test('local range bounds span short and long days', () => {
  for (const [a, b, hours] of [
    ['2026-03-08', '2026-03-09', 23],
    ['2026-11-01', '2026-11-02', 25],
  ]) {
    const from = calendarBoundary(a, zone);
    assert.equal(calendarBoundary(b, zone) - from, hours * 3600000);
    assert.equal(localInput(from, zone), a + 'T00:00');
  }
});

test('non-hour offsets and a skipped midnight use the member date', () => {
  assert.equal(iso(calendarBoundary('2026-12-27', 'Asia/Kathmandu')), '2026-12-26T18:15:00.000Z');
  assert.equal(iso(instant('2026-12-27T00:00', 'Asia/Kathmandu')), '2026-12-26T18:15:00.000Z');
  const first = calendarBoundary('2018-11-04', 'America/Sao_Paulo');
  assert.equal(localInput(first, 'America/Sao_Paulo'), '2018-11-04T01:00');
});

test('invalid wall times fail, ambiguous inputs use first occurrence, edits preserve seconds', () => {
  assert.ok(Number.isNaN(instant('2026-03-08T02:30', zone)));
  assert.equal(iso(instant('2026-11-01T01:30', zone)), '2026-11-01T05:30:00.000Z');
  const saved = '2026-11-01T06:30:12.000Z';
  assert.equal(iso(instant('2026-11-01T01:30', zone, saved)), saved);
});

test('overnight intervals cover both days but midnight endings are exclusive', () => {
  const item = { startAt: '2026-12-27T04:30Z', endAt: '2026-12-27T05:30Z' };
  assert.ok(coversDay(item, '2026-12-26', zone));
  assert.ok(coversDay(item, '2026-12-27', zone));
  assert.ok(!coversDay({ ...item, endAt: '2026-12-27T05:00Z' }, '2026-12-27', zone));
  assert.ok(coversDay({ ...item, endAt: null }, '2027-01-01', zone));
});

test('deadline markers appear once, only spanning general events are ongoing', () => {
  const marker = { kind: 'deadline', startAt: '2026-12-27T05:00Z', endAt: '2026-12-27T05:00Z' };
  assert.ok(coversDay(marker, '2026-12-27', zone));
  assert.ok(!coversDay(marker, '2026-12-26', zone));
  assert.ok(!coversDay(marker, '2026-12-28', zone));
  const event = { ...marker, kind: 'event', endAt: '2026-12-30T05:01Z' };
  const item = { ...event, kind: 'personal' };
  assert.ok(coversDay(event, '2026-12-29', zone));
  assert.deepEqual(calendarGroups([event, marker, item], zone).map(g => g[1]), [[event], [marker, item]]);
});

test('next local slot crosses midnight and DST, other dates start at nine', () => {
  const now = Date.parse('2026-12-27T04:45Z');
  const day = calendarDate(now, zone);
  assert.equal(dateKey(day), '2026-12-26');
  assert.equal(localInput(defaultStart(day, zone, now), zone), '2026-12-27T00:00');
  assert.equal(localInput(defaultStart(new Date('2026-12-28'), zone, now), zone), '2026-12-28T09:00');
  const spring = Date.parse('2026-03-08T06:30Z');
  assert.equal(localInput(defaultStart(calendarDate(spring, zone), zone, spring), zone), '2026-03-08T03:00');
});

test('reminders distinguish zero from none and label the correct anchor', () => {
  const value = v => reminderValue(new URLSearchParams({ reminder: v, minutes: '10080' }));
  assert.equal(value('none'), null);
  assert.equal(value('0'), 0);
  assert.equal(value('custom'), 10080);
  assert.equal(reminderText(0, true), 'At deadline');
  assert.equal(reminderText(1440), '1 day before start');
});
