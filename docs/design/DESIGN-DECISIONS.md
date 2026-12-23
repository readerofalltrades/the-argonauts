# The Argonauts design decisions

Alpha 0.0 · 16 December 2026 · [Project](../PROJECT.md) · [Schema](database/SCHEMA.md) · [Mockups](mockups/ARGONAUTS-MASTER-DOCUMENTATION.md)

The implementation through migration 010 defines current behaviour. The December sketches capture the original visual direction. For earlier proposals and their rationale, see the [development log](../DEVELOPMENT-LOG.md).

## Interface design

### Color palette

Approved first draft for the light and dark themes, 2 December 2026.

Deep sea blue, warm sailcloth, and sunlit gold evoke a voyage at dawn. Terracotta adds warmth to event highlights, and sea green marks progress.

| UI role | Dark mode | Light mode |
|---|---|---|
| Page background | `#102634` | `#F5E8CD` |
| Cards, navigation, and menus | `#1D3947` | `#FFF9EB` |
| Headings and body text | `#F5E8CD` | `#1D3947` |
| Secondary text | `#ACBCC2` | `#52656B` |
| Primary actions, selected states, and milestones | `#F0BC62` | `#E3A747` |
| Event highlights and illustration accents | `#D98263` | `#B8593D` |
| Completion and progress | `#75C5AD` | `#347D6D` |

#### Palette previews

- [Dark mode block study](mockups/argonauts-adventure-palette.png)
- [Light mode block study](mockups/argonauts-adventure-palette-light.png)

### Sign-in

Approved first draft, 2 December 2026.

A single centered harbor-blue card sits on a deep sea blue page. Faint coastline outlines around the outer edges give the background a nautical feel. The card centers the wordmark, a short gold rule, the “Welcome aboard” heading, and one “Continue with Google” action.

The Google action serves both returning members and people creating an account for the first time.

- [Approved dark-mode mockup](mockups/argonauts-sign-in-draft.png)
- [Approved light and dark palette](#color-palette)

[Desktop light](mockups/argonauts-sign-in-draft-light.png) · [Mobile light and dark](mockups/argonauts-sign-in-mobile-dark-light-draft.png)

### Profile

The signed-in navigation connects Profile, Events, Sessions, Calendar, Leaderboard and Friends. Profile shows the member’s avatar or initials, display name, total score and **Browse events**. Streak and the 365-day activity heatmap sit above the Journal and Statistics tabs. The original level indicator remains a proposal.

The Journal opens first. It loads ten ended rounds at a time up to 200 and filters by completed or ended early. Each row shows the event or **Just focus**, the timer name, result, local date and elapsed time. The timer name comes from the current preset. Renaming it can change old labels. Deleting it leaves the fallback **Session**. Per-round scores and pause durations stay off the Journal.

### Events

**My Events** opens first. Personal events are private plans with an editable start, deadline and time goal. The creator automatically joins. The form takes hours and the API stores minutes. Existing pre-007 plans may have no goal. The default creation threshold is zero EXP and admins are exempt from a configured threshold.

**Work on this** opens the plan’s timers while the plan is ongoing. The page sums recorded time, counts rounds and shows overtime above the goal. A member can extend a deadline. An existing round may finish after the deadline, but a new round requires an ongoing plan.

Administrators create general events. Members can join upcoming or ongoing ones, leave and link eligible events to Calendar. General event details show configured rules and base points. The timer picker currently offers personal plans and **Just focus** only. The hidden shared Pomodoro event supplies the required event reference for Just focus.

Only the creator can edit or remove an event. General-event changes also require the admin role. The type and creator stay fixed. Removing an event with sessions archives it. Without sessions, the transaction removes linked calendar entries and then the event. The hidden timer event is protected.

### Calendar

The private calendar offers Month, Week and Day views. A personal entry owns its title and times. A linked entry reads the current event title and schedule, so moving an event also moves the calendar item. Only joined, unarchived events with an end time can be linked. Leaving or archiving hides the link. Removing a link leaves membership unchanged.

The optional reminder offset ranges from 0 to 10,080 minutes. A signed-in browser polls for due reminders. These are in-app notifications. Calendar and event schedules use Dhaka time.

### Personal Statistics

The selected 30 or 90 days include today in the member’s time zone. Each ended round contributes one session. The summary reports count, logged time, completion rate, the score earned in the range and the score earned today. Both scores include the streak bonus and count a session on the local day it started. A run's points appear when the run is scored, so a repeated run adds them after its last round. Scores whose session was deleted stay in the Profile total but leave these two figures. The breakdowns group work by Just focus, personal and general events, and by weekday and hour.

The heatmap counts ended rounds over 365 days. A day can show activity without reaching the streak minimum. A long pause can disqualify a round from scoring and streaks while the recorded work still contributes to plan progress and Statistics.

### Session tab

The member chooses **Just focus** or an ongoing personal plan. Each has its own set of up to three timers per member. First use supplies a 60-minute timer with no break and one repetition. The form offers Short Work, Marathon and custom values. A timer name holds up to 40 characters. Work defaults to a permitted range of 1–240 minutes, a break can last from zero up to the work duration and repetitions range from 1 to 10.

A **run** is one use of a preset. Each work **round** or rep creates a separate `Session` row. Breaks do not create rows. The round a break follows stores when the break ends in `break_ends_at`. The server locks the member row for competing changes. Only one active round is allowed, and a running break blocks a fresh run.

Nothing starts by itself. When a round ends with more left, the card shows **Work done** with **Start break**, **Skip break** and **Stop here**. Start break counts down the preset's break. Skip break, before or during the break, ends it at once. Either way the card then shows **Start rep N** and waits for the member. A timer without a break goes straight to Start rep N. The final round has no break, so the card returns to Start. Repeating Start break or Skip break keeps the stored end, so two tabs cannot move it. The page keeps the running event visible. Pausing stops the countdown and moves the planned end. An overdue unpaused round finishes at its planned end when the timer, profile score or streak handler checks it. A paused round never expires by itself.

### Scoring and deletion

The backend scores the whole run together. Each round’s work equals elapsed seconds less pauses. A completed round awaiting another repetition remains unscored until the run closes. Early termination, stopping, starting a fresh run in place of a waiting run, or editing or deleting its waiting preset can settle the run.

| Round outcome | Points for that round |
| --- | --- |
| More than 1,200 seconds of pauses in that round | 0, regardless of completion |
| Every planned round completed | One point per second worked |
| Completed round in an unfinished run | Two thirds of seconds worked, rounded down |
| Round ended early | One third of seconds worked, rounded down |

For three planned 60-second rounds, completing two and stopping earns 40 + 40 = 80 points. Ending the third after 30 seconds instead earns another 10. Completing all three earns 180. Exactly 20 minutes of pause still qualifies. Only the round above the limit loses its points.

The streak then multiplies every round's points by 1 + 0.2 for each streak day before today, rounded down: ×1 on the first day, ×1.2 on the second, up to ×2 from the sixth. Today's work raises tomorrow's bonus, not its own, so every run on the same day earns the same multiplier. A missed day covered by the weekly save keeps the bonus without raising it. The streak is read when the run is scored. A run settled later, such as a timer that expired while the app was closed, uses the streak at that moment. The multiplier is computed in tenths with whole numbers, because 45 × 1.4 is 62.99999999999999 in floating point. Scores awarded before the bonus are not recalculated.

Deleting an ended run removes all its rounds and any associated logged time. The service settles an unscored run first. Its scores retain their user and season, and MySQL clears their session references. Earned points and stored streaks survive. A pre-009 session with no run ID receives no retroactive score.

### Streaks

A day qualifies after 15 minutes by default. Completed and early-ended work counts as each round ends, even before a run earns points. The start date in the member’s saved time zone determines the day. A round paused for more than 20 minutes contributes nothing. The client syncs the browser zone when MySQL recognizes it. The default is `Asia/Dhaka`.

The weekly save covers one isolated missed day per Monday–Sunday week. A missed Sunday uses the previous week’s allowance when the member returns on Monday. The missed day preserves continuity without increasing the count. A second miss in the same week or two consecutive misses break the streak. The next qualifying day starts at one. The longest count survives. Reading the card checks the stored dates against today without a nightly task.

### Friends and Leaderboard

The database permits one relationship per unordered pair. A request sent in the opposite direction accepts an existing pending request. The receiver can accept or decline, the sender can cancel, and either friend can remove the connection.

The active season and all-time boards aggregate eligible, unrevoked scores. Current awards include Just focus and personal plans. Equal scores share a rank and leave a gap. The friends filter runs after ranking, includes the viewer when ranked, and keeps global positions. The response returns at most 100 rows. Closed seasons use stored points and ranks. An admin closes the active season and opens the next in one transaction.

### Decisions still open

Earlier drafts proposed general-only rankings, a completion curve, streak breakpoints, one EXP per point and a square-root level formula. The current award uses fixed fractions and a linear streak bonus instead, and grants zero EXP. The `streak.breakpoints` row in `Config` is not read. The team still needs to agree on eligibility, progression and score correction. See the [open items](../PROJECT.md#remaining-work).
