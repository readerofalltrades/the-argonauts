const formats = new Map();

function formatter(zone, style) {
  const key = zone + '/' + style;
  if (!formats.has(key)) {
    const options = style === 'input'
      ? { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { dateStyle: style === 'time' ? undefined : 'medium', timeStyle: 'short' };
    formats.set(key, new Intl.DateTimeFormat(style === 'input' ? 'en-GB' : undefined,
      { ...options, timeZone: zone }));
  }
  return formats.get(key);
}

export function displayTime(value, zone, style = 'full') {
  return formatter(zone, style).format(new Date(value));
}

export function localInput(value, zone) {
  if (value == null) return '';
  const parts = formatter(zone, 'input').formatToParts(new Date(value));
  const p = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export const localDay = (value, zone) => localInput(value, zone).slice(0, 10);
export const dateKey = date => date.toISOString().slice(0, 10);
export const calendarDate = (value, zone) => new Date(localDay(value, zone) + 'T00:00Z');

// Keep an unchanged instant (including seconds and the second occurrence of a
// repeated minute). For new inputs try both offsets and reject skipped minutes.
export function instant(input, zone, original) {
  if (!input) return NaN;
  if (original != null && localInput(original, zone) === input) return +new Date(original);
  const wall = Date.parse(input + 'Z');
  if (!Number.isFinite(wall)) return NaN;
  const matches = [];
  for (const sample of [wall - 86400000, wall, wall + 86400000]) {
    const offset = Date.parse(localInput(sample, zone) + 'Z') - sample;
    const candidate = wall - offset;
    if (localInput(candidate, zone) === input) matches.push(candidate);
  }
  return matches.length ? Math.min(...matches) : NaN;
}

export function coversDay(item, day, zone) {
  const first = localDay(item.startAt, zone);
  if (day === first) return true;
  return day > first && (!item.endAt || day <= localDay(Date.parse(item.endAt) - 1, zone));
}

export function defaultStart(date, zone, now = Date.now()) {
  if (dateKey(date) !== localDay(now, zone)) return instant(dateKey(date) + 'T09:00', zone);
  let next = Math.floor(now / 60000) * 60000 + 60000;
  while (Number(localInput(next, zone).slice(-2)) % 30) next += 60000;
  return next;
}

export function itemRange(item, zone) {
  const start = displayTime(item.startAt, zone);
  if (item.kind === 'deadline') return 'Due ' + start;
  if (item.startAt === item.endAt) return start;
  const sameDay = localDay(item.startAt, zone) === localDay(item.endAt, zone);
  return start + ' – ' + displayTime(item.endAt, zone, sameDay ? 'time' : 'full');
}

export function reminderText(minutes, deadline = false) {
  if (minutes == null) return 'None';
  const anchor = deadline ? 'deadline' : 'start';
  if (!minutes) return 'At ' + anchor;
  const delay = minutes === 1440 ? '1 day' : minutes === 60 ? '1 hour' : minutes + ' min';
  return delay + ' before ' + anchor;
}

export function reminderValue(form) {
  const selected = form.get('reminder');
  if (selected === 'none') return null;
  return Number(selected === 'custom' ? form.get('minutes') : selected);
}

export function calendarGroups(items, zone) {
  const ongoing = [];
  const other = [];
  for (const item of items) {
    const spansDays = item.kind === 'event' &&
      localDay(item.startAt, zone) !== localDay(Date.parse(item.endAt) - 1, zone);
    (spansDays ? ongoing : other).push(item);
  }
  return [['Ongoing events', ongoing], ['Other activities', other]];
}
