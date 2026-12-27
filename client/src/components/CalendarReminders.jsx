import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';
import { displayTime, localDay } from '@/lib/calendarTime';

function dismissalKey(user, item) {
  return ['calendar', user.id, item.itemId, item.startAt, item.reminderAt].join('/');
}

export default function CalendarReminders() {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState([]);
  const { data, isError } = useQuery({
    queryKey: ['calendar', 'reminders', user.id],
    queryFn: () => api.get('/calendar/reminders'),
    refetchInterval: 30_000,
    retry: false,
  });

  function dismiss(key) {
    setDismissed(current => [...current, key]);
    try { sessionStorage.setItem(key, '1'); } catch { /* Storage may be disabled. */ }
  }

  const reminders = isError ? [] : (data?.reminders ?? []).filter(item => {
    const key = dismissalKey(user, item);
    if (dismissed.includes(key)) return false;
    try { return !sessionStorage.getItem(key); } catch { return true; }
  });

  return (
    <div className="signed-in-reminders" aria-live="polite">
      {!!reminders.length && (
        <section aria-label="Calendar reminders">
          <h2>Calendar reminders</h2>
          <ul>
            {reminders.map(item => (
              <li key={item.itemId}>
                <Link to={`/calendar?day=${localDay(item.startAt, user.timeZone)}&item=${item.itemId}`}>
                  <strong>{item.title} →</strong>
                </Link>
                <span>{item.kind === 'deadline' ? 'Due' : 'Starts'} {displayTime(item.startAt, user.timeZone)}</span>
                <button type="button" onClick={() => dismiss(dismissalKey(user, item))}>Dismiss</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
