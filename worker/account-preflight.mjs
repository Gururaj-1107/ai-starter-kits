// Read only. Never print config values, credentials, raw CLI output or account identifiers.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('.',import.meta.url));
const required=['BETTER_AUTH_SECRET','GITHUB_CLIENT_ID','GITHUB_CLIENT_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET'];
const bindings=new Set();
for(const stage of ['staging','production']){
  const config='wrangler.'+stage+'.jsonc';
  const issues=[];
  function list(...args){
    return execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config',config],{
      cwd,encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe'],
      env:{...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'}
    });
  }
  try{
    const local=JSON.parse(readFileSync(new URL(config,import.meta.url),'utf8').replace(/^\uFEFF/,''));
    const db=local.d1_databases.find(entry=>entry.binding==='DB');
    const worker=stage==='production'?'starter-kits':'starter-kits-staging';
    if(local.name!==worker||local.vars?.BETTER_AUTH_URL!=='https://'+worker+'.starter-kits-worker.workers.dev')
      issues.push('Check Worker name and OAuth origin');
    if(!db?.database_id||bindings.has(db.database_id)||db.database_name!=='starter-kits-'+stage)
      issues.push('Check D1 environment isolation');
    bindings.add(db?.database_id);
    if(local.vars?.COMMUNITY_LOCAL_PREVIEW==='true')issues.push('Disable sample roles');
    if(local.vars?.REPOSITORIES_ENABLED!=='true')issues.push('Repository mode missing from local release config');
    const secrets=JSON.parse(list('secret','list','--format','json')).map(s=>s.name);
    for(const name of required)if(!secrets.includes(name))issues.push('Missing '+name);
    if(!secrets.includes('COMMUNITY_REVIEWER_IDS')&&!local.vars?.COMMUNITY_REVIEWER_IDS?.trim())
      issues.push('Reviewer IDs missing from secrets and local release config');
    const result=list('d1','migrations','list','DB','--remote');
    const files=result.match(/\b\d{4}_[a-z0-9_]+\.sql\b/gi);
    if(files)issues.push('Pending migrations '+files.join(', '));
    else if(!/no migrations to apply/i.test(result))issues.push('Review D1 status manually');
  }catch{
    issues.push('Could not verify this environment. Check local config, Wrangler login and network.');
  }
  console.log(stage,issues.length?'BLOCKED':'Configuration checks passed. Manual consent, backup and release review still required.');
  for(const issue of issues)console.log(' - '+issue);
  if(issues.length)process.exitCode=1;
}
