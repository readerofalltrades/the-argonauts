import { useEffect, useRef } from 'react';
import { activityYear } from '@/lib/profileActivity';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

export default function ProfileHeatmap({ userId }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['profile', 'heatmap', userId],
    queryFn: () => api.get('/profile/heatmap'),
    retry: false,
  });

  const scroll = useRef(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollLeft = scroll.current.scrollWidth;
  }, [data?.today, isError]);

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

  const { days, months } = activityYear(data.today, data.days);
  const activeDays = days.filter(({ count }) => count > 0).length;

  return (
    <>
      <div
        ref={scroll}
        className="profile-heatmap-scroll"
        role="group"
        aria-label="Daily activity for the past 365 days"
        tabIndex={0}
      >
        <div className="profile-heatmap-grid" aria-hidden="true">
          {months.map(({ date, column }) => (
            <small key={date} style={{ gridColumn: `${column} / span 3`, gridRow: 1 }}>
              {month.format(new Date(date))}
            </small>
          ))}
          {days.map(({ date, count, column, row }) => (
            <span key={date} data-level={Math.min(count, 3)}
              title={`${date} · ${count} ${count === 1 ? 'session' : 'sessions'}`}
              style={{ gridColumn: column, gridRow: row }} />
          ))}
        </div>
      </div>

      <div className="profile-annual-footer">
        <p>
          {activeDays === 0
            ? 'No sessions in the past 365 days.'
            : `${activeDays} ${activeDays === 1 ? 'active day' : 'active days'} in the past 365 days.`}
        </p>
        <div className="profile-scale profile-day-scale">
          <span>Sessions per day</span>
          {[0, 1, 2, 3].map(level => (
            <span key={level}><i data-level={level} aria-hidden="true" />{level === 3 ? '3+' : level}</span>
          ))}
        </div>
      </div>
    </>
  );
}
