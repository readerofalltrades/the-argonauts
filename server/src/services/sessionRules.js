// Pure session rules: no database, no clock reads. Kept separate so they can be unit-tested.
import { workedSecondsOf } from './scoreRules.js';

export const DEFAULT_PRESET = Object.freeze({ name: 'Session', workMinutes: 60, breakMinutes: 0, reps: 1 });
export const MAX_PRESETS = 3;
export const MAX_NAME_LENGTH = 40; // matches TimerPreset.name VARCHAR(40)
export const MIN_WORK_MINUTES = 1;
export const MAX_REPS = 10; // matches chk_timerpreset_reps
export const FALLBACK_MAX_WORK_MINUTES = 240; // used only if Config['session.max_planned_minutes'] is missing

// DATETIME columns have no fractional seconds and MySQL rounds them, so drop milliseconds first.
export function toWholeSecond(ms) {
  return new Date(Math.floor(ms / 1000) * 1000);
}

// Pauses that are over push the end back. While a pause is running there is no planned end yet.
export function plannedEndOf({ startedAt, plannedSeconds, pausedSeconds }) {
  return new Date(startedAt.getTime() + (plannedSeconds + pausedSeconds) * 1000);
}

// Work done by `now`, in seconds: the clock stands still during a pause and stops at the planned length.
function workedSecondsAt({ startedAt, plannedSeconds, pausedAt, pausedSeconds }, now) {
  const elapsed = ((pausedAt ?? now).getTime() - startedAt.getTime()) / 1000 - pausedSeconds;
  return Math.min(Math.max(elapsed, 0), plannedSeconds);
}

// All pauses so far, including the one still running.
export function totalPausedSeconds({ pausedAt, pausedSeconds }, now) {
  return pausedSeconds + (pausedAt ? Math.max(0, (now.getTime() - pausedAt.getTime()) / 1000) : 0);
}

// How a session ends at `now`. A completed one ends at its planned end: time past it earns nothing
// extra, also when a stale tab ends it late. Ending during a pause counts the work before the pause.
// Ratio is rounded DOWN to 4 places so an early end can never display as 1.0000.
export function computeSessionEnd(session, now) {
  const { startedAt, plannedSeconds } = session;
  const workedSeconds = workedSecondsAt(session, now);
  const completed = workedSeconds >= plannedSeconds;

  return {
    endedAt: completed ? plannedEndOf(session) : new Date(Math.max(now.getTime(), startedAt.getTime())),
    status: completed ? 'completed' : 'ended_early',
    completionRatio: completed ? 1 : Math.floor((workedSeconds / plannedSeconds) * 10000) / 10000,
    pausedAt: null,
    pausedSeconds: totalPausedSeconds(session, now),
  };
}

export function isPastPlannedEnd(session, now) {
  return !session.pausedAt && now.getTime() >= plannedEndOf(session).getTime();
}

// A session as the browser may see it. Pause lengths stay on the server, and so does the start
// time, because start + length + pauses = end would give them away. An ended session gets its exact
// work time instead, by the same rule that scores it.
export function toClientSession(session) {
  if (!session) return null;
  const { startedAt, pausedAt, pausedSeconds, runId, ...visible } = session;
  if (session.status !== 'active') return { ...visible, elapsedSeconds: workedSecondsOf(session) };

  const paused = Boolean(pausedAt);
  return {
    ...visible,
    paused,
    endsAt: paused ? null : plannedEndOf(session),
    remainingSeconds: paused ? session.plannedSeconds - workedSecondsAt(session, pausedAt) : null,
  };
}

// Where a run of rounds stands after its latest ended session. Nothing starts by itself: the member
// starts the break (setting breakEndsAt) and every round.
//   'break'   the member started the break and it is still going; no other timer may start
//   'waiting' another round is left: the break was not started, is over, or was skipped
//   'none'    nothing to continue: ended early, stopped, finished, or its timer was deleted
export function runStateOf(last, now) {
  if (!last || last.status !== 'completed' || last.runEndedAt || !last.presetId) return 'none';
  if (last.repNumber >= last.repTotal) return 'none'; // no break after the final round
  if (last.breakEndsAt && now.getTime() < last.breakEndsAt.getTime()) return 'break';
  return 'waiting';
}

// The break end that starting (or skipping) the break after `last` should store, or an error code.
// Starting sets now + the break length. Skipping sets now, which also ends a running break.
// Repeating either keeps what is stored, so two tabs can't move the break around.
export function breakEndFor(last, now, { skip }) {
  if (runStateOf(last, now) === 'none') return { error: 'break_not_available' };
  const current = last.breakEndsAt;
  if (skip) return { breakEndsAt: current && current <= now ? current : now };
  if (!last.breakMinutes) return { error: 'break_not_available' };
  if (current) return { breakEndsAt: current };
  return { breakEndsAt: new Date(now.getTime() + last.breakMinutes * 60 * 1000) };
}

// Whether `presetId` may start the round after `last`. Skipping the break is allowed.
export function canContinueRun(last, presetId, now) {
  return runStateOf(last, now) !== 'none' && last.presetId === presetId && last.repNumber < last.repTotal;
}

export function isValidWorkMinutes(workMinutes, maxWorkMinutes) {
  return Number.isInteger(workMinutes) && workMinutes >= MIN_WORK_MINUTES && workMinutes <= maxWorkMinutes;
}

// Returns an error code, or null when the preset is valid.
export function validatePreset({ name, workMinutes, breakMinutes, reps }, maxWorkMinutes) {
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > MAX_NAME_LENGTH) {
    return 'name_out_of_range';
  }
  if (!isValidWorkMinutes(workMinutes, maxWorkMinutes)) return 'work_out_of_range';
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0) return 'break_out_of_range';
  if (breakMinutes > workMinutes) return 'break_longer_than_work';
  if (!Number.isInteger(reps) || reps < 1 || reps > MAX_REPS) return 'reps_out_of_range';
  return null;
}

// A member may delete any of their own ended sessions. The score it earned stays.
export function canDeleteSession(session) {
  return Boolean(session && session.status !== 'active');
}

export function deadlinePassed(session, now) {
  return Boolean(session?.eventDeadline && session.eventDeadline <= now);
}

// An unpaused round can finish beyond the deadline. A paused clock cannot
// finish on its own, so settle it at the cutoff with only work already done.
export function automaticEnd(session, now) {
  if (!session) return null;
  if (session.pausedAt && deadlinePassed(session, now)) {
    return new Date(Math.max(+session.pausedAt, +session.eventDeadline));
  }
  return isPastPlannedEnd(session, now) ? plannedEndOf(session) : null;
}
