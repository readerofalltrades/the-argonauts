import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { TIMER_TEMPLATES, formatMinutes } from '@/lib/timer';

const NEW_PRESET = { name: '', workMinutes: 25, breakMinutes: 5, reps: 1 };

const serverErrors = {
  name_out_of_range: 'Name is too short or too long.',
  work_out_of_range: 'Work time is outside the allowed range.',
  break_out_of_range: 'Break time must be 0 or more.',
  break_longer_than_work: 'Break cannot be longer than the work time.',
  reps_out_of_range: 'Reps are outside the allowed range.',
  preset_limit_reached: 'You already have the maximum number of timers.',
  event_not_available: 'This event has ended or was removed.',
  preset_not_found: 'This timer no longer exists. Reload the page.',
  preset_in_use: 'This timer is running. Edit it after the session and its break end.',
};

function validate({ nameText, workText, breakText, repsText }, { minWorkMinutes, maxWorkMinutes, maxNameLength, maxReps }) {
  const name = nameText.trim();
  const workMinutes = Number(workText);
  const breakMinutes = Number(breakText);
  const reps = Number(repsText);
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

  if (repsText === '' || !Number.isInteger(reps) || reps < 1 || reps > maxReps) {
    errors.reps = `Enter a whole number from 1 to ${maxReps}.`;
  }

  return { errors, values: { name, workMinutes, breakMinutes, reps } };
}

// mode "edit" changes `preset`; mode "new" creates one for `eventId` (null = "Just focus"). Both close through onDone.
export default function TimerPresetForm({ mode, preset, eventId, limits, onDone }) {
  const queryClient = useQueryClient();
  const initial = mode === 'new' ? NEW_PRESET : preset;
  const idPrefix = `timer-${mode === 'new' ? 'new' : preset.presetId}`;
  const [nameText, setNameText] = useState(initial.name);
  const [workText, setWorkText] = useState(String(initial.workMinutes));
  const [breakText, setBreakText] = useState(String(initial.breakMinutes));
  const [repsText, setRepsText] = useState(String(initial.reps));
  const [showErrors, setShowErrors] = useState(false);

  const { errors, values } = validate({ nameText, workText, breakText, repsText }, limits);
  const unchanged =
    mode === 'edit' &&
    values.name === preset.name &&
    values.workMinutes === preset.workMinutes &&
    values.breakMinutes === preset.breakMinutes &&
    values.reps === preset.reps;

  const save = useMutation({
    mutationFn: (body) =>
      mode === 'new'
        ? api.post('/timer/presets', { ...body, eventId })
        : api.put(`/timer/presets/${preset.presetId}`, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['timer'] });
      onDone();
    },
  });

  function applyTemplate(template) {
    setNameText(template.name);
    setWorkText(String(template.workMinutes));
    setBreakText(String(template.breakMinutes));
    setRepsText(String(template.reps));
  }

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
      {mode === 'new' && (
        <div className="timer-templates" role="group" aria-label="Fill in a ready-made timer">
          {TIMER_TEMPLATES.map((template) => (
            <Button
              key={template.name}
              type="button"
              variant="outline"
              onClick={() => applyTemplate(template)}
            >
              {template.name}
            </Button>
          ))}
        </div>
      )}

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

        <label className="timer-field">
          <span>Reps</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max={limits.maxReps}
            step="1"
            value={repsText}
            aria-invalid={showErrors && Boolean(errors.reps)}
            aria-describedby={describedBy('reps')}
            onChange={(e) => setRepsText(e.target.value)}
          />
          {fieldError('reps')}
        </label>
      </div>

      {Object.keys(errors).length === 0 && (
        <p className="timer-muted">
          Total {formatMinutes((values.workMinutes + values.breakMinutes) * values.reps)}
        </p>
      )}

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
