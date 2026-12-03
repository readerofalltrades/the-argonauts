import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';

const dhakaDateTime = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

export default function CalendarReminders() {
  const { user } = useAuth();
  const { data, isError } = useQuery({
    queryKey: ['calendar', 'reminders', user.id],
    queryFn: () => api.get('/calendar/reminders'),
    refetchInterval: 30_000,
    retry: false,
  });

  const reminders = isError ? [] : (data?.reminders ?? []);

  return (
    <div className="signed-in-reminders" aria-live="polite">
      {reminders.length > 0 && (
        <section aria-label="Calendar reminders">
          <h2>Calendar reminders</h2>

          <ul>
            {reminders.map((reminder) => (
              <li key={reminder.itemId}>
                <strong>{reminder.title}</strong>
                <span>
                  Starts{' '}
                  <time dateTime={reminder.startAt}>
                    {dhakaDateTime.format(new Date(reminder.startAt))}
                  </time>
                  {' · Dhaka time'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
