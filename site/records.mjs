// Only static module text is executable. Record labels and samples stay in JSON.
export const recordServer=String.raw`import {readFileSync} from 'node:fs';
import {z} from 'zod';
const models=JSON.parse(readFileSync(new URL('./records.json',import.meta.url)));
const sql=readFileSync(new URL('./records.sql',import.meta.url),'utf8');

function validator(f) {
 const type={text:z.string().trim().min(1).max(120),date:z.iso.date(),integer:z.int(),
   decimal:z.number().finite(),boolean:z.boolean(),enum:z.enum(f.values??[])}[f.type];
 return f.required?type:type.nullable();
}
export function attachRecords(app,db,pg){
 const ready=pg?db.query(sql):db.exec(sql);
 if(!pg)db.exec('PRAGMA foreign_keys=ON');
 const query=async(statement,args=[])=>{
   await ready;
   return pg?(await db.query(statement,args)).rows:db.prepare(statement.replace(/\$\d+/g,'?')).all(...args);
 };
 for(const model of models){
   const table='custom_'+model.id;
   const route='/api/records/'+model.id;
   const shape=z.strictObject({title:z.string().trim().min(1).max(100),status:z.enum(model.statuses),
     ...Object.fromEntries(model.fields.map(f=>[f.id,validator(f)])),...(model.peer?{peer_id:z.int().positive()}:{}),...(model.parent?{parent_id:z.int().positive()}:{})});
   const owner=res=>pg?res.locals.user.id:'local';
   app.get(route,async(_,res)=>{
     const rows=await query('SELECT id,payload FROM '+table+' WHERE owner=$1 ORDER BY id DESC',[owner(res)]);
     res.json(rows.map(r=>({id:r.id,...JSON.parse(r.payload)})));
   });
   if(model.create)app.post(route,async(req,res)=>{
     const parsed=shape.safeParse(req.body);
     if(!parsed.success)return res.sendStatus(400);
     const row=parsed.data;
     const rows=await query('INSERT INTO '+table+' (owner,payload,parent_id'+(model.peer?',peer_id':'')+') VALUES ($1,$2,$3'+(model.peer?',$4':'')+') RETURNING id',[owner(res),JSON.stringify(row),row.parent_id??null,...(model.peer?[row.peer_id]:[])]).catch(foreignKey);
     res.status(rows.length?201:409).json(rows[0]??{error:'Check linked rows and unique values'});
   });
   if(model.update)app.put(route+'/:id',async(req,res)=>{
     const parsed=shape.safeParse(req.body);
     if(!parsed.success||!/^\d{1,9}$/.test(req.params.id))return res.sendStatus(400);
     const rows=await query('UPDATE '+table+' SET payload=$1,parent_id=$2'+(model.peer?',peer_id=$3 WHERE owner=$4 AND id=$5':' WHERE owner=$3 AND id=$4')+' RETURNING id',[JSON.stringify(parsed.data),parsed.data.parent_id??null,...(model.peer?[parsed.data.peer_id]:[]),owner(res),Number(req.params.id)]).catch(foreignKey);
     res.sendStatus(rows.length?200:409);
   });
   if(model.remove)app.delete(route+'/:id',async(req,res)=>{
     if(!/^\d{1,9}$/.test(req.params.id))return res.sendStatus(400);
     const rows=await query('DELETE FROM '+table+' WHERE owner=$1 AND id=$2 RETURNING id',[owner(res),Number(req.params.id)]).catch(foreignKey);
     res.sendStatus(rows.length?200:409);
   });
   if(!model.parent&&model.create)app.post(route+'/seed',async(_,res)=>{
     for(const [i,title] of model.samples.entries()){
       const record=shape.parse({title,status:model.statuses[0],...Object.fromEntries(model.fields.map(f=>[f.id,f.sample]))});
       await query('INSERT INTO '+table+' (owner,payload,example) VALUES ($1,$2,$3) ON CONFLICT(owner,example) DO NOTHING',[owner(res),JSON.stringify(record),i]);
     }
     res.sendStatus(204);
   });
 }
 return ready;
}
function foreignKey(e){
 if(['23503','23505'].includes(e.code)||[787,1811,2067].includes(e.errcode))return [];
 throw e;
}
`;

export const recordClient=String.raw`import models from './records.json';
const mount=document.getElementById('records');
function element(host,tag,label){
 const node=document.createElement(tag);
 node.textContent=label??'';
 host.append(node);
 return node;
}
function button(host,text,fn){
 const node=element(host,'button',text);
 node.type='button';
 node.onclick=()=>Promise.resolve().then(fn).catch(()=>notice.textContent='Check the record, related rows and your sign-in.');
}
const notice=element(mount,'p');
notice.role='status';
async function api(model,path='',method='GET',data){
 const res=await fetch('/api/records/'+model.id+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!res.ok)throw Error();
 return method==='GET'?res.json():null;
}
for(const model of models){
 const box=element(mount,'details');
 element(box,'summary',model.nav+' / '+model.label);
 const area=element(box,'section');
 let generation=0;
 window.addEventListener('session-changed',()=>{
   generation++;
   box.open=false;
   area.replaceChildren();
   notice.textContent='';
 });
 async function load(){
   const ticket=++generation;
   const rows=await api(model);
   const peers=model.peer?await api(models.find(m=>m.id===model.peer)):[];
   const parents=model.parent?await api(models.find(m=>m.id===model.parent)):[];
   if(ticket!==generation||!box.open)return;
   area.replaceChildren();
   notice.textContent='';
   const editor=element(area,'div');
   const columns=[{id:'title',label:model.label,type:'text',required:true},{id:'status',label:'Status',type:'enum',values:model.statuses,required:true},...model.fields];
   if(model.parent)columns.push({id:'parent_id',label:'Parent',type:'relation',required:true});
   if(model.peer)columns.push({id:"peer_id",label:"Linked record",type:"relation",required:true});
   function edit(row={}){
     editor.replaceChildren();
     const form=element(editor,'form');
     const controls=columns.map(f=>{
       const label=element(form,'label',f.label);
       const select=['enum','boolean','relation'].includes(f.type);
       const control=element(label,select?'select':'input');
       if(select){
         if(!f.required)element(control,'option','').value='';
         if(f.type==='relation')for(const p of (f.id==="peer_id"?peers:parents))element(control,'option',p.title).value=p.id;
         else for(const v of f.values??['true','false'])element(control,'option',v).value=v;
       }else{
         control.type=['integer','decimal'].includes(f.type)?'number':f.type;
         control.step=f.type==='decimal'?'any':'1';
         control.maxLength=f.id==='title'?100:120;
       }
       control.required=f.required;
       if(row[f.id]!=null)control.value=row[f.id];
       return ()=>[f.id,control.value===''?null:f.type==='boolean'?control.value==='true':['relation','integer','decimal'].includes(f.type)?Number(control.value):control.value];
     });
     element(form,'button',row.id?'Save changes':'Add '+model.label);
     if(row.id)button(form,'Cancel',()=>model.create?edit():editor.replaceChildren());
     form.onsubmit=async e=>{
       e.preventDefault();
       try{
         await api(model,row.id?'/'+row.id:'',row.id?'PUT':'POST',Object.fromEntries(controls.map(c=>c())));
         await load();
       }catch{notice.textContent='Check required fields, linked rows and unique values.';}
     };
   }
   if(model.create)edit();
   if(!model.parent&&model.create)button(area,'Load examples',async()=>{await api(model,'/seed','POST');await load();});
   const search=element(area,'input');
   search.type='search';search.placeholder='Search '+model.label;
   const table=element(area,'table');
   function display(){
     table.replaceChildren();
     const head=element(table,'tr');
     for(const f of columns)if(f.visible!==false)element(head,'th',f.label);
     element(head,'th','Actions');
     for(const row of rows){
       if(!columns.some(f=>f.search!==false&&String(row[f.id]??'').toLowerCase().includes(search.value.toLowerCase())))continue;
       const tr=element(table,'tr');
       for(const f of columns)if(f.visible!==false)element(tr,'td',f.type==='relation'?(f.id==="peer_id"?peers:parents).find(p=>p.id===row[f.id])?.title:String(row[f.id]??''));
       const actions=element(tr,'td');
       if(model.update)button(actions,'Edit',()=>edit(row));
       if(model.remove)button(actions,'Delete',async()=>{if(confirm('Delete this record?')){await api(model,'/'+row.id,'DELETE');await load();}});
     }
   }
   search.oninput=display;
   display();
 }
 box.ontoggle=()=>{if(box.open){area.replaceChildren();load().catch(()=>notice.textContent='Sign in if needed and reopen the panel.');}};
}
`;
