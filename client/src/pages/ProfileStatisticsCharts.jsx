import { Card, CardContent } from '@/components/ui/card';

const WIDTH = 360;
const HEIGHT = 140;
const TOP = 8;
const BASELINE = 132;

const numberFormat = new Intl.NumberFormat();

function HistoryChart({ title, history, field, unit, bars = false }) {
  const values = history.map((day) => day[field]);
  const maximum = Math.max(0, ...values);
  const step = WIDTH / history.length;

  const x = (index) => (index + 0.5) * step;
  const y = (value) =>
    BASELINE - (value / Math.max(maximum, 1)) * (BASELINE - TOP);

  return (
    <Card className="profile-statistics-metric">
      <CardContent className="profile-statistics-metric-content">
        <h2>{title}</h2>

        {maximum === 0 ? (
          <p className="profile-statistics-chart-empty">
            No {unit} earned in this range.
          </p>
        ) : (
          <>
            <p>Peak: {numberFormat.format(maximum)} {unit}</p>

            <svg
              className="profile-statistics-chart"
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              aria-hidden="true"
            >
              <line x1={0} y1={BASELINE} x2={WIDTH} y2={BASELINE} />

              {bars ? (
                values.map((value, index) => (
                  <rect
                    key={history[index].localDate}
                    x={x(index) - step * 0.35}
                    y={y(value)}
                    width={step * 0.7}
                    height={BASELINE - y(value)}
                  >
                    <title>{`${history[index].localDate}: ${value} ${unit}`}</title>
                  </rect>
                ))
              ) : (
                <polyline
                  points={values
                    .map((value, index) => `${x(index)},${y(value)}`)
                    .join(' ')}
                />
              )}
            </svg>

            <div className="profile-statistics-chart-dates">
              <time dateTime={history[0].localDate}>{history[0].localDate}</time>
              <time dateTime={history.at(-1).localDate}>
                {history.at(-1).localDate}
              </time>
            </div>

            <details className="profile-statistics-chart-values">
              <summary>View daily values</summary>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">{unit}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((day) => (
                    <tr key={day.localDate}>
                      <td>{day.localDate}</td>
                      <td>{numberFormat.format(day[field])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function ProfileStatisticsCharts({ history }) {
  return (
    <div className="profile-statistics-charts">
      <HistoryChart
        title="Points by day"
        history={history}
        field="points"
        unit="points"
        bars
      />
      <HistoryChart
        title="Cumulative EXP"
        history={history}
        field="cumulativeExp"
        unit="EXP"
      />
    </div>
  );
}
