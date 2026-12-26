import {studio15} from './studio15.mjs';
const py='app.py, test_app.py',go='main.go, main_test.go',java='src/main/java/desk/Desk.java, check.py';
export const studio16=[
 {id:'stocksignal',name:'StockSignal',port:8075,storage:'stock.duckdb',domain:'Inventory forecasting',workflow:'Reorder planning',
 keywords:'stock signal reorder replenishment stockout lead demand moving average warehouse inventory restock safety',
 description:'Use recent daily sales, supplier lead time and safety stock to suggest replenishment quantities.',
 design:'Enter sales oldest first. Each submission replaces that SKU snapshot. Compare the last three days to the preceding three. The recommendation uses the last seven days or fewer if unavailable. No orders are sent.',
 example:'Reorder 17 units',sample:'Save the sample item. Confirm the target of 25 and reorder quantity of 17. Increase stock to 30 and check that the suggestion drops to zero.',
 tasks:[['Change the reorder window to fourteen days','Base demand on all available days up to fourteen.',py],['Add supplier pack sizes','Round the recommendation up to a full pack.',py],['Show stockout warnings','Identify uncovered lead times in text.','index.html']]},
 {id:'quizforge',name:'QuizForge',port:8076,storage:'quiz.db',genre:'Education',domain:'Assessments',workflow:'Timed practice tests',
 keywords:'quizforge assessment timed exams quiz question bank attempts marks revision scoring flash questions',
 description:'Build a question bank, select the number of questions and time limit, and review scored attempts.',
 design:'Single learner, exact text answers ignoring case and outer whitespace. The server scores once before the deadline. Expired attempts receive zero. Closing the tab keeps the active test.',
 example:'Score 1 / 1',sample:'Start the one-question test. Answer 4 and submit. Reload and review your score. Add a question and start a longer test.',
 tasks:[['Shuffle quiz questions per attempt','Reload preserves the order of the current attempt.',py],['Track answer accuracy by question','Count a submitted attempt once.',py],['Add a timer warning','Announce the last ten seconds once.','index.html']]},
 {id:'jobqueue',name:'JobQueue',port:8101,domain:'Backend engineering',storage:'jobs.db',workflow:'Background job processing',
 keywords:'jobqueue background worker scheduling job queues retry attempts backoff delayed tasks processing dead letter',
 description:'Schedule background word counts with persisted delays, retries, failure simulation and manual recovery.',
 design:'One local worker processes fixed word-count tasks. No user commands run. A transaction commits the result and attempt count together. The worker resumes pending jobs after a restart.',
 example:'Done · 3 words',sample:'Queue the three-word example. Simulate one failure with two allowed attempts. Confirm the retry succeeds. Exhaust a single attempt then retry manually.',
 tasks:[['Add exponential retry backoff','Bound the delay and preserve scheduled jobs.',go],['Cancel a waiting job','Cancellation cannot alter completed results.',go],['Filter failed jobs','Keep manual retries available.','index.html']]},
 {id:'invoiceflow',name:'InvoiceFlow',port:8104,storage:'invoiceflow Docker volume',domain:'Business operations',workflow:'Invoice tracking',
 keywords:'invoiceflow invoicing invoices payments outstanding balance receivables billing line items partial simulated',
 description:'Prepare multi-line invoices, record simulated partial payments and track outstanding balances.',
 design:'Use fictional clients and integer cents. The server recalculates totals. PostgreSQL on port 55443 locks each invoice while applying payments. Run python check.py against disposable storage. No tax calculation or payment processor.',
 example:'Outstanding 3000 cents',sample:'Create the sample invoice. Record 1000 cents and confirm 2000 remain after restarting. Attempt an overpayment and then settle the exact balance.',
 tasks:[['Add invoice payment references','Reject a repeated reference for one invoice.',java],['Support invoice due dates','List overdue balances without counting paid invoices.',java],['Print an invoice','Hide controls and retain the line items.','src/main/resources/static/index.html']]}
].map((kit,index)=>({...studio15[index],...kit}));
