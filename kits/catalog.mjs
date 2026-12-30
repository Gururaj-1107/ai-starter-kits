import {studio21} from './studio21.mjs';
import {studio20} from './studio20.mjs';
import {studio19} from './studio19.mjs';
import {studio18} from './studio18.mjs';
import {studio17} from './studio17.mjs';
import {studio16} from './studio16.mjs';
import {studio15} from './studio15.mjs';
import {studio14} from './studio14.mjs';
import {studio13} from './studio13.mjs';
import {studio12} from './studio12.mjs';
import {studio11} from './studio11.mjs';
import {studio10} from './studio10.mjs';
import {studio9} from './studio9.mjs';
import {pythonKits} from './python.mjs';
import {advancedKits} from './advanced.mjs';
import {studioKits} from './studio.mjs';
import {lab} from './lab.mjs';
import {studio8} from './studio8.mjs';
export const kits = [ ...lab, ...studio8, ...studio9, ...studio10, ...studio11, ...studio12, ...studio13, ...studio14, ...studio15, ...studio16, ...studio17, ...studio18, ...studio19, ...studio20, ...studio21, ...studioKits, ...pythonKits, ...advancedKits,
  {
    id:'solar', name:'Solar Yield Lab', stack:'Python / Flask / DuckDB', genre:'Data & Reporting',
    domain:'Renewable energy', workflow:'Solar performance', keywords:'solar energy panels kwh photovoltaic csv analytics generation power plant',
    description:'Import daily meter readings, compare solar arrays against targets and locate the largest shortfalls.',
    runtime:'Python 3.13', port:5050, storage:'yield.duckdb', files:['app.py','templates/index.html','sample.csv','requirements.txt','test_app.py'],
    test:'python -m unittest -v', run:'python app.py',
    sample:'Load example readings twice. Canopy should show 80% (36 of 45 kWh). Export the five readings and restart the app.',
    design:'Flask renders the dashboard. DuckDB aggregates measurements by array. Day and array form a unique key. Reject malformed batches before writing and retain the CSV export order.',
    tasks:[
      ['Add a date range to the dashboard','Apply both boundaries inclusively to performance and shortfalls. Keep the full CSV export unchanged.','app.py, templates/index.html, test_app.py'],
      ['Show data coverage by array','List dates missing inside each array\'s observation window. Never count a missing day as zero energy.','app.py, templates/index.html, test_app.py']
    ]
  },
  {
    id:'charge', name:'Charge Queue', stack:'Java 17 / HTTP Server / TSV', genre:'Operations',
    domain:'Electric mobility', workflow:'Charging station queue', keywords:'electric car vehicle ev station charging bays fifo waitlist parking java concurrency',
    description:'Check in vehicles at a two-bay station, promote the next ticket and protect against stale cancellations.',
    runtime:'JDK 17', port:8080, storage:'station.tsv', files:['ChargeQueue.java','QueueTest.java'],
    test:'javac --release 17 ChargeQueue.java QueueTest.java\njava QueueTest', run:'java ChargeQueue',
    sample:'Check in A1, B2 and C3. Finish A1. C3 should move into charging. Restart the app and verify B2 and C3 remain.',
    design:'The JDK HTTP server renders a local operator board. Synchronized mutations save an ordered ticket snapshot using an atomic file move. The first two tickets are active. Use one JVM per file. This simulates a queue and does not control equipment.',
    tasks:[
      ['Add a temporary pause on check-ins','Finishing or cancelling existing tickets still works. Persist the pause across restarts without losing the queue.','ChargeQueue.java, QueueTest.java'],
      ['Show a printable waiting list','Only waiting tags appear in FIFO order. Printing never changes state. Test an empty list and a promotion.','ChargeQueue.java, QueueTest.java']
    ]
  }
];
