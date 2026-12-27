# The Argonauts

Alpha · 28 December 2026 · Migrations 001–014

The Argonauts helps students plan study time, record focused work and build a daily habit. A student can set a three-hour goal for an exam, complete a 25-minute timer, and see **25 of 180 minutes** on the plan, **1,500 points** added to their score and a qualifying day on their streak. On a second day in a row the same round earns 1,800. This example assumes a single completed round with no pauses and the default daily target.

[Setup](setup/SETUP-Shared-Steps.md) · [Rules and design](design/DESIGN-DECISIONS.md) · [Database and ER diagram](design/database/SCHEMA.md) · [API](API.md) · [Development history](DEVELOPMENT-LOG.md)

## Alpha scope and ownership

| Owner | Feature | Current implementation |
| --- | --- | --- |
| Fatin Tazwar Kishan | Activity & Event Management | Members manage private plans and join general events. Admin organizers publish schedules. Creators manage their events. The server archives events with work history on removal. |
| Kishan | Personal Calendar | Private intervals, linked deadlines and general events, nonblocking overlap previews, Month, Week and Day views and dismissible reminders. |
| Kishan | Personal Statistics | Sessions, distinct active days, time logged, completion rate, score earned and score today. Four ranges, time shares and local hourly patterns. |
| Sudip Saha | Session Logging | Just focus, personal plans and joined general event timers with breaks and repeated rounds that the member starts or skips, pause, resume, early finish and automatic completion. |
| Sudip | Streaks | Daily work target, current and longest streaks, a local countdown, one automatic weekly save by default and a multiplier starting at ×1 and increasing by 0.2 per prior streak day up to ×2. |
| Sudip | Scoring & EXP | Run scoring, the streak bonus and persistent points are implemented. EXP and levels are left out of the lab version. Admin score corrections remain open. |
| Nabil Ahmed Khan | Activity Journal | Ended rounds with event and timer names, historical round number, local start time, duration, status filters and incremental loading. |
| Nabil | Global Seasonal Leaderboard | Current, all-time and archived ranks, a friends filter and an admin season rollover transaction. |
| Nabil | Friends | Email requests, acceptance, decline, cancellation, reciprocal acceptance and removal. |

The team shares database design, integration, testing and documentation. Guilds, collaborative events and badges remain outside Alpha.

## How the application works

1. **Sign in.** Google supplies the identity. Express verifies the credential and stores a login session in MySQL. Profile opens on the Activity Journal. Friends see rankings, while Journal, Calendar and Statistics remain private.
2. **Plan.** My Events opens first. Set a goal and deadline or use Just focus without a plan. Planning is open at zero EXP. Join a published general event to link it to Calendar. Sessions offers Just focus and ongoing joined plans and general events with an end. Publishing alone does not join the organizer.
3. **Work.** A preset defines work minutes, break minutes and repetitions. A run groups its work rounds. Each round creates one database session. A three-round run therefore adds three Journal rows when completed.
4. **Review progress.** An ended round updates logged time and can qualify the day for a streak. Points settle when the run ends. Profile shows the total, while Statistics and the Journal describe the work. Session deletion removes logged time and keeps earned points and stored streaks.
5. **Compare.** Just focus, personal plans and general events all contribute eligible scores. Filtering to friends preserves global rank. A closed season reads its saved standings.

## Development overview

| Date or milestone | Result |
| --- | --- |
| 30 October 2026 | The team defined nine Alpha features and assigned three to each contributor. |
| Foundation and PRs #1–3 | npm workspaces, MySQL, numbered migrations, OAuth sign-in, Profile and Statistics established the shared application. |
| Events, Calendar and timer | Live calendar links, creator controls, event membership and the first Pomodoro timer arrived through migration 005. |
| 13 December · PR #8 | Friends, rankings, season management and Journal filters joined the application. |
| 15–16 December · PR #9 | Study plans, per-event timers, repetitions, pauses, scores, time zones and streaks arrived through migration 010. Sudip records the merge as `a97cdf4`. |
| Through 26 December | Streak bonuses and manually controlled breaks reached the source through migration 011. A separate 25-member demo supplied a repeatable history. |
| 26–27 December · M1–M3 | Event access, general timers, deadline handling and saved-zone calendar links reached migration 014. |
| 28 December · M4–M5 | Profile facts, Journal round details, expanded Statistics and responsive shared styling were integrated. |

The [development log](DEVELOPMENT-LOG.md) preserves the earlier decisions. See [integration by contributor](#integration-by-contributor) for changes across features.

## Integration by contributor

**Fatin Tazwar Kishan** owns Events, Personal Calendar and Personal Statistics. The integration connects each member’s event work to the existing timer and score records. Calendar links refer to the event so rescheduling changes the displayed time and reminder. Statistics use the local start date in session facts.

**Sudip Saha** owns Session Logging, Streaks and Scoring & EXP. The integration extends timer selection to eligible joined general events, checks event availability on writes, protects unfinished runs and routes deadline settlement through the existing scoring service. Sessions gained a visible selector label, clearer status and responsive controls. The same interruption fractions, pause threshold and streak multiplier apply to all three activity types. New awards grant zero EXP.

**Nabil Ahmed Khan** owns Activity Journal, Global Seasonal Leaderboard and Friends. The Journal now reads the stored round position and UTC start and formats the start in the member’s zone. The profile uses the leaderboard’s ranking calculation before the list limit and counts accepted relationships in either direction. Shared avatar fallbacks, status labels and smaller-screen layouts changed presentation. Journal filters, invitation rules, tie handling and season snapshots remain intact.

## Remaining work

- **Progression.** EXP and levels are left out of the lab version. New awards set `exp_awarded` to zero, and Statistics shows score instead. Decide later whether to add EXP and levels on top of the score.
- **Review findings.** M6 is on hold. Track legacy runs, profile refresh timing, timer totals, elapsed-time precision and local dates in [known limitations](#known-limitations).
- **Score administration.** Define how an administrator revokes a score, including the treatment of existing season snapshots and records whose sessions were deleted. No correction endpoint exists.
- **Verification.** Rehearse a populated season rollover, check a real local midnight and test access with two authorized accounts on a disposable database. Check open runs across a season boundary. No final submission or Alpha sign-off is recorded.

See the [Beta roadmap](#roadmap) for calendar session blocks, synthetic data improvements and optional enhancements.

## Verification record

The reviewed source passed 63 Node tests in seven files and the offline demo transaction checks. The fixture reported 54 visible calendar entries and zero event invariant violations. Additional workspace checks used SQLite adaptations for event access, cutoff candidates, calendar boundaries, profile ranges, friendship counts and ranks. Static client checks covered local imports, changed JSX tag pairing, CSS references, navigation and selected contrast pairs. These checks do not establish live MySQL behavior or browser rendering.

Run from the root with the installed dependencies.

```sh
node --test --test-isolation=none server/src/tests/*.test.js
node dummy-data/test.mjs
node dummy-data/preview.mjs
npm run lint -w client
npm run build -w client
```

If the shell passes the wildcard literally, use `node --test server/src/tests`. The lint and Vite build remain unverified for the reviewed snapshot.

### Live checks still open

1. Check the [migration list and database identity](setup/SETUP-Shared-Steps.md#database-readiness) separately in each environment. Exercise clean installation and upgrades on disposable copies.
2. Check login, private plans, roster access and leaving/rejoining with two authorized accounts. Confirm that calendar links return without duplicates.
3. On a short disposable general event, cross its deadline while working, paused and on break. Reopen after a scan. Confirm a single settlement, no new rounds and consistent progress.
4. Check local midnight, daylight saving transitions, reminder dismissal, Journal filters and the four Statistics ranges. Compare membership, tied ranks and the friends filter. Rehearse season closure on a disposable database.
5. Check keyboard focus, modal scrolling, long names, chart widths, empty states and both themes at phone, tablet and desktop widths.

## Known limitations

| Observation | Evidence and impact |
| --- | --- |
| Old repeated runs | An adapted 013 view test classified earlier rounds of a finished pre-009 run with null run IDs as open. This can block event operations if matching history exists. Live impact is unknown. |
| Profile refresh | Score and streak settle expired work before reading. Parallel Journal and chart reads can precede settlement. Refresh after the run closes. |
| Planned timer total | The preview includes a break after every round. Three 25-minute rounds show 90 minutes with five-minute breaks, while two actual breaks give 85 minutes. |
| Elapsed time | Reports reconstruct seconds from a four-decimal completion ratio. An early stop at 60 seconds of a 180-minute preset can display 59 seconds. Awards use elapsed timestamps minus pauses. |
| Local time | Last session uses the browser zone. Calendar’s Today indicator can remain stale across midnight. Date defaults for a historically skipped local day can fail. |

These findings remain open. See [design decisions](design/DESIGN-DECISIONS.md) for current behavior.

## Roadmap

- **Committed for Beta** — display actual logged session blocks in Calendar. Today a linked personal event marks only its deadline.
- **Deferred to Beta** — improve the realism of synthetic activity patterns. The present roster and generation patterns remain unchanged.
- **Candidates** — hourly calendar timeline, browser notifications and a persistent missed-reminder center.
- **Outside the current delivery** — EXP progression, levels and administrator score correction. Earlier ideas for guilds, collaborative events and badges remain outside Alpha.

## Local setup

Follow the [installation and upgrade guide](setup/SETUP-Shared-Steps.md). After pulling, start MySQL and run `npm run db:migrate` from the repository root. A fresh installation also needs the seed and a local administrator for Just focus.

## Repository file guide

This inventory maps the team’s work to the latest source. It includes scaffolded and generated files used by the project, such as shadcn components and the npm lockfile. Installed dependencies, build output, and local environment files are omitted.

### Repository root and database

```text
.env.example                  Sample local settings for Google sign-in, sessions, and MySQL
.gitignore                    Keeps local configuration, dependencies, and generated output out of Git
README.md                     Repository landing page
docs/                         Project documentation, design references, and developer setup
  README.md                   Guide to the documentation
  CLIENT.md                   Client navigation and development
  API.md                      HTTP routes and request formats
  PROJECT.md                  Project scope, status, and repository file guide
  DEVELOPMENT-LOG.md          Chronological development history
  design/                     Interface and data design references
    DESIGN-DECISIONS.md       Consolidated UI and database design decisions
    database/
      SCHEMA.md               Schema reference and entity relationship diagram
    mockups/                  Light, dark, and mobile mockups and the Session tab draft
  setup/                      Developer setup and troubleshooting
    SETUP-Shared-Steps.md     Shared installation and upgrade procedure
    SETUP-Linux-CachyOS.md    CachyOS setup
    SETUP-macOS.md            macOS setup
    SETUP-Windows.md          Windows setup
dummy-data/                   Isolated demo on port 3307
  README.md                   Fresh demo and existing-volume procedures
  PLAN.md                     Original simulated roster and results
  RESUME.md                   Dataset status and outstanding verification
  compose.yaml                Separate MySQL service and volume
  demo.mjs                    Demo commands, account selection and server startup
  import.mjs                  Migration guard, transaction and validation
  fixtures.mjs                Converts simulation results to database rows
  roster.json                 Member patterns, events and relationships
  simulation.mjs              Generates the 90-day history
  preview.mjs                 Prints a simulation without a database
  preview-snapshot.sh         Historical archive preview helper
  test.mjs                    Offline import and rollback checks
docker-compose.yml            Runs MySQL and Adminer for local development
package.json                  Defines npm workspaces, shared commands, and dependency overrides
package-lock.json             Generated record of the exact versions npm installs
db/                           Database schema, initial data, and setup tools
  run-migrations.js           Applies SQL migrations in order and records which ran
  seed.sql                    Loads reference data and settings and creates Pomodoro when an admin exists
  migrations/                 Numbered changes that build or update the schema
    001_init.sql              Creates the Alpha tables and their core data rules
    002_indexes.sql           Adds indexes for common event, calendar, history, and ranking queries
    003_views.sql             Provides shared queries for events, calendar items, and session reporting
    004_triggers.sql          Enforces event, scoring preset, and participation rules on database writes
    005_sudip_timer.sql       Adds timer presets and links recorded sessions to their preset
    006_session_reps.sql      Tracks repetitions, round numbers and stopped runs
    007_planned_events.sql    Adds goals and opens personal planning to all members
    008_event_timers.sql      Assigns presets to plans or Just focus
    009_session_scores.sql    Adds runs and pauses and preserves scores after session deletion
    010_streaks.sql           Adds time zones and the daily streak threshold
    011_manual_breaks.sql     Stores when a break ends, so breaks start only on request
    012_event_access.sql      Aggregates member work and lists eligible event timers
    013_event_runs.sql        Preserves work history and identifies open runs
    014_calendar_deadlines.sql Derives eligible links and personal deadline markers
```

### Web client

```text
client/                       React web application and its development setup
  .gitignore                  Client-specific rules for local and generated files
  README.md                   Client readme
  components.json             Configures shadcn to generate JavaScript components
  eslint.config.js            Configures lint checks for browser code and React components
  index.html                  HTML shell that loads the React app and favicon
  jsconfig.json               Sets editor preferences and the @/ import alias
  package.json                Lists client dependencies and development, lint, and build commands
  vite.config.js              Configures React, Tailwind, and the local API proxy
  public/                     Static assets served directly by Vite
    argonauts.svg             Sailboat used in navigation and the browser tab
    favicon.svg               Original scaffold asset
    icons.svg                 SVG icon collection included with the client scaffold
  src/                        Browser application source
    appearance.css            Shared light and dark styling and interaction states
    App.jsx                   Defines public and signed-in routes
    index.css                 Loads Tailwind and sets global styles
    main.jsx                  Starts React and sets up routing, Google sign-in, and data fetching
    auth/                     Shared sign-in state and route protection
      AuthProvider.jsx        Loads the current account and manages sign-in and sign-out
      ProtectedRoute.jsx      Sends signed-out visitors to the login page
      authContext.js          Exposes sign-in state to other components
      useTimeZoneSync.js      Syncs the browser time zone to the profile
    components/               Interface pieces shared across screens
      CalendarReminders.jsx   Fetches and shows due in-app reminders
      EventProgress.css       Styles goal and overtime indicators
      EventProgress.jsx       Compares time logged with a plan’s goal
      MemberAvatar.jsx        Renders an avatar or fallback for the social pages
      TotalScore.jsx          Displays total score, seasonal rank, friend count and join date
      SignedInNav.css         Styles the shared navigation and its responsive layout
      SignedInNav.jsx         Renders signed-in navigation and account actions
      ui/                     Reusable shadcn components generated into the project
        button.jsx            Shared button styles and variants
        card.jsx              Shared card layout used across pages
    lib/                      Browser-side helpers and shared configuration
      api.js                  Sends API requests and handles errors consistently
      calendarDates.js        Moves date-only grids and labels the displayed period
      calendarTime.js         Converts wall times and formats local days, ranges and reminders
      profileActivity.js      Groups logged time and lays out activity charts
      queryClient.js          Shares one request cache across the app
      timer.js                Calculates countdown and break display from timer data
      utils.js                Merges conditional CSS classes for shared components
    pages/                    Screens and their page-specific components
      CalendarDialog.jsx      Shared modal and overlap preview
      CalendarItemDetails.jsx Shows an entry’s details and available actions
      CalendarItemForm.jsx    Adds or edits a personal schedule item
      CalendarLinkEventForm.jsx
                              Links an eligible joined event to the calendar
      CalendarPage.css        Styles calendar grids, forms, and entry details
      CalendarPage.jsx        Coordinates the calendar view and add-item workflow
      CalendarReminderForm.jsx
                              Edits an entry’s reminder
      CalendarSchedule.jsx    Loads and renders the selected calendar date range
      EventCreatePage.jsx     Provides the form for creating and editing events
      EventDetailsPage.jsx    Shows event details and membership and management actions
      EventsPage.css          Styles the event pages
      EventsPage.jsx          Lists general and personal events with filters
      FriendsPage.jsx         Manages connections and incoming and outgoing requests
      LeaderboardPage.jsx     Selects seasons and friends, displays ranks and supports closing a season
      SocialPages.css         Styles Friends and Leaderboard
      LoginPage.css           Styles the sign-in screen and its responsive layout
      LoginPage.jsx           Displays the sign-in card and Google sign-in action
      ProfileHeatmap.jsx      Shows session activity by calendar day
      ProfileJournal.jsx      Filters ended rounds and displays event and timer names
      ProfilePage.css         Styles the profile layout, tabs, and activity displays
      ProfilePage.jsx         Assembles the signed-in landing page and its tabs
      ProfileStatistics.jsx   Loads and displays statistics for the selected date range
      ProfileStatisticsBreakdowns.jsx
                              Shows focus, personal and general activity and hourly patterns
      ProfileStreak.jsx       Shows daily progress, time left and weekly save state
      SignInCoastline.jsx      Renders the coastline artwork behind sign-in
      TimerCard.jsx           Shows countdown, rep, pause, resume and break controls
      TimerPage.css           Styles the timer cards, countdown ring, and forms
      TimerPage.jsx           Loads timers and coordinates running and recent sessions
      TimerPresetForm.jsx     Edits name, work and break minutes and repetitions
```

### API server

```text
server/                       Express API workspace
  package.json                Lists server dependencies and startup commands
  src/                        API source
    app.js                    Configures Express and connects the API routes
    server.js                 Starts HTTP and the event deadline scan
    config/                   Server configuration
      env.js                  Loads and checks required settings
    controllers/              Validate incoming requests and send responses
      authController.js       Handles Google sign-in, account lookup, and sign-out
      sessionController.js    Handles timer and work-session requests
    db/                       Shared database connection and transaction helpers
      pool.js                 Reuses connections to MySQL
      withTransaction.js      Commits related writes together or rolls them back
    middleware/               Checks and setup shared across API routes
      auth.js                 Loads the signed-in user and checks roles
      session.js              Configures the sign-in cookie and MySQL session store
    repositories/             SQL queries grouped by the data they access
      calendarRepository.js   Reads and changes private calendar entries and reminders
      configRepository.js     Reads settings from the database
      eventParticipantRepository.js
                              Reads event phase and records participation for the timer
      eventRepository.js      Reads and writes events and their related settings
      friendRepository.js     Manages friend requests and accepted pairs
      leaderboardRepository.js
                              Ranks members and snapshots closed seasons
      profileRepository.js    Reads Journal, heatmap and Statistics data
      scoreRepository.js      Loads a run, inserts scores and sums unrevoked points
      streakRepository.js     Reads qualifying work and upserts daily streaks
      sessionRepository.js    Reads, starts, ends, and removes eligible work sessions
      timerPresetRepository.js
                              Manages named presets and coordinates concurrent changes
      userRepository.js       Looks up users and saves profile details from Google
    routes/                   API URLs and the rules for reaching them
      authRoutes.js           Exposes sign-in, current-account, and sign-out endpoints
      calendarRoutes.js       Exposes calendar entry, linked event, and reminder endpoints
      eventRoutes.js          Handles event browsing, membership, and management requests
      friendRoutes.js         Handles requests and relationship changes
      leaderboardRoutes.js    Serves standings and the admin rollover action
      profileRoutes.js        Exposes the signed-in member’s Journal and activity summaries
      sessionRoutes.js        Exposes protected timer presets and work-session actions
    services/                 Rules and workflows behind the API
      authService.js          Verifies Google credentials and finds or creates the account
      calendarRules.js        Finds the local day boundary for a requested date
      eventRules.js           Enforces publication and schedule locks
      scoreRules.js           Calculates points for each rep of a run
      streakRules.js          Handles local days, thresholds and weekly saves
      streakService.js        Records qualifying days and builds the streak card
      sessionRules.js         Defines timer limits, completion, and deletion rules
      sessionService.js       Runs preset and session workflows, including lazy expiry
    tests/                    Node test suites
      calendar.test.js        Day boundaries, DST, calendar groups and reminders
      eventRules.test.js      Publication and schedule guards
      eventRuns.test.js       Deadline and run settlement rules
      profileActivity.test.js Activity shares, intensity and annual grid
      scoreRules.test.js      Points, fractions and pause limits
      sessionRules.test.js    Timers, breaks, reps and session state
      streakRules.test.js     Dates, weekly saves and time zones
```
