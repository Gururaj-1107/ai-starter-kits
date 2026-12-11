import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog } from '../catalog/engine.mjs';
import { configurationTraits, matchesSetup, parseProjectBrief, recommendProject } from '../catalog/recommend-project.mjs';
import { createProjectPlan, projectPlanPath, readProjectPlan } from './project-plan.mjs';
import { describeBaseline, generatedPath, stampProject } from './project-version.mjs';
import { createInspectionHandoff } from './resume-handoff.mjs';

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

test('checklists round-trip the selected task and leave baseline identity unchanged', async () => {
  const resolved = catalog.resolve('study-planner-local');
  const tasks = [{ text: 'First task', checks: [] }, { text: 'Print <this> week', checks: ['The requested week prints.'] }];
  const checklist = createProjectPlan(resolved, 'Class notes\n# unexpected heading', tasks, 1);
  assert.match(checklist, /^# Class notes # unexpected heading\n/);
  assert.match(checklist, /npm ci\nnpm run build\nnpm start/);
  assert.match(checklist, /prompts\/task-2.md/);
  assert.equal(readProjectPlan(checklist).next, tasks[1].text);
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
