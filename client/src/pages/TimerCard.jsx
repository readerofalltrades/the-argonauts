import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCountdown, formatMinutes } from '@/lib/timer';
import TimerPresetForm from './TimerPresetForm.jsx';

const RING_RADIUS = 88;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const phaseLabels = { focus: 'Focus', workDone: 'Work done', break: 'Break', waiting: 'Ready', idle: 'Ready' };

const startErrors = {
  session_already_active: 'A session is already running.',
  pomodoro_not_configured: 'Timers aren’t set up yet.',
  event_not_ongoing: 'Timers aren’t available right now.',
  event_not_available: 'This event has ended or was removed. Extend its deadline or pick something else.',
  break_in_progress: 'Finish or skip the current break first.',
  round_not_available: 'That rep can’t be started any more. Start the timer again.',
  preset_not_found: 'This timer no longer exists. Reload the page.',
  work_out_of_range: 'This timer’s work time is above the current limit. Edit it first.',
};

// One preset as a full timer. `busy` = another timer is running or on its break.
export default function TimerCard({
  preset,
  phase,
  session,
  workingOn,
  limits,
  available,
  busy,
  canClose,
  startError,
  starting,
  ending,
  stopping,
  pausing,
  changingBreak,
  onStart,
  onPause,
  onResume,
  onEnd,
  onNextRep,
  onStartBreak,
  onSkipBreak,
  onStopRun,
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
  const workDone = phase.name === 'workDone';
  const onBreak = phase.name === 'break';
  const waiting = phase.name === 'waiting';
  const betweenReps = workDone || onBreak; // the next rep waits for the member either way
  const breakBusy = changingBreak || starting || stopping;
  const locked = busy || phase.name === 'focus' || onBreak; // edit and close only while nothing runs here or elsewhere
  // While running, the work time is the session's own planned length.
  const workMinutes = session ? session.plannedSeconds / 60 : preset.workMinutes;
  const breakMinutes = preset.breakMinutes;
  const totalMinutes = (workMinutes + breakMinutes) * phase.repTotal;
  const fractionDone = phase.totalMs > 0 ? 1 - phase.remainingMs / phase.totalMs : 0;
  const titleId = `timer-${preset.presetId}-title`;

  return (
    <Card className={`timer-card timer-card-${phase.name}`} aria-labelledby={titleId}>
      <CardContent className="timer-card-content">
        <div className="timer-card-header">
          <div className="timer-title">
            <h2 id={titleId}>{preset.name}</h2>
            <p className="timer-muted">
              {formatMinutes(workMinutes)} work
              {breakMinutes > 0 ? ` · ${formatMinutes(breakMinutes)} break` : ' · no break'}
              {phase.repTotal > 1 && ` · ${phase.repTotal} reps`}
              {(breakMinutes > 0 || phase.repTotal > 1) && ` · ${formatMinutes(totalMinutes)} total`}
            </p>
            {workingOn && <p>Working on: <strong>{workingOn}</strong></p>}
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
            <div className={`timer-dial timer-dial-${phase.name}${phase.paused ? ' timer-dial-paused' : ''}`}>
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
                <span className="timer-phase">{phase.paused ? 'Paused' : phaseLabels[phase.name]}</span>
                <span className="timer-time" role="timer" aria-live="off">
                  {formatCountdown(phase.remainingMs / 1000)}
                </span>
                {phase.repTotal > 1 && (
                  <span className="timer-muted">
                    Rep {phase.rep} of {phase.repTotal}
                    {betweenReps && ' done'}
                  </span>
                )}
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

              {waiting && (
                <>
                  <Button
                    type="button"
                    className="timer-primary"
                    disabled={!available || busy || starting || stopping}
                    onClick={onNextRep}
                  >
                    {starting ? 'Starting…' : `Start rep ${phase.rep}`}
                  </Button>
                  <Button type="button" variant="outline" disabled={starting || stopping} onClick={onStopRun}>
                    Stop here
                  </Button>
                </>
              )}

              {phase.name === 'focus' &&
                (confirmingEnd ? (
                  <div className="timer-confirm" role="group" aria-label="Confirm ending early">
                    <span>
                      End now? The time so far is kept
                      {phase.rep < phase.repTotal && ' and the remaining reps are dropped'}.
                    </span>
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
                  <>
                    <Button
                      type="button"
                      className="timer-primary"
                      disabled={pausing || ending}
                      onClick={phase.paused ? onResume : onPause}
                    >
                      {phase.paused ? 'Resume' : 'Pause'}
                    </Button>
                    <Button type="button" variant="outline" onClick={() => setConfirmingEnd(true)}>
                      End early
                    </Button>
                  </>
                ))}

              {workDone && (
                <Button type="button" className="timer-primary" disabled={breakBusy} onClick={onStartBreak}>
                  Start break
                </Button>
              )}
              {betweenReps && (
                <>
                  <Button type="button" variant="outline" disabled={breakBusy} onClick={onSkipBreak}>
                    Skip break
                  </Button>
                  <Button type="button" variant="ghost" disabled={breakBusy} onClick={onStopRun}>
                    Stop here
                  </Button>
                </>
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
