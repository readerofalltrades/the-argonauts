import { formatMinutes } from '@/lib/timer';
import './EventProgress.css';

// Work logged for a planned event against its goal. Work past the goal is shown as overtime:
// the bar then spans everything done, with the goal part and the overtime part side by side.
export default function EventProgress({ phase, goalMinutes, loggedSeconds, sessionCount }) {
  const loggedMinutes = Math.floor(loggedSeconds / 60);
  const sessions = `${sessionCount} ${sessionCount === 1 ? 'session' : 'sessions'}`;

  // Events created before goals existed have no target to compare with.
  if (!goalMinutes) {
    return <p className="event-progress-text">{formatMinutes(loggedMinutes)} done · {sessions}</p>;
  }

  const overtime = Math.max(0, loggedMinutes - goalMinutes);
  const reached = loggedMinutes >= goalMinutes;
  const scale = Math.max(goalMinutes, loggedMinutes);
  const summary = `${formatMinutes(loggedMinutes)} of ${formatMinutes(goalMinutes)} done`;

  return (
    <div className="event-progress">
      <p className="event-progress-text">
        <strong>{summary}</strong>
        {' · '}
        {sessions} · {Math.floor(loggedSeconds * 100 / (goalMinutes * 60))}%
      </p>
      <div
        className="event-progress-track"
        role="progressbar"
        aria-label="Progress towards the goal"
        aria-valuemin={0}
        aria-valuemax={goalMinutes}
        aria-valuenow={Math.min(loggedMinutes, goalMinutes)}
        aria-valuetext={overtime > 0 ? `${summary}, ${formatMinutes(overtime)} overtime` : summary}
      >
        <div
          className="event-progress-fill"
          style={{ width: `${(Math.min(loggedMinutes, goalMinutes) / scale) * 100}%` }}
        />
        {overtime > 0 && (
          <div className="event-progress-overtime" style={{ width: `${(overtime / scale) * 100}%` }} />
        )}
      </div>
      <p className="event-progress-text">
        {!reached && `${formatMinutes(goalMinutes - loggedMinutes)} ${['ended', 'archived'].includes(phase) ? 'short of goal' : 'remaining'}`}
        {reached && 'Goal reached'}
        {overtime > 0 && ` · ${formatMinutes(overtime)} overtime`}
      </p>
    </div>
  );
}
