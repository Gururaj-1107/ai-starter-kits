import { needsSpecificTask, regressionCheck, suggestedChecks } from './prompt-guidance.mjs';

const capabilityNames = {
  matching: "Post skill openings, compare availability and accept team invitations across accounts.",
  lostfound: "List recovered items, review private proof of ownership and confirm campus handovers.",
  sharedcost: "Split subscription renewals across group members, report settlements and reconcile cents without processing payments.",
  joblog: "Log recruiting stages, plan interviews and prioritize due follow-ups with a dated application timeline.",
  examprep: "Record practice scores, highlight weak topics and space reviews ahead of the exam date.",
  mentordesk: "Offer focused mentoring sessions, book a slot and prevent overlapping team and mentor commitments.",
  campusrepair: "Report asset faults, assign technicians, record repairs and review service history before reopening equipment.",
  studygroup: "Create groups, share study schedules and let members exchange resources privately.",
  proposals: "Negotiate proposal revisions, approve a scope and submit deliverables for client acceptance.",
  pledges: "Coordinate item pledges, schedule collection windows and record fulfilled pickups without processing payments.",
  shiftboard: "Volunteer Shift Coordinator",
  maintainer: "Open Source Maintainer Dashboard",
  dispatch: "Field Service Dispatch",
  rescue: "Food Rescue Network",
  exchange: "Campus Resource Exchange",
  'csv-import':'Validated CSV import',notifications:'Internal notifications',
  apartment:'Resident services and reservations',fleet:'Vehicle assignment and utilization',
  research:'Experiment submission and review',assets:'Asset metadata and version checksums',
  career:'Applications and development milestones',
  comments: 'Private discussions',
  filters: 'Saved filters',
  kanban: 'Kanban board',
  roadmap: 'Skill dependencies',
  submission: 'Team submissions',
  warehouse: 'Warehouse transfers',
  freelance: 'Client milestones',
  placement: 'Placement drives',
  "resume-analyzer": "Compare a PDF resume with a role, identify missing keywords and export a writing report",
  "pdf-chat": "Ask questions about a PDF, inspect highlighted sources and export a conversation with page references",
  "personal-assistant": "Capture tasks and notes in plain English, review a daily plan and resolve scheduling conflicts",
  'local-generation': 'Optional generation with a local Ollama model',
  restaurant: 'Restaurant orders',
  recruitment: 'Interview scheduling',
  construction: 'Construction costs',
  practice: 'Coding practice',
  calendar:'Calendar export', reporting:'CSV reporting', activity:'Activity history',
  'service-sla': 'Assign private service requests and monitor priority response deadlines',
  'hackathon-judging': 'Assign judges to team submissions and publish weighted results',
  'experiment-tracker': 'Compare numeric metrics across reproducible experiment runs with parameters and notes',
  'subscription-planner': 'Track recurring subscriptions, compare monthly and annual costs and export a CSV',
  'feedback-roadmap': 'Collect feature requests, vote once per account and publish roadmap stages',
  'equipment-lending': 'Reserve shared equipment and manage checkout, overdue loans and returns',
  'incident-status': 'Record service availability and incident timelines with maintenance windows on one local console',
  'hackathon-team': 'Match skills to team roles and track team milestones on one organizer laptop',
  'study-scheduling': 'Schedule study sessions before assignment deadlines and track planned and completed minutes by week',
  'csv-review': 'Import bounded CSV files, flag missing values and duplicates, edit rows, and export spreadsheet-safe CSV',
  'appointment-booking': 'Staff availability and client-owned bookings with atomic slot reservation and cancellation',
  'paper-reading': 'Capture DOI references and manage reading stages, topics, and annotations',
  'monthly-budget': 'Record income and expenses in integer cents and view monthly and category totals',
  'grant-progress': 'Track grant deadlines, preparation, and application status with a readiness check',
  'quiz-attempts': 'Publish scored quizzes and keep answer keys and each learner’s result private',
  'article-publishing': 'Review private drafts and publish a stable approved revision',
  'accessibility-findings': 'Record accessibility findings, link duplicates, and verify canonical fixes',
  'inspection-reports': 'Create a site inspection from a versioned checklist and preserve the original items after finalization',
  'dataset-labels': 'Import stable CSV row IDs, assign or defer labels, and export labeled rows',
  'proposal-review': 'Accept private proposals and allow one review per anonymous assignment',
  'procedure-coverage': 'Publish immutable procedure revisions and track member acknowledgments by revision',
  'recipe-scaling': 'Save original ingredient quantities and scale serving counts with exact fractions',
  'release-notes': 'Edit release drafts and publish immutable entries to a read-only feed',
  'directory-moderation': 'Submit resources privately and expose only moderator-approved listings',
  'training-coverage': 'Assign courses to registered volunteers and record each volunteer’s completion once',
  'task-crud': 'Create, list, edit, complete, filter, and delete tasks',
  'article-search': 'Search the seeded help articles',
  'article-answers': 'Answer from bundled articles and report when none match',
  'account-sessions': 'Email/password sessions with per-account access control',
  'approval-requests': 'Submit private requests and track their status',
  'review-decisions': 'Review other accounts’ pending requests and record final decisions',
  'local-runtime': 'Local Node.js startup',
  'container-runtime': 'Docker Compose startup with a persistent SQLite volume',
  'grocery-lot-control': 'Storefront search and department browsing, cart and barcode checkout, lot receiving, first-expiring allocation, receipts, and stock movement history',
  'grocery-purchasing': 'Supplier purchase orders, replenishment shortfalls, partial deliveries, and lot-level delivery traceability',
  'retail-fulfillment': 'Shopper-owned orders, idempotent stock reservation, cancellation, packing, tracking, and fulfillment history',
  'employee-leave-desk': 'Employee directory and reporting lines, role-scoped attendance, scoped leave approval, overlap checks, and weekday entitlement journal',
  'realtime-chat': 'Private channels and direct messages with real-time events, typing, replies, unread counts, and durable message history',
  'print-job-tickets': 'Dispatch, exclusive operator claims, production status, and pickup for print tickets',
  'translation-reviews': 'Private contributor drafts, review decisions, and revision-linked feedback',
  'quote-comparison': 'Requester-owned purchase requests, competing quotes, and one documented selection with read-only reviewer access',
  'stock-ledger': 'Postgres stock receipts, withdrawals, transfers, movement history, and manager-configured reorder thresholds',
  'care-rounds': 'Coordinator-managed recurring plant schedules and dated care rounds with one completion per plant schedule and date',
  'incident-workflow': 'Incident roles, atomic transitions, timestamps, and an audit timeline',
  'assignment-review': 'Publish assignments and review private student submissions with immutable feedback',
  'event-waitlist': 'Register for capacity-limited events and promote the earliest waiting attendee after a cancellation',
  'equipment-loans': 'Record one active loan per item, track returns, and flag overdue loans',
  'volunteer-coverage': 'Publish capacity-limited volunteer shifts, prevent duplicate signups, and report open positions',
};

export function reviewContext({ template, capabilities,features=[] }) {
  return Object.entries(template.context).filter(([key]) => capabilities.includes(key))
    .map(([id, context]) => ({ id, label: capabilityNames[id] ?? id, ...context })).concat(features.map(f=>({id:f.id,label:f.label,
      sources:[f.component,...f.files.map(item=>item.output)],tests:f.tests})));
}

export function workingFeatures({ capabilities, features = [] }) {
  const included = capabilities.filter((id) => capabilityNames[id]).map((id) => id === 'container-runtime' && capabilities.includes('postgres-storage')
    ? 'Docker Compose startup with a persistent Postgres volume' : capabilityNames[id]);
  return [...new Set([...included, ...features.map(feature => feature.label)])];
}

function literalBlock(text) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((group) => group.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

export function createHandoff(resolved, filePaths, tasks = []) {
  if (!Array.isArray(tasks) || tasks.length > 8) throw new Error('Review up to eight implementation tasks.');
  const { template, configuration, capabilities } = resolved;
  const features = workingFeatures(resolved);
  const areas = reviewContext(resolved);
  const existing = new Set(filePaths);
  const server = `${template.id}/server.mjs`;
  const client = `${template.id}/client.tsx`;
  const test = capabilities.includes('postgres-storage') ? 'ops' : capabilities.includes('approval-requests') ? 'approval'
    : template.files.some(({ output }) => output === 'tests/local-workflow.test.mjs') ? 'local-workflow' : 'starter';
  const command = capabilities.includes('container-runtime') ? 'Docker Compose is available for this configuration.' : 'Run on local Node.js.';
  const agents = [
    `# ${template.name} agent guide`, '',
    `Configuration \`${configuration.id}\` uses React/Vite, Express, and ${capabilities.includes('postgres-storage') ? 'Postgres' : 'SQLite'}. ${command}`, '',
    '## Working capabilities', '', ...features.map((feature) => `- ${feature}.`), '',
    '## Entry points', '', `- \`${client}\` contains the browser UI.`,
    `- \`${server}\` hosts the UI and API. Migrations live beside the server.`,
    '- `README.md` covers setup and local configuration.',
    '- `tests/' + test + '.test.mjs` starts the built server and verifies prebuilt behavior.', '',
    '## Verify changes', '',
    'Run `npm ci`, `npm run build`, and `npm test`. Apply repository and API changes in the smallest relevant scope.',
    'Keep secrets in the environment and preserve the data ownership checks when authentication is present.',
    ...(capabilities.includes('care-rounds') ? ['Preserve coordinator-only schedule creation and one completion per scheduled occurrence.'] : []),
    ...(capabilities.includes('quote-comparison') ? ['Keep the selected quote on its own purchase request and preserve the final decision under concurrent writes.'] : []),
    ...(capabilities.includes('approval-requests') ? ['Keep reviewer grants operator-only. Preserve the restriction on self-review and keep final decisions immutable.'] : []), '',
  ].join('\n');
  const prompts = tasks.map((task, index) => {
    if (typeof task?.text !== 'string' || task.text.length > 700 || !task.text.trim()) {
      throw new Error('Each reviewed task must contain 1–700 characters.');
    }
    if (task.checks !== undefined && (!Array.isArray(task.checks) || task.checks.length > 8
      || task.checks.some((check) => typeof check !== 'string' || check.length > 300))) {
      throw new Error('Use up to eight acceptance checks, each 300 characters or shorter.');
    }
    const context = areas.find(({ id }) => id === task.area) ?? areas[0];
    const relevant = [...new Set([...(context?.sources ?? [server, client]), ...(context?.tests ?? ['tests/starter.test.mjs'])])]
      .filter((path) => existing.has(path));
    const checks = task.checks?.map((check) => check.trim()).filter(Boolean) ?? [];
    const baseline = regressionCheck(template.id);
    const prompt = [
      `# Task ${index + 1} — ${template.name}`, '',
      `Work in the existing \`${configuration.id}\` project (React/Vite, Express, ${capabilities.includes('postgres-storage') ? 'PostgreSQL' : 'SQLite'}). Read \`AGENTS.md\` and \`PROJECT.md\` in the extracted project.`,
      ...(context ? [`Focus on the ${context.id.replaceAll('-', ' ')} workflow.`] : []),
      '', '## Requested change', '', literalBlock(task.text.trim()), '',
      'Prerequisites: '+(task.prerequisites?.join(', ')||'none')+'. Stop if any are unfinished.',
      ...(needsSpecificTask(task.text) ? ['Ask the author what should change and what outcome they expect before editing.', ''] : []),
      '## Implementation', '',
      'Trace the current behavior before editing. Reuse existing components and APIs and limit changes to this request.',
      ...(capabilities.includes('account-sessions') ? ['Preserve server-side ownership and permission checks. Test with a second account that lacks access.'] : []),
      ...(relevant.length ? ['', ...relevant.map(path => `- \`${path}\``)] : []),
      '', '## Acceptance checks', '',
      ...(checks.length ? [literalBlock(checks.join('\n')), ''] : []),
      ...suggestedChecks(task.text,template.id).map(check => '- ' + check),
      ...(baseline ? ['', '## Existing behavior to verify', '', baseline] : []),
      '', 'Add or update focused tests. Run \`npm run build\` and \`npm test\`. Summarize changed files, report actual results and flag any checks you could not run. Record changes and check results in PROJECT_MEMORY.md. Leave failed checks open.', '',
    ].join('\n');
    return { path: `prompts/task-${index + 1}.md`, contents: prompt };
  });
  return { agents, prompts };
}
