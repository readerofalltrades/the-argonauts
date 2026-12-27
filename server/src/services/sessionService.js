import { withTransaction } from '../db/withTransaction.js';
import { getConfigValue } from '../repositories/configRepository.js';
import { findEventPhase, joinEvent } from '../repositories/eventParticipantRepository.js';
import { findOngoingPlans, lockEligiblePlan } from '../repositories/eventRepository.js';
import * as scoreRepository from '../repositories/scoreRepository.js';
import * as sessionRepository from '../repositories/sessionRepository.js';
import * as presetRepository from '../repositories/timerPresetRepository.js';
import { scoreRun, withStreakBonus } from './scoreRules.js';
import {
  DEFAULT_PRESET,
  FALLBACK_MAX_WORK_MINUTES,
  MAX_NAME_LENGTH,
  MAX_PRESETS,
  MAX_REPS,
  MIN_WORK_MINUTES,
  breakEndFor,
  canContinueRun,
  canDeleteSession,
  computeSessionEnd,
  automaticEnd,
  deadlinePassed,
  isValidWorkMinutes,
  runStateOf,
  toWholeSecond,
  totalPausedSeconds,
  validatePreset,
} from './sessionRules.js';
import { recordWork, streakBonusDays } from './streakService.js';

// Expected failures; the controller turns these into HTTP responses.
export class SessionError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function getMaxWorkMinutes(conn) {
  const value = await getConfigValue('session.max_planned_minutes', conn);
  return Number.isInteger(value) && value >= MIN_WORK_MINUTES ? value : FALLBACK_MAX_WORK_MINUTES;
}

async function getPomodoroEventId(conn) {
  const value = await getConfigValue('pomodoro.event_id', conn);
  return value === undefined || value === null ? null : String(value);
}

// Which event a timer's session belongs to: the planned event the timer was made for, or, for a
// "Just focus" timer (eventId null), the always-open timer event that everyone joins automatically.
async function resolveEvent(conn, userId, eventId) {
  if (!eventId) {
    const timerEventId = await getPomodoroEventId(conn);
    if (!timerEventId) throw new SessionError(503, 'pomodoro_not_configured');
    if ((await findEventPhase(timerEventId, conn)) !== 'ongoing') {
      throw new SessionError(409, 'event_not_ongoing');
    }
    await joinEvent(timerEventId, userId, conn);
    return { eventId: timerEventId, eventTitle: null };
  }

  const plan = await requirePlan(conn, userId, eventId);
  return { eventId, eventTitle: plan.title };
}

async function requirePlan(conn, userId, eventId) {
  const plan = await lockEligiblePlan(userId, eventId, conn);
  if (!plan) throw new SessionError(409, 'event_not_available');
  return plan;
}

// Scores every rep of a run, once nothing more can be added to it. Calling it again changes nothing.
async function scoreFinishedRun(conn, userId, runId) {
  if (!runId) return; // made before scoring existed
  const reps = await scoreRepository.findRunReps(conn, userId, runId);
  if (reps.some((rep) => rep.hasScore || rep.status === 'active')) return;

  const seasonId = await scoreRepository.findScoringSeason(conn);
  if (!seasonId) throw new SessionError(503, 'season_not_configured');

  const streakDays = await streakBonusDays(conn, userId);
  const points = scoreRun(reps).map((base) => withStreakBonus(base, streakDays));
  for (const [i, { sessionId, completionRatio }] of reps.entries()) {
    await scoreRepository.insertScore(conn, { userId, sessionId, seasonId, points: points[i], completionRatio });
  }
}

// Drops the reps still left after `last`, the member's latest ended session, and scores the run.
async function closeRun(conn, userId, last, now) {
  await sessionRepository.markRunEnded(conn, last.sessionId, now);
  await scoreFinishedRun(conn, userId, last.runId);
}

// The single place a session ends, whether the user pressed End, the timer ran out, or it was
// found past its planned end. A completed rep with more to come is scored later, with its run.
async function finishSession(conn, userId, session, now) {
  const end = computeSessionEnd(session, automaticEnd(session, now) ?? now);
  await sessionRepository.markSessionEnded(conn, session.sessionId, end);
  await recordWork(conn, userId, session.startedAt);
  if (end.status !== 'completed' || session.repNumber === session.repTotal) {
    await scoreFinishedRun(conn, userId, session.runId);
  } else if (deadlinePassed(session, now)) {
    await closeRun(conn, userId, session, now);
    return { ...session, ...end, runEndedAt: now };
  }
  return { ...session, ...end };
}

// Caller holds the User lock. After an active rep finishes, re-read the
// latest rep so a deadline during a break or a waiting period also settles.
async function finishIfExpired(conn, userId, now) {
  const active = await sessionRepository.findActiveSession(userId, conn, { forUpdate: true });
  if (active) {
    if (!automaticEnd(active, now)) return active;
    await finishSession(conn, userId, active, now);
  }
  const last = await sessionRepository.findLastEndedSession(userId, conn);
  if (deadlinePassed(last, now) && runStateOf(last, now) !== 'none') {
    await closeRun(conn, userId, last, now);
  }
  return null;
}

export async function closeExpiredSession(userId) {
  await withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    await finishIfExpired(conn, userId, toWholeSecond(Date.now()));
  });
}

export async function settleExpiredEvents() {
  for (const { userId } of await sessionRepository.expiredEventUsers()) {
    try {
      await closeExpiredSession(userId);
    } catch (error) {
      console.error('Event run settlement failed', error);
    }
  }
}

// A timer can't be edited or deleted while its session runs or during the break after it:
// the card shows its name, break and reps. Returns the last ended session for further checks.
async function requirePresetFree(conn, userId, presetId) {
  const active = await sessionRepository.findActiveSession(userId, conn);
  if (active?.presetId === String(presetId)) throw new SessionError(409, 'preset_in_use');

  const last = await sessionRepository.findLastEndedSession(userId, conn);
  if (last?.presetId === String(presetId) && runStateOf(last, toWholeSecond(Date.now())) === 'break') {
    throw new SessionError(409, 'preset_in_use');
  }
  return last;
}

// Every event, and "Just focus", has at least one timer; the first is created when it is needed.
async function getOrCreatePresets(conn, userId, eventId) {
  const presets = await presetRepository.findPresets(userId, eventId, conn);
  if (presets.length > 0) return presets;

  await presetRepository.lockUserPresets(userId, conn);
  if ((await presetRepository.countPresets(userId, eventId, conn)) === 0) {
    await presetRepository.insertPreset(userId, eventId, DEFAULT_PRESET, conn);
  }
  return presetRepository.findPresets(userId, eventId, conn, { forUpdate: true });
}

// Which event's timers to show. A running session or break always wins, so it can't be hidden.
// Then the event asked for (null = "Just focus"), or by default the one last worked on.
function selectEvent({ requested, running, last, events }) {
  const eventOf = (session) => (session?.eventTitle == null ? null : session.eventId);
  if (running) return eventOf(running);
  const wanted = requested === undefined ? eventOf(last) : requested;
  return events.some(({ eventId }) => eventId === wanted) ? wanted : null;
}

export async function getTimerState(userId, requestedEventId) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const now = toWholeSecond(Date.now());
    const activeSession = await finishIfExpired(conn, userId, now);
    const maxWorkMinutes = await getMaxWorkMinutes(conn);
    const pomodoroEventId = await getPomodoroEventId(conn);
    const phase = pomodoroEventId ? await findEventPhase(pomodoroEventId, conn) : null;
    const last = await sessionRepository.findLastEndedSession(userId, conn);
    const events = await findOngoingPlans(userId, conn);

    const running = activeSession ?? (runStateOf(last, now) === 'break' ? last : null);
    const selectedEventId = selectEvent({ requested: requestedEventId, running, last, events });
    // The deadline can pass while the last session is still running; keep its name on screen.
    if (selectedEventId && !events.some(({ eventId }) => eventId === selectedEventId)) {
      events.push({ eventId: selectedEventId, title: running.eventTitle, finishing: true });
    }
    const presets = await getOrCreatePresets(conn, userId, selectedEventId);

    return {
      serverNow: new Date(),
      available: phase === 'ongoing',
      presets,
      limits: { minWorkMinutes: MIN_WORK_MINUTES, maxWorkMinutes, maxPresets: MAX_PRESETS, maxNameLength: MAX_NAME_LENGTH, maxReps: MAX_REPS },
      events,
      selectedEventId,
      activeSession,
      lastSession: last && { ...last, canDelete: canDeleteSession(last) },
    };
  });
}

// eventId null adds a "Just focus" timer. The limit is per event.
export async function createPreset(userId, eventId, preset) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const error = validatePreset(preset, await getMaxWorkMinutes(conn));
    if (error) throw new SessionError(400, error);

    if (eventId) await requirePlan(conn, userId, eventId);
    if ((await presetRepository.countPresets(userId, eventId, conn)) >= MAX_PRESETS) {
      throw new SessionError(409, 'preset_limit_reached');
    }

    const presetId = await presetRepository.insertPreset(userId, eventId, preset, conn);
    return { presetId, eventId, ...preset };
  });
}

// Editing a timer that still has rounds waiting drops those rounds; the next start is round 1.
export async function updatePreset(userId, presetId, preset) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const error = validatePreset(preset, await getMaxWorkMinutes(conn));
    if (error) throw new SessionError(400, error);

    const target = await presetRepository.findPreset(userId, presetId, conn);
    if (!target) throw new SessionError(404, 'preset_not_found');
    if (target.eventId) await requirePlan(conn, userId, target.eventId);
    const last = await requirePresetFree(conn, userId, presetId);

    if (!(await presetRepository.updatePreset(userId, presetId, preset, conn))) {
      throw new SessionError(404, 'preset_not_found');
    }
    const now = toWholeSecond(Date.now());
    if (last?.presetId === String(presetId) && runStateOf(last, now) === 'waiting') {
      await closeRun(conn, userId, last, now);
    }
    return { presetId: String(presetId), ...preset };
  });
}

// Closing a preset keeps its past sessions; their preset_id becomes NULL (ON DELETE SET NULL).
export async function deletePreset(userId, presetId) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const preset = await presetRepository.findPreset(userId, presetId, conn);
    if (!preset) throw new SessionError(404, 'preset_not_found');
    if (preset.eventId) await requirePlan(conn, userId, preset.eventId);
    if ((await presetRepository.countPresets(userId, preset.eventId, conn)) <= 1) {
      throw new SessionError(409, 'last_preset');
    }
    const last = await requirePresetFree(conn, userId, presetId);
    const now = toWholeSecond(Date.now());
    if (last?.presetId === String(presetId) && runStateOf(last, now) === 'waiting') {
      await closeRun(conn, userId, last, now);
    }

    await presetRepository.deletePreset(userId, presetId, conn);
  });
}

// Starts a work session from one of the member's timers, for the event that timer belongs to.
// With continueSessionId it is the round after that session.
export async function startSession(userId, { presetId, continueSessionId = null }) {
  return withTransaction(async (conn) => {
    // Two open tabs can both start the next round at the same moment; take them one at a time.
    await presetRepository.lockUserPresets(userId, conn);
    const now = toWholeSecond(Date.now());
    if (await finishIfExpired(conn, userId, now)) {
      throw new SessionError(409, 'session_already_active');
    }

    const preset = await presetRepository.findPreset(userId, presetId, conn);
    if (!preset) throw new SessionError(404, 'preset_not_found');
    // The max may have been lowered in Config after this preset was saved.
    if (!isValidWorkMinutes(preset.workMinutes, await getMaxWorkMinutes(conn))) {
      throw new SessionError(409, 'work_out_of_range');
    }

    const last = await sessionRepository.findLastEndedSession(userId, conn);
    let repNumber = 1;
    let repTotal = preset.reps;
    let runId; // undefined = a new run
    if (continueSessionId) {
      if (last?.sessionId !== continueSessionId || !canContinueRun(last, preset.presetId, now)) {
        throw new SessionError(409, 'round_not_available');
      }
      repNumber = last.repNumber + 1;
      repTotal = last.repTotal;
      runId = last.runId;
    } else if (runStateOf(last, now) === 'break') {
      throw new SessionError(409, 'break_in_progress');
    } else if (runStateOf(last, now) === 'waiting') {
      await closeRun(conn, userId, last, now); // a fresh start replaces the unfinished run
    }

    const event = await resolveEvent(conn, userId, preset.eventId);

    const session = {
      userId: String(userId),
      ...event,
      presetId: preset.presetId,
      repNumber,
      repTotal,
      runId,
      startedAt: now,
      pausedAt: null,
      pausedSeconds: 0,
      plannedSeconds: preset.workMinutes * 60,
    };
    let sessionId;
    try {
      sessionId = await sessionRepository.insertSession(conn, session);
    } catch (err) {
      // A parallel request started one between our check and the insert.
      if (err.code === 'ER_DUP_ENTRY') throw new SessionError(409, 'session_already_active');
      throw err;
    }

    return {
      sessionId,
      ...session,
      presetName: preset.name,
      breakMinutes: preset.breakMinutes,
      status: 'active',
      endedAt: null,
      runEndedAt: null,
      completionRatio: null,
    };
  });
}

// Ending an already-ended session returns it unchanged, so the "timer reached zero" call and
// the lazy expiry can race without an error.
export async function endSession(userId, sessionId) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const now = toWholeSecond(Date.now());
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status !== 'active') return session;

    return finishSession(conn, userId, session, now);
  });
}

// Stops or restarts the countdown. Repeating a call changes nothing, so two tabs can't add up the
// same pause twice. A session whose time ran out before the call is ended instead.
async function changePause(userId, sessionId, paused) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const now = toWholeSecond(Date.now());
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status !== 'active') throw new SessionError(409, 'session_not_active');
    if (automaticEnd(session, now)) return finishSession(conn, userId, session, now);
    if (paused && deadlinePassed(session, now)) throw new SessionError(409, 'event_not_available');
    if (Boolean(session.pausedAt) === paused) return session;

    const pause = { pausedAt: paused ? now : null, pausedSeconds: totalPausedSeconds(session, now) };
    await sessionRepository.setPause(conn, sessionId, pause);
    return { ...session, ...pause };
  });
}

export const pauseSession = (userId, sessionId) => changePause(userId, sessionId, true);
export const resumeSession = (userId, sessionId) => changePause(userId, sessionId, false);

// Starts or skips the break after the member's latest round. Nothing starts by itself: after the
// break (or a skip) the next round waits for the member. Only the latest round has a break.
async function changeBreak(userId, sessionId, skip) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const now = toWholeSecond(Date.now());
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    // A stale tab may name an earlier round; only the latest ended one has a break.
    const last = await sessionRepository.findLastEndedSession(userId, conn);
    const active = await sessionRepository.findActiveSession(userId, conn);
    if (active || last.sessionId !== session.sessionId) throw new SessionError(409, 'break_not_available');

    if (deadlinePassed(session, now) && runStateOf(session, now) !== 'none') {
      await closeRun(conn, userId, session, now);
      return { ...session, runEndedAt: now };
    }
    const { error, breakEndsAt } = breakEndFor(session, now, { skip });
    if (error) throw new SessionError(409, error);
    await sessionRepository.setBreakEnd(conn, session.sessionId, breakEndsAt);
    return { ...session, breakEndsAt };
  });
}

export const startBreak = (userId, sessionId) => changeBreak(userId, sessionId, false);
export const skipBreak = (userId, sessionId) => changeBreak(userId, sessionId, true);

// Ends a run during or after a break: skips the break and drops any rounds left. The rounds
// already done stay. Repeating the call changes nothing.
export async function stopRun(userId, sessionId) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status === 'active') throw new SessionError(409, 'session_active');
    // A stale tab may name an earlier rep; only the latest one can end its run.
    const last = await sessionRepository.findLastEndedSession(userId, conn);
    const active = await sessionRepository.findActiveSession(userId, conn);
    if (active || last.sessionId !== session.sessionId) return session;

    await closeRun(conn, userId, session, now);
    return { ...session, runEndedAt: session.runEndedAt ?? now };
  });
}

// Hard-deletes one of the member's ended sessions with all its reps. The score it earned stays, so
// a run that wasn't scored yet is scored first.
export async function deleteSession(userId, sessionId) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    const active = await sessionRepository.findActiveSession(userId, conn);
    const runIsActive = session.runId !== null && active?.runId === session.runId;
    if (runIsActive || !canDeleteSession(session)) throw new SessionError(409, 'session_active');

    await scoreFinishedRun(conn, userId, session.runId);
    await sessionRepository.deleteSession(conn, userId, session);
  });
}
