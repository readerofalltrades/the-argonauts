import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const sessionStatus = {
  completed: 'Completed',
  ended_early: 'Ended early',
};

export default function ProfileJournal({ userId }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['profile', 'journal', userId],
    queryFn: () => api.get('/profile/journal'),
    retry: false,
  });

  if (isPending) {
    return <p className="profile-journal-state" role="status">Loading sessions…</p>;
  }

  if (isError) {
    return (
      <div className="profile-journal-state">
        <p role="alert">Couldn’t load session history.</p>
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

  if (data.sessions.length === 0) {
    return <p className="profile-journal-state">No sessions yet.</p>;
  }

  return (
    <ul className="profile-journal-list" aria-label="Recent sessions">
      {data.sessions.map((session) => (
        <li className="profile-journal-row" key={session.sessionId}>
          <div>
            <strong>{session.sessionName ?? session.eventTitle}</strong>
            <p>{sessionStatus[session.status] ?? session.status}</p>
          </div>

          <div>
            <time dateTime={session.localDate}>{session.localDate}</time>
            {session.elapsedSeconds != null && (
              <p>
                {session.elapsedSeconds < 60
                  ? 'Under 1 min'
                  : `${Math.floor(session.elapsedSeconds / 60)} min`}
              </p>
            )}
          </div>

          <strong className="profile-journal-points">
            {session.points} pts
          </strong>
        </li>
      ))}
    </ul>
  );
}
