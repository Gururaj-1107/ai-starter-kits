import {compare, snapshot} from './task-review.mjs';
import {privateProjectPath,inspectArchive} from './project-import.mjs';
import {archiveProject} from './archive.mjs';
import {sha256,generatedPath} from './project-version.mjs';
import {scope} from './impact.mjs';

const categories=[
 [/auth|login|permission|session/i,'Access control','High','Retest sign-in and access with a second account.'],
 [/schema|migration|\.sql$/i,'Database','High','Review migrations on a disposable database before restoring data.'],
 [/package(?:-lock)?\.json$|requirements.*txt|go\.(mod|sum)|pom\.xml|pyproject\.toml|lock$/i,'Dependencies','High','Review dependency and lockfile changes together before installing.'],
 [/config|docker|compose|\.properties$|\.ya?ml$|verify\.(py|mjs)|(^|\/)project\.json$/i,'Configuration','High','Inspect settings and verification scripts before running commands.'],
 [/test|spec|check\.py/i,'Tests','Medium','Confirm coverage still catches the original failure.'],
 [/(^|\/)(main|index|server|app|application)\.|routes?|controller|api\//i,'API and startup','High','Check startup, changed routes and error responses.'],
 [/\.(tsx|jsx|html|css|vue|svelte)$/i,'Interface','Low','Check the affected screen on mobile and desktop.']
];

export function prioritize(rows,links=new Map()){
 const rank={High:0,Medium:1,Low:2};
 const inbound=new Map();
 for(const [file,refs] of links)for(const ref of refs){
  if(!inbound.has(ref))inbound.set(ref,[]);
  inbound.get(ref).push(file);
 }
 return rows.map(row=>{
  const [,category,priority,check]=categories.find(([pattern])=>pattern.test(row.path))??
    [null,'Other','Low','Review the change against the requested behavior.'];
  const related=[...new Set([...(inbound.get(row.path)??[]),...(links.get(row.path)??[])])];
  const level=row.outside?'High':priority==='Low'&&(row.kind==='Removed'||related.length)?'Medium':priority;
  return {...row,category,level,check,related};
 }).sort((a,b)=>rank[a.level]-rank[b.level]||Number(b.outside)-Number(a.outside)||a.path.localeCompare(b.path));
}

// The inventory must match in both directions. A digest alone cannot restore bytes.
export async function matchSource(previous,expected,root='',starter=false){
 const filtered=scope(previous,root);
 if(starter)for(const p of filtered.keys())if(generatedPath(p))filtered.delete(p);
 const hashes=await snapshot(filtered);
 if(!expected||!Object.keys(hashes).length||compare(expected,hashes).changes.length)
  throw Error('Choose the unchanged ZIP that matches this reference.');
 return filtered;
}

export const checklist=['Runtime available','Dependencies installed','Environment configured','Database ready','Application starts','Automated tests','Requested behavior','Regression checks'];
export const outcomes=['Pending','Passed','Failed','Needs review'];
export const stalePath=p=>/(^|\/)(SETUP_REPORT\.json|verification\.json|VERIFICATION_REPORT\.json|TASK_BASELINE\.json)$/i.test(p);
const permitted=p=>!privateProjectPath(p)||p==='.env.example';
const decoder=new TextDecoder();
export const sensitive=/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk_live_|AKIA)[\w-]{12,}|^(?:export\s+)?(?:[\w]*_)?(?:PASSWORD|SECRET|TOKEN|API_KEY)\s*=\s*["']?[a-zA-Z0-9/+_.-]{12,}/im;

export async function reviewReport({key,root='',expected,now,rows,choices,checks,evidence,issues='',next='',recovered=false}){
 const digest=hashes=>sha256(JSON.stringify(Object.entries(hashes??{}).sort(([a],[b])=>a<b?-1:a>b?1:0)));
 return {version:1,key,root,baseline:expected?await digest(expected):null,input:await digest(now),
  status:recovered?'Stale':evidence,previousEvidence:recovered?evidence:undefined,
  selfReported:checklist.map(name=>({name,result:recovered?'Needs review':checks[name]??'Pending'})),
  issues,next:recovered?'Test the recovered copy and repeat the acceptance checks.':next,changes:rows.map(({path,kind,category,level,outside,check})=>({path,kind,category,level,outside,check,
   decision:choices.get(path)??'Undecided'}))};
}

export async function recover({files,starter=false,previous,expected,paths,links,choices,key,root='',checks,evidence,issues}){
 const old=await matchSource(previous,expected,root,starter);
 const now=await snapshot(scope(files,root));
 if(starter)for(const p of Object.keys(now))if(generatedPath(p))delete now[p];
 const rows=prioritize(compare(expected,now,paths).changes.filter(r=>!stalePath(r.path)),links);
 const result=new Map([...files].filter(([p])=>permitted(p)&&!(p.startsWith(root)&&stalePath(p))));
 let count=0;
 for(const row of rows){
  const {path,kind,level}=row;
  const action=choices.get(path);
  if(!action&&level==='High')throw Error('Decide whether to keep or undo '+path+'.');
  if(!action||action==='Keep')continue;
  if(action==='Remove'&&kind==='Added')result.delete(path);
  else if(action==='Restore'&&kind!=='Added'&&old.has(path))result.set(path,old.get(path));
  else throw Error('Invalid recovery choice for '+path);
  count++;
 }
 if(!count)throw Error('Select a file to restore or remove.');
 for(const [p,v] of result){
  const text=typeof v==='string'?v:decoder.decode(v);
  if(!text.includes('\0')&&sensitive.test(text))throw Error('Remove possible credentials from '+p+' before exporting.');
 }
 const report=await reviewReport({key,root,expected,now,rows,choices,checks,evidence,issues,recovered:true});
 for(const row of report.changes)if(row.decision==='Undecided')row.decision='Keep';
 let name=root+'RECOVERY_REPORT.json';
 for(let i=2;result.has(name);i++)name=root+'RECOVERY_REPORT-'+i+'.json';
 result.set(name,JSON.stringify(report,null,2)+'\n');
 const bytes=archiveProject(result);
 inspectArchive(bytes);
 return {bytes,report};
}

export const demoOld=new Map([
 ['src/dashboard.js','export const title = "Overview";\n'],
 ['src/auth.js','export const canEdit = role => role === "owner";\n'],
 ['tests/dashboard.test.js','// Check the title and owner access.\n']
]);
export const demoNew=new Map([...demoOld,
 ['src/dashboard.js','export const title = "Weekly overview";\n'],
 ['src/auth.js','export const canEdit = role => true;\n']
]);
