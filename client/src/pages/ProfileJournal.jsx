import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const sessionStatus = {
  completed: 'Completed',
  ended_early: 'Ended early',
};

export default function ProfileJournal({ userId, zone }) {
  const [status, setStatus] = useState('all');
  const [limit, setLimit] = useState(10);

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['profile', 'journal', userId, status, limit],
    queryFn: () => api.get(`/profile/journal?status=${status}&limit=${limit}`),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const startFormat = new Intl.DateTimeFormat(undefined, {
    timeZone: zone, dateStyle: 'medium', timeStyle: 'short',
  });

  const filter = (
    <label className="profile-journal-filter">
      Show{' '}
      <select
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          setLimit(10);
        }}
      >
        <option value="all">All sessions</option>
        <option value="completed">Completed</option>
        <option value="ended_early">Ended early</option>
      </select>
    </label>
  );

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
    return (
      <>
        {filter}
        <p className="empty-state">No sessions yet.</p>
      </>
    );
  }

  return (
    <>
      {filter}
      <ul className="profile-journal-list" aria-label="Recent sessions">
        {data.sessions.map((session) => (
          <li className="profile-journal-row" key={session.sessionId}>
            <div>
              <strong>{session.eventTitle ?? 'Just focus'}</strong>
              <p>
                {session.sessionName ?? 'Session'}
                {' · '}
                Round {session.roundNumber} of {session.roundTotal}
                {' · '}
                <span className="round-status" data-phase={session.status}>
                  {sessionStatus[session.status] ?? session.status}
                </span>
              </p>
            </div>

            <div>
              <time dateTime={session.startedAt}>{startFormat.format(new Date(session.startedAt))}</time>
              {session.elapsedSeconds != null && (
                <p>
                  {session.elapsedSeconds < 60
                    ? 'Under 1 min'
                    : `${Math.floor(session.elapsedSeconds / 60)} min`}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {data.hasMore && limit < 200 && (
        <button
          className="profile-journal-retry"
          type="button"
          disabled={isFetching}
          onClick={() => setLimit(limit + 10)}
        >
          Load more
        </button>
      )}
    </>
  );
}
