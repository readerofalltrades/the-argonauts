import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';
import { calendarDate, defaultStart, instant, localInput, reminderValue } from '@/lib/calendarTime';
import CalendarDialog, { Overlaps } from './CalendarDialog';
import CalendarReminderForm from './CalendarReminderForm';

export default function CalendarItemForm({ date, item, onCancel, onSaved }) {
  const { user } = useAuth();
  const zone = user.timeZone;
  const client = useQueryClient();
  const [initial] = useState(() => item ? Date.parse(item.startAt) : defaultStart(date, zone));
  const [start, setStart] = useState(() => localInput(initial, zone));
  const [finish, setFinish] = useState(() => item ? Date.parse(item.endAt) : initial + 3600000);
  const [end, setEnd] = useState(() => localInput(finish, zone));
  const [duration, setDuration] = useState(finish - initial || 3600000);
  const startMs = instant(start, zone, initial);
  const endMs = instant(end, zone, finish);
  const valid = endMs > startMs;
  const save = useMutation({
    mutationFn: body => item ? api.patch('/calendar/items/' + item.itemId, body)
      : api.post('/calendar/items', body),
    onSuccess: (_, body) => {
      void client.invalidateQueries({ queryKey: ['calendar'] });
      onSaved(calendarDate(body.startAt, zone));
    },
  });

  function changeStart(value) {
    setStart(value);
    const next = instant(value, zone, initial) + duration;
    if (Number.isFinite(next)) {
      setFinish(next);
      setEnd(localInput(next, zone));
    }
  }

  function changeEnd(value) {
    setEnd(value);
    const next = instant(value, zone, finish);
    if (next > startMs) setDuration(next - startMs);
  }

  function submit(e) {
    e.preventDefault();
    if (!valid) return;
    const fields = new FormData(e.currentTarget);
    save.mutate({
      title: fields.get('title').trim(),
      description: fields.get('description').trim(),
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      reminderOffsetMinutes: reminderValue(fields),
    });
  }

  return (
    <CalendarDialog title={item ? 'Edit personal item' : 'Add personal item'} onClose={onCancel}>
      <form onSubmit={submit}>
        <fieldset disabled={save.isPending}>
          <label>Title<input name="title" required pattern=".*\S.*" maxLength={150} defaultValue={item?.title} /></label>
          <label>Notes (optional)<textarea rows={2} name="description" maxLength={2000} defaultValue={item?.description} /></label>
          <div className="calendar-form-times">
            <label>Start<input type="datetime-local" required value={start} onChange={e => changeStart(e.target.value)} /></label>
            <label>End<input type="datetime-local" required value={end} onChange={e => changeEnd(e.target.value)} /></label>
          </div>
          {valid ? <Overlaps start={new Date(startMs).toISOString()} end={new Date(endMs).toISOString()}
            exclude={item?.itemId} /> :
            <p role="alert">Choose valid local times with the end after the start. Check for a daylight saving gap.</p>}
          <CalendarReminderForm minutes={item?.reminderOffsetMinutes} />
          {save.isError && <p role="alert">Couldn’t save. Check the fields and try again.</p>}
          <div className="calendar-form-actions">
            <button type="button" onClick={onCancel}>Cancel</button>
            <button className="calendar-primary" disabled={!valid}>Save item</button>
          </div>
        </fieldset>
      </form>
    </CalendarDialog>
  );
}
