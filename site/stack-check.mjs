import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {once} from 'node:events';
import {dirname,join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {unzipSync,strFromU8} from 'fflate';
import {availablePort} from '../tests/tracker-harness.mjs';
import {kits} from '../kits/catalog.mjs';

async function serve(program,args,cwd,visit){
  const port=await availablePort();
  const url='http://127.0.0.1:'+port+'/';
  const server=spawn(program,args.map(a=>a==='PORT'?String(port):a),{
    cwd,stdio:'inherit',env:{...process.env,PORT:String(port),SOLAR_DB:'yield.duckdb'}
  });
  try{
    for(let i=0;i<100;i++){
      assert.equal(server.exitCode,null,'Server stopped');
      if(await fetch(url).then(r=>r.ok).catch(()=>false))return await visit(url);
      await delay(150);
    }
    throw Error('Server timeout');
  }finally{
    if(server.exitCode===null&&server.signalCode===null){
      const done=once(server,'exit');
      server.kill();
      const timeout=setTimeout(()=>server.kill('SIGKILL'),8000);
      try{await done;}finally{clearTimeout(timeout);}
    }
  }
}

async function verify(browser,origin,kit,cwd){
  const page=await browser.newPage({viewport:{width:375,height:820},acceptDownloads:true});
  page.setDefaultTimeout(25000);
  await page.goto(origin+'catalog/');
  await page.locator('.catalog-gallery-search input').fill(kit.name);
  await page.locator('.stack-shelf').getByRole('link',{name:new RegExp(kit.name)}).click();
  await page.getByRole('heading',{name:kit.name,exact:true}).waitFor();
  await page.reload();
  await page.locator('.configuration-summary .kit-stack svg').waitFor();
  assert.equal(await page.locator('.kit-stack > span').count(),kit.stack.split(' / ').length);
  await page.getByRole('button',{name:'Enlarge running app screenshot'}).click();
  await page.getByText('Close screenshot').click();
  await page.getByLabel('Project name',{exact:true}).fill('Workshop build');
  await page.getByLabel('Project objective').fill('Show operational results');
  await page.getByLabel('Operating system').selectOption('unix');
  await page.getByLabel('One task for your AI agent').selectOption(String(kit.tasks.length));
  const download=page.getByRole('button',{name:'Download project ZIP'});
  assert.ok(await download.isDisabled());
  await page.getByLabel('Requested change').fill('Add an operator note');
  await page.getByLabel('Acceptance check').fill('Restore it on restart');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile overflow');
  const pending=page.waitForEvent('download');
  await download.click();
  const archive=unzipSync(await readFile(await (await pending).path()));
  assert.match(strFromU8(archive['PROJECT.md']),/^# Workshop build[\s\S]*Show operational results/);
  for(const path of ['TASKS.md','FIRST_PROMPT.md','README.md','AGENTS.md'])assert.ok(archive[path]?.length,path);
  assert.match(strFromU8(archive['prompts/task-1.md']),/Restore it on restart/);
  for(const [file,data] of Object.entries(archive)){
    assert.ok(resolve(cwd,file).startsWith(cwd+(process.platform==='win32'?'\\':'/')));
    await mkdir(dirname(join(cwd,file)),{recursive:true});
    await writeFile(join(cwd,file),data);
  }
  let python=process.env.KIT_PYTHON||'python';
  const run=(program,...args)=>execFileSync(program,args,{cwd,stdio:'inherit'});
  const solar=kit.id==='solar';
  const isPython=kit.runtime.startsWith('Python');
  if(isPython){
    if(!process.env.KIT_PYTHON){
      run(python,'-m','venv','.venv');
      python=join(cwd,'.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
    }
    if(!process.env.KIT_PYTHON)run(python,'-m','pip','install','-r','requirements.txt');
    run(python,'-m','unittest','-v');
  }else{
    run('javac','--release','17','ChargeQueue.java','QueueTest.java');
    run('java','QueueTest');
  }
  const app=callback=>serve(isPython?python:'java',[isPython?'app.py':'ChargeQueue'],cwd,callback);
  await page.setViewportSize({width:940,height:850});
  const markers={solar:'80.0%',charge:'EV-3',route:'Dispatch plan',demand:'Next 7 days',forge:'Document preview'};
  const check=()=>page.getByText(markers[kit.id],{exact:true}).waitFor();
  await app(async url=>{
    await page.goto(url);
    if(solar)await page.getByText('Load example readings').click();
    else if(isPython){
      await page.getByText('Load sample').click();
      await check();
      if(kit.id==='forge')await page.getByLabel('Action').selectOption('Build PDF');
      const wait=page.waitForEvent('download');
      if(kit.id==='forge')await page.getByText('Load sample').click();
      else await page.locator('a[href="/export"]').click();
      assert.ok((await readFile(await (await wait).path())).length>20);
    }
    else for(const tag of ['EV-1','EV-2','EV-3']){
      await page.getByLabel('Vehicle tag').fill(tag);
      await page.getByText('Check in').click();
      await page.getByText(tag,{exact:false}).waitFor();
    }
    if(process.argv.includes('--capture')){
      await check();
      await page.evaluate(()=>document.fonts.ready);
      const client=await page.context().newCDPSession(page);
      const {data}=await client.send('Page.captureScreenshot',{format:'webp',quality:88});
      await writeFile('site/public/previews/'+kit.id+'.webp',Buffer.from(data,'base64'));
    }
    if(!isPython)await page.getByText('Finish').first().click();
    await check();
    await page.goto('about:blank');
  });
  await app(async url=>{
    await page.setViewportSize({width:360,height:800});
    await page.goto(url);
    if(kit.id==='forge')await page.getByText('Load sample').click();
    await check();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.close();
  });
  console.log(kit.id,'PASS install / startup / sample / tests / restart',kit.storage);
  console.log('Verified downloaded project and restart',kit.id);
}

const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL||'chrome'});
try{
  await serve(process.execPath,['node_modules/vite/bin/vite.js','preview','--config','site/vite.config.mjs','--host','127.0.0.1','--port','PORT','--strictPort','--bypass-lock'],process.cwd(),async origin=>{
    for(const kit of kits){
      const cwd=await mkdtemp(join(tmpdir(),'starter-check-'));
      try{await verify(browser,origin,kit,cwd);}
      finally{await rm(cwd,{recursive:true,force:true,maxRetries:3});}
    }
  });
}finally{await browser.close();}
