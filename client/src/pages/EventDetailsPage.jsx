import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/auth/authContext';
import EventProgress from '@/components/EventProgress';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import './EventsPage.css';

const scheduleFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function EventRulesAndScoring({ rules, scoring }) {
  const breakMinutes = rules?.break_minutes;
  const dailyLimit = rules?.max_sessions_per_day;
  const hasRules = breakMinutes != null || dailyLimit != null;

  return (
    <div className="events-detail-fields">
      {hasRules && (
        <section>
          <h2>Rules</h2>
          <ul>
            {breakMinutes != null && <li>Break: {breakMinutes} min</li>}
            {dailyLimit != null && <li>Daily session limit: {dailyLimit}</li>}
          </ul>
        </section>
      )}

      <section>
        <h2>Scoring options</h2>

        {scoring?.mode === 'user_defined' ? (
          <p>Choose your work duration in the timer.</p>
        ) : scoring?.options?.length ? (
          <ul>
            {scoring.options.map(({ key, minutes, points }) => (
              <li key={key}>{minutes} min · {points} base points</li>
            ))}
          </ul>
        ) : (
          <p>No scoring options are configured.</p>
        )}
      </section>
    </div>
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
    ]),
  });

  const canJoin = event.phase === 'upcoming' || event.phase === 'ongoing';
  const canLeave = event.isJoined && (canJoin || event.phase === 'ended');

  if (event.eventType !== 'general' || (!canJoin && !canLeave)) {
    return null;
  }

  return (
    <div className="events-state">
      {event.isJoined && <p>Joined</p>}

      <Button
        type="button"
        variant="outline"
        className="events-action"
        disabled={membership.isPending}
        onClick={() => membership.mutate(!event.isJoined)}
      >
        {event.isJoined ? 'Leave event' : 'Join event'}
      </Button>

      {membership.isError && (
        <p role="alert">
          {membership.error?.status === 409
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
      navigate('/events', { replace: true });
    },
  });

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="outline"
        className="events-action"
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
        <p role="alert">Couldn’t remove the event. Try again.</p>
      )}
    </div>
  );
}

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const { user } = useAuth();

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['events', 'detail', user.id, eventId],
    queryFn: () => api.get(`/events/${encodeURIComponent(eventId)}`),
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
              <h1>{event.title}</h1>
              {event.objective && <p>{event.objective}</p>}

              <dl className="events-detail-fields">
                <div>
                  <dt>Starts (Dhaka)</dt>
                  <dd>
                    <time dateTime={event.startAt}>
                      {scheduleFormat.format(new Date(event.startAt))}
                    </time>
                  </dd>
                </div>
                <div>
                  <dt>{event.eventType === 'personal' ? 'Deadline (Dhaka)' : 'Ends (Dhaka)'}</dt>
                  <dd>
                    {event.endAt ? (
                      <time dateTime={event.endAt}>
                        {scheduleFormat.format(new Date(event.endAt))}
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
                    goalMinutes={event.goalMinutes}
                    loggedSeconds={event.loggedSeconds}
                    sessionCount={event.sessionCount}
                  />
                  {event.phase === 'ongoing' && (
                    <Button asChild className="events-primary">
                      <Link to={`/timer?event=${event.eventId}`}>Work on this</Link>
                    </Button>
                  )}
                  {event.phase === 'ended' && (
                    <p className="events-meta">
                      The deadline has passed. Edit the event to extend it and log more work.
                    </p>
                  )}
                </>
              ) : (
                <EventRulesAndScoring rules={event.rules} scoring={event.scoring} />
              )}
              <EventMembership key={event.eventId} event={event} userId={user.id} />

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
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
