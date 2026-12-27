// Run from the project root. No command opens a writable connection to the regular app database.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {identities} from './fixtures.mjs';
import {checkTarget, database, getMarker, load} from './import.mjs';

const [command,...args]=process.argv.slice(2);
const usage='node dummy-data/demo.mjs setup | accounts | check | load | status | serve';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const options={kishan:{type:'string'},sudip:{type:'string'},nabil:{type:'string'},
  synthetic:{type:'boolean'},at:{type:'string'}};

async function main() {
  if (!command || command==='--help') {
    console.log(usage+'\nFor check/load use --kishan=ID, --sudip=ID, --nabil=ID or --synthetic.');
    return;
  }
  assert(['setup','accounts','check','load','status','serve'].includes(command),usage);
  const importing=['check','load'].includes(command);
  const {values}=parseArgs({args,options:importing?options:{},strict:true});
  process.loadEnvFile(new URL('../.env',import.meta.url));
  const env=process.env;
  assert(env.NODE_ENV!=='production','Local development only');
  assert(env.DB_USER && env.DB_PASSWORD && env.DB_USER!=='root','Use the normal non-root app credentials');
  const common={host:'127.0.0.1',user:env.DB_USER,password:env.DB_PASSWORD,timezone:'Z',charset:'utf8mb4'};
  const original={...common,port:Number(env.DB_PORT??3306),database:env.DB_NAME};
  const target={...common,port:3307,database};
  function useDemo() {
    Object.assign(env,{DB_NAME:database,DB_HOST:target.host,DB_PORT:String(target.port)});
  }
  if (command==='setup') {
    useDemo();
    await import('../db/run-migrations.js');
    return;
  }
  const {default:mysql}=await import('mysql2/promise');
  async function source(fn) {
    assert(['localhost','127.0.0.1'].includes(env.DB_HOST) && original.port!==3307 &&
      original.database && original.database!==database,'Expected a separate local source in .env');
    const db=await mysql.createConnection(original);
    try {
      await db.query('START TRANSACTION READ ONLY');
      return await fn(db);
    } finally {await db.end();}
  }
  if (command==='accounts') {
    const rows=await source(async db=>(await db.query(
      'SELECT CAST(user_id AS CHAR) AS id,display_name,role FROM `User` ORDER BY user_id'))[0]);
    console.table(rows);
    return;
  }
  const db=await mysql.createConnection({...target,multipleStatements:true});
  try {
    await checkTarget(db);
    const prior=await getMarker(db);
    if (command==='status') {
      console.log(prior ? {importedAt:prior.at,originalCounts:prior.counts} : 'Migrated, no demo import recorded.');
      return;
    }
    if (command==='serve') {
      assert(prior,'Load the demo first');
      useDemo();
      await import('../server/src/server.js');
      return;
    }
    const {simulate,spec}=await import('./simulation.mjs');
    const selected=Object.keys(spec.teamSlots).filter(k=>values[k]!==undefined);
    assert(values.synthetic ? !selected.length : selected.length>0,
      'Choose team IDs or --synthetic, exclusively. See README.md.');
    const mapped=new Map();
    if (selected.length) await source(async src=>{
      for (const key of selected) {
        const id=values[key];
        assert(/^[1-9]\d{0,19}$/.test(id),'Use a positive local user ID');
        const [[account]]=await src.execute(
          'SELECT google_sub,email,display_name,role FROM `User` WHERE user_id=CAST(? AS UNSIGNED) AND CAST(user_id AS CHAR)=?',
          [id,id]);
        assert(account && !account.google_sub.startsWith('demo:'),'Missing real local identity for '+key);
        mapped.set(spec.teamSlots[key],account);
      }
    });
    const at=values.at ?? prior?.at ?? new Date().toISOString();
    assert(Date.parse(at)<=Date.now(),'Use a present or past reference instant');
    const sim=simulate(at);
    const users=identities(sim,mapped);
    const seedSQL=read('../db/seed.sql').replace(/\r\n/g,'\n');
    const signature=createHash('sha256').update(JSON.stringify({
      version:1,at,spec,accounts:users.map(u=>[u.user_id,u.google_sub,u.role]),seedSQL,
    })).digest('hex');
    async function seed(conn,start) {
      // Only the reviewed reference inserts and session-local variables may run here.
      // A configuration description contains a semicolon. Ignore SQL strings during this check.
      const statements=seedSQL.replace(/^\s*--.*$/gm,'').replace(/'(?:''|[^'])*'/g,"''")
        .split(';').map(s=>s.trim()).filter(Boolean);
      assert(statements.length && statements.every(q=>/^(INSERT\s|SET @)/i.test(q)),
        'Unexpected seed statements. Review db/seed.sql before proceeding.');
      await conn.query(seedSQL);
      const [types]=await conn.query('SELECT name,event_type_id FROM EventType');
      const [config]=await conn.query('SELECT config_key,config_value FROM Config');
      const cfg=Object.fromEntries(config.map(row=>[row.config_key,row.config_value]));
      const pomodoro=Number(cfg['pomodoro.event_id']);
      assert(Number.isSafeInteger(pomodoro) && pomodoro>0,'Missing Pomodoro');
      assert.equal(Number(cfg['streak.min_minutes_per_day']),spec.minimumMinutes);
      assert.equal(Number(cfg['streak.overtime_saves_per_week']),spec.weeklySaves);
      const [changed]=await conn.execute('UPDATE `Event` SET start_at=?,created_at=? WHERE event_id=?',[start,start,pomodoro]);
      assert.equal(changed.affectedRows,1);
      return {pomodoro,duration:cfg['scoring.categories'].duration,
        ...Object.fromEntries(types.map(t=>[t.name,Number(t.event_type_id)]))};
    }
    const result=await load(db,{sim,users,signature,seed,commit:command==='load'});
    console.log(result);
    console.log('Mapped team slots:',selected.join(', ')||'none (synthetic only)');
    console.log('General event organizer:',users.find(u=>u.role==='admin').display_name);
  } finally {await db.end();}
}
main().catch(error=>{
  // Avoid printing driver query text, which may include local identity data.
  console.error(error.code && error.code!=='ERR_ASSERTION' ? 'Demo command failed: '+error.code : error.message);
  process.exitCode=1;
});
