import { pool } from '../db/pool.js';

const PRESET_COLUMNS = `
  CAST(preset_id AS CHAR) AS presetId,
  CAST(event_id AS CHAR)  AS eventId,
  name,
  work_minutes  AS workMinutes,
  break_minutes AS breakMinutes,
  reps`;

// The member's timers for one planned event; eventId null = the "Just focus" timers.
// forUpdate reads the latest committed rows, not the transaction's older snapshot.
export async function findPresets(userId, eventId, conn = pool, { forUpdate = false } = {}) {
  const [rows] = await conn.query(
    `SELECT ${PRESET_COLUMNS} FROM \`TimerPreset\`
     WHERE user_id = ? AND event_id <=> CAST(? AS UNSIGNED)
     ORDER BY preset_id${forUpdate ? ' FOR UPDATE' : ''}`,
    [userId, eventId],
  );
  return rows;
}

export async function findPreset(userId, presetId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT ${PRESET_COLUMNS} FROM \`TimerPreset\`
     WHERE preset_id = CAST(? AS UNSIGNED) AND user_id = ?`,
    [presetId, userId],
  );
  return rows[0] ?? null;
}

// Locks the member's User row so their timer and session changes happen one at a time. Make it the
// transaction's first query: later reads then see everything the previous change committed, and
// all changes lock in the same order (saving a score also locks this row, through its FK).
export async function lockUserPresets(userId, conn) {
  await conn.query('SELECT user_id FROM `User` WHERE user_id = ? FOR UPDATE', [userId]);
}

// Call after lockUserPresets, so the count can't change before the create or delete it guards.
export async function countPresets(userId, eventId, conn) {
  return (await findPresets(userId, eventId, conn, { forUpdate: true })).length;
}

export async function insertPreset(userId, eventId, { name, workMinutes, breakMinutes, reps }, conn = pool) {
  const [result] = await conn.query(
    `INSERT INTO \`TimerPreset\` (user_id, event_id, name, work_minutes, break_minutes, reps)
     VALUES (?, CAST(? AS UNSIGNED), ?, ?, ?, ?)`,
    [userId, eventId, name, workMinutes, breakMinutes, reps],
  );
  return String(result.insertId);
}

export async function updatePreset(userId, presetId, { name, workMinutes, breakMinutes, reps }, conn = pool) {
  const [result] = await conn.query(
    `UPDATE \`TimerPreset\`
     SET name = ?, work_minutes = ?, break_minutes = ?, reps = ?
     WHERE preset_id = CAST(? AS UNSIGNED) AND user_id = ?`,
    [name, workMinutes, breakMinutes, reps, presetId, userId],
  );
  return result.affectedRows > 0;
}

export async function deletePreset(userId, presetId, conn = pool) {
  const [result] = await conn.query(
    'DELETE FROM `TimerPreset` WHERE preset_id = CAST(? AS UNSIGNED) AND user_id = ?',
    [presetId, userId],
  );
  return result.affectedRows > 0;
}
