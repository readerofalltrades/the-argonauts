import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  createPreset,
  deletePreset,
  deleteSession,
  endSession,
  getTimer,
  pauseSession,
  resumeSession,
  skipBreak,
  startBreak,
  startSession,
  stopRun,
  updatePreset,
} from '../controllers/sessionController.js';

// /api/v1/timer: the timer's state and the member's presets (up to 3 per event).
export const timerRoutes = Router();
timerRoutes.get('/', requireAuth, getTimer);
timerRoutes.post('/presets', requireAuth, createPreset);
timerRoutes.put('/presets/:presetId', requireAuth, updatePreset);
timerRoutes.delete('/presets/:presetId', requireAuth, deletePreset);

// /api/v1/sessions: work sessions, started from a preset, for the event it belongs to.
export const sessionRoutes = Router();
sessionRoutes.post('/', requireAuth, startSession);
sessionRoutes.post('/:sessionId/end', requireAuth, endSession);
sessionRoutes.post('/:sessionId/pause', requireAuth, pauseSession);
sessionRoutes.post('/:sessionId/resume', requireAuth, resumeSession);
sessionRoutes.post('/:sessionId/break', requireAuth, startBreak); // nothing starts by itself
sessionRoutes.post('/:sessionId/skip-break', requireAuth, skipBreak); // the next round still waits
sessionRoutes.post('/:sessionId/stop', requireAuth, stopRun); // skip the break, drop rounds left
sessionRoutes.delete('/:sessionId', requireAuth, deleteSession);
