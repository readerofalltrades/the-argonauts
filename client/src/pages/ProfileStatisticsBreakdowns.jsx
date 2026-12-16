import { Card, CardContent } from '@/components/ui/card';

const eventTypes = [
  ['focus', 'Just focus'],
  ['personal', 'My events'],
  ['general', 'General events'],
];
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, hour) => hour);
const clockLabel = (hour) => `${String(hour).padStart(2, '0')}:00`;

export default function ProfileStatisticsBreakdowns({
  byEventType,
  byWeekdayHour,
}) {
  const countsByType = new Map(
    byEventType.map(({ eventType, sessionCount }) => [eventType, sessionCount]),
  );
  const total = byEventType.reduce((sum, row) => sum + row.sessionCount, 0);

  const countsByHour = new Map(
    byWeekdayHour.map(({ weekday, hour, sessionCount }) => [
      `${weekday}-${hour}`,
      sessionCount,
    ]),
  );

  return (
    <div className="profile-statistics-charts">
      <Card className="profile-statistics-metric">
        <CardContent className="profile-statistics-metric-content">
          <h2>What you worked on</h2>

          {total === 0 ? (
            <p>No sessions in this range.</p>
          ) : (
            <ul className="profile-breakdown-list">
              {eventTypes.map(([type, label]) => {
                const count = countsByType.get(type) ?? 0;

                return (
                  <li key={type}>
                    <div className="profile-breakdown-label">
                      <span>{label}</span>
                      <span>{count} {count === 1 ? 'session' : 'sessions'}</span>
                    </div>
                    <div className="profile-breakdown-track" aria-hidden="true">
                      <div
                        className="profile-breakdown-fill"
                        style={{ width: `${(count / total) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="profile-statistics-metric">
        <CardContent className="profile-statistics-metric-content">
          <h2>Activity by weekday and hour</h2>

          {byWeekdayHour.length === 0 ? (
            <p>No sessions in this range.</p>
          ) : (
            <div
              className="profile-hourly-scroll"
              role="region"
              aria-label="Hourly activity heatmap"
              tabIndex={0}
            >
              <table className="profile-hourly-table">
                <caption>Session starts in your local time</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    {hours.map((hour) => (
                      <th scope="col" key={hour}>{clockLabel(hour)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {weekdays.map((day, weekday) => (
                    <tr key={day}>
                      <th scope="row">{day}</th>
                      {hours.map((hour) => {
                        const count = countsByHour.get(`${weekday}-${hour}`) ?? 0;

                        return (
                          <td key={hour} data-level={Math.min(count, 3)}>
                            {count}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
