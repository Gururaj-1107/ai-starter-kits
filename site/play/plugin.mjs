import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const bespoke = new Set(['exchange', 'rescue', 'dispatch', 'maintainer', 'shiftboard','chat','grocery','employees','retail','personal-assistant','pdf-chat','resume-analyzer']);
const simple = new Set(['approvals','tracker','help-desk']);

// Only repository-owned entries are compiled. Neither a URL nor a community ZIP supplies code.
export function demoPlugin() {
  const templates = JSON.parse(readFileSync(resolve(repo,'catalog/catalog.json'), 'utf8')).templates;
  const apps = templates.map(t => t.id).filter(id => !bespoke.has(id));
  const entries = new Map();
  const entry = (file, kind) => {
    const key = resolve(repo, file).replaceAll('\\','/') + '?play-' + kind;
    entries.set(key, file);
    return key;
  };
  const screens = apps.map(id => [id, entry(id + '/client.tsx', 'ui')]);
  const servers = apps.filter(id => !simple.has(id)).map(id => [id, entry(id + '/server.mjs', 'api')]);
  const csv = entry('csv-review/csv.mjs','csv');
  const desk = entry('local-workspace/desk.tsx','ui');
  const studio = entry('ops/studio.tsx','ui');
  const registry = pairs => 'export default {' + pairs.map(([id,path]) =>
    JSON.stringify(id) + ': () => import(' + JSON.stringify(path) + ')').join(',') + '}';
  return {
    name: 'starter-live-apps',
    enforce: 'pre',
    resolveId(id) {
      if (id === 'virtual:demo-screens' || id === 'virtual:demo-servers') return '\0' + id;
      if (entries.has(id)) return id;
    },
    load(id) {
      if (id === '\0virtual:demo-screens') return registry(screens);
      if (id === '\0virtual:demo-servers') return registry(servers);
    },
    transform(code, id) {
      const file = entries.get(id);
      if (!file) return;
      if (id.endsWith('?play-ui')) {
        const boot = "createRoot(document.getElementById('root')!).render(<AppScreen />);";
        if (file.endsWith('/client.tsx') && !code.includes(boot)) throw Error('Check demo mount in ' + file);
        // The demo switches sample identities. Keep sign-out in the downloaded app only.
        if (file === 'approvals/client.tsx') {
          code = code.replace(/^ *<button .*?post\('auth\/sign-out'\).*?>Sign out<\/button>$/m, '');
        }
        return code.replace(boot, '')
          .replace(/from\s*'(?:\.\.\/(?:ops|local-workspace)\/|\.*\/)client'/g, "from '/play/transport'")
          .replace("'../local-workspace/desk'", JSON.stringify(desk))
          .replace("'../ops/studio'", JSON.stringify(studio))
          .replaceAll('location.reload()', "window.dispatchEvent(new Event('refresh-preview'))")
          .replaceAll('fetch(', 'demoFetch(')
          .concat(code.includes('fetch(') ? "\nimport {demoFetch} from '/play/transport';" : '');
      }
      if (file === 'csv-review/csv.mjs') return code.replace('../local-workspace/server.mjs','/play/router.mjs');
      const folder = resolve(repo, file, '..');
      const postgres = code.includes('../ops/server.mjs');
      const sql = path => {
        this.addWatchFile(path);
        return readFileSync(path, 'utf8');
      };
      const dir = resolve(folder, 'migrations');
      const schema = readdirSync(dir).filter(name => name.endsWith('.sql')).sort()
        .map(name => sql(resolve(dir, name))).join('\n');
      const seed = postgres ? sql(resolve(folder,'demo.sql')) : '';
      const handler = code.replace(/'(?:\.\/|\.\.\/csv-review\/)csv\.mjs'/, JSON.stringify(csv)).replace(/import \{ fileURLToPath \} from 'node:url';/, '')
        .replace(/from\s*'\.\.\/(?:ops|local-workspace)\/(?:database|server).mjs'/g, "from '/play/router.mjs'")
        .replace(/(?:await )?serve(?:Local)?\((['"][^'"]+['"]),[\s\S]*?,\s*(?=(?:async\s*)?\(app,\s*\w+\)\s*=>)/, 'export default registerRoutes($1, ')
        .replaceAll('Buffer.byteLength(csv)', 'new TextEncoder().encode(csv).length');
      if (!handler.includes('export default registerRoutes')) throw Error('Check demo routes in ' + file);
      return handler + "\nimport {registerRoutes} from '/play/router.mjs';\nexport const setup = "
        + JSON.stringify({ postgres, schema, seed }) + ';';
    },
  };
}
