import assert from 'node:assert/strict';

// IDs in this file belong exclusively to the empty demo database.
export function identities(sim, mapped) {
  const slots = Object.values(sim.spec.teamSlots);
  for (const id of mapped.keys()) assert(slots.includes(id), 'Unknown team slot');
  const users = sim.members.map(m => {
    const suffix = String(m.id).padStart(2, '0');
    const account = mapped.get(m.id);
    if (account) {
      assert(account.google_sub && account.email && account.display_name, 'Incomplete identity');
      assert(['member', 'admin'].includes(account.role));
    }
    return {
      user_id: m.id, google_sub: account?.google_sub ?? 'demo:v1:' + suffix,
      email: account?.email ?? 'member' + suffix + '@example.invalid',
      display_name: account?.display_name ?? m.name + (slots.includes(m.id) ? ' (demo)' : ''),
      role: account?.role ?? 'member', time_zone: sim.spec.timeZone, created_at: m.joined,
    };
  });
  assert.equal(new Set(users.map(u => u.google_sub)).size, users.length, 'Repeated Google identity');
  assert.equal(new Set(users.map(u => u.email.toLowerCase())).size, users.length, 'Repeated email');
  // This is always a synthetic member. Never promote a mapped account.
  if (!users.some(u => u.role === 'admin')) users.find(u => !slots.includes(u.user_id)).role = 'admin';
  return users;
}

export function seasons({instant, spec}) {
  const boundary = instant((1 - spec.activeSeasonDays) + ' 00:00');
  return [
    {season_id: 1, name: 'Midterms', start_at: instant((1 - spec.historyDays) + ' 00:00'),
      end_at: new Date(+boundary - 1000), status: 'closed'},
    {season_id: 2, name: 'Finals', start_at: boundary, end_at: null, status: 'active'},
  ];
}

// The reference seed creates Pomodoro first. Read its ID and the two type IDs back from MySQL.
export function fixtures(sim, users, {pomodoro, general, personal, duration}) {
  const {spec, instant, cutoff, members, report} = sim;
  const admin = users.find(u => u.role === 'admin').user_id;
  const rows = {
    Event: [], GeneralEventConfig: [], EventParticipant: [], TimerPreset: [], Session: [],
    ScoreRecord: [], Streak: [], CalendarEntry: [], Friendship: [], LeaderboardEntry: [],
  };
  const boundary = seasons(sim)[1].start_at;
  let nextEvent = pomodoro;
  function event(creator, type, title, start, end, goal, status, created) {
    const event_id = ++nextEvent;
    rows.Event.push({event_id, creator_user_id: creator, event_type_id: type, title,
      start_at: start, end_at: end, goal_minutes: goal, status, created_at: created, updated_at: created});
    return event_id;
  }
  function join(event_id, user_id, joined_at) {
    rows.EventParticipant.push({event_id, user_id, joined_at});
  }
  function calendar(user_id, title, start_at, end_at, reminder_offset_min, event_id = null) {
    rows.CalendarEntry.push({user_id, title, start_at, end_at, reminder_offset_min, event_id});
  }
  const joined = new Map(members.map(m => [m.id, +m.joined]));
  const tiers = ['short', 'medium'].map(key => {
    const {minutes, points} = duration[key];
    assert(minutes > 0 && points > 0);
    return {key, minutes, points};
  });
  for (const e of spec.generalEvents) {
    const start = instant(e.from);
    const created = new Date(Math.min(+start - 7 * 86400000, +cutoff - 86400000));
    const id = event(admin, general, e.title, start, e.to ? instant(e.to) : null, null,
      e.draft ? 'draft' : 'active', created);
    rows.GeneralEventConfig.push({event_id: id, event_rules: '{}',
      scoring_conf: JSON.stringify({duration_tiers: tiers})});
    for (const uid of e.joined) join(id, uid, new Date(Math.max(+created, joined.get(uid))));
    for (const uid of e.links) calendar(uid, null, null, null, e.reminder, id);
  }
  for (const [uid,title,from,to,reminder] of spec.teamCalendar)
    calendar(uid,title,instant(from),instant(to),reminder);

  for (const m of members) {
    const user_id = m.id;
    const plans = new Map();
    for (const p of m.plans) {
      const start = instant(p.from + ' 00:00');
      const end = new Date(+instant((p.to + 1) + ' 00:00') - 1000);
      const id = event(user_id, personal, p.title, start, end, p.hours * 60, 'active', start);
      join(id, user_id, start);
      plans.set(p.title, id);
    }
    for (const item of m.items) calendar(user_id,item.title,item.from,item.to,item.reminder);
    const presets = new Map();
    let run_id;
    for (const r of m.history) {
      const event_id = r.focus ? pomodoro : plans.get(r.target);
      assert(event_id && r.awardedAt <= cutoff && r.endedAt <= r.awardedAt);
      if (!presets.has(event_id)) {
        if (r.focus) join(pomodoro, user_id, r.startedAt);
        const preset_id = rows.TimerPreset.length + 1;
        rows.TimerPreset.push({preset_id,user_id,event_id:r.focus ? null : event_id,
          name: m.workMinutes + ' min × ' + m.rounds, work_minutes:m.workMinutes,
          break_minutes:r.breakMinutes,reps:m.rounds});
        presets.set(event_id, preset_id);
      }
      const session_id = rows.Session.length + 1;
      if (r.repNumber === 1) run_id = session_id;
      rows.Session.push({session_id,user_id,event_id,preset_id:presets.get(event_id),run_id,
        rep_number:r.repNumber,rep_total:r.repTotal,status:r.status,started_at:r.startedAt,
        ended_at:r.endedAt,break_ends_at:r.breakEndsAt ?? null,planned_seconds:r.plannedSeconds,
        paused_seconds:r.pausedSeconds,completion_ratio:r.completionRatio});
      rows.ScoreRecord.push({session_id,user_id,season_id:r.awardedAt < boundary ? 1 : 2,
        points:r.points,exp_awarded:0,counts_for_leaderboard:1,awarded_at:r.awardedAt,
        completion_ratio:r.completionRatio});
    }
    const s = m.state;
    if (s.lastDate) rows.Streak.push({user_id,current_count:s.currentDays,longest_count:s.longestDays,
      last_qualifying_date:s.lastDate,overtime_save_date:s.saveDate});
  }
  for (const [status,pairs] of [['accepted',sim.accepted],['pending',spec.pendingFromTo]]) {
    for (const [a,b] of pairs) {
      const earliest = Math.max(joined.get(a), joined.get(b));
      const daysAgo = status === 'pending' ? 1 : 3 + (a + b) % 26;
      const requested_at = new Date(Math.max(earliest,+cutoff - daysAgo * 86400000));
      const responded_at = status === 'pending' ? null : new Date(Math.min(+cutoff,+requested_at+3600000));
      rows.Friendship.push({requester_id:a,receiver_id:b,status,requested_at,responded_at});
    }
  }
  for (const s of report.summaries) {
    if (s.previousRank) rows.LeaderboardEntry.push({season_id:1,user_id:s.id,final_score:s.previous,
      final_rank:s.previousRank,snapshot_at:boundary});
  }
  return rows;
}
