// Run with: node --test server/src/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PAUSE_SECONDS, scoreRun, streakMultiplier, withStreakBonus } from '../services/scoreRules.js';

const startedAt = new Date('2026-12-16T10:00:00Z');
// One ended rep: `worked` seconds of work plus `paused` seconds of pause.
const rep = (worked, { status = 'completed', paused = 0, repTotal = 3 } = {}) => ({
  status, repTotal, startedAt, pausedSeconds: paused, endedAt: new Date(startedAt.getTime() + (worked + paused) * 1000),
});
const HOUR = 3600;

test('a single session earns all of it when completed, a third when ended early', () => {
  assert.deepEqual(scoreRun([rep(HOUR, { repTotal: 1 })]), [3600]);
  assert.deepEqual(scoreRun([rep(1800, { repTotal: 1, status: 'ended_early' })]), [600]);
});

test('a completed run earns every second of every rep', () => {
  assert.deepEqual(scoreRun([rep(HOUR), rep(HOUR), rep(HOUR)]), [3600, 3600, 3600]);
});

test('cancelling the last rep: 2/3 for the completed reps, 1/3 for the cancelled one', () => {
  assert.deepEqual(scoreRun([rep(HOUR), rep(HOUR), rep(1800, { status: 'ended_early' })]), [2400, 2400, 600]);
});

test('stopping between reps: 2/3 for the completed reps', () => {
  assert.deepEqual(scoreRun([rep(1500), rep(1500)]), [1000, 1000]);
});

test('a rep paused for more than 20 minutes earns nothing; exactly 20 minutes is fine', () => {
  const left = { status: 'ended_early', paused: MAX_PAUSE_SECONDS + 1 };
  assert.deepEqual(scoreRun([rep(HOUR), rep(HOUR), rep(1800, left)]), [2400, 2400, 0]);
  assert.deepEqual(scoreRun([rep(HOUR, { repTotal: 1, paused: MAX_PAUSE_SECONDS })]), [3600]);
});

test('coming back after a long pause and completing the run costs only that rep', () => {
  assert.deepEqual(scoreRun([rep(HOUR), rep(HOUR, { paused: 5000 }), rep(HOUR)]), [3600, 0, 3600]);
});

test('thirds round down', () => {
  assert.deepEqual(scoreRun([rep(100, { repTotal: 1, status: 'ended_early' })]), [33]);
  assert.deepEqual(scoreRun([rep(100)]), [66]);
});

test('the streak multiplier adds 0.2 per streak day and stops at 2 after 5 days', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 30].map(streakMultiplier), [1, 1.2, 1.4, 1.6, 1.8, 2, 2, 2]);
});

test('the streak bonus multiplies points exactly, without floating-point drift', () => {
  assert.equal(withStreakBonus(1500, 0), 1500);
  assert.equal(withStreakBonus(1500, 1), 1800);
  assert.equal(withStreakBonus(1500, 3), 2400);
  assert.equal(withStreakBonus(45, 2), 63); // 45 * (1 + 0.2 * 2) is 62.99999999999999 in floating point
  assert.equal(withStreakBonus(1500, 9), 3000);
});

test('the streak bonus rounds down and leaves 0 points at 0', () => {
  assert.equal(withStreakBonus(33, 1), 39); // 39.6
  assert.equal(withStreakBonus(0, 5), 0);
});
