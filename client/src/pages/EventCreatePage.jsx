import { localInput, instant } from '@/lib/calendarTime';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/auth/authContext';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import './EventsPage.css';

function EventForm({ options, userId, existingEvent, zone }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [eventType, setEventType] = useState(
    existingEvent?.eventType ?? 'personal',
  );
  const [formError, setFormError] = useState('');

  const isGeneral = eventType === 'general';
  // A new plan starts now unless the member picks a later start.
  const [openedAt] = useState(() => new Date().toISOString());
  const initialStart = localInput(existingEvent?.startAt ?? openedAt, zone);
  const initialEnd = localInput(existingEvent?.endAt, zone);

  const save = useMutation({
    mutationFn: (body) =>
      existingEvent
        ? api.patch(`/events/${existingEvent.eventId}`, body)
        : api.post('/events', body),
    onSuccess: ({ eventId }) => {
      void queryClient.invalidateQueries({ queryKey: ['events', 'list', userId] });
      void queryClient.invalidateQueries({
        queryKey: ['events', 'detail', userId, eventId],
      });
      void queryClient.invalidateQueries({ queryKey: ['calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['timer'] });
      navigate(`/events/${eventId}`, { replace: true });
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    save.reset();

    const fields = new FormData(event.currentTarget);
    const details = {
      title: fields.get('title').trim(),
      objective: fields.get('objective'),
    };

    if (!details.title) {
      setFormError('Enter a title.');
      return;
    }
    const startValue = fields.get('startAt');
    const endValue = fields.get('endAt');

    const start = new Date(instant(startValue, zone, existingEvent?.startAt));
    const end = new Date(instant(endValue, zone, existingEvent?.endAt));

    if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start) {
      setFormError('Choose valid local times with the end after the start. Check for a daylight saving gap.');
      return;
    }

    if (!existingEvent && !isGeneral && end.getTime() <= Date.now()) {
      setFormError('Choose a deadline in the future.');
      return;
    }

    const body = {
      ...details,
      eventType,
      startAt: start.toISOString(),
      endAt: end?.toISOString() ?? null,
    };

    if (isGeneral) {
      save.mutate({ ...body, status: fields.get('status') ?? 'active' });
    } else {
      const goalMinutes = Number(fields.get('goalHours')) * 60 + Number(fields.get('goalMinutes'));
      if (!Number.isInteger(goalMinutes) || goalMinutes < 1 || goalMinutes > 60000) {
        setFormError('Choose a goal between 1 minute and 1,000 hours.');
        return;
      }
      save.mutate({ ...body, goalMinutes });
    }
  }

  const requestError = save.error?.body;
  const errorMessage =
    formError ||
    (requestError?.error === 'run_in_progress' && 'Wait for the last run to finish before extending this event.') ||
    (requestError?.error === 'start_locked' && 'The start time cannot change after work begins.') ||
    (requestError?.error === 'deadline_locked' && 'You can only extend this deadline after work begins.') ||
    (requestError?.error === 'already_published' && 'Published events cannot return to draft.') ||
    (requestError?.error === 'insufficient_exp' &&
      `You need ${requestError.minExp} EXP to create a personal event.`) ||
    requestError?.issues?.[0]?.message ||
    (save.isError && 'Couldn’t save the event. Check the fields and try again.');

  return (
    <form className="events-form" onSubmit={handleSubmit}>
      <fieldset className="events-form" disabled={save.isPending}>
        {options.canCreateGeneral && !existingEvent && (
          <label>
            Event type
            <select
              value={eventType}
              onChange={(event) => {
                setEventType(event.target.value);
                setFormError('');
                save.reset();
              }}
            >
              <option value="general">General</option>
              <option value="personal">Personal</option>
            </select>
          </label>
        )}

        <label>
          Title
          <input
            name="title"
            placeholder={isGeneral ? "Finals study week" : "Finish the project report"}
            required
            maxLength={150}
            defaultValue={existingEvent?.title ?? ''}
          />
        </label>

        <label>
          Objective (optional)
          <textarea
            name="objective"
            placeholder="What do you want to accomplish?"
            rows={3}
            defaultValue={existingEvent?.objective ?? ''}
          />
        </label>

        <p className="events-meta">Time zone · {zone}</p>
        <div className="events-form-row">
          <label>
            Starts
            <input
              name="startAt"
              type="datetime-local"
              required
              defaultValue={initialStart}
            />
          </label>

          <label>
            {isGeneral ? 'Ends' : 'Deadline'}
            <input
              name="endAt"
              type="datetime-local"
              required
              defaultValue={initialEnd}
            />
          </label>
        </div>

        {isGeneral && (!existingEvent || existingEvent.status === 'draft') && (
          <label>
            Status
            <select name="status" defaultValue={existingEvent ? 'draft' : 'active'}>
              <option value="active">Publish</option>
              <option value="draft">Save as draft</option>
            </select>
          </label>
        )}

        {!isGeneral && (
          <div className="events-form-row">
            <label>
              Goal hours
              <input name="goalHours" type="number" min="0" max="1000" step="1"
                defaultValue={Math.floor((existingEvent?.goalMinutes ?? 0) / 60)} />
            </label>
            <label>
              Goal minutes
              <input name="goalMinutes" type="number" min="0" max="59" step="1"
                defaultValue={(existingEvent?.goalMinutes ?? 0) % 60} />
            </label>
          </div>
        )}

        <p className="events-meta">{isGeneral
          ? 'Members choose their own timers. Publishing is permanent. After work begins, you can only extend the schedule.'
          : 'Set a work goal between 1 minute and 1,000 hours. You can keep working past your goal until the deadline.'}</p>
        {errorMessage && <p role="alert">{errorMessage}</p>}

        <div className="event-actions">
        <Button type="submit" className="events-primary">
          {save.isPending ? 'Saving…' : existingEvent ? 'Save changes' : 'Create event'}
        </Button>
        <Button asChild variant="outline" className="events-action">
          <Link to={existingEvent ? `/events/${existingEvent.eventId}` : '/events'}>Cancel</Link>
        </Button>
        </div>
      </fieldset>
    </form>
  );
}

export default function EventCreatePage({ mode = 'create' }) {
  const { user } = useAuth();
  const { eventId } = useParams();
  const isEditing = mode === 'edit';

  const optionsQuery = useQuery({
    queryKey: ['events', 'creation-options', user.id],
    queryFn: () => api.get('/events/creation-options'),
    retry: false,
  });

  const eventQuery = useQuery({
    queryKey: ['events', 'detail', user.id, eventId],
    queryFn: () => api.get(`/events/${encodeURIComponent(eventId)}`),
    enabled: isEditing,
    retry: false,
  });

  const options = optionsQuery.data;
  const existingEvent = isEditing ? eventQuery.data?.event : undefined;
  const isPending = optionsQuery.isPending || (isEditing && eventQuery.isPending);
  const isError = optionsQuery.isError || (isEditing && eventQuery.isError);
  const eventNotFound = isEditing && eventQuery.error?.status === 404;

  const canEdit =
    existingEvent?.isCreator &&
    existingEvent.phase !== 'archived' &&
    (existingEvent.eventType === 'personal' || user.role === 'admin');

  const canCreate = options?.canCreateGeneral || options?.canCreatePersonal;
  const canSubmit = isEditing ? canEdit : canCreate;

  function retry() {
    if (optionsQuery.isError) void optionsQuery.refetch();
    if (isEditing && eventQuery.isError) void eventQuery.refetch();
  }

  return (
    <div className="events-page">
      <SignedInNav />

      <main className="events-layout events-detail event-editor">
        <Link className="events-back" to={isEditing ? `/events/${eventId}` : '/events'}>
          {isEditing ? '← Back to event' : '← Back to Events'}
        </Link>

        <Card className="events-header">
          <CardContent className="events-card-content">
            <h1>{isEditing ? 'Edit event' : 'Create event'}</h1>

            {isPending && <p role="status">Loading event options…</p>}

            {isError && (
              <div className="events-state">
                <p role="alert">
                  {eventNotFound ? 'Event not found.' : 'Couldn’t load the event form.'}
                </p>
                {!eventNotFound && (
                  <Button
                    type="button"
                    variant="outline"
                    className="events-action"
                    onClick={retry}
                  >
                    Try again
                  </Button>
                )}
              </div>
            )}

            {!isPending && !isError && (
              canSubmit ? (
                <EventForm
                  zone={user.timeZone}
                  key={(isEditing ? eventId : user.id) + user.timeZone}
                  options={options}
                  userId={user.id}
                  existingEvent={existingEvent}
                />
              ) : (
                <p>
                  {isEditing
                    ? 'This event can’t be edited from your account.'
                    : `You need ${options.minExp} EXP to create a personal event.`}
                </p>
              )
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
