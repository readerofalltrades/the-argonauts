import { z } from 'zod';
import * as sessionService from '../services/sessionService.js';
import { MAX_NAME_LENGTH, MAX_REPS, toClientSession } from '../services/sessionRules.js';

const MAX_ID = 18446744073709551615n;

function isValidId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= MAX_ID;
}

const presetBody = z
  .object({
    name: z.string().trim().min(1).max(MAX_NAME_LENGTH),
    workMinutes: z.number().int().min(1),
    breakMinutes: z.number().int().min(0),
    reps: z.number().int().min(1).max(MAX_REPS),
  })
  .refine(({ workMinutes, breakMinutes }) => breakMinutes <= workMinutes, {
    path: ['breakMinutes'],
    message: 'Break cannot be longer than the work time.',
  });

// Which event a new timer is for; null or missing = "Just focus".
const presetEvent = z.object({ eventId: z.string().refine(isValidId).nullish() });

const startBody = z.object({
  presetId: z.string().refine(isValidId),
  continueSessionId: z.string().refine(isValidId).optional(), // start the round after this session
});

// Turns expected service failures into JSON responses; anything else goes to Express.
async function respond(res, work) {
  try {
    await work();
  } catch (err) {
    if (err instanceof sessionService.SessionError) {
      return res.status(err.status).json({ error: err.code });
    }
    throw err;
  }
}

function badId(res, param) {
  return res.status(400).json({ error: `invalid_${param}` });
}

export async function getTimer(req, res) {
  res.set('Cache-Control', 'no-store');
  // ?event=<id> or ?event=focus; without it the service picks the event last worked on.
  const { event } = req.query;
  if (event !== undefined && event !== 'focus' && !isValidId(event)) return badId(res, 'event_id');
  await respond(res, async () => {
    const state = await sessionService.getTimerState(req.user.user_id, event === 'focus' ? null : event);
    res.json({
      ...state,
      activeSession: toClientSession(state.activeSession),
      lastSession: toClientSession(state.lastSession),
    });
  });
}

export async function createPreset(req, res) {
  const parsed = presetBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_preset', issues: parsed.error.issues });
  }
  const target = presetEvent.safeParse(req.body);
  if (!target.success) return badId(res, 'event_id');
  await respond(res, async () => {
    const preset = await sessionService.createPreset(req.user.user_id, target.data.eventId ?? null, parsed.data);
    res.status(201).json({ preset });
  });
}

export async function updatePreset(req, res) {
  if (!isValidId(req.params.presetId)) return badId(res, 'preset_id');
  const parsed = presetBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_preset', issues: parsed.error.issues });
  }
  await respond(res, async () => {
    const preset = await sessionService.updatePreset(req.user.user_id, req.params.presetId, parsed.data);
    res.json({ preset });
  });
}

export async function deletePreset(req, res) {
  if (!isValidId(req.params.presetId)) return badId(res, 'preset_id');
  await respond(res, async () => {
    await sessionService.deletePreset(req.user.user_id, req.params.presetId);
    res.status(204).end();
  });
}

export async function startSession(req, res) {
  const parsed = startBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    return badId(res, parsed.error.issues[0].path[0] === 'continueSessionId' ? 'session_id' : 'preset_id');
  }
  await respond(res, async () => {
    const session = await sessionService.startSession(req.user.user_id, parsed.data);
    res.status(201).json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function endSession(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.endSession(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function pauseSession(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.pauseSession(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function resumeSession(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.resumeSession(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function startBreak(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.startBreak(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function skipBreak(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.skipBreak(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function stopRun(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    const session = await sessionService.stopRun(req.user.user_id, req.params.sessionId);
    res.json({ session: toClientSession(session), serverNow: new Date() });
  });
}

export async function deleteSession(req, res) {
  if (!isValidId(req.params.sessionId)) return badId(res, 'session_id');
  await respond(res, async () => {
    await sessionService.deleteSession(req.user.user_id, req.params.sessionId);
    res.status(204).end();
  });
}
