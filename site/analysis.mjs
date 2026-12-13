import {parse} from '@babel/parser';
import {excerptPaths} from './resume-handoff.mjs';
import {inputTokens} from './tokenizer.mjs';

const decode=new TextDecoder('utf8',{fatal:true});
export {recommendFiles} from './ranking.mjs';
function resolve(path,id,files){
  const parts=path.split('/').slice(0,-1);
  for(const part of id.split('/')){
    if(part==='..'){if(!parts.length)return;parts.pop();}
    else if(part!=='.')parts.push(part);
  }
  const base=parts.join('/');
  if(!files.has(base)&&/\.js$/.test(base)){for(const ext of ['.ts','.tsx'])if(files.has(base.slice(0,-3)+ext))return base.slice(0,-3)+ext;}
  return ['', '.ts','.tsx','.js','.jsx','.mjs','/index.ts','/index.tsx','/index.js'].map(ext=>base+ext).find(p=>files.has(p));
}
export function analyze(files,changed=[]){
  const nodes=[],warnings=[],affected=new Set(changed),reverse=new Map();
  let full=0;
  for(const path of excerptPaths(files)){
    const edges=new Set(),routes=[],symbols=[];
    let text;
    try{text=typeof files.get(path)==='string'?files.get(path):decode.decode(files.get(path));}
    catch{warnings.push(path+' (binary)');continue;}
    if(/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_|AKIA)[A-Za-z0-9_]{12,}/.test(text)){
      warnings.push(path+' (possible credential)');continue;
    }
    full+=inputTokens(text);
    if(/\.[jt]sx?$|\.mjs$/.test(path))try{
      const pending=[parse(text,{sourceType:'unambiguous',plugins:['typescript',...(/\.[jt]sx$/.test(path)?['jsx']:[])]}).program];
      while(pending.length){
        const n=pending.pop();
        if(symbols.length<100&&['FunctionDeclaration','ObjectMethod','ClassMethod','VariableDeclarator'].includes(n.type)){
          const name=n.id?.name??n.key?.name;
          if(name&&(n.type!=='VariableDeclarator'||['ArrowFunctionExpression','FunctionExpression'].includes(n.init?.type)))
            symbols.push({name,start:n.start,end:n.end});
        }
        const call=n.type==='CallExpression';
        const spec=n.source?.value??(call&&(n.callee.type==='Import'||n.callee.name==='require')?n.arguments[0]?.value:null);
        if(call&&n.callee.type==='Import'&&!spec)warnings.push(path+' (dynamic import)');
        if(typeof spec==='string'&&spec.startsWith('.')){
          const target=resolve(path,spec,files);
          if(target)edges.add(target);else {edges.add(spec.split('/').reduce((parts,part)=>{if(part==='..')parts.pop();else if(part!=='.')parts.push(part);return parts;},path.split('/').slice(0,-1)).join('/'));warnings.push(path+' (unresolved import)');}
        }
        if(call&&/^(app|router)$/.test(n.callee.object?.name)&&/^(get|put|patch|delete|post)$/.test(n.callee.property?.name)&&typeof n.arguments[0]?.value==='string')
          routes.push(n.callee.property.name+' '+n.arguments[0].value.slice(0,120));
        for(const v of Object.values(n)){
          if(Array.isArray(v)){for(const el of v)if(el?.type)pending.push(el);}
          else if(v?.type)pending.push(v);
        }
      }
    }catch{warnings.push(path+' (unsupported syntax)');}
    for(const dep of edges){
      if(!reverse.has(dep))reverse.set(dep,[]);
      reverse.get(dep).push(path);
    }
    const kind=/test|harness/.test(path)?'test':/\.sql$/.test(path)?'migration':/auth|roles/.test(path)?'auth':
      routes.length||path.includes('server')?'backend':/tsx|jsx|css/.test(path)?'frontend':'other';
    nodes.push({path,kind,symbols,routes,edges:[...edges],tokens:inputTokens(text.slice(0,1600)),partial:text.length>1600});
  }
  for(const path of affected)for(const parent of reverse.get(path)??[])affected.add(parent);
  return {nodes,full,warnings:[...new Set(warnings)],changed,affected:[...affected],packages:['package.json','package-lock.json','tsconfig.json'].filter(p=>files.has(p))};
}

export function scopeFunctions(files,selected,task){
 const excerpts=new Map();
 const tokens=task.toLowerCase().split(/\W+/).filter(t=>t.length>2);
 for(const {path,mode} of selected){
   if(mode!=='function')continue;
   const raw=files.get(path);
   const text=typeof raw==='string'?raw:decode.decode(raw);
   const node=analyze(new Map([[path,raw]])).nodes[0];
   const targets=node?.symbols.map(s=>({...s,score:tokens.filter(t=>s.name.toLowerCase().includes(t)).length})).sort((a,b)=>b.score-a.score||a.start-b.start);
   if(!targets?.[0]?.score)throw Error('Name a matching function in the task or choose a file excerpt for '+path);
   const {name,start,end}=targets[0];
   excerpts.set(path,'Function '+name+(end-start>1500?' (truncated)':'')+'\n'+text.slice(start,Math.min(end,start+1500)));
 }
 return excerpts;
}
