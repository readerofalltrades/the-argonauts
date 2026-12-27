import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generalEditError } from '../services/eventRules.js';

const row = { status: 'active', startAt: new Date('2026-12-20T10:00Z'), endAt: new Date('2026-12-27T10:00Z') };
const original = { status: 'active', startAt: row.startAt.toISOString(), endAt: row.endAt.toISOString() };
const edit = (changes, worked = true, event = row) =>
  generalEditError(event, { ...original, ...changes }, worked);

test('draft publication remains possible', () =>
  assert.equal(edit({}, false, { ...row, status: 'draft' }), null));
test('publication is permanent, even without participants', () =>
  assert.equal(edit({status:'draft'}, false), 'already_published'));
test('no new open-ended schedules on edit', () =>
  assert.equal(edit({endAt:null}, false), 'deadline_required'));
test('legacy open-ended events can acquire a deadline', () =>
  assert.equal(edit({}, true, {...row, endAt:null}), null));
test('an unused event can be rescheduled', () =>
  assert.equal(edit({startAt:'2026-12-22T10:00Z', endAt:'2026-12-25T10:00Z'}, false), null));
test('recorded work freezes the start', () =>
  assert.equal(edit({startAt:'2026-12-22T10:00Z'}), 'start_locked'));
test('recorded work prevents shortening', () =>
  assert.equal(edit({endAt:'2026-12-27T09:59Z'}), 'deadline_locked'));
test('title-only edits preserve schedule', () => assert.equal(edit({title:'New title'}),null));
test('extension permitted after work', () =>
  assert.equal(edit({endAt:'2027-01-20T10:00Z'}), null));
