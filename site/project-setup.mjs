import { roles } from '../ops/roles.mjs';

const firstWorkflows = {
  matching: {"name": "Hackathon Team Matching", "accounts": 2, "actions": ["Post an opening with a skill and a time slot.", "Apply as a builder, invite as captain and accept as the builder."], "result": "The first accepted invitation fills the opening.", "task": {"area": "matching", "text": "Filter open roles by a preferred skill.", "checks": ["Keep the original workflow and verify it after restart.", "The first accepted invitation fills the opening."]}},
  lostfound: {"name": "Campus Lost and Found", "accounts": 2, "actions": ["List a found item and a campus location.", "Request return as claimant. As finder, check the proof before confirming the handover."], "result": "Only the finder and claimant can see the proof.", "task": {"area": "lostfound", "text": "Let finders mark a pickup window on their own listings.", "checks": ["Keep the original workflow and verify it after restart.", "Only the finder and claimant can see the proof."]}},
  sharedcost: {"name": "Personal Subscription Sharing", "accounts": 2, "actions": ["Split a renewal between member and friend using their account IDs.", "Report a settlement as member and confirm it as organizer. No money moves."], "result": "Remainder cents go to the first IDs in sorted order.", "task": {"area": "sharedcost", "text": "Show the outstanding amount for each renewal.", "checks": ["Keep the original workflow and verify it after restart.", "Remainder cents go to the first IDs in sorted order."]}},
  joblog: {"name": "Job Application Tracker", "accounts": 1, "actions": ["Track an application with a follow-up date.", "Schedule an interview and record an offer or rejection."], "result": "The timeline retains each change and closes finished applications.", "task": {"area": "joblog", "text": "Filter the pipeline by recruiting stage.", "checks": ["Keep the original workflow and verify it after restart.", "The timeline retains each change and closes finished applications."]}},
  examprep: {"name": "Exam Preparation Planner", "accounts": 1, "actions": ["Add a topic and its exam date.", "Record a practice percentage and compare the next review with the exam date."], "result": "Lower scores shorten the interval. The review stays on or before the exam.", "task": {"area": "examprep", "text": "Chart progress across practice attempts.", "checks": ["Keep the original workflow and verify it after restart.", "Lower scores shorten the interval. The review stays on or before the exam."]}},
  mentordesk: {"name": "Hackathon Mentor Booking", "accounts": 2, "actions": ["Offer a one-hour mentoring session.", "As team, reserve a slot. As mentor, record advice after meeting."], "result": "A team cannot book two overlapping sessions.", "task": {"area": "mentordesk", "text": "Filter unreserved sessions by mentoring topic.", "checks": ["Closed slots stay hidden in the filtered list.", "A team cannot book two overlapping sessions."]}},
  campusrepair: {"name": "Campus Equipment Maintenance", "accounts": 2, "actions": ["Record a fault with an asset tag.", "Assign the ticket to the technician account. Record the repair and verify it as coordinator."], "result": "Only the assigned technician can document the repair.", "task": {"area": "campusrepair", "text": "Show repeat faults grouped by asset tag.", "checks": ["Separate results by tag and restrict them to the coordinator.", "Only the assigned technician can document the repair."]}},
  studygroup: {"name": "Collaborative Study Groups", "accounts": 2, "actions": ["Create a group for a subject.", "Join as a student, schedule a session as tutor and share a resource as a member."], "result": "Non-members cannot read the shared resources.", "task": {"area": "studygroup", "text": "Search the signed-in group resources by topic.", "checks": ["Exclude non-member resources from search.", "Non-members cannot read the shared resources."]}},
  proposals: {"name": "Freelancer Proposal Management", "accounts": 2, "actions": ["Send a new proposal to client using its account ID.", "Request changes as client, revise as freelancer, approve, deliver and accept."], "result": "Approval locks the latest scope before delivery.", "task": {"area": "proposals", "text": "Show pending approvals with revision counts.", "checks": ["Count only proposals awaiting the signed-in client.", "Approval locks the latest scope before delivery."]}},
  pledges: {"name": "Community Donation Coordination", "accounts": 2, "actions": ["Pledge a positive number of items.", "Schedule a pickup as coordinator, then record collected quantities."], "result": "Partial collections leave a balance and excessive quantities are refused.", "task": {"area": "pledges", "text": "Summarize uncollected items by pickup date.", "checks": ["Deduct partial collections and omit completed pledges.", "Partial collections leave a balance and excessive quantities are refused."]}},
  shiftboard: {"name": "Volunteer Shift Coordinator", "accounts": 1, "actions": ["Choose Enroll on an example, then check in."], "result": "The entry is marked Attended and persists after restart.", "task": {"area": "shiftboard", "text": "Allow standby volunteers to fill canceled shifts.", "checks": ["Verify shift updates after restarting."]}},
  maintainer: {"name": "Open Source Maintainer Dashboard", "accounts": 1, "actions": ["Choose Add issue on an example, then resolve issue."], "result": "The entry is marked Resolved and persists after restart.", "task": {"area": "maintainer", "text": "Add milestone burndown charts for open blockers.", "checks": ["Verify release updates after restarting."]}},
  dispatch: {"name": "Field Service Dispatch", "accounts": 1, "actions": ["Choose Dispatch on an example, then complete job."], "result": "The entry is marked Completed and persists after restart.", "task": {"area": "dispatch", "text": "Add service notes and a technician workload report.", "checks": ["Verify work order updates after restarting."]}},
  rescue: {"name": "Food Rescue Network", "accounts": 1, "actions": ["Choose Reserve portion on an example, then confirm pickup."], "result": "The entry is marked Collected and persists after restart.", "task": {"area": "rescue", "text": "Add a pickup manifest by recipient group.", "checks": ["Verify donation updates after restarting."]}},
  exchange: {"name": "Campus Resource Exchange", "accounts": 1, "actions": ["Choose Check out on an example, then return."], "result": "The entry is marked Returned and persists after restart.", "task": {"area": "exchange", "text": "Add a reservation queue for unavailable equipment.", "checks": ["Verify resource updates after restarting."]}},
  career: {"name": "Career Development Dashboard", "accounts": 1, "actions": ["Add an application and schedule an interview. Complete a portfolio milestone."], "result": "The dashboard keeps the next follow-up and completed goals after restarting.", "task": {"area": "career", "text": "Group follow-ups into a weekly review.", "checks": ["Preserve the original workflow and test the new behavior."]}},
  assets: {"name": "Digital Asset Library", "accounts": 1, "actions": ["Record an asset and add a second version with a distinct SHA-256 checksum."], "result": "Both versions appear and duplicate content is rejected.", "task": {"area": "assets", "text": "Filter collections by missing tags.", "checks": ["Preserve the original workflow and test the new behavior."]}},
  research: {"name": "Research Collaboration Workspace", "accounts": 2, "actions": ["Create a project, assign a contributor and review a submitted experiment."], "result": "Only the assigned contributor and lead can view the experiment.", "task": {"area": "research", "text": "Add a citation format selector.", "checks": ["Preserve the original workflow and test the new behavior."]}},
  fleet: {"name": "Vehicle Fleet Management", "accounts": 2, "actions": ["Assign a driver, record a trip and schedule maintenance."], "result": "Distance totals and service status update after each trip.", "task": {"area": "fleet", "text": "Export utilization by vehicle.", "checks": ["Preserve the original workflow and test the new behavior."]}},
  apartment: {"name": "Apartment Society Management", "accounts": 2, "actions": ["Register a resident and post dues. Reserve a facility and report a complaint as the resident."], "result": "A second reservation at the same facility and hour is rejected.", "task": {"area": "apartment", "text": "Add a filter for open complaints.", "checks": ["Preserve the original workflow and test the new behavior."]}},
  roadmap: {"name": "Personal Learning Roadmap", "accounts": 1, "actions": ["Add a skill and a dependent skill. Complete the prerequisite first."], "result": "The dependent milestone unlocks.", "task": {"area": "roadmap", "text": "Filter skills by next review date.", "checks": ["Demonstrate skill dependencies before and after applying the change."]}},
  submission: {"name": "Hackathon Submission Hub", "accounts": 2, "actions": ["Create a challenge, submit a team project and publish an approved revision."], "result": "Only published projects appear in the showcase.", "task": {"area": "submission", "text": "Add a showcase category filter.", "checks": ["Demonstrate team submissions before and after applying the change."]}},
  warehouse: {"name": "Warehouse Management System", "accounts": 2, "actions": ["Receive units, transfer stock and reconcile a physical count."], "result": "The movement history shows signed adjustments.", "task": {"area": "warehouse", "text": "Add a location stock threshold.", "checks": ["Demonstrate warehouse transfers before and after applying the change."]}},
  freelance: {"name": "Freelance Client Workspace", "accounts": 2, "actions": ["Create a client project, submit a deliverable and approve it as the client."], "result": "Only approved milestones can be invoiced.", "task": {"area": "freelance", "text": "Export outstanding balances by client.", "checks": ["Demonstrate client milestones before and after applying the change."]}},
  placement: {"name": "Campus Placement Portal", "accounts": 2, "actions": ["Publish a drive, create a student profile, apply and shortlist the application."], "result": "Only eligible students can apply.", "task": {"area": "placement", "text": "Filter open drives by eligibility.", "checks": ["Demonstrate placement drives before and after applying the change."]}},
  "resume-analyzer": {"name":"AI Resume Analyzer","actions":["Analyze the sample resume, then save the review."],"result":"The saved review can be reopened with its role and keyword coverage.","task":{"area":"resume-analyzer","text":"Filter saved reviews by target role.","checks":["Other roles stay hidden while the filter is active."]}},
  "pdf-chat": {"name":"Chat with PDF (RAG)","actions":["Ask about the travel grant in the sample, then open the page citation."],"result":"The answer links to the grant amount on page 2.","task":{"area":"pdf-chat","text":"Search saved conversations by question.","checks":["The matches keep their document and page links."]}},
  "personal-assistant": {"name":"Personal Assistant","actions":["Type “Call Sam tomorrow at 3pm”, review the date and save it."],"result":"The next day shows the task at 3 PM.","task":{"area":"personal-assistant","text":"Add an export for the selected week.","checks":["Exclude entries outside the displayed week."]}},
  restaurant: {"name": "Restaurant Service", "accounts": 3, "actions": ["Add a dish as manager. Order as server, start cooking as kitchen, then serve and settle as server."], "result": "Only the manager sees the daily sales totals.", "task": {"area": "restaurant", "text": "Add a printable table bill.", "checks": ["The bill uses the price recorded on the order."]}},
  recruitment: {"name": "Recruitment Pipeline", "accounts": 3, "actions": ["Open a job as recruiter, add an applicant, schedule a reviewer and evaluate as that reviewer."], "result": "Other reviewers cannot see the applicant.", "task": {"area": "recruitment", "text": "Add a recruiter filter by hiring stage.", "checks": ["Reviewers cannot access recruiter reports."]}},
  construction: {"name": "Construction Cost Planner", "accounts": 1, "actions": ["Create a project and record a material expense."], "result": "The variance CSV includes the signed difference in cents.", "task": {"area": "construction", "text": "Add a cost breakdown by supplier.", "checks": ["Supplier totals match the project actual cost."]}},
  practice: {"name": "Coding Practice Journal", "accounts": 1, "actions": ["Add a problem and log a retry."], "result": "The weak topic and next revision date appear.", "task": {"area": "practice", "text": "Filter the collection to problems due today.", "checks": ["Future revisions are excluded."]}},
  'service-sla': {
    name: 'Service Request and SLA Management', accounts: 3,
    actions: ['Submit a request as customer, assign an agent as dispatcher and record a response.'],
    result: 'The customer sees the response while other customers cannot access it.',
    task: { area: 'service-sla', text: 'Add a dispatcher filter for missed deadlines.', checks: ['Only overdue requests appear with the filter enabled.'] },
  },
  'hackathon-judging': {
    name: 'Hackathon Judging Platform', accounts: 3,
    actions: ['Submit a project as team, assign a separate judge as organizer and publish after scoring.'],
    result: 'The published weighted score is visible to teams.',
    task: { area: 'hackathon-judging', text: 'Export published results as CSV.', checks: ['Unpublished submissions stay private.'] },
  },
  'experiment-tracker': {
    name: 'Research Experiment Tracker',
    actions: ['Define an experiment and record two runs.'],
    result: 'Both parameter sets appear in the JSON export.',
    task: { area: 'experiment-tracker', text: 'Sort runs by metric.', checks: ['The JSON history preserves the original order.'] },
  },
  'subscription-planner': {
    name: 'Subscription and Expense Planner',
    actions: ['Add a monthly subscription and cancel it.'],
    result: 'The annual projection falls by twelve payments.',
    task: { area: 'subscription-planner', text: 'Add an upcoming renewals filter.', checks: ['Cancelled subscriptions stay hidden from upcoming renewals.'] },
  },
  'feedback-roadmap': {
    name: 'Customer feedback',
    accounts: 2,
    actions: ['Submit and vote on a feature as a customer. Advance it as maintainer.'],
    result: 'The roadmap shows one vote and the new stage after refresh.',
    task: { area: 'feedback-roadmap', text: 'Sort roadmap requests by vote count.', checks: ['Equal counts have a stable order.'] },
  },
  'equipment-lending': {
    name: 'Equipment lending',
    accounts: 2,
    actions: ['Add an item as custodian. Reserve it as a borrower, then check it out and return it as custodian.'],
    result: 'A second borrower cannot reserve the same item until return.',
    task: { area: 'equipment-lending', text: 'Add a custodian filter for overdue loans.', checks: ['Borrower visibility remains unchanged.'] },
  },
  'incident-status': {
    name: 'Incident status',
    actions: ['Register a service, report an outage and resolve it with a note.'],
    result: 'The service returns to operational outside maintenance and both timeline entries remain.',
    task: { area: 'incident-status', text: 'Filter the timeline by event type.', checks: ['Filtering does not change service status.'] },
  },
  'hackathon-team': {
    name: 'Hackathon team',
    actions: ['Create a team and add participants with skills. Filter by skill, assign a role and complete a milestone.'],
    result: 'Each participant has one assignment and completed milestones survive a reload.',
    task: { area: 'hackathon-team', text: 'Show missing skills per team.', checks: ['Assigned skills are excluded from the missing list.'] },
  },
  'recipe-scaling': {
    name: "Scale a recipe without rounding",
    actions: ["Save a four-serving recipe with 1.5 cups of an ingredient.","Scale it to three servings and reopen the original recipe."],
    result: "The scaled quantity is 9/8 cups and the saved quantity remains 1.5 cups.",
    task: { area: 'recipe-scaling', text: "Add an option to show both an exact fraction and a decimal estimate.", checks: ["The exact fraction stays visible when the rounded decimal is displayed."] },
  },
  'public-changelog': {
    name: "Publish a reviewed release",
    actions: ["Create a release draft or load the sample. Update the draft and open the published feed.","Publish the draft, then refresh the read-only feed."],
    result: "The feed shows the published release, while a new draft stays out of the feed.",
    task: { area: 'release-notes', text: "Filter the editor by draft or published status.", checks: ["The editor filter leaves the public feed unchanged."] },
  },
  'resource-directory': {
    name: "Moderate a submitted resource",
    accounts: 2,
    actions: ["Submit a synthetic resource as a contributor and open the public directory.","Sign in separately as a moderator, approve the resource, and refresh the public directory."],
    result: "Only the approved listing becomes visible in the public directory.",
    task: { area: 'directory-moderation', text: "Add a moderator-only record of publication decisions.", checks: ["Anonymous visitors and contributors cannot read the moderation record."] },
  },
  'training-matrix': {
    name: "Assign and record volunteer training",
    accounts: 2,
    actions: ["Create a course as coordinator or use the sample. Assign it to a registered volunteer.","Open the volunteer profile and mark the course complete. Refresh coordinator coverage."],
    result: "The assigned volunteer’s row shows a completion while other volunteers see no new assignment.",
    task: { area: 'training-coverage', text: "Show the completion date in the coordinator’s training coverage.", checks: ["The date appears only on completed assignments and scope is unchanged."] },
  },
  'accessibility-remediation': {
    name: 'Verify a canonical accessibility fix',
    actions: ["Add an original finding and a duplicate, then link the duplicate to the original.","Add verification notes to the original and close it."],
    result: "The canonical item records verification and the duplicate still points to it.",
    task: { area: 'accessibility-findings', text: "Filter the board to open canonical findings.",
      checks: ["Verified originals and linked duplicates are hidden when the filter is active."] },
  },
  'field-inspection': {
    name: 'Save and finalize a field inspection',
    actions: ["Create a checklist or load the sample. Start an inspection and save one item as a draft.","Check the remaining items and finalize the report. Revise the checklist and reopen the finalized report."],
    result: "The finalized report retains its original checklist items and revision.",
    task: { area: 'inspection-reports', text: "Filter inspections by their site name.",
      checks: ["A case-insensitive filter preserves both draft and finalized report details."] },
  },
  'dataset-labeling': {
    name: 'Label imported data and export results',
    actions: ["Import CSV rows with id,text headers, or load sample data. Label one row and defer another.","Refresh the queue and export the completed labels."],
    result: "The deferred row remains in the deferred queue and the CSV keeps the labeled row’s ID.",
    task: { area: 'dataset-labels', text: "Filter labeled rows by label value.",
      checks: ["Changing the screen filter leaves the export complete."] },
  },
  'conference-review': {
    name: 'Assign and review a proposal',
    accounts: 3,
    actions: ["Submit a fictional title and abstract as an author. From the chair profile, assign the proposal to a reviewer’s account ID.","Open the reviewer profile and submit a score and feedback."],
    result: "The chair sees one completed review. The reviewer sees the proposal without the author’s account details.",
    task: { area: 'proposal-review', text: "Filter the chair’s list to proposals awaiting assigned reviews.",
      checks: ["The filter includes only rows where assigned exceeds reviewed."] },
  },
  'procedure-acknowledgment': {
    name: 'Acknowledge a new procedure revision',
    accounts: 2,
    actions: ["As coordinator, publish a procedure. Acknowledge it from a separate member profile.","Publish a revision and refresh the coordinator’s coverage list."],
    result: "The same member appears pending for the new revision.",
    task: { area: 'procedure-coverage', text: "Add a coordinator-only filter for pending acknowledgments.",
      checks: ["Members cannot access coverage and the pending count follows the current revision."] },
  },
  'reading-library': {
    name: 'Save and annotate a paper',
    actions: ['Add a paper using its title and DOI, or load the sample library.',
      'Filter by topic, then change the reading stage and save an annotation.'],
    result: 'The paper keeps its reading stage and annotation after a refresh.',
    task: { area: 'paper-reading', text: 'Export the currently filtered papers as a bibliography.',
      checks: ['Only visible papers are included.', 'Each entry contains its DOI and title.'] },
  },
  'budget-ledger': {
    name: 'Check a month’s income and expenses',
    actions: ['Add an income and an expense in the same month, or load the sample ledger.',
      'Select their month and check the balance and expense categories.'],
    result: 'The balance is income minus expenses, with the selected month’s expenses grouped by category.',
    task: { area: 'monthly-budget', text: 'Export one month’s category totals as CSV.',
      checks: ['Only the selected month is included.', 'The exported totals match the on-screen totals.'] },
  },
  'grant-tracker': {
    name: 'Prepare and submit a grant application',
    actions: ['Add an application with a deadline, or load the sample applications.',
      'Mark its documents ready and change the status to Submitted.'],
    result: 'The application shows Submitted and records the status change in its history.',
    task: { area: 'grant-progress', text: 'Add a filter for open applications due in the next seven days.',
      checks: ['Overdue and submitted applications are excluded.', 'Clearing the filter restores the full list.'] },
  },
  'classroom-quiz': {
    name: 'Publish a quiz and check a score',
    accounts: 2,
    actions: ['As a teacher, publish a short quiz with one correct answer per question.',
      'In a separate learner profile, submit an answer and view the result.'],
    result: 'The learner sees their own score and the quiz accepts one attempt per learner.',
    task: { area: 'quiz-attempts', text: 'Show a teacher-only count of submitted attempts for each owned quiz.',
      checks: ['The count changes after a learner submits.', 'Learners cannot read the count endpoint.'] },
  },
  'publishing-desk': {
    name: 'Review a draft and publish an article',
    accounts: 2,
    actions: ['As the author, create a draft and request editorial review.',
      'In a separate publisher profile, approve and publish the revision. Open its public link signed out.'],
    result: 'The public link shows the approved revision and stays unchanged while the author edits a new draft.',
    task: { area: 'article-publishing', text: 'Add a publication timestamp to the public article view.',
      checks: ['Display the time of the published revision.', 'Editing a private draft leaves the public timestamp unchanged.'] },
  },
  assignments: {
    name: 'Publish, submit, and review',
    accounts: 2,
    actions: [
      'As the reviewer, publish a practice assignment, or open the seeded “Evaluate a public dataset” assignment.',
      'In a second browser profile, sign in as the student and submit an answer. Return to the reviewer profile and leave feedback.',
    ],
    result: 'The student sees the saved feedback on their own submission.',
    task: { area: 'assignment-review', text: 'Filter the reviewer queue by assignment.',
      checks: ['Selecting an assignment shows only its submissions.', 'Clearing the filter shows all reviewable submissions.', 'Student visibility stays scoped to their own submissions.'] },
  },
  events: {
    name: 'Fill an event and promote the next attendee',
    accounts: 3,
    actions: [
      'As the organizer, publish a future event with capacity one.',
      'In two separate attendee profiles, register for the event. Cancel from the confirmed account, then refresh the waitlisted account.',
    ],
    result: 'One attendee is confirmed and the other initially waits. The waiting attendee becomes confirmed after cancellation.',
    task: { area: 'event-waitlist', text: 'Add a capacity summary to the organizer view.',
      checks: ['Show confirmed places, total capacity, and the waitlist count.', 'Refresh the counts after a cancellation and promotion.', 'Attendee registration and waitlist behavior stay the same.'] },
  },
  lending: {
    name: 'Check out and return an item',
    accounts: 2,
    actions: [
      'As the custodian, add a sample item or use the seeded Field camera. Check it out to the borrower’s registered email with a future due date.',
      'Open the borrower profile to confirm the loan. Return the item from the custodian profile.',
    ],
    result: 'The item becomes available again and the completed loan retains its return time.',
    task: { area: 'equipment-loans', text: 'Add an overdue-only filter to the custodian’s loan history.',
      checks: ['Only overdue, unreturned loans appear when the filter is on.', 'Clearing the filter restores the full visible loan history.', 'Borrower visibility remains scoped to their own loans.'] },
  },
  volunteers: {
    name: 'Publish a shift and check its coverage',
    accounts: 2,
    actions: [
      'As the coordinator, publish a future shift with two places, or open the seeded Community garden morning crew shift.',
      'In a separate volunteer profile, sign up. Refresh the coordinator view to check coverage.',
    ],
    result: 'Assigned coverage increases by one and the number of open positions decreases by one.',
    task: { area: 'volunteer-coverage', text: 'Add a filter that shows only shifts with open positions.',
      checks: ['Full shifts are hidden when the filter is active.', 'Clearing the filter shows both open and full shifts.', 'Signup rules and capacity checks remain intact.'] },
  },
  approvals: {
    name: 'Submit and decide a request',
    accounts: 2,
    actions: [
      'From the requester profile, submit a sample purchase request.',
      'In a separate reviewer profile, approve it. Refresh the requester’s list.',
    ],
    result: 'The request shows Approved and no longer appears in the pending review queue.',
    task: { area: 'approval-requests', text: 'Filter the requester’s own list by decision status.',
      checks: ['Pending, approved, and rejected filters show only matching requests.', 'Clearing the filter shows all of the signed-in requester’s requests.', 'The filter does not expose another account’s requests.'] },
  },
};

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
