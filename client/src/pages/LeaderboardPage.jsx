import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import MemberAvatar from '@/components/MemberAvatar';
import SignedInNav from '@/components/SignedInNav';
import { api } from '@/lib/api';
import './SocialPages.css';

export default function LeaderboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [season, setSeason] = useState('');
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [nextName, setNextName] = useState('');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['leaderboard', user.id, season, friendsOnly],
    queryFn: () => {
      const params = new URLSearchParams();
      if (season) params.set('season', season);
      if (friendsOnly) params.set('friends', '1');
      return api.get(`/leaderboard?${params}`);
    },
    retry: false,
  });

  const closeSeason = useMutation({
    mutationFn: () => api.post('/leaderboard/close-season', { nextName }),
    onSuccess: () => {
      setNextName('');
      setSeason('');
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });

  return (
    <div className="social-page">
      <SignedInNav />

      <main className="social-layout">
        <section className="social-panel">
          <h1>Leaderboard</h1>
          <div className="social-controls">
            <label>
              Season
              <select value={data?.selected ?? season} onChange={(event) => setSeason(event.target.value)}>
                <option value="all">All time</option>
                {data?.seasons.map((item) => (
                  <option key={item.seasonId} value={item.seasonId}>
                    {item.name}{item.status === 'active' ? ' (current)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="social-check">
              <input
                type="checkbox"
                checked={friendsOnly}
                onChange={(event) => setFriendsOnly(event.target.checked)}
              />
              Friends only
            </label>
          </div>

          {isPending && <p role="status">Loading rankings…</p>}

          {isError && (
            <div>
              <p role="alert">Couldn’t load the leaderboard.</p>
              <button type="button" className="social-button" onClick={() => refetch()}>
                Try again
              </button>
            </div>
          )}

          {data?.standings.length === 0 && <p className="social-muted">No scores yet.</p>}

          {data && (
            <ol className="social-list">
              {data.standings.map((row) => (
                <li
                  key={row.userId}
                  className={`social-row ${row.userId === String(user.id) ? 'social-row-me' : ''}`}
                >
                  <span className="social-rank">#{row.position}</span>
                  <MemberAvatar name={row.displayName} url={row.avatarUrl} />
                  <span className="social-name">{row.displayName}</span>
                  <strong>{row.points} pts</strong>
                </li>
              ))}
            </ol>
          )}
        </section>

        {user.role === 'admin' && (
          <section className="social-panel">
            <h2>Admin: close the current season</h2>
            <form
              className="social-controls"
              onSubmit={(event) => {
                event.preventDefault();
                if (window.confirm('Close the current season? This cannot be undone.')) {
                  closeSeason.mutate();
                }
              }}
            >
              <label>
                Name of the next season
                <input
                  required
                  maxLength={100}
                  value={nextName}
                  onChange={(event) => setNextName(event.target.value)}
                />
              </label>
              <button type="submit" className="social-button action-danger" disabled={closeSeason.isPending}>
                Close season
              </button>
            </form>
            {closeSeason.isError && <p role="alert">Couldn’t close the season.</p>}
          </section>
        )}
      </main>
    </div>
  );
}
