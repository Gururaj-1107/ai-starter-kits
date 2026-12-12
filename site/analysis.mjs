import {parse} from '@babel/parser';
import {excerptPaths} from './resume-handoff.mjs';
import {inputTokens} from './tokenizer.mjs';

const decode=new TextDecoder('utf8',{fatal:true});
const words=s=>new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2));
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
    const edges=new Set(),routes=[];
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
    nodes.push({path,kind,routes,edges:[...edges],tokens:inputTokens(text.slice(0,1600)),partial:text.length>1600});
  }
  for(const path of affected)for(const parent of reverse.get(path)??[])affected.add(parent);
  return {nodes,full,warnings:[...new Set(warnings)],changed,affected:[...affected],packages:['package.json','package-lock.json','tsconfig.json'].filter(p=>files.has(p))};
}

export function recommendFiles(graph,task,context={},mode='Balanced',budget=4000){
  const terms=words(task);
  const ranked=graph.nodes.map(n=>{
    const reasons=[];
    let score=0;
    function add(points,why){score+=points;reasons.push(why);}
    if(context.sources?.includes(n.path))add(7,'workflow');
    if(context.tests?.includes(n.path))add(8,'workflow test');
    if(graph.changed.includes(n.path))add(6,'edited');
    else if(graph.affected.includes(n.path))add(3,'affected');
    const matches=[...words([n.kind,n.path,...n.routes].join(' '))].filter(t=>terms.has(t));
    if(matches.length)add(10*matches.length,matches.join(', '));
    if((terms.has('database')||terms.has('schema'))&&n.kind==='migration')add(12,'schema');
    if((terms.has('permissions')||terms.has('authentication'))&&n.kind==='auth')add(12,'access');
    if(terms.has('permissions')&&/roles[.]/.test(n.path))add(10,'role definitions');
    if(terms.has('test')&&n.kind==='test')add(5,'verification');
    return {...n,score,reasons};
  });
  const direct=new Set(ranked.filter(n=>n.score>=6).flatMap(n=>n.edges));
  for(const n of ranked)if(direct.has(n.path)){n.score+=5;n.reasons.push('direct dependency');}
  ranked.sort((a,b)=>b.score-a.score||a.path.localeCompare(b.path,'en'));
  let left=budget-500;
  const selected=[];
  for(const n of ranked){
    if(!n.score)n.skip='outside scope';
    else if(selected.length>=({Minimal:1,Balanced:2,Extended:3,Custom:0}[mode]))n.skip='selection limit';
    else if(n.tokens>left)n.skip='budget';
    else {left-=n.tokens;selected.push({path:n.path,mode:'excerpt'});}
  }
  return {ranked,selected};
}
