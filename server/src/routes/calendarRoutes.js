import { calendarBoundary } from '../services/calendarRules.js';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  createPersonalCalendarItem,
  findCalendarItems,
  updatePersonalCalendarItem,
  deleteCalendarItem,
  findLinkableEvents,
  linkCalendarEvent,
  findDueCalendarReminders,
  updateLinkedCalendarReminder,
} from '../repositories/calendarRepository.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 42;
const MAX_ITEM_ID = 18446744073709551615n;

const utcTimestamp = z.iso.datetime().regex(/^[1-9]\d{3}-/);

const personalItemBody = z.object({
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).nullish(),
  startAt: utcTimestamp,
  endAt: utcTimestamp,
  reminderOffsetMinutes: z.number().int().min(0).max(10080).nullish(),
}).refine(
  ({ startAt, endAt }) => Date.parse(endAt) > Date.parse(startAt),
  { path: ['endAt'], message: 'End time must be after start time.' },
);

function parseCalendarDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }

  return date.getTime();
}

function toCalendarWriteValues(item) {
  return {
    title: item.title,
    description: item.description || null,
    startAt: new Date(item.startAt),
    endAt: new Date(item.endAt),
    reminderOffsetMinutes: item.reminderOffsetMinutes ?? null,
  };
}

function isValidUnsignedId(itemId) {
  return /^[1-9]\d{0,19}$/.test(itemId) && BigInt(itemId) <= MAX_ITEM_ID;
}

export const calendarRoutes = Router();

calendarRoutes.get('/items', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const { from, to } = req.query;
  const start = parseCalendarDate(from);
  const end = parseCalendarDate(to);

  if (
    start === null ||
    end === null ||
    end <= start ||
    end - start > MAX_RANGE_DAYS * DAY_MS
  ) {
    return res.status(400).json({ error: 'invalid_range' });
  }

  const zone = req.user.time_zone;
  const items = await findCalendarItems(req.user.user_id,
    calendarBoundary(from, zone), calendarBoundary(to, zone));
  res.json({ items });
});

// Arbitrary duration previews return only intersecting intervals, never point markers.
calendarRoutes.get('/overlaps', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const parsed = z.object({ start: utcTimestamp, end: utcTimestamp }).safeParse(req.query);
  if (!parsed.success || Date.parse(parsed.data.start) >= Date.parse(parsed.data.end)) {
    return res.status(400).json({ error: 'invalid_range' });
  }
  const items = await findCalendarItems(req.user.user_id,
    new Date(parsed.data.start), new Date(parsed.data.end), true);
  res.json({ items });
});

calendarRoutes.post('/items', requireAuth, async (req, res) => {
  const parsed = personalItemBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'invalid_item',
      issues: parsed.error.issues,
    });
  }

  await createPersonalCalendarItem(
    req.user.user_id,
    toCalendarWriteValues(parsed.data),
  );

  res.status(201).json({ created: true });
});

calendarRoutes.patch('/items/:itemId', requireAuth, async (req, res) => {
  const { itemId } = req.params;

  if (!isValidUnsignedId(itemId)) {
    return res.status(400).json({ error: 'invalid_item_id' });
  }

  const parsed = personalItemBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'invalid_item',
      issues: parsed.error.issues,
    });
  }

  const updated = await updatePersonalCalendarItem(
    req.user.user_id,
    itemId,
    toCalendarWriteValues(parsed.data),
  );

  if (!updated) {
    return res.status(404).json({ error: 'item_not_found' });
  }

  res.status(204).end();
});

calendarRoutes.delete('/items/:itemId', requireAuth, async (req, res) => {
  const { itemId } = req.params;

  if (!isValidUnsignedId(itemId)) {
    return res.status(400).json({ error: 'invalid_item_id' });
  }

  const deleted = await deleteCalendarItem(req.user.user_id, itemId);

  if (!deleted) {
    return res.status(404).json({ error: 'item_not_found' });
  }

  res.status(204).end();
});

const linkedEventBody = z.object({
  eventId: z.string().refine(isValidUnsignedId),
  reminderOffsetMinutes: z.number().int().min(0).max(10080).nullish(),
});

calendarRoutes.get('/linkable-events', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const events = await findLinkableEvents(req.user.user_id);
  res.json({ events });
});

calendarRoutes.post('/linked-events', requireAuth, async (req, res) => {
  const parsed = linkedEventBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_link' });
  }

  const { eventId, reminderOffsetMinutes } = parsed.data;

  try {
    const linked = await linkCalendarEvent(
      req.user.user_id,
      eventId,
      reminderOffsetMinutes ?? null,
    );

    if (!linked) {
      return res.status(404).json({ error: 'event_not_linkable' });
    }
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'event_already_linked' });
    }

    throw error;
  }

  res.status(201).json({ created: true });
});

calendarRoutes.get('/reminders', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const reminders = await findDueCalendarReminders(req.user.user_id);
  res.json({ reminders });
});

const linkedReminderBody = z.object({
  reminderOffsetMinutes: z.number().int().min(0).max(10080).nullable(),
});

calendarRoutes.patch('/items/:itemId/reminder', requireAuth, async (req, res) => {
  const { itemId } = req.params;

  if (!isValidUnsignedId(itemId)) {
    return res.status(400).json({ error: 'invalid_item_id' });
  }

  const parsed = linkedReminderBody.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'invalid_reminder',
      issues: parsed.error.issues,
    });
  }

  const updated = await updateLinkedCalendarReminder(
    req.user.user_id,
    itemId,
    parsed.data.reminderOffsetMinutes,
  );

  if (!updated) {
    return res.status(404).json({ error: 'item_not_found' });
  }

  res.status(204).end();
});
