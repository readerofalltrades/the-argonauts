import { pool } from '../db/pool.js';

const SESSION_COLUMNS = `
  CAST(session_id AS CHAR) AS sessionId,
  CAST(event_id AS CHAR)   AS eventId,
  CAST(preset_id AS CHAR)  AS presetId,
  session_name     AS sessionName,
  status,
  started_at       AS startedAt,
  ended_at         AS endedAt,
  planned_seconds  AS plannedSeconds,
  break_minutes    AS breakMinutes,
  completion_ratio AS completionRatio,
  deleted_at       AS deletedAt`;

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
    `SELECT ${SESSION_COLUMNS} FROM \`Session\`
     WHERE user_id = ? AND status = 'active'${forUpdate ? ' FOR UPDATE' : ''}`,
    [userId],
  );
  return toSession(rows[0]);
}

export async function findUserSession(userId, sessionId, conn = pool, { forUpdate = false } = {}) {
  const [rows] = await conn.query(
    `SELECT ${SESSION_COLUMNS} FROM \`Session\`
     WHERE session_id = CAST(? AS UNSIGNED) AND user_id = ?${forUpdate ? ' FOR UPDATE' : ''}`,
    [sessionId, userId],
  );
  return toSession(rows[0]);
}

// The most recent ended session, deleted or not. A deleted one still counts as "most recent",
// so deleting it never exposes an older session to the timer's delete button.
export async function findLastEndedSession(userId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT ${SESSION_COLUMNS} FROM \`Session\`
     WHERE user_id = ? AND status <> 'active'
     ORDER BY ended_at DESC, session_id DESC
     LIMIT 1`,
    [userId],
  );
  return toSession(rows[0]);
}

// Throws ER_DUP_ENTRY if the user already has an active session (uq_session_one_active_per_user).
export async function insertSession(conn, { userId, eventId, presetId, sessionName, startedAt, plannedSeconds, breakMinutes }) {
  const [result] = await conn.query(
    `INSERT INTO \`Session\` (user_id, event_id, preset_id, session_name, status, started_at, planned_seconds, break_minutes)
     VALUES (?, ?, CAST(? AS UNSIGNED), ?, 'active', ?, ?, ?)`,
    [userId, eventId, presetId, sessionName, startedAt, plannedSeconds, breakMinutes],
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

// Soft delete: wipes the details, keeps everything scoring needs.
export async function markSessionDeleted(conn, sessionId, deletedAt) {
  const [result] = await conn.query(
    `UPDATE \`Session\`
     SET deleted_at = ?, preset_id = NULL, session_name = NULL, tag = NULL
     WHERE session_id = CAST(? AS UNSIGNED) AND status <> 'active' AND deleted_at IS NULL`,
    [deletedAt, sessionId],
  );
  return result.affectedRows > 0;
}
