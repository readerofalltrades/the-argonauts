// Run with: node --test server/src/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NO_STREAK, advanceStreak, bonusDays, countedSeconds, isValidTimeZone, localDateOf, secondsLeftInDay, streakOn,
} from '../services/streakRules.js';

const work = (...dates) => dates.reduce((streak, date) => advanceStreak(streak, date, 1), NO_STREAK);
// 2026-12-14 is a Monday.
const [MON, TUE, WED, THU, FRI, SAT, SUN, MON2, TUE2, WED2] =
  Array.from({ length: 10 }, (_, i) => `2026-12-${14 + i}`);

test('each day in a row adds one, and the same day counts once', () => {
  assert.equal(work(MON, TUE, WED).currentDays, 3);
  assert.equal(work(MON, MON, MON).currentDays, 1);
});

test('one missed day a week is forgiven but not counted', () => {
  assert.deepEqual(work(MON, TUE, THU), { currentDays: 3, longestDays: 3, lastDate: THU, saveDate: WED });
});

test('a second missed day in the same week, or two in a row, starts over', () => {
  assert.equal(work(MON, WED, FRI).currentDays, 1);
  assert.equal(work(MON, THU).currentDays, 1);
  assert.equal(work(SAT, TUE2).currentDays, 1); // Sunday and Monday: different weeks, still in a row
});

test('the save belongs to the week of the missed day', () => {
  assert.equal(work(SAT, MON2, WED2).currentDays, 3); // missed Sunday, then Tuesday of the next week
});

test('the save can be turned off', () => {
  assert.equal(advanceStreak(work(MON), WED, 0).currentDays, 1);
});

test('the longest streak stays after a reset', () => {
  const { currentDays, longestDays } = work(MON, TUE, WED, SAT);
  assert.deepEqual([currentDays, longestDays], [1, 3]);
});

test('a streak survives until a full day is missed', () => {
  const streak = { ...work(MON, TUE), saveDate: MON }; // this week's save is gone
  const on = (day) => { const s = streakOn(streak, day, 1); return [s.currentDays, s.doneToday, s.saveInUse]; };
  assert.deepEqual(on(TUE), [2, true, false]);
  assert.deepEqual(on(WED), [2, false, false]);
  assert.deepEqual(on(THU), [0, false, false]);
});

test('with a save left, the streak is still shown the day after a missed one', () => {
  const shown = (day) => { const s = streakOn(work(MON, TUE), day, 1); return [s.currentDays, s.saveInUse]; };
  assert.deepEqual(shown(THU), [2, true]);
  assert.deepEqual(shown(FRI), [0, false]);
  assert.equal(streakOn(NO_STREAK, SUN, 1).currentDays, 0);
});

test('the same moment is a different day in different time zones', () => {
  const moment = new Date('2026-12-16T20:00:00Z');
  assert.equal(localDateOf(moment, 'Asia/Dhaka'), '2026-12-17');
  assert.equal(localDateOf(moment, 'America/New_York'), '2026-12-16');
});

test('time left follows daylight saving', () => {
  const left = (iso) => secondsLeftInDay(new Date(iso), 'America/New_York') / 3600;
  assert.equal(left('2026-12-16T05:00:00Z'), 24); // local midnight, a normal day
  assert.equal(left('2026-03-08T05:00:00Z'), 23); // clocks go forward
  assert.equal(left('2026-11-01T04:00:00Z'), 25); // clocks go back
  assert.equal(secondsLeftInDay(new Date('2026-12-16T17:59:59Z'), 'Asia/Dhaka'), 1);
});

test('a day adds up its sessions, without reps paused for more than 20 minutes', () => {
  const rep = (iso, minutes, pausedSeconds = 0) => ({
    startedAt: new Date(iso), pausedSeconds, endedAt: new Date(Date.parse(iso) + (minutes * 60 + pausedSeconds) * 1000),
  });
  const reps = [
    rep('2026-12-16T04:00:00Z', 10),
    rep('2026-12-16T05:00:00Z', 5, 1200),
    rep('2026-12-16T06:00:00Z', 60, 1201), // left
    rep('2026-12-16T17:50:00Z', 60), // 11:50 PM, runs past midnight: still the 16th
    rep('2026-12-16T18:10:00Z', 60), // 12:10 AM on the 17th
  ];
  assert.equal(countedSeconds(reps, '2026-12-16', 'Asia/Dhaka') / 60, 75);
});

test('time zone names are checked', () => {
  assert.equal(isValidTimeZone('Asia/Dhaka'), true);
  assert.equal(isValidTimeZone('Mars/Base'), false);
});

test('the score bonus counts streak days before today, so the first day earns none', () => {
  const bonusOn = (streak, today) => bonusDays(streakOn(streak, today, 1));
  assert.equal(bonusOn(NO_STREAK, MON), 0); // no streak yet
  assert.equal(bonusOn(work(MON), MON), 0); // day 1, already worked: x1
  assert.equal(bonusOn(work(MON), TUE), 1); // day 2, before working: x1.2
  assert.equal(bonusOn(work(MON, TUE), TUE), 1); // day 2, after working: still x1.2
  assert.equal(bonusOn(work(MON, TUE, WED, THU, FRI, SAT), SAT), 5); // day 6: x2
  assert.equal(bonusOn(work(MON, TUE), FRI), 0); // two days missed: the streak is gone
  assert.equal(bonusOn(work(MON, TUE, THU), THU), 2); // the save keeps the bonus without adding a day
});
