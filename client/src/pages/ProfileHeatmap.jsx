import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_COUNT = 365;

export default function ProfileHeatmap({ userId }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['profile', 'heatmap', userId],
    queryFn: () => api.get('/profile/heatmap'),
    retry: false,
  });

  if (isPending) {
    return <p role="status">Loading activity…</p>;
  }

  if (isError) {
    return (
      <div>
        <p role="alert">Couldn’t load activity.</p>
        <button
          className="profile-journal-retry"
          type="button"
          onClick={() => refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  const countsByDate = new Map(
    data.days.map(({ localDate, sessionCount }) => [localDate, sessionCount]),
  );

  // The server says which day it is for the member. Dates are handled as UTC midnights from here.
  const start = Date.parse(`${data.today}T00:00:00Z`) - (DAY_COUNT - 1) * DAY_MS;

  const firstWeekOffset = (new Date(start).getUTCDay() + 6) % 7;
  const days = Array.from({ length: DAY_COUNT }, (_, index) => {
    const date = new Date(start + index * DAY_MS).toISOString().slice(0, 10);

    return { date, count: countsByDate.get(date) ?? 0 };
  });

  const activeDays = days.filter(({ count }) => count > 0).length;

  return (
    <>
      <div
        className="profile-heatmap-scroll"
        role="group"
        aria-label="Daily activity for the past 365 days"
        tabIndex={0}
      >
        <div className="profile-heatmap-grid" aria-hidden="true">
          {days.map(({ date, count }, index) => {
            const position = index + firstWeekOffset;

            return (
              <span
                key={date}
                data-level={Math.min(count, 3)}
                title={`${date} · ${count} ${count === 1 ? 'session' : 'sessions'}`}
                style={{
                  gridColumn: Math.floor(position / 7) + 1,
                  gridRow: (position % 7) + 1,
                }}
              />
            );
          })}
        </div>
      </div>

      <p>
        {activeDays === 0
          ? 'No sessions in the past 365 days.'
          : `${activeDays} ${activeDays === 1 ? 'active day' : 'active days'} in the past 365 days.`}
      </p>
    </>
  );
}
