import { formatDuration, workByType, hourLevel } from '@/lib/profileActivity';
import { Card, CardContent } from '@/components/ui/card';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, hour) => hour);
const clockLabel = hour => String(hour).padStart(2, '0');

export default function ProfileStatisticsBreakdowns({
  byEventType,
  byWeekdayHour,
}) {
  const categories = workByType(byEventType);
  const peak = Math.max(0, ...byWeekdayHour.map(row => row.sessionCount));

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

          <p>{byEventType.length ? 'Share of logged time, including rounds ended early.' : 'No sessions in this range.'}</p>
          <ul className="profile-breakdown-list">
            {categories.map(({ type, label, count, seconds, share }) => (
              <li key={type}>
                <div className="profile-breakdown-label">
                  <span>{label}</span>
                  <span>{count} {count === 1 ? 'session' : 'sessions'} · {formatDuration(seconds)}</span>
                </div>
                <div className="profile-breakdown-track" aria-hidden="true">
                  <div className="profile-breakdown-fill" style={{ width: `${share * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="profile-statistics-metric">
        <CardContent className="profile-statistics-metric-content">
          <h2>Activity by weekday and hour</h2>

          {byWeekdayHour.length === 0 ? (
            <p className="empty-state">No sessions in this range.</p>
          ) : (
            <div
              className="profile-hourly-scroll"
              role="region"
              aria-label="Hourly activity heatmap"
              tabIndex={0}
            >
              <table className="profile-hourly-table">
                <caption>Local session starts by hour (00–23)</caption>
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
                          <td key={hour} data-level={hourLevel(count, peak)}
                            title={`${day} ${clockLabel(hour)}:00 · ${count} ${count === 1 ? 'start' : 'starts'}`}>
                            {count || null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {peak > 0 && (
            <div className="profile-scale profile-hour-scale">
              <span>0</span>
              {[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} aria-hidden="true" />)}
              <span>{peak} {peak === 1 ? 'start' : 'starts'} at peak</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
