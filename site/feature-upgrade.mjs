import {stampProject,generatedPath,readProjectManifest} from './project-version.mjs';
import {deliveryPath,readDelivery} from './delivery-plan.mjs';
import {parseBlueprint} from '../catalog/blueprint.mjs';
import {privateProjectPath} from './project-import.mjs';

const families=new Set(['study-planner','grant-tracker','hackathon-team','practice','construction']);
const decode=value=>typeof value==='string'?value:new TextDecoder('utf-8',{fatal:true}).decode(value);
export function additions(catalog,id){
 const {template,configuration:from}=catalog.resolve(id);
 if(!families.has(template.id))return [];
 const installed=from.features??[];
 return template.configurations.filter(to=>to.features?.length>installed.length&&
  installed.every(ref=>to.features.includes(ref))&&
  Object.keys(from.modules).every(k=>from.modules[k]===to.modules[k])).map(to=>({
   id:to.id,added:catalog.resolve(to.id).features.filter(f=>!installed.includes(f.id+'@'+f.version))
  }));
}

function patchSource(path,before,local,after){
 if(path.endsWith('/client.tsx')){
  const marker="\nimport {mount as mountFeatures}";
  const start=before.indexOf(marker);
  const body=start<0?before:before.slice(0,start);
  if(!after.startsWith(body+marker))return;
  const tail=after.slice(body.length);
  if(start<0)return !local.trim()||local.includes('mountFeatures')||!local.includes(body.trimEnd().split('\n').at(-1))?undefined:local+tail;
  const parts=local.split(before.slice(start));
  if(parts.length===2&&!parts.join('').includes('mountFeatures'))return parts.join(tail);
 }
 if(path.endsWith('/server.mjs')){
  const block=s=>s.match(/^(?:  \/\/ feature registrations|  feature\d+\(app,db,'[\w-]+'\);(?:\n  feature\d+\(app,db,'[\w-]+'\);)*)$/m)?.[0];
  const imports=s=>s.match(/^(?:import \{register as feature\d+\} from '\.\.\/features\/[\w-]+\.mjs';\n)+/)?.[0]??'';
  const old=block(before),next=block(after),prefix=imports(before);
  if(!old||!next||!local.startsWith(prefix)||local.split(old).length!==2)return;
  const rest=local.slice(prefix.length);
  if(/\bfeature\d+\b/.test(rest.replace(old,'')))return;
  if(imports(after)+before.slice(prefix.length).replace(old,next)!==after)return;
  return imports(after)+rest.replace(old,next);
 }
}

export async function planUpgrade(catalog,review,to,prepare){
 const {baseline,project,files}=review;
 const from=project.configuration;
 const choice=additions(catalog,from).find(c=>c.id===to);
 if((review.current&&review.current.baselineId!==baseline?.baselineId)||!choice||!baseline?.files||baseline.project.configuration!==from)throw Error('Use a recognized starter and a supported additive preset.');
 const base=baseline.files, target=await prepare(to,[]);
 const manifest=readProjectManifest(target);
 if(manifest.configuration!==to||manifest.template!==project.template)throw Error('Starter version mismatch.');
 const output=new Map(files),rows=[];
 for(const path of base.keys()){
  if(!generatedPath(path)&&!target.has(path))throw Error('This upgrade would remove a file. Review manually.');
 }
 for(const p of files.keys())if(privateProjectPath(p)&&p!=='.env.example')throw Error('Remove private files before upgrading.');
 const set=(path,value,status)=>{rows.push({path,status});output.set(path,value)};
 for(const [p,next] of target){
  if(p==='project.json'||generatedPath(p))continue;
  const before=base.get(p);
  if(next===before)continue;
  const exists=files.has(p);
  const blocked=[...files.keys()].find(q=>q!==p&&collides(p,q));
  if(blocked)throw Error('Rename the overlapping local path '+blocked+' before adding '+p);
  if(!exists&&before===undefined){set(p,next,'Add');continue}
  let local;
  try{if(exists)local=decode(files.get(p))}catch{/* binary changes require review */}
  if(local===next)continue;
  if(exists&&local===before){set(p,next,'Update');continue}
  if(exists&&local!==undefined&&before!==undefined){
   if(['package.json','package-lock.json'].includes(p)&&before.replaceAll(from,to)===next){
    rows.push({path:p,status:'Preserve'});continue;
   }
   if(p==='README.md'){
    set(p,local.trimEnd()+'\n\nSee FEATURES.md for the current feature inventory.\n','Merge');continue;
   }
   const patch=patchSource(p,before,local,next);
   if(patch!==undefined){set(p,patch,'Merge');continue}
  }
  rows.push({path:p,status:'Conflict',local,next,missing:!exists});
 }
 for(const path of files.keys()){
  if(!generatedPath(path)&&!rows.some(r=>r.path===path)&&(!base.has(path)||review.hashes[path]!==baseline.hashes[path]))
   rows.push({path,status:'Preserve'});
 }
 return {base,from,to,choice,target,output,rows,features:catalog.resolve(to).features};
}

function collides(p,q){
 const a=p.toLowerCase(),b=q.toLowerCase();
 return a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
}

export async function finishUpgrade(plan,choices=new Map()){
 const {from,to,output,target,rows,features,choice}=plan;
 const files=new Map(output);
 const put=(p,v)=>{
  if([...files.keys()].some(q=>p!==q&&collides(p,q)))throw Error('Resolve the path conflict for '+p);
  files.set(p,v);
 };
 // Keep a copy when replacing a user-owned file or superseding a report.
 function archive(p){
  if(!files.has(p))return;
  let i=1;
  while(files.has('upgrade-backups/'+i+'/'+p+'.txt'))i++;
  put('upgrade-backups/'+i+'/'+p+'.txt',files.get(p));
 }
 for(const row of rows.filter(x=>x.status==='Conflict')){
  const resolution=choices.get(row.path);
  if(!resolution)throw Error('Review '+row.path+' before exporting.');
  archive(row.path);
  if(resolution==='replace')put(row.path,row.next);
  else if(resolution.text?.trim())put(row.path,resolution.text);
  else throw Error('Supply a complete merged file.');
 }
 const inventory=features.map(f=>'- '+f.label+' ('+f.id+'@'+f.version+') · '+f.route).join('\n');
 const summary=choice.added.map(f=>f.label).join(', ');
 const task='Read PROJECT.md and FEATURES.md. Review '+summary+' in '+to+'. Verify existing behavior and the new panel. Fix only observed failures. Run npm run verify in a trusted copy and report the results.';
 const report=['# Upgrade review',from+' → '+to,'Added '+summary,
  'Verification pending. Extract into a new folder. Keep the original project and back up the database separately. Recreate private settings. Run npm ci, npm run build, npm test and npm start. Exercise each new workflow, then run npm run verify.',
  'Rollback by reopening the original folder and its database backup. Replaced files are retained under upgrade-backups/ when present.',
  ...rows.map(r=>'- '+r.status+' · '+r.path.replace(/[\\\\<>{}*_\[\]`]/g,'\\$&')+(r.status==='Conflict'?' · '+(choices.get(r.path)==='replace'?'starter selected':'manual merge'):''))].join('\n\n');
 for(const [p,body] of [['FEATURES.md','# Installed features\n\n'+inventory],['NEXT_TASK.md',task],['UPGRADE_REPORT.md',report]]){
  archive(p);put(p,body+'\n');
 }
 for(const p of ['verification.json','VERIFICATION_REPORT.json']){
  if(files.has(p)){archive(p);files.delete(p)}
 }
 for(const p of ['ACCEPTANCE_CRITERIA.md','FIRST_PROMPT.md','TASKS.md','BLUEPRINT.md','PROJECT.md','PROJECT_MEMORY.md','ARCHITECTURE.md','AGENTS.md','CLAUDE.md','.github/copilot-instructions.md','.cursor/rules/starter.mdc']){
  if(!files.has(p))continue;
  const old=decode(files.get(p));
  const current=old===plan.base.get(p)?plan.target.get(p)??old:old;
  const body=current.replace(new RegExp('^(Preset |)'+from+'(?= / |$)','gm'),'$1'+to)+'\n\n## Feature update · '+to+'\n\n'+inventory+'\n\nRead UPGRADE_REPORT.md and NEXT_TASK.md before editing. Earlier verification is stale.\n';
  put(p,body);
 }
 if(files.has(deliveryPath)){
  const delivery=readDelivery(files.get(deliveryPath),from);
  archive(deliveryPath);
  put(deliveryPath,JSON.stringify({...delivery,configuration:to,tasks:delivery.tasks.map(t=>({...t,review:true,outcomes:t.outcomes.map(()=>'pending')}))},null,2));
 }
 if(files.has('BLUEPRINT.json')){
  const b=parseBlueprint(decode(files.get('BLUEPRINT.json')));
  if(b.configuration!==from)throw Error('Blueprint does not match this starter.');
  archive('BLUEPRINT.json');
  put('BLUEPRINT.json',JSON.stringify({...b,configuration:to},null,2));
 }
 if(files.has('PROJECT_PLAN.md')){
  const old=decode(files.get('PROJECT_PLAN.md'));
  archive('PROJECT_PLAN.md');
  put('PROJECT_PLAN.md',old.replaceAll('- [x] ','- [ ] ').replace('Starter configuration: '+String.fromCharCode(96)+from+String.fromCharCode(96)+'.','Starter configuration: '+String.fromCharCode(96)+to+String.fromCharCode(96)+'.')+'\n\nSee UPGRADE_REPORT.md. Repeat setup and verify the new features.\n');
 }
 if(files.has('CONTEXT_INDEX.json')&&decode(files.get('CONTEXT_INDEX.json'))===plan.base.get('CONTEXT_INDEX.json'))put('CONTEXT_INDEX.json',target.get('CONTEXT_INDEX.json'));
 archive('project.json');
 return stampProject(files,target);
}
