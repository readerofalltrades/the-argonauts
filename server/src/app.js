import express from 'express';
import { pool } from './db/pool.js';

export const app = express();

app.use(express.json());

app.get('/api/v1/health', async (_req, res) => {
  const [rows] = await pool.query('SELECT 1 AS ok');
  res.json({ status: 'ok', db: rows[0].ok === 1 });
});
