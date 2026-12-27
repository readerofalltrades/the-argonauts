import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/authContext';
import { api } from '@/lib/api';
import { itemRange, reminderText, reminderValue } from '@/lib/calendarTime';
import CalendarDialog from './CalendarDialog';
import CalendarReminderForm from './CalendarReminderForm';

export default function CalendarItemDetails({ item, onEdit, onClose }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [mode, setMode] = useState('details');
  const linked = !!item.eventId;
  const deadline = item.kind === 'deadline';
  const path = '/calendar/items/' + item.itemId;
  const action = linked ? 'Unlink' : 'Delete';
  const change = useMutation({
    mutationFn: body => body ? api.patch(path + '/reminder', body) : api.delete(path),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['calendar'] });
      onClose();
    },
  });
  return (
    <CalendarDialog title={item.title} onClose={onClose}>
      <p>{itemRange(item, user.timeZone)}</p>
      {item.description && <p className="calendar-item-description">{item.description}</p>}
      {linked && <Link to={'/events/' + item.eventId}>View event →</Link>}
      {mode === 'reminder' ? (
        <form onSubmit={e => {
          e.preventDefault();
          change.mutate({ reminderOffsetMinutes: reminderValue(new FormData(e.currentTarget)) });
        }}>
          <fieldset disabled={change.isPending}>
            <CalendarReminderForm minutes={item.reminderOffsetMinutes} deadline={deadline} />
            <button className="calendar-primary">Save reminder</button>
          </fieldset>
        </form>
      ) : mode === 'confirm' ? (
        <div className="calendar-delete-confirmation">
          <p>{linked ? 'Remove this link and reminder? Your membership stays unchanged.' : 'Delete this personal item and its reminder?'}</p>
          <div className="calendar-form-actions">
            <button disabled={change.isPending} onClick={onClose}>Cancel</button>
            <button className="calendar-delete-button" disabled={change.isPending}
              onClick={() => change.mutate(null)}>Confirm {action.toLowerCase()}</button>
          </div>
        </div>
      ) : (
        <>
          <p>Reminder · {reminderText(item.reminderOffsetMinutes, deadline)}</p>
          <div className="calendar-form-actions">
            <button className="action-remove" onClick={() => setMode('confirm')}>{action}</button>
            <button className="calendar-primary" onClick={linked ? () => setMode('reminder') : onEdit}>
              {linked ? 'Change reminder' : 'Edit'}
            </button>
          </div>
        </>
      )}
      {change.isError && <p role="alert">Couldn’t update the item. Refresh and try again.</p>}
    </CalendarDialog>
  );
}
