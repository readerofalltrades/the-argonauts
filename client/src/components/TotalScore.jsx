import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const numbers = new Intl.NumberFormat();

export default function TotalScore({ userId, zone }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['profile', 'score', userId],
    queryFn: () => api.get('/profile/score'),
    retry: false,
  });

  if (!data && isError) {
    return <button className="profile-journal-retry" onClick={() => refetch()}>Retry profile details</button>;
  }

  const since = data && new Intl.DateTimeFormat(undefined, {
    timeZone: zone, dateStyle: 'medium',
  }).format(new Date(data.memberSince));

  return (
    <dl className="profile-facts" aria-busy={!data}>
      <div><dt>Total score</dt><dd>{data ? numbers.format(data.score) : '—'}</dd></div>
      <div><dt>Season rank</dt><dd>{!data ? '—' : data.seasonRank == null ? 'Unranked' : '#' + numbers.format(data.seasonRank)}</dd></div>
      <div><dt>Friends</dt><dd>{data ? numbers.format(data.friendCount) : '—'}</dd></div>
      <div><dt>Member since</dt><dd>{data ? <time dateTime={data.memberSince}>{since}</time> : '—'}</dd></div>
    </dl>
  );
}
