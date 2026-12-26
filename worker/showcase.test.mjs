import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {discussion} from './discussion.mjs';
import {showcase} from './showcase.mjs';

test('review snapshots, isolated saves, public feed and moderation',async t=>{
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 const dir=new URL('./migrations/',import.meta.url);
 for(const f of readdirSync(dir).filter(f=>f.endsWith('.sql')).sort())sql.exec(readFileSync(new URL(f,dir),'utf8'));
 for(const u of ['author','member','admin'])sql.prepare("INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,1,0,0)").run(u,u,u+'@example.org');
 const DB={prepare(s){const st=sql.prepare(s);return {bind(...args){return {first:()=>st.get(...args),run:()=>st.run(...args),all:()=>({results:st.all(...args)})}}}},batch:parts=>parts.map(q=>q.all())};
 const origin='https://starter.test';
 async function call(actor,action,body={},status=200,from=origin){
  const get=action.startsWith('?');
  const r=await showcase(new Request(origin+'/api/v1/community/posts'+(get?action:''),{method:get?'GET':'POST',headers:{Origin:from,'Content-Type':'application/json'},body:get?undefined:JSON.stringify({action,...body})}),
   {DB,COMMUNITY_REVIEWER_IDS:'admin,author'},actor?{id:actor,emailVerified:true}:null,false);
  const value=await r.json();assert.equal(r.status,status,JSON.stringify(value));return value;
 }
 const data={title:'Demo',name:'Author',tagline:'A useful tool',problem:'Scheduling',description:'Book rooms',features:'Meetings',stage:'Beta',domain:'Work',stack:['Go'],demo:'https://example.org/',source:''};
 const submit={data,rights:true};
 await call('','submit',submit,401);
 await call('author','submit',submit,403,'https://other.test');
 await call('author','submit',{...submit,cover:'junk'},400);
 await call('author','submit',{...submit,data:{...data,demo:'javascript:alert(1)'}},400);
 const draft=await call('author','draft',{data});
 await call('member','submit',{...draft,...submit},403);
 const row=await call('author','submit',{...draft,...submit});
 await call('author','submit',{...draft,...submit},409);
 assert.equal((await call('','?')).rows.length,0);
 await call('author','approve',{...row,note:'mine'},403);
 await call('admin','approve',{...row,note:'ok'});
 for(const action of ['save','star','follow'])for(let i=0;i<2;i++)await call('member',action,{id:row.id,active:true});
 assert.equal((await call('member','?feed=following')).rows[0].stars,1);
 assert.equal((await call('author','?feed=saved')).rows.length,0);
 assert.equal((await call('member','?feed=saved')).rows.length,1);
 async function talk(who,data,query='target='+row.id,status=200){
  const r=await discussion(new Request(origin+'/api/v1/discussions?'+query,{method:data?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),
   {DB,SHOWCASE_ENABLED:'true',COMMUNITY_REVIEWER_IDS:'admin'},who?{id:who,emailVerified:true}:null,false,new Set());
  const payload=await r.json();assert.equal(r.status,status,JSON.stringify(payload));return payload;
 }
 const support={configuration:'local',platform:'Linux',runtime:'Go',category:'Setup',expected:'Start',actual:'Failed',steps:'Run',files:'main.go',report:''};
 const {thread}=await talk('member',{action:'create',body:'Help',support});
 const author=(await talk('author')).me;
 await talk('author',{action:'create',parent:thread,body:'Try the README setup'});
 const replies=()=>talk('member',null,'target='+row.id+'&thread='+thread);
 const reply=(await replies()).items[0];
 const ref={id:reply.id,updated:reply.updated};
 await talk('member',{action:'edit',...ref,body:'changed'},undefined,403);
 await talk('member',{action:'accept',...ref,enabled:true});
 assert.equal((await replies()).root.accepted,reply.id);
 await talk('admin',{action:'verify',...ref,enabled:true});
 assert.equal((await replies()).root.official,1);
 const library=()=>talk(null,null,'solutions=1&verified=1&q=readme');
 assert.equal((await library()).items[0].answer,reply.body);
 assert.equal((await library()).items[0].author,undefined);
 await talk('member',{action:'filter',mode:'mute',peer:author},'inbox=1');
 assert.equal((await talk('member',null,'solutions=1')).items.length,0);
 await talk('member',{action:'filter',mode:'clear',peer:author},'inbox=1');
 await talk('member',{action:'vote',...ref,enabled:true});
 assert.equal((await replies()).items[0].votes,1);
 assert.ok((await talk('member',null,'inbox=1')).events.some(e=>e.kind==='reply'));
 await talk('member',{action:'read'},'inbox=1');
 assert.ok((await talk('member',null,'inbox=1')).events.every(e=>e.seen));
 await talk('member',{action:'report',...ref,body:'review'});
 await talk('member',null,'reports=1',403);
 await talk('admin',{action:'hide',...ref});
 assert.equal((await replies()).items.length,0);
 assert.equal((await replies()).root.accepted,null);
 assert.equal((await library()).items.length,0);
 await talk('member',{action:'filter',mode:'block',peer:author},'inbox=1');
 await talk('author',{action:'create',parent:thread,body:'blocked'},undefined,403);
 await talk('member',{action:'filter',mode:'clear',peer:author},'inbox=1');
 const next=await call('author','submit',{...row,...submit,data:{...data,title:'Private revision'}});
 assert.equal((await call('','?feed=trending')).rows[0].data.title,'Demo');
 await call('admin','changes',{...next,note:'fix'});
 await call('member','report',{id:row.id,note:'broken link'});
 await call('member','?feed=flags',{},403);
 assert.equal((await call('admin','?feed=flags')).rows.length,1);
 await call('admin','suspend',{...next,note:'hold'});
 assert.equal((await call('member','?feed=saved')).rows.length,0);
 await call('admin','restore',{...next,note:'resolved'});
 await call('admin','resolve',{id:row.id});
 await call('author','unpublish',next);
 await call('author','delete',next);
 assert.equal(sql.prepare('SELECT count(*) n FROM discussions').get().n,0);
 assert.equal(sql.prepare('SELECT count(*) n FROM studio_versions').get().n,0);
});
