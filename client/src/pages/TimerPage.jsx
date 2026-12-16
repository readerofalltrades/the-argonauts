import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import SignedInNav from '@/components/SignedInNav';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatCountdown, formatDuration, getCardPhase } from '@/lib/timer';
import TimerCard from './TimerCard.jsx';
import TimerPresetForm from './TimerPresetForm.jsx';
import './TimerPage.css';

const TICK_MS = 250;
// The next rep starts by itself only right after the break. Later than this (the computer was
// asleep), it waits for the member, so nobody is credited for work while they are away.
const AUTO_START_WINDOW_MS = 2 * 60 * 1000;
const JUST_FOCUS = 'focus';
const phaseLabels = { focus: 'Focus', break: 'Break' };

// Clock offset is measured inside the fetch, not during render.
async function fetchTimer(chosenEvent) {
  const state = await api.get(chosenEvent ? `/timer?event=${encodeURIComponent(chosenEvent)}` : '/timer');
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

// Whose timers to show: one of the member's ongoing events, or "Just focus".
function WorkingOnPicker({ events, value, disabled, onChange }) {
  return (
    <div className="timer-field timer-working-on">
      <select
        aria-label="Event to work on"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value={JUST_FOCUS}>Just focus</option>
        {events.map(({ eventId, title }) => (
          <option key={eventId} value={eventId}>{title}</option>
        ))}
      </select>
    </div>
  );
}

// The member's most recent ended session.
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
          <strong>{session.presetName ?? 'Session'}</strong>
          {session.eventTitle && ` for ${session.eventTitle}`}
          {' · '}
          {session.repTotal > 1 && `Rep ${session.repNumber} of ${session.repTotal} · `}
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
              <span>
                Are you sure?
                {session.repTotal > 1 && ' All its reps are deleted.'}
              </span>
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
  const [searchParams] = useSearchParams();
  // null = let the server pick: the running timer's event, or the one last worked on.
  const [chosenEvent, setChosenEvent] = useState(() => searchParams.get('event'));
  const autoEndedRef = useRef(null);
  const liveRunRef = useRef(null); // the session this open page has watched running or on break
  const autoStartedRef = useRef(null);

  const { data, isPending, isError, isPlaceholderData, refetch } = useQuery({
    queryKey: ['timer', chosenEvent],
    queryFn: () => fetchTimer(chosenEvent),
    placeholderData: keepPreviousData, // keep the page up while another event's timers load
    retry: false,
  });

  // The server shows another event than the chosen one when that one has ended, or when a timer
  // is running elsewhere. Follow it, and stay there once that timer is done.
  const shownEvent = data ? (data.selectedEventId ?? JUST_FOCUS) : null;
  if (data && !isPlaceholderData && chosenEvent !== null && chosenEvent !== shownEvent) {
    setChosenEvent(null);
  }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['timer'] });
    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['events'] });
  };

  const start = useMutation({
    mutationFn: ({ presetId, continueSessionId }) =>
      api.post('/sessions', { presetId, continueSessionId }),
    onSuccess: refresh,
    onError: refresh,
  });

  const end = useMutation({
    mutationFn: (sessionId) => api.post(`/sessions/${sessionId}/end`),
    onSuccess: refresh,
    onError: refresh,
  });

  const stop = useMutation({
    mutationFn: (sessionId) => api.post(`/sessions/${sessionId}/stop`),
    onSuccess: refresh,
    onError: refresh,
  });

  const pause = useMutation({
    mutationFn: ({ sessionId, action }) => api.post(`/sessions/${sessionId}/${action}`),
    onSuccess: refresh,
    onError: refresh,
  });

  const serverNowMs = data ? now + data.clockOffsetMs : 0;
  const cards = (data?.presets ?? []).map((preset) => ({
    preset,
    phase: getCardPhase(data, preset, serverNowMs),
  }));
  const running = cards.find((c) => c.phase.name === 'focus' || c.phase.name === 'break');
  const waiting = cards.find((c) => c.phase.name === 'waiting');
  const active = data?.activeSession ?? null;

  // When the countdown reaches zero, end the session once. The server caps the end at the planned
  // end, so a late call (sleeping laptop, hidden tab) still records the full planned time.
  // A paused session has no end time and never runs out.
  const timeIsUp = active !== null && !active.paused && Date.parse(active.endsAt) <= serverNowMs;
  const activeId = active?.sessionId;
  const endSession = end.mutate;
  useEffect(() => {
    if (timeIsUp && activeId && autoEndedRef.current !== activeId) {
      autoEndedRef.current = activeId;
      endSession(activeId);
    }
  }, [timeIsUp, activeId, endSession]);

  const lastId = data?.lastSession?.sessionId;
  const liveId = running ? (activeId ?? lastId) : null;
  useEffect(() => {
    if (liveId) liveRunRef.current = liveId;
  }, [liveId]);

  // When the break runs out, start the next rep once.
  const nextPresetId =
    waiting && waiting.phase.waitedMs <= AUTO_START_WINDOW_MS ? waiting.preset.presetId : null;
  const startSession = start.mutate;
  useEffect(() => {
    if (nextPresetId && liveRunRef.current === lastId && autoStartedRef.current !== lastId) {
      autoStartedRef.current = lastId;
      startSession({ presetId: nextPresetId, continueSessionId: lastId, auto: true });
    }
  }, [nextPresetId, lastId, startSession]);

  // Show the running countdown in the browser tab.
  const tabTitle = running
    ? `${formatCountdown(running.phase.remainingMs / 1000)} · ${running.phase.paused ? 'Paused' : phaseLabels[running.phase.name]}`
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

  // Another open tab may start the next rep first; that is not an error worth showing.
  const startError =
    start.isError && !start.variables.auto ? (start.error.body?.error ?? 'unknown') : undefined;

  return (
    <div className="timer-page">
      <SignedInNav />

      <main className="timer-layout">
        <h1 className="sr-only">Sessions</h1>

        <div className="timer-stack">
          {!data.available && (
            <p className="timer-field-error" role="alert">
              Timers aren’t set up yet, so sessions can’t start.
            </p>
          )}

          <WorkingOnPicker
            events={data.events}
            value={isPlaceholderData && chosenEvent ? chosenEvent : shownEvent}
            disabled={Boolean(active) || Boolean(running)}
            onChange={(event) => {
              setAdding(false);
              setChosenEvent(event);
            }}
          />

          {cards.map(({ preset, phase }) => (
            <TimerCard
              key={preset.presetId}
              preset={preset}
              phase={phase}
              session={
                phase.name === 'focus' ? active : phase.name === 'break' ? data.lastSession : null
              }
              workingOn={
                phase.name === 'focus'
                  ? active.eventTitle
                  : phase.name !== 'idle' && data.lastSession.eventTitle
              }
              limits={data.limits}
              available={data.available}
              busy={
                isPlaceholderData ||
                ((Boolean(active) || Boolean(running)) && running?.preset !== preset)
              }
              canClose={cards.length > 1}
              startError={start.variables?.presetId === preset.presetId ? startError : undefined}
              starting={start.isPending && start.variables.presetId === preset.presetId}
              ending={end.isPending}
              stopping={stop.isPending}
              pausing={pause.isPending}
              onStart={() => start.mutate({ presetId: preset.presetId })}
              onNextRep={() =>
                start.mutate({ presetId: preset.presetId, continueSessionId: lastId })
              }
              onPause={() => pause.mutate({ sessionId: active.sessionId, action: 'pause' })}
              onResume={() => pause.mutate({ sessionId: active.sessionId, action: 'resume' })}
              onEnd={() => end.mutate(active.sessionId)}
              onStopRun={() => stop.mutate(lastId)}
            />
          ))}

          {end.isError && (
            <p className="timer-field-error" role="alert">
              Couldn’t end the session. It will be closed automatically when its time runs out.
            </p>
          )}

          {pause.isError && (
            <p className="timer-field-error" role="alert">
              Couldn’t {pause.variables.action} the session. Try again.
            </p>
          )}

          {stop.isError && (
            <p className="timer-field-error" role="alert">
              Couldn’t stop the timer. Try again.
            </p>
          )}

          {adding ? (
            <Card className="timer-card">
              <CardContent className="timer-card-content">
                <h2>New timer</h2>
                <TimerPresetForm
                  mode="new"
                  eventId={data.selectedEventId}
                  limits={data.limits}
                  onDone={() => setAdding(false)}
                />
              </CardContent>
            </Card>
          ) : (
            cards.length < data.limits.maxPresets && (
              <Button type="button" variant="outline" className="timer-add" disabled={isPlaceholderData} onClick={() => setAdding(true)}>
                + Add timer
              </Button>
            )
          )}
        </div>

        {data.lastSession && (
          <aside className="timer-side" aria-label="Last session">
            <LastSession
              key={data.lastSession.sessionId}
              session={data.lastSession}
              disabled={Boolean(active) || Boolean(running)}
              onChanged={refresh}
            />
          </aside>
        )}
      </main>
    </div>
  );
}
