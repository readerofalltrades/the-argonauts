import { pool } from '../db/pool.js';

const PRESET_COLUMNS = `
  CAST(preset_id AS CHAR) AS presetId,
  name,
  work_minutes  AS workMinutes,
  break_minutes AS breakMinutes,
  reps`;

export async function findPresets(userId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT ${PRESET_COLUMNS} FROM \`TimerPreset\` WHERE user_id = ? ORDER BY preset_id`,
    [userId],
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

// Locks the member's User row so concurrent creates/deletes are counted one at a time.
export async function lockUserPresets(userId, conn) {
  await conn.query('SELECT user_id FROM `User` WHERE user_id = ? FOR UPDATE', [userId]);
}

export async function countPresets(userId, conn = pool) {
  const [rows] = await conn.query('SELECT COUNT(*) AS n FROM `TimerPreset` WHERE user_id = ?', [userId]);
  return Number(rows[0].n);
}

export async function insertPreset(userId, { name, workMinutes, breakMinutes, reps }, conn = pool) {
  const [result] = await conn.query(
    `INSERT INTO \`TimerPreset\` (user_id, name, work_minutes, break_minutes, reps) VALUES (?, ?, ?, ?, ?)`,
    [userId, name, workMinutes, breakMinutes, reps],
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
