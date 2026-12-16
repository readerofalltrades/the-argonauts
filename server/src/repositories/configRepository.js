import { pool } from '../db/pool.js';

// The always-open event behind plain timer sessions ("Just focus"). Every session needs an event
// row, but this one is never shown to members as an event. Compare with <=> (it may be missing).
export const TIMER_EVENT_ID =
  "(SELECT CAST(config_value AS UNSIGNED) FROM `Config` WHERE config_key = 'pomodoro.event_id')";

// Config values are JSON; mysql2 parses JSON columns, so this returns a number/object/array.
export async function getConfigValue(key, conn = pool) {
  const [rows] = await conn.query('SELECT config_value FROM `Config` WHERE config_key = ?', [key]);
  return rows.length ? rows[0].config_value : undefined;
}
