// Offline transaction tests. SQLite checks inserts, relationships and queries.
// MySQL-specific seed, views, triggers and locking still need the "check" command.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {simulate} from './simulation.mjs';
import {identities,fixtures} from './fixtures.mjs';
import {load,database,getMarker} from './import.mjs';

const dir=new URL('../db/migrations/',import.meta.url);
const migrations=readdirSync(dir).filter(x=>x.endsWith('.sql')).sort();
const sql=migrations.map(name=>readFileSync(new URL(name,dir),'utf8')).join('\n');
const store=new DatabaseSync(':memory:');
store.exec("PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON");
store.function('UTC_TIMESTAMP',()=>new Date().toISOString());
store.function('GET_LOCK',(name,timeout)=>1);
let target=database;
store.function('DATABASE',()=>target);

// Adapt the base tables to SQLite while keeping foreign keys and checks.
for (const [_,ddl] of sql.matchAll(/(CREATE TABLE [\s\S]+?\n\)) ENGINE=InnoDB/g)) {
  const query=ddl.replaceAll('CHAR_LENGTH','LENGTH').replace(/--.*$/gm,'')
    .replace(/(?:BIGINT|INT) UNSIGNED\s+NOT NULL AUTO_INCREMENT/g,'INTEGER NOT NULL')
    .replace(/UNIQUE KEY `[^\x60]+`/g,'UNIQUE')
    .replace(/ ON UPDATE CURRENT_TIMESTAMP/g,'')
    .replace(/CHARACTER SET utf8mb4 COLLATE utf8mb4_bin/g,'')
    .replace(/,\s*KEY `idx_http_sessions_expires` [^\n]+/,'')
    .replace(/UNIQUE \(\(LEAST[^\n]+/,'')
    .replaceAll("'OBJECT'","'object'").replaceAll('IF(','IIF(');
  store.exec(query);
}
store.exec(`
  CREATE UNIQUE INDEX friend_pair ON Friendship(MIN(requester_id,receiver_id),MAX(requester_id,receiver_id));
  ALTER TABLE User ADD COLUMN time_zone TEXT;
  ALTER TABLE Event ADD COLUMN goal_minutes INTEGER;
  ALTER TABLE Streak RENAME COLUMN overtime_save_used_at TO overtime_save_date;
  ALTER TABLE TimerPreset ADD COLUMN event_id INTEGER REFERENCES Event(event_id);
  ALTER TABLE TimerPreset ADD COLUMN reps INTEGER CHECK(reps BETWEEN 1 AND 10);
  ALTER TABLE Session ADD COLUMN preset_id INTEGER REFERENCES TimerPreset(preset_id);
  ALTER TABLE Session ADD COLUMN rep_total INTEGER;
  ALTER TABLE Session ADD COLUMN rep_number INTEGER CHECK(rep_number BETWEEN 1 AND rep_total);
  ALTER TABLE Session ADD COLUMN run_id INTEGER;
  ALTER TABLE Session ADD COLUMN paused_seconds INTEGER;
  ALTER TABLE Session ADD COLUMN break_ends_at DATETIME CHECK(break_ends_at>=ended_at);
  CREATE TABLE schema_migrations(filename TEXT);
  CREATE VIEW v_session_facts AS SELECT s.user_id,r.points,r.season_id,DATE(s.started_at,'+6 hours') AS local_date FROM Session s
    LEFT JOIN ScoreRecord r ON s.session_id=r.session_id;
`);
const calendarSql=readFileSync(new URL('014_calendar_deadlines.sql',dir),'utf8');
store.exec(calendarSql.replaceAll('CREATE OR REPLACE','CREATE').replaceAll('AS UNSIGNED','AS INTEGER')
  .replace(/(ce|e)\.start_at - INTERVAL ce\.reminder_offset_min MINUTE/g,
    "datetime($1.start_at, '-' || ce.reminder_offset_min || ' minutes')"));
const invariant=sql.slice(sql.lastIndexOf('CREATE OR REPLACE VIEW `v_event_invariant_violations`')).split(';')[0];
store.exec(invariant.replace('OR REPLACE ',''));
for (const file of migrations) store.prepare('INSERT INTO schema_migrations VALUES (?)').run(file);
const bind=args=>args.map(v=>v instanceof Date ? v.toISOString() : v);
const db={
  query:(q,args=[])=>[store.prepare(q).all(...bind(args))],
  execute:(q,args)=>store.prepare(q).run(...bind(args)),
  beginTransaction:()=>store.exec('BEGIN'),
  commit:()=>store.exec('COMMIT'),
  rollback:()=>store.exec('ROLLBACK'),
};
const refs={pomodoro:11,general:3,personal:4,duration:{short:{minutes:25,points:20},medium:{minutes:50,points:50}}};
function seed() {
  store.exec(`
    INSERT INTO EventType(event_type_id,name) VALUES (3,'general'),(4,'personal');
    INSERT INTO Event(event_id,creator_user_id,event_type_id,title,status,start_at)
      VALUES (11,23,3,'Pomodoro','active','2026-01-01');
    INSERT INTO GeneralEventConfig(event_id,scoring_conf) VALUES (11,'{}');
  `);
  return refs;
}
const sim=simulate();
const account={google_sub:'fictional-identity',email:'test@example.invalid',role:'admin',display_name:'Test'};
const users=identities(sim,new Map([[23,account]]));
assert.equal(users.find(u=>u.user_id===23).role,'admin');
assert.equal(identities(sim,new Map()).filter(u=>u.role==='admin').length,1);
assert.throws(()=>identities(sim,new Map([[23,account],[24,account]])));
assert.throws(()=>identities(sim,new Map([[1,account]])));
const data=fixtures(sim,users,refs);
assert.equal(data.Session.length,2006);
assert.equal(data.ScoreRecord.length,2006);
assert.equal(data.Friendship.length,61);
assert.equal(data.CalendarEntry.length,54);
assert.equal(data.LeaderboardEntry.length,22);
assert.equal(data.ScoreRecord.filter(r=>r.user_id===23 && r.season_id===2).length,48);
assert.equal(data.Session.filter(s=>s.user_id===23).length,138);
assert.equal(data.Session.filter(s=>s.paused_seconds>1200).length,1);
for (const s of data.Session) {
  const p=data.TimerPreset[s.preset_id-1];
  assert.equal(p.user_id,s.user_id);
  assert.equal(p.event_id??refs.pomodoro,s.event_id);
  assert.equal(s.run_id+s.rep_number-1,s.session_id);
  if (s.break_ends_at) assert(s.break_ends_at<=data.Session[s.session_id].started_at);
  if (s.paused_seconds>1200) assert.equal(data.ScoreRecord[s.session_id-1].points,0);
}
const input={sim,users,seed,commit:true,signature:'test-v1'};
target='argonauts';
await assert.rejects(load(db,input),/non-demo/);
target=database;
store.exec("INSERT INTO http_sessions VALUES('session',42,'{}')");
await assert.rejects(load(db,input),/already contains/);
store.exec("DELETE FROM http_sessions");
const broken={...db,execute(q,args){
  if (q.startsWith('INSERT INTO `ScoreRecord`')) throw new Error('simulated write failure');
  db.execute(q,args);
}};
await assert.rejects(load(broken,input),/simulated write failure/);
assert.equal(store.prepare('SELECT COUNT(*) AS n FROM Session').get().n,0);
assert.equal(await getMarker(db),null);
const check=await load(db,{...input,commit:false});
assert.equal(await getMarker(db),null);
assert.equal(store.prepare('SELECT COUNT(*) AS n FROM User').get().n,0);
const first=await load(db,input);
assert.deepEqual(check.counts,first.counts);
assert.equal((await load(db,input)).inserted,0);
await assert.rejects(load(db,{...input,signature:'other'}),/Different roster/);
assert.equal(store.prepare('SELECT COUNT(*) AS n FROM Session').get().n,2006);
assert.deepEqual(store.prepare('PRAGMA foreign_key_check').all(),[]);
for (const date of ['2027-01-01T00:00:00+06:00','2028-02-29T21:00:00+06:00']) {
  const other=simulate(date);
  const next=fixtures(other,identities(other,new Map()),refs);
  assert.equal(next.Session.length,other.report.totals.rounds);
  assert(next.ScoreRecord.every(r=>r.awarded_at<=other.cutoff));
}
// Exercise the adapted calendar views without changing the baseline fixture.
store.exec(`
  BEGIN;
  INSERT INTO Event(event_id,creator_user_id,event_type_id,title,status,start_at,end_at)
    VALUES (9001,23,4,'Plan','active','2026-11-01 10:00:00','2026-12-27 00:00:00'),
           (9002,23,3,'Group','active','2026-12-26 14:00:00','2026-12-28 10:00:00');
  INSERT INTO EventParticipant(event_id,user_id) VALUES (9001,23),(9001,24),(9002,24);
  INSERT INTO CalendarEntry(user_id,event_id,reminder_offset_min)
    VALUES (23,9001,15),(24,9002,0);
`);
const preview=store.prepare('SELECT kind,start_at,end_at,reminder_at FROM v_calendar_items WHERE event_id=? AND user_id=?');
const plan=preview.get(9001,23);
assert.equal(plan.kind,'deadline');
assert.equal(plan.start_at,plan.end_at);
assert.equal(plan.reminder_at,'2026-12-26 23:45:00');
assert.equal(store.prepare('SELECT count(*) AS n FROM v_calendar_events WHERE event_id=9001 AND user_id=24').get().n,0);
assert.equal(preview.get(9002,23),undefined);
assert.equal(preview.get(9002,24).reminder_at,'2026-12-26 14:00:00');
assert.throws(()=>store.exec('INSERT INTO CalendarEntry(user_id,event_id) VALUES (24,9002)'),/UNIQUE/);
store.exec("UPDATE EventParticipant SET participation_status='left' WHERE event_id=9002");
assert.equal(preview.get(9002,24),undefined);
store.exec("UPDATE EventParticipant SET participation_status='joined' WHERE event_id=9002");
assert.equal(preview.get(9002,24).kind,'event');
store.exec("UPDATE Event SET status='closed', archived_at='2026-12-29' WHERE event_id=9002");
assert.equal(preview.get(9002,24),undefined);
store.exec('ROLLBACK');
store.close();
console.log('Offline checks passed for the baseline, rollback, repeat import and conflict guards.',first.counts);
