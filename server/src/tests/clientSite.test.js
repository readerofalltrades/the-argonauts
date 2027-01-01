import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';
import { serveClientSite } from '../middleware/clientSite.js';

let dir;
let server;
let base;

// A tiny stand-in for client/dist, so the test needs neither a build nor a database.
before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'argonauts-site-'));
  await mkdir(path.join(dir, 'assets'));
  await writeFile(path.join(dir, 'index.html'), '<title>The Argonauts</title>');
  await writeFile(path.join(dir, 'argonauts.svg'), '<svg/>');
  await writeFile(path.join(dir, 'assets', 'index-abc123.js'), 'export {};');

  const app = express();
  app.get('/api/v1/health', (_req, res) => res.json({ status: 'ok' }));
  serveClientSite(app, dir);
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(dir, { recursive: true });
});

test('every page address returns the site, so refreshing a page works', async () => {
  for (const page of ['/', '/timer', '/events/12']) {
    const res = await fetch(base + page);
    assert.equal(res.status, 200, page);
    assert.match(await res.text(), /The Argonauts/);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
  }
});

test('the API still answers, and an unknown API path is a JSON 404, not the site', async () => {
  assert.deepEqual(await (await fetch(`${base}/api/v1/health`)).json(), { status: 'ok' });
  for (const method of ['GET', 'POST']) {
    const res = await fetch(`${base}/api/v1/nope`, { method });
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'not_found' });
  }
});

test('built files are cached, and a file from an older build is a 404', async () => {
  const script = await fetch(`${base}/assets/index-abc123.js`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get('cache-control'), /immutable/);
  assert.equal((await fetch(`${base}/assets/index-old.js`)).status, 404);
  assert.match((await fetch(`${base}/argonauts.svg`)).headers.get('content-type'), /svg/);
});
