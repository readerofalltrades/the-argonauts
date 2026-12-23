// Timer display helpers. All times are epoch milliseconds on the SERVER clock
// (client Date.now() + the offset measured when the timer state was fetched).

export function formatCountdown(totalSeconds) {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

// Minutes as "45 min", "1 h" or "1 h 30 min".
export function formatMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return [hours > 0 && `${hours} h`, (minutes > 0 || hours === 0) && `${minutes} min`]
    .filter(Boolean)
    .join(' ');
}

// Starting points offered when adding a timer. The member can change every value.
export const TIMER_TEMPLATES = [
  { name: 'Short Work', workMinutes: 25, breakMinutes: 5, reps: 3 },
  { name: 'Marathon', workMinutes: 105, breakMinutes: 15, reps: 3 },
];

// What one timer card is doing right now. Nothing starts by itself: the member starts every break
// and every rep.
// focus: this card's session is running, or paused with its time standing still.
// workDone: a rep is done and another is left; its break has not been started.
// break: the member started the break, which ends at breakEndsAt. Edits are locked while it runs.
// waiting: another rep is left and the break is over or skipped (or the timer has none).
// idle: ready to start rep 1.
// Mirrors runStateOf in server/src/services/sessionRules.js, which has the final say.
export function getCardPhase(state, preset, serverNowMs) {
  const { activeSession, lastSession } = state;

  if (activeSession?.presetId === preset.presetId) {
    const { paused } = activeSession;
    const totalMs = activeSession.plannedSeconds * 1000;
    return {
      name: 'focus',
      paused,
      rep: activeSession.repNumber,
      repTotal: activeSession.repTotal,
      totalMs,
      remainingMs: paused
        ? activeSession.remainingSeconds * 1000
        : Math.max(0, Date.parse(activeSession.endsAt) - serverNowMs),
    };
  }

  const workMs = preset.workMinutes * 60 * 1000;

  if (
    !activeSession &&
    lastSession?.presetId === preset.presetId &&
    lastSession.status === 'completed' &&
    !lastSession.runEndedAt &&
    lastSession.repNumber < lastSession.repTotal // no break after the final rep
  ) {
    const { repNumber: rep, repTotal, breakEndsAt } = lastSession;
    const totalMs = lastSession.breakMinutes * 60 * 1000;
    if (totalMs > 0 && !breakEndsAt) {
      return { name: 'workDone', rep, repTotal, totalMs, remainingMs: totalMs };
    }
    const remainingMs = breakEndsAt ? Date.parse(breakEndsAt) - serverNowMs : 0;
    if (remainingMs > 0) {
      return { name: 'break', rep, repTotal, totalMs, remainingMs };
    }
    return { name: 'waiting', rep: rep + 1, repTotal, totalMs: workMs, remainingMs: workMs };
  }

  return { name: 'idle', rep: 1, repTotal: preset.reps, totalMs: workMs, remainingMs: workMs };
}
