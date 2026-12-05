import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import CalendarReminderForm from './CalendarReminderForm.jsx';
import { Link } from 'react-router';
const dateTimeLabel = new Intl.DateTimeFormat(undefined, {
  timeZone: 'Asia/Dhaka',
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatReminder(minutes) {
  if (minutes == null) return 'None';
  if (minutes === 0) return 'At start time';
  return `${minutes} min before start`;
}

export default function CalendarItemDetails({ item, onEdit, onClose }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isEditingReminder, setIsEditingReminder] = useState(false);
  const queryClient = useQueryClient();
  const isLinked = item.kind === 'event';

  const deleteItem = useMutation({
    mutationFn: () => api.delete(`/calendar/items/${item.itemId}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'items'] });
      void queryClient.invalidateQueries({ queryKey: ['calendar', 'reminders'] });
      void queryClient.invalidateQueries({
        queryKey: ['calendar', 'linkable-events'],
      });
      onClose();
    },
  });

  function cancelDelete() {
    deleteItem.reset();
    setConfirmDelete(false);
  }

  return (
    <Card className="calendar-schedule">
      <CardContent className="calendar-schedule-content calendar-item-details">
        <div className="calendar-title-row">
          <h2>{item.title}</h2>

          <div className="calendar-form-actions">
            {!confirmDelete && !isEditingReminder && (
              <>
                {isLinked && item.eventId && (
                  <Button asChild variant="outline" className="calendar-secondary">
                    <Link to={`/events/${item.eventId}`}>View event</Link>
                  </Button>
                )}

                {isLinked ? (
                  <Button
                    type="button"
                    className="calendar-primary"
                    onClick={() => setIsEditingReminder(true)}
                  >
                    Change reminder
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="calendar-primary"
                    onClick={onEdit}
                  >
                    Edit
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="calendar-secondary"
                  onClick={() => setConfirmDelete(true)}
                >
                  {isLinked ? 'Remove from calendar' : 'Delete'}
                </Button>
              </>
            )}

            <Button
              type="button"
              variant="outline"
              className="calendar-secondary"
              disabled={deleteItem.isPending}
              onClick={onClose}
            >
              Close details
            </Button>
          </div>
        </div>

        <p>{isLinked ? 'Linked event' : 'Personal item'}</p>

        <dl>
          <dt>Start · Dhaka time</dt>
          <dd>
            <time dateTime={item.startAt}>
              {dateTimeLabel.format(new Date(item.startAt))}
            </time>
          </dd>

          <dt>End · Dhaka time</dt>
          <dd>
            <time dateTime={item.endAt}>
              {dateTimeLabel.format(new Date(item.endAt))}
            </time>
          </dd>

          <dt>Reminder</dt>
          <dd>{formatReminder(item.reminderOffsetMinutes)}</dd>
        </dl>

        {item.description && (
          <p className="calendar-item-description">{item.description}</p>
        )}

        {isEditingReminder && (
          <CalendarReminderForm
            item={item}
            onClose={() => setIsEditingReminder(false)}
          />
        )}

        {confirmDelete && (
          <div className="calendar-delete-confirmation">
            <p>
              {isLinked
                ? 'Remove this event from your calendar? You’ll still be joined.'
                : 'Delete this personal item? This can’t be undone.'}
            </p>

            {deleteItem.isError && (
              <p role="alert">
                {isLinked
                  ? 'Couldn’t remove the calendar link. Please try again.'
                  : 'Couldn’t delete the item. Please try again.'}
              </p>
            )}

            <div className="calendar-form-actions">
              <Button
                type="button"
                variant="outline"
                className="calendar-secondary"
                disabled={deleteItem.isPending}
                onClick={cancelDelete}
              >
                {isLinked ? 'Keep link' : 'Keep item'}
              </Button>

              <Button
                type="button"
                variant="destructive"
                className="calendar-delete-button"
                disabled={deleteItem.isPending}
                onClick={() => deleteItem.mutate()}
              >
                {deleteItem.isPending
                  ? 'Removing…'
                  : isLinked
                    ? 'Remove link'
                    : 'Delete item'}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
