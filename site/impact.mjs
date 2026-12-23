import {eligible} from './portable.mjs';
import {privateProjectPath} from './project-import.mjs';

const manifest=/(^|\/)(package\.json|pyproject\.toml|requirements\.txt|go\.mod|pom\.xml)$/;
export function roots(files){
 return [...new Set(['',...[...files.keys()].filter(p=>manifest.test(p)&&!privateProjectPath(p)).map(p=>p.slice(0,p.lastIndexOf('/')+1))])];
}
export function scope(files,root){
 return new Map([...files].filter(([p])=>p.startsWith(root)&&!privateProjectPath(p)));
}
const language={py:'Python',go:'Go',java:'Java',tsx:'TypeScript',ts:'TypeScript',js:'JavaScript',mjs:'JavaScript',jsx:'JavaScript',sql:'SQL',html:'HTML'};
export function inspect(files){
 const paths=eligible(files), stack=new Set(), entries=[],links=new Map(),unknown=new Map(),texts=new Map();
 const byStem=new Map(), sourcePaths=new Set(paths);
 let remaining=4000000;
 for(const path of paths){
  const lang=language[path.split('.').pop()];
  if(lang)stack.add(lang);
  if(/(^|\/)(main|app|index|server|application|manage|Desk)\./i.test(path))entries.push(path);
  const stem=path.replace(/\.\w+$/,'');
  if(!byStem.has(stem)||/\.[jt]sx?$/.test(path))byStem.set(stem,path);
 }
 for(const [p,v] of files){
  if(!manifest.test(p)&&!byStem.has(p.replace(/\.\w+$/,'')))continue;
  if(v.length>160000||v.length>remaining)continue;
  remaining-=v.length;
  const text=typeof v==='string'?v:new TextDecoder().decode(v);
  if(text.includes('\0'))continue;
  texts.set(p,text);
  for(const name of ['React','Express','Next','Vue','Flask','Django','FastAPI','Spring','PostgreSQL','SQLite','DuckDB','MongoDB','MySQL']){
   if(new RegExp('\\b'+name+'\\b','i').test(text)&&(manifest.test(p)||/import|require/.test(text)))stack.add(name);
  }
 }
 for(const p of paths){
  const refs=new Set(), unresolved=new Set(), text=texts.get(p)??'';
  const dir=p.slice(0,p.lastIndexOf('/')+1);
  const pattern=p.endsWith('.go')?/^\s*(?:import\s+)?(?:\w+\s+)?"([\w./-]+)"/gm:
   /\.(py|java)$/.test(p)?/^\s*(?:from|import)\s+([\w.]+)/gm:
   /(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g;
  let count=0;
  for(const [,name] of text.matchAll(pattern)){
   if(++count>60)break;
   let found=[];
   if(/\.go$/.test(p)){
    const module=[...texts].find(([q])=>q.endsWith('go.mod')&&p.startsWith(q.slice(0,-6)));
    const prefix=module?.[1].match(/^module\s+(\S+)/m)?.[1];
    if(prefix&&name.startsWith(prefix+'/'))found=paths.filter(q=>q.startsWith(module[0].slice(0,-6)+name.slice(prefix.length+1)+'/')&&q.endsWith('.go'));
   }else if(/\.(py|java)$/.test(p)){
    const stem=name.replace(/^\./,'').replaceAll('.','/');
    const local=byStem.get(dir+stem);
    const matches=local?[]:[...byStem].filter(([s])=>s===stem||s.endsWith('/'+stem));
    if(local)found=[local];else if(matches.length===1)found=[matches[0][1]];
   }else if(name.startsWith('.')){
    const parts=[];
    for(const part of (dir+name).split('/')){
     if(part==='..'){
      if(!parts.length){parts.push('..');break}
      parts.pop();
     }else if(part!=='.')parts.push(part);
    }
    const full=parts.join('/');
    const stem=full.replace(/\.(m?js|jsx|tsx?)$/,'');
    found=sourcePaths.has(full)?[full]:[byStem.get(stem)??byStem.get(stem+'/index')].filter(Boolean);
   }
   if(!found.length)unresolved.add(name);
   for(const q of found)if(q!==p)refs.add(q);
  }
  links.set(p,[...refs]);unknown.set(p,[...unresolved]);
 }
 return {paths,stack:[...stack],entries,links,unknown};
}
export function impact(graph,task){
 const terms=[...new Set(task.toLowerCase().match(/[a-z0-9]{3,}/g)??[])];
 const ranked=graph.paths.map(p=>[p,terms.filter(t=>p.toLowerCase().includes(t)).length]).filter(([,n])=>n).sort((a,b)=>b[1]-a[1]);
 const reasons=new Map();
 for(const [p] of ranked.slice(0,3))reasons.set(p,'Task words match path');
 if(!reasons.size)for(const p of graph.entries.slice(0,2))reasons.set(p,'Possible entry point');
 for(const p of [...reasons.keys()]){
  for(const q of graph.links.get(p))if(!reasons.has(q))reasons.set(q,'Imported by '+p);
  const stem=p.split('/').pop().split('.')[0].toLowerCase();
  for(const q of graph.paths)if(!reasons.has(q)){
   if(graph.links.get(q).includes(p))reasons.set(q,'Imports '+p);
   else if(/test|spec|check/i.test(q)&&q.toLowerCase().includes(stem))reasons.set(q,'Possible related test');
  }
 }
 return reasons;
}
