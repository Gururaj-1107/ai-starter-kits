import {studio11} from './studio11.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio14=[
 {id:'sensorpulse',name:'SensorPulse',storage:'pulse.duckdb',port:8071,
 domain:'IoT monitoring',workflow:'Sensor diagnostics',keywords:'sensor telemetry missing intervals anomaly detection readings sampling gaps thresholds time series IoT',
 description:'Find missing sensor readings and threshold violations in timestamped telemetry.',
 design:'Use CSV with second,value columns and ascending whole seconds aligned to the sampling period. The bounds are inclusive. DuckDB keeps the latest aggregate results. No raw readings are saved.',
 example:'1 missing · 2 outside range',sample:'Analyze the four sample readings. Expect one missing interval and two outliers. Download the CSV report, then try a duplicate second. Reload to confirm the last valid result.',
 tasks:[['Show anomaly runs','Group consecutive readings without crossing a missing interval.',py],['Compare batches','Keep two summaries without saving raw measurements.',py],['Chart gaps','Render missing periods on a labeled timeline.','index.html']]},
 {id:'citedesk',name:'CiteDesk',storage:'references.db',port:8072,
 domain:'Academic writing',workflow:'Bibliography management',keywords:'bibliography citations bibliographic DOI bibtex references papers citation manager research collection',
 description:'Organize research papers by collection, reject duplicate DOIs and export BibTeX.',
 design:'Local personal library. DOI matching ignores case and doi.org prefixes. A paper belongs to one collection and duplicate identifiers are blocked across the library. Metadata is entered manually.',
 example:'Saved 1 reference',sample:'Save the example. Retry the DOI with uppercase letters and expect a duplicate warning. Reload and export the collection as BibTeX.',
 tasks:[['Add a paper to multiple collections by DOI','Removing a collection keeps the paper.',py],['Add author search','Support case-insensitive fragments without altering saved titles.',py],['Add inline editing','Keep the original record after a duplicate DOI error.','index.html']]},
 {id:'pathgrid',name:'PathGrid',storage:'grids.db',port:8099,
 domain:'Algorithms',workflow:'Pathfinding lab',keywords:'pathfinding maze grid dijkstra astar shortest path obstacles weighted graph heuristic',
 description:'Draw obstacles and weighted cells, then compare Dijkstra and A* on the same grid.',
 design:'Four-direction movement charges the cost of entering a cell. Start at the top left and finish at the bottom right. A* uses Manhattan distance and both algorithms report expanded cells. SQLite saves the latest grid.',
 example:'Minimum cost 6',sample:'Compare paths on the sample. Expect cost 6. Block both neighbors of the start and check the no-route result. Reset the example and run again before reloading.',
 tasks:[['Allow diagonal steps in grid search','Prevent cutting the corner of blocked cells.',go],['Choose custom endpoints','Reject a blocked start or goal.',go],['Animate explored cells','Offer a reduced-motion option.','index.html']]},
 {id:'cupcycle',name:'CupCycle',storage:'cupcycle Docker volume',port:8102,
 domain:'Circular economy',workflow:'Container deposits',keywords:'reusable cup checkout deposits return refund packaging container circular economy sustainability',
 description:'Check reusable cups out and back in with a simulated deposit ledger.',
 design:'Use anonymous tags and a fixed simulated deposit of 200 cents. PostgreSQL on port 55441 locks one container per transaction and records movements. No real money or personal information. Use docker compose down to retain the volume.',
 example:'CUP-1 · 200 cents held',sample:'Check out CUP-1 and reload. Return it to release the deposit. A second return must be rejected. Run python check.py against a disposable database with the server running.',
 tasks:[['Record damaged returns in the cup movement ledger','Require a reason before withholding a deposit.',java+', src/main/resources/schema.sql'],['Add station totals','Group outstanding deposits by station without double counting.',java],['Filter the ledger','Filter movements by date without changing the current balance.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio11[i],...kit}));
