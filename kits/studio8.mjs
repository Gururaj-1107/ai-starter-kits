const python={runtime:'Python 3.13',files:['app.py','index.html','requirements.txt','test_app.py'],run:'python app.py',test:'python -m unittest -v'};
export const studio8=[
 {
  ...python,id:'aquawatch',name:'AquaWatch',port:8055,stack:'Python / FastAPI / DuckDB / Plotly',storage:'water.duckdb',
  genre:'Data & Reporting',domain:'Water utilities',workflow:'Water consumption analysis',
  keywords:'water meters meter daily usage anomalies consumption leaks litres spike utilities readings',
  description:'Import daily meter readings, flag unusual water consumption and export a JSON report.',
  design:'FastAPI validates CSV up to 256 KiB and 5,000 rows. DuckDB updates meter-day pairs atomically. Plotly runs locally. Flags compare with 3–7 preceding observations and cannot establish a leak.',
  example:'4 readings · 1 flagged',sample:'Import the example. North should show one flag at 195 L. Export the report and restart. Import again to check the same four readings remain.',
  tasks:[
   ['Configure the anomaly threshold','Keep a 150% default and recalculate flags for every meter.','app.py, test_app.py, index.html'],
   ['Filter the chart by meter','Export only the filtered readings.','index.html, app.py'],
   ['Identify missing days','List calendar gaps separately from abnormal readings.','app.py, test_app.py']]
 },
 {
  ...python,id:'recalldeck',name:'RecallDeck',port:8056,stack:'Python / Flask / SQLite',storage:'cards.db',
  genre:'Education',domain:'Language learning',workflow:'Spaced repetition',
  keywords:'study flashcards revision cards vocabulary deck memorization recall spaced practice repetition quiz',
  description:'Create flashcards, review due questions and schedule the next revision from recall outcomes.',
  design:'Flask and SQLite track due dates using server local time. A miss returns tomorrow. A hit doubles the previous interval with a minimum of two and maximum of 90 days. Stale reviews are rejected.',
  example:'1 reviews · 1 remembered',sample:'Add the sample card. Reveal Tokyo and choose Remembered. The review count increments and no cards are due. Restart to check the count.',
  tasks:[
   ['Add a weekly review forecast','Group cards by due day including empty days.','app.py, index.html, test_app.py'],
   ['Group cards by subject','Review one subject without rescheduling other cards.','app.py, test_app.py'],
   ['Display accuracy','Handle a new deck without dividing by zero.','index.html']]
 },
 {
  id:'bracketforge',name:'BracketForge',port:8093,stack:'Go / HTTP / SQLite',storage:'cup.db',
  runtime:'Go 1.22 or later',genre:'Events & Community',domain:'Sports',workflow:'Tournament brackets',
  keywords:'tournament knockout bracket teams playoffs champions matches rounds elimination seeds sports esports',
  description:'Seed a knockout tournament, record winners and generate each round through the final.',
  files:['go.mod','main.go','main_test.go','index.html'],test:'go mod tidy\ngo test ./...',run:'go run .',
  design:'One tournament per database. SQLite transactions lock in results and advance only complete rounds. Seed order determines pairing. Team names must be unique and at most 48 bytes. Back up cup.db with the server stopped before starting a new tournament.',
  example:'Champion · Orbits',sample:'Create the four-team bracket. Advance Orbits and Wolves. Select Orbits in the final and check the champion after restart.',
  tasks:[
   ['Record a match score','Reject a draw and advance the higher score exactly once.','main.go, main_test.go, index.html'],
   ['Add printable brackets','Include each winner and remaining fixtures.','index.html'],
   ['Support a third-place match','Keep consolation results separate from the final.','main.go, main_test.go']]
 },
 {
  id:'tracebatch',name:'TraceBatch',port:8088,stack:'Java / Spring Boot / PostgreSQL',storage:'tracebatch Docker volume',
  runtime:'JDK 17, Maven 3.9 and Docker Compose',genre:'Operations',domain:'Supply chain',workflow:'Batch traceability',
  keywords:'batch lot recall traceability tracking product supplier shipments destination supply chain food lots',
  description:'Trace supplier lots to destinations, simulate recalls and prevent additional shipments.',
  files:['pom.xml','compose.yaml','src/main/java/desk/Desk.java','src/main/resources/schema.sql','src/main/resources/application.properties','src/main/resources/static/index.html','check.py'],
  test:'docker compose up -d --wait\nmvn package',run:'mvn spring-boot:run',
  design:'Spring transactions lock the batch while shipping. PostgreSQL retains one shipment per destination and batch. Two synthetic suppliers are seeded. A simulation only.',
  example:'LOT-42 · City Store × 20',sample:'Register LOT-42. Record 20 units at City Store and simulate a recall. A shipment to a new site should fail. Run python check.py 8088 while running for integration checks. Stop with docker compose down.',
  tasks:[
   ['Search batches by supplier','Filter the list and include only related shipments.','src/main/java/desk/Desk.java, src/main/resources/static/index.html, check.py'],
   ['Export the recall timeline','Include UTC timestamps and each affected site.','src/main/java/desk/Desk.java, check.py'],
   ['Add shipment acknowledgments','Accept only one acknowledgment per shipment.','src/main/java/desk/Desk.java, src/main/resources/schema.sql, check.py']]
 }
].map(kit=>({...kit,preview:true}));
