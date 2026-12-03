import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/card';
import ProfileStatisticsCharts from './ProfileStatisticsCharts.jsx';
import ProfileStatisticsBreakdowns from './ProfileStatisticsBreakdowns.jsx';

const numberFormat = new Intl.NumberFormat();
const percentFormat = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 1,
});

function formatDuration(seconds) {
  if (seconds === 0) return '0 min';
  if (seconds < 60) return '< 1 min';

  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours === 0) return `${minutes} min`;
  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`;
}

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
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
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
            ['Time logged', formatDuration(summary.timeLoggedSeconds)],
            [
              'Completion rate',
              summary.completionRate === null
                ? '—'
                : percentFormat.format(summary.completionRate),
            ],
            ['Points earned', numberFormat.format(summary.pointsEarned)],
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

      {!isError && data?.history?.length > 0 && (
        <ProfileStatisticsCharts history={data.history} />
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
