import { pool } from '../db/pool.js';

// Config values are JSON; mysql2 parses JSON columns, so this returns a number/object/array.
export async function getConfigValue(key, conn = pool) {
  const [rows] = await conn.query('SELECT config_value FROM `Config` WHERE config_key = ?', [key]);
  return rows.length ? rows[0].config_value : undefined;
}
