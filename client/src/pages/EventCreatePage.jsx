import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '@/auth/authContext';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import './EventsPage.css';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function toDhakaInputValue(timestamp) {
  if (!timestamp) return '';

  return new Date(Date.parse(timestamp) + DHAKA_OFFSET_MS)
    .toISOString()
    .slice(0, 16);
}

function EventForm({ options, userId, existingEvent }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [eventType, setEventType] = useState(
    existingEvent?.eventType ?? 'personal',
  );
  const [formError, setFormError] = useState('');

  const isGeneral = eventType === 'general';
  const durationPresets = Object.entries(options.durationPresets);
  // A new plan starts now unless the member picks a later start.
  const [openedAt] = useState(() => new Date().toISOString());
  const initialStart = toDhakaInputValue(existingEvent?.startAt ?? openedAt);
  const initialEnd = toDhakaInputValue(existingEvent?.endAt);
  const initialDurationKeys = new Set(
    existingEvent?.scoring?.options?.map(({ key }) => key) ?? [],
  );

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
      navigate(`/events/${eventId}`, { replace: true });
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    save.reset();

    const fields = new FormData(event.currentTarget);
    const details = {
      title: fields.get('title'),
      objective: fields.get('objective'),
    };

    const startValue = fields.get('startAt');
    const endValue = fields.get('endAt');

    const start = new Date(
      existingEvent && startValue === initialStart
        ? existingEvent.startAt
        : `${startValue}+06:00`,
    );
    const end = endValue
      ? new Date(
          existingEvent && endValue === initialEnd
            ? existingEvent.endAt
            : `${endValue}+06:00`,
        )
      : null;

    if (
      !Number.isFinite(start.getTime()) ||
      (end && (!Number.isFinite(end.getTime()) || end <= start))
    ) {
      setFormError('Enter a valid start time and an end time after it.');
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
      const durationKeys = fields.getAll('durationKeys');

      if (durationKeys.length === 0) {
        setFormError('Choose at least one duration preset.');
        return;
      }

      const breakMinutes = fields.get('breakMinutes');
      const maxSessionsPerDay = fields.get('maxSessionsPerDay');

      save.mutate({
        ...body,
        durationKeys,
        status: fields.get('status'),
        breakMinutes: breakMinutes === '' ? null : Number(breakMinutes),
        maxSessionsPerDay:
          maxSessionsPerDay === '' ? null : Number(maxSessionsPerDay),
      });
    } else {
      save.mutate({
        ...body,
        goalMinutes: Math.round(Number(fields.get('goalHours')) * 60),
      });
    }
  }

  const requestError = save.error?.body;
  const errorMessage =
    formError ||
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
            required
            maxLength={150}
            defaultValue={existingEvent?.title ?? ''}
          />
        </label>

        <label>
          Objective (optional)
          <textarea
            name="objective"
            rows={3}
            defaultValue={existingEvent?.objective ?? ''}
          />
        </label>

        <div className="events-form-row">
          <label>
            Starts (Dhaka)
            <input
              name="startAt"
              type="datetime-local"
              required
              defaultValue={initialStart}
            />
          </label>

          <label>
            {isGeneral ? 'Ends (Dhaka, optional)' : 'Deadline (Dhaka)'}
            <input
              name="endAt"
              type="datetime-local"
              required={!isGeneral}
              defaultValue={initialEnd}
            />
          </label>
        </div>

        {isGeneral ? (
          <>
            <fieldset className="events-preset-list">
              <legend>Duration presets</legend>
              {durationPresets.map(([key, preset]) => (
                <label key={key}>
                  <input
                    name="durationKeys"
                    type="checkbox"
                    value={key}
                    defaultChecked={initialDurationKeys.has(key)}
                  />
                  {preset.minutes} min · {preset.points} base points
                </label>
              ))}
            </fieldset>

            <div className="events-form-row">
              <label>
                Break minutes (optional)
                <input
                  name="breakMinutes"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={existingEvent?.rules?.break_minutes ?? ''}
                />
              </label>

              <label>
                Daily session limit (optional)
                <input
                  name="maxSessionsPerDay"
                  type="number"
                  min={1}
                  step={1}
                  defaultValue={existingEvent?.rules?.max_sessions_per_day ?? ''}
                />
              </label>
            </div>

            <label>
              Status
              <select
                name="status"
                defaultValue={existingEvent?.status === 'draft' ? 'draft' : 'active'}
              >
                <option value="active">Publish</option>
                <option value="draft">Save as draft</option>
              </select>
            </label>
          </>
        ) : (
          <label>
            Goal (hours of work)
            <input
              name="goalHours"
              type="number"
              inputMode="decimal"
              required
              min={0.25}
              max={1000}
              step="any"
              placeholder="e.g. 3"
              defaultValue={
                existingEvent?.goalMinutes ? +(existingEvent.goalMinutes / 60).toFixed(2) : ''
              }
            />
          </label>
        )}

        {errorMessage && <p role="alert">{errorMessage}</p>}

        <Button type="submit" className="events-primary">
          {save.isPending ? 'Saving…' : existingEvent ? 'Save changes' : 'Create event'}
        </Button>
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

      <main className="events-layout events-detail">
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
                  key={isEditing ? eventId : user.id}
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
