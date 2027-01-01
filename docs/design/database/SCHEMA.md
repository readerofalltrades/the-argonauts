# MySQL schema and entity relationships

[Project](../../PROJECT.md) · [Application rules](../DESIGN-DECISIONS.md) · [Migration instructions](../../setup/SETUP-Shared-Steps.md)

MySQL 8.4 · 1 January 2027 · Through `015_session_accuracy.sql`

A study plan is a personal `Event`. A timer is a `TimerPreset`. A work round is a `Session`. Several rounds can share a run ID. A login lives in `http_sessions`. The distinction matters when counting activity and when deleting a session.

## Entity relationship diagram

Each line represents a foreign key. A circle allows zero, a bar means one and a fork means many. The two links between User and Friendship distinguish sender and recipient. The two links to ScoreRecord distinguish the member earning points and the optional administrator recording a revocation.

```mermaid
erDiagram
    User ||--o{ Event : creates
    EventType ||--o{ Event : classifies
    Event ||--o| GeneralEventConfig : configures
    Event ||--o{ ScoreCategory : retains
    User ||--o{ EventParticipant : joins
    Event ||--o{ EventParticipant : includes
    User ||--o{ CalendarEntry : schedules
    Event |o--o{ CalendarEntry : links
    User ||--o{ TimerPreset : owns
    Event |o--o{ TimerPreset : scopes
    User ||--o{ Session : records
    Event ||--o{ Session : groups
    TimerPreset |o--o{ Session : starts
    Session |o--o| ScoreRecord : earns
    User ||--o{ ScoreRecord : receives
    User |o--o{ ScoreRecord : revokes
    Season ||--o{ ScoreRecord : collects
    Season ||--o{ LeaderboardEntry : archives
    User ||--o{ LeaderboardEntry : ranks
    User ||--o| Streak : maintains
    User ||--o{ Friendship : requests
    User ||--o{ Friendship : receives
```

The diagram shows the 14 connected tables. Two migration-defined tables have no foreign keys. `Config` stores JSON settings and `http_sessions` stores Express sessions. The runner separately maintains `schema_migrations`. There are 16 migration-defined tables, plus this bookkeeping table.

## Data dictionary

The first column lists each table and its primary key. A question mark marks a nullable reference. The SQL files define types, indexes and checks.

| Table and primary key | References and significant fields | Rule |
| --- | --- | --- |
| User · `user_id` | `google_sub`, email, display name, avatar, role, EXP, time zone, Discord ID, created time | Google subject identifies the account. Time zone defaults to Asia/Dhaka. |
| EventType · `event_type_id` | Unique name, description | Seed values are general and personal. |
| Event · `event_id` | User via `creator_user_id`, EventType, title, objective, `goal_minutes`, status, start, end, `had_deleted_work`, archive and audit times | A personal plan needs an end. Legacy plans can lack goals. The creator and type are immutable. |
| GeneralEventConfig · `config_id` | Unique Event, `event_rules`, `scoring_conf` | One row per general event. New general events use member-defined durations. The timer preset belongs to the member. |
| ScoreCategory · `score_category_id` | Event, category, option key | One row per event and category. Retained for older presets. Current personal plans do not require rows. |
| EventParticipant · `participant_id` | Event, User, participation status, join time | Unique event and user pair. The creator is the only participant in a personal plan. |
| CalendarEntry · `calendar_entry_id` | User, Event?, title, description, start, end, reminder offset | An unlinked entry owns its schedule. A linked entry reads it from the event. Unique per member and linked event. |
| TimerPreset · `preset_id` | User, Event?, name, work minutes, break minutes, reps | Null event means Just focus. The service enforces up to three presets per member per scope. |
| Session · `session_id` | User, Event, TimerPreset?, `run_id`, `rep_number`, `rep_total`, `run_ended_at`, status, start, end, break end, paused time, paused seconds, planned seconds, completion ratio, tag, active flag | One active round per member. New runs share their first session ID as a grouping value. It is not a foreign key. |
| ScoreRecord · `score_record_id` | User, Session?, Season, points, EXP, completion ratio, eligibility, award time, revocation time, User? via `revoked_by`, reason | Unique non-null session. A score can survive the round that earned it. |
| Streak · `streak_id` | Unique User, current and longest counts, last qualifying date, `overtime_save_date` | The save stores the day missed. Longest count cannot be below current count. |
| Season · `season_id` | Name, start, end, status, active flag | A generated unique flag permits at most one active season. The seed creates one if needed. |
| LeaderboardEntry · `leaderboard_entry_id` | Season, User, final score, final rank, snapshot time | One saved standing per season and user. |
| Friendship · `requester_id`, `receiver_id` | Both keys reference User. Status, request and response times | A unique index on the lesser and greater IDs protects the pair in either order. No self-request. |
| Config · `config_key` | JSON value, description, update time | The application reads named settings. The seed preserves existing keys. |
| http_sessions · `session_id` | Expiry and serialized session data | MySQL-backed login store with an expiry index. |

## Migration history

| File under `db/migrations/` | Effect after upgrade |
| --- | --- |
| `001_init.sql` | Creates the first 15 tables, including identity, events, sessions, scores and social data. |
| `002_indexes.sql` | Adds indexes for common lookups and reports. |
| `003_views.sql` | Creates four common read models. Later migrations replace three definitions. |
| `004_triggers.sql` | Adds six event and participation triggers. |
| `005_sudip_timer.sql` | Adds TimerPreset and the nullable session preset reference. |
| `006_session_reps.sql` | Adds repetitions, round position, total and run end time. Existing rounds default to one of one. |
| `007_planned_events.sql` | Adds the nullable goal, changes the creation threshold to zero and drops the duration requirement from the invariant view. |
| `008_event_timers.sql` | Adds a nullable event reference to presets. Older timers stay under Just focus. |
| `009_session_scores.sql` | Adds run and pause fields. Existing sessions have no run ID and receive no backfill. The score’s session reference becomes nullable with `ON DELETE SET NULL`. |
| `010_streaks.sql` | Adds User time zone, changes the save timestamp to a missed date, replaces the ratio setting with a minutes target and rebuilds session facts. |
| `011_manual_breaks.sql` | Adds the nullable `break_ends_at` to the round a break follows. Null means the break was not started. A check keeps it at or after the round's end. |
| `012_event_access.sql` | Groups work by member and event and defines timer eligibility. |
| `013_event_runs.sql` | Adds `Event.had_deleted_work`, a deletion trigger and an open-run view. |
| `014_calendar_deadlines.sql` | Defines eligible linked events and rebuilds calendar items with personal deadline markers. |
| `015_session_accuracy.sql` | Rebuilds session facts with exact elapsed seconds and stops treating rounds without a run ID as open. Stored rows stay unchanged. |

## Views and checks

| View | Latest definition | Consumer |
| --- | --- | --- |
| `v_event_list` | 003 | Creator, participant count and phase. The phase considers archive, draft, closed status, start and end in order. |
| `v_calendar_items` | 014 | Combines private entries, live general intervals and personal deadlines. Computes reminders from the effective start. |
| `v_event_invariant_violations` | 007 | Should return no rows. Flags general events without configuration and personal events without a creator participation row. |
| `v_session_facts` | 015 | Joins the member and event, left joins the score, derives exact elapsed seconds and local date, hour and weekday, and zeros missing or revoked rewards. |
| `v_member_event_work` | 012 | Sums ended work seconds and counts ended and completed sessions per user and event. Join on both IDs. |
| `v_timer_eligible_events` | 012 | Joined, active, unarchived events during their scheduled interval. Personal plans require ownership. Just focus has a separate path. |
| `v_open_event_runs` | 015 | Identifies unfinished work for event changes and deadline settlement. Ended rounds without a run ID, made before 009, are never open. |
| `v_calendar_events` | 014 | Joined, dated, non-draft, unarchived events excluding Just focus. Personal plans require ownership and project the deadline as both endpoints. |

Migration 004 checks general-event creation, personal deadlines, immutable creator and type, general configuration, valid category keys and personal participation. Migration 013 adds the seventh trigger, `trg_session_history_bd`. It records deleted session history so deleting Journal rows cannot unlock a schedule. These triggers do not calculate points, streaks or seasonal results. The services and repositories perform those writes.

## Transactions and reporting

- **Creation and removal.** The event transaction adds either general configuration or the creator’s membership. Removal locks the event and checks for sessions and the deleted-work flag. History leads to archival. A hard delete removes linked Calendar rows first, then cascades to participants, configuration, categories and event timers.
- **Timing.** A unique key on member and generated active flag limits running sessions. Completed and early-ended rounds contribute to reports. The view derives elapsed seconds from the end less the start and pauses, the same rule as scoring and streaks. The stored completion ratio keeps four decimals and is not used to rebuild seconds.
- **Settlement.** The service locks the member and run, chooses the scoring season at settlement, then inserts one score per round. A waiting run can cross a season boundary. Verify that behaviour before a live rollover. Removing a preset nulls its session references. Removing a run nulls its score references. Detached scores remain in account totals and eligible rankings and no longer join to session reports.
- **Ranking.** Current and all-time standings read ScoreRecord directly, filtering on eligibility and revocation before grouping by user. SQL `RANK()` precedes the friends filter. Closing a season locks the active row, inserts standings for all ranked members into LeaderboardEntry, closes the old season and inserts the new one in one transaction.
- **Dates.** MySQL stores UTC timestamps. Migration 010 uses the saved IANA time zone for reporting and falls back to UTC+6 if conversion returns null. Streaks use the member’s local start date. Calendar converts the member’s local date bounds to UTC. Interval overlaps exclude touching endpoints. A deadline belongs to the day containing its instant.

## Configuration to check

| Key | Meaning in this version |
| --- | --- |
| `pomodoro.event_id` | Shared general event behind Just focus. Created by the seed after an admin exists. |
| `events.min_exp_to_create` | 0 by default. Admins bypass the threshold. |
| `session.max_planned_minutes` | 240 work minutes per round by default. |
| `streak.min_minutes_per_day` | 15 qualifying minutes per local day. |
| `streak.overtime_saves_per_week` | 1 by default. Set to 0 to disable the weekly save. |
| `scoring.categories` | Historical fixture configuration. Members choose their own timers and the run calculator uses worked seconds. |
| `streak.breakpoints` | Legacy setting ignored by current scoring. The seed also omits the earlier `scoring.k` key. |

For a personal plan due at 18:00 with a 15-minute reminder, the linked row appears at 18:00 and the reminder is due at 17:45 in the same zone. A change to the plan moves both. Logged sessions contribute to progress separately.
