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

// What one timer card is doing right now.
// focus: this card's session is running. break: the break after this card's completed session.
// idle: ready to start. skippedBreakId: a session whose break the user skipped.
// The break length comes from the session's preset (joined by the server); edits are locked while it runs.
export function getCardPhase(state, preset, serverNowMs, skippedBreakId) {
  const { activeSession, lastSession } = state;

  if (activeSession?.presetId === preset.presetId) {
    const startMs = Date.parse(activeSession.startedAt);
    const totalMs = activeSession.plannedSeconds * 1000;
    return {
      name: 'focus',
      totalMs,
      remainingMs: Math.max(0, startMs + totalMs - serverNowMs),
    };
  }

  if (
    !activeSession &&
    lastSession?.presetId === preset.presetId &&
    lastSession.status === 'completed' &&
    lastSession.breakMinutes > 0 &&
    lastSession.sessionId !== skippedBreakId
  ) {
    const totalMs = lastSession.breakMinutes * 60 * 1000;
    const remainingMs = Date.parse(lastSession.endedAt) + totalMs - serverNowMs;
    if (remainingMs > 0) {
      return { name: 'break', totalMs, remainingMs };
    }
  }

  const totalMs = preset.workMinutes * 60 * 1000;
  return { name: 'idle', totalMs, remainingMs: totalMs };
}
