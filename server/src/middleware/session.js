import session from 'express-session';
import MySQLStoreFactory from 'express-mysql-session';
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';

const MySQLStore = MySQLStoreFactory(session);

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const store = new MySQLStore(
  {
    createDatabaseTable: false, // table comes from 001_init.sql
    schema: {
      tableName: 'http_sessions',
      columnNames: { session_id: 'session_id', expires: 'expires', data: 'data' },
    },
    expiration: SEVEN_DAYS_MS,
    clearExpired: true,
    checkExpirationInterval: 15 * 60 * 1000,
  },
  pool,
);

export const sessionMiddleware = session({
  name: 'argo.sid',
  secret: env.sessionSecret,
  store,
  resave: false,
  saveUninitialized: false, // no cookie or DB row until someone logs in
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: 'auto', // HTTPS-only when signed in over HTTPS; plain HTTP works on localhost
    maxAge: SEVEN_DAYS_MS,
  },
});
