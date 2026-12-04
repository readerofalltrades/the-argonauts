import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCountdown, formatDuration, getCardPhase } from '@/lib/timer';
import TimerCard from './TimerCard.jsx';
import TimerPresetForm from './TimerPresetForm.jsx';
import './TimerPage.css';

const TICK_MS = 250;
const phaseLabels = { focus: 'Focus', break: 'Break' };

// Clock offset is measured inside the fetch, not during render.
async function fetchTimer() {
  const state = await api.get('/timer');
  return { ...state, clockOffsetMs: Date.parse(state.serverNow) - Date.now() };
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

// Shown until the session is deleted; after that the card disappears.
function LastSession({ session, disabled, onChanged }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useMutation({
    mutationFn: () => api.delete(`/sessions/${session.sessionId}`),
    onSuccess: onChanged,
    onError: onChanged,
  });

  const elapsedSeconds = Math.round(session.completionRatio * session.plannedSeconds);
  const completed = session.status === 'completed';

  return (
    <Card className="timer-card">
      <CardContent className="timer-card-content timer-last">
        <h2>Last session</h2>
        <p>
          <strong>{session.sessionName ?? 'Session'}</strong>
          {' · '}
          {completed ? 'Completed' : 'Ended early'}
        </p>
        <p>
          {completed
            ? formatDuration(session.plannedSeconds)
            : `${formatDuration(elapsedSeconds)} of ${formatDuration(session.plannedSeconds)} (${Math.floor(session.completionRatio * 100)}%)`}
        </p>
        <p className="timer-muted">
          <time dateTime={session.endedAt}>
            {new Date(session.endedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </time>
        </p>

        {session.canDelete &&
          (confirming ? (
            <div className="timer-confirm timer-confirm-start" role="group" aria-label="Confirm deleting the last session">
              <span>Are you sure?</span>
              <Button
                type="button"
                className="timer-danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                Delete
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              className="timer-delete-link"
              disabled={disabled}
              onClick={() => setConfirming(true)}
            >
              Delete
            </Button>
          ))}

        {remove.isError && (
          <p className="timer-field-error" role="alert">
            Couldn’t delete the session. Try again.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function TimerPage() {
  const queryClient = useQueryClient();
  const now = useNow();
  const [adding, setAdding] = useState(false);
  const [skippedBreakId, setSkippedBreakId] = useState(null);
  const autoEndedRef = useRef(null);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['timer'],
    queryFn: fetchTimer,
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['timer'] });
    queryClient.invalidateQueries({ queryKey: ['profile'] });
  };

  const start = useMutation({
    mutationFn: (presetId) => api.post('/sessions', { presetId }),
    onSuccess: refresh,
    onError: refresh,
  });

  const end = useMutation({
    mutationFn: (sessionId) => api.post(`/sessions/${sessionId}/end`),
    onSuccess: refresh,
    onError: refresh,
  });

  const serverNowMs = data ? now + data.clockOffsetMs : 0;
  const cards = (data?.presets ?? []).map((preset) => ({
    preset,
    phase: getCardPhase(data, preset, serverNowMs, skippedBreakId),
  }));
  const running = cards.find((c) => c.phase.name !== 'idle');
  const active = data?.activeSession ?? null;

  // When the countdown reaches zero, end the session once. The server caps the end at the planned
  // end, so a late call (sleeping laptop, hidden tab) still records the full planned time.
  const activeRemainingMs = active
    ? Date.parse(active.startedAt) + active.plannedSeconds * 1000 - serverNowMs
    : null;
  const timeIsUp = active !== null && activeRemainingMs <= 0;
  const activeId = active?.sessionId;
  const endSession = end.mutate;
  useEffect(() => {
    if (timeIsUp && activeId && autoEndedRef.current !== activeId) {
      autoEndedRef.current = activeId;
      endSession(activeId);
    }
  }, [timeIsUp, activeId, endSession]);

  // Show the running countdown in the browser tab.
  const tabTitle = running
    ? `${formatCountdown(running.phase.remainingMs / 1000)} · ${phaseLabels[running.phase.name]}`
    : null;
  useEffect(() => {
    const original = document.title;
    if (tabTitle) document.title = tabTitle;
    return () => {
      document.title = original;
    };
  }, [tabTitle]);

  if (isPending || isError) {
    return (
      <div className="timer-page">
        <SignedInNav />
        <div className="timer-layout">
          {isPending ? (
            <p role="status">Loading timer…</p>
          ) : (
            <div role="alert">
              <p>Couldn’t load the timer.</p>
              <Button type="button" variant="outline" onClick={() => refetch()}>
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const startError = start.error?.body?.error;
  const showLast = data.lastSession && !data.lastSession.deletedAt;

  return (
    <div className="timer-page">
      <SignedInNav />

      <main className="timer-layout">
        <h1 className="sr-only">Timers</h1>

        <div className="timer-stack">
          {!data.available && (
            <p className="timer-field-error" role="alert">
              The Pomodoro event isn’t set up yet, so timers can’t start.
            </p>
          )}

          {cards.map(({ preset, phase }) => (
            <TimerCard
              key={preset.presetId}
              preset={preset}
              phase={phase}
              session={
                phase.name === 'focus' ? active : phase.name === 'break' ? data.lastSession : null
              }
              limits={data.limits}
              available={data.available}
              busy={Boolean(active) && phase.name !== 'focus'}
              canClose={cards.length > 1}
              startError={start.variables === preset.presetId ? startError : undefined}
              starting={start.isPending && start.variables === preset.presetId}
              ending={end.isPending}
              onStart={() => start.mutate(preset.presetId)}
              onEnd={() => end.mutate(active.sessionId)}
              onSkipBreak={() => setSkippedBreakId(data.lastSession.sessionId)}
            />
          ))}

          {end.isError && (
            <p className="timer-field-error" role="alert">
              Couldn’t end the session. It will be closed automatically when its time runs out.
            </p>
          )}

          {adding ? (
            <Card className="timer-card">
              <CardContent className="timer-card-content">
                <h2>New timer</h2>
                <TimerPresetForm mode="new" limits={data.limits} onDone={() => setAdding(false)} />
              </CardContent>
            </Card>
          ) : (
            cards.length < data.limits.maxPresets && (
              <Button type="button" variant="outline" className="timer-add" onClick={() => setAdding(true)}>
                + Add timer
              </Button>
            )
          )}
        </div>

        {showLast && (
          <aside className="timer-side" aria-label="Last session">
            <LastSession
              key={data.lastSession.sessionId}
              session={data.lastSession}
              disabled={Boolean(active)}
              onChanged={refresh}
            />
          </aside>
        )}
      </main>
    </div>
  );
}
