import path from 'node:path';
import express from 'express';

// Serves the built React site next to the API, so both share one address and one login cookie.
// Call it after the API routes: whatever reaches it is a page, a file, or an unknown API path.
export function serveClientSite(app, dir) {
  // Without this, a mistyped API path would answer 200 with the site's HTML.
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

  // Vite puts a content hash in these names, so a file never changes and can be cached for good.
  // A missing one is a 404: a page opened before an update must not get HTML in place of a script.
  app.use('/assets', express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use('/assets', (_req, res) => res.status(404).end());

  app.use(express.static(dir, { index: false }));

  // React Router owns the other paths, so refreshing /timer needs the same page as /.
  // no-cache makes browsers check for a new version on every visit.
  app.get('/{*path}', (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: dir });
  });
}
