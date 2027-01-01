// Run with: node --test server/src/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_PRESET,
  MAX_REPS,
  breakEndFor,
  canContinueRun,
  computeSessionEnd,
  isPastPlannedEnd,
  runStateOf,
  toClientSession,
  validatePreset,
} from '../services/sessionRules.js';

const endedAt = new Date('2026-12-16T10:00:00Z');
const minutesLater = (n) => new Date(endedAt.getTime() + n * 60 * 1000);
const round = (changes) => ({
  presetId: '1', status: 'completed', endedAt, runEndedAt: null, breakMinutes: 5, repNumber: 1, repTotal: 3, ...changes,
});
const preset = (changes) => ({ name: 'Short Work', workMinutes: 25, breakMinutes: 5, reps: 3, ...changes });

test('the default timer is one hour, no break, one rep', () => {
  assert.deepEqual({ ...DEFAULT_PRESET }, { name: 'Session', workMinutes: 60, breakMinutes: 0, reps: 1 });
  assert.equal(validatePreset(DEFAULT_PRESET, 240), null);
});

test('break may equal the work time but not exceed it', () => {
  assert.equal(validatePreset(preset({ breakMinutes: 25 }), 240), null);
  assert.equal(validatePreset(preset({ breakMinutes: 26 }), 240), 'break_longer_than_work');
});

test('reps must be a whole number from 1 to the maximum', () => {
  assert.equal(validatePreset(preset({ reps: MAX_REPS }), 240), null);
  for (const reps of [0, MAX_REPS + 1, 1.5, undefined]) {
    assert.equal(validatePreset(preset({ reps }), 240), 'reps_out_of_range');
  }
});

test('a finished round waits for the member: no break starts by itself', () => {
  assert.equal(runStateOf(round(), minutesLater(1)), 'waiting');
  assert.equal(runStateOf(round(), minutesLater(600)), 'waiting');
  assert.equal(runStateOf(round({ breakMinutes: 0 }), endedAt), 'waiting');
});

test('a started break runs until its end, then the next round waits', () => {
  const onBreak = round({ breakEndsAt: minutesLater(6) });
  assert.equal(runStateOf(onBreak, minutesLater(5)), 'break');
  assert.equal(runStateOf(onBreak, minutesLater(6)), 'waiting');
});

test('there is no break after the final round', () => {
  const last = round({ repNumber: 3 });
  assert.equal(runStateOf(last, endedAt), 'none');
  assert.equal(runStateOf({ ...last, breakEndsAt: minutesLater(5) }, minutesLater(1)), 'none');
  assert.equal(canContinueRun(last, '1', minutesLater(1)), false);
});

test('starting a break sets its end; repeating it keeps that end', () => {
  const started = breakEndFor(round(), minutesLater(2), { skip: false });
  assert.deepEqual(started, { breakEndsAt: minutesLater(7) });
  assert.deepEqual(breakEndFor(round({ breakEndsAt: minutesLater(7) }), minutesLater(3), { skip: false }), started);
});

test('skipping ends the break now, before or during it, and repeating keeps it', () => {
  assert.deepEqual(breakEndFor(round(), minutesLater(2), { skip: true }), { breakEndsAt: minutesLater(2) });
  assert.deepEqual(breakEndFor(round({ breakEndsAt: minutesLater(7) }), minutesLater(3), { skip: true }), { breakEndsAt: minutesLater(3) });
  assert.deepEqual(breakEndFor(round({ breakEndsAt: minutesLater(3) }), minutesLater(4), { skip: true }), { breakEndsAt: minutesLater(3) });
});

test('no break to start without a break length, after the final round, or after ending early', () => {
  const error = { error: 'break_not_available' };
  assert.deepEqual(breakEndFor(round({ breakMinutes: 0 }), endedAt, { skip: false }), error);
  assert.deepEqual(breakEndFor(round({ repNumber: 3 }), endedAt, { skip: false }), error);
  assert.deepEqual(breakEndFor(round({ status: 'ended_early' }), endedAt, { skip: true }), error);
});

test('ending early, stopping, or deleting the timer ends the run', () => {
  assert.equal(runStateOf(round({ status: 'ended_early' }), minutesLater(1)), 'none');
  assert.equal(runStateOf(round({ runEndedAt: endedAt }), minutesLater(1)), 'none');
  assert.equal(runStateOf(round({ presetId: null, breakMinutes: null }), minutesLater(1)), 'none');
  assert.equal(runStateOf(null, endedAt), 'none');
});

test('only the same timer continues a run, and it may skip the break', () => {
  assert.equal(canContinueRun(round(), '1', minutesLater(1)), true);
  assert.equal(canContinueRun(round(), '2', minutesLater(6)), false);
});

// A one-hour session started at `endedAt` (10:00).
const running = (changes) => ({
  status: 'active', startedAt: endedAt, plannedSeconds: 3600, pausedAt: null, pausedSeconds: 0, ...changes,
});

test('pauses push the planned end back', () => {
  const session = running({ pausedSeconds: 600 });
  assert.equal(isPastPlannedEnd(session, minutesLater(69)), false);
  assert.equal(isPastPlannedEnd(session, minutesLater(70)), true);
  const end = computeSessionEnd(session, minutesLater(500));
  assert.deepEqual([end.status, end.completionRatio, end.endedAt], ['completed', 1, minutesLater(70)]);
});

test('a paused session never runs out, and ending it counts only the work before the pause', () => {
  const session = running({ pausedAt: minutesLater(30) });
  assert.equal(isPastPlannedEnd(session, minutesLater(5000)), false);
  assert.deepEqual(computeSessionEnd(session, minutesLater(40)), {
    status: 'ended_early', completionRatio: 0.5, endedAt: minutesLater(40), pausedAt: null, pausedSeconds: 600,
  });
});

test('the browser never gets pause lengths or the start time', () => {
  const paused = toClientSession(running({ pausedAt: minutesLater(45), pausedSeconds: 300, runId: '1' }));
  assert.deepEqual(paused, {
    status: 'active', plannedSeconds: 3600, paused: true, endsAt: null, remainingSeconds: 1200,
  });
  assert.deepEqual(toClientSession(running({ pausedSeconds: 300 })).endsAt, minutesLater(65));
});

// Ends a session the way the service does, then shows it as the browser gets it.
const endAfter = (session, seconds) => {
  const now = new Date(session.startedAt.getTime() + seconds * 1000);
  return toClientSession({ ...session, ...computeSessionEnd(session, now) });
};

test('an ended session reports the exact seconds worked, not a rebuilt ratio', () => {
  const threeHours = running({ plannedSeconds: 180 * 60 });
  const ended = endAfter(threeHours, 60);
  assert.equal(ended.elapsedSeconds, 60);
  assert.equal(Math.round(ended.completionRatio * ended.plannedSeconds), 59); // the old way
  for (const seconds of [0, 1, 2, 4999, 10799]) {
    assert.equal(endAfter(threeHours, seconds).elapsedSeconds, seconds);
  }
});

test('elapsed time leaves out pauses and stops at the planned length', () => {
  assert.equal(endAfter(running({ pausedSeconds: 300 }), 360).elapsedSeconds, 60);
  assert.equal(endAfter(running({ pausedAt: minutesLater(30) }), 2400).elapsedSeconds, 1800);
  assert.equal(endAfter(running({ pausedSeconds: 300 }), 99999).elapsedSeconds, 3600);
});

test('an ended session still hides its start time and pauses', () => {
  const ended = endAfter(running({ pausedSeconds: 300, runId: '1' }), 360);
  for (const key of ['startedAt', 'pausedAt', 'pausedSeconds', 'runId']) assert.equal(key in ended, false);
});
