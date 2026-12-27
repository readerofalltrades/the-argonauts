import { localDateOf } from './streakRules.js';

// Find each boundary independently, including days that skip midnight.
export function calendarBoundary(day, zone) {
  const midnight = Date.parse(day + 'T00:00:00Z') / 1000;
  let low = midnight - 86400;
  let high = midnight + 86400;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (localDateOf(new Date(mid * 1000), zone) < day) low = mid;
    else high = mid;
  }
  return new Date(high * 1000);
}
