import assert from 'node:assert/strict';
import { request } from './tracker-harness.mjs';

export async function verifyDeliveryLocal(kind, origin, restart) {
  const get = async (route) => (await request(origin, route)).data;
  const send = async (route, body, status = 200, method = 'POST') => (await request(origin, route, { method, body, status })).data;
  if(kind==='joblog'){
    const {id}=await send('jobs',{title:'Engineer',company:'Lake',followup:'2031-01-01'});
    const event={id,stage:'Interview',day:'2031-03-01',followup:'2031-03-02'};
    await send('events',{...event,followup:'2031-02-01'},400);
    await send('events',event);await send('events',{...event,stage:'Offer'});
    await send('events',event,400);
    await restart();
    const data=await get(kind);
    assert.equal(data.events.length,3);assert.equal(data.jobs[0].closed,1);return;
  }
  if(kind==='examprep'){
    const now=new Date().toISOString().slice(0,10);
    const {id}=await send('topics',{title:'Logic',exam:now});
    await send('attempts',{id,score:101},400);
    await send('attempts',{id,score:51});
    await restart();
    const data=await get(kind);
    assert.equal(data.topics[0].score,51);assert.equal(data.topics[0].review,now);return;
  }
  if(kind==='assets'){
    const row={title:'Hero',collection:'Art',tags:'logo',filename:'a.svg',digest:'a'.repeat(64)};
    const {id:asset}=await send('assets',row);
    await send('assets',row,400);
    await send('versions',{asset,filename:'b.svg',digest:'b'.repeat(64)});
    await restart();
    const library=await get('library');
    assert.equal(library.assets.length,1);assert.equal(library.versions.length,2);
    await send('demo',{});await send('demo',{});return;
  }
  if(kind==='career'){
    const {id:job}=await send('jobs',{title:'Engineer',company:'Studio',followup:'2031-01-01'});
    await send('interviews',{job,interview:'2031-02-01',followup:'2031-01-01'},400);
    await send('interviews',{job,interview:'2031-02-01',followup:'2031-02-03'});
    const {id}=await send('goals',{job,kind:'Portfolio',title:'Demo'});
    await send('complete',{id});await restart();
    const data=await get('career');assert.equal(data.goals[0].done,1);assert.equal(data.jobs[0].followup,'2031-02-03');
    await send('demo',{});await send('demo',{});return;
  }
  if(kind==='roadmap'){
    const row={title:'Arrays',resource:'Book'};
    const {id}=await send('skills',row);
    const next=await send('skills',{...row,title:'Sorting',requires:id});
    await send('master',next,400);
    await send('master',{id});await restart();await send('master',next);
    assert.ok((await get('skills'))[1].review);
    return;
  }
  if(kind==='practice'){
    const row={title:'Island count',topic:'Graphs',difficulty:'medium'};
    const {id}=await send('problems',row);
    await send('problems',{...row,title:'=formula'},400);
    await send('attempts',{id,result:'retry'});
    const csv=await (await fetch(origin+'/api/problems.csv')).text();
    assert.match(csv,/Island count,Graphs,medium/);
    await send('import',{csv:csv+'\nSum,Sets,easy\nbad'},400);
    assert.equal((await send('import',{csv:csv+'\nSum,Sets,easy'})).added,1);
    await restart();
    const data=await get('desk');
    assert.equal(data.weak[0].misses,1);
    assert.ok(data.problems.find(p=>p.id===id).revision);
    return;
  }
  if(kind==='construction'){
    const {id:project}=await send('projects',{title:'=School',budget:500});
    const {id}=await send('milestones',{project,title:'Frame',due:'2030-01-01'});
    await send('finish',{id});
    const cost={project,supplier:'Local',material:'Timber',cents:550};
    await send('expenses',{...cost,cents:-1},400);
    await send('expenses',cost);
    await restart();
    assert.equal((await get('desk')).projects[0].variance,50);
    assert.equal((await get('desk')).milestones[0].done,1);
    assert.match(await (await fetch(origin+'/api/report.csv')).text(),/'=School",500,550,50/);
    return;
  }
  if(kind==='subscription-planner'){
    const row={name:'=example',category:'Tools',cycle:'monthly',cents:250,renewal:'2030-02-14'};
    await send('subscriptions',{...row,renewal:'2030-02-30'},400);
    const {id}=await send('subscriptions',row);
    assert.equal((await get('budget')).annual,3000);
    assert.ok((await (await fetch(origin+'/api/budget.csv')).text()).includes("'=example"));
    await send('cancel',{id});
    await restart();
    assert.equal((await get('budget')).annual,0);
    return;
  }
  if(kind==='experiment-tracker'){
    const {id}=await send('experiments',{title:'Optimize',metric:'ms'});
    const run={experiment:id,parameters:'{"seed":1}',notes:'cold start',value:32};
    await send('runs',{...run,parameters:'[]'},400);
    await send('runs',run);
    await send('runs',{...run,value:24});
    await restart();
    assert.deepEqual((await get('history'))[0].runs.map(r=>r.value),[32,24]);
    return;
  }
  if (kind==='hackathon-team') {
    const {id:team}=await send('teams',{name:'Red'});
    const {id:person}=await send('people',{name:'Jay',skills:'CSS'});
    await send('assign',{team:999,person,role:'Designer'},400);
    await send('assign',{team,person,role:'Designer'});
    const {id}=await send('goals',{team,title:'Demo'});
    await send('complete',{id});
    await send('complete',{id},400);
    await restart();
    const board=await get('board');
    assert.equal(board.people[0].team,team);
    assert.equal(board.goals[0].done,1);
    return;
  }
  if (kind==='incident-status') {
    const {id:service}=await send('services',{name:'API'});
    const event={service,note:'Test',kind:'outage'};
    await send('events',event);
    await send('events',event,400);
    await send('events',{...event,kind:'resolved'});
    await restart();
    const [row]=await get('services');
    assert.equal(row.events.length,2);
    assert.equal(row.status,'operational');
    const start=new Date(Date.now()-60000).toISOString(),end=new Date(Date.now()+60000).toISOString();
    await send('events',{...event,kind:'maintenance',start:end,end:start},400);
    await send('events',{...event,kind:'maintenance',start,end});
    assert.equal((await get('services'))[0].status,'maintenance');
    return;
  }
  if (kind === 'recipe-scaling') {
    const original = {title:'Test recipe',servings:4,ingredients:[
      {name:'Oats',unit:'cups',quantity:'1.5'},{name:'Salt',unit:'tsp',quantity:'0.125'},
    ]};
    const {id} = await send('recipes',original,201);
    await send('recipes',{...original,ingredients:[{name:'bad',unit:'cup',quantity:'0.0'}]},400);
    await request(origin,`recipes/${id}/scale?servings=0`,{status:400});
    await restart();
    const scaled = await get(`recipes/${id}/scale?servings=3`);
    assert.deepEqual(scaled.ingredients.map(({quantity})=>quantity),['9/8','3/32']);
    assert.deepEqual((await get('recipes')).find((r)=>r.id===id).ingredients,original.ingredients);
    for(let i=0;i<2;i++) await send('demo');
    assert.equal((await get('recipes')).filter((r)=>r.id===-1).length,1);
  } else {
    const release={version:'1.0.0',title:'First release',notes:'Private draft text'};
    const {id}=await send('releases',release,201);
    await send('releases',release,409);
    assert.deepEqual(await get('public/releases'),[]);
    await send(`releases/${id}`,{title:'First release',notes:'Published notes'},200,'PATCH');
    await send(`releases/${id}/publish`);
    await send(`releases/${id}/publish`,undefined,409);
    await send(`releases/${id}`,{title:'Rewritten',notes:'Published history stays fixed'},409,'PATCH');
    await restart();
    assert.deepEqual((await get('public/releases')).map(({id,notes})=>({id,notes})),[{id,notes:'Published notes'}]);
    for(let i=0;i<2;i++) await send('demo');
    assert.equal((await get('releases')).filter((r)=>r.id===-1).length,1);
    assert.equal((await get('public/releases')).length,1);
  }
}
