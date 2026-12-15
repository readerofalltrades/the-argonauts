# The Argonauts

Alpha 0.0 · Project master documentation and development overview

## Project overview

The Argonauts is a project to help people turn their study and other self-reported work into a consistent habit. 

A user chooses an event, logs a work session, and reviews their activity over time. The Alpha design aims to reward completed work with scores and subsequently experience (EXP), this encourages consistency along with streaks, and lets members compare their seasonal scores.

The Alpha goal is a working MVP backed by MySQL. Its workflow starts with Google sign-in and follows an event through a timed session, score, EXP, and a streak update. The member can then see the session on their profile and schedule an eligible event in their private calendar. The full Alpha demo also covers friend requests, a friends-only leaderboard filter, and an administrator closing a season while preserving its final standings.

Activity & Event Management is the intended demonstration of all four database operations: create, read, update, and delete. The Journal, Statistics, and Leaderboard are primarily ways to read existing data.

## Alpha scope and ownership

| Owner | Feature | What it covers |
| --- | --- | --- |
| Fatin Tazwar Kishan (Kishan) | Activity & Event Management | Browse general & personal events, join or leave them, and manage events according to user role. |
| Kishan | Personal Calendar | Manage private schedule items, link items with joined events, and set in-app reminders. |
| Kishan | Personal Statistics | Show session counts, time logged, completion rates, points, EXP, and activity patterns. |
| Sudip Saha (Sudip) | Session Logging | Set up timers and record a work session, including sessions that end early. |
| Sudip | Streaks | Track current and longest streaks and apply the weekly overtime save. |
| Sudip | Scoring & EXP | Award points and EXP for qualifying sessions and support level progression and score corrections. |
| Nabil Ahmed Khan (Nabil) | Activity Journal | Show the member’s session history and associated activity. |
| Nabil | Global Seasonal Leaderboard | Show rankings for the current season, all-time results, and archived seasons. |
| Nabil | Friends | Manage friend requests and filter the current standings to friends while preserving their global ranks. |

## How the application works

- **Accounts.** Visitors use the same Google action to register or sign in. Express verifies the Google token and matches the account by Google’s stable account ID. A MySQL-backed sign-in session keeps the member signed in across page reloads. Members can use private features, and administrators can manage general events and eventually administer scores and seasons.
- **Events and Calendar.** General events are run by administrators. Personal events are private to their creator, who is automatically enrolled. Members who meet the configured creation threshold can choose predefined scoring options when creating a personal event. The documented default is 50 EXP, with administrators exempt. After a personal event starts, its title and objective can still change. Events with session history are archived to preserve that history. A linked calendar entry follows the event’s current schedule and is hidden if the member leaves or the event is archived.
- **Timers and sessions.** The timer starts a work session under the shared Pomodoro event and joins the member if needed. A member can keep up to three named presets with work and break durations. The server allows one running work session per member and caps logged work at the planned end. If a timer is left running, the next relevant timer request closes the expired session at its planned end. Each session keeps its planned work duration and an optional preset reference. The Journal displays the event title. Members can delete their own ended, unscored sessions. The server deletes the session row and preserves sessions with score records.
- **Progression and rankings.** The scoring design gives full credit at full completion and reduces points more sharply for partial completion. The intended rules give EXP for personal activity while reserving global rankings for general-event scores. Streaks use the Asia/Dhaka day and allow one overtime save per ISO week. Closing a season is intended to save the final standings before the next season opens. The timer’s completion code provides the point where score, EXP, and streak updates can be connected.
- **Private reporting.** Profile is the landing page. Its Journal, Statistics, heatmap, and streak summary show the signed-in member’s own records. The Journal and Statistics read from existing session and score data. A friendship grants access to the friends filter on the leaderboard.

The project uses a React and Vite web client, Tailwind and shadcn/ui for the interface, and a Node.js and Express API. Data lives in MySQL 8.4 and is accessed with parameterized SQL, as required by the course. Numbered migrations define the schema and its data rules. Database transactions keep related changes together when one operation writes several records.

## Development overview

The project began on 30 October 2026.

| Milestone | What changed and why |
| --- | --- |
| **1. Defined the Alpha and reviewed the data model** | The team scoped nine features, assigned owners, and moved guilds, collaboration, and badges to Beta. It reviewed the proposal and early diagrams, then defined the relationships between users, events, sessions, scores, and seasons. This clarified which records the lab demo needed and which history had to be preserved. |
| **2. Set up the shared development environment** | The repo gained npm workspaces, setup guides, a sample environment file, and Docker Compose for MySQL and Adminer. The team added an API health check and a migration runner that records applied files. Waiting for the database to become healthy fixed intermittent failures on first startup. Keeping seed data separate made it possible to repeat setup with a known baseline. |
| **3. Built and tested the initial schema** | The team added database rules for one active season, one running work session per member, one score per session, and a single friendship record per pair. Every work session was tied to an event. The team tested deliberately invalid records and preserved scored sessions so that deleting a record could not silently erase earned history. |
| **4. Shipped Google sign-in and protected routing** | The team built the React and Express sign-in flow and verified that registration creates a user, refreshing keeps the user signed in, and signing out clears the session. The first admin was promoted locally. The schema, sign-in, and client foundation landed on main through pull request #1. |
| **5. Refined Events, Calendar, and Statistics together** | Personal events became creator-only and used predefined scoring choices. Linked calendar items began reading the event’s live schedule, so rescheduling would carry through automatically. The team added shared database views for events, calendar items, and session reporting, and checked the rules against MySQL 8.4. |
| **6. Established the interface and built Profile** | Kishan drafted the light and dark designs and mobile layouts. The redesigned sign-in page landed through pull request #2. Profile and Personal Statistics followed through pull request #3, making Profile the landing page, with the Journal selected first and Statistics alongside it. The team checked the empty-account screens and date-range queries. Populated states still needed activity from the session flow. |
| **7. Added the Pomodoro timer and session logging** | Sudip built the timer page, editable presets, start and end actions, automatic completion, and early finish. Server timestamps keep the session result consistent when the browser tab is inactive. A shared finish operation handles both manual and automatic endings and gives progression a single place to connect. The timer began using Kishan’s event phase data. The initial branch handoff described showing timer names in the Journal. Sudip’s handoff describes commit `6c4232b` on `feature/session-timer`, including migration `005_sudip_timer.sql`. |
| **8. Planned a broader Session tab** | The team discussed renaming the Pomodoro tab to Session and sketched the broader layout. Pomodoro and Deep Work were proposed as separate session types. The proposal left the existing shared Pomodoro flow in place while the team considered which session types each event should accept and how to handle earlier records. |
| **9. Completed the Events and Calendar round trip** | Kishan added event browsing, details, membership, creation, editing, and removal. The build log records a successful round trip: join a scheduled event, link it in Calendar, return to its details, change the schedule, and leave the event. The linked Calendar item followed the new schedule and disappeared after leaving. The build log reports that Events merged into main after lint, build, and syntax checks. |

## Status and remaining work

| Area | Status in the supplied records |
| --- | --- |
| Accounts and Profile | Google sign-in, Profile, Journal, heatmap, streak summary, and Statistics are in place. Populated Journal and Statistics states still need a full test with recorded sessions. |
| Events and Calendar | Kishan’s log reports both on main. The Calendar round trip was verified. Archiving an event with real session history still needs a check. |
| Session Logging | A basic Pomodoro work session can start, finish, and appear in history. Sudip’s handoff documents the timer branch and migration. The broader Session layout and support for other session types remain proposed. |
| Scoring, EXP, and Streaks | The timer records completion, and Profile can show stored progression values. The handoff leaves awarding score and EXP and advancing streaks to the next integration step. The points-to-EXP conversion and level formula need confirmation. |
| Leaderboard and Friends | Alpha requirements and initial database structures are documented. The supplied records do not establish working leaderboard and friend flows or a tested season rollover. |

### Remaining Alpha checks

1. Confirm the points-to-EXP and level rules. Use the session finish operation to record the score and update EXP and streaks together. Verify that retrying the same finish request awards points only once.
2. Run a full and an early-ended session, then confirm their results in Profile, Journal, and Statistics. Use controlled dates to verify the weekly overtime save. Use a removable event with session history to verify the archive path.
3. Complete the leaderboard and friend flows, including the friends filter and a season rollover that preserves final standings. Use new numbered migrations for database changes because the migration runner skips files it already recorded.
4. Rehearse the demo from a fresh database. Confirm Google test-account access while OAuth is in Testing, sign in the first administrator, and rerun the seed so it can create the shared Pomodoro event. Confirm OAuth production settings before promising open sign-up.

## Local setup

Use the setup guide for the developer’s operating system in the source repository. From the root, configure the local `.env` from `.env.example`, including the Google client ID for both client and server and a locally generated session secret. Install the packages with `npm install`, start MySQL with `docker compose up -d --wait`, and run `npm run db:migrate` and `npm run db:seed`. Use separate terminals for `npm run dev:server` and `npm run dev:client`. The web client runs on port 5173 and the API on port 4000.

On a fresh database, the first admin must exist before the seed can create the shared Pomodoro event. Sudip’s notes record local database changes applied by hand during development. The migration and seed are the setup references for a fresh checkout.

## Repository file guide

This inventory maps the team’s work to the latest source. It includes scaffolded and generated files used by the project, such as shadcn components and the npm lockfile. Installed dependencies, build output, and local environment files are omitted.

### Repository root and database

```text
.env.example                  Sample local settings for Google sign-in, sessions, and MySQL
.gitignore                    Keeps local configuration, dependencies, and generated output out of Git
README.md                     Repository landing page
docs/                         Project documentation, design references, and developer setup
  PROJECT.md                  Project scope, status, and repository file guide
  DEVELOPMENT-LOG.md          Chronological development history
  design/                     Interface and data design references
    DESIGN-DECISIONS.md       Consolidated UI and database design decisions
    database/                 Reserved for database design artifacts
    mockups/                  Light, dark, and mobile mockups and the Session tab draft
  setup/                      OS-specific developer setup and troubleshooting
    SETUP-Linux-CachyOS.md    CachyOS setup
    SETUP-macOS.md            macOS setup
    SETUP-Windows.md          Windows setup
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
shared/                       Reserved workspace for code used by both client and server
e2e/                          Reserved for end-to-end browser tests
```

### Web client

```text
client/                       React web application and its development setup
  .gitignore                  Client-specific rules for local and generated files
  README.md                   Scaffolded notes about the React and Vite client
  components.json             Configures shadcn to generate JavaScript components
  eslint.config.js            Configures lint checks for browser code and React components
  index.html                  HTML shell that loads the React app and favicon
  jsconfig.json               Sets editor preferences and the @/ import alias
  package.json                Lists client dependencies and development, lint, and build commands
  vite.config.js              Configures React, Tailwind, and the local API proxy
  public/                     Static assets served directly by Vite
    favicon.svg               Icon loaded by the browser tab
    icons.svg                 SVG icon collection included with the client scaffold
  src/                        Browser application source
    App.jsx                   Defines public and signed-in routes
    index.css                 Loads Tailwind and sets global styles
    main.jsx                  Starts React and sets up routing, Google sign-in, and data fetching
    auth/                     Shared sign-in state and route protection
      AuthProvider.jsx        Loads the current account and manages sign-in and sign-out
      ProtectedRoute.jsx      Sends signed-out visitors to the login page
      authContext.js          Exposes sign-in state to other components
    components/               Interface pieces shared across screens
      CalendarReminders.jsx   Fetches and shows due in-app reminders
      SignedInNav.css         Styles the shared navigation and its responsive layout
      SignedInNav.jsx         Renders signed-in navigation and account actions
      ui/                     Reusable shadcn components generated into the project
        button.jsx            Shared button styles and variants
        card.jsx              Shared card layout used across pages
    lib/                      Browser-side helpers and shared configuration
      api.js                  Sends API requests and handles errors consistently
      calendarDates.js        Computes calendar dates and labels using Dhaka time
      queryClient.js          Shares one request cache across the app
      timer.js                Calculates countdown and break display from timer data
      utils.js                Merges conditional CSS classes for shared components
    pages/                    Screens and their page-specific components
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
      HomePage.jsx            Earlier signed-in welcome screen kept in the source
      LoginPage.css           Styles the sign-in screen and its responsive layout
      LoginPage.jsx           Displays the sign-in card and Google sign-in action
      ProfileHeatmap.jsx      Shows session activity by calendar day
      ProfileJournal.jsx      Displays recent ended sessions and their event titles
      ProfilePage.css         Styles the profile layout, tabs, and activity displays
      ProfilePage.jsx         Assembles the signed-in landing page and its tabs
      ProfileStatistics.jsx   Loads and displays statistics for the selected date range
      ProfileStatisticsBreakdowns.jsx
                              Shows general versus personal activity and hourly patterns
      ProfileStatisticsCharts.jsx
                              Shows daily points and accumulated EXP
      ProfileStreak.jsx       Displays current and longest streaks
      SignInCoastline.jsx      Renders the coastline artwork behind sign-in
      TimerCard.jsx           Shows a preset, countdown, and start, end, and break controls
      TimerPage.css           Styles the timer cards, countdown ring, and forms
      TimerPage.jsx           Loads timers and coordinates running and recent sessions
      TimerPresetForm.jsx     Edits a timer’s name, work duration, and break duration
```

### API server

```text
server/                       Express API workspace
  package.json                Lists server dependencies and startup commands
  src/                        API source
    app.js                    Configures Express and connects the API routes
    server.js                 Starts the HTTP server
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
      profileRepository.js    Reads Journal, heatmap, streak, and Statistics data
      sessionRepository.js    Reads, starts, ends, and removes eligible work sessions
      timerPresetRepository.js
                              Manages named presets and coordinates concurrent changes
      userRepository.js       Looks up users and saves profile details from Google
    routes/                   API URLs and the rules for reaching them
      authRoutes.js           Exposes sign-in, current-account, and sign-out endpoints
      calendarRoutes.js       Exposes calendar entry, linked event, and reminder endpoints
      eventRoutes.js          Handles event browsing, membership, and management requests
      profileRoutes.js        Exposes the signed-in member’s Journal and activity summaries
      sessionRoutes.js        Exposes protected timer presets and work-session actions
    services/                 Rules and workflows behind the API
      authService.js          Verifies Google credentials and finds or creates the account
      sessionRules.js         Defines timer limits, completion, and deletion rules
      sessionService.js       Runs preset and session workflows, including lazy expiry
    jobs/                     Reserved for scheduled server tasks
    tests/                    Reserved for server tests
```

Sudip’s handoff calls the event participation repository `participationRepository.js`. The snapshot calls it `eventParticipantRepository.js`, the name shown above. The handoff describes an earlier migration draft. In the reviewed schema, migration 005 creates `TimerPreset` and adds the nullable `Session.preset_id` reference.

### Documentation references

| File or set | Purpose |
| --- | --- |
| `CSE370-Project_The-Argonauts.md` | External source for Kishan’s original project spec, early SQL, and detailed build log. |
| `Session.md` | Sudip’s supplied handoff lists the timer branch’s files, endpoints, and local setup changes. |
| [Design decisions](design/DESIGN-DECISIONS.md) | Covers the palette, layouts, mockups, and database decisions. |
| `design/mockups/argonauts-sessions-block-draft.png` | Shows the proposed Session tab layout. |

## References

- [Detailed development log](DEVELOPMENT-LOG.md)
- Sudip Saha’s Session.md handoff for `feature/session-timer` at `6c4232b`
- Design references for [Sign-in](design/DESIGN-DECISIONS.md#sign-in), [Profile](design/DESIGN-DECISIONS.md#profile), [Events](design/DESIGN-DECISIONS.md#events), [Calendar](design/DESIGN-DECISIONS.md#calendar), [Personal Statistics](design/DESIGN-DECISIONS.md#personal-statistics), and the [light and dark palette](design/DESIGN-DECISIONS.md#color-palette)
- [Session tab mockup](design/mockups/argonauts-sessions-block-draft.png)
