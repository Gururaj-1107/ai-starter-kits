import {studio16} from './studio16.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio17=[
 {id:'loglens',name:'LogLens',port:8077,storage:'traces.duckdb',domain:'Application performance',workflow:'Latency analysis',
 keywords:'loglens trace traces latency bottlenecks spans quantile p95 percentile endpoint slow request apm',
 description:'Record endpoint latency samples, compare p95 across routes and inspect slow requests.',
 design:'Enter measured durations in milliseconds. DuckDB computes a discrete 95th percentile by endpoint. Use route names without private query strings.',
 example:'p95 820 ms',sample:'Record the sample trace. Check p95 of 820 ms. Add a slower endpoint and compare the ranking.',
 tasks:[['Add p99 by route','Show both percentiles for each endpoint.',py],['Add a time filter','Ignore samples older than the chosen period.',py],['Highlight slow endpoints','Flag p95 above a configurable threshold.','index.html']]},
 {id:'scholarflow',name:'ScholarFlow',port:8078,storage:'scholar.db',genre:'Education',domain:'Financial aid',workflow:'Scholarship eligibility',
 keywords:'scholarflow scholarship scholarships aid bursary eligibility transcript deadlines college tuition',
 description:'Match a score against scholarship requirements, check deadlines and track document readiness.',
 design:'Example opportunities only. Eligibility uses a minimum percentage and an inclusive local deadline. Store document checkmarks only, never copies of private records.',
 example:'Eligible · 2 documents left',sample:'Check a score of 85 against a minimum of 80. Mark both documents ready. Try a lower score.',
 tasks:[['Add program eligibility','Reject mismatched courses.',py],['Support renewal deadlines','Show upcoming renewals by date.',py],['Add checklist progress','Show completed and remaining document counts.','index.html']]},
 {id:'webhookrelay',name:'WebhookRelay',port:8102,domain:'Integration testing',storage:'relay.db',workflow:'Webhook simulation',
 keywords:'webhookrelay webhook simulator deliveries replay endpoint failure retry attempts payload event sandbox',
 description:'Simulate webhook responses, inspect individual attempts and replay a stored event without sending traffic.',
 design:'Local simulator only. Choose a topic, JSON payload and number of simulated 503 responses. A worker records attempts with a three-second retry delay. Replay starts a fresh delivery.',
 example:'Delivered · HTTP 200',sample:'Simulate one failure. Inspect 503 followed by 200. Replay and confirm a second delivery without losing history.',
 tasks:[['Add retry policy by HTTP status','Retry 429 during delivery attempts but stop on 400.',go],['Cap delivery retention','Keep active deliveries intact.',go],['Filter by topic','Show matching delivery histories.','index.html']]},
 {id:'grantledger',name:'GrantLedger',port:8105,storage:'grantledger Docker volume',domain:'Nonprofit operations',workflow:'Grant expenditure control',
 keywords:'grantledger grants grant disbursement nonprofit restricted funds expenditure allocation spending budget',
 description:'Allocate grant funds, record categorized expenditures and audit remaining balances.',
 design:'Amounts are integer cents. PostgreSQL on port 55444 enforces the budget during concurrent spending. Run python check.py with disposable data. No real transfers.',
 example:'Remaining 50000 cents',sample:'Allocate 50000 cents and spend 12000 on supplies. Check 38000 remain and reject a larger second expense.',
 tasks:[['Add grant expiry dates','Reject expenses after expiry.',java],['Add category caps','Enforce total and category limits together.',java],['Create printable audit logs','List dated expenses and totals per grant.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio16[i],...kit}));
