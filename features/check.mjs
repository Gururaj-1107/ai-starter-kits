import assert from 'node:assert/strict';
import {request} from '../tests/tracker-harness.mjs';

export async function verifyFeatures(origin,features,restart,kind){
  if(features.includes('csv-import@1.0.0')){
    const path='features/csv-import';
    const rows=[['New build','222']];
    const send=(body,status=200)=>request(origin,path,{method:'POST',body,status});
    await send({rows:[['Bad','-2']]},400);
    await send({rows});
    const list=async()=> (await request(origin,'desk')).data.projects.filter(p=>p.title==='New build');
    assert.equal((await list()).length,0);
    await send({rows,commit:true});
    await send({rows,commit:true},409);
    await restart();assert.equal((await list())[0].budget,222);
    return;
  }
  await request(origin,'demo',{method:'POST'});
  for(const id of ["deadlines", "backlog", "distribution", "trends", "history", "priority", "gaps", "progress"]){
    if(!features.includes(id+'@1.0.0'))continue;
    const path='features/'+id;
    const {data}=await request(origin,path);
    assert.ok(data.title&&Array.isArray(data.rows)&&data.rows.length<=50);
    if(['distribution','progress','history','trends'].includes(id))assert.ok(data.rows.length);
    await request(origin,path+'?page=-1',{status:400});
    assert.deepEqual((await request(origin,path+'?page=99999')).data.rows,[]);
  }
  if(features.includes('filters@1.0.0')){
    await request(origin,'features/filters',{method:'POST',body:{name:'Mine',term:'',sort:'topic'}});
    await restart();
    assert.equal((await request(origin,'features/filters')).data.saved[0].name,'Mine');
    await request(origin,'features/filters?sort=bad',{status:400});
    return;
  }
  if(kind==='hackathon-team'){
    const {data:{id:team}}=await request(origin,'teams',{method:'POST',body:{name:'=Private, team'}});
    await request(origin,'goals',{method:'POST',body:{team,title:'Test'}});
  }
  await restart();
  if(features.includes('kanban@1.0.0'))await checkBoard(origin,restart);
  for(const id of ['calendar','reporting','activity']){
    const url=origin+'/api/features/'+id;
    const response=await fetch(url);
    if(!features.includes(id+'@1.0.0')){assert.equal(response.status,404);continue;}
    assert.equal(response.status,200);
    if(id==='calendar'){
      const text=await response.text();
      assert.match(text,/DTSTART;VALUE=DATE:\d{8}\r\n/);
      assert.ok(text.endsWith('END:VCALENDAR\r\n'));
    }else if(id==='reporting'){
      assert.ok((await response.json()).rows.length);
      const csv=await (await fetch(url+'?state=open&format=csv')).text();
      assert.ok(!csv.includes('"complete"'));
      if(kind==='hackathon-team')assert.ok(csv.includes("'=Private"));
      assert.equal((await fetch(url+'?state=unknown')).status,400);
    }else assert.ok((await response.json()).some(row=>row.action==='INSERT'));
  }
}

export async function checkBoard(origin,restart){
  const path='features/kanban';
  const {id}=(await request(origin,path)).data[0];
  await request(origin,path,{method:'POST',body:{id,lane:'Doing'}});
  await restart();
  assert.equal((await request(origin,path)).data.find(x=>x.id===id).lane,'Doing');
}
