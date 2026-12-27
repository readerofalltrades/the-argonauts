import { test } from 'node:test';
import assert from 'node:assert/strict';
import { automaticEnd, computeSessionEnd, deadlinePassed, runStateOf } from '../services/sessionRules.js';
import { scoreRun } from '../services/scoreRules.js';

const at = seconds => new Date(seconds * 1000);
const round = {
  startedAt: at(0), pausedSeconds: 0, pausedAt: null, plannedSeconds: 120,
  eventDeadline: at(90), repTotal: 3, repNumber: 1, presetId: '7',
};

test('a running round crosses the deadline and stops at its planned end', () => {
  assert.equal(automaticEnd(round, at(90)), null);
  assert.deepEqual(automaticEnd(round, at(500)), at(120));
  assert.deepEqual(automaticEnd({ ...round, pausedSeconds: 15 }, at(500)), at(135));
});

test('a paused round settles exactly at cutoff, with no credit for idle time', () => {
  const paused = { ...round, pausedAt: at(60) };
  assert.equal(automaticEnd(paused, at(89)), null);
  const end = automaticEnd(paused, at(4000));
  assert.deepEqual(end, at(90));
  const result = computeSessionEnd(paused, end);
  assert.equal(result.status, 'ended_early');
  assert.equal(result.pausedSeconds, 30);
  assert.deepEqual(scoreRun([{ ...paused, ...result }]), [20]);
});

test('Just focus has no deadline and can stay paused', () => {
  const session = { ...round, eventDeadline: null, pausedAt: at(30) };
  assert.equal(deadlinePassed(session, at(5000)), false);
  assert.equal(automaticEnd(session, at(5000)), null);
});

test('completed work in an interrupted run receives the existing two-thirds score', () => {
  const completed = { ...round, ...computeSessionEnd(round, at(120)) };
  assert.deepEqual(scoreRun([completed]), [80]);
  assert.deepEqual(scoreRun([{ ...completed, repTotal: 1 }]), [120]);
});

test('a closed break or waiting round cannot resume', () => {
  for (const breakEndsAt of [null, at(200)]) {
    const last = { ...round, breakEndsAt, status: 'completed' };
    assert.equal(deadlinePassed(last, at(89)), false);
    assert.equal(deadlinePassed(last, at(90)), true);
    assert.equal(runStateOf(last, at(90)), breakEndsAt ? 'break' : 'waiting');
    assert.equal(runStateOf({ ...last, runEndedAt: at(90) }, at(90)), 'none');
  }
});
