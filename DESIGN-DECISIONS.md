# Design Lock: Events, Calendar, Statistics (Kishan)

Status: **locked pending Sudip and Nabil reading section 5.** Validated on MySQL 8.0 (19 behavior tests plus view tests, all as expected). Not yet run on 8.4; no 8.4-specific syntax is used.

## 1. How to apply

| File | Goes into | Action |
|---|---|---|
| `001_kishan_tables.sql` | `db/migrations/001_init.sql` | Replace the `Event`, `ScoreCategory`, `GeneralEventConfig`, `CalendarEntry` blocks in place |
| `002_kishan_indexes.sql` | `002_indexes.sql` | Delete `idx_event_creator` (and `idx_session_event`, Sudip's, same reason) |
| `seed_additions.sql` | `db/seed.sql` | Add the `scoring.categories` row; change `events.min_exp_to_create` to 50 |
| `003_kishan_views.sql` | `003_views.sql` | Append |
| `004_kishan_triggers.sql` | `004_triggers.sql` | Append (runs through the existing runner unchanged) |

001 and 002 are edited in place because they are not frozen. Everyone then resets once: `docker compose down -v`, `up -d --wait`, `npm run db:migrate`, `npm run db:seed`.

## 2. Locked decisions

| # | Decision |
|---|---|
| 1 | Creators **pick presets**; they never author point values. Values live in `Config['scoring.categories']`, editable by admins only. |
| 2 | Cross-table rules are enforced three ways: the create/update **transaction**, **triggers** in 004, and the `v_event_invariant_violations` view (must always be empty; tests assert it). |
| 3 | Interface contract with Sudip and Nabil is section 5. |
| 4 | Linked calendar entries store only `(user_id, event_id)`. Title and times are read live. Reminders are minute offsets. |
| 5 | `CalendarEntry.event_id` FK is `RESTRICT`. Hard-deleting an event deletes its linked entries first, in the same transaction. |
| 6 | Hard delete only if the event has **no sessions**; otherwise archive. Start time is irrelevant. |
| 7 | Personal events are **private to the creator**; the creator is auto-joined. A trigger blocks anyone else from joining. |
| 8 | Admins are exempt from the creation EXP threshold. Threshold is 50, in `Config`. |
| 9 | One shared view `v_session_facts` is the base for statistics, the Journal and leaderboard checks. Dhaka day = `started_at + 6h`. |
| 10 | Scoring edits affect **future sessions only** (`ScoreRecord` stores points at award time). |
| 11 | Status is a control field (`draft/active/closed`); phase (`upcoming/ongoing/ended/archived`) is derived in `v_event_list`. Cancel = archive. |
| 12 | `GeneralEventConfig` JSON is validated by a Zod schema in `shared/`, and the DB checks it is an object. |
| 13 | Open-ended events (`end_at IS NULL`) cannot be added to the calendar. |
| 14 | Stats endpoints take **no user id**; the user always comes from the session. |
| 15 | Reminders are in-app only: the client polls `reminder_at` values that are due, and shows a toast. |

## 3. Rules

**Create**
- General: admin only. Transaction inserts `Event` and `GeneralEventConfig` together. Status `draft` or `active`.
- Personal: needs `events.min_exp_to_create` EXP (admins exempt). Transaction inserts `Event` (status `active`, `end_at` required), at least a `duration` `ScoreCategory`, optional `difficulty`, and the creator's `EventParticipant` row.

**Edit**
- General: any time. Config changes apply to future sessions only.
- Personal: schedule and categories until `start_at`; title and objective always.
- `event_type_id` and `creator_user_id` never change (trigger).

**Delete (service algorithm)**
1. Begin transaction. `DELETE FROM CalendarEntry WHERE event_id = ?`, then `DELETE FROM Event WHERE event_id = ?`.
2. If MySQL error 1451 (sessions exist): roll back, then set `status='closed', archived_at=UTC_TIMESTAMP()`.
3. Hard delete cascades participants, categories and config. Joined participants vanish silently; acceptable for events nobody has used.

**Calendar**
- A user can link only events they have currently joined. Leaving or archiving hides the link (view), without cleanup.
- Reminder offset is 0–10080 minutes (7 days).

## 4. JSON shapes

`Config['scoring.categories']` (seeded):
```json
{ "duration":   { "short": {"minutes":25,"points":20}, "medium": {"minutes":50,"points":50}, "long": {"minutes":90,"points":100} },
  "difficulty": { "easy": {"multiplier":1.0}, "normal": {"multiplier":1.1}, "hard": {"multiplier":1.25} } }
```

`GeneralEventConfig.scoring_conf`:
```json
{ "duration_tiers": [ {"key":"pomo","minutes":25,"points":20}, {"key":"deep","minutes":50,"points":55} ], "k": 2.5 }
```
`k` is optional and overrides `Config['scoring.k']` for this event.

`GeneralEventConfig.event_rules`: `{ "break_minutes": 5, "max_sessions_per_day": null }` (both optional).

## 5. Interface contract (for Sudip and Nabil)

**Sudip: what you can rely on**
- Every event resolves to a list of session options `[{minutes, points}]`.
  - General: `scoring_conf.duration_tiers`; the user picks one at session start.
  - Personal: exactly one option, `duration` preset minutes and points, with points multiplied by the `difficulty` multiplier if set.
- `Session.planned_seconds = minutes * 60`.
- A session may start only when the event phase is `ongoing` (status `active`, `start_at <= now`, `end_at` null or in the future), the user has `participation_status='joined'`, and the event is not archived. Active sessions may finish after the event closes.
- Personal events always have the creator as the only participant.
- `ScoreRecord.counts_for_leaderboard = 1` only when the session's event type is `general`.

**Sudip: what I need from you (open)**
- Level formula. Proposal: `level = floor(sqrt(exp / 100)) + 1`, with the constant in `Config`.
- Points-to-EXP rule. Proposal: `exp_awarded = points`.
- A maximum `planned_seconds`. Proposal: `Config['session.max_planned_minutes'] = 240`.
- An expiry rule for stuck `active` sessions (they block the one-active-session-per-user constraint).

**Nabil**
- Use `v_session_facts` for Journal rows (it already handles revoked scores and Dhaka dates).
- `v_event_list.phase` and `v_calendar_items` are available if the Journal links to events.

## 6. Statistics, mapped to the view

All filter `WHERE user_id = :me` on `v_session_facts`.

| Metric | Computation |
|---|---|
| Totals | `COUNT(*)`, `SUM(elapsed_seconds)`, `SUM(points)`, `SUM(exp_awarded)`; season total adds `AND season_id = :current AND counts_for_leaderboard = 1` |
| Completion rate | `SUM(status='completed') / COUNT(*)` over non-active sessions |
| Points per day (30/90d) | `GROUP BY local_date` |
| Cumulative EXP | running sum over `local_date` of `exp_awarded` (window function) |
| Weekday x hour | `GROUP BY local_weekday, local_hour` |
| Heatmap (365d) | `GROUP BY local_date` count or minutes, for `react-activity-calendar` |
| General vs personal, by tag | `GROUP BY event_type` / `GROUP BY tag` |

## 7. Doc-ready entity table rows (replace the old ones)

| Entity | Key attributes | Note |
|---|---|---|
| Event | **event_id (PK)**, creator_user_id (FK), event_type_id (FK), title, objective, status, start_at, end_at, archived_at, created_at, updated_at | General (admin) and personal (member) events. `end_at` null = open-ended. `event_type_id` and creator are immutable. |
| ScoreCategory | **score_category_id (PK)**, event_id (FK), category, option_key | The presets a creator picked for a personal event. Unique per (event, category). Point values come from `Config`. |
| GeneralEventConfig | **config_id (PK)**, event_id (FK, unique), event_rules (JSON), scoring_conf (JSON) | One config per general event. |
| CalendarEntry | **calendar_entry_id (PK)**, user_id (FK), event_id (FK, nullable), title, description, start_at, end_at, reminder_offset_min | Personal entry (event null, title and start required) or linked entry (event set, title and times read from Event). |

Relationship changes: remove "Event generates ScoreRecord" (a score belongs to a session; the event is reached through it). Change "Event appears in CalendarEntry" to note that a linked entry holds only the reference, and that hard-deleting an event deletes its linked entries first.

## 8. Known limits

- `Event.updated_at` relies on the server running in UTC (the Docker image sets `TZ: UTC`).
- Dhaka's `+6` is hardcoded in `v_session_facts`; keep it in step with the single timezone constant.
- Existing-event existence rules (config present, duration present, creator joined) cannot be enforced at insert time; they rely on the transaction plus the violations view.
- Not tested on MySQL 8.4 itself.
