// Pure scoring rules: no database, no clock reads. Members only ever see their total score.

export const MAX_PAUSE_SECONDS = 20 * 60;

// Seconds of work in one ended rep. Breaks are between reps, and pauses are taken off here.
export function workedSecondsOf({ startedAt, endedAt, pausedSeconds }) {
  return Math.max(0, (endedAt.getTime() - startedAt.getTime()) / 1000 - pausedSeconds);
}

// Points for every rep of one finished or abandoned run, in the same order. 1 point per second:
//   paused for more than 20 minutes in total   0
//   the whole run was completed                all of it
//   this rep was completed, the run was not    2/3
//   this rep was ended early                   1/3
// A single session is a run of one rep, so it gets either all of it or 1/3.
export function scoreRun(reps) {
  const runCompleted = reps.length === reps[0]?.repTotal && reps.every((rep) => rep.status === 'completed');

  return reps.map((rep) => {
    if (rep.pausedSeconds > MAX_PAUSE_SECONDS) return 0;
    const worked = workedSecondsOf(rep);
    if (runCompleted) return worked;
    return Math.floor((worked * (rep.status === 'completed' ? 2 : 1)) / 3);
  });
}
