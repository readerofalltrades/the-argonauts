import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  changeGeneralEventMembership,
  createEvent,
  findVisibleEventById,
  findVisibleEvents,
  getEventCreationOptions,
  removeEvent,
  updateEvent,
} from '../repositories/eventRepository.js';
import { z } from 'zod';

const MAX_EVENT_ID = 18446744073709551615n;

function isValidEventId(value) {
  return /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= MAX_EVENT_ID;
}

const eventTimestamp = z.iso.datetime().regex(/^[1-9]\d{3}-/);
const presetKey = z.string().min(1).max(50);

const eventFields = {
  title: z.string().trim().min(1).max(150),
  objective: z.string().trim().nullish(),
  startAt: eventTimestamp,
};

const createEventBody = z.discriminatedUnion('eventType', [
  z.object({
    ...eventFields,
    eventType: z.literal('general'),
    endAt: eventTimestamp.nullish(),
    status: z.enum(['draft', 'active']).default('active'),
    durationKeys: z.array(presetKey).min(1),
    breakMinutes: z.int().nonnegative().nullish(),
    maxSessionsPerDay: z.int().positive().nullish(),
  }),
  z.object({
    ...eventFields,
    eventType: z.literal('personal'),
    endAt: eventTimestamp,
    durationKey: presetKey,
    difficultyKey: presetKey.nullish(),
  }),
]).refine(
  ({ startAt, endAt }) => !endAt || Date.parse(endAt) > Date.parse(startAt),
  { path: ['endAt'], message: 'End time must be after start time.' },
);

const updateEventBody = z.union([
  z.strictObject({
    title: eventFields.title,
    objective: eventFields.objective,
  }),
  createEventBody,
]);

export const eventRoutes = Router();

eventRoutes.use(requireAuth);

eventRoutes.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const events = await findVisibleEvents(req.user.user_id);
  res.json({ events });
});

eventRoutes.get('/creation-options', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await getEventCreationOptions(req.user));
});

eventRoutes.post('/', async (req, res) => {
  const parsed = createEventBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'invalid_event',
      issues: parsed.error.issues,
    });
  }

  const result = await createEvent(req.user, parsed.data);

  if (result.error === 'admin_required' || result.error === 'insufficient_exp') {
    return res.status(403).json(result);
  }

  if (result.error === 'event_type_unavailable') {
    return res.status(503).json(result);
  }

  if (result.error) {
    return res.status(400).json(result);
  }

  return res.status(201).json(result);
});

eventRoutes.get('/:eventId', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const { eventId } = req.params;

  if (!isValidEventId(eventId)) {
    return res.status(400).json({ error: 'invalid_event_id' });
  }

  const event = await findVisibleEventById(req.user.user_id, eventId);

  if (!event) {
    return res.status(404).json({ error: 'event_not_found' });
  }

  res.json({ event });
});

function membershipHandler(shouldJoin) {
  return async (req, res) => {
    const { eventId } = req.params;

    if (!isValidEventId(eventId)) {
      return res.status(400).json({ error: 'invalid_event_id' });
    }

    const error = await changeGeneralEventMembership(
      req.user.user_id,
      eventId,
      shouldJoin,
    );

    if (error) {
      return res.status(error === 'event_not_found' ? 404 : 409).json({ error });
    }

    return res.status(204).end();
  };
}

eventRoutes.put('/:eventId/membership', membershipHandler(true));
eventRoutes.delete('/:eventId/membership', membershipHandler(false));

eventRoutes.delete('/:eventId', async (req, res) => {
  const { eventId } = req.params;

  if (!isValidEventId(eventId)) {
    return res.status(400).json({ error: 'invalid_event_id' });
  }

  const result = await removeEvent(req.user, eventId);

  if (result.error === 'event_not_found') {
    return res.status(404).json(result);
  }

  if (result.error === 'admin_required') {
    return res.status(403).json(result);
  }

  if (result.error === 'timer_event_protected') {
    return res.status(409).json(result);
  }

  return res.json(result);
});

eventRoutes.patch('/:eventId', async (req, res) => {
  const { eventId } = req.params;

  if (!isValidEventId(eventId)) {
    return res.status(400).json({ error: 'invalid_event_id' });
  }

  const parsed = updateEventBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'invalid_event',
      issues: parsed.error.issues,
    });
  }

  const result = await updateEvent(req.user, eventId, parsed.data);

  if (result.error === 'event_not_found') {
    return res.status(404).json(result);
  }

  if (result.error === 'admin_required') {
    return res.status(403).json(result);
  }

  if (
    result.error === 'event_archived' ||
    result.error === 'timer_event_protected' ||
    result.error === 'event_schedule_locked'
  ) {
    return res.status(409).json(result);
  }

  if (result.error) {
    return res.status(400).json(result);
  }

  return res.json(result);
});
