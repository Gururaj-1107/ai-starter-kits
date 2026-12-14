import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { configurationTraits, matchesSetup, parseProjectBrief, recommendProject } from '../catalog/recommend-project.mjs';
import { createProjectPlan, projectPlanPath, readProjectPlan } from './project-plan.mjs';
import { describeBaseline, generatedPath, stampProject } from './project-version.mjs';
import { createInspectionHandoff } from './resume-handoff.mjs';
import { starterPrompt, regressionCheck } from '../catalog/prompt-guidance.mjs';
import { projectSetup } from './project-setup.mjs';

const catalog = createCatalog(JSON.parse(readFileSync(new URL('../catalog/catalog.json', import.meta.url))));
const evaluation = [
  ['Students', 'I want to plan my study week with SQLite', 'study-planner-local'],
  ['Students', 'Revision schedule to track study minutes. No Docker.', 'study-planner-local'],
  ['Students', 'A campus knowledge base with searchable articles. Local Node.js.', 'help-desk-local'],
  ['Students', 'Assignment review using PostgreSQL', 'assignments-docker-auth'],
  ['Students', 'A to-do list. No sign-in. No Docker.', 'tracker-local'],
  ['Hackathons', 'Demo that can spot duplicate rows. No Docker.', 'csv-review-local'],
  ['Hackathons', 'Clean spreadsheet data with missing values and export analytics', 'csv-review-local'],
  ['Hackathons', 'A support tool to answer questions from articles. Docker Compose.', 'help-desk-docker-chat'],
  ['Hackathons', 'Event registration using Docker Compose and Postgres', 'events-docker-auth'],
  ['Hackathons', 'Checklist, preferably Docker. Require accounts.', 'tracker-docker-auth'],
  ['Independent Developers', 'Reserve a consultation for a customer. Sign-in required.', 'appointments-docker-auth'],
  ['Independent Developers', 'A CSV data review workbench using SQLite and no Docker', 'csv-review-local'],
  ['Independent Developers', 'An internal team messaging starter with private channels', 'chat-docker-auth'],
  ['Independent Developers', 'Open an online store for small retail fulfillment', 'retail-docker-auth'],
  ['Independent Developers', 'An app to track chores with no accounts', 'tracker-local'],
  ['Small Teams', 'Offer available time slots and client appointments. Prefer PostgreSQL.', 'appointments-docker-auth'],
  ['Small Teams', 'Compare supplier quotes and record the selection', 'supplier-quotes-docker-auth'],
  ['Small Teams', 'Warehouse stock and atomic inventory transfers. Require Docker.', 'inventory-docker-auth'],
  ['Small Teams', 'A searchable self-service FAQ and knowledge base', 'help-desk-local'],
  ['Small Teams', 'Service appointment booking and automatic reminders', 'appointments-docker-auth'],
  ['Students', 'An elegant idea for next weekend', null],
  ['Hackathons', 'No Docker. PostgreSQL. A checklist.', false],
  ['Independent Developers', 'Require Docker Compose and no Docker. Track tasks.', false],
  ['Small Teams', 'An internal tool with a thing for later', null],
];

test('24 reference briefs rank tested presets, respect hard constraints, and keep unknown intent visible', () => {
  assert.equal(evaluation.length, 24);
  assert.equal(new Set(evaluation.map(([audience]) => audience)).size, 4);
  let supports = 0;
  let hits = 0;
  for (const [, brief, expected] of evaluation) {
    const { requirements, setup } = parseProjectBrief(brief);
    const { suggestions, eligible, blockers } = recommendProject(catalog, requirements, setup);
    for (const row of eligible) {
      const traits = configurationTraits(row);
      for (const [field, constraint] of Object.entries(setup)) {
        if (constraint.startsWith('require:')) assert.ok(matchesSetup(traits, field, constraint), brief);
      }
    }
    assert.ok(suggestions.length <= 3, brief);
    if (typeof expected === 'string') {
      supports++;
      if (suggestions.some(({ configuration }) => configuration.id === expected)) hits++;
      else console.info(`Top-three miss for ${expected} on ${brief}`);
    } else {
      assert.equal(suggestions.length, 0, brief);
      assert.equal(Boolean(blockers.length), expected === false, brief);
    }
  }
  assert.ok(hits / supports >= .90, `${hits}/${supports} supported briefs matched`);
  console.log(`Evaluation matched ${hits}/${supports} supported briefs in the top three.`);
});

test('editable requirements explain extensions and preferences without relaxing hard constraints', () => {
  const brief = parseProjectBrief('A service appointment booking app and automatic reminders. Prefer Docker.');
  assert.equal(brief.setup.deployment, 'prefer:docker');
  const result = recommendProject(catalog, brief.requirements, brief.setup);
  assert.equal(result.suggestions[0].configuration.id, 'appointments-docker-auth');
  assert.ok(result.suggestions[0].requirementsCovered.some(({ status, extension }) => status === 'next' && extension === 'reminders'));
  const changed = recommendProject(catalog, ['spot duplicate rows'], { deployment: 'require:local' });
  assert.equal(changed.suggestions[0].configuration.id, 'csv-review-local');
  const opposite = parseProjectBrief("Study planner. Don't use Docker Compose. No database.");
  assert.equal(opposite.setup.deployment, 'require:no-docker');
  assert.equal(opposite.setup.database, 'require:none');
  assert.equal(recommendProject(catalog, opposite.requirements, opposite.setup).eligible.length, 0);
});

test('30 discovery briefs verify the expanded catalog and its fit evidence', () => {
  const cases = [
    ['Save papers by DOI. SQLite. No Docker.', 'reading-library-local'],
    ['Build a reading library with paper annotations. No sign-in.', 'reading-library-local'],
    ['I want to track research papers, preferably SQLite.', 'reading-library-local'],
    ['A reading list for class. Add email reminders.', 'reading-library-local'],
    ['Track monthly expenses. No Docker.', 'budget-ledger-local'],
    ['A budget ledger with expense categories. SQLite.', 'budget-ledger-local'],
    ['Track income and expenses. No accounts.', 'budget-ledger-local'],
    ['Build an expense ledger and export analytics.', 'budget-ledger-local'],
    ['Track grant deadlines for nonprofit funding. Local Node.js.', 'grant-tracker-local'],
    ['A grant pipeline for a neighborhood organization.', 'grant-tracker-local'],
    ['Manage funding opportunities and grant applications. No sign-in.', 'grant-tracker-local'],
    ['Grant application tracker. Send reminders.', 'grant-tracker-local'],
    ['Publish a quiz using Docker Compose.', 'classroom-quiz-docker-auth'],
    ['Scored assessments with private quiz scores. Sign-in required.', 'classroom-quiz-docker-auth'],
    ['Create a multiple choice quiz. PostgreSQL.', 'classroom-quiz-docker-auth'],
    ['Score a quiz and print a certificate.', 'classroom-quiz-docker-auth'],
    ['Article drafts with editorial review. PostgreSQL.', 'publishing-desk-docker-auth'],
    ['Publish approved articles using Docker Compose.', 'publishing-desk-docker-auth'],
    ['I need a content publishing desk with sign-in.', 'publishing-desk-docker-auth'],
    ['Set up article approval and send notifications.', 'publishing-desk-docker-auth'],
    ['A quiet workspace for later', null],
    ['Prefer SQLite for something I will brainstorm', null],
    ['Dashboard with nice charts', null],
    ['Add printable reports in Docker Compose', null],
    ['A system with simple screens and a few buttons', null],
    ['Reading library. PostgreSQL. No Docker.', false],
    ['Monthly budget. Require Docker. No Docker.', false],
    ['Funding opportunities. No database.', false],
    ['Classroom quiz. Require accounts. No accounts.', false],
    ['Editorial publishing. Require PostgreSQL and SQLite.', false],
  ];
  const matches = new Map();
  let supported = 0;
  let topThree = 0;
  for (const [brief, expected] of cases) {
    const { requirements, setup } = parseProjectBrief(brief);
    const { eligible, suggestions, blockers } = recommendProject(catalog, requirements, setup);
    assert.ok(suggestions.length <= 3, brief);
    for (const { traits } of eligible) {
      for (const [field, constraint] of Object.entries(setup)) {
        if (constraint.startsWith('require:') || constraint === 'conflict') assert.ok(matchesSetup(traits, field, constraint), brief);
      }
    }
    if (typeof expected !== 'string') {
      assert.deepEqual(suggestions, [], brief);
      assert.equal(Boolean(blockers.length), expected === false, brief);
      continue;
    }
    supported++;
    const matching = suggestions.find(({ configuration }) => configuration.id === expected);
    if (!matching) continue;
    topThree++;
    const evidence = matching.requirementsCovered.flatMap(({ featureMatches }) => featureMatches);
    assert.ok(evidence.length && evidence.every(({ context }) => context.tests.length), brief);
    matches.set(expected, evidence);
  }
  assert.equal(cases.length, 30);
  assert.ok(topThree / supported >= .9, `${topThree}/${supported} supported briefs ranked in the top three`);
  const sources = Object.fromEntries(sourcePaths(catalog).map((path) => [path, readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')]));
  assert.equal(matches.size, 5);
  for (const [configuration, evidence] of matches) {
    const files = composeProject(catalog, sources, configuration);
    for (const { context } of evidence) {
      assert.ok([...context.sources, ...context.tests].every((path) => files.has(path)), configuration);
    }
  }
  console.log(`Discovery matched ${topThree}/${supported} supported briefs in the top three, with 10 ambiguous and incompatible cases checked.`);
});

test('first-workflow wave recommends tested setups and a scoped task for each of the five kits', () => {
  const briefs = [
    ['Review homework submissions and give feedback on coursework. Docker Compose.', 'assignments-docker-auth', 2, 'reviewer'],
    ['Promote waiting attendees for a capacity limited workshop. PostgreSQL.', 'events-docker-auth', 3, 'attendee'],
    ['Check out shared equipment and track equipment returns. Docker Compose.', 'lending-docker-auth', 2, 'custodian'],
    ['Fill volunteer shifts and track shift coverage. Docker Compose.', 'volunteers-docker-auth', 2, 'coordinator'],
    ['Submit a purchase for review and request a manager decision. No Docker. SQLite.', 'approvals-local-auth', 2, 'reviewer'],
  ];
  for (const [brief, expected, accounts, role] of briefs) {
    const { requirements, setup } = parseProjectBrief(brief);
    const { suggestions } = recommendProject(catalog, requirements, setup);
    const match = suggestions.find(({ configuration }) => configuration.id === expected);
    assert.ok(match, brief);
    assert.ok(match.requirementsCovered.some(({ featureMatches }) => featureMatches.length), brief);
    const guide = projectSetup(match);
    assert.equal(guide.requiredAccounts, accounts);
    assert.ok(guide.rolesSummary.includes(role));
    assert.ok(match.capabilities.includes(guide.workflow.task.area));
    assert.ok(match.template.context[guide.workflow.task.area].sources.some((file) => file.endsWith('/client.tsx')));
    assert.ok(guide.workflow.task.checks.length);
    assert.deepEqual(guide.steps.at(-1).commands, ['npm test']);
    assert.match(createProjectPlan(match, '', [], 0), /Confirm the result/);
  }
});

test('local Postgres lists Docker for the database and hard no-Docker rules exclude it', () => {
  const guide = projectSetup(catalog.resolve('inventory-local-auth'));
  assert.match(guide.tools, /Docker with Compose for PostgreSQL/);
  assert.deepEqual(guide.environment, ['BETTER_AUTH_SECRET', 'POSTGRES_PASSWORD', 'DATABASE_URL']);
  assert.deepEqual(guide.startup, ['docker compose up -d db', 'npm ci', 'npm run build', 'npm start']);
  const impossible = parseProjectBrief('No Docker. PostgreSQL. Inventory stock ledger.');
  assert.equal(recommendProject(catalog, impossible.requirements, impossible.setup).eligible.length, 0);
  const compose = projectSetup(catalog.resolve('events-docker-auth'));
  assert.deepEqual(compose.environment, ['BETTER_AUTH_SECRET', 'POSTGRES_PASSWORD']);
  assert.deepEqual(compose.startup, ['docker compose up --build -d']);
});

test('checklists round-trip the selected task and leave baseline identity unchanged', async () => {
  const resolved = catalog.resolve('study-planner-local');
  const tasks = [{ text: 'First task', checks: [] }, { text: 'Print <this> week', checks: ['The requested week prints.'] }];
  const checklist = createProjectPlan(resolved, 'Class notes\n# unexpected heading', tasks, 1, new Set(['tools']));
  assert.match(checklist, /^# Class notes # unexpected heading\n/);
  assert.match(checklist, /npm ci\nnpm run build\nnpm start/);
  assert.match(checklist, /prompts\/task-2.md/);
  assert.equal(readProjectPlan(checklist).next, tasks[1].text);
  assert.equal(readProjectPlan(checklist).setup[0].completed, true);
  assert.equal(readProjectPlan(checklist).setup[1].completed, false);
  assert.equal(readProjectPlan(checklist.replace('- [ ] Print', '- [x] Print')).next, tasks[0].text);
  assert.equal(readProjectPlan(new Uint8Array([0xff])), null);
  const files = new Map([['project.json', JSON.stringify({ schemaVersion: 1, configuration: 'study-planner-local', template: 'study-planner@0.1.0' })], ['file.mjs', 'hello']]);
  const original = await describeBaseline(files);
  files.set(projectPlanPath, checklist);
  const stamped = await stampProject(files);
  assert.ok(generatedPath(projectPlanPath));
  assert.equal((await describeBaseline(stamped)).baselineId, original.baselineId);
  assert.equal(stamped.get(projectPlanPath), checklist);
});

test('an unverified archive can export a reviewed handoff without implicitly including archive contents', () => {
  const files = new Map([['a.mjs', 'Selected local source'], ['b.md', 'PRIVATE UNSHARED CONTENT']]);
  const result = createInspectionHandoff(files, 'Add a print view.', ['Show the selected week.'], ['a.mjs']);
  assert.deepEqual([...result.keys()], ['AGENTS.md', 'prompts/task-1.md']);
  assert.match(result.get('AGENTS.md'), /no verified starter baseline/);
  assert.match(result.get('prompts/task-1.md'), /Selected local source/);
  assert.doesNotMatch(result.get('prompts/task-1.md'), /PRIVATE UNSHARED CONTENT/);
  assert.throws(() => createInspectionHandoff(files, 'Try', [], ['missing.mjs']), /eligible/);
});

test('coding prompts use the selected preset, real paths and an observable regression for every starter', () => {
  const sources = Object.fromEntries(sourcePaths(catalog).map(path => [path, readFileSync(new URL('../'+path,import.meta.url),'utf8')]));
  for (const template of catalog.templates) {
    for (const {id} of template.configurations) {
      const resolved = catalog.resolve(id);
      const ready = starterPrompt(resolved);
      assert.ok(ready.includes(template.name) && ready.includes(regressionCheck(template.id)), id);
      assert.ok(ready.includes(resolved.capabilities.includes('container-runtime') ? 'Docker Compose' : 'Node.js'), id);
      assert.ok(ready.includes(resolved.capabilities.includes('postgres-storage') ? 'PostgreSQL' : 'SQLite'), id);
      assert.doesNotMatch(ready, /undefined|\[object Object\]/);
      const files = composeProject(catalog,sources,id,{tasks:[
        {text:'Filter entries by title',checks:['Show matches only.']},
        {text:'Export only these results'}
      ]});
      const prompt = files.get('prompts/task-1.md');
      assert.ok(prompt.includes(template.name) && prompt.includes(id),id);
      assert.match(prompt,/Show matches only\./);
      assert.match(prompt,/Clear the query/);
      assert.doesNotMatch(prompt,/Export only these results/);
      assert.match(prompt,/## Existing behavior to verify\n\n\S/,id);
      assert.match(prompt,/npm run build.*npm test/);
      const paths = [...prompt.matchAll(/^- `([^`]+)`$/gm)].map(match=>match[1]);
      assert.ok(paths.length && paths.every(path=>files.has(path)),id);
      assert.match(files.get('prompts/task-2.md'),/special characters/);
    }
  }
});
