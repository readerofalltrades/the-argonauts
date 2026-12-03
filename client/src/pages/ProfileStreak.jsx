import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export default function ProfileStreak({ userId }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['profile', 'streak', userId],
    queryFn: () => api.get('/profile/streak'),
    retry: false,
  });

  if (isPending) {
    return <p role="status">Loading streak…</p>;
  }

  if (isError) {
    return (
      <div>
        <p role="alert">Couldn’t load streak data.</p>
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

  const { currentDays, longestDays, lastQualifyingDate } = data.streak;

  return (
    <div className="profile-streak">
      <strong className="profile-streak-count">
        {currentDays} {currentDays === 1 ? 'day' : 'days'}
      </strong>
      <p>Longest streak: {longestDays} {longestDays === 1 ? 'day' : 'days'}</p>

      {lastQualifyingDate && (
        <p>
          Last qualifying day:{' '}
          <time dateTime={lastQualifyingDate}>{lastQualifyingDate}</time>
        </p>
      )}
    </div>
  );
}
