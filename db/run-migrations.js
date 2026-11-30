import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../server/src/config/env.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

// MySQL restarts once while initialising a fresh volume, so retry the first connection.
async function connectWithRetry(attempts = 30, delayMs = 1000) {
  const retryable = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST']);
  for (let i = 1; ; i++) {
    try {
      return await mysql.createConnection({ ...env.db, multipleStatements: true });
    } catch (err) {
      if (!retryable.has(err.code) || i >= attempts) throw err;
      console.log(`Waiting for MySQL (${i}/${attempts})...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

const conn = await connectWithRetry();

try {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);

  const [rows] = await conn.query('SELECT filename FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.filename));

  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    console.log(`Applying ${file}...`);
    const sql = await fs.readFile(path.join(dir, file), 'utf8');
    await conn.query(sql);
    await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
  }

  console.log('Migrations up to date.');
} finally {
  await conn.end();
}
