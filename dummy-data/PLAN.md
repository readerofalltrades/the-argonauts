# The Argonauts · 25-member data plan

**Fixed simulation · 26 December 2026 · Rechecked against M5**

This historical fixture began with migration 011. The current [demo launcher](README.md) expects migrations through 014. The [demo guide](README.md#understand-the-counts) distinguishes this preview from the reported 2,009-session import. The names come from the supplied roster and project credits. All schedules, scores and relationships below are fictional test scenarios. They describe no one's real habits.

## Review these three screens first

| Screen | Example in the 26 December preview | What to check |
|---|---|---|
| Kishan's Profile | 48 rounds in 30 days, 138 in 90 days. The current report plan shows 150 of 480 minutes. | Switch Statistics between both ranges. Compare the 90-day count with the Journal, including early finishes. |
| Kishan's Calendar | SQL viva practice is linked tomorrow. Project demo rehearsal is joined but unlinked. | Link the rehearsal live. Reschedule the viva as its organizer and refresh. Check a midnight-spanning private entry on both days. |
| Global leaderboard | Mahi and Souvik tie at 82,800. Tauhid Islam Sadid follows them at rank 10. | The ranks should read 8, 8, 10. The friends filter should preserve global ranks. |

The reference time is **26 December 2026, 13:12 in Dhaka**. Dates below are relative to that day. The preview assumes a clean demonstration database, a 60-day closed season followed by 30 days in the active season, and no pre-existing scores. It visits days −89 through 0 and excludes unfinished or future runs. A different reference date can change every ranking.

## 1 · Member plan

Each row specifies the usual start time in Dhaka and the number of rounds × work minutes. Start times vary by up to 25 minutes. Friday and Saturday are the weekend. The inactive slot tests an empty profile and the absence of unearned ranks. The two new members join 9 and 4 days before the reference day.

| ID | Member | Pattern | Usual days | Start | Timer | Current private plan | Goal |
|---:|---|---|---|---|---|---|---:|
| 1 | Afsan Islam | Consistent | Daily | 07:10 | 3 × 30 | SQL joins and subqueries | 12 h |
| 2 | Saad Mahmud | Regular | Mon Tue Wed Thu Sun | 19:20 | 1 × 45 | Data structures revision | 6 h |
| 3 | Sarker Irtiza Rayat | Moderate | Mon Wed Sun | 16:15 | 2 × 25 | Computer architecture | 5 h |
| 4 | Raiyan Ahmed Khan | Weekend | Fri Sat | 10:30 | 2 × 45 | Network lab reports | 4 h |
| 5 | Mahi Amin | Regular | Mon Tue Thu Sat Sun | 08:20 | 2 × 25 | Calculus problem sets | 5 h |
| 6 | Adnan Mahbub Irteja | Irregular | Tue Wed Thu Sat | 20:15 | 1 × 35 | Operating systems | 4 h |
| 7 | Sampod Hawlader | Moderate | Tue Thu Sat | 15:00 | 1 × 40 | Digital logic circuits | 3 h |
| 8 | Samin Sadat Mahi | Consistent | Daily | 18:10 | 2 × 40 | Algorithm design | 10 h |
| 9 | Souvik Mitra Mazumder | Regular | Mon Tue Wed Fri Sat | 14:45 | 2 × 30 | Software engineering | 6 h |
| 10 | Tasnimul Islam Luban | Weekend | Fri Sat | 15:30 | 3 × 30 | Web application project | 5 h |
| 11 | Nadim Tanvir Shuvo | Moderate | Mon Thu Sat | 20:40 | 1 × 30 | Discrete maths | 3 h |
| 12 | Yasin Islam Khan | New | Mon Tue Wed Fri Sun | 17:00 | 1 × 20 | Python fundamentals | 2 h |
| 13 | Faisal Mohammed Zaim | Regular | Mon Wed Thu Sat Sun | 19:05 | 2 × 35 | Probability revision | 8 h |
| 14 | Sk Sadee | Irregular | Mon Thu Fri Sun | 12:15 | 1 × 25 | Research reading | 3 h |
| 15 | Rifakat Mushtabi Nafim | Moderate | Tue Wed Fri | 09:30 | 2 × 25 | Database normalization | 4 h |
| 16 | Susmoy Mallick | Weekend | Fri Sat | 08:30 | 2 × 50 | Mobile app prototype | 5 h |
| 17 | Mashrafi Jaman Jahin | Consistent | Daily | 12:20 | 3 × 25 | Competitive programming | 9 h |
| 18 | Arib Mahbub | New | Tue Wed Thu Sat Sun | 11:10 | 1 × 25 | Git basics | 2 h |
| 19 | Tauhid Islam Sadid | Regular | Tue Wed Thu Fri Sun | 06:45 | 1 × 50 | Linear algebra | 5 h |
| 20 | Rakin Abrar | Irregular | Tue Wed Fri Sat | 18:25 | 1 × 45 | Design portfolio | 4 h |
| 21 | Iram Osmani | Moderate | Mon Wed Fri Sun | 16:25 | 1 × 35 | Technical writing | 4 h |
| 22 | Saad Andalib | Inactive | — | — | — | — | — |
| 23 | Fatin Tazwar Kishan | Team | Mon Tue Wed Fri Sat Sun | 19:10 | 2 × 25 | CSE370 final report | 8 h |
| 24 | Sudip Saha | Team | Mon Tue Wed Thu Sat Sun | 08:05 | 3 × 30 | Timer and streak regression tests | 12 h |
| 25 | Nabil Ahmed Khan | Team | Mon Tue Wed Thu Fri Sun | 15:10 | 2 × 35 | Season rollover rehearsal | 9 h |

The regularity setting controls the chance of showing up on a usual day. The early-finish setting applies once per run. An early finish ends that round and drops the remaining rounds. The exact days, goals, early-finish rates, event participants and pending requests are editable in [roster.json](roster.json).

| Pattern | Members | Attendance on usual days | Just focus share of runs |
|---|---:|---:|---:|
| Consistent | 3 | 94% | 22% |
| Regular | 5 | 87% | 30% |
| Moderate | 5 | 81% | 36% |
| Weekend | 3 | 93% | 20% |
| Irregular | 3 | 34% | 52% |
| New | 2 | 90% | 33% |
| Inactive | 1 | 0% | 0% |
| Team | 3 | 91% | 25% |

## 2 · What the simulation produced

| Measure | Result |
|---|---:|
| Members with work history | 24 of 25 |
| Personal plans across all periods | 69 |
| Runs | 1,038 |
| Ended rounds | 2,006 |
| Completed / ended early | 1,890 / 116 |
| Personal plan / Just focus rounds | 1,487 / 519 |
| Paused rounds / over the pause limit | 231 / 1 |
| Manual breaks taken / skipped | 806 / 162 |
| Accepted friendships / pending requests | 52 / 9 |
| Shared events / event memberships, excluding Pomodoro and private plans | 6 / 70 |
| Private calendar entries / linked entries | 28 / 26 |
| Previous season standings / current standings | 22 / 24 |

Scores use the project's session, scoring and streak functions. Daily qualification uses 15 eligible minutes with one weekly save. Each run finishes on the day it starts. The bonus depends on streak days earned before that day. A pause above 20 minutes earns zero points for that round. No EXP is awarded.

**Active days** count dates with at least one ended round. **Current streak** counts days qualifying under the streak rules. A dash in the rankings means the member had no score records in that period.

| Current rank | Member | 30-day points | Previous rank | All-time points | Rounds 30 / 90 days | Active days | Streak now / best | Friends |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Afsan Islam | 296,800 | 1 | 885,400 | 84 / 252 | 84 | 84 / 84 | 5 |
| 2 | Samin Sadat Mahi | 278,400 | 3 | 755,408 | 58 / 168 | 85 | 40 / 45 | 5 |
| 3 | Sudip Saha | 233,360 | 4 | 552,168 | 73 / 194 | 66 | 14 / 15 | 10 |
| 4 | Mashrafi Jaman Jahin | 198,700 | 2 | 685,544 | 73 / 243 | 83 | 15 / 66 | 5 |
| 5 | Nabil Ahmed Khan | 162,880 | 5 | 458,960 | 46 / 136 | 69 | 12 / 22 | 10 |
| 6 | Fatin Tazwar Kishan | 109,672 | 6 | 316,920 | 48 / 138 | 72 | 6 / 17 | 10 |
| 7 | Faisal Mohammed Zaim | 93,952 | 7 | 272,852 | 35 / 101 | 52 | 1 / 7 | 4 |
| 8 | Mahi Amin | 82,800 | 9 | 240,436 | 40 / 122 | 61 | 1 / 6 | 5 |
| 8 | Souvik Mitra Mazumder | 82,800 | 8 | 247,512 | 34 / 108 | 56 | 4 / 7 | 4 |
| 10 | Tauhid Islam Sadid | 71,772 | 10 | 203,724 | 19 / 54 | 54 | 5 / 8 | 4 |
| 11 | Saad Mahmud | 62,040 | 11 | 186,204 | 18 / 57 | 57 | 4 / 5 | 5 |
| 12 | Susmoy Mallick | 58,800 | 14 | 129,524 | 18 / 43 | 23 | 2 / 2 | 3 |
| 13 | Iram Osmani | 41,160 | 16 | 98,596 | 17 / 45 | 45 | 1 / 4 | 3 |
| 14 | Rifakat Mushtabi Nafim | 36,288 | 18 | 86,684 | 22 / 56 | 30 | 0 / 3 | 4 |
| 15 | Tasnimul Islam Luban | 34,236 | 13 | 118,836 | 22 / 66 | 24 | 1 / 2 | 4 |
| 16 | Raiyan Ahmed Khan | 28,700 | 12 | 117,260 | 11 / 41 | 21 | 1 / 2 | 3 |
| 17 | Sarker Irtiza Rayat | 25,112 | 15 | 83,112 | 17 / 54 | 28 | 0 / 3 | 3 |
| 18 | Sampod Hawlader | 21,096 | 17 | 77,156 | 9 / 32 | 32 | 0 / 2 | 3 |
| 19 | Nadim Tanvir Shuvo | 13,744 | 19 | 45,988 | 9 / 29 | 29 | 1 / 2 | 4 |
| 20 | Adnan Mahbub Irteja | 13,440 | 21 | 35,116 | 6 / 17 | 17 | 1 / 3 | 4 |
| 21 | Rakin Abrar | 7,528 | 20 | 37,868 | 6 / 18 | 18 | 0 / 2 | 1 |
| 22 | Sk Sadee | 6,912 | 22 | 27,472 | 7 / 22 | 22 | 1 / 3 | 3 |
| 23 | Yasin Islam Khan | 6,020 | — | 6,020 | 6 / 6 | 6 | 0 / 5 | 1 |
| 24 | Arib Mahbub | 4,160 | — | 4,160 | 4 / 4 | 4 | 3 / 3 | 1 |
| — | Saad Andalib | 0 | — | 0 | 0 / 0 | 0 | 0 / 0 | 0 |

## 3 · Team walkthrough

Each team member has a completed personal run three days ago, an early Just focus finish two days ago and another completed personal run yesterday. Sudip's first round three days ago has a 21-minute pause. It appears in history while contributing zero points and zero qualifying time.

| Member | Current plan progress | Incoming request | Outgoing request | Private appointment today |
|---|---|---|---|---|
| Fatin Tazwar Kishan | 150 / 480 min | Raiyan Ahmed Khan | Iram Osmani | 12:00 · Check calendar links and reminders |
| Sudip Saha | 450 / 720 min | Sampod Hawlader | Yasin Islam Khan | 13:00 · Rehearse manual breaks |
| Nabil Ahmed Khan | 280 / 540 min | Susmoy Mallick | Mahi Amin | 14:00 · Verify the archived rankings |

Kishan can accept Raiyan's request, cancel the outgoing request to Iram and compare friend ranks before and after. Each team slot has ten accepted connections. Each accepted group in the roster represents one friendship per distinct pair. A pending pair is always sender first.

### Shared events

The existing local administrator creates the general events. Each event has one GeneralEventConfig. Legacy fixture settings do not determine member timers or points. Eligible joined general events support timers from M2 onward. The generated history still covers only private plans and Just focus. The hidden Pomodoro event remains separate.

| Event | Start | End | Joined | Linked | Kishan's calendar |
|---|---|---|---:|---:|---|
| Midterm SQL practice | -20 15:00 | -20 17:00 | 15 | 5 | Past link |
| Finals study week | -2 09:00 | +4 21:00 | 20 | 6 | Available to link |
| SQL viva practice | +1 16:00 | +1 17:30 | 12 | 8 | Linked · 15 min reminder |
| Project demo rehearsal | +3 11:00 | +3 12:00 | 12 | 7 | Available to link |
| Peer study circle | -3 08:00 | Open | 11 | 0 | No end, unavailable to link |
| Post-exam workshop | +8 10:00 | +8 11:30 | 0 | 0 | Unpublished |

The signed day number is relative to the preview date. All appointments use Dhaka time. In addition to one 45-minute personal entry per active member, use these four entries.

| Member | Appointment | Start | End | Reminder |
|---|---|---|---|---|
| Fatin Tazwar Kishan | Review SQL queries | +1 15:45 | +1 16:15 | At start |
| Fatin Tazwar Kishan | Overnight report edit | +2 23:40 | +3 00:20 | 15 min before |
| Sudip Saha | Check pause and resume | +2 09:00 | +2 09:40 | 60 min before |
| Nabil Ahmed Khan | Check friends-only standings | +2 14:00 | +2 14:45 | None |

The first appointment overlaps SQL viva practice by 15 minutes. The second crosses midnight. A live reminder can be tested by editing a personal item to start in two minutes, setting its reminder to the start time and keeping the app open.

## 4 · Reproduce the reference results

From the repository root, run these offline checks.

```sh
node dummy-data/preview.mjs
node dummy-data/test.mjs
```

The first command prints the fixed simulation. The second exercises the importer and rollback checks in memory. Neither accesses the live databases. The default preview uses Dhaka dates. Calendar displays the same instants in the member’s saved zone.

The team demo maps the administrator to slot 23. Other slots are synthetic. Its importer writes each private plan with its creator joined, groups rounds by run, records an award for each settled round and saves closed-season standings. Live ranks come from eligible scores. Use the [operating guide](README.md) for an existing installation and the [rehearsal checklist](RESUME.md) to review it.
