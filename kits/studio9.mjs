const python={runtime:'Python 3.13',files:['app.py','test_app.py','index.html','requirements.txt'],test:'python -m unittest -v',run:'python app.py'};
const java='src/main/java/desk/Desk.java',ui='src/main/resources/static/index.html';
export const studio9=[
 {...python,id:'datalens',name:'DataLens',stack:'Python / FastAPI / DuckDB',port:8061,storage:'profiles.duckdb',
  genre:'Data & Reporting',domain:'Data quality',workflow:'CSV profiling',
  keywords:'csv profiling quality schema duplicates columns missing values nulls tabular data datasets integrity headers comparison',
  description:'Profile a CSV, count missing values and duplicate rows, compare column names with the previous import and download JSON.',
  design:'Keep the latest aggregate profile in DuckDB. Trim fields and compare complete rows. Use unique headers, up to 40 columns, 2,000 rows and 100,000 characters. Schema comparison covers names only.',
  example:'4 rows · 1 duplicate',sample:'Analyze the sample CSV. Check four rows and one duplicate. Export JSON, rename region to zone and analyze again. Check the added and removed columns after restart.',
  tasks:[
   ['Compute a missing value ratio per column','Show missing rates in the profile and JSON report, including zero missing values.','app.py, test_app.py, index.html'],
   ['Compare the previous row count','Report a change after a second import.','app.py, test_app.py'],
   ['Sort the column list','Toggle descending order by missing count.','index.html']]
 },
 {...python,id:'captionflow',name:'CaptionFlow',stack:'Python / Flask / SQLite',port:8062,storage:'captions.db',
  genre:'Education',domain:'Media accessibility',workflow:'Subtitle editing',
  keywords:'captions captioning subtitle subtitles timing timestamps cues overlap video srt webvtt vtt transcripts',
  description:'Import, edit and search SRT or WebVTT subtitles, catch timing overlaps and export the corrected track.',
  design:'Store one track in SQLite. Use plain UTF-8 cues, 500 maximum, 250 KB per file. Strictly increasing, non-overlapping times. Rich cue settings and style blocks are unsupported. Each successful save replaces the previous track.',
  example:'2 cues · No overlaps',sample:'Validate and save the sample. Find workshop. Change the second start to overlap the first and confirm rejection. Restore the timestamp, export VTT and reload.',
  tasks:[
   ['Shift all timestamps by a fixed offset','Reject negative start times and preserve cue duration in export.','app.py, test_app.py, index.html'],
   ['Find long captions','List every cue longer than 80 characters.','index.html'],
   ['Preview the next cue','Move forward without saving changes.','index.html']]
 },
 {id:'flagdock',name:'FlagDock',stack:'Go / HTTP / SQLite',port:8094,storage:'flags.db',runtime:'Go 1.22 or later',
  genre:'Developer Tools',domain:'Release engineering',workflow:'Feature flag rollout',
  keywords:'feature flags toggles rollout percentages environments releases users gradual deployments changes',
  description:'Configure feature flags per environment, evaluate stable cohorts and review rollout history.',
  design:'Append rollout events to SQLite and evaluate deterministic buckets from environment, flag key and sample user ID. The newest event wins. Test and production are local labels. Flags are not authorization checks.',
  files:['main.go','main_test.go','go.mod','index.html'],test:'go mod tidy\ngo test ./...',run:'go run .',
  example:'guest-01 · Enabled',sample:'Save a 100% test rollout. Confirm guest-01 is enabled. Switch to production and evaluate to see disabled. Restart to check test history.',
  tasks:[
   ['Preview the rollout bucket','Show the stable user bucket with its enabled decision.','main.go, main_test.go, index.html'],
   ['Restore an earlier rollout','Append a new event without changing old history.','main.go, main_test.go'],
   ['Compare environments','List both current percentages for the selected key.','main.go, index.html']]
 },
 {id:'reservestock',name:'ReserveStock',stack:'Java / Spring Boot / PostgreSQL',runtime:'JDK 17, Maven 3.9 and Docker Compose',port:8089,storage:'reservestock Docker volume',
  genre:'Operations',domain:'Equipment rental',workflow:'Concurrent inventory holds',
  keywords:'overselling stock hold holds reserve reservations inventory equipment quantities concurrent rental temporary cancellation expiry equipment allocation',
  description:'Place temporary inventory holds, prevent overselling, release expired quantities and cancel reservations.',
  design:'PostgreSQL locks one product row per reservation. Active holds reduce available units until cancellation or expiry. Two seeded SKUs. Keep the local Docker database on port 55436. Stop with docker compose down to preserve the volume.',
  files:['pom.xml','compose.yaml',java,'src/main/resources/schema.sql','src/main/resources/application.properties',ui,'check.py'],
  test:'docker compose up -d --wait\nmvn package',run:'mvn spring-boot:run',
  example:'CAMERA · 8 available',sample:'Reserve two CAMERA units, restart before expiry and confirm eight available. Cancel to restore ten. With no LIGHT holds run python check.py in another terminal for concurrent requests, cancellation and expiry.',
  tasks:[
   ['Limit the maximum hold duration by product','Reject a LIGHT hold above ten minutes, preserving CAMERA rules.',java+', check.py, '+ui],
   ['Display time remaining','Count down each active hold and refresh when it expires.',ui],
   ['Show expired reservations','Return expired holds separately without reducing availability.',java+', check.py']]
 }
].map(kit=>({...kit,preview:true}));
