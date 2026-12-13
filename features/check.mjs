import assert from 'node:assert/strict';
import {request} from '../tests/tracker-harness.mjs';

export async function verifyFeatures(origin,features,restart,kind){
  await request(origin,'demo',{method:'POST'});
  if(kind==='hackathon-team'){
    const {data:{id:team}}=await request(origin,'teams',{method:'POST',body:{name:'=Private, team'}});
    await request(origin,'goals',{method:'POST',body:{team,title:'Test'}});
  }
  await restart();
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
