import { pool } from '../db/pool.js';
import { TIMER_EVENT_ID } from './configRepository.js';

// Session columns from the schema diagram, plus planned_seconds (required by 001_init.sql for the
// ratio), preset_id (005) and the round columns (006). The preset's name and break come from TimerPreset through the FK.
// eventTitle is the planned event the session was for, or NULL for a plain timer session.
// hasScore says whether a ScoreRecord points at this session (session ── produces ── score_record).
const SESSION_COLUMNS = `
  CAST(s.session_id AS CHAR) AS sessionId,
  CAST(s.user_id AS CHAR)    AS userId,
  CAST(s.event_id AS CHAR)   AS eventId,
  IF(s.event_id <=> ${TIMER_EVENT_ID}, NULL, ev.title) AS eventTitle,
  CAST(s.preset_id AS CHAR)  AS presetId,
  p.name             AS presetName,
  p.break_minutes    AS breakMinutes,
  s.rep_number       AS repNumber,
  s.rep_total        AS repTotal,
  s.status,
  s.started_at       AS startedAt,
  s.ended_at         AS endedAt,
  s.run_ended_at     AS runEndedAt,
  s.planned_seconds  AS plannedSeconds,
  s.completion_ratio AS completionRatio,
  EXISTS (SELECT 1 FROM \`ScoreRecord\` r WHERE r.session_id = s.session_id) AS hasScore`;

function toSession(row) {
  if (!row) return null;
  return {
    ...row,
    completionRatio: row.completionRatio === null ? null : Number(row.completionRatio),
    hasScore: Boolean(row.hasScore),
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
export async function insertSession(conn, session) {
  const { userId, eventId, presetId, repNumber, repTotal, startedAt, plannedSeconds } = session;
  const [result] = await conn.query(
    `INSERT INTO \`Session\`
       (user_id, event_id, preset_id, rep_number, rep_total, status, started_at, planned_seconds)
     VALUES (?, ?, CAST(? AS UNSIGNED), ?, ?, 'active', ?, ?)`,
    [userId, eventId, presetId, repNumber, repTotal, startedAt, plannedSeconds],
  );
  return String(result.insertId);
}

export async function markSessionEnded(conn, sessionId, { endedAt, status, completionRatio }) {
  const [result] = await conn.query(
    `UPDATE \`Session\`
     SET status = ?, ended_at = ?, completion_ratio = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status = 'active'`,
    [status, endedAt, completionRatio, sessionId],
  );
  return result.affectedRows > 0;
}

// Keeps the first end time if the run was already ended.
export async function markRunEnded(conn, sessionId, endedAt) {
  await conn.query(
    `UPDATE \`Session\` SET run_ended_at = ?
     WHERE session_id = CAST(? AS UNSIGNED) AND status <> 'active' AND run_ended_at IS NULL`,
    [endedAt, sessionId],
  );
}

// Hard delete. fk_score_session (ON DELETE RESTRICT) also refuses this if a score exists.
export async function deleteSession(conn, userId, sessionId) {
  const [result] = await conn.query(
    `DELETE FROM \`Session\`
     WHERE session_id = CAST(? AS UNSIGNED) AND user_id = ? AND status <> 'active'`,
    [sessionId, userId],
  );
  return result.affectedRows > 0;
}
