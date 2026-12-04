import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCountdown } from '@/lib/timer';
import TimerPresetForm from './TimerPresetForm.jsx';

const RING_RADIUS = 88;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const phaseLabels = { focus: 'Focus', break: 'Break', idle: 'Ready' };

const startErrors = {
  session_already_active: 'A session is already running.',
  pomodoro_not_configured: 'The Pomodoro event isn’t set up yet.',
  event_not_ongoing: 'The Pomodoro event isn’t open right now.',
  preset_not_found: 'This timer no longer exists. Reload the page.',
  settings_out_of_range: 'This timer’s work time is above the current limit. Edit it first.',
};

// One preset as a full timer. `busy` = another timer's session is running.
export default function TimerCard({
  preset,
  phase,
  session,
  limits,
  available,
  busy,
  canClose,
  startError,
  starting,
  ending,
  onStart,
  onEnd,
  onSkipBreak,
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [confirmingEnd, setConfirmingEnd] = useState(false);

  const close = useMutation({
    mutationFn: () => api.delete(`/timer/presets/${preset.presetId}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['timer'] }),
  });

  const idle = phase.name === 'idle';
  const locked = busy || !idle; // edit and close only while nothing runs here or elsewhere
  // While running, show the session's own copy of the settings (the preset may differ after an edit).
  const workMinutes = session ? session.plannedSeconds / 60 : preset.workMinutes;
  const breakMinutes = session ? session.breakMinutes : preset.breakMinutes;
  const fractionDone = phase.totalMs > 0 ? 1 - phase.remainingMs / phase.totalMs : 0;
  const titleId = `timer-${preset.presetId}-title`;

  return (
    <Card className={`timer-card timer-card-${phase.name}`} aria-labelledby={titleId}>
      <CardContent className="timer-card-content">
        <div className="timer-card-header">
          <div className="timer-title">
            <h2 id={titleId}>{session?.sessionName ?? preset.name}</h2>
            <p className="timer-muted">
              {workMinutes} min work
              {breakMinutes > 0 ? ` · ${breakMinutes} min break` : ' · no break'}
            </p>
          </div>

          {!editing && !confirmingClose && (
            <div className="timer-card-tools">
              <Button type="button" variant="ghost" disabled={locked} onClick={() => setEditing(true)}>
                Edit
              </Button>
              {canClose && (
                <Button
                  type="button"
                  variant="ghost"
                  className="timer-close"
                  aria-label={`Close ${preset.name}`}
                  disabled={locked}
                  onClick={() => setConfirmingClose(true)}
                >
                  <X size={18} weight="bold" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
        </div>

        {confirmingClose && (
          <div className="timer-confirm timer-confirm-start" role="group" aria-label={`Close ${preset.name}`}>
            <span>Are you sure?</span>
            <Button
              type="button"
              className="timer-danger"
              disabled={close.isPending}
              onClick={() => close.mutate()}
            >
              Delete
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmingClose(false)}>
              Cancel
            </Button>
          </div>
        )}
        {close.isError && (
          <p className="timer-field-error" role="alert">
            Couldn’t close this timer. Try again.
          </p>
        )}

        {editing ? (
          <TimerPresetForm mode="edit" preset={preset} limits={limits} onDone={() => setEditing(false)} />
        ) : (
          <>
            <div className={`timer-dial timer-dial-${phase.name}`}>
              <svg viewBox="0 0 200 200" aria-hidden="true">
                <circle className="timer-ring-track" cx="100" cy="100" r={RING_RADIUS} />
                <circle
                  className="timer-ring-progress"
                  cx="100"
                  cy="100"
                  r={RING_RADIUS}
                  strokeDasharray={RING_LENGTH}
                  strokeDashoffset={RING_LENGTH * (1 - fractionDone)}
                />
              </svg>
              <div className="timer-readout">
                <span className="timer-phase">{phaseLabels[phase.name]}</span>
                <span className="timer-time" role="timer" aria-live="off">
                  {formatCountdown(phase.remainingMs / 1000)}
                </span>
              </div>
            </div>

            <div className="timer-actions">
              {idle && (
                <Button
                  type="button"
                  className="timer-primary"
                  disabled={!available || busy || starting}
                  onClick={onStart}
                >
                  {starting ? 'Starting…' : 'Start'}
                </Button>
              )}

              {phase.name === 'focus' &&
                (confirmingEnd ? (
                  <div className="timer-confirm" role="group" aria-label="Confirm ending early">
                    <span>End now? The time so far is kept.</span>
                    <Button
                      type="button"
                      className="timer-danger"
                      disabled={ending}
                      onClick={() => {
                        setConfirmingEnd(false);
                        onEnd();
                      }}
                    >
                      End session
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => setConfirmingEnd(false)}>
                      Keep going
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="outline" onClick={() => setConfirmingEnd(true)}>
                    End early
                  </Button>
                ))}

              {phase.name === 'break' && (
                <Button type="button" variant="outline" onClick={onSkipBreak}>
                  Skip break
                </Button>
              )}
            </div>

            {startError && (
              <p className="timer-field-error" role="alert">
                {startErrors[startError] ?? 'Couldn’t start the session. Try again.'}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
