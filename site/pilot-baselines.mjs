import { describeBaseline } from './project-version.mjs';

const pilots = {
  'tracker-local': () => import('./baselines/tracker-local.json'),
  'inventory-docker-auth': () => import('./baselines/inventory-docker-auth.json'),
};

export async function historicalBaseline(configuration) {
  if (!Object.hasOwn(pilots, configuration)) return null;
  const { default: files } = await pilots[configuration]();
  return describeBaseline(new Map(Object.entries(files)));
}
