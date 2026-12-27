import {studio18} from './studio18.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio19=[
 {id:'shiftpilot',name:'ShiftPilot',port:8113,storage:'shifts.db',domain:'Workforce',workflow:'Staff scheduling',genre:'Operations',
 stack:'Python / FastAPI / SQLite',keywords:'shiftpilot staffing roster shift scheduling coverage availability workforce overlaps',
 description:'Assign shifts within availability and find uncovered working hours.',
 design:'Single-day shifts use whole local hours. Shifts for one worker cannot overlap. Coverage targets one person per hour from 09 to 17. Availability is supplied per assignment.',
 sample:'Assign Sam from 9 to 13. Confirm four hours remain. Repeat to see a conflict. Add 13 to 17 to complete coverage.',example:'4 uncovered hours',
 tasks:[['Add weekend coverage rules','Calculate uncovered hours against a shorter Saturday target.',py],['Cancel a shift','Recalculate gaps when an assignment is removed.',py],['Highlight time gaps','Show uncovered hours visually.','index.html']]},
 {id:'dataclean',name:'DataClean',port:8114,storage:'clean.duckdb',domain:'Data preparation',workflow:'CSV cleaning',genre:'Data & Reporting',
 stack:'Python / Flask / DuckDB',keywords:'dataclean csv deduplicate duplicates cleaning cleanse missing fields cleanup normalized',
 description:'Clean CSV files, remove duplicate and incomplete records and export a cleaned copy.',
 design:'Paste a small comma-separated dataset with unique headings. Only the most recent cleaned table persists. Whitespace is trimmed. Values beginning with =, +, - or @ receive a leading apostrophe. Inspect the result before spreadsheet use.',
 sample:'Clean the four sample rows. Expect two retained rows, one duplicate and one incomplete record. Download clean.csv.',example:'2 rows retained',
 tasks:[['Allow case-insensitive duplicates in CSV','Merge normalized rows only when the option is enabled.',py],['Report missing fields','List missing counts per column.',py],['Show a preview table','Render the first ten cleaned rows.','index.html, app.py']]},
 {id:'incidentdesk',name:'IncidentDesk',port:8115,storage:'incidents.db',domain:'Service reliability',workflow:'Incident response',
 keywords:'incidentdesk incident escalation outages oncall outage severity resolution timeline',
 description:'Open service incidents, escalate by priority and maintain a timestamped resolution history.',
 design:'Open incidents carry a priority from P1 to P3. Escalation is manual. Resolution is final. Timeline entries use UTC. Notifications are outside this example.',
 sample:'Open a checkout incident, escalate it and resolve it. Reopen the page and inspect its timeline.',example:'checkout · Open',
 tasks:[['Require escalation notes','Preserve an operator reason in the incident history.',go],['Report time to resolution','Calculate elapsed time for resolved incidents.',go],['Filter by severity','Show only incidents at the selected priority.','index.html']]},
 {id:'fleetcare',name:'FleetCare',port:8116,storage:'fleetcare Docker volume',domain:'Transport operations',workflow:'Vehicle maintenance',
 keywords:'fleetcare fleet vehicle maintenance mileage odometer servicing schedule van',
 description:'Schedule vehicle visits, track mileage and recalculate maintenance intervals after service.',
 design:'Use uppercase vehicle tags. The first booking sets an interval in kilometres from zero. Mileage cannot decrease. Completing a visit resets the interval at the latest reading. PostgreSQL uses port 55446.',
 sample:'Schedule VAN-04 at 7500 km with a 10000 km interval. Confirm 2500 km remaining. Complete service and check the new interval.',example:'VAN-04 scheduled',
 tasks:[['List overdue vehicle maintenance','Return only vehicles with remaining mileage at or below zero.',java],['Reschedule visits','Reject collisions without losing the old booking.',java],['Highlight overdue vehicles','Use negative remaining distance as the warning condition.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio18[i],...kit}));
