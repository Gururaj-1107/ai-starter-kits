import {studio11} from './studio11.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio12=[
 {id:'schemaguard',name:'SchemaGuard',storage:'quality.duckdb',port:8067,
 domain:'Data engineering',workflow:'Quality checks',keywords:'schema validation drift columns duplicate keys nulls missing values data quality contract dataset',
 description:'Validate an incoming CSV against a column contract before importing it into another application.',
 design:'Define required columns and a unique key. Validate integer, date and text values. Count missing cells, extra columns and repeated nonempty keys. DuckDB retains the latest report without row contents.',
 example:'1 duplicate · 1 missing cell',sample:'Validate the example. Check for one duplicate and one missing value. Download the report, reload and verify the same counts.',
 tasks:[['Allow optional columns in validation','Missing optional values pass without hiding required failures.',py],['Report failing row numbers','Return line numbers for invalid typed values without exposing cell data.',py],['Add a scorecard','Highlight blocked imports above the report.','index.html']]},
 {id:'localeflow',name:'LocaleFlow',storage:'translations.db',port:8068,genre:'Developer Tools',
 domain:'Internationalization',workflow:'Translation QA',keywords:'localization i18n translations multilingual json locale keys placeholders strings translation',
 description:'Review multilingual JSON dictionaries for missing keys and broken placeholders.',
 design:'The base and target locales use flat key to text dictionaries. Compare brace placeholders including repeated names. Keep drafts by locale in SQLite. Export only complete matching dictionaries.',
 example:'1 missing · 1 placeholder mismatch',sample:'Compare the example. Fix the name placeholder and add the missing cancel key. Save again and export the target locale.',
 tasks:[['Support nested translation keys','Compare nested leaves without collisions.',py],['Allow plural form groups','Check all required plural variants.',py],['Add a progress meter','Display completed translations as a percentage.','index.html']]},
 {id:'pipelineforge',name:'PipelineForge',storage:'pipeline.db',port:8097,genre:'Developer Tools',
 domain:'Build engineering',workflow:'Pipeline simulation',keywords:'DAG critical path task dependencies graph build pipeline scheduling duration parallelism cycle',
 description:'Model dependent tasks, reject cycles and calculate an ideal parallel build schedule.',
 design:'Enter a task, duration in minutes and prerequisite names on each line. Simulate unlimited parallel workers. The server stores the last valid graph in SQLite and never executes commands.',
 example:'Critical path · 12 min',sample:'Simulate the sample, compare parallel test and lint steps, then introduce a cycle. Reload to recover the last valid schedule.',
 tasks:[['Report slack on each task','Critical steps have zero available slack.',go],['Limit worker concurrency','Queue ready tasks when all workers are occupied.',go],['Draw the schedule','Render start and end times as labeled bars.','index.html']]},
 {id:'quotahub',name:'QuotaHub',storage:'quotahub Docker volume',port:8092,genre:'Developer Tools',
 domain:'API operations',workflow:'Quota reservations',keywords:'quota usage metering reservations api credits consumption limits expiry holds units allocation',
 description:'Reserve API credits, commit usage and release expired holds without overspending.',
 design:'Local simulator with 100 units per workspace. PostgreSQL on port 55439 serializes reservations per workspace. Holds expire after a configurable interval. Keep request IDs unique per workspace. No real API calls or billing. Use docker compose down to retain the volume.',
 example:'DEMO · held 25',sample:'Reserve 25 units, try the same request again, then commit. Verify 75 available and 25 consumed after restarting. Run python check.py while the server runs.',
 tasks:[['Configure the workspace quota','Refuse a limit below existing commitments.',java+', src/main/resources/schema.sql'],['Return a usage timeline','Show reservation and commit times in order.',java],['Add a usage gauge','Distinguish reserved and committed units.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio11[i],...kit}));
