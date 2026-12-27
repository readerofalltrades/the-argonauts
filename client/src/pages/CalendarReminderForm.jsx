import { useState } from 'react';
import { reminderText } from '@/lib/calendarTime';

const presets = [0, 15, 30, 60, 1440];

export default function CalendarReminderForm({ minutes, deadline = false }) {
  const [mode, setMode] = useState(minutes == null ? 'none' :
    presets.includes(minutes) ? String(minutes) : 'custom');
  return (
    <>
      <label>
        Reminder
        <select name="reminder" value={mode} onChange={e => setMode(e.target.value)}>
          <option value="none">None</option>
          {presets.map(n => <option key={n} value={n}>{reminderText(n, deadline)}</option>)}
          <option value="custom">Custom</option>
        </select>
      </label>
      {mode === 'custom' && (
        <label>
          Minutes before {deadline ? 'deadline' : 'start'} (0–10080)
          <input name="minutes" type="number" required min="0" max="10080" step="1"
            defaultValue={minutes ?? 15} />
        </label>
      )}
    </>
  );
}
