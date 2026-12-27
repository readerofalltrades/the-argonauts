# The Argonauts web client

[Project](PROJECT.md) · [Setup](setup/SETUP-Shared-Steps.md) · [API](API.md) · [Design and mockups](design/DESIGN-DECISIONS.md)

The React client uses Vite, React Router, TanStack Query, Tailwind CSS, Radix UI and shadcn components. Run commands from the repository root. Install workspace dependencies with `npm install`, prepare the [database and sign-in environment](setup/SETUP-Shared-Steps.md), then run `npm run dev:server` and `npm run dev:client` in separate terminals.

Vite reads the root `.env`, serves [localhost:5173](http://localhost:5173) and proxies `/api` to port 4000. The authorized Google origin must match the browser URL. The client uses `VITE_GOOGLE_CLIENT_ID`. Keep server secrets out of browser variables.

## Navigation

| Path | Screen |
| --- | --- |
| `/login` | Sign-in and registration through Google |
| `/` | Profile facts, streak, annual heatmap, Activity Journal and Statistics |
| `/events` | My Events and general event browsing |
| `/events/new` | Personal plan or admin general event form |
| `/events/:eventId` | Private progress, general roster where authorized, membership, Work on this and Add to Calendar |
| `/events/:eventId/edit` | Creator edit form |
| `/timer` | Sessions for Just focus and eligible personal or general events. Work on this uses `?event=ID`. |
| `/calendar` | Private schedules and deadline markers. A reminder opens `?day=YYYY-MM-DD&item=ID`. |
| `/leaderboard` | Season selection, friends filter and admin rollover |
| `/friends` | Requests and connections |

## Where to make changes

- `client/src/App.jsx` mounts the routes. `auth/ProtectedRoute.jsx` handles signed-in access and calls the time zone sync hook.
- `components/SignedInNav.jsx` supplies shared navigation and calendar reminders. `components/TotalScore.jsx` shows total score, active-season rank, accepted friends and member since. `components/EventProgress.jsx` compares logged time with goals.
- `lib/api.js` prefixes requests with `/api/v1`. The server derives member identity from the login cookie. Keep member-specific cached data scoped to the account.
- `pages/TimerPage.jsx` uses the server clock offset and handles continuation. The server determines eligibility, elapsed time, points and streak credit.
- `lib/calendarDates.js` moves the date grid. `lib/calendarTime.js` converts local wall times, formats schedules and groups calendar entries. `pages/CalendarDialog.jsx` supplies the dialog and overlap preview.
- `lib/profileActivity.js` calculates category shares, hour intensity and month label placement. The annual heatmap stays independent of the selected Statistics range.
- `appearance.css` defines shared colors, typography, controls, status messages and keyboard focus. Page styles own the layouts. The sailboat in `public/argonauts.svg` appears in navigation and the browser tab.

## Screen behavior

| Screen | What to expect |
| --- | --- |
| Sign-in and navigation | Google handles first and returning sign-ins. The six destinations remain visible as links reflow into rows. Event detail and edit pages keep Events selected. |
| Profile | Journal opens first. Round position and start time distinguish repeated work. Statistics defaults to 30 days and offers 7, 90 and All time. The hourly grid retains 24 columns. Only the chart area needs horizontal scrolling on phones. |
| Events | My Events opens first. Filter by phase and local date. Open a card to join, leave, inspect your work, link a schedule or start eligible work. Publishing a general event leaves the organizer outside its membership until they join. |
| Sessions | A running round or break takes priority over a requested event. The client updates the tab countdown, refreshes timer state every 15 seconds and offers manual breaks and subsequent rounds. |
| Calendar | Small screens open Day. Month shows three entries per date before a link to Day. Week retains seven columns and wraps titles. The board scrolls horizontally where needed. Centered dialogs scroll within the viewport. |
| Friends and Leaderboard | Requests and accepted connections stay separate. The leaderboard highlights the viewer and keeps global positions in the friends filter. Only admins see season closure. |

`useTimeZoneSync` updates the saved zone when the browser zone differs and the server accepts it. If sync fails, the prior zone remains in use. Events, Calendar and Profile use the saved zone. The Last session card uses the browser zone. See [known limitations](PROJECT.md#known-limitations).

Calendar reminders poll every 30 seconds while active. Dismissal is per user and reminder occurrence in tab storage when available. A signed-in view can show a reminder from its due instant until two minutes after the scheduled start or deadline. The title opens the item. There is no persistent inbox.

## Check and build

```sh
npm run lint -w client
npm run build -w client
```

The build writes `client/dist`. Rebuild after changing the source.
