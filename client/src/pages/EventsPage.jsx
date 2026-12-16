import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'radix-ui';
import { useAuth } from '@/auth/authContext';
import EventProgress from '@/components/EventProgress';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import './EventsPage.css';
import { Link } from 'react-router';

const phaseLabels = {
  ongoing: 'Ongoing',
  upcoming: 'Upcoming',
  ended: 'Ended',
  draft: 'Draft',
  archived: 'Archived',
};

const scheduleFormat = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const DAY_MS = 24 * 60 * 60 * 1000;

function overlapsDhakaDate(event, date) {
  const dayStart = Date.parse(`${date}T00:00:00+06:00`);
  const nextDayStart = dayStart + DAY_MS;
  const eventStart = Date.parse(event.startAt);

  return (
    eventStart < nextDayStart &&
    (eventStart >= dayStart || !event.endAt || Date.parse(event.endAt) > dayStart)
  );
}

function EventCard({ event }) {
  return (
    <Card className="events-card">
      <CardContent className="events-card-content">
        <p className="events-meta">
          {phaseLabels[event.phase]}
          {event.eventType === 'general' && event.isJoined && ' · Joined'}
        </p>

        <h2>{event.title}</h2>
        {event.objective && <p>{event.objective}</p>}

        <p className="events-meta">
          <time dateTime={event.startAt}>
            {scheduleFormat.format(new Date(event.startAt))}
          </time>
          {event.eventType === 'personal' ? ' – due ' : ' – '}
          {event.endAt ? (
            <time dateTime={event.endAt}>
              {scheduleFormat.format(new Date(event.endAt))}
            </time>
          ) : (
            'No scheduled end'
          )}
        </p>

        {event.eventType === 'personal' && (
          <EventProgress
            goalMinutes={event.goalMinutes}
            loggedSeconds={event.loggedSeconds}
            sessionCount={event.sessionCount}
          />
        )}

        <Button asChild variant="outline" className="events-action">
          <Link to={`/events/${event.eventId}`}>View event</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function EventsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('personal');
  const [phase, setPhase] = useState('all');
  const [date, setDate] = useState('');

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['events', 'list', user.id],
    queryFn: () => api.get('/events'),
    retry: false,
  });

  const events = (data?.events ?? []).filter(
    (event) =>
      event.eventType === tab &&
      (phase === 'all' || event.phase === phase) &&
      (!date || overlapsDhakaDate(event, date)),
  );

  const { data: creationOptions } = useQuery({
    queryKey: ['events', 'creation-options', user.id],
    queryFn: () => api.get('/events/creation-options'),
    retry: false,
  });

  const cannotCreate = creationOptions &&
    !creationOptions.canCreateGeneral &&
    !creationOptions.canCreatePersonal;

  return (
    <div className="events-page">
      <SignedInNav />

      <main className="events-layout">
        <Card className="events-header">
          <CardContent className="events-heading-row">
            <h1>Events</h1>
            {cannotCreate ? (
              <p className="events-meta">
                You need {creationOptions.minExp} EXP to create a personal event.
              </p>
            ) : (
              <Button asChild className="events-primary">
                <Link to="/events/new">Create event</Link>
              </Button>
            )}
          </CardContent>
        </Card>

        <Tabs.Root value={tab} onValueChange={setTab}>
          <Tabs.List className="events-tabs" aria-label="Event lists">
            <Tabs.Trigger value="personal">My Events</Tabs.Trigger>
            <Tabs.Trigger value="general">General Events</Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value={tab}>
            <div className="events-filters">
              <label>
                Phase
                <select value={phase} onChange={(event) => setPhase(event.target.value)}>
                  <option value="all">All phases</option>
                  {Object.entries(phaseLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label>
                Date (Dhaka)
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
            </div>

            {isPending && <p role="status">Loading events…</p>}

            {isError && (
              <div className="events-state">
                <p role="alert">Couldn’t load events.</p>
                <Button
                  type="button"
                  variant="outline"
                  className="events-action"
                  onClick={() => refetch()}
                >
                  Try again
                </Button>
              </div>
            )}

            {!isPending && !isError && (
              events.length ? (
                <div className="events-grid">
                  {events.map((event) => <EventCard key={event.eventId} event={event} />)}
                </div>
              ) : (
                <p className="events-meta">
                  {phase !== 'all' || date
                    ? 'No events match these filters.'
                    : tab === 'personal'
                      ? 'Nothing planned yet. Create an event for something you want to study for.'
                      : 'No general events to show.'}
                </p>
              )
            )}
          </Tabs.Content>
        </Tabs.Root>
      </main>
    </div>
  );
}
