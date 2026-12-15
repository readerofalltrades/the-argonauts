// Pure session rules: no database, no clock reads. Kept separate so they can be unit-tested.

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

export function plannedEndOf({ startedAt, plannedSeconds }) {
  return new Date(startedAt.getTime() + plannedSeconds * 1000);
}

// How a session ends at `now`. The end is clamped to [startedAt, plannedEnd]: time past the
// planned end earns nothing extra, and a stale tab ending late still ends at the planned end.
// Ratio is rounded DOWN to 4 places so an early end can never display as 1.0000.
export function computeSessionEnd({ startedAt, plannedSeconds, now }) {
  const plannedEnd = plannedEndOf({ startedAt, plannedSeconds });
  const endMs = Math.min(Math.max(now.getTime(), startedAt.getTime()), plannedEnd.getTime());
  const elapsedSeconds = (endMs - startedAt.getTime()) / 1000;
  const completed = elapsedSeconds >= plannedSeconds;

  return {
    endedAt: new Date(endMs),
    status: completed ? 'completed' : 'ended_early',
    completionRatio: completed ? 1 : Math.floor((elapsedSeconds / plannedSeconds) * 10000) / 10000,
  };
}

export function isPastPlannedEnd(session, now) {
  return now.getTime() >= plannedEndOf(session).getTime();
}

// Where a run of rounds stands after its latest ended session.
//   'break'   the break after that round is still going; no other timer may start
//   'waiting' the break is over and another round is left, ready to start
//   'none'    nothing to continue: ended early, stopped, finished, or its timer was deleted
export function runStateOf(last, now) {
  if (!last || last.status !== 'completed' || last.runEndedAt || !last.presetId) return 'none';
  const breakEndMs = last.endedAt.getTime() + last.breakMinutes * 60 * 1000;
  if (now.getTime() < breakEndMs) return 'break';
  return last.repNumber < last.repTotal ? 'waiting' : 'none';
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

// A member may delete one of their own ended sessions, but never one that produced a ScoreRecord:
// that score is history, so an admin revokes it instead and the session stays.
export function canDeleteSession(session) {
  return Boolean(session && session.status !== 'active' && !session.hasScore);
}
