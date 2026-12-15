import { withTransaction } from '../db/withTransaction.js';
import { getConfigValue } from '../repositories/configRepository.js';
import { findEventPhase, joinEvent } from '../repositories/eventParticipantRepository.js';
import { findOngoingPlans } from '../repositories/eventRepository.js';
import * as sessionRepository from '../repositories/sessionRepository.js';
import * as presetRepository from '../repositories/timerPresetRepository.js';
import {
  DEFAULT_PRESET,
  FALLBACK_MAX_WORK_MINUTES,
  MAX_NAME_LENGTH,
  MAX_PRESETS,
  MAX_REPS,
  MIN_WORK_MINUTES,
  canContinueRun,
  canDeleteSession,
  computeSessionEnd,
  isPastPlannedEnd,
  isValidWorkMinutes,
  runStateOf,
  toWholeSecond,
  validatePreset,
} from './sessionRules.js';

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

// Which event a new session belongs to: one of the member's own ongoing events, or, without an
// eventId, the always-open timer event that everyone joins automatically.
async function resolveEvent(conn, userId, eventId) {
  const timerEventId = await getPomodoroEventId(conn);
  if (!eventId || eventId === timerEventId) {
    if (!timerEventId) throw new SessionError(503, 'pomodoro_not_configured');
    if ((await findEventPhase(timerEventId, conn)) !== 'ongoing') {
      throw new SessionError(409, 'event_not_ongoing');
    }
    await joinEvent(timerEventId, userId, conn);
    return { eventId: timerEventId, eventTitle: null };
  }

  const plan = (await findOngoingPlans(userId, conn)).find((event) => event.eventId === eventId);
  if (!plan) throw new SessionError(409, 'event_not_available');
  return { eventId, eventTitle: plan.title };
}

// The single place a session ends, whether the user pressed End, the timer ran out, or it was
// found past its planned end. Scoring (next level) hooks in here, inside the same transaction.
async function finishSession(conn, session, now) {
  const end = computeSessionEnd({ ...session, now });
  await sessionRepository.markSessionEnded(conn, session.sessionId, end);
  return { ...session, ...end };
}

// Stuck-session rule: an active session past its planned end is closed as completed at that end.
// Runs lazily on every timer read and write, so no background job is needed.
async function finishIfExpired(conn, userId, now) {
  const active = await sessionRepository.findActiveSession(userId, conn, { forUpdate: true });
  if (active && isPastPlannedEnd(active, now)) {
    await finishSession(conn, active, now);
    return null;
  }
  return active;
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

// Every member has at least one preset; the first one is created the first time it is needed.
async function getOrCreatePresets(conn, userId) {
  const presets = await presetRepository.findPresets(userId, conn);
  if (presets.length > 0) return presets;

  await presetRepository.lockUserPresets(userId, conn);
  if ((await presetRepository.countPresets(userId, conn)) === 0) {
    await presetRepository.insertPreset(userId, DEFAULT_PRESET, conn);
  }
  return presetRepository.findPresets(userId, conn);
}

export async function getTimerState(userId) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    const activeSession = await finishIfExpired(conn, userId, now);
    const presets = await getOrCreatePresets(conn, userId);
    const maxWorkMinutes = await getMaxWorkMinutes(conn);
    const pomodoroEventId = await getPomodoroEventId(conn);
    const phase = pomodoroEventId ? await findEventPhase(pomodoroEventId, conn) : null;
    const last = await sessionRepository.findLastEndedSession(userId, conn);
    const plans = await findOngoingPlans(userId, conn);

    return {
      serverNow: new Date(),
      available: phase === 'ongoing',
      presets,
      limits: { minWorkMinutes: MIN_WORK_MINUTES, maxWorkMinutes, maxPresets: MAX_PRESETS, maxNameLength: MAX_NAME_LENGTH, maxReps: MAX_REPS },
      events: plans.map(({ eventId, title, goalMinutes, loggedSeconds }) => ({
        eventId, title, goalMinutes, loggedSeconds,
      })),
      activeSession,
      lastSession: last && { ...last, canDelete: canDeleteSession(last) },
    };
  });
}

export async function createPreset(userId, preset) {
  return withTransaction(async (conn) => {
    const error = validatePreset(preset, await getMaxWorkMinutes(conn));
    if (error) throw new SessionError(400, error);

    await presetRepository.lockUserPresets(userId, conn);
    if ((await presetRepository.countPresets(userId, conn)) >= MAX_PRESETS) {
      throw new SessionError(409, 'preset_limit_reached');
    }

    const presetId = await presetRepository.insertPreset(userId, preset, conn);
    return { presetId, ...preset };
  });
}

// Editing a timer that still has rounds waiting drops those rounds; the next start is round 1.
export async function updatePreset(userId, presetId, preset) {
  return withTransaction(async (conn) => {
    const error = validatePreset(preset, await getMaxWorkMinutes(conn));
    if (error) throw new SessionError(400, error);

    const last = await requirePresetFree(conn, userId, presetId);

    if (!(await presetRepository.updatePreset(userId, presetId, preset, conn))) {
      throw new SessionError(404, 'preset_not_found');
    }
    const now = toWholeSecond(Date.now());
    if (last?.presetId === String(presetId) && runStateOf(last, now) === 'waiting') {
      await sessionRepository.markRunEnded(conn, last.sessionId, now);
    }
    return { presetId: String(presetId), ...preset };
  });
}

// Closing a preset keeps its past sessions; their preset_id becomes NULL (ON DELETE SET NULL).
export async function deletePreset(userId, presetId) {
  return withTransaction(async (conn) => {
    await presetRepository.lockUserPresets(userId, conn);
    if (!(await presetRepository.findPreset(userId, presetId, conn))) {
      throw new SessionError(404, 'preset_not_found');
    }
    if ((await presetRepository.countPresets(userId, conn)) <= 1) {
      throw new SessionError(409, 'last_preset');
    }
    await requirePresetFree(conn, userId, presetId);

    await presetRepository.deletePreset(userId, presetId, conn);
  });
}

// Starts a work session from one of the member's presets, for a planned event (eventId) or for
// none. With continueSessionId it is the round after that session, for the same event.
export async function startSession(userId, { presetId, eventId = null, continueSessionId = null }) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    // Two open tabs can both start the next round at the same moment; take them one at a time.
    await presetRepository.lockUserPresets(userId, conn);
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
    if (continueSessionId) {
      if (last?.sessionId !== continueSessionId || !canContinueRun(last, preset.presetId, now)) {
        throw new SessionError(409, 'round_not_available');
      }
      repNumber = last.repNumber + 1;
      repTotal = last.repTotal;
    } else if (runStateOf(last, now) === 'break') {
      throw new SessionError(409, 'break_in_progress');
    }

    const event = await resolveEvent(conn, userId, continueSessionId ? last.eventId : eventId);

    const session = {
      userId: String(userId),
      ...event,
      presetId: preset.presetId,
      repNumber,
      repTotal,
      startedAt: now,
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
      hasScore: false,
    };
  });
}

// Ending an already-ended session returns it unchanged, so the "timer reached zero" call and
// the lazy expiry can race without an error.
export async function endSession(userId, sessionId) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status !== 'active') return session;

    return finishSession(conn, session, now);
  });
}

// Ends a run during or after a break: skips the break and drops any rounds left. The rounds
// already done stay. Repeating the call changes nothing.
export async function stopRun(userId, sessionId) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status === 'active') throw new SessionError(409, 'session_active');

    await sessionRepository.markRunEnded(conn, sessionId, now);
    return { ...session, runEndedAt: session.runEndedAt ?? now };
  });
}

// Hard-deletes one of the member's ended sessions, unless it already has a score.
export async function deleteSession(userId, sessionId) {
  return withTransaction(async (conn) => {
    const session = await sessionRepository.findUserSession(userId, sessionId, conn, { forUpdate: true });
    if (!session) throw new SessionError(404, 'session_not_found');
    if (session.status === 'active') throw new SessionError(409, 'session_active');
    if (!canDeleteSession(session)) throw new SessionError(409, 'session_has_score');

    try {
      await sessionRepository.deleteSession(conn, userId, sessionId);
    } catch (err) {
      // A score was awarded between our check and the delete.
      if (err.code === 'ER_ROW_IS_REFERENCED_2') throw new SessionError(409, 'session_has_score');
      throw err;
    }
  });
}
