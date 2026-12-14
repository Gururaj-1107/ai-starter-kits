// Run only against the repository's reviewed local presets. Uses disposable SQLite databases.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {build} from 'vite';
import {createCatalog} from '../catalog/engine.mjs';
import {composeProject,sourcePaths} from '../catalog/compose.mjs';
import {availablePort,waitForTracker} from '../tests/tracker-harness.mjs';

const read=p=>readFileSync(p,'utf8');
const c=createCatalog(JSON.parse(read('catalog/catalog.json')));
const sources=Object.fromEntries(sourcePaths(c).map(p=>[p,read(p)]));
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||undefined});
mkdirSync('site/public/workflows',{recursive:true});
mkdirSync('.verify',{recursive:true});
try{
 for(const id of (process.argv.length>2?process.argv.slice(2):['exchange', 'rescue', 'dispatch', 'maintainer', 'shiftboard','construction','practice','roadmap','hackathon-team','grant-tracker','assets','career'])){
  const root=mkdtempSync(resolve('.verify/capture-'));
  const port=await availablePort(),origin='http://127.0.0.1:'+port;
  let child;
  try{
   for(const [p,s] of composeProject(c,sources,id+'-local')){
    const file=resolve(root,p);
    mkdirSync(dirname(file),{recursive:true});writeFileSync(file,s);
   }
   await build({root,configFile:false,logLevel:'error'});
   child=spawn(process.execPath,[id+'/server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),DATABASE_PATH:resolve(root,'demo.sqlite')},stdio:'inherit'});
   await waitForTracker(origin);
   const res=await fetch(origin+'/api/demo',{method:'POST',headers:{origin}});
   if(!res.ok)throw Error('Sample unavailable for '+id);
   const page=await browser.newPage({viewport:{width:1152,height:800}});
   await page.goto(origin,{waitUntil:'networkidle'});
   await page.locator('h1').first().waitFor({timeout:4000});
   await page.screenshot({path:'site/public/workflows/'+id+'.jpg',quality:84,animations:'disabled'});
   await page.close();
  }finally{
   if(child?.exitCode===null){const ended=once(child,'exit');child.kill();await ended;}
   rmSync(root,{recursive:true,force:true,maxRetries:4});
  }
 }
}finally{await browser.close();}
