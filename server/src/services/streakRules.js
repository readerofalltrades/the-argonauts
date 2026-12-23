// Pure streak rules: no database, no clock reads. Days are 'YYYY-MM-DD' strings in the member's
// own time zone, so they compare and subtract without any time zone getting in the way.
import { MAX_PAUSE_SECONDS, workedSecondsOf } from './scoreRules.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export const NO_STREAK = Object.freeze({ currentDays: 0, longestDays: 0, lastDate: null, saveDate: null });

export function isValidTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

// The calendar day it is in `timeZone` at this moment. Intl knows every zone's daylight saving.
export function localDateOf(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// Whole seconds until the member's next midnight. Days last 23 to 25 hours when the clocks
// change, so search for the moment the date changes instead of assuming 24.
export function secondsLeftInDay(now, timeZone) {
  const today = localDateOf(now, timeZone);
  let before = 0;
  let after = 26 * 60 * 60;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (localDateOf(new Date(now.getTime() + middle * 1000), timeZone) === today) before = middle;
    else after = middle;
  }
  return after;
}

export function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;
}

// The Monday that starts the week of `date`.
function weekOf(date) {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(date, -weekday);
}

// Work that counts toward `date`: ended reps started on that day. A rep paused for more than
// 20 minutes in total counts for nothing, the same limit scoring uses.
export function countedSeconds(reps, date, timeZone) {
  return reps
    .filter((rep) => rep.pausedSeconds <= MAX_PAUSE_SECONDS && localDateOf(rep.startedAt, timeZone) === date)
    .reduce((total, rep) => total + workedSecondsOf(rep), 0);
}

// The missed day the weekly save would cover for someone working on `date`, or null.
// It covers a single missed day, and each week (by the day missed) has one save.
function savableDay({ lastDate, saveDate }, date, savesPerWeek) {
  if (savesPerWeek < 1 || daysBetween(lastDate, date) !== 2) return null;
  const missed = addDays(date, -1);
  return saveDate && weekOf(saveDate) === weekOf(missed) ? null : missed;
}

// The streak once enough work was done on `date`. Counting the same day again changes nothing.
export function advanceStreak(streak, date, savesPerWeek) {
  if (streak.lastDate && date <= streak.lastDate) return streak;

  let { saveDate } = streak;
  let currentDays = 1;
  if (streak.lastDate) {
    const missed = savableDay(streak, date, savesPerWeek);
    if (missed) saveDate = missed;
    if (missed || daysBetween(streak.lastDate, date) === 1) currentDays = streak.currentDays + 1;
  }
  return { currentDays, longestDays: Math.max(streak.longestDays, currentDays), lastDate: date, saveDate };
}

// How the stored streak stands today. Nothing runs at midnight, so a stored count may already be
// lost; it is only overwritten the next time a day counts.
export function streakOn(streak, today, savesPerWeek) {
  const { lastDate, longestDays } = streak;
  if (lastDate && lastDate >= today) {
    return { currentDays: streak.currentDays, longestDays, doneToday: true, saveInUse: false };
  }
  const saveInUse = Boolean(lastDate && savableDay(streak, today, savesPerWeek));
  const alive = saveInUse || Boolean(lastDate && daysBetween(lastDate, today) === 1);
  return { currentDays: alive ? streak.currentDays : 0, longestDays, doneToday: false, saveInUse };
}

// Streak days earned before today, which set the score bonus: the first day of a streak earns no
// bonus, and today's work raises tomorrow's bonus, not its own. Takes the result of streakOn.
export function bonusDays({ currentDays, doneToday }) {
  return doneToday ? currentDays - 1 : currentDays;
}
