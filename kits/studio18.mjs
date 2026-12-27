import {studio17} from './studio17.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio18=[
 {id:'carbonscope',name:'CarbonScope',port:8079,storage:'carbon.duckdb',domain:'Sustainability',workflow:'Resource accounting',
 keywords:'carbonscope emission emissions resource footprint carbon electricity factors kwh consumption sustainability',
 description:'Record electricity, fuel and water consumption, adjust emission factors and export monthly estimates.',
 design:'Enter a factor in kg CO2e per selected unit. Sample factors are illustrative. Each measurement preserves its factor. Use the monthly totals to compare periods.',
 sample:'Record 100 kWh at 0.4 kg per kWh. Confirm 40 kg, then export CSV and record another month.',example:'Total 40.00 kg CO2e',
 tasks:[['Group emissions by resource','Report totals per resource and month.',py],['Add emission factor provenance','Preserve the source with each reading.',py],['Compare monthly totals','Highlight changes from the preceding month.','index.html']]},
 {id:'examseat',name:'ExamSeat',port:8081,storage:'seats.db',genre:'Education',domain:'Campus logistics',workflow:'Exam seating',
 keywords:'examseat seating examination exam invigilation halls student capacity classroom seat allocation roster',
 description:'Allocate candidates across examination halls and reject capacity or simultaneous seat conflicts.',
 design:'Each session is a time slot. Unique candidate IDs and seat numbers prevent double booking in the same slot. Enter room names and capacities as Hall:count. Use fictional IDs.',
 sample:'Allocate three candidates across two halls. Try allocating a duplicate candidate in the same slot. Check that the original plan remains.',example:'3 candidates seated',
 tasks:[['Allocate seats in alternating rooms','Distribute candidates evenly while respecting room capacity.',py],['Allow cancellations','Release only the selected seat.',py],['Print room lists','Group seat numbers by hall.','index.html']]},
 {id:'rategate',name:'RateGate',port:8103,storage:'limits.db',domain:'API design',workflow:'Quota simulation',
 keywords:'rategate throttle throttling burst quota limiting client rate limiter simulated window fixed requests',
 description:'Simulate API limits for multiple clients, replay request bursts and compare accepted and denied totals.',
 design:'A local fixed-window simulation. Each client chooses its quota and window on first use. Advance simulated seconds to refill. No external requests are made.',
 sample:'Submit a five-request burst against a quota of three. Confirm two denials. Advance sixty seconds to start another window.',example:'3 accepted · 2 denied',
 tasks:[['Support rolling window quotas','Carry recent burst usage across boundaries.',go],['Add separate route limits','Use independent counters for each client and route.',go],['Chart denied requests','Compare per-client denials.','index.html']]},
 {id:'assetpulse',name:'AssetPulse',port:8106,storage:'assetpulse Docker volume',domain:'Equipment operations',workflow:'Asset lifecycle',
 keywords:'assetpulse depreciation salvage maintenance assets equipment retirement book value useful life schedule',
 description:'Register equipment, calculate straight-line depreciation schedules, log maintenance and retire assets.',
 design:'Use integer cents and useful life in months. Example schedules assume zero residual value and round cumulative depreciation down. Retiring locks further servicing. PostgreSQL uses port 55445. Use disposable test data.',
 sample:'Register a 120000 cent device over 12 months. Check the first month, record a service visit and retire it.',example:'Month 1 · 110000 cents',
 tasks:[['Add residual value to depreciation','Stop the schedule at the chosen salvage amount.',java],['Schedule the next service','Reject service dates on retired assets.',java],['Print asset history','Include all service entries and the retirement state.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio17[i],...kit}));
