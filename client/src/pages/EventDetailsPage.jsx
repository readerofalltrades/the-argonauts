import { AddToCalendar } from './CalendarLinkEventForm';
import { displayTime } from '@/lib/calendarTime';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/auth/authContext';
import MemberAvatar from '@/components/MemberAvatar';
import { formatMinutes } from '@/lib/timer';
import EventProgress from '@/components/EventProgress';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import './EventsPage.css';

function Roster({ eventId, userId }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['events', 'roster', userId, eventId],
    queryFn: () => api.get(`/events/${eventId}/participants`),
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
  });

  if (isPending) return <p role="status">Loading participants…</p>;
  if (isError) return <p role="alert">Participant list unavailable.</p>;
  if (!data.participants.length) return <p className="empty-state">No one has joined yet.</p>;
  return (
    <details className="event-roster">
      <summary>Participants ({data.participants.length})</summary>
      <ul>
        {data.participants.map(({ displayName, avatarUrl }, index) => (
          <li key={index}><MemberAvatar name={displayName} url={avatarUrl} />{displayName}</li>
        ))}
      </ul>
    </details>
  );
}

function EventMembership({ event, userId }) {
  const queryClient = useQueryClient();
  const path = `/events/${event.eventId}/membership`;

  const membership = useMutation({
    mutationFn: (shouldJoin) => (
      shouldJoin ? api.put(path) : api.delete(path)
    ),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events', 'list', userId] }),
      queryClient.invalidateQueries({
        queryKey: ['events', 'detail', userId, event.eventId],
      }),
      queryClient.invalidateQueries({ queryKey: ['calendar'] }),
      queryClient.invalidateQueries({ queryKey: ['timer'] }),
      queryClient.invalidateQueries({ queryKey: ['events', 'roster', userId, event.eventId] }),
    ]),
  });

  const canJoin = event.phase === 'upcoming' || event.phase === 'ongoing';
  const canLeave = event.isJoined && (canJoin || event.phase === 'ended');

  if (event.eventType !== 'general' || (!canJoin && !canLeave)) {
    return null;
  }

  return (
    <div className="events-state">
      <Button
        type="button"
        variant="outline"
        className={event.isJoined ? 'events-action action-remove' : 'events-action'}
        disabled={membership.isPending}
        onClick={() => membership.mutate(!event.isJoined)}
      >
        {event.isJoined ? 'Leave event' : 'Join event'}
      </Button>

      {membership.isError && (
        <p role="alert">
          {membership.error?.body?.error === 'run_in_progress'
            ? 'Finish your run or choose Stop here in Sessions before leaving.'
            : membership.error?.status === 409
            ? 'This event is no longer open to join.'
            : 'Couldn’t update your membership. Try again.'}
        </p>
      )}
    </div>
  );
}

function EventRemoval({ eventId, userId }) {
  const [confirming, setConfirming] = useState(false);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const removal = useMutation({
    mutationFn: () => api.delete(`/events/${eventId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events', 'list', userId] });
      void queryClient.invalidateQueries({
        queryKey: ['events', 'detail', userId, eventId],
        refetchType: 'none',
      });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['timer'] });
      navigate('/events', { replace: true });
    },
  });

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="outline"
        className="events-action event-remove"
        onClick={() => setConfirming(true)}
      >
        Remove event
      </Button>
    );
  }

  return (
    <div className="events-state">
      <p>Remove this event? If it has session history, it will be archived.</p>

      <div className="events-form-row">
        <Button
          type="button"
          variant="outline"
          className="events-action"
          disabled={removal.isPending}
          onClick={() => {
            removal.reset();
            setConfirming(false);
          }}
        >
          Keep event
        </Button>

        <Button
          type="button"
          variant="destructive"
          disabled={removal.isPending}
          onClick={() => removal.mutate()}
        >
          {removal.isPending ? 'Removing…' : 'Confirm removal'}
        </Button>
      </div>

      {removal.isError && (
        <p role="alert">{removal.error?.body?.error === 'run_in_progress'
          ? 'Someone has an unfinished run. Wait for it to finish before removing this event.'
          : 'Couldn’t remove the event. Try again.'}</p>
      )}
    </div>
  );
}

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const zone = user.timeZone;

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['events', 'detail', user.id, eventId],
    queryFn: () => api.get(`/events/${encodeURIComponent(eventId)}`),
    refetchInterval: 30000,
    retry: false,
  });

  const event = data?.event;
  const isMissing = error?.status === 404 || error?.status === 400;
  const canManage =
    event?.isCreator &&
    event.phase !== 'archived' &&
    (event.eventType === 'personal' || user.role === 'admin');

  return (
    <div className="events-page">
      <SignedInNav />

      <main className="events-layout events-detail">
        <Link className="events-back" to="/events">← Back to Events</Link>

        {isPending && <p role="status">Loading event…</p>}

        {isError && (
          <div className="events-state">
            <p role="alert">
              {isMissing ? 'Event not found.' : 'Couldn’t load this event.'}
            </p>
            {!isMissing && (
              <Button
                type="button"
                variant="outline"
                className="events-action"
                onClick={() => refetch()}
              >
                Try again
              </Button>
            )}
          </div>
        )}

        {event && !isMissing && (
          <Card className="events-header">
            <CardContent className="events-card-content">
              <div className="events-heading-row">
                <h1>{event.title}</h1>
                <span className="event-phase" data-phase={event.phase}>{event.phase}{event.isJoined && event.eventType === 'general' && ' · Joined'}</span>
              </div>
              {event.objective && <p>{event.objective}</p>}

              <p className="events-meta">Time zone · {zone}</p>
              <dl className="events-detail-fields">
                <div>
                  <dt>Starts</dt>
                  <dd>
                    <time dateTime={event.startAt}>
                      {displayTime(event.startAt, zone)}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>{event.eventType === 'personal' ? 'Deadline' : 'Ends'}</dt>
                  <dd>
                    {event.endAt ? (
                      <time dateTime={event.endAt}>
                        {displayTime(event.endAt, zone)}
                      </time>
                    ) : (
                      'No scheduled end'
                    )}
                  </dd>
                </div>
                {event.eventType === 'general' && (
                  <div>
                    <dt>Organizer</dt>
                    <dd>{event.creatorName}</dd>
                  </div>
                )}
              </dl>

              {event.eventType === 'personal' ? (
                <>
                  <EventProgress
                    phase={event.phase}
                    goalMinutes={event.goalMinutes}
                    loggedSeconds={event.loggedSeconds}
                    sessionCount={event.sessionCount}
                  />
                  {event.phase === 'ended' && (
                    <p className="events-meta">
                      The deadline has passed. Edit the event to extend it and log more work.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {event.isCreator || event.isJoined
                    ? <Roster userId={user.id} eventId={event.eventId} />
                    : <p>{event.participantCount} joined</p>}
                  <p>Your work · {formatMinutes(Math.floor(event.loggedSeconds / 60))} · {event.completedSessionCount} completed sessions</p>
                  {!event.endAt && <p>The organizer must set an end date before this event can be timed or linked.</p>}
                </>
              )}
              <div className="event-actions">
              {event.phase === 'ongoing' && event.endAt && event.isJoined && (
                <Button asChild className="events-primary">
                  <Link to={`/timer?event=${event.eventId}`}>Work on this</Link>
                </Button>
              )}
              <EventMembership key={event.eventId} event={event} userId={user.id} />
              {event.isJoined && event.endAt && !['draft', 'archived'].includes(event.phase) && (
                <AddToCalendar key={event.eventId} eventId={event.eventId} />
              )}

              {canManage && (
                <>
                  <Button asChild variant="outline" className="events-action">
                    <Link to={`/events/${event.eventId}/edit`}>Edit event</Link>
                  </Button>

                  <EventRemoval
                    key={`remove-${event.eventId}`}
                    eventId={event.eventId}
                    userId={user.id}
                  />
                </>
              )}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
