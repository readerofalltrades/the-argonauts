import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// For the reviewed archive, preview-snapshot.sh pipes the three rule files into this module.
// In a normal project checkout import each module directly.
const snapshot = process.argv.includes('--snapshot');
const combined = snapshot ? readFileSync(0,'utf8')
  .replace("import { MAX_PAUSE_SECONDS, workedSecondsOf } from './scoreRules.js';",'') : '';
const snapshotURL = snapshot ? 'data:text/javascript;base64,'+Buffer.from(combined).toString('base64') : null;
const rules = name => import(snapshotURL ?? new URL('../server/src/services/'+name+'.js',import.meta.url));
const {computeSessionEnd, validatePreset, breakEndFor, runStateOf} = await rules('sessionRules');
const {scoreRun, withStreakBonus} = await rules('scoreRules');
const {NO_STREAK, addDays, advanceStreak, bonusDays, countedSeconds, localDateOf, streakOn}
  = await rules('streakRules');
export const spec = JSON.parse(readFileSync(new URL('roster.json', import.meta.url)));

export function simulate(at = spec.referenceInstant) {
  assert(/T.*(Z|[+-]\d\d:\d\d)$/.test(at) && Number.isFinite(Date.parse(at)), 'Supply an ISO instant with a time zone');
  const cutoff = new Date(at);
  const {timeZone:zone,weeklySaves:saves,activeSeasonDays:currentDays} = spec;
  assert.equal(zone,'Asia/Dhaka');
  const today = localDateOf(cutoff, zone);
  const instant = value => {
    const [offset,time] = value.split(' ');
    const result = new Date(addDays(today,Number(offset))+'T'+time+':00+06:00');
    assert(Number.isFinite(+result),value);
    return result;
  };
  const roster = spec.members.map(values => {
    assert.equal(values.length,spec.memberColumns.length);
    return Object.fromEntries(spec.memberColumns.map((key,i)=>[key,values[i]]));
  });
  const ids = new Set(roster.map(m=>m.id));
  assert.equal(ids.size,25);
  assert.equal(roster.length,25);
  assert.equal(new Set(roster.map(m=>m.name)).size,25);
  assert.equal(currentDays,30);
  assert.equal(spec.historyDays,90);
  for (const m of roster) {
    assert(m.name && Number.isInteger(m.id) && m.id>=1 && m.id<=25);
    for (const rate of [spec.attendancePercent[m.pattern],spec.focusPercent[m.pattern],m.earlyEndPercent])
      assert(rate>=0 && rate<=100);
    if (m.pattern==='inactive') continue;
    assert(/^[1-7]+$/.test(m.usualDays) && m.plan && m.privateCalendarItem && m.goalHours>0);
    assert(/^([01]\d|2[0-3]):[0-5]\d$/.test(m.start));
  }
  const team = Object.values(spec.teamSlots);
  assert.deepEqual(roster.filter(m=>m.pattern==='team').map(m=>m.id),team);
  const firstDay = id => -(spec.newMemberJoinedDaysAgo[id] ?? (spec.historyDays-1));
  const friends = new Set();
  const accepted = [...spec.acceptedPairs];
  for(const group of spec.acceptedGroups){
    group.forEach((a,i)=>group.slice(i+1).forEach(b=>accepted.push([a,b])));
  }
  for(const [a,b] of [...accepted,...spec.pendingFromTo]){
    const key = [a,b].sort((x,y)=>x-y).join('/');
    assert(ids.has(a)&&ids.has(b)&&a!==b&&!friends.has(key),'Duplicate or invalid pair '+key);
    friends.add(key);
  }
  for(const id of team){
    assert(spec.pendingFromTo.some(([a])=>a===id) && spec.pendingFromTo.some(([,b])=>b===id));
  }
  const events=spec.generalEvents;
  assert.equal(new Set(events.map(e=>e.code)).size,events.length);
  for(const e of events){
    assert(!e.to || instant(e.from)<instant(e.to));
    assert(!e.draft || !e.joined.length);
    assert.equal(new Set(e.joined).size,e.joined.length);
    assert.equal(new Set(e.links).size,e.links.length);
    assert(e.links.every(id=>e.to && e.joined.includes(id)));
    assert(e.joined.every(id=>ids.has(id) && (!e.to || firstDay(id)<=Number(e.to.split(' ')[0]))));
  }
  const validReminder = n=>n===null || (Number.isInteger(n) && n>=0 && n<=10080);
  for(const [id,title,from,to,minutes] of spec.teamCalendar){
    assert(team.includes(id)&&title&&instant(from)<instant(to)&&validReminder(minutes));
  }
  assert(events.every(e=>validReminder(e.reminder)));
  const totals = {accepted:accepted.length,pending:spec.pendingFromTo.length,general:events.length,
    participants:events.reduce((n,e)=>n+e.joined.length,0),links:events.reduce((n,e)=>n+e.links.length,0),
    personalItems:spec.teamCalendar.length,plans:0,runs:0,rounds:0,early:0,paused:0,overLimit:0,breaks:0,skipped:0,focus:0};
  const summaries=[];
  const members=[];
  const inc=(d,minutes)=>new Date(+d+minutes*60000);
  const sum = (rows,field)=>rows.reduce((n,r)=>n+r[field],0);
  // One deterministic draw per member, calendar date and decision. No rank or score targets.
  function draw(...keys){
    let state=2166136261;
    for(const char of [spec.seed,...keys].join('|')) state=Math.imul(state^char.charCodeAt(0),16777619);
    state^=state>>>16; state=Math.imul(state,0x45d9f3b); state^=state>>>16;
    return (state>>>0)/4294967296;
  }
  for(const m of roster){
    const {id,pattern,workMinutes,rounds}=m;
    let state=NO_STREAK;
    const history=[];
    const plans=[];
    const items=[];
    const start=firstDay(id);
    if(pattern!=='inactive'){
      const preset={name:'Study block',workMinutes,breakMinutes:rounds>1?5:0,reps:rounds};
      assert.equal(validatePreset(preset,240),null);
      if(start < 1-currentDays) plans.push({title:m.plan+' • foundations',from:start,to:-currentDays,hours:Math.max(m.goalHours*3,10)});
      if(start < -6) plans.push({title:m.plan+' • practice',from:Math.max(start,1-currentDays),to:-7,hours:m.goalHours*2});
      plans.push({title:m.plan,from:Math.max(start,-6),to:7,hours:m.goalHours});
      const offset=team.includes(id)?0:1+id%5;
      const h=9+id%10;
      const from=instant(offset+' '+String(h).padStart(2,'0')+':00');
      items.push({title:m.privateCalendarItem,from,to:inc(from,45),reminder:[null,0,15,60,1440][id%5]});
      totals.personalItems++; totals.plans+=plans.length;
      for(let day=start;day<=0;day++){
        const date=addDays(today,day);
        const weekday=(new Date(date+'T00:00:00Z').getUTCDay()||7);
        const random=(key,i=0)=>draw(id,date,key,i);
        // Guarantee a recent personal run, an early Just focus run and another personal run.
        const forced=team.includes(id) && [-3,-2,-1].includes(day);
        if(!forced && (!m.usualDays.includes(weekday) || random('attend')*100>=spec.attendancePercent[pattern])) continue;
        let t=inc(instant(day+' '+m.start),Math.floor(random('jitter')*51)-25);
        const plan=plans.find(p=>p.from<=day&&day<=p.to);
        assert(plan);
        const focus=forced ? day===-2 : random('focus')*100<spec.focusPercent[pattern];
        const run=[];
        const endedEarly=forced ? day===-2 : random('stop')*100<m.earlyEndPercent;
        const endRound=endedEarly ? 1+Math.floor(random('last')*rounds) : rounds;
        for(let i=1;i<=endRound;i++){
          const stop=endedEarly && i===endRound;
          const minutes=stop ? Math.floor(workMinutes*(0.35+0.5*random('share',i))) : workMinutes;
          const paused=forced ? (id===24 && day===-3 && i===1 ? 21:0) : (random('pause',i)<0.12 ? 1+Math.floor(7*random('length',i)):0);
          const row={startedAt:t,plannedSeconds:workMinutes*60,pausedAt:null,pausedSeconds:paused*60,
            presetId:'preview',repNumber:i,repTotal:rounds,breakMinutes:preset.breakMinutes,day,
            focus,target:focus?'Just focus':plan.title};
          Object.assign(row,computeSessionEnd(row,inc(t,minutes+paused)));
          row.elapsed=Math.round(row.plannedSeconds*row.completionRatio);
          assert.equal(row.elapsed,minutes*60);
          assert.equal(localDateOf(row.endedAt,zone),date);
          run.push(row);
          if(i<endRound){
            row.skip=random('skip',i)<0.18;
            Object.assign(row,breakEndFor(row,inc(row.endedAt,1),{skip:row.skip}));
            t=inc(row.breakEndsAt,1);
          }
        }
        const finishedAt=run.at(-1).endedAt;
        if(finishedAt>cutoff) continue;
        assert.equal(runStateOf(run.at(-1),cutoff),'none');
        assert(!history.length || history.at(-1).endedAt < run[0].startedAt);
        if(countedSeconds(run,date,zone)>=spec.minimumMinutes*60) state=advanceStreak(state,date,saves);
        const bonus=bonusDays(streakOn(state,date,saves));
        const scores=scoreRun(run);
        for(const [idx,row] of run.entries()){
          row.awardedAt=finishedAt;
          row.points=withStreakBonus(scores[idx],bonus);
          assert(Number.isInteger(row.points)&&row.points>=0);
          if(row.pausedSeconds>1200){assert.equal(row.points,0);totals.overLimit++;}
          totals.early+=Number(row.status==='ended_early');
          totals.paused+=Number(row.pausedSeconds>0);
          if(row.breakEndsAt) totals[row.skip?'skipped':'breaks']++;
        }
        totals.runs++; totals.rounds+=run.length;
        if(focus) totals.focus+=run.length;
        history.push(...run);
      }
    }
    members.push({...m,history,plans,items,state,joined:instant(start+" 00:00")});
    const recent=history.filter(r=>r.day> -currentDays);
    const now=streakOn(state,today,saves);
    const total=sum(history,'points'),current=sum(recent,'points');
    const details=plans.map(p=>({...p,loggedMinutes:sum(history.filter(r=>r.target===p.title),'elapsed')/60}));
    summaries.push({id,name:m.name,days:new Set(history.map(r=>r.day)).size,rounds:history.length,
      last30:recent.length,early:history.filter(r=>r.status==='ended_early').length,
      current,previous:total-current,total,streak:now.currentDays,best:now.longestDays,
      plans:details,items,accepted:accepted.filter(pair=>pair.includes(id)).length});
  }
  for(const [period,key] of [['current','rank'],['previous','previousRank'],['total','allTimeRank']]){
    const eligible=summaries.filter(s=>period==='current'?s.last30:period==='previous'?s.rounds>s.last30:s.rounds);
    for(const s of summaries) s[key]=eligible.includes(s)?1+eligible.filter(other=>other[period]>s[period]).length:null;
  }
  assert.equal(sum(summaries,'rounds'),totals.rounds);
  assert.equal(totals.breaks+totals.skipped,totals.rounds-totals.runs);
  const report={at,today,totals,summaries};
  return {report, members, accepted, instant, cutoff, spec};
}
