import {readChecks,fingerprint,checkpoint,documentation} from './checkpoints.mjs';
import {sha256} from './project-version.mjs';
import {analyzeSections} from './sections.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {kits} from '../kits/catalog.mjs';
import {buildKit} from '../kits/export.mjs';
import {stampKit,inspectKit,followup,eligible,suggest} from './portable.mjs';
import {inputTokens} from './tokenizer.mjs';
import {inspectArchive} from './project-import.mjs';
import {archiveProject} from './archive.mjs';
import {fit} from './fit.mjs';
import {createCatalog} from '../catalog/engine.mjs';
import {parseProjectBrief,recommendProject} from '../catalog/recommend-project.mjs';

const read=p=>readFileSync(p,'utf8').replaceAll('\r\n','\n');
import {assess} from './project-evidence.mjs';
const catalog=createCatalog(JSON.parse(read('catalog/catalog.json')));
const cases=read('tests/fit-cases.txt').trim().split('\n').concat([
 'survey|compare anonymous survey ratings by group in Python',
 'seatflow|Java concert seat holds',
 'hooks|Go webhook receiver',
 'logscope|Python logs grouped by service severity',
 'booking|Java inspection scheduling',
 'reconcile|Python reconcile ledger transactions',
 'verify|Go release artifact integrity',
 'charge|Java charging station queue without Docker',
 'solar|Python solar panel analysis',
 'survey|FastAPI questionnaire distribution',
 'seatflow|Spring seat reservations',
 'hooks|local webhook payloads'
]);
const scenarios={
 transit:['bus departures after midnight','GTFS stops','rail timetable frequency'],
 campusgrid:['college room capacity','class teacher conflicts','timetable solver'],
 returns:['retail refunds','restock merchandise','approve returns'],
 queueforge:['background jobs','retry worker','queue backoff'],
 survey:['survey ratings','questionnaire responses','cohort distribution'],
 logscope:['logs by service','error severity','timeout patterns'],
 demand:['forecast demand','sales forecasting','inventory prediction'],
 route:['delivery routes','vehicle routing','fleet optimization'],
 forge:['PDF merge','document pages','PDF split'],
 reconcile:['bank statements','ledger reconcile','transaction matching'],
 solar:['solar panels','solar yield','solar energy'],
 seatflow:['seat holds','concert venue','theatre reservations'],
 booking:['inspection desk','inspection slots','inspection bookings'],
 charge:['charging station','EV queue','charging tickets'],
 hooks:['webhook replay','event receiver','webhook payloads'],
 verify:['artifact integrity','release checksums','verify manifest']
};
for(const [id,topics] of Object.entries(scenarios)){
 const kit=kits.find(k=>k.id===id);
 const language=kit.stack.split(' ')[0];
 const other=language==='Python'?'Go':'Python';
 for(const topic of topics){
  cases.push(id+'|'+topic+' in '+language+' without '+other,
             id+'|'+language+' or '+other+' for '+topic+' at a hackathon');
 }
}
assert.ok(cases.length>=300);
cases.push(...read('tests/studio8-briefs.txt').trim().split('\n'));
const originalCount=cases.length;
const additional=read('tests/studio9-briefs.txt').trim().split('\n');
assert.equal(new Set(additional).size,96);
cases.push(...additional,'buildpulse|Python flaky test duration CI','rankroom|Go ranked choice ballot','trailscope|GPS elevation trail','parcelrelay|Java shipment parcel scans');
for(const [id,queries] of Object.entries({
 splitcircle:['splitcircle','shared bills','roommate settlement','unequal expenses','split expenses','housemate balances'],
 gridwise:['gridwise','electricity tariff','peak kwh','offpeak usage','tariff comparison','electricity rates'],
 debateflow:['debateflow','debate standings','debate judging','debate pairings','debate ballots','round robin debates'],
 calibratrack:['calibratrack','calibration overdue','equipment inspection schedule','calibration intervals','calibration history','instrument calibration'],
 labreserve:['labreserve','campus lab reservation','equipment maintenance blocks','microscope reservation','campus lab equipment','lab utilization conflict'],
 spendscope:['spendscope','monthly spending budget','merchant category mapping','spending transactions','merchant expenses','monthly expense reports'],
 deploywatch:['deploywatch','deployment rollback timeline','release environment version','deployment failure history','rollback environment','deployment timeline'],
 stockbridge:['stockbridge','warehouse stock transfer','dispatch partial receipt','inventory transit reconciliation','stock transfers approval','warehouse dispatch'],
 shiftpilot:['shiftpilot','worker shift scheduling','staffing roster','workforce availability','shift coverage','shift overlaps'],
 dataclean:['dataclean','csv cleaning','csv cleanse','deduplicate csv','normalized csv cleanup','csv missing fields'],
 incidentdesk:['incidentdesk','service incident','oncall outages','incident escalation','outage severity','incident resolution'],
 fleetcare:['fleetcare','fleet mileage','vehicle maintenance','odometer servicing','fleet servicing','van mileage'],
 carbonscope:['carbonscope','carbon footprint','emissions factors','electricity consumption','carbon kwh','sustainability emissions'],
 examseat:['examseat','exam seating','examination halls','candidate seating','invigilation halls','classroom exam allocation'],
 rategate:['rategate','rate limiting','client throttling','quota burst','rate limiter','throttle window'],
 assetpulse:['assetpulse','depreciation schedule','asset retirement','maintenance salvage','equipment depreciation','asset useful life'],
 loglens:['loglens','request latency','p95 percentile','trace bottlenecks','slow endpoint','latency spans'],
 scholarflow:['scholarflow','scholarship deadlines','scholarship eligibility','tuition aid','bursary transcript','college scholarships'],
 webhookrelay:['webhookrelay','webhook simulator','replay deliveries','webhook sandbox','webhook attempts','simulate webhook payload'],
 grantledger:['grantledger','grant spending','nonprofit grants','grant expenditure','restricted funds','grant allocation'],
 stocksignal:['stock replenishment','reorder window','inventory restock','lead time stockout','DuckDB reorder','safety stock'],
 quizforge:['timed exams','quizforge','assessment attempts','Flask question bank','quiz scoring','timed practice tests'],
 jobqueue:['background worker','retry backoff','delayed jobs','Go job queue','dead letter retry','jobqueue'],
 invoiceflow:['line items invoice','outstanding balance','Java invoicing','invoice payments','partial receivables','invoiceflow'],
 wastewise:['waste diversion','recycling landfill','waste categories','DuckDB recycling','waste trends','compost waste'],
 accessmap:['accessibility directory','accessible venues','wheelchair access','Flask accessibility','venue observations','accessible locations'],
 roomsync:['meeting room booking','conference room reservation','overlap meeting rooms','Go meeting room','roomsync','room availability'],
 repairloop:['repair tickets','technician assignments','spare parts consumption','Java repair','workshop repair orders','repair history'],
 sensorpulse:['sensor telemetry','IoT missing intervals','sensor thresholds','Python sampling gaps','sensor anomaly detection','time series readings'],
 citedesk:['bibliography DOI','bibtex references','citation manager','research papers DOI','bibliographic citations','Flask bibliography'],
 pathgrid:['weighted maze','Dijkstra obstacles','grid pathfinding','Astar heuristic','Go shortest path grid','pathfinding lab'],
 cupcycle:['reusable cups','cup deposit checkout','container deposits','reusable packaging return','Java cup refund','circular economy containers'],
 variantlab:['conversion uplift','split test variants','conversion confidence intervals','ab testing conversion','Python conversion rates','variant experiment statistics'],
 museumtrail:['museum exhibits','gallery tour','visitor museum guide','exhibition curator','exhibition publishing','Flask exhibition'],
 processlab:['CPU scheduling','round robin quantum','sjf fcfs','Go cpu scheduler','process turnaround','operating system scheduling'],
 pricebook:['price history','sku pricing','price lists','versioned prices','effective dates pricing','Java pricebook'],
 schemaguard:['schema validation missing columns','Python schema drift','dataset quality contract','DuckDB nulls duplicate keys','missing values validation','quality checks schema'],
 localeflow:['translation placeholders','i18n locale keys','multilingual translation json','Python localization strings','Flask locale translation','translation QA missing keys'],
 pipelineforge:['pipeline critical path','Go DAG simulation','build task dependencies','cycle detection build pipeline','parallelism graph pipeline','Go critical path scheduling'],
 quotahub:['api credits usage','quota reservations','Java quota metering','api consumption limits','credits expiry holds','quota allocation PostgreSQL'],
 cohortlab:['monthly retention','Python subscriber cohorts retention','DuckDB active subscribers','cohort engagement by segment','subscription churn cohort','retention by acquisition month'],
 timebridge:['time zone overlap','remote meeting availability','timezone daylight saving','Python schedule meeting ics','availability calendar overlap','Flask timezone overlap'],
 cachelab:['cache eviction','LRU FIFO','cache hits misses','Go cache replay','simulate TTL capacity','caching eviction traces'],
 ledgercore:['trial balance','double entry journal','debit credit','Java accounting ledger','journal reversal','PostgreSQL ledger accounts']
}))cases.push(...queries.map(q=>id+'|'+q));
assert.equal(cases.length,768);
const misses=[];
for(const row of cases){
 const [id,brief]=row.split('|');
 const {requirements,setup}=parseProjectBrief(brief);
 const preferred=recommendProject(catalog,requirements,setup).suggestions.map(s=>s.template);
 const ranked=[...preferred,...catalog.templates.filter(t=>!preferred.includes(t)),...kits].map(t=>({id:t.id,...fit(brief,t)}))
  .filter(t=>t.allowed&&(t.score||preferred.some(x=>x.id===t.id))).map(t=>({...t,score:t.score+(preferred.some(x=>x.id===t.id)?12:0)}))
  .sort((a,b)=>b.score-a.score).slice(0,3);
 if(!ranked.some(t=>t.id===id)){misses.push(id);if(process.env.SHOW_MISSES)console.log('Miss',row,ranked.map(t=>t.id))};
}
console.log('Top three',cases.length-misses.length,'/',cases.length,misses);
assert.equal(originalCount,404);
assert.deepEqual(misses,[]);
for(const query of ['Rust without Docker','Python without Python','Java with Docker without Docker','Ruby or PHP']){
 assert.equal([...catalog.templates,...kits].filter(k=>fit(query,k).allowed).length,0,query);
}
assert.ok(!fit('Java without Docker',kits.find(k=>k.id==='seatflow')).allowed);
assert.ok(!fit('JavaScript',kits.find(k=>k.id==='charge')).allowed);

const anchors={splitcircle:'def balances',gridwise:'def report',debateflow:'func pair',calibratrack:'schedule()',labreserve:'def reservations',spendscope:'def report',deploywatch:'func rollback',stockbridge:'transfer(',shiftpilot:'def coverage',dataclean:'def clean_csv',incidentdesk:'func escalate',fleetcare:'schedule()',carbonscope:'def emissions',examseat:'def allocate',rategate:'func burst',assetpulse:'depreciation(',loglens:'def stats',scholarflow:'def matches',webhookrelay:'func retry',grantledger:'submit(',stocksignal:'def reorder',quizforge:'def attempt',jobqueue:'func retry',invoiceflow:'payment(',wastewise:'def diversion',accessmap:'def review',roomsync:'func reserve',repairloop:'assign(',sensorpulse:'def analyze',citedesk:'def add',pathgrid:'func search',cupcycle:'recordMovement(',variantlab:'def validate',museumtrail:'def publish',processlab:'func schedule',pricebook:'revise(',schemaguard:'def validate',localeflow:'def compare',pipelineforge:'func schedule',quotahub:'reserve(',cohortlab:'def report',timebridge:'def overlap',cachelab:'func replay',ledgercore:'journal(',buildpulse:'def report',trailscope:'def analyze',rankroom:'func tally',parcelrelay:'scan(',datalens:'def profile',captionflow:'def export',flagdock:'func enabled',reservestock:'reserve(',aquawatch:'def report',recalldeck:'def cards',bracketforge:'func record',tracebatch:'list()',transit:'def summary',campusgrid:'def solve',returns:'void decide',queueforge:'func (q *Queue) tick',
 logscope:'def patterns',survey:'def summary',seatflow:'refresh',hooks:'Payload',demand:'def analyze',
 route:'def analyze',forge:'def process',booking:'slots()',reconcile:'def compare',verify:'func verify',solar:'def dashboard',charge:'void arrive'};
const missing=[];
const unsafe=new Map([['secret.py','password="redacted"'],['.env','hidden'],['demo.py','api_key="sensitive"']]);
assert.equal(analyzeSections(unsafe,[...unsafe.keys()],'key','').blocked.length,3);
const rows=[];
for(const kit of kits){
 const source=p=>read(p==='LICENSE'?p:'kits/'+p.replace(/^[^/]+\/(layout|dashboard)\.py$/,'common/$1.py'));
 const base=buildKit(kit,source);
 const folder=await stampKit(kit,base);
 for(const release of ['6.0','7.0','8.0','9.0','10.0','11.0','12.0','13.0','14.0','15.0','16.0','17.0','18.0','19.0','20.0']){
  const prior=new Map(folder);
  const info=JSON.parse(folder.get('STARTER_BASELINE.json'));
  prior.set('STARTER_BASELINE.json',JSON.stringify({...info,release}));
  assert.deepEqual((await inspectKit(prior)).changes,[]);
 }
 const hashes=Object.fromEntries(await Promise.all(kit.files.map(async path=>[path,await sha256(base.get(path))])));
 const checks=kit.test.split('\n').filter(name=>!name.startsWith('docker ')).map(name=>({name,passed:true}));
 const proof=new TextEncoder().encode(JSON.stringify({version:2,kit:kit.id,checks,hashes}));
 assert.equal(await readChecks(kit,base,proof),'Passed');
 const opened={files:base,standalone:{kit}};
 assert.equal((await assess(opened,proof)).status,'Passed');
 assert.equal((await assess(opened,proof.subarray(0,9))).status,'Invalid');
 assert.equal((await assess(opened,new Uint8Array(150000))).status,'Invalid');
 assert.equal((await assess({...opened,files:new Map(base).set('added.js','1')},proof)).status,'Stale');
 const changed=new Map(base).set(kit.files[0],'changed');
 assert.equal(await readChecks(kit,changed,proof),'Stale');
 assert.notEqual(await fingerprint(base),await fingerprint(changed));
 const entry=checkpoint.parse({name:kit.name,version:1,key:kit.id,time:1,fingerprint:await fingerprint(base),progress:'',issues:'',decisions:'',next:'',team:'Solo',hours:'12',mode:'Academic',verification:'Unverified'});
 assert.equal(checkpoint.safeParse({...entry,source:'hidden'}).success,false);
 assert.equal(inspectArchive(archiveProject(documentation(entry,kit,base))).size,4);
 const archive=inspectArchive(archiveProject(folder));
 assert.deepEqual((await inspectKit(archive)).changes,[]);
 assert.equal((await inspectKit(base)).legacy,true);
 archive.set('new.py','pass');
 archive.set(kit.files[0],'modified');
 archive.delete(kit.files[1]);
 assert.deepEqual((await inspectKit(archive)).changes.map(c=>c.kind).sort(),['Added','Modified','Removed']);
 archive.set('.env','private');
 assert.ok(!eligible(archive).includes('.env'));
 assert.deepEqual(suggest(archive,'zzyyxx'),[]);
 for(const task of kit.tasks){
  const paths=task[2].split(', ');
  for(const p of paths)assert.ok(base.has(p),kit.id+' '+p);
  assert.deepEqual([...followup(kit,'',task[0],task[1],paths).keys()],['NEXT_TASK.md']);
 }
 const task=kit.tasks[0];
 const scratch=inputTokens(['Build a working project from scratch using',kit.stack,kit.description,kit.design,kit.sample,'Then implement',task[0],task[1]].join('\n'));
 const focus=['FIRST_PROMPT.md','AGENTS.md','PROJECT.md','prompts/task-1.md'].map(p=>base.get(p)).join('\n');
 const full=inputTokens([focus,...eligible(base).map(p=>base.get(p))].join('\n'));
 const focused=inputTokens(focus);
 const selected=inputTokens([focus,...task[2].split(', ').map(p=>base.get(p))].join('\n'));
 const analysis=analyzeSections(base,task[2].split(', '),task.slice(0,2).join(' '),focus);
 if(!analysis.packet.includes(anchors[kit.id]))missing.push(kit.id);
 if(process.env.TRACE_SELECTION)console.log(kit.id,analysis.result.filter(x=>x.checked).map(x=>x.label.slice(0,20)+':'+x.reason).join(' '));
 const sections=analysis.count;
 // JSON serializes rounded negative zero as 0. Keep the in-memory report identical.
 const sectionReduction=Math.round(100*(1-sections/full))+0;
 assert.ok(!analysis.blocked.length,kit.id);
 rows.push({id:kit.id,scratch,full,focused,selected,sections,sectionReduction,reduction:Math.round(100*(1-focused/full))});
}
assert.equal(fit('go to a classroom',kits.find(k=>k.id==='campusgrid')).allowed,true);
assert.equal(fit('Go or Java without Docker',kits.find(k=>k.id==='queueforge')).allowed,true);
assert.equal(fit('Exclude SQLite',kits.find(k=>k.id==='campusgrid')).allowed,false);
assert.equal(fit('exclude Docker',kits.find(k=>k.id==='returns')).allowed,false);
assert.equal(fit('without Java or go',kits.find(k=>k.id==='hooks')).allowed,false);
assert.ok(fit('Python · Optional Go',kits.find(k=>k.id==='aquawatch')).allowed);
assert.ok(!fit('Java with Docker without Docker',kits.find(k=>k.id==='tracebatch')).allowed);
assert.equal(fit('avoid Go',kits.find(k=>k.id==='hooks')).allowed,false);
assert.equal(fit('Python without SQLite',kits.find(k=>k.id==='campusgrid')).allowed,false);
const sorted=rows.map(row=>row.reduction).sort((a,b)=>a-b);
const median=(sorted[Math.floor((rows.length-1)/2)]+sorted[Math.floor(rows.length/2)])/2;
const original=rows.filter(r=>['logscope','survey','seatflow','hooks','demand','route','forge','booking','reconcile','verify','solar','charge'].includes(r.id)).map(r=>r.sectionReduction).sort((a,b)=>a-b);
const sectionMedian=(original[5]+original[6])/2;
const {correction}=await import('../community/review21.mjs');
const corrections=[];
for(const kit of kits.filter(k=>['splitcircle','gridwise','debateflow','calibratrack'].includes(k.id))){
 const [description,expected,paths]=kit.tasks[0];
 const issue={category:'Functionality',path:paths.split(', ')[0],description,expected,privateNote:'NEVER INCLUDE'};
 const message=correction([issue]);
 assert.ok(message.includes(issue.path)&&!message.includes(issue.privateNote));
 const focused=inputTokens(message);
 const full=inputTokens([message,...kit.files.map(p=>read('kits/'+kit.id+'/'+p))].join('\n'));
 assert.ok(focused<full);
 corrections.push({id:kit.id,focused,full});
}
const report={corrections,sectionMedian,scope:'o200k_base input only. Scratch is a short specification without source. Full includes eligible source and instructions. Focused includes instructions and file references only. Selected also includes the referenced source in full. Reduction compares focused with full. Section reduction compares instructions plus excerpts with full. Section median covers the original twelve cases. No agent execution.',median,rows};
const path='site/public/standalone-benchmark.json';
if(process.argv.includes('--write'))writeFileSync(path,JSON.stringify(report,null,2)+'\n');
else assert.deepEqual(JSON.parse(read(path)),report);
console.log({median,sectionMedian});console.log({missing});assert.deepEqual(missing,[]);assert.ok(sectionMedian>=55);
assert.ok(median>=70);
assert.equal(original.length,12);
