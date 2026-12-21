const python={runtime:'Python 3.13',test:'python -m unittest -v',genre:'Data & Reporting'};
export const studioKits=[
 {
  ...python,id:'logscope',name:'LogScope',stack:'Python / Streamlit / Polars',domain:'Observability',workflow:'Log analysis',keywords:'logs log severity timeout patterns errors incidents service analysis',
  description:'Find recurring service errors in CSV logs and export a filtered JSON report.',port:8502,storage:'In memory only',
  files:['app.py','analysis.py','test_analysis.py','requirements.txt'],run:'python -m streamlit run app.py --server.address 127.0.0.1 --server.port 8502',
  example:'orders · Timeout · 2 events',sample:'Select ERROR only. Check that two timeouts appear as one pattern. Download patterns.json.',
  design:'Streamlit passes redacted CSV to Polars for schema checks, filtering and grouping. No external logging provider.',
  tasks:[
   ['Filter by time range','Respect both endpoints and export the same interval.','analysis.py, app.py, test_analysis.py'],
   ['Normalize request IDs','Merge numeric request identifiers without losing severity.','analysis.py, test_analysis.py'],
   ['Add a service chart','Show counts using the active filters.','app.py, analysis.py']]
 },
 {
  ...python,id:'survey',name:'SurveyLab',stack:'Python / FastAPI / DuckDB',domain:'Research',workflow:'Survey analysis',keywords:'surveys survey responses satisfaction ratings questionnaire groups feedback cohort distribution',
  description:'Import anonymous survey answers and compare rating distributions across groups.',port:8051,storage:'responses.duckdb',
  files:['app.py','index.html','test_app.py','requirements.txt'],run:'python app.py',example:'Day · Mean 4 / 5 (2 responses)',
  sample:'Load the sample, compare Day and Night and export the JSON report. Restart to check persistence.',
  design:'FastAPI validates the whole CSV before a DuckDB transaction replaces the dataset. A local HTML dashboard renders aggregate results.',
  tasks:[
   ['Add median scores','Handle odd and even group sizes.','app.py, test_app.py, index.html'],
   ['Suppress small groups','Exclude groups under five from the API and export.','app.py, test_app.py'],
   ['Sort groups by score','Keep ties alphabetical.','index.html']]
 },
 {
  id:'seatflow',name:'SeatFlow',stack:'Java / Spring Boot / PostgreSQL',genre:'Events & Community',domain:'Ticketing',workflow:'Seat reservations',keywords:'seats seat tickets ticketing venue reservations holds theatre concert',
  description:'Hold seats for five minutes, confirm reservations and release cancelled tickets.',port:8086,storage:'seatflow Docker volume',runtime:'JDK 17, Maven 3.9 and Docker Compose',
  files:['pom.xml','compose.yaml','src/main/java/desk/Desk.java','src/main/resources/schema.sql','src/main/resources/application.properties','src/main/resources/static/index.html','check.py'],
  test:'docker compose up -d --wait\nmvn package',run:'mvn spring-boot:run',example:'A1 · Confirmed',
  sample:'Select A1, confirm and release. An unconfirmed hold expires in five minutes. On a fresh instance optionally run python check.py 8086 in another terminal. Stop with docker compose down.',
  design:'A single operator controls the Spring desk. PostgreSQL arbitrates competing holds with an atomic conditional insert and a unique seat key.',
  tasks:[
   ['Show remaining hold time','Display zero on expiry without allowing stale confirmation.','src/main/resources/static/index.html, check.py'],
   ['Add an occupancy report','Count confirmed seats and active holds separately.','src/main/java/desk/Desk.java, check.py'],
   ['Archive cancellations','Preserve the ticket ID before removal in one transaction.','src/main/java/desk/Desk.java, src/main/resources/schema.sql, check.py']]
 },
 {
  id:'hooks',name:'Webhook Inspector',stack:'Go / HTTP / JSON',genre:'Developer Tools',domain:'Event integration',workflow:'Webhook testing',keywords:'webhooks webhook payloads replay receiver events json local debug',
  description:'Capture synthetic JSON events locally, search payloads and replay the built-in fixture.',runtime:'Go 1.22 or later',port:8091,storage:'Last 50 events in memory',
  files:['go.mod','main.go','main_test.go','index.html'],test:'go test ./...',run:'go run .',example:'order.created · ID 42',
  sample:'Send the sample and replay it locally. Search for order.created. Restart to clear events.',
  design:'A loopback Go receiver validates JSON up to 16 KiB. Only timestamps and payloads are retained. Replay always posts a synthetic event to the same receiver.',
  tasks:[
   ['Show payload size','Display UTF-8 byte length for each event.','index.html'],
   ['Add a clear button','Remove only the current local history.','main.go, main_test.go, index.html'],
   ['Filter by event type','Handle missing event names without crashing.','index.html, main_test.go']]
 }
].map(kit=>({...kit,preview:true}));
