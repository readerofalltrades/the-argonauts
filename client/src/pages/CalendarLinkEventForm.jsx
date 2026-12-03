import { useId } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

const dhakaDateTime = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export default function CalendarLinkEventForm({ onCancel, onSaved }) {
  const headingId = useId();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const eventsKey = ['calendar', 'linkable-events', user.id];

  const eventsQuery = useQuery({
    queryKey: eventsKey,
    queryFn: () => api.get('/calendar/linkable-events'),
    retry: false,
  });

  const linkEvent = useMutation({
    mutationFn: ({ body }) => api.post('/calendar/linked-events', body),
    onSuccess: (_, { startAt }) => {
      void queryClient.invalidateQueries({ queryKey: eventsKey });
      void queryClient.invalidateQueries({
        queryKey: ['calendar', 'items', user.id],
      });

      const day = new Date(Date.parse(startAt) + DHAKA_OFFSET_MS);
      day.setUTCHours(0, 0, 0, 0);
      onSaved(day);
    },
  });

  const events = eventsQuery.data?.events ?? [];

  function handleSubmit(event) {
    event.preventDefault();

    const fields = new FormData(event.currentTarget);
    const selected = events.find(({ eventId }) => eventId === fields.get('eventId'));
    if (!selected) return;

    const reminder = fields.get('reminder');

    linkEvent.mutate({
      body: {
        eventId: selected.eventId,
        reminderOffsetMinutes: reminder === '' ? null : Number(reminder),
      },
      startAt: selected.startAt,
    });
  }

  const linkError = linkEvent.error?.message;
  const errorMessage = {
    event_already_linked: 'This event is already on your calendar.',
    event_not_linkable: 'This event is no longer available to link.',
  }[linkError] ?? 'Couldn’t link the event. Please try again.';

  return (
    <form
      className="calendar-item-form"
      onSubmit={handleSubmit}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>Link a joined event</h2>

      {eventsQuery.isPending && <p role="status">Loading joined events…</p>}

      {eventsQuery.isError && (
        <div className="calendar-schedule-message">
          <p role="alert">Couldn’t load joined events.</p>
          <button type="button" onClick={() => eventsQuery.refetch()}>
            Try again
          </button>
        </div>
      )}

      {eventsQuery.isSuccess && events.length === 0 && (
        <p>No joined events are available to link.</p>
      )}

      {eventsQuery.isSuccess && events.length > 0 && (
        <fieldset disabled={linkEvent.isPending}>
          <legend>Event start times in Dhaka</legend>

          <label>
            Event
            <select name="eventId" defaultValue="" required>
              <option value="" disabled>Choose an event</option>
              {events.map((event) => (
                <option key={event.eventId} value={event.eventId}>
                  {event.title} · {dhakaDateTime.format(new Date(event.startAt))}
                </option>
              ))}
            </select>
          </label>

          <label>
            Reminder
            <select name="reminder" defaultValue="">
              <option value="">None</option>
              <option value="0">At start time</option>
              <option value="15">15 minutes before</option>
              <option value="60">1 hour before</option>
              <option value="1440">1 day before</option>
            </select>
          </label>
        </fieldset>
      )}

      {linkEvent.isError && <p role="alert">{errorMessage}</p>}

      <div className="calendar-form-actions">
        <Button
          type="button"
          variant="outline"
          className="calendar-secondary"
          disabled={linkEvent.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>

        {eventsQuery.isSuccess && events.length > 0 && (
          <Button
            type="submit"
            className="calendar-primary"
            disabled={linkEvent.isPending}
          >
            {linkEvent.isPending ? 'Linking…' : 'Link event'}
          </Button>
        )}
      </div>
    </form>
  );
}
