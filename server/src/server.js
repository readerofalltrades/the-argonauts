import { settleExpiredEvents } from './services/sessionService.js';
import { app } from './app.js';
import { env } from './config/env.js';

app.listen(env.port, () => {
  console.log(`API listening on http://localhost:${env.port}`);
});

// Also settle runs for members who have closed the app. Never overlap scans.
async function sweep() {
  try {
    await settleExpiredEvents();
  } catch (error) {
    console.error('Event deadline scan failed', error);
  } finally {
    setTimeout(sweep, 15000).unref();
  }
}
void sweep();
