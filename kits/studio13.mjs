import {studio11} from './studio11.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio13=[
 {id:'variantlab',name:'VariantLab',storage:'variants.duckdb',port:8069,
 domain:'Product analytics',workflow:'Conversion experiments',keywords:'ab testing split test variants conversion rates confidence intervals uplift experiment statistics',
 description:'Compare conversion rates in two independent experiment groups and export a CSV summary.',
 design:'Enter independent visitor and conversion counts. Compare B minus A in percentage points with a conservative 95% interval from two Bonferroni-adjusted Wilson intervals. DuckDB keeps the last aggregate comparison. No individual events.',
 example:'Difference +5.00 pp',sample:'Compare the example groups, inspect the interval and download CSV. Reload to recover the comparison.',
 tasks:[['Plan sample sizes','Show inputs and assumptions without changing results.',py],['Add named experiments','Recover two separate comparisons.',py],['Plot the interval','Show zero on a labeled scale.','index.html']]},
 {id:'museumtrail',name:'MuseumTrail',storage:'museum.db',port:8070,
 domain:'Cultural heritage',workflow:'Exhibition publishing',keywords:'museum exhibits gallery tour exhibition curator visitor guide accessibility',
 description:'Arrange a museum exhibit trail and publish an accessible visitor guide.',
 design:'Local single-curator demo. Each line contains an exhibit title and its description separated by a pipe. SQLite keeps the working draft separate from the visitor snapshot. Publish replaces the snapshot. No access control.',
 example:'Published 3 exhibits',sample:'Publish the sample, open the visitor guide and follow Next. Edit the draft and save. Check that visitors still see the published tour.',
 tasks:[['Add exhibit identifiers','Keep links stable when reordering exhibits.',py],['Store publication history','Restore a previous version into the draft.',py],['Offer large print','Keep navigation visible at double size.','index.html']]},
 {id:'processlab',name:'ProcessLab',storage:'process.db',port:8098,
 domain:'Operating systems',workflow:'CPU simulation',keywords:'cpu scheduling process scheduler round robin quantum fcfs sjf operating system turnaround',
 description:'Simulate CPU scheduling and compare wait times across three algorithms.',
 design:'All processes arrive at tick zero. Enter a unique name and positive burst per line. Choose FCFS, stable shortest job first or round robin. SQLite retains the last simulation. No OS processes run.',
 example:'Average wait 3.00 ticks',sample:'Run the default schedule. Switch to round robin, compare completion times and reload the timeline.',
 tasks:[['Allow arrival times','Model idle periods before arrivals.',go],['Compute response time','Track first dispatch for each job.',go],['Compare schedules','Show the three mean waits together.','index.html']]},
 {id:'pricebook',name:'PriceBook',storage:'pricebook Docker volume',port:8101,
 domain:'Catalog management',workflow:'Price history',keywords:'sku pricing pricebook price history effective dates versioned prices price lists',
 description:'Schedule price revisions and look up the price active on a historical date.',
 design:'Append-only price list keyed by SKU and effective calendar date. Amounts in integer cents. A PostgreSQL unique constraint prevents simultaneous updates for the same date. Local port 55440. Retain data with docker compose down.',
 example:'DEMO at 1250 cents',sample:'Save the example, change the lookup date to the prior day and look up again. Return to the effective date to see 1250 cents. Run python check.py while the server is running.',
 tasks:[['Add currency codes','Keep currency histories separate.',java+', src/main/resources/schema.sql'],['Support bulk changes','Rollback the entire batch on a duplicate.',java],['Compare dates','Show the difference in cents.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio11[i],...kit}));
