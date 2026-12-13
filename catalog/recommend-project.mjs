import { reviewContext } from './handoff.mjs';

const normalize = (text) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
const contains = (text, phrase) => ` ${text} `.includes(` ${normalize(phrase)} `);

// Each phrase refers to behavior covered by its starter's exported tests.
export const dictionaryVersion=3;
const aliases = {
  notifications:['notifications','internal notifications'],'csv-import':['csv import','import csv'],
  kanban:['kanban','kanban board','move cards'],filters:['saved filters','save searches'],comments:['discussion threads','record comments'],
  placement:['placement portal','student recruitment'],freelance:['freelance client','freelancer invoices'],warehouse:['warehouse stock','warehouse inventory'],submission:['hackathon submissions','hackathon showcase'],roadmap:['study roadmap','learning path'],
  calendar:['calendar export','export calendar','download calendar','ics export','export ics'],
  reporting:['csv reporting','csv summary','summary csv','summary by category'],
  activity:['activity history','recent activity','activity log'],
  'task-crud': ['checklist', 'to do list', 'track chores', 'complete tasks', 'track tasks', 'task list'],
  'article-search': ['find support articles', 'help articles', 'searchable articles', 'support articles', 'self service faq', 'knowledge base'],
  'article-answers': ['answer questions from articles', 'question answering', 'article answers', 'article chatbot', 'answer from help articles'],
  'study-scheduling': ['weekly study workload', 'plan revision sessions', 'plan my study week', 'study sessions', 'revision schedule', 'track study minutes'],
  'csv-review': ['spot duplicate rows', 'find missing cells', 'clean spreadsheet data', 'clean a csv', 'cleaned csv', 'csv review'],
  'appointment-booking': ['reserve a consultation', 'book a consultation', 'offer available time slots', 'reserve time slots', 'client appointment', 'client appointments', 'bookings'],
  'assignment-review': ['grade coursework', 'review homework submissions', 'feedback on coursework'],
  'event-waitlist': ['promote waiting attendees', 'capacity limited workshop', 'event standby list'],
  'equipment-loans': ['loan equipment', 'borrow gear', 'check out shared equipment', 'track equipment returns'],
  'volunteer-coverage': ['fill volunteer shifts', 'track shift coverage', 'volunteers sign up'],
  'approval-requests': ['request a manager decision', 'request sign off', 'submit a purchase for review'],
  'review-decisions': ['approve or reject requests', 'review another account s requests'],
};
const knownExtensions = /\b(?:payment|payments|stripe|notification|notifications|reminder|reminders|calendar sync|pdf|printable|charts|analytics|webhook|webhooks|file uploads|single sign on)\b/;
const ambiguousKeywords = new Set(['internal tool']);

export const setupFields = [
  { key: 'deployment', label: 'Runtime', choices: [['local', 'Local Node.js'], ['docker', 'Docker Compose'], ['no-docker', 'No Docker']] },
  { key: 'database', label: 'Database', choices: [['sqlite', 'SQLite'], ['postgres', 'PostgreSQL'], ['none', 'No database']] },
  { key: 'auth', label: 'Authentication', choices: [['account', 'Sign-in'], ['anonymous', 'No sign-in']] },
];

export function parseProjectBrief(brief) {
  const requirements = [...new Set(brief.split(/\r?\n|[.!?](?=\s|$)|;\s+|\s+(?:and|plus|with)\s+(?=(?:also\s+)?(?:add|include|send|support|offer|print|export|notify|automatic|email|calendar|payment)\b)/iu)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/u, '').trim()).filter(Boolean))];
  const text = normalize(brief).replace(/\b(?:must not use|do not use|don t want|don t use|exclude|avoid|forbid|cannot use|never use) (?:any |a )?/g,'no ')
    .replace(/\bno (?:auth|logins|sign up)\b/g,'no login')
    .replace(/\b(?:no|without) better auth\b/g,'no login');
  const setup = {};
  function detect(key, pairs) {
    const matches = pairs.flatMap(([value, expression]) => {
      const match = text.match(expression);
      if (!match) return [];
      const prior = text.slice(0, match.index).trimEnd();
      const preferred = /^(?:prefer|preferably)\b/.test(match[0])
        || /\b(?:prefer|preferably|ideally|if possible|would like)\s+(?:to use|using|with|use)?\s*$/.test(prior);
      return [`${preferred ? 'prefer' : 'require'}:${value}`];
    });
    const required = matches.filter((match) => match.startsWith('require')
      && !(key === 'deployment' && match === 'require:local' && matches.includes('require:no-docker')));
    if (required.length > 1) setup[key] = 'conflict';
    else if (required.length || matches.length === 1) setup[key] = required[0] ?? matches[0];
  }
  detect('deployment', [
    ['no-docker', /\b(?:no docker|without docker|avoid docker|don t use docker|cannot use docker|docker is not allowed|no containers|npm only)\b/],
    ['local', /\blocal node(?: js)?\b/],
    ['docker', /\b(?:(?:must use|requires?|need|prefer|preferably) (?:to use )?docker|docker (?:is )?required)\b|(?<!no )(?<!without )(?<!avoid )(?<!don t use )(?<!cannot use )\bdocker compose\b/],
  ]);
  detect('database', [['sqlite', /(?<!no )(?<!without )\bsqlite\b/], ['postgres', /(?<!no )(?<!without )\bpostgres(?:ql)?\b/],
    ['none', /\b(?:no database|without (?:a )?database)\b/]]);
  detect('auth', [
    ['anonymous', /\b(?:no sign in|no accounts|no login|no authentication|without (?:sign in|accounts|login|authentication))\b/],
    ['account', /(?<!no )(?<!without )\b(?:sign in required|require(?:s)? (?:sign in|accounts|login)|better auth|password protected|with sign in|authenticated accounts)\b/],
  ]);
  for(const [re,value] of [[/\b(no|without) sqlite\b/,'postgres'],[/\b(no|without) postgres(ql)?\b/,'sqlite']]){
    if(!re.test(text))continue;
    const prior=setup.database;
    setup.database=prior==='conflict'||(prior?.startsWith('require:')&&prior!=='require:'+value&&prior!=='require:none')?'conflict':prior==='require:none'?prior:'require:'+value;
  }
  return { requirements, setup };
}

export function configurationTraits(resolved) {
  const { capabilities } = resolved;
  return {
    deployment: capabilities.includes('container-runtime') ? 'docker' : 'local',
    database: capabilities.includes('postgres-storage') ? 'postgres' : 'sqlite',
    auth: capabilities.includes('account-sessions') ? 'account' : 'anonymous',
    needsDocker: capabilities.includes('container-runtime') || capabilities.includes('postgres-storage'),
  };
}

export function matchesSetup(traits, key, constraint) {
  const value = constraint?.split(':')[1];
  return key === 'deployment' && value === 'no-docker' ? !traits.needsDocker : Boolean(value && traits[key] === value);
}

function excluded(text,phrase){
 const target=' '+normalize(phrase)+' ';
 const prior=(' '+text+' ').split(target);
 return prior.length>1&&prior.slice(0,-1).every(p=>/\b(?:no|not|avoid|without|exclude|skip|never|do not include|must not have)(?: a| any)?$/.test(p));
}
export function requirementCoverage(resolved, requirements) {
  const { template, capabilities } = resolved;
  const primary = template.capabilities[0];
  const contexts = new Map(reviewContext(resolved).map((context) => [context.id, context]));
  return requirements.map((requirement) => {
    const text = normalize(requirement);
    const setup = parseProjectBrief(requirement).setup;
    const capabilitiesToCheck = [...new Set([...template.capabilities, ...(resolved.features??[]).map(f=>f.id), 'article-answers'])];
    const forbidden=[];
    const featureMatches = capabilitiesToCheck.flatMap((capability) => {
      if (!capabilities.includes(capability)) return [];
      const phrases = [...(aliases[capability] ?? []), ...(capability === primary ? template.keywords : [])];
      const matches = [...new Set(phrases.filter((phrase) => !ambiguousKeywords.has(phrase) && contains(text, phrase)))];
      for(const phrase of [...matches])if(excluded(text,phrase)){
        forbidden.push(capability);
        matches.splice(matches.indexOf(phrase),1);
      }
      return matches.length ? [{ capability, matches, context: contexts.get(capability) }] : [];
    });
    if(forbidden.length)return {requirement,status:'conflict',featureMatches,forbidden};
    const extension = [...text.matchAll(new RegExp(knownExtensions.source,'g'))].map(m=>m[0]).find(x=>!excluded(text,x));
    if(/\b(?:can|cannot|must|may|may not) (?:approve|create|read|write|update|delete|assign|review|publish|edit|export|submit)\b/.test(text))
      return {requirement,status:'next',extension:'Verify role permissions',featureMatches};
    if (extension && !featureMatches.some(({ matches }) => matches.some((phrase) => contains(phrase, extension)))) {
      return { requirement, status: 'next', extension, featureMatches };
    }
    if (featureMatches.length) return { requirement, status: 'included', featureMatches };
    const traits = configurationTraits(resolved);
    const setupMatches = setupFields.filter(({ key }) => matchesSetup(traits, key, setup[key]));
    if (setupMatches.length && Object.keys(setup).length === setupMatches.length) {
      return { requirement, status: 'included', featureMatches, setupMatches: setupMatches.map(({ key }) => key) };
    }
    return { requirement, status: 'unclear', featureMatches };
  });
}

export function recommendProject(catalog, requirements, setup, priorities=[]) {
  const rows = catalog.templates.flatMap((template) => template.configurations.map(({ id }) => {
    const resolved = catalog.resolve(id);
    const traits = configurationTraits(resolved);
    const requirementsCovered = requirementCoverage(resolved, requirements);
    const featureRows = requirementsCovered.filter(({ featureMatches }) => featureMatches.length);
    const evidence = featureRows.reduce((sum, { featureMatches }) => sum + Math.max(...featureMatches.flatMap(({ matches }) =>
      matches.map((phrase) => Math.min(5, normalize(phrase).split(' ').length)))), 0);
    const preferred = setupFields.filter(({ key }) => setup[key]?.startsWith('prefer:') && matchesSetup(traits, key, setup[key])).length;
    const weight=requirementsCovered.reduce((n,r,i)=>n+(r.featureMatches.length?({optional:1,preferred:2}[priorities[i]]??4):0),0);
    const remaining=requirementsCovered.filter(r=>r.status!=='included').length;
    return { ...resolved, weight, remaining, traits, requirementsCovered, evidence, preferred, coverage: featureRows.length };
  }));
  const required = setupFields.filter(({ key }) => setup[key]?.startsWith('require:') || setup[key] === 'conflict');
  const eligible = rows.filter(({ traits,requirementsCovered }) => !requirementsCovered.some(r=>r.forbidden)&&required.every(({ key }) => matchesSetup(traits, key, setup[key])))
    .sort((a, b) => b.weight-a.weight || b.coverage - a.coverage || a.remaining-b.remaining || b.preferred - a.preferred || b.evidence - a.evidence
      || a.features.length-b.features.length || Number(b.configuration.id === b.template.defaultConfiguration) - Number(a.configuration.id === a.template.defaultConfiguration)
      || a.configuration.id.localeCompare(b.configuration.id));
  const blockers = eligible.length ? [] : required.map(({ key, label, choices }) => {
    const value = setup[key].split(':')[1];
    return value ? `${label}: ${choices.find(([id]) => id === value)?.[1]}` : `${label}: conflicting requirements`;
  });
  if(!eligible.length&&!blockers.length)blockers.push("Remove a conflicting exclusion");
  const seen = new Set();
  const suggestions = eligible.filter(({ template, evidence }) => {
    if (!evidence || seen.has(template.id)) return false;
    seen.add(template.id);
    return true;
  }).slice(0, 3);
  return { eligible, suggestions, blockers };
}
