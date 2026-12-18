import assert from 'node:assert/strict';
import { randomBytes, createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

test('bundled Worker isolates authenticated D1 projects and revisions', async (t) => {
  const origin = 'https://starter.test';
  const secret = randomBytes(32).toString('hex');
  const bundle = fileURLToPath(new URL('../.verify/worker-integration/index.js', import.meta.url));
  // Intercept only the test Worker's outbound calls. Keep the real callback and session handlers.
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const key={...publicKey.export({format:'jwk'}),alg:'RS256',kid:'local',use:'sig'};
  const challenges=new Map();
  let googleEmail='preview@example.test';
  let githubEmail='preview@example.test',verified=true,githubId=700;
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: bundle, modulesRoot: dirname(bundle),
    compatibilityDate: '2026-12-09', compatibilityFlags: ['nodejs_compat'], cf: false,
    async outboundService(request) {
      if(request.url==='https://github.com/login/oauth/access_token')
        return Response.json({access_token:'mock-gh',token_type:'bearer',scope:'read:user,user:email'});
      if(request.url==='https://api.github.com/user')return Response.json({id:githubId,login:'tester',name:'Tester',email:null});
      if(request.url==='https://api.github.com/user/emails')return Response.json([{primary:true,verified,email:githubEmail}]);
      if(request.url==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[key]});
      if(request.url!=='https://oauth2.googleapis.com/token')return new Response(null,{status:404});
      const form=new URLSearchParams(await request.text());
      const code=form.get('code');
      const challenge=createHash('sha256').update(form.get('code_verifier')||'').digest('base64url');
      if(challenges.get(code)!==challenge||form.get('redirect_uri')!==origin+'/api/auth/callback/google')
        return Response.json({error:'invalid_grant'},{status:400});
      challenges.delete(code);
      const now=Math.floor(Date.now()/1000);
      const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
      const body=encode({kid:'local',alg:'RS256'})+'.'+encode({
        iss:'https://accounts.google.com',aud:'fixture',sub:'test-'+googleEmail,iat:now,exp:now+600,
        email:googleEmail,name:'Preview',email_verified:true
      });
      const signature=sign('sha256',Buffer.from(body),privateKey).toString('base64url');
      return Response.json({access_token:'local-only',token_type:'Bearer',expires_in:600,id_token:body+'.'+signature});
    },
    d1Databases: { DB: 'worker-integration' },
    bindings: { REPOSITORIES_ENABLED:'true', BETTER_AUTH_URL: origin, BETTER_AUTH_SECRET: secret,
      GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',GITHUB_CLIENT_ID: 'local-fixture', GITHUB_CLIENT_SECRET: 'local-fixture' },
  }));
  t.after(() => worker.dispose());
  const db = await worker.getD1Database('DB');
  for (const file of ['0001_auth.sql', '0002_projects.sql','0006_blueprints.sql','0007_studio.sql','0008_library.sql']) {
    const migration = await readFile(new URL(`./migrations/${file}`, import.meta.url), 'utf8');
    const statements = migration.trim().split(/;\s*(?=CREATE\b|$)/i).filter(Boolean);
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }

  // Only this test provisions fixture sessions. The Worker uses its normal authentication handler.
  const fixtures = betterAuth({ baseURL: origin, secret, database: db, plugins: [testUtils()] });
  const { test: fixture } = await fixtures.$context;
  const owner = await fixture.saveUser(fixture.createUser({ email: 'owner@example.test' }));
  const other = await fixture.saveUser(fixture.createUser({ email: 'other@example.test' }));
  const first = await fixture.getAuthHeaders({ userId: owner.id });
  const second = await fixture.getAuthHeaders({ userId: owner.id });
  const stranger = await fixture.getAuthHeaders({ userId: other.id });
  assert.notEqual(first.get('cookie'), second.get('cookie'));

  async function call(path, { session, method = 'GET', body, status = 200 } = {}) {
    const headers = new Headers(session);
    headers.set('Origin', origin);
    if (body) headers.set('Content-Type', 'application/json');
    const result = await worker.dispatchFetch(origin + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    const output = await result.json();
    assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(output)}`);
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
    return output;
  }

  assert.deepEqual((await call('/api/v1/status')).providers,['google','github']);
  for(const provider of ['google','github']){
    const result=await call('/api/auth/sign-in/social',{method:'POST',body:{provider,disableRedirect:true,callbackURL:origin+'/login/'}});
    const authURL=new URL(result.url);
    assert.equal(authURL.hostname,provider==='google'?'accounts.google.com':'github.com');
    assert.equal(authURL.searchParams.get('redirect_uri'),origin+'/api/auth/callback/'+provider);
  }
  const favorites='/api/v1/favorites';
  await call(favorites,{status:401});
  const cookies=response=>response.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  async function googleLogin(code,cancel=false,link=null,failed=cancel){
    const begin=await worker.dispatchFetch(origin+'/api/auth/'+(link?'link-social':'sign-in/social'),{
      method:'POST',headers:{origin,'content-type':'application/json',cookie:link?.get('cookie')||''},
      body:JSON.stringify({provider:'google',disableRedirect:true,callbackURL:origin+'/login/?complete=1',errorCallbackURL:origin+'/login/?failed=1'})
    });
    const params=new URL((await begin.json()).url).searchParams;
    assert.equal(params.get('code_challenge_method'),'S256');
    const query=new URLSearchParams({state:params.get('state'),...(cancel?{error:'access_denied'}:{code})});
    if(!cancel)challenges.set(code,params.get('code_challenge'));
    const back=await worker.dispatchFetch(origin+'/api/auth/callback/google?'+query,{
      headers:{cookie:[link?.get('cookie'),cookies(begin)].filter(Boolean).join('; ')},redirect:'manual'
    });
    const target=new URL(back.headers.get('location'),origin);
    assert.equal(target.origin,origin);
    assert.equal(target.searchParams.get(failed?'failed':'complete'),'1',target.pathname+' '+target.searchParams.get('error'));
    if(link)return;
    const session={cookie:cookies(back)};
    const current=await call('/api/auth/get-session',{session});
    if(failed){assert.equal(current,null);return;}
    assert.equal(current.user.email,googleEmail);
    assert.equal(challenges.has(code),false);
    await call('/api/auth/sign-out',{session,method:'POST',body:{}});
    assert.equal(await call('/api/auth/get-session',{session}),null);
    return current.user.id;
  }
  await googleLogin('cancel',true);
  const id=await googleLogin('first');
  assert.equal(id,await googleLogin('repeat'));
  const google=await fixture.getAuthHeaders({userId:id});
  const submit='/api/v1/community/repositories?view=submit';
  const attempt=(session,status)=>call(submit,{method:'POST',session,body:{},status});
  await attempt(google,403);
  let githubSession;
  async function github(session,ok){
    const begin=await worker.dispatchFetch(origin+'/api/auth/'+(session?'link-social':'sign-in/social'),{
      method:'POST',headers:{origin,'content-type':'application/json',cookie:session?.get('cookie')||''},
      body:JSON.stringify({provider:'github',disableRedirect:true,callbackURL:origin+'/login/?complete=1',errorCallbackURL:origin+'/login/?failed=1'})
    });
    const params=new URL((await begin.json()).url).searchParams;
    const query=new URLSearchParams({state:params.get('state'),code:'mock'});
    const response=await worker.dispatchFetch(origin+'/api/auth/callback/github?'+query,{
      headers:{cookie:[session?.get('cookie'),cookies(begin)].filter(Boolean).join('; ')},redirect:'manual'
    });
    const target=new URL(response.headers.get('location'),origin);
    assert.equal(target.searchParams.get(ok?'complete':'failed'),'1',target.pathname+' '+target.searchParams.get('error'));
    if(!session){
      githubSession={cookie:cookies(response)};
      const current=await call('/api/auth/get-session',{session:githubSession});
      if(!ok)assert.equal(current,null);
      return current?.user.id;
    }
  }
  await github(null,false); // no implicit merge by email
  githubEmail='different@example.test';
  await github(google,false);
  githubEmail='preview@example.test';verified=false;
  await github(google,false);
  await attempt(google,403);
  verified=true;
  await github(google,true);
  const saved=await call('/api/v1/projects',{session:google,method:'POST',status:201,
    body:{title:'Google draft',draft:{schemaVersion:1,configuration:'tracker-local',brief:'Cross-provider project',tasks:[]}}});
  assert.equal(await github(null,true),id);
  const savedPath='/api/v1/projects/'+saved.id;
  assert.equal((await call(savedPath,{session:githubSession})).draft.brief,'Cross-provider project');
  await call(savedPath,{session:stranger,status:404});
  await call('/api/auth/revoke-other-sessions',{session:google,method:'POST',body:{}});
  await call(savedPath,{session:githubSession,status:401});
  await call(savedPath,{session:google});
  await call('/api/v1/favorites',{session:google});
  await db.exec('CREATE TABLE repo_limits (bucket TEXT PRIMARY KEY, minute INTEGER NOT NULL, n INTEGER NOT NULL)');
  await attempt(google,400); // reaches payload validation after connection
  await attempt(stranger,403);
  const rows=await call('/api/auth/list-accounts',{session:google});
  const unlink=accountId=>({method:'POST',session:google,body:{accountId}});
  await call('/api/auth/unlink-account',unlink(rows.find(row=>row.providerId==='github').id));
  await call('/api/auth/unlink-account',{...unlink(rows.find(row=>row.providerId==='google').id),status:400});
  await attempt(google,403);
  await call(savedPath,{session:google,method:'DELETE'});
  githubId=701;githubEmail='new-developer@example.test';
  const fresh=await github(null,true);
  assert.ok(fresh && fresh!==id);
  assert.equal(await github(null,true),fresh);
  googleEmail=githubEmail;
  await googleLogin('existing-github',false,null,true);
  await googleLogin('add-google',false,await fixture.getAuthHeaders({userId:fresh}));
  assert.equal(await googleLogin('linked-google'),fresh);

  const favorite={method:'PUT',session:first,body:{version:0,items:['tracker']}};
  await call(favorites,favorite);
  await call(favorites,{...favorite,status:409});
  assert.deepEqual((await call(favorites,{session:stranger})).items,[]);
  assert.deepEqual((await call(favorites,{session:second})).items,['tracker']);
  const projects = '/api/v1/projects';
  const expired = await fixture.getAuthHeaders({userId:owner.id});
  const expiredId = (await call('/api/auth/get-session', {session:expired})).session.id;
  await db.prepare('UPDATE session SET expiresAt=? WHERE id=?').bind('2000-01-01T00:00:00.000Z',expiredId).run();
  await call(projects,{session:expired,status:401});
  assert.equal((await call('/api/auth/get-session', { session: first })).user.id, owner.id);
  await call(projects, { status: 401 });
  const draft = { schemaVersion: 1, configuration: 'tracker-local', brief: 'Private browser draft', tasks: [] };
  draft.blueprint={schemaVersion:2,studio:{font:'Georgia',entity:'Example',nav:'Guide',samples:['Demo'],assignments:{},decisions:''},configuration:draft.configuration,name:'Practice',slug:'practice',description:'',
    audience:'Students',roles:'',agent:'Codex',theme:'Plum',dark:false,setup:{},
    requirements:[{priority:'required',text:'Filter tasks',decision:'auto',check:'',area:'',afterPrevious:false}]};
  const created = await call(projects, { session: first, method: 'POST', body: { title: 'First draft', draft }, status: 201 });
  const item = `${projects}/${created.id}`;
  assert.deepEqual((await call(item, { session: second })).draft, draft);
  assert.deepEqual((await call(projects, { session: stranger })).projects, []);
  for (const suffix of ['', '/versions']) await call(item + suffix, { session: stranger, status: 404 });
  await call(item, { session: stranger, method: 'DELETE', status: 404 });
  const changed = await call(item, { session: second, method: 'PUT', body: { title: 'Second draft', draft, version: 1 } });
  assert.equal(changed.version, 2);
  await call(item, { session: first, method: 'PUT', body: { title: 'Stale draft', draft, version: 1 }, status: 409 });
  const restored = await call(`${item}/restore`, { session: first, method: 'POST', body: { version: 2, restoreVersion: 1 } });
  assert.equal(restored.title, 'First draft');
  assert.deepEqual(restored.draft.blueprint,draft.blueprint);
  assert.equal(restored.version, 3);
  assert.deepEqual((await call(`${item}/versions`, { session: second })).versions.map(({ version }) => version), [3, 2, 1]);

  for (let version = 3; version < 13; version++) {
    await call(item, { session: first, method: 'PUT', body: { title: `Revision ${version + 1}`, draft, version } });
  }
  assert.deepEqual((await call(`${item}/versions`, { session: second })).versions.map(({ version }) => version),
    [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  await call(`${item}/restore`, { session: first, method: 'POST', body: { version: 13, restoreVersion: 3 }, status: 404 });
  await call(item, { session: second, method: 'DELETE' });
  await call(item, { session: first, status: 404 });
  assert.deepEqual((await db.prepare('SELECT project_id FROM project_versions').all()).results, []);

  for (let index = 1; index <= 25; index++) {
    await call(projects, { session: first, method: 'POST', body: { title: `Quota fixture ${index}`, draft }, status: 201 });
  }
  const capped = await call(projects, { session: second, method: 'POST', body: { title: 'Overflow', draft }, status: 409 });
  assert.match(capped.error, /Delete an existing project/);
  assert.equal((await call(projects, { session: first })).projects.length, 25);
  await call(projects, { session: stranger, method: 'POST', body: { title: 'Independent account', draft }, status: 201 });

  await call('/api/auth/sign-out', { session: second, method: 'POST', body: {} });
  await call(projects, { session: second, status: 401 });
  assert.equal((await call(projects, { session: first })).projects.length, 25);
});
