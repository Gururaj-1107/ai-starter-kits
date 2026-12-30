import {studio20} from './studio20.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
function runtime(index){
 const {runtime,files,test,run,stack,genre}=studio20[index];
 return {runtime,files,test,run,stack,genre,port:8121+index};
}
export const studio21=[
 {...runtime(0),id:'splitcircle',name:'SplitCircle',storage:'circle.db',domain:'Household finance',workflow:'Split expenses',
 keywords:'splitcircle shared bills roommate settlement unequal expenses split housemate balances debt repayments',
 description:'Split a shared expense between two people and settle outstanding balances in parts.',
 design:'Each expense records the other person’s share in integer cents. Balances net opposing expenses by pair. A payment cannot exceed that pair’s outstanding debt. Names are case sensitive.',
 sample:'Record 900 cents paid by Ana with 300 owed by Bo. Pay 100 from Bo to Ana and refresh. The balance should be 200 cents.',example:'Bo owes Ana 300 cents',
 tasks:[['Export balances as CSV','Include only unsettled pairs and exact cents.',py],['Filter payment history','Keep all balances independent of filters.',py],['Add a payment shortcut','Fill the exact outstanding amount for the selected pair.','index.html']]},
 {...runtime(1),id:'gridwise',name:'GridWise',storage:'grid.duckdb',domain:'Energy analytics',workflow:'Electricity tariff comparison',
 keywords:'gridwise energy electricity tariff comparison peak kwh offpeak usage time rates utility',
 description:'Import daily meter readings and compare a flat tariff against peak and off-peak prices.',
 design:'Use whole kWh and cents per kWh. Each import replaces matching dates. Duplicate dates inside one batch invalidate it. Rates apply to all readings. Excludes taxes and fixed fees.',
 sample:'Compare the sample using rates 20, 30 and 10. Check 200 cents flat and 140 timed. Repeat the import and verify totals stay unchanged.',example:'Timed tariff · 140 cents',
 tasks:[['Add monthly totals to the report','Monthly costs sum to the all-time report.',py],['Validate future readings','Reject the entire batch on future dates.',py],['Graph peak demand','Include a text alternative for each day.','index.html']]},
 {...runtime(2),id:'debateflow',name:'DebateFlow',storage:'debates.db',domain:'Academic competitions',workflow:'Debate tournament',
 keywords:'debateflow debate debates tournament judging standings pairings ballots round robin registration',
 description:'Register debate teams, generate a round robin and judge matches to update standings.',
 design:'Schedule once with 2 to 32 teams in even numbers. Each pair meets once. Registration locks at scheduling. One final winner per match. Standings use wins then team name.',
 sample:'Register Orion and Lyra. Generate rounds, award Orion the ballot and refresh. Orion should lead with one win.',example:'Orion · 0 wins',
 tasks:[['Export pairings per round','Include every scheduled match exactly once.',go],['Show remaining ballots','Exclude matches with winners.',go],['Filter the round list','Leave overall standings unchanged.','index.html']]},
 {...runtime(3),id:'calibratrack',name:'CalibraTrack',storage:'calibratrack Docker volume',domain:'Equipment maintenance',workflow:'Instrument calibration',
 keywords:'calibratrack overdue equipment inspection schedule instrument calibration intervals history',
 description:'Record equipment inspections, flag failed instruments and track overdue calibration dates.',
 design:'One inspection per instrument and date. The latest inspection sets the schedule. Failure takes priority over an overdue date. PostgreSQL uses port 55448. This is a local recordkeeping demo.',
 sample:'Record Meter-1 on the sample date and check the overdue status. Add a later failed inspection and check Hold. Run python check.py with Python 3.13 against the running app to exercise a temporary sample instrument.',example:'Meter-1 · Overdue',
 tasks:[['Filter the schedule by status','Include only latest inspections for each matching unit.',java],['Export inspection history','Preserve dates and result values.',java],['Add an overdue counter','Do not count held equipment twice.','src/main/resources/static/index.html']]}
];
