import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

export default function CalendarReminderForm({ item, onClose }) {
  const queryClient = useQueryClient();

  const saveReminder = useMutation({
    mutationFn: (reminderOffsetMinutes) =>
      api.patch(`/calendar/items/${item.itemId}/reminder`, {
        reminderOffsetMinutes,
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar', 'items'] }),
        queryClient.invalidateQueries({ queryKey: ['calendar', 'reminders'] }),
      ]);
      onClose();
    },
  });

  function handleSubmit(event) {
    event.preventDefault();

    const fields = new FormData(event.currentTarget);
    const value = fields.get('reminder').trim();
    saveReminder.mutate(value === '' ? null : Number(value));
  }

  return (
    <form className="calendar-item-form" onSubmit={handleSubmit}>
      <fieldset disabled={saveReminder.isPending}>
        <legend>Change reminder</legend>

        <label>
          Minutes before start
          <input
            name="reminder"
            type="number"
            min={0}
            max={10080}
            step={1}
            defaultValue={item.reminderOffsetMinutes ?? ''}
          />
        </label>

        <p>Leave blank for no reminder, or enter 0 for a reminder at start time.</p>

        {saveReminder.isError && (
          <p role="alert">Couldn’t save the reminder. Please try again.</p>
        )}

        <div className="calendar-form-actions">
          <Button
            type="button"
            variant="outline"
            className="calendar-secondary"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" className="calendar-primary">
            {saveReminder.isPending ? 'Saving…' : 'Save reminder'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
