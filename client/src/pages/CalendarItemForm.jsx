import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

const reminderOptions = [
  ['', 'None'],
  ['0', 'At start time'],
  ['15', '15 minutes before'],
  ['60', '1 hour before'],
  ['1440', '1 day before'],
];

function toDhakaInputValue(timestamp) {
  return new Date(Date.parse(timestamp) + DHAKA_OFFSET_MS)
    .toISOString()
    .slice(0, 16);
}

export default function CalendarItemForm({ date, item, onCancel, onSaved }) {
  const headingId = useId();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const isEditing = Boolean(item);
  const selectedDay = date.toISOString().slice(0, 10);
  const initialStart = item
    ? toDhakaInputValue(item.startAt)
    : `${selectedDay}T09:00`;
  const initialEnd = item
    ? toDhakaInputValue(item.endAt)
    : `${selectedDay}T10:00`;
  const initialReminder = String(item?.reminderOffsetMinutes ?? '');
  const hasCustomReminder = !reminderOptions.some(
    ([value]) => value === initialReminder,
  );

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const fields = new FormData(event.currentTarget);
    const title = String(fields.get('title')).trim();
    const startLocal = String(fields.get('startAt'));
    const endLocal = String(fields.get('endAt'));
    const reminder = String(fields.get('reminder'));

    if (!title) {
      setError('Enter a title.');
      return;
    }

    const startAt = new Date(
      item && startLocal === initialStart ? item.startAt : `${startLocal}+06:00`,
    );
    const endAt = new Date(
      item && endLocal === initialEnd ? item.endAt : `${endLocal}+06:00`,
    );

    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      endAt <= startAt
    ) {
      setError('Enter a start time and an end time after it.');
      return;
    }

    const body = {
      title,
      description: String(fields.get('description')).trim(),
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
      reminderOffsetMinutes: reminder === '' ? null : Number(reminder),
    };

    setIsSaving(true);

    try {
      if (item) {
        await api.patch(`/calendar/items/${item.itemId}`, body);
      } else {
        await api.post('/calendar/items', body);
      }
    } catch {
      setError('Couldn’t save the item. Please try again.');
      setIsSaving(false);
      return;
    }

    void queryClient.invalidateQueries({ queryKey: ['calendar', 'items'] });
    onSaved(new Date(`${startLocal.slice(0, 10)}T00:00:00Z`));
  }

  return (
    <form
      id={isEditing ? undefined : 'calendar-item-form'}
      className="calendar-item-form"
      onSubmit={handleSubmit}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>
        {isEditing ? 'Edit personal item' : 'Add a personal item'}
      </h2>

      <fieldset disabled={isSaving}>
        <legend>Schedule in Dhaka time</legend>

        <label>
          Title
          <input
            name="title"
            defaultValue={item?.title ?? ''}
            maxLength={150}
            required
          />
        </label>

        <div className="calendar-form-times">
          <label>
            Start
            <input
              name="startAt"
              type="datetime-local"
              defaultValue={initialStart}
              required
            />
          </label>

          <label>
            End
            <input
              name="endAt"
              type="datetime-local"
              defaultValue={initialEnd}
              required
            />
          </label>
        </div>

        <label>
          Description (optional)
          <textarea
            name="description"
            defaultValue={item?.description ?? ''}
            rows={3}
            maxLength={2000}
          />
        </label>

        <label>
          Reminder
          <select name="reminder" defaultValue={initialReminder}>
            {reminderOptions.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
            {hasCustomReminder && (
              <option value={initialReminder}>
                {initialReminder} minutes before
              </option>
            )}
          </select>
        </label>

        <div className="calendar-form-actions">
          <Button
            type="button"
            variant="outline"
            className="calendar-secondary"
            onClick={onCancel}
          >
            Cancel
          </Button>

          <Button type="submit" className="calendar-primary">
            {isSaving ? 'Saving…' : 'Save item'}
          </Button>
        </div>
      </fieldset>

      {error && <p role="alert">{error}</p>}
    </form>
  );
}
