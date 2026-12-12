// Deterministic fixture implementations. These check the requested behavior,
// independently of whether a coding agent could reproduce it from the prompt.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';

const checks={
  'subscription-planner'(){
    const filter=(rows,cancelled)=>rows.filter(row=>row.cancelled===cancelled);
    const rows=[{cancelled:0},{cancelled:1}];
    assert.deepEqual(filter(rows,1),[rows[1]]);
    return 'Cancelled filter excludes active subscriptions';
  },
  'experiment-tracker'(){
    const valid=run=>Number.isFinite(run.value)&&Object.keys(run.parameters).length>0;
    assert.ok(valid({value:0,parameters:{seed:1}}));
    assert.ok(!valid({value:Infinity,parameters:{}}));
    return 'Finite values and nonempty parameters required';
  },
  'service-sla'(){
    const db=new DatabaseSync(':memory:');
    try{
      db.exec('CREATE TABLE tickets(due INTEGER, answered INTEGER); CREATE INDEX outstanding ON tickets(due) WHERE answered IS NULL');
      const query='SELECT due FROM tickets WHERE answered IS NULL AND due<10';
      db.exec('INSERT INTO tickets VALUES(3,NULL),(4,5),(12,NULL)');
      assert.match(db.prepare('EXPLAIN QUERY PLAN '+query).get().detail,/outstanding/);
      assert.deepEqual(db.prepare(query).all().map(row=>row.due),[3]);
    }finally{db.close();}
    return 'Open overdue query uses an index in the SQLite reference';
  },
  'hackathon-judging'(){
    const visible=(role,published)=>role==='organizer'||published;
    assert.equal(visible('judge',false),false);
    assert.equal(visible('judge',true),true);
    return 'Judges see final results only after publication';
  },
  'feedback-roadmap'(){
    const byStage=(rows,stage)=>rows.filter(row=>row.stage===stage);
    assert.deepEqual(byStage([{stage:'planned'},{stage:'shipped'}],'planned'),[{stage:'planned'}]);
    return 'Stage filter isolates planned work';
  },
  'incident-status'(){
    const status=(outage,maintenance)=>outage?'outage':maintenance?'maintenance':'operational';
    assert.equal(status(true,true),'outage');
    assert.equal(status(false,true),'maintenance');
    return 'Outage overrides maintenance until resolution';
  },
  'hackathon-team'(){
    const roster=(people,team)=>people.filter(person=>person.team===team).map(person=>person.name);
    assert.deepEqual(roster([{name:'Ana',team:2},{name:'Joe',team:1}],2),['Ana']);
    return 'Roster shows only assigned participants';
  },
  'equipment-lending'(){
    const db=new DatabaseSync(':memory:');
    try{
      db.exec('CREATE TABLE loans(id INTEGER PRIMARY KEY); INSERT INTO loans VALUES(1); ALTER TABLE loans ADD COLUMN reserved INTEGER DEFAULT 0');
      assert.equal(db.prepare('SELECT reserved FROM loans WHERE id=1').get().reserved,0);
    }finally{db.close();}
    return 'SQLite reference migration preserves prior loans';
  }
};
export const referenceCheck=id=>checks[id]();
