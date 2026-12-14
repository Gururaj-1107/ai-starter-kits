import { roles } from '../ops/roles.mjs';

import { firstWorkflows } from '../catalog/first-workflows.mjs';

const builtInSamples = {
  joblog: 'Use Load sample data after startup.',
  examprep: 'Use Load sample data after startup.',
  shiftboard: 'Use Load sample data after startup.',
  maintainer: 'Use Load sample data after startup.',
  dispatch: 'Use Load sample data after startup.',
  rescue: 'Use Load sample data after startup.',
  exchange: 'Use Load sample data after startup.',
  career: 'Use Load sample data after startup.',
  assets: 'Use Load sample data after startup.',
  "resume-analyzer": "Start with the built-in sample, or supply your own document.",
  "pdf-chat": "Start with the built-in sample, or supply your own document.",
  "personal-assistant": "Select Load sample day in an empty workspace.",
  'experiment-tracker': 'Use Load sample data after startup.',
  roadmap: 'Use Load sample data after startup.',
  practice: 'Use Load sample data after startup.',
  construction: 'Use Load sample data after startup.',
  'subscription-planner': 'Use Load sample data after startup.',
  'hackathon-team': 'Use Load sample data to add a team and participant.',
  'incident-status': 'Use Load sample data to register a sample service.',
  'recipe-scaling': 'Use Load sample data after startup.',
  'public-changelog': 'Use Load sample data after startup.',
  'accessibility-remediation': 'Use Load sample data after startup.',
  'field-inspection': 'Use Load sample data after startup.',
  'dataset-labeling': 'Use Load sample data after startup.',
  'help-desk': 'Bundled help articles are available after startup.',
  'study-planner': 'Use Load sample plan after startup.',
  'csv-review': 'Use Load sample and replace dataset after startup.',
  'reading-library': 'Use Load sample data after startup.',
  'budget-ledger': 'Use Load sample data after startup.',
  'grant-tracker': 'Use Load sample data after startup.',
  approvals: 'Create a sample request yourself.',
};

export function projectSetup({ template, capabilities }) {
  const docker = capabilities.includes('container-runtime');
  const postgres = capabilities.includes('postgres-storage');
  const authenticated = capabilities.includes('account-sessions');
  const kind = template.id;
  const workflow = firstWorkflows[kind];
  const roleNames = roles[kind] ?? [];
  const tools = docker ? 'Docker with Compose for the app'
    : postgres ? 'Node.js pinned in .nvmrc and Docker with Compose for PostgreSQL'
      : 'Node.js pinned in .nvmrc';
  const environment = [
    ...(authenticated ? ['BETTER_AUTH_SECRET'] : []),
    ...(postgres ? ['POSTGRES_PASSWORD'] : []),
    ...(postgres && !docker ? ['DATABASE_URL'] : []),
  ];
  const startup = docker ? ['docker compose up --build -d']
    : [...(postgres ? ['docker compose up -d db'] : []), 'npm ci', 'npm run build', 'npm start'];
  const grant = kind === 'approvals'
    ? (docker ? 'docker compose exec approvals node approvals/grant-reviewer.mjs REGISTERED_USER_ID'
      : 'npm run grant-reviewer -- REGISTERED_USER_ID')
    : roleNames.length ? (docker ? `docker compose exec app node ops/grant-role.mjs ${kind} ROLE REGISTERED_USER_ID`
      : 'npm run grant-role -- ROLE REGISTERED_USER_ID') : null;
  const seedCommand = postgres ? (docker
    ? `docker compose exec app node ops/seed-demo.mjs ${kind}${kind === 'chat' ? ' REGISTERED_USER_ID' : ''}`
    : `npm run seed-demo${kind === 'chat' ? ' -- REGISTERED_USER_ID' : ''}`) : null;
  const sample = seedCommand ? 'Synthetic data can be seeded after startup.'
    : builtInSamples[kind] ?? 'Create a sample record after startup.';
  const rolesSummary = kind === 'approvals' ? 'Requester and an operator-granted reviewer'
    : roleNames.length ? roleNames.join(', ') : authenticated ? 'A registered account' : null;
  const steps = [
    { id: 'tools', label: `Have the required tools ready: ${tools}.` },
    ...(environment.length ? [{ id: 'environment', label: `Copy .env.example to .env and set ${environment.join(', ')} as described in README.md.` }] : []),
    { id: 'start', label: 'Start the extracted project and open the local URL in README.md.', commands: startup },
    ...(rolesSummary ? [{
      id: 'accounts', label: workflow
        ? `Register ${workflow.accounts} accounts in separate browser profiles for ${rolesSummary}. Copy their Account IDs and grant ${kind === 'approvals' ? 'only the reviewer role' : 'the required roles'} as described in README.md.`
        : `Prepare sign-in for ${rolesSummary}. Follow README.md for any required role grants.`,
      commands: grant ? [grant] : [],
    }] : []),
    ...(workflow ? workflow.actions.map((label, index) => ({ id: `workflow-${index + 1}`, label })) : []),
    ...(workflow ? [{ id: 'result', label: `Confirm the result: ${workflow.result}` }] : []),
    { id: 'verify', label: postgres
      ? 'On the host, use the pinned Node.js version and the local PostgreSQL verification settings in README.md. If starting from Compose, install dependencies and build on the host before running the test.'
      : 'Run verification from the extracted folder. For a Compose-only setup, use the pinned Node.js version to install dependencies and build on the host first.',
    commands: ['npm test'] },
  ];
  return { tools, environment, rolesSummary, requiredAccounts: workflow?.accounts, startup, sample, seedCommand, steps, workflow };
}
