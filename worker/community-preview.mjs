import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { createCatalog } from '../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../catalog/compose.mjs';
import { archiveBytes } from '../community/contract.mjs';
import { qualityRubric } from '../community/quality.mjs';
import { archiveProject } from '../site/archive.mjs';

const host = '127.0.0.1';
const reviewerId = 'sample-admin';
const read = (path, encoding) => readFile(new URL(`../${path}`, import.meta.url), encoding);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const contentTypes = { wasm:'application/wasm', json:'application/json', data:'application/octet-stream', html: 'text/html', css: 'text/css', js: 'text/javascript', txt: 'text/plain', svg: 'image/svg+xml',
  png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', woff2: 'font/woff2' };

async function seedListing(worker, origin, contributor, maintainer) {
  const catalog = createCatalog(JSON.parse(await read('catalog/catalog.json', 'utf8')));
  const sources = Object.fromEntries(await Promise.all(sourcePaths(catalog, 'retail').map(async (path) => [path, await read(path, 'utf8')])));
  const files = composeProject(catalog, sources, 'retail-docker-auth');
  const manifest = { schemaVersion: 1, slug: 'alder-orbit-sample', version: '1.0.0', license: 'MIT' };
  files.set('starterkit.json', JSON.stringify(manifest));
  const archive = archiveProject(files);
  const photo = await read('site/public/previews/retail.png');

  async function call(path, session, { method = 'POST', data, body, type } = {}) {
    const headers = new Headers(session);
    headers.set('origin', origin);
    if (data) {
      headers.set('content-type', 'application/json');
      body = JSON.stringify(data);
    } else if (body) {
      headers.set('content-type', type);
      headers.set('x-upload-length', String(body.byteLength));
      headers.set('x-upload-sha256', sha256(body));
    }
    const response = await worker.dispatchFetch(`${origin}/api/v1/community${path}`, { method, headers, body });
    if (!response.ok) throw new Error(`Community sample request ${path} returned ${response.status}`);
    return response.json();
  }

  const { id } = await call('/submissions', contributor, { data: {
    manifest, title: 'Alder & Orbit sample storefront', category: 'Retail',
    description: 'A runnable retail project with a searchable catalog, a shopper cart, and a merchant fulfillment workspace.',
    sourceUrl:'https://github.com/Gururaj-1107/ai-starter-kits', stack:['React','SQLite'], screenshotCount: 1, rightsConfirmed: true,
  } });
  await call(`/submissions/${id}/archive`, contributor, { method: 'PUT', body: archive, type: 'application/zip' });
  await call(`/submissions/${id}/1`, contributor, { method: 'PUT', body: photo, type: 'image/png' });
  await call(`/submissions/${id}/submit`, contributor);
  const quality = { rubricVersion: 1, testedConfiguration: 'Local preview fixture',
    factors: Object.fromEntries(qualityRubric.map(({ id }) => [id, { rating: 0, note: 'Sample scorecard for the local preview.' }])) };
  await call(`/submissions/${id}/review`, maintainer, { data: { decision: 'approve',round:1, sha256: sha256(archive), verified: true, quality } });
}

function sendJson(response, status, data, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  response.end(JSON.stringify(data));
}

async function requestBody(request, maxBytes) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maxBytes) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

export async function startCommunityPreview({ port = 4181, repositories = false, uploads = !repositories, oauth = null, googleAvailable = false } = {}) {
  let revision='local';
  if(repositories){
    try{
      revision=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8',cwd:new URL('../',import.meta.url)}).trim();
    }catch{/* Unpacked source without Git history. */}
  }
  const hostname=oauth?"localhost":host;
  const origin = `http://${hostname}:${port}`;
  const secret = randomBytes(32).toString('hex');
  const bundle = fileURLToPath(new URL('../.verify/worker-integration/index.js', import.meta.url));
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: bundle, modulesRoot: dirname(bundle),
    compatibilityDate: '2026-12-09', compatibilityFlags: ['nodejs_compat'],
    d1Databases: { DB: 'community-preview' }, r2Buckets: { COMMUNITY_FILES: 'community-preview' },
    bindings: { BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: secret, ...oauth, COMMUNITY_LOCAL_PREVIEW: String(!oauth),
      DISCUSSIONS_ENABLED:String(repositories),SHOWCASE_ENABLED:String(repositories), REPOSITORIES_ENABLED:String(repositories), COMMUNITY_ENABLED: String(uploads), COMMUNITY_REVIEWER_IDS: oauth ? '' : reviewerId },
  }));

  try {
    const db = await worker.getD1Database('DB');
    for (const migration of ['0001_auth.sql', '0002_projects.sql', '0003_community.sql', '0004_community_creators.sql', '0005_community_quality.sql','0006_blueprints.sql','0007_studio.sql','0008_library.sql','0009_repositories.sql','0010_repository_updates.sql','0011_submission_stack.sql','0012_submission_guide.sql','0013_review_history.sql','0014_template_reports.sql','0015_community_retests.sql','0016_showcase.sql','0017_discussions.sql','0018_creator.sql','0019_workflow_checks.sql','0020_creator_review.sql']) {
      const sql = await read(`worker/migrations/${migration}`, 'utf8');
      await db.batch(sql.trim().split(/;\s*(?=(?:CREATE|INSERT|DROP)\b|$)/i).filter(Boolean).map((statement) => db.prepare(statement)));
    }
    const auth = oauth ? null : betterAuth({ baseURL: origin, secret, database: db, plugins: [testUtils()] });
    const accounts = auth && (await auth.$context).test;
    const roles = new Map([['user', 'sample-user'], ['creator','sample-creator'], ['admin', reviewerId]]);
    if(accounts)for (const [role, id] of roles) {
      await accounts.saveUser(accounts.createUser({ id, name: `Sample ${role}`, email: `${id}@example.test` }));
    }
    if(accounts&&!repositories)await seedListing(worker, origin, await accounts.getAuthHeaders({ userId: roles.get('user') }),
      await accounts.getAuthHeaders({ userId: reviewerId }));

    const server = createServer(async (request, response) => {
      try {
        const url = new URL(request.url, origin);
        if (url.origin !== origin || request.headers.host !== `${hostname}:${port}`) {
          return sendJson(response, 403, { error: 'Use the local preview address.' });
        }
        // Only this loopback server can issue sessions for the preview accounts.
        if (url.pathname === '/api/v1/community-preview/session') {
          if(oauth)return sendJson(response,404,{error:'Unavailable'});
          if (request.method !== 'POST') return sendJson(response, 405, { error: 'Use POST to sign in.' }, { Allow: 'POST' });
          if (request.headers.origin !== origin) return sendJson(response, 403, { error: 'Request origin is not allowed.' });
          if (request.headers['content-type'] !== 'application/json') return sendJson(response, 415, { error: 'Use JSON to sign in.' });
          const body = await requestBody(request, 1024);
          let userId;
          try { userId = roles.get(JSON.parse(body)?.role); } catch { /* Invalid request body. */ }
          if (!userId) return sendJson(response, 400, { error: 'Choose a sample account.' });
          const headers = await accounts.getAuthHeaders({ userId });
          return sendJson(response, 200, { ok: true }, { 'Set-Cookie': `${headers.get('cookie')}; Path=/; HttpOnly; SameSite=Lax` });
        }
        if (url.pathname.startsWith('/api/')) {
          const body = await requestBody(request, archiveBytes);
          if (!body) return sendJson(response, 413, { error: 'The upload exceeds 16 MiB.' });
          const result = await worker.dispatchFetch(url.href, { method: request.method, headers: request.headers,
            redirect: 'manual',
            body: body.length ? body : undefined });
          const headers = Object.fromEntries(result.headers);
          const cookies = result.headers.getSetCookie();
          if (cookies.length) headers['set-cookie'] = cookies;
          const bytes = Buffer.from(await result.arrayBuffer());
          response.writeHead(result.status, headers).end(bytes);
          return;
        }
        if(!['GET','HEAD'].includes(request.method))return sendJson(response,405,{error:'Read-only preview assets.'});
        const path = url.pathname.endsWith('/') ? `${url.pathname.slice(1)}index.html` : url.pathname.slice(1);
        if (!/^(?:[a-z0-9_-]+\.html|[a-z0-9-]+\/index\.html|(?:third-party-notices\.txt|[a-z-]+\.json)|(?:assets|previews|fonts|community|showcase|workflows)\/[a-z0-9_.-]+)$/i.test(path)) {
          response.writeHead(404).end();
          return;
        }
        let body = await read(`site-dist/${path}`);
        if(repositories && path.endsWith('index.html')){
          const badge='<aside class="local-preview-banner"'+(googleAvailable&&!oauth?' data-oauth-preview':'')+'>Local preview &middot; '+revision+' &middot; '+(oauth?'Real OAuth':'Test accounts')+' and temporary data</aside>';
          body=body.toString().replace(/<body[^>]*>/,tag=>tag+badge);
        }
        response.setHeader('Cache-Control',path.startsWith('assets/')?'public, max-age=31536000, immutable':'no-store');
        response.writeHead(200, { 'Content-Type': contentTypes[path.split('.').at(-1)] ?? 'application/octet-stream' });
        response.end(body);
      } catch (error) {
        if (error.code === 'ENOENT') response.writeHead(404).end();
        else sendJson(response, 500, { error: 'The local preview could not complete the request.' });
      }
    });
    await new Promise((ready, failed) => server.once('error', failed).listen(port, host, ready));
    return { origin, async close() {
      await new Promise((resolve,reject)=>{server.close(error=>error?reject(error):resolve());server.closeAllConnections()});
      await worker.dispose();
    } };
  } catch (error) {
    await worker.dispose();
    throw error;
  }
}

if (import.meta.main) {
  const preview = await startCommunityPreview({repositories:process.argv.includes('--full')});
  if(process.argv.includes('--full'))console.log('Local full-stack preview at '+preview.origin+'/');
  console.log(`Local Community catalog: ${preview.origin}/community/`);
  await new Promise((complete) => process.once('SIGINT', complete));
  await preview.close();
}
