# The Argonauts web client

[Project](PROJECT.md) · [Setup](setup/SETUP-Shared-Steps.md) · [API](API.md) · [Design and mockups](design/DESIGN-DECISIONS.md)

The React client uses Vite, React Router, TanStack Query, Tailwind CSS, Radix UI and shadcn components. Run commands from the repository root. Install workspace dependencies with `npm install`, prepare the [database and sign-in environment](setup/SETUP-Shared-Steps.md), then run `npm run dev:server` and `npm run dev:client` in separate terminals.

Vite reads the root `.env`, serves [localhost:5173](http://localhost:5173) and proxies `/api` to port 4000. The authorized Google origin must match the browser URL. The client uses `VITE_GOOGLE_CLIENT_ID`. Keep server secrets out of browser variables.

## Navigation

| Path | Screen |
| --- | --- |
| `/login` | Sign-in and registration through Google |
| `/` | Profile, total score, streak, heatmap, Activity Journal and Statistics |
| `/events` | My Events and general event browsing |
| `/events/new` | Personal plan or admin general event form |
| `/events/:eventId` | Plan progress, event details and applicable membership actions |
| `/events/:eventId/edit` | Creator edit form |
| `/timer` | Sessions with Just focus or an ongoing plan. A plan can link here using `?event=ID`. |
| `/calendar` | Private calendar and linked schedules |
| `/leaderboard` | Season selection, friends filter and admin rollover |
| `/friends` | Requests and connections |

## Where to make changes

- `client/src/App.jsx` mounts the routes. `auth/ProtectedRoute.jsx` handles signed-in access and calls the time zone sync hook.
- `components/SignedInNav.jsx` supplies shared navigation and calendar reminders. `components/TotalScore.jsx` reads the Profile total. `components/EventProgress.jsx` compares logged time with goals.
- `lib/api.js` prefixes requests with `/api/v1`. The server derives member identity from the login cookie. Keep member-specific cached data scoped to the account.
- `pages/TimerPage.jsx` uses the server clock offset and handles continuation. The server determines eligibility, elapsed time, points and streak credit.
- `lib/calendarDates.js` handles Dhaka calendar dates. The activity reports use the member’s local day. Check both views when testing across midnight.

## Check and build

```sh
npm run lint -w client
npm run build -w client
```

The build writes `client/dist`. Rebuild after changing the source.
