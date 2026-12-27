import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import MemberAvatar from '@/components/MemberAvatar';
import SignedInNav from '@/components/SignedInNav';
import { api } from '@/lib/api';
import './SocialPages.css';

const errorMessages = {
  invalid_email: 'Enter a valid email address.',
  user_not_found: 'No member uses that email.',
  cannot_add_self: 'You can’t add yourself.',
  already_friends: 'You are already friends.',
  already_requested: 'A request is already waiting.',
};

function MemberList({ title, members, empty, actions }) {
  return (
    <section className="social-panel">
      <h2>{title} ({members.length})</h2>
      {members.length === 0 ? (
        <p className="social-muted">{empty}</p>
      ) : (
        <ul className="social-list">
          {members.map((member) => (
            <li className="social-row" key={member.userId}>
              <MemberAvatar name={member.displayName} url={member.avatarUrl} />
              <span className="social-name">{member.displayName}</span>
              <div className="friend-actions">{actions(member)}</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function FriendsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['friends', user.id],
    queryFn: () => api.get('/friends'),
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['friends'] });
    queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
  };

  const send = useMutation({
    mutationFn: () => api.post('/friends', { email }),
    onSuccess: () => setEmail(''),
    onSettled: refresh,
  });
  const accept = useMutation({
    mutationFn: (userId) => api.patch(`/friends/${userId}/accept`),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (userId) => api.delete(`/friends/${userId}`),
    onSettled: refresh,
  });

  const busy = accept.isPending || remove.isPending;

  const button = (label, onClick, extra = '') => (
    <button type="button" className={`social-button ${extra}`} disabled={busy} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className="social-page">
      <SignedInNav />

      <main className="social-layout">
        <section className="social-panel">
          <h1>Friends</h1>
          <form
            className="social-controls"
            onSubmit={(event) => {
              event.preventDefault();
              send.mutate();
            }}
          >
            <label>
              Add a friend by email
              <input
                type="email"
                required
                value={email}
                placeholder="friend@gmail.com"
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <button type="submit" className="social-button social-primary" disabled={send.isPending}>
              Send request
            </button>
          </form>
          {send.isError && (
            <p role="alert">{errorMessages[send.error.message] ?? 'Couldn’t send the request.'}</p>
          )}
          {send.isSuccess && (
            <p role="status">
              {send.data.result === 'accepted' ? 'You are now friends.' : 'Request sent.'}
            </p>
          )}
          {(accept.isError || remove.isError) && <p role="alert">That action didn’t work.</p>}
        </section>

        {isPending && <p role="status">Loading friends…</p>}

        {isError && (
          <div>
            <p role="alert">Couldn’t load friends.</p>
            <button type="button" className="social-button" onClick={() => refetch()}>
              Try again
            </button>
          </div>
        )}

        {data && (
          <>
            <MemberList
              title="Requests for you"
              members={data.incoming}
              empty="No new requests."
              actions={(member) => (
                <>
                  {button('Accept', () => accept.mutate(member.userId), 'social-primary')}
                  {button('Decline', () => remove.mutate(member.userId), 'action-remove')}
                </>
              )}
            />
            <MemberList
              title="Your friends"
              members={data.friends}
              empty="No friends yet."
              actions={(member) =>
                button('Remove', () => {
                  if (window.confirm(`Remove ${member.displayName}?`)) remove.mutate(member.userId);
                }, 'action-remove')
              }
            />
            <MemberList
              title="Sent requests"
              members={data.outgoing}
              empty="Nothing waiting."
              actions={(member) => button('Cancel', () => remove.mutate(member.userId))}
            />
          </>
        )}
      </main>
    </div>
  );
}
