import { pool } from '../db/pool.js';
import { TIMER_EVENT_ID } from './configRepository.js';

// Session columns from the schema diagram, plus planned_seconds (required by 001_init.sql for the
// ratio), preset_id (005), the round columns (006) and the run and pause columns (009). The preset's name and break come from TimerPreset through the FK.
// eventTitle is the planned event the session was for, or NULL for a plain timer session.
// runEndedAt: a round with more to come also counts as ended once it is scored, or if it has no run
// (made before 009, never scored). v_open_event_runs follows the same rule.
const SESSION_COLUMNS = `
  CAST(s.session_id AS CHAR) AS sessionId,
  CAST(s.user_id AS CHAR)    AS userId,
  CAST(s.event_id AS CHAR)   AS eventId,
  IF(s.event_id <=> ${TIMER_EVENT_ID}, NULL, ev.title) AS eventTitle,
  ev.end_at AS eventDeadline,
  CAST(s.preset_id AS CHAR)  AS presetId,
  p.name             AS presetName,
  p.break_minutes    AS breakMinutes,
  s.rep_number       AS repNumber,
  s.rep_total        AS repTotal,
  CAST(s.run_id AS CHAR) AS runId,
  s.status,
  s.started_at       AS startedAt,
  s.paused_at        AS pausedAt,
  s.paused_seconds   AS pausedSeconds,
  s.ended_at         AS endedAt,
  s.break_ends_at    AS breakEndsAt,
  COALESCE(s.run_ended_at, CASE WHEN s.rep_number < s.rep_total AND (s.run_id IS NULL OR EXISTS (
    SELECT 1 FROM ScoreRecord sr WHERE sr.session_id = s.session_id
  )) THEN s.ended_at END) AS runEndedAt,
  s.planned_seconds  AS plannedSeconds,
  s.completion_ratio AS completionRatio`;

function toSession(row) {
  if (!row) return null;
  return {
    ...row,
    completionRatio: row.completionRatio === null ? null : Number(row.completionRatio),
  };
}

// Pass forUpdate inside a transaction to lock the row until commit.
export async function findActiveSession(userId, conn = pool, { forUpdate = false } = {}) {
  const [rows] = await conn.query(
    `SELECT ${SESSION_COLUMNS} FROM \`Session\` s
     JOIN \`Event\` ev ON ev.event_id = s.event_id
     LEFT JOIN \`TimerPreset\` p ON p.preset_id = s.preset_id
     WHERE s.user_id = ? AND s.status = 'active'${forUpdate ? ' FOR UPDATE OF s' : ''}`,
    [userId],
  );
  return toSession(rows[0]);
}

export async function findUserSession(userId, sessionId, conn = pool, { forUpdate = false } = {}) {
  const [rows] = await conn.query(
    `SELECT ${SESSION_COLUMNS} FROM \`Session\` s
     JOIN \`Event\` ev ON ev.event_id = s.event_id
     LEFT JOIN \`TimerPreset\` p ON p.preset_id = s.preset_id
     WHERE s.session_id = CAST(? AS UNSIGNED) AND s.user_id = ?${forUpdate ? ' FOR UPDATE OF s' : ''}`,
    [sessionId, userId],
  );
  return toSession(rows[0]);
}

export async function findLastEndedSession(userId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT ${SESSION_COLUMNS} FROM \`Session\` s
     JOIN \`Event\` ev ON ev.event_id = s.event_id
     LEFT JOIN \`TimerPreset\` p ON p.preset_id = s.preset_id
     WHERE s.user_id = ? AND s.status <> 'active'
     ORDER BY s.ended_at DESC, s.session_id DESC
     LIMIT 1`,
    [userId],
  );
  return toSession(rows[0]);
}

// Throws ER_DUP_ENTRY if the user already has an active session (uq_session_one_active_per_user).
// runId undefined = the first rep of a new run, whose id becomes the run's id.
export async function insertSession(conn, session) {
  const { userId, eventId, presetId, repNumber, repTotal, runId, startedAt, plannedSeconds } = session;
  const [result] = await conn.query(
    `INSERT INTO \`Session\`
       (user_id, event_id, preset_id, rep_number, rep_total, run_id, status, started_at, planned_seconds)
     VALUES (?, ?, CAST(? AS UNSIGNED), ?, ?, CAST(? AS UNSIGNED), 'active', ?, ?)`,
    [userId, eventId, presetId, repNumber, repTotal, runId ?? null, startedAt, plannedSeconds],
  );
  const sessionId = String(result.insertId);
  if (runId === undefined) {
    await conn.query('UPDATE `Session` SET run_id = session_id WHERE session_id = CAST(? AS UNSIGNED)', [sessionId]);
  }
  return sessionId;
}

// pausedAt null = running again.
export async function setPause(conn, sessionId, { pausedAt, pausedSeconds }) {
  await conn.query(
    `UPDATE \`Session\` SET paused_at = ?, paused_seconds = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status = 'active'`,
    [pausedAt, pausedSeconds, sessionId],
  );
}

export async function markSessionEnded(conn, sessionId, { endedAt, status, completionRatio, pausedSeconds }) {
  const [result] = await conn.query(
    `UPDATE \`Session\`
     SET status = ?, ended_at = ?, completion_ratio = ?, paused_at = NULL, paused_seconds = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status = 'active'`,
    [status, endedAt, completionRatio, pausedSeconds, sessionId],
  );
  return result.affectedRows > 0;
}

// Starts, skips or ends the break after an ended round (see runStateOf).
export async function setBreakEnd(conn, sessionId, breakEndsAt) {
  await conn.query(
    `UPDATE \`Session\` SET break_ends_at = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status = 'completed'`,
    [breakEndsAt, sessionId],
  );
}

// Keeps the first end time if the run was already ended.
export async function markRunEnded(conn, sessionId, endedAt) {
  await conn.query(
    `UPDATE \`Session\` SET run_ended_at = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status <> 'active' AND run_ended_at IS NULL`,
    [endedAt, sessionId],
  );
}

// Hard delete of an ended session with every rep of its run. Their scores stay (ON DELETE SET NULL).
export async function deleteSession(conn, userId, { sessionId, runId }) {
  const [result] = await conn.query(
    `DELETE FROM \`Session\`
     WHERE (session_id = CAST(? AS UNSIGNED) OR run_id = CAST(? AS UNSIGNED))
       AND user_id = ? AND status <> 'active'`,
    [sessionId, runId, userId],
  );
  return result.affectedRows > 0;
}

// Run this inexpensive candidate scan outside the per-member transaction.
// The service rechecks the locked session before awarding any points.
export async function expiredEventUsers() {
  const [rows] = await pool.query(
    `SELECT DISTINCT CAST(r.user_id AS CHAR) AS userId
     FROM v_open_event_runs r JOIN \`Event\` e ON e.event_id = r.event_id
     WHERE e.end_at <= UTC_TIMESTAMP()
       AND (r.status <> 'active' OR r.paused_at IS NOT NULL OR
            TIMESTAMPDIFF(SECOND, r.started_at, UTC_TIMESTAMP()) >= r.planned_seconds + r.paused_seconds)`,
  );
  return rows;
}
