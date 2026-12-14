import {z} from 'zod';
import {json,readInput} from './projects.mjs';

const version=z.number().int().min(0).max(2147483647);
const info=z.strictObject({collection:z.string().trim().max(50),archived:z.boolean(),revision:version,completed:z.number().int().min(0).max(8)});
const collections=z.strictObject({version,items:z.record(z.string().uuid(),info).refine(v=>Object.keys(v).length<=25)});
export async function library(request,db,user,kind,ids){
 if(!user)return json({error:'Sign in first.'},401);
 if(kind==='me')return request.method==='GET'?json({id:user.id,name:user.name,email:user.email}):json({error:'Use GET.'},405);
 if(request.method==='GET'){
  const row=await db.prepare('SELECT version,payload FROM workspace_library WHERE owner_id=? AND kind=?').bind(user.id,kind).first();
  return json({version:row?.version??0,items:row?JSON.parse(row.payload):kind==='favorites'?[]:{}});
 }
 if(request.method!=='PUT')return json({error:'Use GET or PUT.'},405);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Use the same site.'},403);
 const schema=kind==='collections'?collections:z.strictObject({version,items:z.array(z.string().refine(id=>ids.has(id))).max(250).refine(a=>a.length===new Set(a).size)});
 const data=await readInput(request,schema);
 if(!data)return json({error:'Check the library contents.'},400);
 if(kind==='collections'){
  const {results}=await db.prepare('SELECT id FROM projects WHERE owner_id=?').bind(user.id).all();
  if(Object.keys(data.items).some(id=>!results.some(row=>row.id===id)))return json({error:'Refresh your project list.'},409);
 }
 const row=data.version===0?
  await db.prepare('INSERT OR IGNORE INTO workspace_library(owner_id,kind,payload) VALUES(?,?,?) RETURNING version').bind(user.id,kind,JSON.stringify(data.items)).first():
  await db.prepare('UPDATE workspace_library SET payload=?,version=version+1 WHERE owner_id=? AND kind=? AND version=? RETURNING version').bind(JSON.stringify(data.items),user.id,kind,data.version).first();
 return row?json({version:row.version,items:data.items}):json({error:'Your library changed in another tab. Refresh before saving.'},409);
}
