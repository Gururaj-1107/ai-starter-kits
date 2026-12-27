import {z} from 'zod';
import {json,readInput} from './projects.mjs';
import {technologies} from '../community/stack.mjs';

const error=(message,status=400)=>json({error:message},status);
const stale=()=>error('This post changed. Refresh before trying again.',409);
const text=n=>z.string().trim().max(n);
const link=text(500).refine(value=>{
 if(!value)return true;
 try{
  const u=new URL(value);
  return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&!/(\.local|\.localhost|\.\d+)$/i.test(u.hostname);
 }catch{return false}
});
function validCover(s){
 if(!s)return true;
 try{
  const b=atob(s),word=i=>b.charCodeAt(i)+256*b.charCodeAt(i+1);
  return b.length<=98304 && b.startsWith('RIFF') && b.slice(8,16)==='WEBPVP8 ' &&
   word(4)+65536*word(6)===b.length-8 && Math.ceil((word(16)+65536*word(18))/2)*2===b.length-20 &&
   b.slice(23,26)==='\x9d\x01\x2a' && word(26)===800 && word(28)===450;
 }catch{return false}
}
const details=z.strictObject({
 limitations:text(400).optional(),difficulty:z.enum(['Basic','Intermediate','Advanced']).optional(),release:text(500).optional(),compatibility:text(300).optional(),name:text(50),title:text(90).min(1),tagline:text(140),description:text(2000),problem:text(600),
 domain:text(50),stage:z.enum(['Prototype','Beta','Released']),features:text(1000),
 stack:z.array(z.enum(technologies)).max(12),demo:link,source:text(180).refine(v=>!v||!v.split('/').some(t=>t==='.'||t==='..')).regex(/^(?:https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?)?$/)
});
const input=z.strictObject({
 action:z.enum(['verifyWorkflow','draft','submit','approve','reject','changes','suspend','restore','unpublish','withdraw','delete','star','save','follow','report','resolve']),
 id:text(90).optional(),version:z.number().int().positive().optional(),data:details.optional(),
 cover:z.string().max(131072).refine(validCover).optional(),rights:z.boolean().optional(),
 outcome:z.enum(['passed','failed']).optional(),collection:text(40).optional(),active:z.boolean().optional(),note:text(500).optional()
});
const visible=`(f.kind='showcase' OR (f.kind='archive' AND ?=1 AND (?=0 OR NOT EXISTS (
 SELECT 1 FROM repo_entries r WHERE r.status='published' AND
 lower('https://github.com/'||r.repo)=lower(rtrim(json_extract(f.data,'$.source'),'/'))
))) OR (f.kind='repository' AND ?=1))`;
export async function showcase(request,env,user,demo){
 const url=new URL(request.url), params=url.searchParams,actor=user?.id||'';
 const reviewer=!!actor&&(env.COMMUNITY_REVIEWER_IDS||'').split(',').map(x=>x.trim()).includes(actor);
 const db=(sql,...values)=>env.DB.prepare(sql).bind(...values);
 const flags=[Number(env.COMMUNITY_ENABLED==='true'&&!!env.COMMUNITY_FILES),Number(env.REPOSITORIES_ENABLED==='true'),Number(env.REPOSITORIES_ENABLED==='true')];
 const signed=!!actor,canPost=signed&&(demo||user.emailVerified===true);
 if(request.method==='GET'){
  const view=params.get('feed')||'discover', id=params.get('post')||'',person=params.get('profile')||'';
  if(['mine','saved','following','queue','flags'].includes(view)&&!signed)return error('Sign in first.',401);
  if(['queue','flags'].includes(view)&&!reviewer)return error('Reviewer access required.',403);
  if(view==='mine'||view==='queue'){
   const where=view==='mine'?'p.owner=?':"(p.state='pending' OR p.live IS NOT NULL OR p.suspended=1)";
   const page=Math.max(0,Math.min(10000,parseInt(params.get('page'))||0));
   const {results}=await db(`SELECT p.id,p.version,p.state,p.live,p.note,p.suspended,p.owner=? AS mine,
    v.data,v.cover,(SELECT data FROM studio_versions WHERE post=p.id AND version=p.live) AS prior FROM studio_posts p JOIN studio_versions v ON v.post=p.id AND v.version=p.version
    WHERE ${where} ORDER BY (p.state='pending') DESC,p.updated DESC,p.id LIMIT 7 OFFSET ?`,actor,...(view==='mine'?[actor]:[]),page*6).all();
   const stats=view==='mine'?await db(`SELECT p.handle,
    (SELECT count(*) FROM studio_activity WHERE target=p.handle AND kind='follow') followers,
    (SELECT count(*) FROM studio_feed WHERE owner=p.owner) published,
    (SELECT count(*) FROM studio_activity a JOIN studio_feed f ON f.id=a.target WHERE a.kind='star' AND f.owner=p.owner) stars,
    (SELECT count(*) FROM discussions d JOIN studio_feed f ON f.id=d.target WHERE f.owner=p.owner AND d.support IS NOT NULL AND d.hidden=0 AND d.accepted IS NULL) questions
    FROM studio_people p WHERE p.owner=?`,actor).first():null;
   return json({stats,reviewer,canPost,more:results.length>6,rows:results.slice(0,6).map(r=>({...r,data:JSON.parse(r.data)}))});
  }
  if(view==='flags'){
   const {results}=await db('SELECT target AS id,reason,stamp FROM studio_flags ORDER BY stamp LIMIT 50').all();
   return json({reviewer,rows:results});
  }
  if(view==='cover'){
   const row=await db('SELECT cover FROM studio_versions v JOIN studio_posts p ON p.id=v.post AND p.live=v.version WHERE p.id=? AND p.suspended=0',id).first();
   return row?.cover?new Response(Uint8Array.from(atob(row.cover),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store'}}):error('Unavailable',404);
  }
  const page=Math.max(0,Math.min(10000,parseInt(params.get('page'))||0));
  const filter=[visible],values=[...flags];
  if(id){filter.push('f.id=?');values.push(id)}
  if(person){filter.push('p.handle=?');values.push(person)}
  if(view==='saved'){
   filter.push('saved=1');
   if(params.has('collection')){filter.push('collection=?');values.push(params.get('collection'))}
  }
  if(view==='following')filter.push('following=1');
  if(params.get('kind')==='starter')filter.push("f.kind!='showcase'");
  if(params.get('kind')==='showcase')filter.push("f.kind='showcase'");
  for(const [key,field] of [['q',"json_extract(f.data,'$.title')||' '||json_extract(f.data,'$.description')||' '||json_extract(f.data,'$.domain')"],['tech',"json_extract(f.data,'$.stack')"]]){
   const value=params.get(key)?.trim().slice(0,80);
   if(value){filter.push('instr(lower('+field+'),lower(?))>0');values.push(value)}
  }
  const order=view==='trending'?'trend DESC,':view==='discover'?'stars DESC,':'';
  const {results}=await db(`SELECT f.id,f.kind,f.data,f.image,f.revision,f.stamp,p.handle,f.owner=? AS mine,
   (SELECT count(*) FROM studio_activity WHERE target=f.id AND kind='star') AS stars,
   (SELECT count(*) FROM studio_activity WHERE target=p.handle AND kind='follow') AS followers,
   (SELECT count(DISTINCT actor) FROM studio_activity WHERE target=f.id AND stamp>=? AND kind IN ('star','save')) AS trend,
   EXISTS(SELECT 1 FROM studio_activity WHERE actor=? AND target=f.id AND kind='star') AS starred,
   EXISTS(SELECT 1 FROM studio_activity WHERE actor=? AND target=f.id AND kind='save') AS saved,
   (SELECT collection FROM studio_activity WHERE actor=? AND target=f.id AND kind='save') AS collection,
   EXISTS(SELECT 1 FROM studio_activity WHERE actor=? AND target=p.handle AND kind='follow') AS following
   FROM studio_feed f JOIN studio_people p ON p.owner=f.owner WHERE ${filter.join(' AND ')}
   ORDER BY ${order}f.stamp DESC,f.id LIMIT 13 OFFSET ?`,actor,Date.now()-604800000,actor,actor,actor,actor,...values,page*12).all();
  const collections=view==='saved'?(await db("SELECT DISTINCT collection FROM studio_activity WHERE actor=? AND kind='save' AND collection<>'' ORDER BY collection",actor).all()).results.map(r=>r.collection):[];
  const approvals=id&&results[0]?.kind==='showcase'?(await db("SELECT version,stamp FROM studio_history WHERE post=? AND decision='approve' AND version<=? ORDER BY stamp DESC LIMIT 12",id,results[0].revision).all()).results:[];
  const evidence=id&&results[0]?.kind==='showcase'?await db("SELECT environment,outcome,stamp FROM studio_checks WHERE post=? AND revision=?",id,results[0].revision).first():null;
  const unresolved=id&&results.length?(await db("SELECT COUNT(*) AS n FROM discussions WHERE target=? AND support IS NOT NULL AND hidden=0 AND accepted IS NULL",id).first()).n:0;
  return json({collections,approvals,evidence,unresolved,reviewer,canPost,more:results.length>12,rows:results.slice(0,12).map(({trend,...r})=>({...r,data:JSON.parse(r.data)}))});
 }
 if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return error('Invalid request.',403);
 if(!signed)return error('Sign in first.',401);
 const body=await readInput(request,input,148000);
 if(!body)return error('Check your fields, image format and public HTTPS links.');
 const {action,id,version,data,active,note=''}=body,now=Date.now();
 const limit=await db(`INSERT INTO studio_limits VALUES(?,?,1) ON CONFLICT(actor) DO UPDATE SET
  writes=CASE WHEN minute=excluded.minute THEN writes+1 ELSE 1 END, minute=excluded.minute RETURNING writes`,actor,Math.floor(now/60000)).first();
 if(limit.writes>45)return error('Please wait a minute before trying again.',429);
 if(action==='resolve'&&id&&reviewer){
  if(await db('SELECT 1 FROM studio_feed WHERE id=? AND owner=?',id,actor).first())return error('A different reviewer must resolve reports.',403);
  await db('DELETE FROM studio_flags WHERE target=?',id).run();return json({ok:true});
 }
 if(['save','star','follow','report'].includes(action)&&id){
  const post=await db('SELECT f.owner,p.handle FROM studio_feed f JOIN studio_people p ON p.owner=f.owner WHERE f.id=? AND '+visible,id,...flags).first();
  if(!post)return error('Post unavailable.',404);
  if(action==='report'){
   if(actor===post.owner)return error('Report a different project.');
   if(!note)return error('Give a reason.');
   await db('INSERT OR REPLACE INTO studio_flags VALUES(?,?,?,?)',actor,id,note,now).run();
  }else{
   if(typeof active!=='boolean'||(actor===post.owner&&action!=='save'))return error('Invalid interaction.');
   const target=action==='follow'?post.handle:id;
   if(action==='save'&&active&&body.collection!==undefined){
    await db("INSERT INTO studio_activity(actor,target,kind,stamp,collection) VALUES(?,?,'save',?,?) ON CONFLICT(actor,target,kind) DO UPDATE SET collection=excluded.collection",actor,target,now,body.collection).run();
    return json({ok:true});
   }
   await (active?db('INSERT OR IGNORE INTO studio_activity(actor,target,kind,stamp) VALUES(?,?,?,?)',actor,target,action,now):
    db('DELETE FROM studio_activity WHERE actor=? AND target=? AND kind=?',actor,target,action)).run();
  }
  return json({ok:true});
 }
 const current=id?await db('SELECT * FROM studio_posts WHERE id=?',id).first():null;
 if(id&&!current)return error('Post unavailable.',404);
 if(current&&version!==current.version)return stale();
 const own=current?.owner===actor;
 if(action==='verifyWorkflow'){
  if(!reviewer||own||!current||current.suspended||current.live!==version)return error('Choose another creator’s current published version.',403);
  if(!body.outcome||!note||note.length>120)return error('Enter a public test environment and outcome.');
  await db('INSERT OR REPLACE INTO studio_checks SELECT id,live,?,?,?,? FROM studio_posts WHERE id=? AND live=? AND suspended=0',actor,body.outcome,note,now,id,version).run();
  return json({ok:true});
 }
 if(action==='draft'||action==='submit'){
  if(!canPost||current&&(!own||current.suspended||current.state==='pending'))return error('Cannot edit this post.',403);
  if(!data)return error('Enter project details.');
  if(action==='submit'&&(!body.rights||!(data.demo||data.source)||!data.stack.length||
    ![data.name,data.problem,data.description,data.features,data.domain,data.tagline].every(Boolean)))
    return error('Complete all project details, choose a stack, add a demo or source and confirm your rights.');
  const target=id||crypto.randomUUID(),state=action==='draft'?'draft':'pending';
  const next=(current?.version||0)+1;
  // Limit each story to six recent edits plus its last approved snapshot.
  const [saved]=await env.DB.batch([
   current?db("UPDATE studio_posts SET version=version+1,state=?,updated=?,note='' WHERE id=? AND version=? AND state=? AND suspended=0 RETURNING id",state,now,id,version,current.state):
    db('INSERT INTO studio_posts(id,owner,state,updated) SELECT ?,?,?,? WHERE (SELECT count(*) FROM studio_posts WHERE owner=?)<30 RETURNING id',target,actor,state,now,actor),
   db('INSERT INTO studio_versions SELECT ?,?,?,? WHERE changes()=1',target,next,JSON.stringify(data),body.cover||null),
   db('DELETE FROM studio_versions WHERE post=? AND version<=? AND version IS NOT (SELECT live FROM studio_posts WHERE id=?) AND changes()=1',target,next-6,target)
  ]);
  if(!saved.results.length)return current?stale():error('You can keep up to 30 posts. Remove an old draft first.');
  return json({id:target,version:next});
 }
 if(!current)return error('Choose a post.');
 if(action==='delete'&&own){
  const deleted=await db('DELETE FROM studio_posts WHERE id=? AND version=? RETURNING id',id,version).first();
  return deleted?json({ok:true}):stale();
 }
 const admin=reviewer&&!own;
 const transitions={
  approve:[admin&&current.state==='pending'&&!current.suspended,"state='published',live=version,published="+now],
  changes:[admin&&current.state==='pending',"state='changes'"],
  reject:[admin&&current.state==='pending',"state='rejected'"],
  withdraw:[own&&current.state==='pending',"state='draft'"],
  unpublish:[own&&current.live&&!current.suspended,"state='draft',live=NULL"],
  suspend:[admin&&current.live&&!current.suspended,'suspended=1'],
  restore:[admin&&current.suspended,'suspended=0']
 };
 const [allowed,set]=transitions[action]||[];
 if(!allowed)return error('Action unavailable.',403);
 if(admin&&!note)return error('Add a review note.');
 const [result]=await env.DB.batch([
  db('UPDATE studio_posts SET '+set+',updated=?,note=? WHERE id=? AND version=? AND state=? AND suspended=? AND live IS ? RETURNING id',now,note,id,version,current.state,current.suspended,current.live),
  db('INSERT INTO studio_history SELECT ?,?,?,?,?,? WHERE changes()=1',id,version,actor,action,note,now)
 ]);
 return result.results.length?json({ok:true}):stale();
}
