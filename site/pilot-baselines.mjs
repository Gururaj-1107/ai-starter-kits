import { describeBaseline } from './project-version.mjs';

const pilots = {
  'construction-local':()=>import('./baselines/construction-local.json',{with:{type:'json'}}),
  'roadmap-local':()=>import('./baselines/roadmap-local.json',{with:{type:'json'}}),
  'field-inspection-local':()=>import('./baselines/field-inspection-local.json',{with:{type:'json'}}),
  'experiment-tracker-local':()=>import('./baselines/experiment-tracker-local.json',{with:{type:'json'}}),

  'practice-local':()=>import('./baselines/practice-local.json',{with:{type:'json'}}),
  'hackathon-team-local':()=>import('./baselines/hackathon-team-local.json',{with:{type:'json'}}),
  'study-planner-local': () => import('./baselines/study-planner-local.json', {with:{type:'json'}}),
  'csv-review-local': () => import('./baselines/csv-review-local.json', {with:{type:'json'}}),
  'approvals-local-auth': () => import('./baselines/approvals-local-auth.json', {with:{type:'json'}}),
  'lending-docker-auth': () => import('./baselines/lending-docker-auth.json', {with:{type:'json'}}),
  'tracker-local': () => import('./baselines/tracker-local.json', {with:{type:'json'}}),
  'inventory-docker-auth': () => import('./baselines/inventory-docker-auth.json', {with:{type:'json'}}),
};

export async function historicalBaseline(configuration) {
  if (!Object.hasOwn(pilots, configuration)) return null;
  const { default: files } = await pilots[configuration]();
  return describeBaseline(new Map(Object.entries(files)));
}
