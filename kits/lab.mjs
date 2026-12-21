const python={runtime:'Python 3.13',test:'python -m unittest -v',run:'python app.py',
 files:['app.py','test_app.py','index.html','requirements.txt']};
export const lab=[
 {
  ...python,id:'transit',name:'TransitLens',stack:'Python / FastAPI / DuckDB / Plotly',genre:'Data & Reporting',
  domain:'Public transport',workflow:'GTFS departures',keywords:'bus railway rail transit routes stops timetable departure stations service schedule frequency gtfs transport',
  description:'Analyze hourly service frequency across routes and stops, including after midnight.',port:8053,storage:'schedule.duckdb',
  example:'Blue · Central · 23:00 — 2',sample:'Import the timetable. Check two departures at Central and one at Park after midnight. Export the report as JSON.',
  design:'Use a single service day. Paste CSV tables up to 5,000 rows each. Times use HH:MM:SS through 47:59:59. FastAPI validates references before a DuckDB transaction. The chart uses local Plotly.',
  tasks:[
   ['Filter departures by route','Keep the hourly chart and exported counts in sync.','app.py, index.html, test_app.py'],
   ['Flag long service gaps','Handle overnight departures without resetting the hour.','app.py, test_app.py'],
   ['Export busiest stops','Rank by total departures with stable ties.','app.py, test_app.py']]
 },
 {
  ...python,id:'campusgrid',name:'CampusGrid',stack:'Python / FastAPI / OR-Tools / SQLite',genre:'Education',
  domain:'Academic scheduling',workflow:'Class timetable',keywords:'college schedule courses room rooms capacity faculty teacher class timetable solver scheduling university',
  description:'Solve room and teacher clashes with capacity limits and manually locked class slots.',port:8054,storage:'timetable.db',
  example:'Slot 2 · Math · Ada / Hall',sample:'Solve the sample and export CSV. Lock Art to slot 2 and solve again. The conflict should preserve the previous result.',
  design:'One row per course with a fixed teacher and room. Use consistent room capacities. CP-SAT tries up to 100 courses for two seconds before SQLite saves a feasible snapshot.',
  tasks:[
   ['Add teacher blackout slots','The solver must reject a conflicting locked class.','app.py, test_app.py'],
   ['Save named schedules','Restore two distinct schedules across restarts.','app.py, index.html, test_app.py'],
   ['Highlight invalid rows','Show the first invalid course without losing the form.','app.py, index.html']]
 },
 {
  id:'returns',name:'ReturnFlow',stack:'Java / Spring Boot / PostgreSQL',genre:'Commerce',
  domain:'Retail',workflow:'Product returns',keywords:'refunds refund restock returns ecommerce tickets retail merchandise inventory order',
  description:'Reserve return quantities and approve or reject requests with an audit trail and simulated refunds.',port:8087,
  storage:'returns Docker volume',runtime:'JDK 17, Maven 3.9 and Docker Compose',
  files:['pom.xml','compose.yaml','src/main/java/desk/Desk.java','src/main/resources/schema.sql','src/main/resources/application.properties','src/main/resources/static/index.html','check.py'],
  test:'docker compose up -d --wait\nmvn package',run:'mvn spring-boot:run',example:'1 unit approved · $12.50',
  sample:'Request one BLUE unit. Approve and check $12.50 and one restocked unit. Run python check.py 8087 on a fresh TEST order. Stop with docker compose down.',
  design:'PostgreSQL conditional updates reserve stock and prevent duplicate decisions. Spring transactions record every action. No actual payments.',
  tasks:[
   ['Record a reason for each rejection','Reject empty reasons and save the reason with the event.','src/main/java/desk/Desk.java, src/main/resources/schema.sql, check.py'],
   ['Display the event history','List only events for the selected ticket.','src/main/resources/static/index.html'],
   ['Summarize approved refunds','Count each approved ticket once in integer cents.','src/main/java/desk/Desk.java, check.py']]
 },
 {
  id:'queueforge',name:'QueueForge',stack:'Go / HTTP / SQLite',genre:'Developer Tools',
  domain:'Background processing',workflow:'Job queue',keywords:'queue worker background jobs retries processing tasks idempotent scheduler retry backoff',
  description:'Queue idempotent text jobs with bounded retries, cancellation and restart recovery.',runtime:'Go 1.22 or later',
  port:8092,storage:'jobs.db',files:['go.mod','main.go','main_test.go','index.html'],test:'go mod tidy\ngo test ./...',run:'go run .',
  example:'demo-1 · done · 1 attempts · HELLO',sample:'Queue demo-1 twice. One job completes. Use another key to simulate failure. Watch three attempts or cancel during backoff.',
  design:'Run only one process per SQLite file. The Go worker claims jobs atomically and requeues interrupted work on startup. Only built-in text operations are allowed. Counts cover the latest 100 jobs.',
  tasks:[
   ['Add a retry action for failed jobs','Reject retries for queued, done and cancelled jobs.','main.go, main_test.go'],
   ['Show next retry time','Hide the countdown once the job completes.','main.go, index.html'],
   ['Add a lowercase operation','Preserve key conflict checks for different operations.','main.go, main_test.go']]
 }
].map(k=>({...k,preview:true}));
