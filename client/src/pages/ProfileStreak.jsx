import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

// Whole hours while there are any, then minutes.
function formatTimeLeft(seconds) {
  const minutes = Math.ceil(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h` : `${minutes} min`;
}

function nextStep({ currentDays, doneToday, minutesToWork, secondsLeftToday }) {
  if (doneToday) return 'Done for today.';
  if (currentDays === 0) return `Work ${minutesToWork} min today to start a streak.`;
  return `Work ${minutesToWork} min in the next ${formatTimeLeft(secondsLeftToday)} to keep your streak.`;
}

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

  const { currentDays, longestDays, saveInUse, multiplier } = data.streak;

  return (
    <div className="profile-streak">
      <strong className="profile-streak-count">
        {currentDays} {currentDays === 1 ? 'day' : 'days'}
      </strong>
      <p>{nextStep(data.streak)}</p>
      {multiplier > 1 && <p>Score bonus: ×{multiplier}</p>}
      {saveInUse && <p>You missed yesterday. This week’s free pass is covering it.</p>}
      <p>Longest streak: {longestDays} {longestDays === 1 ? 'day' : 'days'}</p>
    </div>
  );
}
