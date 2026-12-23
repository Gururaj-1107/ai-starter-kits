import {studio9} from './studio9.mjs';
const app='app.py, test_app.py', go='main.go, main_test.go', java='src/main/java/desk/Desk.java, check.py';
export const studio10=[
 {id:'buildpulse',name:'BuildPulse',storage:'runs.duckdb',port:8063,
 domain:'Continuous integration',workflow:'Test stability',
 keywords:'continuous integration ci flaky tests instability reruns duration regression pipelines builds failures',
 description:'Import CI results and spot inconsistent tests and slower builds.',
 design:'A local DuckDB ledger keyed by run and test. Compare consecutive durations in import order. Flag mixed outcomes for the same commit and test. Replaying identical rows does nothing.',
 example:'checkout · Flaky · +60 ms',sample:'Import the sample twice. Confirm two observations, a flaky checkout and a 60 ms increase. Reload to check persistence.',
 tasks:[['Filter the report by commit','Selecting a commit hides unrelated tests.',app+', index.html'],['Export the report as CSV','Include duration changes.',app],['Highlight slow tests','Mark runs above 500 ms.','index.html']]},
 {id:'trailscope',name:'TrailScope',storage:'trail.db',port:8064,genre:'Data & Reporting',
 domain:'Outdoor recreation',workflow:'Route analysis',keywords:'gps coordinates hiking elevation climb distance ascent trails route track latitude longitude',
 description:'Plot a hiking track and calculate cumulative distance and elevation gain offline.',
 design:'Store one validated CSV track in SQLite. Use spherical distances and sum positive climbs. The chart is a local coordinate plot without maps or network lookups.',
 example:'3 points · 35 m ascent',sample:'Plot the sample, inspect point 2, reload and confirm 35 m ascent. Reject an out-of-range latitude.',
 tasks:[['Calculate total descent','Show 15 m descent on the sample.',app+', index.html'],['Reverse the track','Swap start and finish while preserving distance.',app],['Highlight the highest point','Mark the first peak on the chart.','index.html']]},
 {id:'rankroom',name:'RankRoom',storage:'votes.db',port:8095,genre:'Education',
 domain:'Group decisions',workflow:'Ranked choice',keywords:'ranked choice ballots votes voting runoff election preferences elimination tally poll',
 description:'Rank three club activities, prevent duplicate ballots and follow each runoff round.',
 design:'Local classroom demonstration with three fixed options. Each participant code can vote once. Stop on a tied elimination. Codes are not identity verification. Unsuitable for binding elections.',
 example:'Chess wins · 1 ballot',sample:'Submit the default ballot. Check Chess wins. Repeat the code to confirm rejection. Reload to see the persisted tally.',
 tasks:[['Report winning margin in the tally','Show the gap between first and second each round.',go+', index.html'],['Allow partial ballots','Handle exhausted rankings explicitly.',go],['Show percentages','Round shares to one decimal.','index.html']]},
 {id:'parcelrelay',name:'ParcelRelay',storage:'parcelrelay Docker volume',port:8090,
 domain:'Logistics',workflow:'Parcel tracking',keywords:'tracking shipments parcel scans sorting delivery exception transit logistics courier',
 description:'Scan parcels through a delivery route, handle exceptions and keep an ordered event history.',
 design:'A local PostgreSQL database on port 55437 locks one parcel per transaction. Repeated event IDs are safe. Delivered parcels are final. Use docker compose down to retain the volume.',
 example:'BOX-1 · Received',sample:'Record Received for BOX-1, then Transit, Exception, Transit and Delivered. Restart and search BOX-1. Run python check.py with the service running to exercise concurrent scans.',
 tasks:[['Add a scan location','Return the location for each accepted scan.',java+', src/main/resources/schema.sql'],['Add a returned state','Only allow returns from exception.',java],['Show elapsed shipping time','Use first and last scan times.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio9[i],...kit,preview:false}));
