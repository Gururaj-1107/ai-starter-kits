import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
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
  const server=spawn(program,args.map(a=>a.replace(/(^|=)PORT$/, (_,prefix)=>prefix+port)),{
    cwd,stdio:'inherit',env:{...process.env,PORT:String(port),SOLAR_DB:'yield.duckdb'}
  });
  try{
    for(let i=0;i<200;i++){
      assert.equal(server.exitCode,null,'Server stopped');
      if(await fetch(url).then(r=>r.ok).catch(()=>false))return await visit(url);
      await delay(150);
    }
    throw Error('Server timeout');
  }finally{
    if(server.exitCode===null&&server.signalCode===null){
      const done=once(server,'exit');
      // Windows venv and Java launchers spawn a child that otherwise keeps the ZIP locked.
      if(process.platform==='win32' && server.pid){
        const stopped=spawnSync('taskkill',['/pid',String(server.pid),'/T','/F'],{windowsHide:true});
        if(stopped.status!==0)server.kill();
      }else server.kill();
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
  const card=page.locator('.catalog-gallery-grid').getByRole('link',{name:'Details for '+kit.name});
  if(!kit.example||kit.preview){
    await card.locator('img').evaluate(img=>img.decode());
    assert.ok(await card.locator('img').isVisible(),'mobile thumbnail missing');
  }
  await card.click();
  await page.getByRole('heading',{name:kit.name,exact:true}).waitFor();
  await page.reload();
  await page.locator('.configuration-summary .kit-stack svg').waitFor();
  assert.equal(await page.locator('.kit-stack > span').count(),kit.stack.split(' / ').length);
  if(!kit.example||kit.preview){
    await page.getByRole('button',{name:'Open full screenshot of '+kit.name}).click();
    await page.getByRole('button',{name:'Close screenshot'}).click();
  }else await page.getByText(kit.example,{exact:true}).waitFor();
  if(['solar','charge'].includes(kit.id)){
    const sample=page.locator('.stack-sample');
    await sample.locator('summary').click();
    if(kit.id==='solar'){
      await sample.getByRole('slider').first().press('ArrowRight');
      assert.match(await sample.locator('output').innerText(),/82\.2%/);
    }else{
      await sample.getByRole('button',{name:'Finish EV-1'}).click();
      await sample.getByRole('button',{name:'Finish EV-3'}).waitFor();
      await sample.getByLabel('Sample vehicle tag').fill('EV-4');
      await sample.getByText('Check in').click();
      await sample.getByRole('button',{name:'Cancel EV-4'}).click();
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile sample overflow');
    await sample.getByText('Reset').click();
    if(kit.id==='solar')assert.match(await sample.locator('output').innerText(),/80\.0%/);
    else await sample.getByRole('button',{name:'Cancel EV-3'}).waitFor();
    await sample.locator('summary').click();
  }
  await page.getByLabel('Project name',{exact:true}).fill('Workshop build');
  await page.getByText('Project goal and next task (optional)').click();
  await page.getByLabel('Project objective').fill('Show operational results');
  if(kit.runtime.startsWith('Python'))await page.getByLabel('Operating system').selectOption('unix');
  await page.getByLabel('One task for your AI agent').selectOption(String(kit.tasks.length));
  const download=page.getByRole('button',{name:'Download project ZIP'});
  assert.ok(await download.isDisabled());
  await page.getByLabel('Requested change').fill('Add an operator note');
  await page.getByLabel('Acceptance check').fill('Restore it on restart');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile overflow');
  const pending=page.waitForEvent('download');
  await download.click();
  const bytes=await readFile(await (await pending).path());
  const archive=unzipSync(bytes);
  assert.equal(JSON.parse(strFromU8(archive['STARTER_BASELINE.json'])).kit,kit.id);
  if(kit.example){
    const {inspectCommunityPackage}=await import('../community/package.mjs');
    assert.equal(inspectCommunityPackage(bytes).slug,kit.id);
    for(const path of kit.tasks[0][2].split(', '))assert.ok(archive[path]?.length,path);
  }
  assert.match(strFromU8(archive['PROJECT.md']),/^# Workshop build[\s\S]*Show operational results/);
  for(const path of ['START_HERE.md','TROUBLESHOOTING.md','FIRST_WORKFLOW.md','NEXT_TASK.md','doctor.py','verify.py','TASKS.md','FIRST_PROMPT.md','README.md','AGENTS.md'])assert.ok(archive[path]?.length,path);
  assert.match(strFromU8(archive['prompts/task-1.md']),/Restore it on restart/);
  for(const [file,data] of Object.entries(archive)){
    assert.ok(resolve(cwd,file).startsWith(cwd+(process.platform==='win32'?'\\':'/')));
    await mkdir(dirname(join(cwd,file)),{recursive:true});
    await writeFile(join(cwd,file),data);
  }
  let python=process.env.KIT_PYTHON||'python';
  const run=(program,...args)=>execFileSync(program,args,{cwd,stdio:'inherit'});
  if(['bracketforge','queueforge','flagdock','rankroom','cachelab','pipelineforge','processlab','pathgrid','roomsync','jobqueue','webhookrelay','rategate','incidentdesk','deploywatch','debateflow'].includes(kit.id)){
    run('go','mod','tidy');
    run('go','test','./...');
    const binary=join(cwd,kit.id+(process.platform==='win32'?'.exe':''));
    run('go','build','-o',binary,'.');
    if(['debateflow','deploywatch'].includes(kit.id)){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText(kit.id==='debateflow'?'Register team':'Record release',{exact:true}).click();
        await page.getByText(kit.example,{exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='rategate'||kit.id==='incidentdesk'){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText(kit.id==='rategate'?'Run burst':'Open incident',{exact:true}).click();
        if(kit.id==='incidentdesk'&&first){
          await page.getByText(kit.example,{exact:true}).waitFor();
          await page.getByText('Escalate',{exact:true}).click();
          await page.getByText('checkout · Escalated',{exact:true}).waitFor();
          await page.getByText('Resolve',{exact:true}).click();
        }
        await page.getByText(kit.id==='incidentdesk'?'checkout · Resolved':kit.example,{exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='webhookrelay'){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText('Send event').click();
        await page.getByText(kit.example,{exact:true}).waitFor();
        await page.getByText(/503@.*200@/).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='jobqueue'){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first){
          await page.getByLabel('Simulated failures').fill('1');
          await page.getByText('Queue count').click();
        }
        await page.getByText(kit.example).waitFor();
        await page.getByText('Attempts 2 / 2').waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='roomsync'){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        await page.locator('output').filter({hasText:'Available'}).waitFor();
        if(first)await page.getByText('Reserve room').click();
        await page.getByText(kit.example).waitFor();
        await page.getByText('Reserve room').click();
        await page.getByText(/Room occupied/).waitFor();
        if(!first){await page.getByText('Cancel meeting').click();await page.getByText(/No matching/).waitFor()}
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='pathgrid'){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText('Compare paths').click();
        await page.getByText(kit.example).waitFor();
        if(!first){
          await page.locator('#grid button').nth(1).click();
          await page.locator('#grid button').nth(4).click({clickCount:1});
          await page.locator('#grid button').nth(4).click();
          await page.getByText('Compare paths').click();
          await page.getByText('No route',{exact:true}).waitFor();
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(kit.id==='processlab'){
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText('Run simulation').click();
        await page.getByText(kit.example).waitFor();
        if(!first){
          await page.locator('select').selectOption('RR');
          await page.getByText('Run simulation').click();
          await page.getByText('Average wait 2.00 ticks').waitFor();
        }
      });
      await page.close();return;
    }
    if(kit.id==='pipelineforge'){
      for(const first of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText('Simulate schedule').click();
        await page.getByText(kit.example).waitFor();
        await page.getByLabel('Pipeline steps').fill('a 1 b\nb 2 a');
        await page.getByText('Simulate schedule').click();
        await page.getByText(/missing dependencies and cycles/).waitFor();
      });
      await page.close();return;
    }
    if(kit.id==='cachelab'){
      for(const initial of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText('Replay requests').click();
        await page.getByText(kit.example).waitFor();
        if(!initial){
          await page.getByLabel('TTL in ticks').fill('1');
          await page.getByText('Replay requests').click();
          await page.getByText('LRU 0 hits · FIFO 0 hits').waitFor();
        }
      });
      await page.close();return;
    }
    if(kit.id==='rankroom'){
      for(const initial of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText('Cast ballot').click();
        await page.getByText(/Chess wins/).waitFor();
        await page.getByText('Cast ballot').click();
        await page.getByText('Code already used').waitFor();
      });
      await page.close();return;
    }
    if(kit.id==='flagdock'){
      for(const initial of [true,false])await serve(binary,[],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText('Save rollout').click();
        await page.getByText('guest-01 · Enabled').waitFor();
        await page.getByLabel('Environment').selectOption('production');
        await page.getByText('guest-01 · Disabled').waitFor();
      });
      await page.close();return;
    }
    await serve(binary,[],cwd,async url=>{
      await page.goto(url);
      if(kit.id==='bracketforge'){
        await page.getByRole('button',{name:'Create bracket'}).click();
        const advance=name=>page.getByRole('button',{name:'Advance '+name,exact:true}).click();
        await advance('Orbits');
        await page.getByText(/Round 1 .*Winner Orbits/).waitFor();
        await advance('Wolves');
        await page.getByText(/Round 2 .*Orbits vs Wolves/).waitFor();
        await advance('Orbits');
        await page.getByText('Champion · Orbits').waitFor();
        return;
      }
      await page.getByText('Queue job').click();
      await page.getByText(/demo-1.*HELLO/).waitFor();
    });
    await page.close();return;
  }
  if(kit.id==='hooks'){
    run('go','test','./...');
    const binary=join(cwd,'hooks'+(process.platform==='win32'?'.exe':''));
    run('go','build','-o',binary,'.');
    await serve(binary,[],cwd,async url=>{
      await page.goto(url);
      await page.getByText('Send sample').click();
      await page.getByText('1 events',{exact:true}).waitFor();
      await page.getByText('Replay sample locally').click();
      await page.getByText('2 events',{exact:true}).waitFor();
    });
    await page.close();return;
  }
  if(kit.id==='verify'){
    run('go','test','./...');
    run('go','run','.','create','sample','manifest.json');
    run('go','run','.','verify','sample','manifest.json');
    await page.close();return;
  }
  if(['booking','seatflow','returns','tracebatch','reservestock','parcelrelay','ledgercore','quotahub','pricebook','cupcycle','repairloop','invoiceflow','grantledger','assetpulse','fleetcare','stockbridge','calibratrack'].includes(kit.id)){
    const windows=process.platform==='win32';
    if(windows)run('cmd.exe','/d','/c','mvn.cmd','-q','package');
    if(windows&&!(['ledgercore','quotahub','pricebook','cupcycle','repairloop','invoiceflow','grantledger','assetpulse','fleetcare','stockbridge','calibratrack'].includes(kit.id)&&process.env.CHECK_LEDGER_DB==='1')){
      console.log(kit.id,'Maven package passed. Database runtime checked on Linux.');
    }else{
      // Exercise the downloaded defaults contract, but let Docker reserve the test
      // port atomically. A preceding browser request may still own a high port.
      const properties=strFromU8(archive['src/main/resources/application.properties']);
      const url=properties.match(/^spring\.datasource\.url=jdbc:postgresql:\/\/127\.0\.0\.1:(\d+)\/([a-z0-9_]+)\r?$/m);
      assert.ok(url,'Expected a loopback PostgreSQL URL for '+kit.id);
      const compose=strFromU8(archive['compose.yaml']);
      const binding='127.0.0.1:'+url[1]+':5432';
      assert.ok(compose.includes(binding),'JDBC and Compose ports must match for '+kit.id);
      const config='compose.test.yaml';
      await writeFile(join(cwd,config),compose.replace(binding,'127.0.0.1::5432'));
      const docker=(...args)=>run('docker','compose','-f',config,...args);
      try{
        docker('up','-d','--wait');
        const address=execFileSync('docker',['compose','-f',config,'port','db','5432'],{cwd,encoding:'utf8'}).trim();
        assert.match(address,/^127\.0\.0\.1:\d+$/);
        const jar=kit.id==='booking'?'inspection-desk':kit.id;
        const serveJar=visit=>serve('java',['-jar','target/'+jar+'-1.0.0.jar','--server.port=PORT',
          '--spring.datasource.url=jdbc:postgresql://'+address+'/'+url[2]],cwd,visit);
        if(!windows)run('mvn','-q','package');
        if(['stockbridge','calibratrack'].includes(kit.id)){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            if(first)await page.getByText(kit.id==='calibratrack'?'Record inspection':'Request transfer',{exact:true}).click();
            await page.getByText(kit.example,{exact:true}).waitFor();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='fleetcare'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            if(first){
              await page.getByText('Schedule visit').click();
              await page.getByText(kit.example,{exact:true}).waitFor();
              await page.getByText('Complete service').first().click();
            }
            await page.getByText('Serviced VAN-04',{exact:true}).waitFor();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='assetpulse'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            if(first){
              await page.getByText('Register device').click();
              await page.getByText(kit.example,{exact:true}).waitFor();
              page.once('dialog',d=>d.accept('Battery'));
              await page.getByText('Record service').first().click();
            }
            await page.getByText('Service - Battery',{exact:true}).waitFor();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='grantledger'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            if(first){
              await page.getByText('Allocate grant').click();
              await page.getByText(kit.example).waitFor();
              page.once('dialog',async d=>{page.once('dialog',d=>d.accept('12000'));await d.accept('Supplies')});
              await page.getByText('Record expense').first().click();
            }
            await page.getByText('Remaining 38000 cents').waitFor();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='invoiceflow'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            if(first){
              await page.getByText('Issue invoice').click();
              await page.getByText(kit.example).waitFor();
              await page.getByText('Record payment').click();
            }
            await page.getByText('Outstanding 2000 cents').waitFor();
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='repairloop'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            if(first)run('python','check.py',new URL(url).port);
            await page.goto(url);
            await page.getByText('9 spare kits').waitFor();
            if(first)await page.getByText('Open ticket').click();
            await page.getByText(kit.example).waitFor();
            if(!first){
              await page.getByText('Assign technician').click();
              await page.getByText('Use kit').click();
              await page.getByText('8 spare kits').waitFor();
              await page.getByText('Close ticket').click();
              await page.getByText('Camera · Closed').waitFor();
            }
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='cupcycle'){
          run('python','-I','doctor.py');
          for(const first of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(first){
              run('python','check.py',new URL(url).port);
              await page.getByText('Check out',{exact:true}).click();
            }
            await page.getByText(kit.example).waitFor();
            if(!first){
              await page.getByText('Return cup').click();
              await page.getByText('CUP-1 · 0 cents held',{exact:true}).waitFor();
              await page.getByText('Return cup').click();
              await page.getByText(/already in that state/).waitFor();
            }
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          });
          await page.close();return;
        }
        if(kit.id==='pricebook'){
          for(const first of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(first){
              run('python','check.py',new URL(url).port);
              await page.getByText('Save revision').click();
            }
            await page.getByText(kit.example).waitFor();
          });
          await page.close();return;
        }
        if(kit.id==='quotahub'){
          for(const first of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(first){
              run('python','check.py',new URL(url).port);
              await page.getByText('Apply request').click();
            }
            await page.getByText(kit.example).waitFor();
            if(!first){
              await page.getByLabel('Action').selectOption('commit');
              await page.getByText('Apply request').click();
              await page.getByText(/DEMO .* consumed 25/).waitFor();
            }
          });
          await page.close();return;
        }
        if(kit.id==='ledgercore'){
          for(const initial of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(initial){
              run('python','check.py',new URL(url).port);
              await page.getByText('Post entry').click();
            }
            await page.getByText(kit.example).waitFor();
          });
          await page.close();return;
        }
        if(kit.id==='parcelrelay'){
          for(const initial of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(initial){
              run('python','check.py',new URL(url).port);
              await page.getByText('Record scan').click();
            }
            await page.getByText(/BOX-1 .* Received/).waitFor();
          });
          await page.close();return;
        }
        if(kit.id==='reservestock'){
          for(const initial of [true,false])await serveJar(async url=>{
            await page.goto(url);
            if(initial){
              run('python','check.py',new URL(url).port);
              await page.getByText('Reserve units').click();
            }
            await page.getByText(/CAMERA · 8 available/).waitFor();
            if(!initial){
              await page.getByText('Cancel hold').click();
              await page.getByText(/CAMERA · 10 available/).waitFor();
            }
          });
          await page.close();return;
        }
        await serveJar(async url=>{
          await page.goto(url);
          if(kit.id==='tracebatch'){
            run('python','check.py',new URL(url).port);
            await page.getByText('Register batch').click();
            await page.getByText(/LOT-42.*Open/).waitFor();
            await page.getByText('Record shipment').click();
            await page.getByText(/City Store × 20/).waitFor();
            await page.getByText('Simulate recall').click();
            await page.getByText(/LOT-42.*Recalled/).waitFor();
            return;
          }
          if(kit.id==='returns'){
            run('python','check.py',new URL(url).port);
            await page.getByText('Request return').click();
            await page.getByText('Approve',{exact:true}).click();
            await page.getByText(/approved.*12[.]50/).waitFor();
            return;
          }
          if(kit.id==='seatflow'){
            run('python','check.py',new URL(url).port);
            await page.getByRole('button',{name:'A1',exact:true}).click();
            await page.getByText('Confirm',{exact:true}).click();
            await page.getByText('A1 · Confirmed').waitFor();
            await page.getByText('Release',{exact:true}).click();
            return;
          }
          await page.getByLabel('Day',{exact:true}).fill('2027-04-13');
          await page.getByLabel('Inspection reference').fill('SITE-77');
          await page.getByRole('button',{name:'Reserve',exact:true}).click();
          await page.getByText('2027-04-13 — SITE-77',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Cancel booking'}).click();
          await page.getByText('Booking cancelled.',{exact:true}).waitFor();
          const slot=url+'slots/2027-04-12?reference=SITE-42';
          for(const [method,status] of [['POST',201],['POST',409],['DELETE',204],['POST',201]])
            assert.equal((await fetch(slot,{method})).status,status);
        });
      }finally{docker('down','-v')}
    }
    await page.close();return;
  }
  const solar=kit.id==='solar';
  const isPython=kit.runtime.startsWith('Python');
  if(isPython){
    if(!process.env.KIT_PYTHON){
      run(python,'-m','venv','.venv');
      python=join(cwd,'.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
    }
    if(!process.env.KIT_PYTHON)run(python,'-m','pip','install','-r','requirements.txt');
    run(python,'verify.py');
    assert.ok(JSON.parse(await readFile(join(cwd,'verification.json'),'utf8')).checks[0].passed);
    if(['carbonscope','examseat','shiftpilot','dataclean','labreserve','spendscope','splitcircle','gridwise'].includes(kit.id)){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText({splitcircle:'Record expense',gridwise:'Compare tariffs',labreserve:'Reserve equipment',spendscope:'Import expenses',carbonscope:'Record consumption',examseat:'Assign seats',shiftpilot:'Assign shift',dataclean:'Clean rows'}[kit.id],{exact:true}).click();
        await page.getByText(kit.example,{exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['loglens','scholarflow'].includes(kit.id)){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText(kit.id==='loglens'?'Record trace':'Check eligibility',{exact:true}).click();
        await page.getByText(kit.example,{exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['stocksignal','quizforge'].includes(kit.id)){
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(first){
          if(kit.id==='stocksignal')await page.getByText('Plan reorder').click();
          else{
            await page.getByText('Start test').click();
            await page.getByLabel('2 + 2 = ?').fill('4');
            await page.getByText('Submit answers').click();
          }
        }
        await page.getByText(kit.example,{exact:true}).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['wastewise','accessmap'].includes(kit.id)){
      const waste=kit.id==='wastewise';
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(first){
          await page.getByText('No matching records yet.').waitFor();
          await page.getByText(waste?'Save reading':'Add observation').click();
        }
        await page.getByText(kit.example,{exact:true}).waitFor();
        if(waste){
          const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('link').click()]);
          assert.match(await readFile(await file.path(),'utf8'),/diverted_percent/);
        }else if(!first){
          await page.getByText('Mark reviewed').click();
          await page.getByText('Library · Ramp · Reviewed').waitFor();
          await page.locator('#filter').selectOption('Lift');
          await page.getByText('No matching records yet.').waitFor();
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['sensorpulse','citedesk'].includes(kit.id)){
      const sensor=kit.id==='sensorpulse';
      run(python,'-I','doctor.py');
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        const submit=page.getByText(sensor?'Analyze readings':'Save paper');
        if(first)await submit.click();
        await page.getByText(kit.example,{exact:true}).waitFor();
        const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('link').click()]);
        assert.match(await readFile(await file.path(),'utf8'),sensor?/missing/:/10\.1234\/sample/);
        if(!first){
          if(sensor)await page.locator('textarea').fill('second,value\n0,1\n0,2');
          await submit.click();
          await page.getByText(sensor?/Check your inputs/:/Duplicate DOI/).waitFor();
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['variantlab','museumtrail'].includes(kit.id)){
      const museum=kit.id==='museumtrail';
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(first)await page.getByText(museum?'Publish tour':'Compare groups').click();
        await page.getByText(kit.example).waitFor();
        if(museum){
          await page.getByText('Visitor guide').click();
          await page.getByText('Next').click();
          await page.locator('article').filter({hasText:'Woven river map'}).waitFor();
        }else{
          const [file]=await Promise.all([page.waitForEvent('download'),page.getByText('Download CSV').click()]);
          assert.match(await readFile(await file.path(),'utf8'),/B,200,20,0.1/);
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['schemaguard','localeflow'].includes(kit.id)){
      const schema=kit.id==='schemaguard';
      for(const first of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        const submit=page.getByText(schema?'Validate dataset':'Compare and save');
        if(first)await submit.click();
        await page.getByText(kit.example).waitFor();
        if(!schema){
          assert.equal(await page.getByRole('link').count(),0);
          if(first)return;
          await page.getByLabel('Translation JSON').fill(JSON.stringify({welcome:'Hola {name}',cancel:'Cancelar'}));
          await submit.click();
          await page.getByText('Ready to export').waitFor();
        }
        const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link').click()]);
        const report=JSON.parse(await readFile(await download.path(),'utf8'));
        assert.equal(schema?report.duplicates:report.cancel,schema?1:'Cancelar');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['cohortlab','timebridge'].includes(kit.id)){
      const cohort=kit.id==='cohortlab';
      for(const initial of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText(cohort?'Import activity':'Compare windows').click();
        await page.getByText(kit.example).waitFor();
        if(cohort){
          await page.getByLabel('Show segment').selectOption('Pro');
          await page.getByText(/M1 100%/).waitFor();
        }
        const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link').click()]);
        assert.match(await readFile(await download.path(),'utf8'),cohort?/2026-01,1,100,100/:/DTSTART:20260401T130000Z/);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['buildpulse','trailscope'].includes(kit.id)){
      const ci=kit.id==='buildpulse';
      for(const initial of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText(ci?'Import results':'Plot track').click();
        await page.getByText(ci?/checkout .* Flaky .* \+60 ms/:/35 m ascent/).waitFor();
        if(!ci){
          await page.getByRole('slider').press('ArrowRight');
          await page.getByText(/Point 2/).waitFor();
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['datalens','captionflow'].includes(kit.id)){
      const csv=kit.id==='datalens';
      for(const initial of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText(csv?'Analyze CSV':'Validate and save').click();
        await page.getByText(csv?/4 rows .* 1 duplicate/:/2 cues .* No overlaps/).waitFor();
        const download=page.waitForEvent('download');
        await page.getByText(csv?'Export JSON':'Export VTT').click();
        const result=await readFile(await (await download).path(),'utf8');
        if(csv)assert.equal(JSON.parse(result).duplicates,1);
        else assert.match(result,/WEBVTT/);
      });
      await page.close();return;
    }
    if(['aquawatch','recalldeck'].includes(kit.id)){
      for(const initial of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        const water=kit.id==='aquawatch';
        if(initial)for(const name of (water?['Import readings']:['Add card','Reveal answer','Remembered'])){
          await page.getByRole('button',{name,exact:true}).click();
        }
        await page.getByText(water?/4 readings .* 1 flagged/:/1 reviews .* 1 remembered/).waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
      await page.close();return;
    }
    if(['transit','campusgrid'].includes(kit.id)){
      const transit=kit.id==='transit';
      if(transit){
        await page.goto(origin+'open/');
        await page.getByLabel('Project ZIP',{exact:true}).setInputFiles({
          name:'starter.zip',mimeType:'application/zip',buffer:bytes
        });
        await page.getByText('Progress, verification and presentation',{exact:true}).click();
        await page.getByLabel('Load verification.json').setInputFiles(join(cwd,'verification.json'));
        await page.getByRole('heading',{name:/Local checks .* Passed/}).waitFor();
        await page.getByText('Remaining work planner',{exact:true}).click();
        await page.getByLabel('Start from a suggested change').selectOption('0');
        await page.getByLabel('Type of change').selectOption('Testing');
        const plan=page.waitForEvent('download');
        await page.getByText('Download reviewed work',{exact:true}).click();
        const docs=unzipSync(await readFile(await (await plan).path()));
        assert.match(strFromU8(docs['review/NEXT_TASK.md']),/Testing/);
        const ref=docs['review/TASK_BASELINE.json'];
        assert.equal(JSON.parse(strFromU8(ref)).key,kit.id);
        assert.ok(docs['review/ACCEPTANCE.md']);
        await page.getByText(/Review AI changes/).first().click();
        await page.getByLabel('Compare task baseline or backup').setInputFiles({name:'baseline.json',mimeType:'application/json',buffer:Buffer.from(ref)});
        await page.getByText('Use starter baseline').waitFor();
        await page.getByLabel('Previous project ZIP').setInputFiles({name:'before.zip',mimeType:'application/zip',buffer:bytes});
        assert.equal(JSON.parse(strFromU8(docs['review/VERIFICATION_REPORT.json'])).status,'Passed');
        assert.ok(Object.keys(docs).every(path=>path.startsWith('review/')));
        await page.getByLabel('Design decisions').fill('Keep source private');
        await page.getByText('Save checkpoint',{exact:true}).click();
        await page.getByText('Checkpoint saved on this device.').waitFor();
        await page.getByLabel('Design decisions').fill('');
        await page.getByText('Restore',{exact:true}).click();
        assert.equal(await page.getByLabel('Design decisions').inputValue(),'Keep source private');
        await page.getByText('Delete',{exact:true}).click();
      }
      for(const initial of [true,false])await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        if(initial)await page.getByText(transit?'Import timetable':'Solve timetable').click();
        await page.getByText(transit?/Park.*24:00/:/Slot 2.*Math/).waitFor();
      });
      await page.close();return;
    }
    if(kit.id==='survey'){
      const check=async url=>{
        await page.goto(url);
        await page.getByText('Day · Mean 4 / 5',{exact:false}).waitFor();
      };
      await serve(python,['app.py'],cwd,async url=>{
        await page.goto(url);
        await page.getByText('Load sample').click();
        await page.getByText('2 groups').waitFor();
      });
      await serve(python,['app.py'],cwd,check);
      await page.close();return;
    }
    if(['logscope','reconcile'].includes(kit.id)){
      await serve(python,['-m','streamlit','run','app.py','--server.headless','true','--server.port','PORT','--server.address','127.0.0.1'],cwd,async url=>{
        await page.goto(url);
        const download=page.waitForEvent('download');
        if(kit.id==='logscope'){
          await page.getByText('Download patterns',{exact:true}).click();
          const rows=JSON.parse(await readFile(await (await download).path(),'utf8'));
          assert.equal(rows[0].events,2);
          if(process.argv.includes('--capture')){
            await page.setViewportSize({width:1200,height:850});
            await page.waitForTimeout(800);
            const cdp=await page.context().newCDPSession(page);
            const {data}=await cdp.send('Page.captureScreenshot',{format:'webp',quality:86});
            await writeFile('site/public/previews/logscope.webp',Buffer.from(data,'base64'));
          }
          return;
        }
        await page.getByText('Download discrepancies',{exact:true}).click();
        const parquet=await readFile(await (await download).path());
        assert.equal(parquet.subarray(0,4).toString(),'PAR1');
      });
      await page.close();return;
    }
  }else{
    run('javac','--release','17','ChargeQueue.java','QueueTest.java');
    run('java','QueueTest');
  }
  const app=callback=>serve(isPython?python:'java',[isPython?'app.py':'ChargeQueue'],cwd,callback);
  await page.setViewportSize(solar||!isPython?{width:1200,height:750}:{width:940,height:850});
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
    if(solar){
      await page.getByLabel('Daily readings').setInputFiles({name:'bad.csv',mimeType:'text/csv',buffer:Buffer.from('bad')});
      await page.getByText('Import CSV',{exact:true}).click();
      await page.getByRole('alert').filter({hasText:'No readings changed'}).waitFor();
      await check();
      const pending=page.waitForEvent('download');
      await page.getByText('Export CSV').click();
      const csv=await readFile(await (await pending).path(),'utf8');
      assert.equal(csv.trim().split('\n').length,6);
    }
    if(!isPython){
      await page.getByLabel('Vehicle tag').fill('ev-1');
      await page.getByText('Check in').click();
      await page.getByRole('alert').filter({hasText:'already checked in'}).waitFor();
      await page.getByText('Finish').first().click();
      await page.getByText('Waiting 0').waitFor();
    }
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
    const selected=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
    for(const id of selected)assert.ok(kits.some(kit=>kit.id===id),'Unknown kit '+id);
    for(const kit of kits){
      if(selected.length&&!selected.includes(kit.id))continue;
      const cwd=await mkdtemp(join(tmpdir(),'starter-check-'));
      try{await verify(browser,origin,kit,cwd);}
      finally{await rm(cwd,{recursive:true,force:true,maxRetries:3});}
    }
  });
}finally{await browser.close();}
