import { formatDuration } from '@/lib/profileActivity';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import ProfileStatisticsBreakdowns from './ProfileStatisticsBreakdowns.jsx';

const numberFormat = new Intl.NumberFormat();
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 1,
});

export default function ProfileStatistics({ userId }) {
  const [days, setDays] = useState('30');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['profile', 'statistics', userId, days],
    queryFn: () => api.get(`/profile/statistics?days=${days}`),
    retry: false,
  });

  const summary = data?.summary;

  return (
    <section className="profile-statistics" aria-label="Personal statistics">
      <label className="profile-statistics-range">
        Date range
        <select value={days} onChange={(event) => setDays(event.target.value)}>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="all">All time</option>
        </select>
      </label>

      {isPending && (
        <p className="profile-journal-state" role="status">
          Loading statistics…
        </p>
      )}

      {isError && (
        <div className="profile-journal-state">
          <p role="alert">Couldn’t load statistics.</p>
          <button
            className="profile-journal-retry"
            type="button"
            onClick={() => refetch()}
          >
            Try again
          </button>
        </div>
      )}

      {!isError && summary && (
        <div className="profile-statistics-summary">
          {[
            ['Sessions', numberFormat.format(summary.sessionCount)],
            ['Active days', numberFormat.format(summary.activeDays)],
            ['Time logged', formatDuration(summary.timeLoggedSeconds)],
            [
              'Completion rate',
              summary.completionRate === null
                ? '—'
                : percentFormat.format(summary.completionRate),
            ],
            ['Score earned', numberFormat.format(summary.scoreEarned)],
            ['Score today', numberFormat.format(summary.scoreToday)],
          ].map(([label, value]) => (
            <Card key={label} className="profile-statistics-metric">
              <CardContent className="profile-statistics-metric-content">
                <p>{label}</p>
                <strong>{value}</strong>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!isError && data?.byEventType && data?.byWeekdayHour && (
        <ProfileStatisticsBreakdowns
          byEventType={data.byEventType}
          byWeekdayHour={data.byWeekdayHour}
        />
      )}
    </section>
  );
}
