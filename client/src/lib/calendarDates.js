const dhakaDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

const monthLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

const dayLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  dateStyle: 'full',
});

const weekLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function getCalendarToday() {
  const parts = Object.fromEntries(
    dhakaDate.formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );

  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

export function addCalendarDays(date, amount) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + amount);
  return result;
}

export function startOfCalendarWeek(date) {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return addCalendarDays(date, -daysSinceMonday);
}

export function moveCalendarDate(date, view, direction) {
  if (view === 'day') return addCalendarDays(date, direction);
  if (view === 'week') return addCalendarDays(date, direction * 7);

  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + direction;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDay);

  return new Date(Date.UTC(year, month, day));
}

export function formatCalendarPeriod(date, view) {
  if (view === 'month') return monthLabel.format(date);
  if (view === 'day') return dayLabel.format(date);

  const monday = startOfCalendarWeek(date);
  return weekLabel.formatRange(monday, addCalendarDays(monday, 6));
}

export function getCalendarDates(date, view) {
  if (view === 'day') return [date];

  const firstOfMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1),
  );
  const start = startOfCalendarWeek(view === 'month' ? firstOfMonth : date);
  const count = view === 'month' ? 42 : 7;

  return Array.from({ length: count }, (_, index) =>
    addCalendarDays(start, index),
  );
}
