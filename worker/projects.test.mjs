import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { handleProjects } from './projects.mjs';

test('private drafts enforce ownership, optimistic updates, retention, and deletion', async (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  for (const file of ['0001_auth.sql', '0002_projects.sql','0006_blueprints.sql','0007_studio.sql']) database.exec(readFileSync(new URL(`./migrations/${file}`, import.meta.url), 'utf8'));
  const user = database.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?, ?, ?, 1, '2026-12-09', '2026-12-09')");
  user.run('a', 'A', 'a@example.com'); user.run('b', 'B', 'b@example.com');
  const db = { prepare(sql) { return { bind(...args) { const statement = database.prepare(sql); return {
    first: async () => statement.get(...args), all: async () => ({ results: statement.all(...args) }),
  }; } }; } };
  const supported = new Set(['tracker-local']);
  const draft = { schemaVersion: 1, configuration: 'tracker-local', brief: 'Private description', tasks: [] };
  async function call(path, method = 'GET', body, owner = 'a', origin = 'https://starter.test') {
    const response = await handleProjects(new Request(`https://starter.test/api/v1/projects${path}`, {
      method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    }), db, owner, supported);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    return { status: response.status, data: await response.json() };
  }
  assert.equal((await call('', 'GET', undefined, '')).status, 401);
  assert.equal((await call('', 'POST', { title: 'Draft', draft }, 'a', 'https://elsewhere.test')).status, 403);
  assert.equal((await call('', 'POST', { title: 'Draft', draft: { ...draft, configuration: 'unsupported' } })).status, 400);
  assert.equal((await call('', 'POST', { title: 'Draft', draft, oversized: 'x'.repeat(33_000) })).status, 400);
  const blueprint={schemaVersion:1,name:'Private',slug:'private',description:'',audience:'',roles:'',
    setup:{},configuration:'tracker-local',theme:'Ocean',dark:false,agent:'Codex',
    requirements:[{text:'Add filters',area:'',check:'',priority:'required',decision:'auto',afterPrevious:false}]};
  const save=plan=>call('','POST',{title:'Plan',draft:{...draft,blueprint:plan}});
  assert.equal((await save({...blueprint,configuration:'other'})).status,400);
  assert.equal((await save({...blueprint,path:'unsafe'})).status,400);
  const saved=await save(blueprint);
  assert.equal(saved.status,201);
  assert.deepEqual((await call('/'+saved.data.id)).data.draft.blueprint,blueprint);
  assert.equal((await call('/'+saved.data.id,'GET',undefined,'b')).status,404);
  await call('/'+saved.data.id,'DELETE',{version:1});
  const created = await call('', 'POST', { title: 'Original', draft });
  assert.equal(created.status, 201);
  const id = '/' + created.data.id;
  assert.deepEqual((await call('', 'GET', undefined, 'b')).data.projects, []);
  for (const [path, method, body] of [[id, 'GET'], [id + '/versions', 'GET'], [id, 'PUT', { title: 'Blocked', draft, version: 1 }],
    [id + '/restore', 'POST', { version: 1, restoreVersion: 1 }], [id, 'DELETE']]) {
    assert.equal((await call(path, method, body, 'b')).status, 404);
  }
  const race = await Promise.all(['A', 'B'].map((title) => call(id, 'PUT', { title, draft, version: 1 })));
  assert.deepEqual(race.map(({ status }) => status).sort(), [200, 409]);
  const restored = await call(id + '/restore', 'POST', { version: 2, restoreVersion: 1 });
  assert.equal(restored.data.title, 'Original');
  assert.equal(restored.data.version, 3);
  for (let version = 3; version <= 12; version++) assert.equal((await call(id, 'PUT', { title: 'Revision', draft, version })).status, 200);
  assert.deepEqual((await call(id + '/versions')).data.versions.map(({ version }) => version), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  assert.equal((await call(id, 'DELETE')).status, 200);
  assert.equal(database.prepare('SELECT COUNT(*) AS total FROM project_versions').get().total, 0);
  for (let i = 0; i < 25; i++) assert.equal((await call('', 'POST', { title: 'Draft', draft })).status, 201);
  assert.equal((await call('', 'POST', { title: 'Limit', draft })).status, 409);
});


import {repositories} from './repositories.mjs';
test('repository review pins public commits, protects review decisions and counts requests',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 for(const file of ['0001_auth.sql','0009_repositories.sql','0010_repository_updates.sql'])db.exec(readFileSync(new URL('./migrations/'+file,import.meta.url),'utf8'));
 for(const id of ['a','b'])db.prepare('INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,1,1,1)').run(id,id,id);
 const env={DB:{prepare(sql){return {bind(...args){const stmt=db.prepare(sql);return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})}}}}},COMMUNITY_REVIEWER_IDS:'b'};
 const sha='a'.repeat(40),repository='https://github.com/team/project';
 const data={title:'Portfolio',domain:'Education',description:'Example',stack:'Node',license:'MIT',features:'Tasks',install:'npm ci',check:'npm test',handoff:'See guide',screenshot:'demo.png'};
 let archived=false;
 const updateSha='f'.repeat(40);
 const get=async path=>path.includes('actions/runs/')?{head_sha:path.endsWith('2')?sha:path.endsWith('3')?updateSha:'wrong',conclusion:'success'}:
 path.includes('/git/trees/')?{tree:['README.md','LICENSE','AGENTS.md','demo.png'].map(path=>({path,type:'blob'}))}:
 path.includes('/contents/')?{encoding:'base64',content:btoa(JSON.stringify(data))}:{private:false,archived,license:{spdx_id:'MIT'}};
 async function call(view,id,body,status=200,entry=''){
  const r=await repositories(new Request('https://starter.test/api/v1/community/repositories?view='+view+'&id='+entry,{
   method:body?'POST':'GET',headers:{origin:'https://starter.test','content-type':'application/json'},body:JSON.stringify(body)
  }),env,id?{id}:null,get);
  const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return result;
 }
 const form={repository,sha,rights:true};
 await call('submit','a',{...form,repository:'https://example.org/a/b'},400);
 const {id}=await call('submit','a',form,201);
 await call('submit','a',form,409);
 await call('queue','a',undefined,403);
 assert.equal((await call('public')).entries.length,0);
 await call('decision','b',{revision:1,note:'Add tests',action:'changes_requested'},200,id);
 await call('submit','a',{...form,revision:2},201,id);
 const approve={action:'published',verified:true,note:'Checked',revision:3,run:'2'};
 await call('decision','a',approve,403,id);
 await call('decision','b',{...approve,run:'1'},422,id);
 archived=true;
 await call('decision','b',approve,422,id);
 archived=false;
 await call('decision','b',approve,200,id);
 await call('decision','b',approve,409,id);
 assert.equal((await call('download',null,{},200,id)).url,repository+'/archive/'+sha+'.zip');
 const row=(await call('public')).entries[0];
 assert.equal(row.requests,1);assert.equal(row.note,undefined);assert.equal(row.owner,undefined);
 const update={...form,sha:updateSha,revision:4};
 await call('submit','b',update,403,id);
 await call('submit','b',update,409);
 await call('submit','a',{...form,revision:4},409,id);
 data.title='Portfolio update';
 await call('submit','a',update,201,id);
 await call('submit','a',update,409,id);
 const pending=(await call('queue','b')).entries[0];
 assert.equal(pending.liveSha,sha);
 assert.equal(pending.sha,updateSha);
 assert.equal(pending.status,'pending');
 assert.equal((await call('mine','a')).entries[0].data.title,data.title);
 assert.equal(JSON.stringify(await call('public')).includes(updateSha),false);
 assert.equal((await call('public')).entries[0].data.title,'Portfolio');
 assert.equal((await call('download',null,{},200,id)).url,repository+'/archive/'+sha+'.zip');
 const accept={...approve,revision:5,run:'3',updateSha};
 await call('decision','b',{...accept,run:'2'},422,id);
 await call('decision','b',accept,200,id);
 const released=(await call('public')).entries[0];
 assert.equal(released.data.title,data.title);
 assert.equal(released.id,id);
 assert.equal(released.requests,2);
 assert.equal((await call('download',null,{},200,id)).url,repository+'/archive/'+updateSha+'.zip');
 await call('submit','a',{...form,revision:6},201,id);
 await call('decision','a',{revision:7,updateSha:sha,note:'Needs work',action:'withdrawn'},200,id);
 assert.equal((await call('public')).entries[0].sha,updateSha);
 await call('decision','b',{revision:8,note:'Suspended',action:'suspended'},200,id);
 await call('download',null,{},404,id);
 assert.equal(db.prepare('SELECT count(*) AS n FROM repo_events').get().n,9);
});
