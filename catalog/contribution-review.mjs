import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createCatalog} from './engine.mjs';
import {reviewContext} from './handoff.mjs';

const words=text=>new Set(text.toLowerCase().match(/[a-z0-9]{4,}/g));
function overlap(a,b){
 const left=words(a),right=words(b);
 return [...left].filter(w=>right.has(w)).length/Math.max(1,new Set([...left,...right]).size);
}
const read=p=>readFileSync(p,'utf8');
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const fixtures=JSON.parse(read('tests/benchmark-fixtures.json')).fixtures;
const history=execFileSync('git',['log','-100','--format=commit %h %cs','--name-only','--','*.mjs','*.tsx','*.sql'],{encoding:'utf8'}).split(/^commit /m).slice(1);
const idFilter=process.argv.slice(2).find(x=>!x.startsWith('--'));
if(idFilter&&!catalog.templates.some(t=>t.id===idFilter))throw Error('Choose a registered starter ID.');
const scores=JSON.parse(read('catalog/quality-scorecards.json')).starters;
const output=[];
for(const t of catalog.templates){
 if(idFilter&&idFilter!==t.id)continue;
 const sources=t.files.map(f=>f.source).filter(path=>path.startsWith(t.id+'/'));
 const activity=history.filter(item=>item.split('\n').some(p=>sources.includes(p))).slice(0,3).map(item=>item.split('\n')[0]);
 const similar=catalog.templates.filter(x=>x!==t&&overlap(t.description,x.description)>=0.35).map(x=>x.id);
 const feedback=[];
 if(!fixtures.some(f=>t.configurations.some(c=>c.id===f.configuration)))feedback.push('Add a first-change fixture.');
 if(!activity.length)feedback.push('Review history outside this checkout or in the PR.');
 if(similar.length)feedback.push('Explain how the workflow differs from '+similar.join(', ')+'.');
 const presets=t.configurations.map(({id})=>{
  const r=catalog.resolve(id);
  const licenses=r.modules.map(m=>m.provenance?.license).concat(r.features.map(f=>f.license));
  if(licenses.some(l=>!l))feedback.push('Check dependency provenance for '+id);
  const tests=[...new Set(reviewContext(r).flatMap(x=>x.tests))];
  if(!tests.length)feedback.push('Map a workflow regression for '+id);
  return {id,licenses:[...new Set(licenses)],tests,features:r.features.map(f=>f.id)};
 });
 const reviewed=scores[t.id]?.report?.reviewedOn;
 const contributors=execFileSync('git',['log','-30','--format=%aN','--',t.id+'/'],{encoding:'utf8'}).split(/\r?\n/).filter(Boolean);
 output.push({id:t.id,version:t.version,reviewed,contributors:[...new Set(contributors)],activity,similar,presets,feedback});
}
if(process.argv.includes('--pr')){
 if(!idFilter)throw Error('Choose one starter to prepare a PR summary.');
 const [r]=output;
 console.log(['## '+r.id+' '+r.version,'','Editorial review date '+(r.reviewed??'pending'),
 'Recent authors from Git (confirm maintainers separately) '+(r.contributors.join(', ')||'unknown'),
 'Recent commits '+(r.activity.join(', ')||'unavailable'),'',
 ...r.presets.map(p=>'- '+p.id+' / declared licenses '+p.licenses.join(', ')+' / check '+p.tests.join(', ')),
 ...r.feedback.map(note=>'- [ ] '+note),
 '- [ ] Document the original workflow and attach a sample screenshot.',
 '- [ ] Review licenses, migrations and storage limits.',
 '- [ ] Attach the CI run, clean ZIP results and demo challenge evidence.'].join('\n'));
}else console.log(JSON.stringify({version:1,scope:'Repository metadata and recent source history only. Inspect licenses and CI evidence separately. No submitted code executed.',output},null,2));
