import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';

const NEW_PRESET = { name: '', workMinutes: 25, breakMinutes: 5 };

const serverErrors = {
  name_out_of_range: 'Name is too short or too long.',
  work_out_of_range: 'Work time is outside the allowed range.',
  break_out_of_range: 'Break time must be 0 or more.',
  break_longer_than_work: 'Break cannot be longer than the work time.',
  preset_limit_reached: 'You already have the maximum number of timers.',
  preset_not_found: 'This timer no longer exists. Reload the page.',
  preset_in_use: 'This timer is running. Edit it after the session ends.',
};

function validate(nameText, workText, breakText, { minWorkMinutes, maxWorkMinutes, maxNameLength }) {
  const name = nameText.trim();
  const workMinutes = Number(workText);
  const breakMinutes = Number(breakText);
  const errors = {};

  if (name.length < 1 || name.length > maxNameLength) {
    errors.name = `Enter a name of 1 to ${maxNameLength} characters.`;
  }
  if (workText === '' || !Number.isInteger(workMinutes) || workMinutes < minWorkMinutes || workMinutes > maxWorkMinutes) {
    errors.work = `Enter a whole number from ${minWorkMinutes} to ${maxWorkMinutes}.`;
  }
  if (breakText === '' || !Number.isInteger(breakMinutes) || breakMinutes < 0) {
    errors.break = 'Enter a whole number, 0 for no break.';
  } else if (!errors.work && breakMinutes > workMinutes) {
    errors.break = 'Break cannot be longer than the work time.';
  }

  return { errors, values: { name, workMinutes, breakMinutes } };
}

// mode "edit" changes `preset`; mode "new" creates one. Both close through onDone.
export default function TimerPresetForm({ mode, preset, limits, onDone }) {
  const queryClient = useQueryClient();
  const initial = mode === 'new' ? NEW_PRESET : preset;
  const idPrefix = `timer-${mode === 'new' ? 'new' : preset.presetId}`;
  const [nameText, setNameText] = useState(initial.name);
  const [workText, setWorkText] = useState(String(initial.workMinutes));
  const [breakText, setBreakText] = useState(String(initial.breakMinutes));
  const [showErrors, setShowErrors] = useState(false);

  const { errors, values } = validate(nameText, workText, breakText, limits);
  const unchanged =
    mode === 'edit' &&
    values.name === preset.name &&
    values.workMinutes === preset.workMinutes &&
    values.breakMinutes === preset.breakMinutes;

  const save = useMutation({
    mutationFn: (body) =>
      mode === 'new'
        ? api.post('/timer/presets', body)
        : api.put(`/timer/presets/${preset.presetId}`, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['timer'] });
      onDone();
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    setShowErrors(true);
    if (Object.keys(errors).length === 0) save.mutate(values);
  }

  const serverError = save.error?.body?.error;
  const errorId = (key) => `${idPrefix}-${key}-error`;
  const fieldError = (key) =>
    showErrors && errors[key] ? (
      <small id={errorId(key)} className="timer-field-error">
        {errors[key]}
      </small>
    ) : null;
  const describedBy = (key) => (showErrors && errors[key] ? errorId(key) : undefined);

  return (
    <form className="timer-settings" onSubmit={handleSubmit} noValidate>
      <label className="timer-field">
        <span>Name</span>
        <input
          type="text"
          value={nameText}
          maxLength={limits.maxNameLength}
          placeholder={mode === 'new' ? 'e.g. Deep work' : undefined}
          autoFocus
          aria-invalid={showErrors && Boolean(errors.name)}
          aria-describedby={describedBy('name')}
          onChange={(e) => setNameText(e.target.value)}
        />
        {fieldError('name')}
      </label>

      <div className="timer-settings-fields">
        <label className="timer-field">
          <span>Work (minutes)</span>
          <input
            type="number"
            inputMode="numeric"
            min={limits.minWorkMinutes}
            max={limits.maxWorkMinutes}
            step="1"
            value={workText}
            aria-invalid={showErrors && Boolean(errors.work)}
            aria-describedby={describedBy('work')}
            onChange={(e) => setWorkText(e.target.value)}
          />
          {fieldError('work')}
        </label>

        <label className="timer-field">
          <span>Break (minutes)</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={breakText}
            aria-invalid={showErrors && Boolean(errors.break)}
            aria-describedby={describedBy('break')}
            onChange={(e) => setBreakText(e.target.value)}
          />
          {fieldError('break')}
        </label>
      </div>

      {serverError && (
        <p className="timer-field-error" role="alert">
          {serverErrors[serverError] ?? 'Something went wrong. Try again.'}
        </p>
      )}

      <div className="timer-form-actions">
        <Button type="submit" className="timer-primary timer-save" disabled={unchanged || save.isPending}>
          {save.isPending ? 'Saving…' : mode === 'new' ? 'Add' : 'Save'}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
