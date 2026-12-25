import {addLaunchDocs} from './launch.mjs';
import {ignored,source as coveredSource} from './coverage.mjs';
import { isSafeProjectPath } from './schema.mjs';
import {projectDocs} from './project-docs.mjs';
import { createHandoff } from './handoff.mjs';
import { roles } from '../ops/roles.mjs';

import { fixes } from './repairs.mjs';

const common = ['catalog/verify.mjs', 'catalog/doctor.mjs', 'package.json', 'tsconfig.json', 'index.html', 'LICENSE', '.gitignore', '.nvmrc', 'Dockerfile', '.dockerignore',
  'tests/starter.test.mjs', 'tests/tracker-harness.mjs'];
const workbench = ['ops/workbench.tsx', 'ops/workbench.css'];
const usesWorkbench = id => !['exchange','rescue','dispatch','maintainer','shiftboard','grocery', 'retail', 'employees', 'chat', 'resume-analyzer', 'pdf-chat', 'personal-assistant'].includes(id);
const opsFiles = ['ops/database.mjs', 'ops/roles.mjs', 'ops/grant-role.mjs', 'ops/seed-demo.mjs', 'ops/server.mjs', 'ops/client.tsx', 'ops/style.css', 'tests/ops.test.mjs', 'tests/ops-harness.mjs'];
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

export function featurePaths(feature) {
  return [...feature.files.map(f=>f.source),feature.component,...feature.tests,'local-workspace/desk.tsx','local-workspace/client.ts','ops/style.css'];
}

export function sourcePaths(catalog, templateId, includeFeatures=true) {
  const paths = new Set(common);
  const addFiles = (files) => files.forEach(({ source }) => paths.add(source));
  const templates = templateId ? catalog.templates.filter(({ id }) => id === templateId) : catalog.templates;
  if (!templates.length) throw new Error(`Unknown template ${templateId}.`);
  for (const template of templates) {
    if (template.stack === 'react-express-postgres') {
      for (const path of [...opsFiles, 'ops/compose-db.yml', 'ops/compose-app.yml']) paths.add(path);
      paths.add(`${template.id}/demo.sql`);
    }
    if (usesWorkbench(template.id)) workbench.forEach(path => paths.add(path));
    addFiles(template.files);
    for (const configuration of template.configurations) {
      if (!configuration.lockfile) throw new Error(`Lockfile missing for ${configuration.id}.`);
      if(includeFeatures) catalog.resolve(configuration.id).features.flatMap(featurePaths).forEach(path=>paths.add(path));
      paths.add(configuration.lockfile);
      addFiles(configuration.files);
      catalog.resolve(configuration.id).modules.forEach(({ files }) => addFiles(files));
    }
  }
  return [...paths].sort();
}

export function composeProject(catalog, sources, configurationId, { tasks = [] } = {}) {
  const resolved = catalog.resolve(configurationId);
  const { template, configuration, modules, capabilities } = resolved;
  const files = new Map();
  const portablePaths = new Set();
  const source = (path) => {
    if (!isSafeProjectPath(path) || !Object.hasOwn(sources, path) || typeof sources[path] !== 'string') {
      throw new Error(`Missing or unsafe source file ${path}.`);
    }
    return sources[path].replaceAll('\r\n', '\n');
  };
  const add = (path, contents) => {
    if (!isSafeProjectPath(path)) throw new Error(`Unsafe output path ${path}.`);
    const normalized = path.toLowerCase();
    if ([...portablePaths].some((existing) => existing === normalized || existing.startsWith(`${normalized}/`)
      || normalized.startsWith(`${existing}/`))) throw new Error(`Duplicate output path ${path}.`);
    portablePaths.add(normalized);
    files.set(path, contents);
  };

  const runtime = `${template.id}/server.mjs`;
  const ui = `${template.id}/client.tsx`;
  const authenticated = capabilities.includes('account-sessions');
  const chatbot = capabilities.includes('article-answers');
  const docker = capabilities.includes('container-runtime');
  const approvals = capabilities.includes('approval-requests');
  const quoteComparison = capabilities.includes('quote-comparison');
  const postgres = capabilities.includes('postgres-storage');
  const assignedRoles = postgres && roles[template.id].length > 0;
  const plantCare = capabilities.includes('care-rounds');
  const portVariable = `${template.id.replaceAll('-', '_').toUpperCase()}_HOST_PORT`;
  const launchFlag = authenticated && template.id === 'tracker' ? ' --authenticated' : chatbot ? ' --chatbot' : '';
  const env = new Map();

  for (const module of modules) {
    for (const item of module.environment) {
      if (env.has(item.key)) throw new Error(`Duplicate environment key ${item.key}.`);
      if (/[\r\n]/.test(item.default ?? '') || /[\r\n]/.test(item.placeholder ?? '')) {
        throw new Error(`Invalid environment value for ${item.key}.`);
      }
      env.set(item.key, item);
    }
    for (const file of module.files) add(file.output, source(file.source));
  }
  for (const file of [...template.files, ...configuration.files]) add(file.output, source(file.source));
  if (usesWorkbench(template.id)) for (const path of workbench) add(path, source(path));
  if (!files.has(ui) || !files.has(runtime)) throw new Error(`${configurationId} has no runnable entry points.`);
  for (const path of ['LICENSE', '.gitignore', '.nvmrc', 'tests/tracker-harness.mjs']) add(path, source(path));
  if (postgres) for (const path of [...opsFiles, `${template.id}/demo.sql`]) add(path, source(path));
  if (resolved.features.length) {
    for(const path of ['local-workspace/desk.tsx','local-workspace/client.ts','ops/style.css','features/panel.tsx','features/check.mjs'])
      if(!files.has(path)) add(path,source(path));
    const imports=[], registrations=[];
    for(const [index,feature] of resolved.features.entries()){
      for(const file of feature.files) add(file.output,source(file.source));
      imports.push("import {register as feature"+index+"} from '../features/"+feature.id+".mjs';");
      registrations.push("  "+(postgres?"await ":"")+"feature"+index+"(app,"+(template.id==="tracker"?"database":"db")+",'"+template.id+"');");
    }
    const marker='  // feature registrations';
    if(files.get(runtime).split(marker).length!==2) throw new Error('Missing registration point.');
    files.set(runtime,[...imports,files.get(runtime).replace(marker,registrations.join('\n'))].join('\n'));
    files.set(ui,files.get(ui)+"\nimport {mount as mountFeatures} from '../features/panel';\nmountFeatures("+JSON.stringify(resolved.features.map(f=>f.id))+");\n");
  }
  const localWorkflow = files.has('tests/local-workflow.test.mjs');
  if (!postgres && !approvals && !localWorkflow) add('tests/starter.test.mjs', source('tests/starter.test.mjs'));

  const lock = JSON.parse(source(configuration.lockfile));
  for (const [path, entry] of Object.entries(lock.packages)) {
    if ((path && !path.startsWith('node_modules/')) || entry.link || (entry.resolved && !entry.resolved.startsWith('https://'))) {
      throw new Error(`Configuration ${configurationId} must use a standalone npm lockfile.`);
    }
  }
  const { dependencies, devDependencies } = lock.packages[''];
  const basePackage = JSON.parse(source('package.json'));
  delete basePackage.scripts;
  const pkg = { ...basePackage, name: configuration.id, scripts: {
    verify: 'node verify.mjs',
    doctor: 'node doctor.mjs',
    build: 'tsc --noEmit && vite build',
    start: `node --env-file-if-exists=.env ${runtime}${launchFlag}`,
    test: postgres ? 'node --env-file-if-exists=.env --test tests/ops.test.mjs' : `node --test tests/${approvals ? 'approval' : localWorkflow ? 'local-workflow' : 'starter'}.test.mjs`,
    ...(assignedRoles && { 'grant-role': `node --env-file-if-exists=.env ops/grant-role.mjs ${template.id}` }),
    ...(postgres && { 'seed-demo': `node --env-file-if-exists=.env ops/seed-demo.mjs ${template.id}` }),
    ...(approvals && { 'grant-reviewer': 'node --env-file-if-exists=.env approvals/grant-reviewer.mjs' }),
  }, dependencies, devDependencies };
  lock.name = lock.packages[''].name = pkg.name;
  add('package.json', json(pkg));
  add('package-lock.json', json(lock));
  add('tsconfig.json', json({ ...JSON.parse(source('tsconfig.json')), include: [ui] }));
  const title = template.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  add('index.html', source('index.html').replace('<title>Task Tracker</title>', `<title>${title}</title>`)
    .replace('/tracker/client.tsx', `/${ui}`));
  if (postgres) add('compose.yaml', source('ops/compose-db.yml').trimEnd() + '\n'
    + (docker ? source('ops/compose-app.yml').trimEnd() + '\n' : '') + 'volumes:\n  postgres-data:\n');
  if (docker) {
    if (!files.has('compose.yaml')) throw new Error(`${configurationId} needs a Compose definition.`);
    const dockerfile = source('Dockerfile').replaceAll('tracker', template.id)
      .replace('USER node',resolved.features.length?'COPY --from=build /app/features ./features\nUSER node':'USER node')
      .replace('USER node', postgres ? 'COPY --from=build /app/ops ./ops\nUSER node' : 'USER node');
    add('Dockerfile', authenticated ? dockerfile : dockerfile.replace('COPY --from=build /app/auth ./auth\n', ''));
    add('.dockerignore', source('.dockerignore'));
  }

  const envLines = [...env.values()].flatMap((item) => [
    `# ${item.scope}, ${item.required ? 'required' : 'optional'}. ${item.description.replace(/\s+/g, ' ')}`,
    item.required ? `${item.key}=${item.default ?? item.placeholder ?? ''}`
      : `# ${item.key}=${item.default ?? item.placeholder ?? ''}`,
  ]);
  add('.env.example', `${envLines.join('\n')}\n`);
  add('verify.mjs',source('catalog/verify.mjs').replace('__IGNORED__',()=>String(ignored)).replace('__SOURCE__',()=>String(coveredSource)));
  add('doctor.mjs',source('catalog/doctor.mjs').replace('/*REMEDIES*/{}',json(fixes).trim()));
  const setup = ['## Run locally', '', 'Use Node ' + pkg.engines.node + '.', ''];
  if (authenticated) setup.push('Copy `.env.example` to `.env` and set `BETTER_AUTH_SECRET` to a fresh random value of at least 32 characters.',
    '', '`node -e "console.log(require(\'node:crypto\').randomBytes(32).toString(\'hex\'))"`', '');
  if (postgres) setup.push('Set `POSTGRES_PASSWORD` to random hexadecimal text and set `DATABASE_URL` to `postgresql://starter:YOUR_PASSWORD@127.0.0.1:5432/starter` with that password. Change `PG_HOST_PORT` and the URL together if needed.', '');
  setup.push('```sh', ...(postgres ? ['docker compose up -d --wait db'] : []), 'npm ci', 'npm run build', 'npm start', '```', '', 'Open http://127.0.0.1:3000.');
  setup.push('', 'Run `npm test` after the build to verify the starter. Read `AGENTS.md` for the AI handoff.');
  if (authenticated) setup.push('', 'Register an account to get started. For public authenticated deployments, use TLS. Email verification and recovery need separate integration.');
  if (docker) setup.push('', '## Run with Docker Compose', '',
    ...(authenticated ? ['Set `BETTER_AUTH_SECRET` in `.env` before starting.', ''] : []),
    '```sh', 'docker compose up --build -d', '```', '',
    `Open http://127.0.0.1:3000. Change \`${postgres ? 'APP_HOST_PORT' : portVariable}\` in your environment if the port is occupied. \`docker compose down\` preserves the named ${postgres ? 'Postgres' : 'SQLite'} volume.`);
  if (assignedRoles) setup.push('', '## Provision roles', '',
    `After a user registers, verify their identity and use the Account ID shown in the app. Available roles are ${roles[template.id].map((role) => `\`${role}\``).join(' and ')}.`, '',
    '```sh', 'npm run grant-role -- ROLE REGISTERED_USER_ID', '```', '',
    ...(docker ? ['For the container runtime:', '', '```sh', `docker compose exec app node ops/grant-role.mjs ${template.id} ROLE REGISTERED_USER_ID`, '```', ''] : []),
    'For synthetic demo data, run `npm run seed-demo` after startup on a local installation.'
      + (docker ? ` In Compose use \`docker compose exec app node ops/seed-demo.mjs ${template.id}\`.` : ''));
  if (postgres) setup.push('', 'Use the bundled local Postgres for `npm test`. The tests create and drop a temporary database with a generated name.');
  if (template.id === 'study-planner') setup.push('', '## Plan a week', '',
    'Load the synthetic plan or add an assignment with a due date. Schedule sessions on or before that deadline and check them off as you finish. The week starts on Monday. The totals show planned and completed minutes. The SQLite file stays on this machine.');
  if (template.id === 'csv-review') setup.push('', '## Review a dataset', '',
    'Load the sample or import one UTF-8 CSV of up to 256 KiB, 500 data rows, and 24 columns. Import replaces the current review. Edit or remove flagged rows until the cleaned download is available. The exported CSV escapes formula-like cells for spreadsheet use.');
  if (template.id === 'appointments') setup.push('', '## Book a service', '',
    'Accounts register as clients. Grant staff access from the command line after verifying the account. Staff publish 30-minute slots on UTC half-hour boundaries. Clients book and cancel their own future slots. The app displays the schedule in browser local time. One booking can hold each slot.');
  if (plantCare) setup.push('', '## Run a care round', '',
    'Sign in as a coordinator to add a plant, a location, care instructions, a first date, and a repeat interval in days. Caretakers and coordinators can select a round date, review the scheduled tasks, and record care with an optional note.', '',
    'Round dates use UTC. You can look ahead or review an earlier round. A future task can be recorded on or after its scheduled date. Each occurrence has one completion and the next round follows the original cadence.', '',
    'The seed command adds three synthetic greenhouse schedules. Open the January 12, 2026 round to see the seeded completion. The starter and its reused Starter Kits foundation use MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.');
  if (quoteComparison) setup.push('', '## Compare supplier quotes', '',
    'Sign in as a requester and create a purchase request in USD, EUR, or GBP. All quotes on the request use its currency. Record prices and lead times alongside any scope or delivery notes. Pick a quote from the same request and record a rationale to finalize the decision.', '',
    'Requesters see their own requests. Reviewers can open every request and see the decision, including the seeded Workshop safety kits purchase. The demo is read-only and the seed command can be run again without adding duplicate quotes. Sign in as a requester to try the creation and selection workflow.', '',
    'The starter and the reused Starter Kits PostgreSQL foundation are MIT-licensed. See `LICENSE` and `THIRD_PARTY_NOTICES.md` for bundled code and dependencies.');
  if (capabilities.includes('grocery-lot-control')) setup.push('', '## Shop and run the grocery desk', '',
    'Cashiers open directly to the Cedar & Stem storefront. Managers can open it from **Checkout**. Browse by department, filter in-stock products, or search by product name, SKU, or barcode. Open a search match or **Quick view** to check stock and barcode details, choose a quantity, and add it to the cart.', '',
    'Open **Cart** to change quantities, remove items, or scan a barcode. Choose **Complete sale** to record a receipt. Open **Activity** for recent receipts and their lot allocations.', '',
    'In **Inventory**, managers register products, assign departments, receive labeled lots, and discard expired stock. Products can have a unique barcode, a price in USD cents, and a reorder point. The register consumes the earliest sellable expiry first, with undated lots last. Expiry dates are inclusive and use the database day.', '',
    'Seed demo inventory to see near-expiry yogurt, expired apples, and shelf-stable milk. On a checkout retry the API accepts the same key and cart and returns the original receipt. A changed cart needs a new key.', '',
    'To upgrade an existing Grocery installation, rebuild the app using its existing PostgreSQL volume. Startup applies pending schema upgrades and retains the existing records. Existing products start in the General department.');
  if (capabilities.includes('grocery-purchasing')) setup.push('', '## Replenish stock and receive deliveries', '',
    'In **Purchasing**, add a supplier and place a purchase order for products already registered in **Inventory**. Replenishment subtracts sellable stock and open-order quantities from each reorder point. Add a shortfall to the order draft to prefill its product and quantity. The order queue includes all open and up to 100 recently placed closed orders.', '',
    'Select an order and enter the packing slip reference and the lots that arrived. Enter multiple lots for a product when the delivery has more than one expiry or lot code. A partial delivery keeps unreceived quantities open. Retrying the same delivery key and contents returns the original delivery. Cancel remaining units to close an order while keeping received stock and its lot trace.', '',
    'Purchasing records orders in this workspace. Share an order with the supplier using your normal ordering process.');
  if (capabilities.includes('retail-fulfillment')) setup.push('', '## Run the storefront and fulfillment desk', '',
    'Shoppers open the Alder & Orbit storefront. Browse collections, filter and sort the catalog, and open a product for its description and available units. The saved list stays in the current shopper view. Open the **Shopping bag**, enter sample delivery details, and place the order. Track it under **My orders**.', '',
    'Merchants add products and restock. Checkout reserves available units, cancellation releases them before packing, and shipping deducts reserved units from physical stock. Merchants pack and ship orders and record a tracking reference.', '',
    'The seed supplies a small catalog and a shipped order with synthetic history. Checkout records an order using demo delivery details. A production payment integration is a separate implementation task.');
  if (capabilities.includes('employee-leave-desk')) setup.push('', '## Run the people workspace', '',
    'Have employees register and provision their roles. An HR account links each registered account to a directory profile, sets an opening allowance, and assigns an existing manager. Link managers before their direct reports. Staff can view the directory. HR can review all staff leave and managers review their direct reports. An approver cannot decide their own request.', '',
    'In **Attendance**, check in and check out of your own shift. Check-in uses the server’s UTC date, with one shift per person per day. Close an open overnight shift before starting a new one. Staff see their own attendance, managers also see their direct reports, and HR sees everyone. The history shows the last 30 days and any older shifts that are still open.', '',
    'Leave counts Monday through Friday on inclusive dates. Pending and approved requests block overlaps. Approval deducts the balance once and records a journal entry. Holidays and accrual policies are extension points. Seed the workspace to see synthetic departments, reporting lines, attendance records, and a pending request.', '',
    'To upgrade an existing Employee Management installation, rebuild the app with its existing PostgreSQL volume. Startup applies the attendance migration and retains profiles, roles, requests, and balances.');
  if (capabilities.includes('realtime-chat')) setup.push('', '## Try Relayroom with two accounts', '',
    'Register in two separate browser profiles. Both users can start a direct message or create a private channel with people already registered in this installation. The signed-in directory shares display names. The server checks room membership for messages, replies, typing, read markers, and event delivery.', '',
    'Send a message from one account and watch it appear in the other. Messages and read markers survive restart. Opening an unread room marks the messages you have loaded as read. Use **Load earlier messages** to page through older history.', '',
    'On the local app, use the Account ID in the account panel to seed a private sample channel for one registered user. Run `npm run seed-demo -- REGISTERED_USER_ID` or `docker compose exec app node ops/seed-demo.mjs chat REGISTERED_USER_ID`.', '',
    'Use one app process per installation. If you run behind a reverse proxy, allow long-lived requests and disable buffering for `/api/chat/events` so updates arrive promptly. Configure `BETTER_AUTH_URL` and preserve its host header.');
  if (['grocery','retail','employees','chat'].includes(template.id)) setup.push('',
    'This starter and the reused Starter Kits PostgreSQL foundation use MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.');
  if (capabilities.includes('print-job-tickets')) setup.push('', '## Run the print queue', '',
    'Sign in as a dispatcher to create tickets and record pickup. Sign in as an operator to claim a queued ticket and mark it ready. The operator who claims a ticket is the one who can mark it ready.', '',
    'The synthetic seed includes a queued postcard job and a ready booklet job. This starter and its reused Starter Kits PostgreSQL foundation use MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.');
  if (capabilities.includes('translation-reviews')) setup.push('', '## Review translations', '',
    'Sign in as a contributor to submit source text and a translation in German, Spanish, French, or Japanese. A reviewer approves the pending revision or requests changes with feedback. The contributor can revise a draft after changes are requested.', '',
    'The synthetic seed includes a pending French notice and an approved Spanish notice. This starter and its reused Starter Kits PostgreSQL foundation use MIT. See `LICENSE` and `THIRD_PARTY_NOTICES.md`.');
  if (approvals) setup.push('', '## Provision a reviewer', '',
    'Have the intended reviewer register, sign in, and share the ID shown under **Account ID**. Verify their identity through your team before granting access. The operator grants access from the machine running the starter. No browser action can grant the role.', '',
    'For a local Node installation:', '', '```sh', 'npm run grant-reviewer -- REGISTERED_USER_ID', '```', '',
    ...(docker ? ['For Docker Compose:', '', '```sh', 'docker compose exec approvals node approvals/grant-reviewer.mjs REGISTERED_USER_ID', '```', ''] : []),
    'The reviewer can refresh their account to open the queue. Requesters see their own requests. Reviewers see other accounts’ pending requests, and decisions are final.', '',
    'For a deployment behind an HTTPS reverse proxy, set `BETTER_AUTH_URL` to the external origin and preserve its Host header when proxying requests.');
  if (capabilities.includes('local-generation')) {
    setup.push('', files.get(template.id+'/guide.md').trim(), '', files.get('ai-workspace/guide.md').trim());
    if (dependencies['pdfjs-dist']) setup.push('', 'PDF text extraction uses Mozilla PDF.js (Apache-2.0). See node_modules/pdfjs-dist/LICENSE.');
  }
  setup.unshift('## Before starting on Windows, macOS or Linux', '',
    'Extract the ZIP. Open PowerShell or Terminal in the folder containing package.json.',
    'Use Node '+pkg.engines.node+' for the optional preflight. Configure required environment variables below first.',
    'After installing local dependencies, run `npm run doctor` before starting the app.'+
    (docker?' It checks Compose by default. For host Node use `npm run doctor -- --local`.':''),
    'For a local repair prompt, paste the single JSON line from `node doctor.mjs --json` into Run your project. Never paste .env or logs.', '');
  setup.push('', '## Local verification', '', 'With host dependencies installed and app stopped, run `npm run verify` in a trusted checkout. For PostgreSQL start the bundled database and configure the local URL first. This runs doctor, build and tests and replaces verification.json with check outcomes and source fingerprints. Import the report in Continue project. Never run commands from an untrusted archive.');
  for(const feature of resolved.features) setup.push('',feature.label+' is available below the workflow and via GET '+feature.route+'.');
  setup.push('', '## Continue development', '', 'Use Continue project to review edits locally. Keep a copy of your original archive before applying upgrades.');
  add('README.md', `# ${template.name}\n\n${template.description}\n\n${setup.join('\n')}\n`);
  add('THIRD_PARTY_NOTICES.md', '# Upstream projects\n\n' + modules.map(({ id, provenance }) =>
    `- ${id} — ${provenance.source} (${provenance.license})`).join('\n') + '\n\nDependency versions are recorded in `package-lock.json`. Installed packages include their own license notices.\n');
  add('project.json', json({ schemaVersion: 1, template: `${template.id}@${template.version}`, configuration: configuration.id,
    modules: configuration.modules, ...(configuration.features.length && {features:configuration.features}), capabilities }));
  const { agents, prompts } = createHandoff(resolved, files.keys(), tasks);
  add('AGENTS.md', agents);
  for (const prompt of prompts) add(prompt.path, prompt.contents);
  projectDocs(files,resolved,tasks);
  addLaunchDocs(files,{resolved});
  return new Map([...files].sort(([left], [right]) => left < right ? -1 : left === right ? 0 : 1));
}
