import {accessSync, constants, existsSync, readFileSync, statSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {parseEnv} from 'node:util';

const read=path=>readFileSync(path,'utf8');
const {configuration,capabilities,template}=JSON.parse(read('project.json'));
const pkg=JSON.parse(read('package.json'));
const failures=[];
const fixes=/*REMEDIES*/{};
const check=(code,ok)=>{if(!ok) failures.push(code);};
let env={...process.env};
try {
  if(existsSync('.env')) env={...parseEnv(read('.env')),...env};
} catch {check('environment',false);}
const pg=capabilities.includes('postgres-storage');
const compose=capabilities.includes('container-runtime')&&!process.argv.includes('--local');
const key=pg?'APP_HOST_PORT':template.split('@')[0].toUpperCase().replaceAll('-','_')+'_HOST_PORT';
const port=Number(env[compose?key:'PORT']??3000);
function available(){
  if(!Number.isInteger(port)||port<1||port>65535) return false;
  return new Promise(done=>{
    const server=createServer(socket=>socket.destroy());
    server.once('error',()=>done(false));
    server.listen(port,'127.0.0.1',()=>server.close(()=>done(true)));
  });
}
function writable(){
  try {
    let path=resolve(env.DATABASE_PATH||'data/'+template.split('@')[0]+'.sqlite');
    if(existsSync(path)){
      if(!statSync(path).isFile()) return false;
      accessSync(path,constants.W_OK);
    }
    path=dirname(path);
    while(!existsSync(path)&&dirname(path)!==path) path=dirname(path);
    accessSync(path,constants.W_OK);
    return statSync(path).isDirectory();
  }catch{return false;}
}
if(!compose){
  check('node',process.versions.node===pkg.engines.node);
  check('dependencies',Object.keys({...pkg.dependencies,...pkg.devDependencies})
    .every(name=>existsSync('node_modules/'+name+'/package.json')));
  if(!pg) check('storage',writable());
}
if(compose||pg){
  const docker=(...args)=>spawnSync('docker',args,{stdio:'ignore',timeout:5000}).status===0;
  check('docker',docker('compose','version')&&docker('info'));
}
if(capabilities.includes('account-sessions')) check('secret',(env.BETTER_AUTH_SECRET?.trim().length??0)>=32);
if(pg){
  check('password',/^[a-f0-9]+$/i.test(env.POSTGRES_PASSWORD??''));
  if(!compose) check('database',env.DATABASE_URL==='postgresql://starter:'+env.POSTGRES_PASSWORD+'@127.0.0.1:'+(env.PG_HOST_PORT||5432)+'/starter');
}
check('port',await available());
const report={version:1,configuration,mode:compose?'compose':'local',failures};
if(process.argv.includes('--json')) console.log(JSON.stringify(report));
else if(failures.length) for(const code of failures) console.log(code+' - '+fixes[code].help);
else console.log('Preflight passed. Follow README.md to start and verify the app.');
if(failures.length) process.exitCode=1;
