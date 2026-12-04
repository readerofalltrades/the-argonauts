// Pure session rules: no database, no clock reads. Kept separate so they can be unit-tested.

export const DEFAULT_PRESET = Object.freeze({ name: 'Session', workMinutes: 60, breakMinutes: 0 });
export const MAX_PRESETS = 3;
export const MAX_NAME_LENGTH = 40; // matches TimerPreset.name and Session.session_name VARCHAR(40)
export const MIN_WORK_MINUTES = 1;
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

// Returns an error code, or null when the preset is valid. `name` is expected trimmed.
export function validatePreset({ name, workMinutes, breakMinutes }, maxWorkMinutes) {
  if (typeof name !== 'string' || name.trim().length < 1 || name.trim().length > MAX_NAME_LENGTH) {
    return 'name_out_of_range';
  }
  if (!Number.isInteger(workMinutes) || workMinutes < MIN_WORK_MINUTES || workMinutes > maxWorkMinutes) {
    return 'work_out_of_range';
  }
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0) {
    return 'break_out_of_range';
  }
  if (breakMinutes > workMinutes) {
    return 'break_longer_than_work';
  }
  return null;
}

// Only the member's most recent ended session can be deleted from the timer, and only once:
// after it is deleted, nothing earlier becomes deletable here (older sessions belong to the Journal).
export function canDeleteFromTimer(session, latestEndedSessionId) {
  return Boolean(
    session &&
      session.status !== 'active' &&
      session.deletedAt === null &&
      session.sessionId === latestEndedSessionId,
  );
}
