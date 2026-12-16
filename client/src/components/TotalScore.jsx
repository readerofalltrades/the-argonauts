import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

const numberFormat = new Intl.NumberFormat();

// The member's total score: the one progress number they see. To show EXP instead, change it here.
export default function TotalScore({ userId }) {
  const { data } = useQuery({
    queryKey: ['profile', 'score', userId],
    queryFn: () => api.get('/profile/score'),
    retry: false,
  });

  return <>Score {data ? numberFormat.format(data.score) : '—'}</>;
}
