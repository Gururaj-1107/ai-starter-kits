// Only reviewed, public descriptions enter the inspector. Never save a request or response here.
export type Excerpt = { file: string; anchor: string; lines: number };
type Step = { text: string; source: Excerpt };
export type Workflow = {
  starter: string;
  title: string;
  route: string;
  frontend: Step;
  backend: Step;
  database: Step;
};
const step = (text:string, file:string, anchor:string, lines:number): Step =>
  ({ text, source: { file, anchor, lines } });
const cart = (text:string) => step(text, 'ops/pro-ui.tsx', '>(endpoint, \'POST\', { key: key.current, lines', 4);
const registration = (text:string) => step(text, 'events/client.tsx', '/register`, event.myStatus', 3);

export const workflows = {
  checkout: {
    starter:'grocery', title:'Sale completed', route:'POST /api/checkout',
    frontend:cart('The cart sends product quantities and a unique checkout key. The receipt comes back to the cashier.'),
    backend:step('The server checks the cart and looks for an existing receipt so a retry cannot deduct the same items twice.', 'grocery/server.mjs', "app.post('/api/checkout'", 12),
    database:step('Each sale uses the earliest expiring stock first. The transaction reduces lot quantities and records each movement against the receipt.', 'grocery/server.mjs', 'SELECT id, remaining FROM grocery_lots', 10)
  },
  order: {
    starter:'retail', title:'Order placed', route:'POST /api/orders',
    frontend:cart('The shopper sends the bag and delivery details. Checkout uses the same cart component as Grocery.'),
    backend:step('The server validates the shopper and uses the checkout key to recognize repeat submissions.', 'retail/server.mjs', "app.post('/api/orders'", 12),
    database:step('The transaction locks the products, checks availability and reserves units. Stock stays on hand until shipment.', 'retail/server.mjs', 'SELECT sku,name,price_cents,stock - reserved AS stock FROM retail_products WHERE sku', 10)
  },
  packed: {
    starter:'retail', title:'Order packed', route:'POST /api/orders/:id/transition',
    frontend:step('The merchant sends the next status for one order.', 'retail/workspace.tsx', 'void run(async () => { await call(`orders/', 2),
    backend:step('Only a merchant can pack an order. The server checks that its current status is placed.', 'retail/server.mjs', "app.post('/api/orders/:id/transition'", 12),
    database:step('Packing updates the order and logs the change. The reservation remains in place.', 'retail/server.mjs', "if (status !== 'packed')", 10)
  },
  request: {
    starter:'employees', title:'Leave requested', route:'POST /api/leave',
    frontend:step('The form sends a first and last day for the employee.', 'employees/workspace.tsx', "submit(event, 'leave',", 6),
    backend:step('The server checks the employee profile, date range and number of weekdays against the available balance.', 'employees/server.mjs', "app.post('/api/leave'", 12),
    database:step('The request is stored for review. The balance only changes after approval.', 'employees/server.mjs', 'INSERT INTO employee_leave (employee_id,starts_on', 4)
  },
  approval: {
    starter:'employees', title:'Leave approved', route:'POST /api/leave/:id/decide',
    frontend:step('The reviewer sends the selected decision and note for a pending request.', 'employees/workspace.tsx', 'leave/${entry.id}/decide', 5),
    backend:step('The reviewer must be HR or the employee’s manager. The server excludes self-approval and checks that the request is pending.', 'employees/server.mjs', "app.post('/api/leave/:id/decide'", 10),
    database:step('One transaction deducts the approved days, writes a journal entry and records the decision.', 'employees/server.mjs', 'UPDATE employees SET balance = balance -', 7)
  },
  register: {
    starter:'events', title:'Registration processed', route:'POST /api/events/:id/register',
    frontend:registration('The attendee selects an event. The page shows whether a place is confirmed or waitlisted.'),
    backend:step('The server locks the event before checking capacity and existing registrations.', 'events/server.mjs', "app.post('/api/events/:id/register'", 9),
    database:step('A new registration gets a confirmed place if there is space. Otherwise it joins the waitlist.', 'events/server.mjs', 'const status = totals.confirmed', 3)
  },
  cancel: {
    starter:'events', title:'Registration cancelled', route:'DELETE /api/events/:id/register',
    frontend:registration('The same button sends a cancellation when the attendee already has a registration.'),
    backend:step('The server checks the attendee and locks the event so the seat can only be assigned once.', 'events/server.mjs', "app.delete('/api/events/:id/register'", 6),
    database:step('Removing a confirmed registration promotes the first waiting attendee if one exists. Removing a waitlisted registration frees no seat.', 'events/server.mjs', 'DELETE FROM registrations WHERE', 5)
  }
} satisfies Record<string, Workflow>;

export type Action = keyof typeof workflows;
export const prompts: Record<string,string> = {
  grocery:'Add a product, open the cart and complete a sale.',
  retail:'Place an order as Shopper, then switch to Merchant and mark it packed.',
  employees:'Request time off in the Leave desk, then approve it as Manager.',
  events:'Cancel a confirmed place, then switch to attendee-3 to check the waitlist promotion.'
};

export function identify(starter:string, event:string, body:unknown): Action | undefined {
  if (starter === 'grocery' && event === 'POST checkout') return 'checkout';
  if (starter === 'retail') {
    if (event === 'POST orders') return 'order';
    if (/^POST orders\/[^/]+\/transition$/.test(event) && (body as {status?:string})?.status === 'packed') return 'packed';
  }
  if (starter === 'employees') {
    if (event === 'POST leave') return 'request';
    if (/^POST leave\/[^/]+\/decide$/.test(event) && (body as {decision?:string})?.decision === 'approved') return 'approval';
  }
  if (starter === 'events' && /^(POST|DELETE) events\/[^/]+\/register$/.test(event))
    return event.startsWith('POST') ? 'register' : 'cancel';
}

export function excerpt(files: Record<string,string>, {file,anchor,lines}:Excerpt) {
  const rows = files[file]?.split(/\r?\n/) ?? [];
  const index = rows.findIndex(line => line.includes(anchor));
  if (index < 0 || index + lines > rows.length || rows.some((line,i) => i !== index && line.includes(anchor)))
    throw new Error('Invalid inspector excerpt in ' + file + ' at ' + anchor);
  return { start:index+1, code:rows.slice(index,index+lines).join('\n') };
}

export type Observation = { action: Action; outcome: string; workshop?: boolean };
const outcomes: Record<Action, string> = {
  checkout:'Checkout succeeded and the demo created a receipt.',
  order:'The shopper placed an order.',
  packed:'The merchant marked the order as packed.',
  request:'The leave request is pending review.',
  approval:'The reviewer approved the leave request.',
  register:'The registration was processed.',
  cancel:'The registration was cancelled.'
};

// The demo adapters signal only resolved operations. Keep IDs and form values out of React state.
export function observe(starter:string, event:string, body:unknown, result:unknown): Observation | undefined {
  const action = identify(starter,event,body);
  if (!action) return;
  if (action === 'register') {
    const status = (result as {status?:unknown})?.status;
    if (status === 'waitlisted') return {action, outcome:'The attendee joined the waitlist.'};
    if (status === 'confirmed') return {action, outcome:'The attendee has a confirmed place.'};
  }
  if (action === 'cancel' && event === 'DELETE events/b086b6c8-0a41-4dea-8087-06be7dad561f/register')
    return {action, outcome:outcomes.cancel, workshop:true};
  return {action, outcome:outcomes[action]};
}

export function remember(history:Observation[] | null, observation:Observation | 'promoted') {
  if (!history) return null;
  if (observation === 'promoted') {
    if (!history[0]?.workshop) return history;
    return [{action:'cancel' as const, outcome:'Registration cancelled. The demo now shows attendee-3 as confirmed.'}, ...history.slice(1)];
  }
  return [observation, ...history.slice(0, 9)];
}
