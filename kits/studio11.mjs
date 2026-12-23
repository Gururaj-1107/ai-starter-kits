import {studio10} from './studio10.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio11=[
 {id:'cohortlab',name:'CohortLab',storage:'events.duckdb',port:8065,genre:'Data & Reporting',
 domain:'Product analytics',workflow:'Cohort retention',keywords:'cohort retention acquisition monthly active subscribers subscription engagement segments churn',
 description:'Compare subscriber retention by first activity month and segment from a local CSV.',
 design:'Replace the local DuckDB snapshot with validated anonymous events. First observed month defines membership. Each member must have one segment. Count distinct active members through the last observed month, up to 12 months later.',
 example:'2026-01 · M1 50%',sample:'Import the example, check January M1 is 50%, filter to Pro and export the table. Reload to check persistence.',
 tasks:[['Show cohort size totals','Count members once across all cohorts.',py],['Add an observation cutoff','Exclude events after a chosen month.',py+', index.html'],['Label low sample sizes','Flag cohorts below five members.','index.html']]},
 {id:'timebridge',name:'TimeBridge',storage:'slots.db',port:8066,genre:'Education',
 domain:'Team scheduling',workflow:'Time zone overlap',keywords:'availability timezone zones daylight saving overlap remote meeting scheduling calendar ics',
 description:'Find a common meeting window across time zones and download a calendar event.',
 design:'Compare two local availability windows in UTC. Use IANA zones and reject ambiguous or nonexistent wall times. Save the last pair in SQLite. Calendar events are local downloads without invitations.',
 example:'60 minutes together',sample:'Compare the sample, check for 60 minutes together and download the calendar event. Try a reversed range and reload.',
 tasks:[['Require a minimum overlap','Reject common windows shorter than 30 minutes.',py],['Show both local times','Display the result in both selected zones.',py+', index.html'],['Add a meeting title','Escape calendar text correctly.',py]]},
 {id:'cachelab',name:'CacheLab',storage:'cache.db',port:8096,genre:'Education',
 domain:'Systems engineering',workflow:'Cache simulation',keywords:'cache eviction TTL LRU FIFO replay hits misses traces capacity caching',
 description:'Replay requests against two cache eviction policies and compare hit rates.',
 design:'Each key advances the simulation one tick. Entries expire TTL ticks after insertion. Hits refresh LRU order only. SQLite stores the last validated replay, independent of wall time.',
 example:'LRU 2 hits · FIFO 1 hit',sample:'Replay A B A C A at capacity 2 and TTL 10. Check LRU has two hits, FIFO one. Change TTL to 1 and replay for zero hits.',
 tasks:[['Count evictions separately','Exclude TTL expiration from eviction totals.',go],['Support variable request cost','Report saved work on hits.',go],['Graph hit rates','Show one bar per policy.','index.html']]},
 {id:'ledgercore',name:'LedgerCore',storage:'ledgercore Docker volume',port:8091,
 domain:'Accounting education',workflow:'Double entry journal',keywords:'ledger double entry journal debit credit accounts trial balance reversal bookkeeping',
 description:'Post balanced journal entries, reverse mistakes and inspect a trial balance.',
 design:'Learning sandbox with three accounts and positive integer cents. PostgreSQL on local port 55438 enforces unique entry IDs and one reversal per original. Stop with docker compose down to retain data. Use synthetic data only.',
 example:'DEMO · Cash +1250',sample:'Post DEMO, check the trial balance, then reverse DEMO. Repeating a request is safe. Run python check.py with the server running for concurrency checks.',
 tasks:[['Filter journal by account','Keep both sides of matching entries.',java],['Add a journal memo','Persist the memo on restart.',java+', src/main/resources/schema.sql'],['Format balances in major units','Keep exact cents.','src/main/resources/static/index.html']]}
].map((kit,i)=>({...studio10[i],...kit}));
