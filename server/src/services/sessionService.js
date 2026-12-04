import { withTransaction } from '../db/withTransaction.js';
import { getConfigValue } from '../repositories/configRepository.js';
import { findEventPhase, joinEvent } from '../repositories/eventParticipantRepository.js';
import * as sessionRepository from '../repositories/sessionRepository.js';
import * as presetRepository from '../repositories/timerPresetRepository.js';
import {
  DEFAULT_PRESET,
  FALLBACK_MAX_WORK_MINUTES,
  MAX_NAME_LENGTH,
  MAX_PRESETS,
  MIN_WORK_MINUTES,
  canDeleteSession,
  computeSessionEnd,
  isPastPlannedEnd,
  isValidWorkMinutes,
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

    return {
      serverNow: new Date(),
      available: phase === 'ongoing',
      presets,
      limits: { minWorkMinutes: MIN_WORK_MINUTES, maxWorkMinutes, maxPresets: MAX_PRESETS, maxNameLength: MAX_NAME_LENGTH },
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

// A preset can't change while its session runs: the card shows the preset's name and break.
export async function updatePreset(userId, presetId, preset) {
  return withTransaction(async (conn) => {
    const error = validatePreset(preset, await getMaxWorkMinutes(conn));
    if (error) throw new SessionError(400, error);

    const active = await sessionRepository.findActiveSession(userId, conn);
    if (active?.presetId === String(presetId)) throw new SessionError(409, 'preset_in_use');

    if (!(await presetRepository.updatePreset(userId, presetId, preset, conn))) {
      throw new SessionError(404, 'preset_not_found');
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
    const active = await sessionRepository.findActiveSession(userId, conn);
    if (active?.presetId === String(presetId)) throw new SessionError(409, 'preset_in_use');

    await presetRepository.deletePreset(userId, presetId, conn);
  });
}

// Starts a Pomodoro session from one of the member's presets.
export async function startPomodoroSession(userId, presetId) {
  const now = toWholeSecond(Date.now());

  return withTransaction(async (conn) => {
    if (await finishIfExpired(conn, userId, now)) {
      throw new SessionError(409, 'session_already_active');
    }

    const eventId = await getPomodoroEventId(conn);
    if (!eventId) throw new SessionError(503, 'pomodoro_not_configured');
    if ((await findEventPhase(eventId, conn)) !== 'ongoing') {
      throw new SessionError(409, 'event_not_ongoing');
    }

    const preset = await presetRepository.findPreset(userId, presetId, conn);
    if (!preset) throw new SessionError(404, 'preset_not_found');
    // The max may have been lowered in Config after this preset was saved.
    if (!isValidWorkMinutes(preset.workMinutes, await getMaxWorkMinutes(conn))) {
      throw new SessionError(409, 'work_out_of_range');
    }

    await joinEvent(eventId, userId, conn);

    const session = {
      userId: String(userId),
      eventId,
      presetId: preset.presetId,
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
