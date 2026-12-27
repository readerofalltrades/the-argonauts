import assert from 'node:assert/strict';
import {fixtures, seasons} from './fixtures.mjs';

export const database = 'argonauts_demo';
export const markerKey = 'demo.argonauts.v1';
const tables = ['User','Season','EventType','Event','GeneralEventConfig','ScoreCategory',
  'EventParticipant','TimerPreset','Session','ScoreRecord','Streak','CalendarEntry',
  'Friendship','LeaderboardEntry','http_sessions'];

export async function checkTarget(db) {
  const [[row]] = await db.query('SELECT DATABASE() AS dbName');
  assert.equal(row.dbName, database, 'Refusing to use a non-demo database');
  const [applied] = await db.query('SELECT filename FROM schema_migrations ORDER BY filename');
  assert.equal(applied.length,14,'Expected migrations 001–014. Run setup on the matching checkout.');
  assert.equal(applied.at(-1).filename,'014_calendar_deadlines.sql');
}

export async function getMarker(db) {
  const [[row]] = await db.query('SELECT config_value FROM Config WHERE config_key = ?', [markerKey]);
  return row ? (typeof row.config_value === 'string' ? JSON.parse(row.config_value) : row.config_value) : null;
}

async function count(db, table) {
  const [[{n}]] = await db.query('SELECT COUNT(*) AS n FROM `'+table+'`');
  return Number(n);
}

async function insert(db, table, rows) {
  if (!rows.length) return;
  const keys=Object.keys(rows[0]);
  const fields=keys.map(k=>'`'+k+'`').join(',');
  const slots='('+keys.map(()=>'?').join(',')+')';
  for (let i=0; i<rows.length; i+=150) {
    const chunk=rows.slice(i,i+150);
    const sql='INSERT INTO `'+table+'` ('+fields+') VALUES '+chunk.map(()=>slots).join(',');
    const values=chunk.flatMap(row=>keys.map(k=>row[k]));
    assert(!values.includes(undefined), 'Missing field in '+table);
    // Driver binding is independent of the server's string escaping mode.
    await db.execute(sql,values);
  }
}

async function verify(db, sim, rows) {
  // Profile groups by the member's local start date. Check the SQL view against
  // the simulation independently of season_id, including near local midnight.
  const firstDate = new Date(Date.parse(sim.report.today+'T00:00:00Z') - 29*86400000)
    .toISOString().slice(0,10);
  const expected={User:25,Season:2,EventType:2,...Object.fromEntries(
    Object.entries(rows).map(([name,list])=>[name,list.length]))};
  expected.Event++;
  expected.GeneralEventConfig++;
  expected.v_calendar_items=expected.CalendarEntry;
  expected.v_event_invariant_violations=0;
  expected.v_session_facts=expected.Session;
  for (const [table,n] of Object.entries(expected))
    assert.equal(await count(db,table),n,'Unexpected row count in '+table);
  const [results]=await db.query(
    'SELECT user_id, COUNT(*) AS n, SUM(points) AS total, '+
    'SUM(CASE WHEN local_date BETWEEN ? AND ? THEN points ELSE 0 END) AS recent, '+
    'SUM(CASE WHEN local_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS rounds30 '+
    'FROM v_session_facts GROUP BY user_id', [firstDate,sim.report.today,firstDate,sim.report.today]);
  const byId=new Map(results.map(r=>[Number(r.user_id),r]));
  for (const s of sim.report.summaries) {
    const r=byId.get(s.id);
    assert.deepEqual([r?.n,r?.total,r?.recent,r?.rounds30].map(x=>Number(x??0)),
      [s.rounds,s.total,s.current,s.last30], 'Activity mismatch for member '+s.id);
  }
  const [ranks]=await db.query(
    'SELECT user_id, season_id, SUM(points) AS total, '+
    'RANK() OVER (PARTITION BY season_id ORDER BY SUM(points) DESC) AS place '+
    'FROM ScoreRecord WHERE counts_for_leaderboard=1 AND revoked_at IS NULL GROUP BY season_id,user_id');
  for (const r of ranks) {
    const s=sim.report.summaries.find(s=>s.id===Number(r.user_id));
    const closed=Number(r.season_id)===1;
    assert.equal(Number(r.place),closed?s.previousRank:s.rank);
    assert.equal(Number(r.total),closed?s.previous:s.current);
  }
  const [[{n}]]=await db.query(
    'SELECT COUNT(*) AS n FROM `Session` s LEFT JOIN ScoreRecord r ON s.session_id=r.session_id '+
    'LEFT JOIN EventParticipant p ON p.user_id=s.user_id AND p.event_id=s.event_id '+
    'LEFT JOIN `Session` first_rep ON first_rep.session_id=s.run_id '+
    'WHERE r.user_id IS NULL OR r.user_id<>s.user_id OR p.user_id IS NULL OR s.status=\'active\' '+
    'OR first_rep.session_id IS NULL OR first_rep.rep_number<>1 OR first_rep.user_id<>s.user_id '+
    'OR first_rep.event_id<>s.event_id OR s.ended_at>r.awarded_at');
  assert.equal(Number(n),0,'Incomplete run, membership or award');
  const [snapshot]=await db.query('SELECT user_id, final_score, final_rank FROM LeaderboardEntry WHERE season_id=1');
  assert.equal(snapshot.length,rows.LeaderboardEntry.length);
  for (const row of snapshot) {
    const s=sim.report.summaries.find(s=>s.id===Number(row.user_id));
    assert.equal(Number(row.final_rank),s.previousRank);
    assert.equal(Number(row.final_score),s.previous);
  }
  return expected;
}

// The caller supplies one dedicated connection and closes it after the operation.
// The named lock serializes concurrent starts. Only DML runs inside the transaction.
export async function load(db, {sim,users,signature,seed,commit}) {
  await checkTarget(db);
  const [[lock]]=await db.query("SELECT GET_LOCK('argonauts_demo_import', 5) AS acquired");
  assert.equal(Number(lock.acquired),1,'Another demo import is running');
  await db.beginTransaction();
  try {
    const prior=await getMarker(db);
    if (prior) {
      assert.equal(prior.signature,signature,'Different roster, accounts or date. Existing demo preserved.');
      await db.rollback();
      return {status:'already loaded',at:prior.at,inserted:0};
    }
    for (const table of tables)
      assert.equal(await count(db,table),0,'Demo database already contains '+table+'. Existing work preserved.');
    const [configs]=await db.query('SELECT config_key FROM Config');
    assert(configs.every(r=>r.config_key==='streak.min_minutes_per_day'),'Unexpected pre-existing configuration');
    await insert(db,'User',users);
    const periods=seasons(sim);
    await insert(db,'Season',periods);
    const reference=await seed(db,periods[0].start_at);
    const rows=fixtures(sim,users,reference);
    for (const [name,list] of Object.entries(rows)) await insert(db,name,list);
    const counts=await verify(db,sim,rows);
    const record={at:sim.report.at,signature,counts};
    await insert(db,'Config',[{config_key:markerKey,config_value:JSON.stringify(record)}]);
    if (commit) await db.commit();
    else await db.rollback();
    return {status:commit?'loaded':'validated and rolled back',at:record.at,counts};
  } catch (error) {
    await db.rollback();
    throw error;
  }
}
