import { getConfigValue } from '../repositories/configRepository.js';
import * as streakRepository from '../repositories/streakRepository.js';
import { findById } from '../repositories/userRepository.js';
import { streakMultiplier } from './scoreRules.js';
import {
  NO_STREAK, advanceStreak, bonusDays, countedSeconds, localDateOf, secondsLeftInDay, streakOn,
} from './streakRules.js';

async function getSettings(conn) {
  return {
    minSeconds: ((await getConfigValue('streak.min_minutes_per_day', conn)) ?? 15) * 60,
    savesPerWeek: (await getConfigValue('streak.overtime_saves_per_week', conn)) ?? 1,
  };
}

// Call after a rep ended, in the same transaction, with the User row locked. The rep counts for
// the day it started. The streak is stored, so deleting sessions later never lowers it.
export async function recordWork(conn, userId, startedAt) {
  const { time_zone: timeZone } = await findById(userId, conn);
  const { minSeconds, savesPerWeek } = await getSettings(conn);
  const date = localDateOf(startedAt, timeZone);

  const reps = await streakRepository.findWorkAround(userId, date, conn);
  if (countedSeconds(reps, date, timeZone) < minSeconds) return;

  const streak = (await streakRepository.findStreak(userId, conn)) ?? NO_STREAK;
  const next = advanceStreak(streak, date, savesPerWeek);
  if (next !== streak) await streakRepository.saveStreak(conn, userId, next);
}

// Streak days before today that are still alive, for the score bonus. Call inside the scoring
// transaction, so it sees the streak recordWork just saved.
export async function streakBonusDays(conn, userId) {
  const { time_zone: timeZone } = await findById(userId, conn);
  const { savesPerWeek } = await getSettings(conn);
  const streak = (await streakRepository.findStreak(userId, conn)) ?? NO_STREAK;
  return bonusDays(streakOn(streak, localDateOf(new Date(), timeZone), savesPerWeek));
}

export async function getStreak({ user_id: userId, time_zone: timeZone }) {
  const now = new Date();
  const today = localDateOf(now, timeZone);
  const { minSeconds, savesPerWeek } = await getSettings();
  const streak = (await streakRepository.findStreak(userId)) ?? NO_STREAK;
  const reps = await streakRepository.findWorkAround(userId, today);
  const missingSeconds = minSeconds - countedSeconds(reps, today, timeZone);
  const state = streakOn(streak, today, savesPerWeek);

  return {
    ...state,
    multiplier: streakMultiplier(bonusDays(state)), // what today's work earns
    minutesToWork: Math.max(1, Math.ceil(missingSeconds / 60)), // only shown while the day isn't done
    secondsLeftToday: secondsLeftInDay(now, timeZone),
  };
}
