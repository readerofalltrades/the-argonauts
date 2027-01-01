# HTTP API

[Project](PROJECT.md) · [Client](CLIENT.md) · [Behaviour and limits](design/DESIGN-DECISIONS.md)

All paths below follow `/api/v1`. The browser sends same-origin requests through the Vite proxy. Send JSON for request bodies. Protected handlers obtain the member from the `argo.sid` cookie. Use the string IDs returned by the API when sending event, preset and session references. Send timestamps in UTC with a trailing `Z`.

## Identity and availability

| Method | Path | Request or result |
| --- | --- | --- |
| GET | `/health` | Runs a database query. Expect `{"status":"ok","db":true}`. |
| POST | `/auth/google` | Send `credential` from Google. Returns the user and creates a fresh session. |
| GET | `/auth/me` | Returns the signed-in user, including role, EXP and time zone. |
| POST | `/auth/logout` | Destroys the login session and clears the cookie. |

All routes below require sign-in. Private resources use the signed-in member’s ID. Typical failures include 400 for invalid input, 401 when signed out, 403 for a role restriction, 404 for unavailable records and 409 for state conflicts.

## Profile

| Method | Path | Request or result |
| --- | --- | --- |
| PUT | `/profile/time-zone` | Send `{"timeZone":"Asia/Dhaka"}`. The server and MySQL must recognize the zone. |
| GET | `/profile/journal` | `status` accepts `all`, `completed` or `ended_early`. `limit` defaults to 10 and ranges from 1 to 200. Returns `sessions` newest first and `hasMore`. Each row has `sessionId`, `eventTitle`, `sessionName`, `localDate`, `startedAt`, `roundNumber`, `roundTotal`, `status` and `elapsedSeconds`. |
| GET | `/profile/heatmap` | Local dates with activity over the last 365 days. |
| GET | `/profile/score` | Returns `score` (total unrevoked points including retained scores), `seasonRank` (null if unranked), `friendCount` (accepted only) and `memberSince`. |
| GET | `/profile/streak` | Current and longest counts, daily target state, minutes remaining, countdown, save state and the score `multiplier` that today's work earns. |
| GET | `/profile/statistics` | Accepts `days=7`, `30` (default), `90` or `all`. Returns `days`, `summary`, `byEventType` and `byWeekdayHour`. |

The summary contains `sessionCount`, `activeDays`, `timeLoggedSeconds`, `completionRate` (fraction or null for an empty range), `scoreEarned` and `scoreToday`. Numeric periods include today. All time has no lower bound and ends today. Dates use the member’s local start day. Event-type rows contain `eventType` (focus, personal or general), `sessionCount` and `timeLoggedSeconds`. Hourly rows contain `weekday` (Monday 0), `hour` (0–23) and `sessionCount`.

The score and streak handlers check for expired timers before reading. When verifying an offline finish, refresh the Journal and Statistics after settlement.

## Events and Calendar

| Method | Path | Request or result |
| --- | --- | --- |
| GET | `/events` | Visible events with membership, phase and member progress. |
| GET | `/events/creation-options` | Returns `minExp`, `canCreatePersonal` and `canCreateGeneral`. |
| POST | `/events` | Create a personal plan or an admin-owned general event. |
| GET | `/events/:eventId` | Returns `event` with phase, membership, creator, participant count, `loggedSeconds`, `sessionCount` and `completedSessionCount` for the requesting member. |
| GET | `/events/:eventId/participants` | General event creator or joined member with access. Returns `participants` containing only `displayName` and `avatarUrl`. Hidden lists return 404. |
| PATCH | `/events/:eventId` | Creator supplies the full event form, retaining the original type. |
| DELETE | `/events/:eventId` | Returns `deleted` or `archived` as the outcome. |
| PUT | `/events/:eventId/membership` | Join an eligible general event. |
| DELETE | `/events/:eventId/membership` | Leave a general event. |
| GET | `/calendar/items` | Supply `from` and `to` as dates in the member’s saved zone, YYYY-MM-DD. The upper bound is exclusive. Maximum 42 days. |
| GET | `/calendar/overlaps` | Supply UTC `start` and `end` timestamps with end after start. Returns intersecting intervals in `items`. Markers and touching endpoints do not overlap. The editor excludes its own ID. |
| POST | `/calendar/items` | Personal item with title, startAt, endAt and optional description and reminderOffsetMinutes. |
| PATCH | `/calendar/items/:itemId` | Update a personal item using the complete form. |
| DELETE | `/calendar/items/:itemId` | Remove the member’s calendar item or event link. |
| GET | `/calendar/linkable-events` | Eligible joined events. |
| POST | `/calendar/linked-events` | Send `eventId` and optional `reminderOffsetMinutes`. Missing eligibility returns 404. Duplicate links return 409. |
| GET | `/calendar/reminders` | Due reminders for the current member. |
| PATCH | `/calendar/items/:itemId/reminder` | Change a linked reminder. Send `reminderOffsetMinutes` as 0–10080 or null to clear. |

A personal plan requires a deadline after its start and a goal from 1 to 60,000 minutes. A sample body follows.

```json
{
  "eventType": "personal",
  "title": "Database exam revision",
  "objective": "Review joins and indexing",
  "startAt": "2026-12-16T09:00:00Z",
  "endAt": "2026-12-23T09:00:00Z",
  "goalMinutes": 180
}
```

For a general event use the same title, objective and UTC timestamps, set `eventType` to `general` and omit `goalMinutes`. Both dates are required. Supply `status` as `draft` or `active` (default). Timers belong to members. An existing open-ended general event requires an end on edit. New events return HTTP 201 with `eventId`.

A published general event cannot return to draft. After work begins its start is fixed and its end can only stay the same or move later. Conflicts include `already_published`, `start_locked`, `deadline_locked` and `run_in_progress`. Unfinished work can block leaving, removal and extension of an expired event. Removal returns `outcome`. Membership changes return 204.

Calendar reads return `items` with `itemId`, `kind`, `eventId`, `title`, `description`, `startAt`, `endAt`, `reminderOffsetMinutes` and `reminderAt`. A `personal` item is a standalone interval. An `event` is a general event interval. A `deadline` is a personal event with both timestamps equal to its deadline. Linked dates and titles follow the event. Reminder offsets count back from the displayed start or deadline. Zero means at that instant. Null means off.

Standalone items require a trimmed title of 1–150 characters and an end after the start. Descriptions allow up to 2,000 characters. Reminder offsets are integer minutes from 0 to 10,080. Creates return 201 with `{"created":true}`. Successful item updates, reminder changes and deletes return 204. Deleting a link leaves membership intact.

## Timers and sessions

| Method | Path | Request or result |
| --- | --- | --- |
| GET | `/timer` | Use `event=focus`, an event ID or omit the parameter for the last selection. Running work or a break takes precedence. |
| POST | `/timer/presets` | Send name, workMinutes, breakMinutes, reps and optional eventId. Null or omitted event means Just focus. |
| PUT | `/timer/presets/:presetId` | Update the name and all durations and repetitions. The event stays fixed. |
| DELETE | `/timer/presets/:presetId` | Remove an unused preset. The last preset in a scope is protected. |
| POST | `/sessions` | Send `{"presetId":"12"}` to start. Add `continueSessionId` with the preceding round’s ID to continue that run. |
| POST | `/sessions/:sessionId/pause` | Pause the active round. |
| POST | `/sessions/:sessionId/resume` | Resume the active round. |
| POST | `/sessions/:sessionId/end` | End work. The server determines completion by actual elapsed work. |
| POST | `/sessions/:sessionId/break` | Start the break after the latest completed round with rounds left. Sets its end to now plus the preset's break. Repeating keeps the end. |
| POST | `/sessions/:sessionId/skip-break` | End that break now, before or during it. The next round still waits for `POST /sessions` with `continueSessionId`. |
| POST | `/sessions/:sessionId/stop` | Stop after an ended round, skipping the break and any remaining rounds. |
| DELETE | `/sessions/:sessionId` | Remove all rounds of an ended run. Scores and earned streaks survive. |

The timer state includes `serverNow`, `available`, `limits`, `events`, `selectedEventId`, `presets`, `activeSession` and `lastSession`. An ended session carries `elapsedSeconds`, its exact work time without pauses. Eligible scheduled events include ongoing personal plans and joined general events. A running round past its deadline can appear as `finishing`. No new pause or round may start after cutoff. A paused round closes at cutoff and a running round can finish. See [timing and scoring](design/DESIGN-DECISIONS.md#session-tab).

The server determines the event from the preset. A second active session or an unavailable plan can return 409. The service returns 503 when a required setup record is missing. Check the [seed and migration steps](setup/SETUP-Shared-Steps.md).

## Friends and standings

| Method | Path | Request or result |
| --- | --- | --- |
| GET | `/friends` | Returns `friends`, `incoming` and `outgoing`. |
| POST | `/friends` | Send an existing member’s `email`. A reciprocal request accepts a pending invitation. |
| PATCH | `/friends/:userId/accept` | The receiver accepts the named member’s request. |
| DELETE | `/friends/:userId` | Decline, cancel or remove the relationship. |
| GET | `/leaderboard` | Defaults to the active season, falling back to all time. Use `season=all` or a season ID and optional `friends=1`. Returns seasons, selected scope and up to 100 standings. |
| POST | `/leaderboard/close-season` | Admin only. Supply `nextName` of 1–100 trimmed characters. Saves the current standings and starts the next season. |

There is no public endpoint for editing points, revoking scores or assigning levels.
