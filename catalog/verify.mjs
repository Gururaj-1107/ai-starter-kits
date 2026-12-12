import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';

const project=JSON.parse(readFileSync('project.json','utf8'));
const checks={doctor:'pending',build:'pending',test:'pending'};
const hashes={};
for(const path of Object.keys(project.files??{})){
  if(!/^[a-zA-Z0-9_.@/-]+$/.test(path)||path.startsWith('/')||path.split('/').includes('..')||path.includes('.env'))continue;
  try{hashes[path]=createHash('sha256').update(readFileSync(path)).digest('hex');}
  catch{hashes[path]=null;}
}
for(const name of Object.keys(checks)){
  const result=spawnSync(process.execPath,[process.env.npm_execpath,'run',name],{stdio:'inherit'});
  checks[name]=result.status===0?'pass':'fail';
  if(result.status!==0){process.exitCode=1;break;}
}
writeFileSync('verification.json',JSON.stringify({version:1,configuration:project.configuration,
  template:project.template,time:new Date().toISOString(),hashes,checks},null,2)+'\n');
console.log('Review verification.json and import it in Continue project.');
