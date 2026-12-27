export function formatDuration(seconds) {
  if (seconds === 0) return '0 min';
  if (seconds < 60) return '< 1 min';

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours === 0) return `${minutes} min`;
  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`;
}

export function workByType(rows) {
  const total = rows.reduce((sum, row) => sum + row.timeLoggedSeconds, 0);
  return [
    ['focus', 'Just focus'],
    ['personal', 'My events'],
    ['general', 'General events'],
  ].map(([type, label]) => {
    const row = rows.find(r => r.eventType === type);
    const seconds = row?.timeLoggedSeconds ?? 0;
    return { type, label, count: row?.sessionCount ?? 0, seconds, share: total ? seconds / total : 0 };
  });
}

// Four nonempty intensity bands, relative to the busiest hour in this range.
export function hourLevel(count, peak) {
  return count && peak ? Math.ceil(4 * count / peak) : 0;
}

// Weeks run Monday to Sunday. Treat the member's local date as a date-only key.
export function activityYear(today, rows) {
  const counts = new Map(rows.map(row => [row.localDate, Number(row.sessionCount)]));
  const dayMs = 86400000;
  const start = Date.parse(today + 'T00:00:00Z') - 364 * dayMs;
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const months = [];
  const days = Array.from({ length: 365 }, (_, i) => {
    const stamp = new Date(start + i * dayMs);
    const date = stamp.toISOString().slice(0, 10);
    const column = Math.floor((offset + i) / 7) + 1;
    if (i === 0 || stamp.getUTCDate() === 1) {
      months.push({ column, date });
    }
    return { date, count: counts.get(date) ?? 0, column, row: (offset + i) % 7 + 2 };
  });
  // Keep three columns per label, even when the final month has just begun.
  let last = 54;
  for (let i = months.length - 1; i >= 0; i--) {
    months[i].column = Math.min(months[i].column, last - 3);
    last = months[i].column;
  }
  if (months[0].column < 1) months.shift();
  return { days, months };
}
