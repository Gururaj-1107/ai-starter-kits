export const fixes={
  node:{help:'Switch Node to the exact version in .nvmrc.',files:'.nvmrc, package.json'},
  dependencies:{help:'Run npm ci in the extracted project folder, then npm run build.',files:'package.json, package-lock.json'},
  storage:{help:'Choose a writable local SQLite file using DATABASE_PATH. Preserve existing data.',files:'.env.example'},
  docker:{help:'Start Docker and verify docker info and docker compose version.',files:'compose.yaml'},
  secret:{help:'Set a fresh random BETTER_AUTH_SECRET of at least 32 characters locally.',files:'.env.example'},
  password:{help:'Set POSTGRES_PASSWORD to random hexadecimal text as instructed in README.md.',files:'.env.example'},
  database:{help:'Match DATABASE_URL to the local PostgreSQL password and PG_HOST_PORT.',files:'.env.example, compose.yaml'},
  environment:{help:'Check that your local environment file is readable.',files:'.env.example'},
  port:{help:'Check the app port. Stop a previous instance or configure an unused port and matching origin.',files:'.env.example'}
};

export function readReport(text,configuration){
  if(text.length>2048) throw Error();
  const r=JSON.parse(text);
  if(!r || Object.keys(r).length!==4 || r.version!==1 || r.configuration!==configuration ||
     !['local','compose'].includes(r.mode)||!Array.isArray(r.failures)||
     r.failures.some(k=>typeof k!=='string'||!Object.hasOwn(fixes,k))||
     new Set(r.failures).size!==r.failures.length) throw Error();
  return r;
}
export function repairPrompt({configuration,mode,failures}){
  if(!failures.length) return '';
  return [
    'Fix only these local startup checks for '+configuration+' ('+mode+').',
    ...failures.map(code=>'- '+code+': '+fixes[code].help+' Inspect '+fixes[code].files+'.'),
    'Use README.md for startup. Do not read or print secrets, reset data or change application features.',
    'Verify with npm run doctor'+(mode==='local'?' -- --local':'')+' before startup. Then confirm the app opens.'
  ].join('\n');
}
