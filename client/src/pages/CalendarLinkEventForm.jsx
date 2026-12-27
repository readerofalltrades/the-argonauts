import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';
import { calendarDate, itemRange, reminderValue } from '@/lib/calendarTime';
import { Button } from '@/components/ui/button';
import CalendarDialog, { Overlaps } from './CalendarDialog';
import CalendarReminderForm from './CalendarReminderForm';

function useLinkableEvents() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['calendar', 'linkable-events', user.id],
    queryFn: () => api.get('/calendar/linkable-events'),
    retry: false,
    refetchInterval: 30000,
  });
}

export function AddToCalendar({ eventId }) {
  const [open, setOpen] = useState(false);
  const { data, isError } = useLinkableEvents();
  if (isError && !open) return <span>Calendar unavailable</span>;
  if (!data) return null;
  if (!open && !data.events.some(e => e.eventId === eventId)) return <span>On calendar</span>;
  return (
    <>
      <Button className="events-action" variant="outline" onClick={() => setOpen(true)}>Add to Calendar</Button>
      {open && <CalendarLinkEventForm eventId={eventId} onCancel={() => setOpen(false)} onSaved={() => setOpen(false)} />}
    </>
  );
}

export default function CalendarLinkEventForm({ eventId, onCancel, onSaved }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const { data, isPending, isError } = useLinkableEvents();
  const [choice, setChoice] = useState(eventId ?? '');
  const selected = data?.events.find(e => e.eventId === choice);
  const deadline = selected?.eventType === 'personal';
  const link = useMutation({
    mutationFn: ({ body }) => api.post('/calendar/linked-events', body),
    onSuccess: async (_, { day }) => {
      await client.invalidateQueries({ queryKey: ['calendar'] });
      onSaved(day);
    },
    onError: () => client.invalidateQueries({ queryKey: ['calendar', 'linkable-events'] }),
  });

  function submit(e) {
    e.preventDefault();
    if (selected) link.mutate({
      day: calendarDate(selected.startAt, user.timeZone),
      body: {
        eventId: selected.eventId,
        reminderOffsetMinutes: reminderValue(new FormData(e.currentTarget)),
      },
    });
  }

  return (
    <CalendarDialog title="Add to Calendar" onClose={onCancel}>
      {isPending ? <p role="status">Loading events…</p> : isError ? <p role="alert">Couldn’t load events.</p> :
        !data.events.length || (eventId && !selected) ? <p className="empty-state">No unlinked joined events with an end date available.</p> :
        <form onSubmit={submit}>
          <fieldset disabled={link.isPending}>
            {eventId ? <strong>{selected.title}</strong> : (
              <label>Joined event
                <select required value={choice} onChange={e => setChoice(e.target.value)}>
                  <option value="">Choose an event</option>
                  {data.events.map(event => (
                    <option key={event.eventId} value={event.eventId}>
                      {event.title} · {itemRange({ ...event, kind: event.eventType === 'personal' ? 'deadline' : 'event' }, user.timeZone)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {selected && (
              <>
                <p>{itemRange({ ...selected, kind: deadline ? 'deadline' : 'event' }, user.timeZone)}</p>
                {deadline ? <p>Only the deadline appears on your calendar.</p> :
                  <Overlaps start={selected.startAt} end={selected.endAt} />}
                <CalendarReminderForm deadline={deadline} />
              </>
            )}
            <div className="calendar-form-actions">
              <button type="button" onClick={onCancel}>Cancel</button>
              <button className="calendar-primary" disabled={!selected}>Link event</button>
            </div>
          </fieldset>
        </form>}
      {link.isError && <p role="alert">{link.error.status === 409 ? 'Already linked.' : 'Couldn’t link this event.'}</p>}
    </CalendarDialog>
  );
}
