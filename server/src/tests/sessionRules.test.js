// Run with: node --test server/src/tests/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PRESET, MAX_REPS, canContinueRun, runStateOf, validatePreset } from '../services/sessionRules.js';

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

test('a completed round goes to its break, then waits for the next round', () => {
  assert.equal(runStateOf(round(), minutesLater(4)), 'break');
  assert.equal(runStateOf(round(), minutesLater(5)), 'waiting');
  assert.equal(runStateOf(round({ breakMinutes: 0 }), endedAt), 'waiting');
});

test('the last round still has its break, then nothing is left', () => {
  const last = round({ repNumber: 3 });
  assert.equal(runStateOf(last, minutesLater(1)), 'break');
  assert.equal(runStateOf(last, minutesLater(5)), 'none');
  assert.equal(canContinueRun(last, '1', minutesLater(1)), false);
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
