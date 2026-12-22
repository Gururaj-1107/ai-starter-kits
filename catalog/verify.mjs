import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';

const ignored=__IGNORED__,source=__SOURCE__;
const project=JSON.parse(readFileSync('project.json','utf8'));
const checks={doctor:'pending',build:'pending',test:'pending'};
const hashes=Object.create(null);
function scan(root=''){
  for(const entry of readdirSync(root||'.',{withFileTypes:true})){
    const path=root+entry.name;
    if(ignored.test(path)||entry.isSymbolicLink())continue;
    if(entry.isDirectory())scan(path+'/');
    else if(entry.isFile()&&source.test(path))hashes[path]=createHash('sha256').update(readFileSync(path)).digest('hex');
  }
}
scan();
for(const name of Object.keys(checks)){
  const result=spawnSync(process.execPath,[process.env.npm_execpath,'run',name],{stdio:'inherit'});
  checks[name]=result.status===0?'pass':'fail';
  if(result.status!==0){process.exitCode=1;break;}
}
writeFileSync('verification.json',JSON.stringify({version:3,configuration:project.configuration,
  template:project.template,time:new Date().toISOString(),hashes,checks},null,2)+'\n');
console.log('Review verification.json and import it in Continue project.');
