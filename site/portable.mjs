import {sha256} from './project-version.mjs';
import {kits} from '../kits/catalog.mjs';
import {privateProjectPath} from './project-import.mjs';

const manifest='STARTER_BASELINE.json';
export async function stampKit(kit,files){
  const hashes=Object.fromEntries(await Promise.all([...files].map(async ([path,text])=>[path,await sha256(text)])));
  return new Map(files).set(manifest,JSON.stringify({version:1,kit:kit.id,release:'21.0',runtime:kit.runtime,hashes},null,2));
}

export async function inspectKit(files){
  if(files.has('project.json'))return null;
  const read=path=>{
    const bytes=files.get(path);
    if(!bytes||bytes.length>65536)return null;
    try{return JSON.parse(typeof bytes==='string'?bytes:new TextDecoder().decode(bytes))}catch{return null}
  };
  const info=read(manifest),index=read('CONTEXT_INDEX.json');
  const kit=kits.find(k=>k.id===(info?.kit??index?.kit));
  if(!kit)return null;
  const hashes=info?.hashes;
  if(!info||info.version!==1||!['6.0','7.0','8.0','9.0','10.0','11.0','12.0','13.0','14.0','15.0','16.0','17.0','18.0','19.0','20.0','21.0'].includes(info.release)||!hashes||typeof hashes!=='object'||
    !kit.files.every(p=>Object.hasOwn(hashes,p))||!Object.values(hashes).every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)))
    return {kit,legacy:true};
  const changes=[];
  for(const path of new Set([...files.keys(),...Object.keys(hashes)])){
    if(path===manifest||path==='verification.json'||privateProjectPath(path))continue;
    const kind=!files.has(path)?'Removed':!Object.hasOwn(hashes,path)?'Added':
      await sha256(files.get(path))!==hashes[path]?'Modified':null;
    if(kind)changes.push({path,kind});
  }
  return {kit,changes,hashes};
}

export function eligible(files){
  return [...files.keys()].filter(p=>!privateProjectPath(p)&&p!=='verify.py'&&p!=='doctor.py'&&/\.(go|py|java|html|css|sql|xml|m?js|tsx?|jsx|properties|mod|yaml)$/i.test(p));
}

export function suggest(files,text){
  const terms=[...new Set(text.toLowerCase().match(/[a-z]{4,}/g)??[])].slice(0,24);
  const ui=/chart|button|display|screen|interface|layout|frontend/i.test(text);
  const data=/database|storage|schema|migration|persist/i.test(text);
  const ranked=eligible(files).map(path=>{
    const value=files.get(path);
    const source=(typeof value==='string'?value:new TextDecoder().decode(value.subarray(0,32000))).slice(0,32000).toLowerCase();
    const test=/test|check\.py/i.test(path);
    const weight=terms.filter(t=>source.includes(t)).length+(ui&&/html|css|dashboard|layout|app.py/.test(path)?6:0)+(data&&/sql|properties/.test(path)?5:0);
    return {path,test,weight};
  }).sort((a,b)=>b.weight-a.weight);
  const best=ranked.filter(x=>!x.test&&x.weight>0).slice(0,3);
  if(!best.length)return [];
  return [...best,...ranked.filter(x=>x.test).slice(0,1)].map(x=>x.path);
}

// This archive contains only new instructions. The original project is never repacked.
export function followup(kit,done,task,check,paths){
  if(!task.trim()||!check.trim()||!paths.length)throw Error('Choose files and enter a task and check.');
  return new Map([['NEXT_TASK.md',[
    '# '+kit.name,'Read PROJECT.md and AGENTS.md for background. This task supersedes the original prompt.',
    'Reported progress (unverified)',done||'None','Change only',task,'Review',paths.join('\n'),
    'Acceptance',check,'Run the checks in README.md. Record actual results in PROJECT_MEMORY.md.'
  ].join('\n\n')]]);
}
