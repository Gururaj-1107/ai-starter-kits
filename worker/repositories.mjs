import {z} from 'zod';
import {json,readInput} from './projects.mjs';

const text=n=>z.string().trim().min(1).max(n);
const commit=z.string().regex(/^[a-f0-9]{40}$/);
const description=z.strictObject({
 title:text(90),description:text(600),domain:text(50),stack:text(120),features:text(400),
 install:text(300),check:text(300),handoff:text(500),license:z.literal('MIT'),
 screenshot:z.string().max(180).regex(/^[\w-]+(?:\/[\w-]+)*\.(?:png|jpg|webp)$/i),
 demo:z.union([z.literal(''),z.string().url().max(300).regex(/^https:\/\//)]).optional()
});
const submission=z.strictObject({
 repository:z.string().max(170).regex(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/).refine(v=>new URL(v).href===v),
 sha:commit,rights:z.literal(true),revision:z.number().int().positive().optional()
});
const decision=z.strictObject({action:z.enum(['changes_requested','rejected','published','suspended','withdrawn']),revision:z.number().int().positive(),note:text(500),verified:z.boolean().optional(),featured:z.boolean().optional(),run:z.string().regex(/^\d{1,18}$/).optional(),updateSha:commit.optional()});
const bad=(error,status=400)=>json({error},status);
async function github(path){
 const response=await fetch('https://api.github.com/repos/'+path,{headers:{'User-Agent':'Starter-Kits-Reviewer',Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(6000)});
 if(!response.ok||!response.body)throw Error('GitHub unavailable');
 const stream=response.body.getReader(),decoder=new TextDecoder();
 let length=0,s='';
 try{
  for(;;){
   const {done,value}=await stream.read();
   if(done)break;
   length+=value.length;
   if(length>524288)throw Error('Too large');
   s+=decoder.decode(value,{stream:true});
  }
 }finally{await stream.cancel()}
 return JSON.parse(s+decoder.decode());
}
export async function inspectRepository(repo,sha,get=github){
 const info=await get(repo);
 if(info.private!==false||info.archived||info.license?.spdx_id!=='MIT')throw Error('Public MIT repository required');
 const tree=await get(repo+'/git/trees/'+sha+'?recursive=1');
 if(tree.truncated||tree.tree.some(f=>f.type==='commit'||f.mode==='120000'||/(^|\/)(\.env(?!\.example$)|id_rsa$)|\.(pem|key)$/i.test(f.path)))throw Error('Review private files and links');
 const files=tree.tree.filter(f=>f.type==='blob').map(f=>f.path);
 const raw=await get(repo+'/contents/starter-kit.json?ref='+sha);
 if(raw.size>10000||raw.encoding!=='base64')throw Error('Missing metadata');
 const data=description.parse(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.content),c=>c.charCodeAt(0)))));
 if(!['README.md','AGENTS.md',data.screenshot].every(p=>files.includes(p))||!files.some(p=>/^license(\.md|\.txt)?$/i.test(p)))throw Error('Missing files');
 return data;
}
export async function repositories(request,env,user,get=github){
 const url=new URL(request.url),id=url.searchParams.get('id'),view=url.searchParams.get('view')||'public';
 const db=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 const reviewer=!!user&&(env.COMMUNITY_REVIEWER_IDS||'').split(',').map(x=>x.trim()).includes(user.id);
 const actor=user?.id;
 const fields='id,creator,repo,sha,data,status,revision,updated,featured,requests';
 if(request.method==='GET'){
   if(!['mine','queue','public'].includes(view))return bad('Unknown view');
   if(view!=='public'&&!actor)return bad('Sign in first',401);
   if(view==='queue'&&!reviewer)return bad('Reviewer access required',403);
   const creator=url.searchParams.get('author');
   const where=view==='mine'?'owner=?':view==='queue'?"status IN ('pending','published')":"status='published'"+(creator?' AND creator=?':'');
   const offset=Math.min(10000,Math.max(0,parseInt(url.searchParams.get('offset'),10)||0));
   const order=view==='queue'?"(status='pending' OR json_extract(proposal,'$.status')='pending') DESC,":"featured DESC,";
   const rows=await db("SELECT "+fields+(view==='public'?'':',note,proposal')+" FROM repo_entries WHERE "+where+" ORDER BY "+order+"updated DESC,id LIMIT 21 OFFSET ?",...[...(view==='mine'?[actor]:view==='public'&&creator?[creator]:[]),offset]).all();
   return json({reviewer,more:rows.results.length>20,entries:rows.results.slice(0,20).map(({proposal,...r})=>
     proposal?{...r,liveSha:r.sha,...JSON.parse(proposal)}:{...r,data:JSON.parse(r.data)})});
 }
 if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return bad('Use this site to submit',403);
 const now=Date.now(),minute=Math.floor(now/60000);
 const limit=async(bucket,n)=>db('INSERT INTO repo_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET n=CASE WHEN minute=excluded.minute THEN n+1 ELSE 1 END,minute=excluded.minute WHERE minute<>excluded.minute OR n<? RETURNING n',bucket,minute,n).first();
 if(view==='download'){
   if(!id)return bad('Choose a listing.');
   // Bound the number of window buckets and never store a visitor address.
   const client=request.headers.get('CF-Connecting-IP')||'loopback';
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(minute+':'+client));
   const bucket=new DataView(hash).getUint16(0)%4096;
   if(!await limit('download:'+bucket,30))return bad('Try again later',429);
   const row=await db("UPDATE repo_entries SET requests=requests+1 WHERE id=? AND status='published' RETURNING repo,sha",id).first();
   return row?json({url:'https://github.com/'+row.repo+'/archive/'+row.sha+'.zip'}):bad('Unavailable',404);
 }
 if(!actor)return bad('Sign in first',401);
 if(!await limit('write:'+actor,10))return bad('Try again in a minute',429);
 const row=id&&await db('SELECT * FROM repo_entries WHERE id=?',id).first();
 if(id&&!row)return bad('Unknown submission',404);
 const proposal=row?.proposal?JSON.parse(row.proposal):null;
 const conflict=()=>bad('Already submitted or modified. Refresh your list.',409);
 if(view==='submit'){
   if(row&&(row.owner!==actor||!['published','changes_requested'].includes(row.status)))return bad('Cannot resubmit',403);
   if(proposal?.status==='pending')return conflict();
   const body=await readInput(request,submission);
   if(!body)return bad('Enter a GitHub repository URL and full lowercase commit SHA. Confirm your rights.');
   const repo=body.repository.slice(19);
   if(row&&(row.repo!==repo||body.revision!==row.revision))return conflict();
   if(!row&&await db("SELECT id FROM repo_entries WHERE repo=? AND (sha=? OR status='published')",repo,body.sha).first()){
     return bad('This repository or commit is already listed. The original author can submit updates from My contributions.',409);
   }
   if(row?.status==='published'&&body.sha===row.sha)return bad('Choose a different commit from the published version.',409);
   let data;
   try{data=await inspectRepository(repo,body.sha,get)}catch{return bad('Check GitHub availability, public MIT license, commit, required files and manifest. No submission was saved.',422)}
   if(row?.status==='published'){
     // Keep the reviewed commit and its download URL live until approval.
     const next=JSON.stringify({sha:body.sha,data,status:'pending'});
     const saved=await db("UPDATE repo_entries SET proposal=?,note='',reviewer=NULL,updated=?,revision=revision+1 WHERE id=? AND owner=? AND revision=? RETURNING id",
       next,now,id,actor,body.revision).first();
     return saved?json(saved,201):conflict();
   }
   const creator=(await db('SELECT creator FROM repo_entries WHERE owner=? LIMIT 1',actor).first())?.creator||crypto.randomUUID();
   const saved=row?await db("UPDATE OR IGNORE repo_entries SET sha=?,data=?,status='pending',note='',reviewer=NULL,updated=?,revision=revision+1 WHERE id=? AND revision=? RETURNING id",body.sha,JSON.stringify(data),now,id,body.revision).first():
   await db("INSERT OR IGNORE INTO repo_entries(id,owner,creator,repo,sha,data,status,updated) SELECT ?,?,?,?,?,?,'pending',? WHERE NOT EXISTS (SELECT 1 FROM repo_entries WHERE repo=? AND status IN ('pending','changes_requested','published')) RETURNING id",
     crypto.randomUUID(),actor,creator,repo,body.sha,JSON.stringify(data),now,repo).first();
   return saved?json(saved,201):conflict();
 }
 if(view!=='decision'||!row)return bad('Unknown action');
 const input=await readInput(request,decision);
 if(!input)return bad('Include the decision and a review note.');
 if(input.action==='withdrawn'?row.owner!==actor:!reviewer||row.owner===actor)return bad('Not authorized',403);
 const allowed={pending:['withdrawn','rejected','published','changes_requested'],published:['withdrawn','suspended'],changes_requested:['withdrawn']};
 const suspend=input.action==='suspended';
 if(!suspend&&input.updateSha!==proposal?.sha)return conflict();
 const target=suspend?row:proposal??row;
 if(!allowed[target.status]?.includes(input.action)||row.revision!==input.revision)return conflict();
 const metadata=target===row?row.data:JSON.stringify(target.data);
 if(input.action==='published'){
  if(!input.verified||!input.run)return bad('Review and CI evidence required');
  try{
   const current=await inspectRepository(row.repo,target.sha,get);
   if(JSON.stringify(current)!==metadata)throw Error();
   const run=await get(row.repo+'/actions/runs/'+input.run);
   if(run.head_sha!==target.sha||run.conclusion!=='success')throw Error();
  }catch{return bad('Check public repository access, metadata and a successful Actions run at this exact commit.',422)}
 }
 if(proposal&&!suspend&&input.action!=='published'){
   const next=input.action==='changes_requested'?JSON.stringify({...proposal,status:input.action}):null;
   const saved=await db('UPDATE repo_entries SET proposal=?,note=?,reviewer=?,revision=revision+1,updated=? WHERE id=? AND revision=? RETURNING id',
     next,'Update '+proposal.sha.slice(0,8)+' '+input.action.replace('_',' ')+'. '+input.note,actor,now,id,input.revision).first();
   return saved?json(saved):conflict();
 }
 const saved=await db('UPDATE OR IGNORE repo_entries SET sha=?,data=?,proposal=NULL,status=?,note=?,reviewer=?,featured=?,revision=revision+1,updated=? WHERE id=? AND revision=? RETURNING id',
   target.sha,metadata,input.action,input.note+(input.action==='published'?' / Run '+input.run:''),actor,Number(input.action==='published'&&!!input.featured),now,id,input.revision).first();
 return saved?json(saved):conflict();
}
