import { firstWorkflows } from './first-workflows.mjs';

// These starters have no guided setup exercise. Keep each check observable in the app.
const regression = {
  grocery: 'Sell an item stocked in two lots. Check the receipt, earliest expiry allocation and remaining quantities.',
  retail: 'Place an order, then cancel it. Confirm the reservation is released exactly once.',
  employees: 'Submit a weekday leave request and approve it as the manager. Check the balance and journal entry.',
  chat: 'Send a private message and reply from the second account. Reopen the conversation and verify both messages.',
  tracker: 'Create and complete a task. Reload, filter by completed tasks and confirm the task is still there.',
  'help-desk': 'Search for a seeded article, open the result, then search for an unknown phrase and check the empty state.',
  'supplier-quotes': 'Compare two quotes on one request and confirm that only one final selection can be recorded.',
  inventory: 'Receive stock and transfer part of it. Check both balances and the movement history.',
  'print-jobs': 'Claim a print ticket, complete production and verify the ticket can be picked up only once.',
  'translation-review': 'Submit a revision for review. Check that feedback remains attached to the correct revision.',
  'plant-care': 'Complete a scheduled care round twice and verify only one completion is recorded.',
  incidents: 'Acknowledge an incident and verify its new status and timeline after reloading.',
  'study-planner': 'Schedule a session and mark it complete. Check that the weekly total counts its minutes once.',
  'csv-review': 'Import a CSV with a blank cell and duplicate rows. Correct a value and verify it in the exported CSV.',
  appointments: 'Try to book the same slot twice. Confirm only one booking succeeds and cancellation releases the slot.'
};

export function regressionCheck(id) {
  const workflow = firstWorkflows[id];
  return workflow ? [...workflow.actions, workflow.result].join(' ') : regression[id];
}

export function starterPrompt({ template, capabilities, features = [] }) {
  const runtime = capabilities.includes('container-runtime') ? 'Docker Compose' : 'Node.js';
  const database = capabilities.includes('postgres-storage') ? 'PostgreSQL' : 'SQLite';
  return [
    `Read PROJECT.md, README.md and AGENTS.md, then run ${template.name} locally with ${runtime} and ${database}.`,
    'Use sample data.',
    regressionCheck(template.id),
    ...features.map(feature => 'Check '+feature.label+' with those records.'),
    'Share the local URL and report any issues.'
  ].join(' ');
}

export function needsSpecificTask(text) {
  const value = text.trim().replace(/[.!?]+$/, '');
  return !/[\p{L}]/u.test(value) || /^[a-z0-9_]+$/i.test(value)
    || /^(?:please\s+)?(?:create|make|build|fix|improve|add|do|implement)\s+(?:it|this|that|something|the app)$/i.test(value);
}

// Suggestions describe how to verify a change, never extra requirements.
const checks = [
  [/\b(?:score|scores|scoring|rank|ranking)\b/i, 'Check a known example by hand. Test both ends of the scale and missing inputs. Explain how the result was calculated.'],
  [/\b(?:filters?|filtering|search|searching)\b/i, 'Test a match and no matches. Clear the query and verify the original list returns.'],
  [/\b(?:export|download|csv|print|printable)\b/i, 'Compare the output with the selected records. Check empty results, special characters and long values.'],
  [/\b(?:payments?|checkout|refunds?)\b/i, 'Test a successful transaction, a failed attempt and a retry. Verify that a retry cannot apply the same transaction twice.'],
  [/\b(?:uploads?|import|parse)\b/i, 'Try a valid file and a malformed one. A rejected file should leave the previous data intact.'],
  [/\b(?:save|store|persist|remember|history)\b/i, 'Reload after saving and compare the result with the original input. Verify that a failed write is visible to the user.'],
  [/\b(?:page|form|modal|dashboard|mobile|layout|button|ui)\b/i, 'Check the changed screen at phone and desktop widths. Complete the flow using only the keyboard.']
];

export function suggestedChecks(text,starter) {
  if (starter === 'resume-analyzer' && /\b(?:score|scores|scoring)\b/i.test(text)) return [
    'Check the score against a sample resume and role with a known set of matches. Show which criteria contribute to the result.',
    'Test repeated keywords and a role with no usable keywords. Avoid double counting or displaying an undefined score.'
  ];
  const matches = checks.filter(([pattern]) => pattern.test(text)).slice(0,2);
  return matches.length ? matches.map(([,check]) => check) :
    ['Use a concrete example to show the result before and after the change. Test one failure case and verify recovery.'];
}
