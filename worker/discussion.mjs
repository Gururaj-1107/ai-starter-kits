import {z} from 'zod';
import {json,readInput} from './projects.mjs';
import {kits} from '../kits/catalog.mjs';

const key=z.string().max(100);
const text=z.string().trim().min(1).max(2400);
const schema=z.strictObject({
 action:key,id:key.optional(),body:text.optional(),parent:key.optional(),updated:z.number().int().optional(),
 support:z.strictObject({configuration:key,platform:key,runtime:key,category:key,expected:text,actual:text,steps:text,files:text,report:z.string().max(500)}).optional(),
 peer:key.optional(),mode:z.enum(['mute','block','clear']).optional(),enabled:z.boolean().optional(),
 disabled:z.array(z.enum(['review','published','reply','mention','resolved','star','follow','comment'])).max(8).optional()
});
const deny=(message='Unavailable',status=403)=>json({error:message},status);
const alias='substr(p.handle,1,12)';
const safe=/(?:-----BEGIN .*PRIVATE KEY|bearer\s+\S+|(?:password|api[_-]?key|secret|token)\s*[:=]\s*\S+|gh[pousr]_[\w]{15,})/i;
export async function discussion(request,env,user,demo,ids){
 const url=new URL(request.url),q=url.searchParams,target=q.get('target')||'',actor=user?.id||'';
 const moderator=id=>!!id&&(env.COMMUNITY_REVIEWER_IDS||'').split(',').map(s=>s.trim()).includes(id);
 const admin=moderator(actor),now=Date.now();
 const db=(s,...args)=>env.DB.prepare(s).bind(...args);
 const rows=async(...args)=>(await db(...args).all()).results;
 const page=Math.max(0,Math.min(10000,Number.parseInt(q.get('page'))||0));
 const filtered=`NOT EXISTS(SELECT 1 FROM discussion_filters x WHERE (x.actor=? AND x.peer=d.author) OR (x.actor=d.author AND x.peer=? AND x.mode='block'))`;
 const inbox=q.has('inbox');
 if((inbox||request.method!=='GET')&&!actor)return deny('Sign in first.',401);
 const profile=actor?await db('SELECT substr(handle,1,12) AS name FROM studio_people WHERE owner=?',actor).first():null;
 if(inbox&&request.method==='GET'){
  const events=await rows(`SELECT id,kind,target,thread,stamp,seen FROM alerts WHERE recipient=? AND NOT EXISTS
    (SELECT 1 FROM discussion_filters WHERE actor=? AND peer=alerts.actor) ORDER BY id DESC LIMIT 200`,actor,actor);
  const filters=await rows('SELECT '+alias+' AS name,mode FROM discussion_filters f JOIN studio_people p ON p.owner=f.peer WHERE f.actor=?',actor);
  const prefs=await db('SELECT disabled FROM alert_settings WHERE actor=?',actor).first();
  return json({events,filters,disabled:JSON.parse(prefs?.disabled||'[]'),admin});
 }
 if(request.method!=='GET'){
  if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||(!demo&&!user.emailVerified))return deny('Verified sign-in required.');
  const rate=await db(`INSERT INTO studio_limits VALUES(?,?,1) ON CONFLICT(actor) DO UPDATE SET
   writes=CASE WHEN minute=excluded.minute THEN writes+1 ELSE 1 END,minute=excluded.minute RETURNING writes`,actor,Math.floor(now/60000)).first();
  if(rate.writes>45)return deny('Wait a minute and retry.',429);
 }
 const input=request.method==='POST'?await readInput(request,schema,16000):null;
 if(request.method==='POST'&&!input)return deny('Check the length and required fields.',400);
 const {action,id,body,support,parent,enabled,mode,peer,disabled,updated}=input||{};
 if(parent!==undefined&&(!parent||action!=='create'))return deny();
 if(inbox){
  if(action==='read')await db('UPDATE alerts SET seen=1 WHERE recipient=? AND (? IS NULL OR id=?)',actor,id??null,id??null).run();
  else if(action==='preferences'&&disabled)await db('INSERT OR REPLACE INTO alert_settings VALUES(?,?)',actor,JSON.stringify(disabled)).run();
  else if(action==='filter'&&peer&&mode){
   const other=await db('SELECT owner FROM studio_people WHERE substr(handle,1,12)=?',peer).first();
   if(!other||other.owner===actor)return deny();
   await (mode==='clear'?db('DELETE FROM discussion_filters WHERE actor=? AND peer=?',actor,other.owner):
    db('INSERT OR REPLACE INTO discussion_filters VALUES(?,?,?)',actor,other.owner,mode)).run();
  }else return deny();
  return json({ok:true});
 }
 if(q.has('hidden')&&request.method==='GET'){
  if(!admin)return deny();
  return json({reports:await rows('SELECT id,target,parent,body,hidden,updated FROM discussions WHERE hidden=1 ORDER BY updated DESC LIMIT 51 OFFSET ?',page*50)});
 }
 if(q.has('reports')&&request.method==='GET'){
  if(!admin)return deny();
  return json({reports:await rows(`SELECT d.id,d.target,d.parent,d.body,d.hidden,d.updated,r.reason FROM discussions d JOIN discussion_reports r ON d.id=r.comment ORDER BY d.created DESC LIMIT 51 OFFSET ?`,page*50)});
 }
 if(q.has('solutions')&&request.method==='GET'){
  const enabled=['showcase'];
  if(env.REPOSITORIES_ENABLED==='true')enabled.push('repository');
  if(env.COMMUNITY_ENABLED==='true'&&env.COMMUNITY_FILES)enabled.push('archive');
  const starters=[...ids,...kits.map(k=>k.id)].map(id=>'kit-'+id);
  const result=await rows(`SELECT d.id,d.target,d.body,d.official,a.body AS answer,
    json_extract(d.support,'$.configuration') AS configuration,json_extract(d.support,'$.category') AS category
    FROM discussions d JOIN discussions a ON a.id=d.accepted AND a.parent=d.id AND d.target=a.target
    WHERE d.hidden=0 AND a.hidden=0 AND d.support IS NOT NULL AND d.official>=?
    AND (d.target IN (SELECT value FROM json_each(?)) OR (? AND EXISTS
      (SELECT 1 FROM studio_feed f WHERE f.id=d.target AND f.kind IN (SELECT value FROM json_each(?)))))
    AND ${filtered} AND ${filtered.replaceAll('d.author','a.author')}
    AND instr(lower(d.body||' '||d.support||' '||a.body),lower(?))>0
    ORDER BY d.official DESC,d.updated DESC,d.id LIMIT 13 OFFSET ?`,
   Number(q.get('verified')==='1'),JSON.stringify(starters),Number(env.SHOWCASE_ENABLED==='true'),JSON.stringify(enabled),
   actor,actor,actor,actor,(q.get('q')||'').slice(0,80),page*12);
  return json({items:result.slice(0,12),more:result.length>12});
 }
 const kit=target.startsWith('kit-')&&target.slice(4);
 const native=kit&&(ids.has(kit)||kits.some(k=>k.id===kit));
 const post=native?{owner:''}:env.SHOWCASE_ENABLED==='true'&&await db('SELECT owner,kind FROM studio_feed WHERE id=?',target).first();
 if(!post||post.kind==='repository'&&env.REPOSITORIES_ENABLED!=='true'||post.kind==='archive'&&(env.COMMUNITY_ENABLED!=='true'||!env.COMMUNITY_FILES))return deny('This project is unavailable.',404);
 const manager=admin||actor&&actor===post.owner;
 if(request.method==='GET'){
  const thread=q.get('thread'),search=(q.get('q')||'').slice(0,80),sort=q.get('sort');
  const where=thread?'d.parent=?':'d.parent IS NULL';
  const order=sort==='helpful'?'votes DESC,d.created DESC':sort==='oldest'?'d.created ASC':'d.created DESC';
  const select=`SELECT d.*,${alias} AS name,
    (SELECT COUNT(*) FROM discussion_votes WHERE comment=d.id) votes,
    EXISTS(SELECT 1 FROM discussion_votes WHERE comment=d.id AND actor=?) voted,
    (SELECT count(*) FROM discussions child WHERE child.parent=d.id AND hidden=0) replies
    FROM discussions d JOIN studio_people p ON d.author=p.owner WHERE d.target=? AND d.hidden=0 AND ${filtered} AND `;
  const args=[actor,target,actor,actor];
  const map=({author,support,...r})=>({...r,mine:actor===author,creator:author===post.owner,moderator:moderator(author),support:support?JSON.parse(support):null});
  const root=thread?await db(select+'d.id=? AND d.parent IS NULL',...args,thread).first():null;
  if(thread&&!root)return deny('This discussion is no longer available.',404);
  const list=await rows(select+where+(thread?'':` AND instr(lower(d.body||coalesce(d.support,'')||coalesce((SELECT body FROM discussions WHERE id=d.accepted AND hidden=0),'')),lower(?))>0`)+
    (sort==='solutions'&&!thread?' AND d.accepted IS NOT NULL':'')+
    ` ORDER BY d.pinned DESC,${order},d.id LIMIT 16 OFFSET ?`,...args,thread||search,page*15);
  return json({me:profile?.name,admin,manager:!!manager,root:root&&map(root),items:list.slice(0,15).map(map),more:list.length>15});
 }
 const existing=async key=>key&&db('SELECT * FROM discussions WHERE target=? AND id=?',target,key).first();
 const row=await existing(id),top=await existing(parent||row?.parent);
 const notify=(recipient,kind,thread)=>db('INSERT INTO alerts(recipient,actor,kind,target,thread,stamp) VALUES(?,?,?,?,?,?)',recipient,actor,kind,target,thread,now);
 if(action==='create'&&body){
  if(support&&(!Object.entries(support).every(([k,v])=>k==='report'||v.trim())||support.report&&!/^Setup checks · (?:No failures listed|[a-z-]{1,24}(?:, [a-z-]{1,24}){0,19})$/.test(support.report)))return deny('Check the support details.',400);
  if(parent&&(!top||top.parent||top.hidden||support))return deny();
  if(safe.test([body,...Object.values(support||{})].join(' ')))return deny('Remove credentials before posting.',400);
  if(await db('SELECT 1 FROM discussions WHERE author=? AND target=? AND body=? AND created>?',actor,target,body,now-60000).first())return deny('Already posted.',409);
  const key=crypto.randomUUID(),thread=parent||key;
  const targets=new Map();
  if(post.owner)targets.set(post.owner,'comment');
  if(top)targets.set(top.author,'reply');
  for(const [,name] of [...body.matchAll(/@([a-f0-9]{12})\b/g)].slice(0,4)){
   const person=await db('SELECT owner FROM studio_people WHERE substr(handle,1,12)=?',name).first();
   if(person)targets.set(person.owner,'mention');
  }
  const jobs=[db('INSERT INTO discussions(id,target,author,parent,body,support,created,updated) VALUES(?,?,?,?,?,?,?,?)',key,target,actor,parent||null,body,support?JSON.stringify(support):null,now,now)];
  for(const [other,kind] of targets){
   if(other===actor)continue;
   if(await db("SELECT 1 FROM discussion_filters WHERE mode='block' AND ((actor=? AND peer=?) OR (actor=? AND peer=?))",actor,other,other,actor).first())return deny('Interaction unavailable.');
   jobs.push(notify(other,kind,thread));
  }
  await env.DB.batch(jobs);
  return json({thread});
 }
 if(!row)return deny('Comment unavailable.',404);
 if(row.updated!==updated)return deny('This discussion changed. Reload to continue.',409);
 const mine=row.author===actor;
 if(!admin&&!mine&&await db("SELECT 1 FROM discussion_filters WHERE mode='block' AND ((actor=? AND peer=?) OR (actor=? AND peer=?))",actor,row.author,row.author,actor).first())return deny();
 if(admin&&!mine&&['hide','dismiss','restore'].includes(action)){
  const jobs=[db('INSERT INTO discussion_history(comment,reviewer,decision,stamp) VALUES(?,?,?,?)',id,actor,action,now),
   db('DELETE FROM discussion_reports WHERE comment=?',id)];
  if(action!=='dismiss')jobs.push(db('UPDATE discussions SET hidden=?,updated=? WHERE id=?',Number(action==='hide'),now,id),
   db('UPDATE discussions SET accepted=NULL,official=0 WHERE accepted=?',id));
  await env.DB.batch(jobs);
 }else if(mine&&action==='delete')await db('DELETE FROM discussions WHERE id=? AND author=?',id,actor).run();
 else if(row.hidden||top?.hidden)return deny();
 else if(mine&&action==='edit'&&body&&!safe.test(body))await env.DB.batch([
  db('UPDATE discussions SET body=?,updated=?,accepted=NULL,official=0 WHERE id=?',body,now,id),
  db('UPDATE discussions SET accepted=NULL,official=0 WHERE accepted=?',id)]);
 else if(!mine&&action==='vote'&&typeof enabled==='boolean')await (enabled?db('INSERT OR IGNORE INTO discussion_votes VALUES(?,?)',actor,id):db('DELETE FROM discussion_votes WHERE actor=? AND comment=?',actor,id)).run();
 else if(!mine&&action==='report'&&body)await db('INSERT OR REPLACE INTO discussion_reports VALUES(?,?,?)',actor,id,body).run();
 else if(manager&&!row.parent&&action==='pin')await db('UPDATE discussions SET pinned=?,updated=? WHERE id=?',Number(!row.pinned),now,id).run();
 else if(top?.support&&(manager||top.author===actor)&&action==='accept'){
  const jobs=[db('UPDATE discussions SET accepted=?,official=0,updated=? WHERE id=?',enabled?id:null,now,top.id)];
  if(enabled)jobs.push(notify(row.author,'resolved',top.id),notify(top.author,'resolved',top.id));
  await env.DB.batch(jobs);
 }else if(admin&&!mine&&top?.accepted===id&&action==='verify'){
  await env.DB.batch([db('UPDATE discussions SET official=?,updated=? WHERE id=? AND accepted=?',Number(enabled),now,top.id,id),db('INSERT INTO discussion_history VALUES(NULL,?,?,?,?)',id,actor,'verify',now)]);
 }else return deny();
 return json({ok:true});
}
