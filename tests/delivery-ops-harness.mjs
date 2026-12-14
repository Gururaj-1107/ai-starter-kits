import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyDeliveryOps(kind, origin, grant) {
  const admin=await register(origin,'delivery-admin');
  const member=await register(origin,'delivery-member');
  const other=await register(origin,'delivery-other');
  const get=async (route,cookie,status=200)=>(await request(origin,route,{cookie,status})).data;
  const post=async (route,cookie,body,status=200)=>(await request(origin,route,{method:'POST',cookie,body,status})).data;
  const adminId=(await get('me',admin)).id;
  const present=async path=>(await fetch(origin+'/api/'+path,{headers:{Cookie:admin}})).status!==404;
  async function inbox(){
    const path='features/notifications';
    if(!await present(path))return async()=>{};
    const [{event}]=await get(path,admin);
    await post(path,admin,{event:'inaccessible'},404);
    await post(path,admin,{event});
    assert.equal((await get(path,member))[0].read,false);
    return async()=>assert.ok((await get(path,admin)).find(n=>n.event===event)?.read);
  }
  const roles={mentordesk:["mentor","team"],campusrepair:["coordinator","technician"],studygroup:["tutor","student"],proposals:["freelancer","client"],pledges:["donor","coordinator"],matching:["captain","builder"],lostfound:["finder","claimant"],sharedcost:["organizer","member"],apartment:['manager','resident'],fleet:['dispatcher','driver'],research:['lead','contributor']}[kind];
  if(roles){
    const uid=(await get('me',member)).id;
    await grant(roles[0],adminId);await grant(roles[1],uid);
    await get('workspace',other,403);
    await grant(roles[1],(await get('me',other)).id);
    const board=(account=admin)=>get('workspace',account);
    let verify;
    if(kind==='mentordesk'){
      const details={title:'Design',slot:'2035-06-02T10:00'};
      const {id:session}=await post('offer',admin,details);
      await post('offer',admin,details,409);
      await post('reserve',member,{session});
      await post('reserve',other,{session},409);
      await post('feedback',member,{session,advice:'No'},403);
      await post('feedback',admin,{session,advice:'Demo'});
      verify=async()=>assert.ok((await board(member)).sessions.some(s=>s.advice==='Demo'));
    }else if(kind==='campusrepair'){
      const form={title:'Light',asset:'A9'};
      const {id:ticket}=await post('fault',admin,form);
      await post('verify',admin,{ticket},409);
      await post('assign',admin,{ticket,technician:uid});
      await post('repair',other,{ticket,repair:'Unauthorized'},409);
      await post('repair',member,{ticket,repair:'Replaced'});
      await post('verify',admin,{ticket});
      await post('fault',admin,form);
      verify=async()=>assert.equal((await board(member)).tickets[0].status,'verified');
    }else if(kind==='studygroup'){
      const {id:circle}=await post('circle',admin,{title:'Chemistry'});
      const resource={circle,title:'Notes',reference:'Chapter 4'};
      await post('share',member,resource,409);
      await post('join',member,{circle});
      await post('schedule',admin,{circle,title:'Review',slot:'2031-01-01T09:00'});
      await post('share',member,resource);
      assert.equal((await board(other)).resources.length,0);
      verify=async()=>assert.equal((await board(member)).meetings.length,1);
    }else if(kind==='proposals'){
      const {id:proposal}=await post('propose',admin,{title:'Site',client:uid,scope:'Home'});
      await post('changes',member,{proposal,feedback:'Add About'});
      await post('revise',admin,{proposal,scope:'Two pages'});
      await post('approve',member,{proposal,revision:1},409);
      await post('approve',other,{proposal,revision:2},409);
      await post('approve',member,{proposal,revision:2});
      await post('deliver',admin,{proposal,delivery:'Release'});
      await post('accept',member,{proposal});
      verify=async()=>assert.equal((await board(member)).history[0].scope,'Home');
    }else if(kind==='pledges'){
      const {id:pledge}=await post('pledge',admin,{title:'Kits',quantity:4});
      await post('schedule',member,{pledge,slot:'2034-06-02T09:00'});
      await post('collect',other,{pledge,quantity:1},409);
      await post('collect',member,{pledge,quantity:2});
      await post('collect',member,{pledge,quantity:3},409);
      await post('collect',member,{pledge,quantity:2});
      verify=async()=>assert.equal((await board(admin)).pledges[0].status,'fulfilled');
    }else if(kind==='matching'){
      const {id:opening}=await post('vacancy',admin,{title:'Translate',skill:'UI',slot:'Friday'});
      const {id:offer}=await post('apply',member,{opening,pitch:'Designer'});
      await post('accept',member,{offer},409);
      await post('invite',admin,{offer});
      assert.equal((await board(other)).offers.length,0);
      await post('accept',other,{offer},409);
      await post('accept',member,{offer});
      await post('apply',other,{opening,pitch:'Late'},409);
      verify=async()=>assert.equal((await board(member)).offers[0].status,'matched');
    }else if(kind==='lostfound'){
      const {id:item}=await post('found',admin,{title:'Bag',place:'Gym'});
      const {id:claim}=await post('claim',member,{item,proof:'Blue tag'});
      assert.equal((await board(other)).claims.length,0);
      await post('resolve',member,{claim},403);
      await post('resolve',admin,{claim});
      await post('claim',other,{item,proof:'Late'},409);
      verify=async()=>assert.equal((await board(member)).claims[0].status,'verified and returned');
    }else if(kind==='sharedcost'){
      const otherId=(await get('me',other)).id;
      await post('split',admin,{title:'Cloud',cents:101,period:'2030-04-01',accounts:[uid,otherId].join(',')});
      const {shares}=await board(admin);
      assert.equal(shares.reduce((a,b)=>a+b.cents,0),101);
      const {id:share}=(await board(member)).shares[0];
      await post('report',other,{share},409);
      await post('confirm',admin,{share},409);
      await post('report',member,{share});await post('confirm',admin,{share});
      verify=async()=>assert.equal((await board(member)).shares[0].status,'settled');
    }else if(kind==='apartment'){
      const {id:unit}=await post('resident',admin,{account:uid,title:'A1'});
      await post('dues',admin,{unit,cents:150,period:'2030-01-01'});
      await post('visitor',admin,{unit,title:'Guest'});
      await post('complaint',member,{title:'Lift'});
      const slot={facility:'Court',slot:'2099-04-02T11:00'};
      await post('book',member,slot);await post('book',member,slot,409);
      assert.equal((await board(other)).dues.length,0);
      verify=async()=>assert.equal((await board(member)).reservations.length,1);
    }else if(kind==='fleet'){
      const {id:vehicle}=await post('assign',admin,{title:'Van',driver:uid});
      await post('service',admin,{vehicle,target:60});
      const trip={vehicle,km:70,fuel:5};
      await post('trip',other,trip,409);await post('trip',member,trip);
      await post('service',member,{vehicle,target:100},403);
      verify=async()=>assert.equal((await board(member)).vehicles[0].service_due,true);
    }else{
      const {id:project}=await post('project',admin,{title:'Study',contributor:uid});
      const row={project,title:'Run',notes:'Positive',citation:'Ref 1'};
      await post('experiment',other,row,409);
      const {id:experiment}=await post('experiment',member,row);
      const review={experiment,feedback:'Reproduce'};
      await post('review',member,review,403);await post('review',admin,review);
      await post('review',admin,review,409);
      assert.equal((await board(other)).experiments.length,0);
      verify=async()=>assert.equal((await board(member)).experiments[0].status,'reviewed');
    }
    return {cookie:admin,verify,verifyDemo:verify};
  }
  const pair={placement:['employer','student'],freelance:['freelancer','client'],warehouse:['manager','operator'],submission:['organizer','participant']}[kind];
  if(pair){
    const client=(await get('me',member)).id;
    await grant(pair[0],adminId);await grant(pair[1],client);
    await get('workspace',other,403);
    const board=()=>get('workspace',admin);
    let verify;
    if(kind==='placement'){
      const {id:drive}=await post('drive',admin,{title:'Intern',minimum:7});
      await post('profile',member,{name:'Test',gpa:5});
      await post('apply',member,{drive},409);
      await post('profile',member,{name:'Test',gpa:8});
      const {id:application}=await post('apply',member,{drive});
      await post('offer',admin,{application},409);
      await post('shortlist',admin,{application});await post('offer',admin,{application});
      verify=async()=>assert.equal((await board()).applications[0].status,'placed');
    }else if(kind==='freelance'){
      const {id:project}=await post('project',admin,{title:'App',client});
      const {id:milestone}=await post('milestone',admin,{project,title:'UI',cents:505});
      await post('invoice',admin,{milestone},409);
      await post('submit',admin,{milestone,deliverable:'v1'});
      await post('approve',member,{milestone});await post('invoice',admin,{milestone});
      verify=async()=>assert.equal(Number((await board()).balances[0].outstanding_cents),505);
    }else if(kind==='warehouse'){
      const {id:source}=await post('receive',admin,{sku:'Box',location:'A',units:10});
      await post('transfer',member,{source,destination:'B',units:11},409);
      await post('transfer',member,{source,destination:'B',units:4});
      await post('count',admin,{source,counted:5});
      verify=async()=>assert.equal((await board()).history[0].delta,-1);
    }else{
      const {id:challenge}=await post('challenge',admin,{title:'Lab',deadline:new Date(Date.now()+3600000).toISOString()});
      const {id:team}=await post('register',member,{name:'Blue',challenge});
      const {id:revision}=await post('revise',member,{team,title:'Test',summary:'Demo'});
      await post('publish',admin,{team},409);
      await post('approve',admin,{revision});await post('publish',admin,{team});
      verify=async()=>assert.equal((await get('showcase'))[0].title,'Test');
    }
    const receipts=await inbox();
    const csv='features/csv-import';
    if(kind==='warehouse'&&await present(csv)){
      const rows=[['Parts','Z','10']];
      await post(csv,member,{rows},403);
      await post(csv,admin,{rows});
      await post(csv,admin,{rows,commit:true});
      await post(csv,admin,{rows,commit:true},409);
      verify=async()=>assert.equal((await board()).stock.find(s=>s.sku==='Parts').units,10);
    }
    return {cookie:admin,verify:async()=>{await verify();await receipts();},verifyDemo:verify};
  }
  async function comments(record,denied){
    const path='features/comments';
    if((await fetch(origin+'/api/'+path,{headers:{Cookie:admin}})).status===404)return;
    const data={record,body:'Reviewed'};
    await post(path,admin,data);await post(path,denied,data,404);
    assert.deepEqual(await get(path,denied),[]);
    assert.equal((await get(path,admin))[0].messages[0].body,'Reviewed');
  }
  if(kind==='recruitment'){
    await grant('recruiter',adminId);
    const reviewer=(await get('me',member)).id;
    await grant('reviewer',reviewer);
    await grant('reviewer',(await get('me',other)).id);
    const {id:job}=await post('jobs',admin,{title:'Engineer'},201);
    const {id}=await post('candidates',admin,{job,candidate:'Test'},201);
    await comments(id,other);
    await post('decision',admin,{id,stage:'hired'},409);
    await post('schedule',admin,{id,reviewer,interview:new Date(Date.now()+3600000).toISOString()});
    assert.deepEqual((await get('board',other)).candidates,[]);
    const score={id,skill:4,communication:3,feedback:'Strong'};
    await post('evaluate',other,score,409);
    await post('evaluate',member,{...score,skill:8},400);
    await post('evaluate',member,score);
    await post('decision',member,{id,stage:'hired'},403);
    await post('decision',admin,{id,stage:'hired'});
    const receipts=await inbox();
    return {cookie:admin,verify:async()=>{await receipts();assert.equal((await get('board',admin)).candidates[0].stage,'hired');},
      verifyDemo:async()=>assert.equal((await get('board',admin)).jobs.filter(j=>j.title.startsWith('Sample')).length,1)};
  }
  if(kind==='restaurant'){
    await grant('manager',adminId);
    await grant('server',(await get('me',member)).id);
    await grant('kitchen',(await get('me',other)).id);
    await post('menu',other,{},403);
    const {id:dish}=await post('menu',admin,{title:'Tea',cents:145},201);
    const order={seat:12,items:[{dish,qty:3}]};
    await post('orders',member,{...order,items:[...order.items,...order.items]},409);
    const {id}=await post('orders',member,order,201);
    await post('orders',member,order,409);
    assert.equal((await get('board',other)).orders[0].total,435);
    await post('advance',member,{id,status:'paid'},409);
    await post('advance',other,{id,status:'cooking'});
    await post('advance',member,{id,status:'served'});
    await post('advance',member,{id,status:'paid'});
    assert.deepEqual((await get('board',other)).sales,[]);
    return {cookie:admin,verify:async()=>assert.equal(Number((await get('board',admin)).sales[0].total),435),
      verifyDemo:async()=>assert.equal((await get('board',admin)).menu.filter(j=>j.title.startsWith('Sample')).length,1)};
  }
  if (kind==='hackathon-judging'||kind==='service-sla') {
    const judging=kind==='hackathon-judging';
    const path=judging?'entries':'tickets';
    // Better Auth throttles bursts of sign-ups from one loopback address.
    await new Promise(done=>setTimeout(done,11000));
    const outsider=await register(origin,'observer');
    await grant(judging?'organizer':'dispatcher',adminId);
    const staff=(await get('me',other)).id;
    await grant(judging?'judge':'agent',staff);
    const {id}=await post(path,member,judging?{title:'Orbit',summary:'Student tools'}:{subject:'Private issue',priority:'urgent'},201);
    if(!judging)await comments(id,outsider);
    const route=path+'/'+id+'/';
    assert.deepEqual(await get(path,outsider),[]);
    await post(route+'assign',member,{},403);
    const assignment=judging?{judge:staff}:{agent:staff};
    await post(route+'assign',admin,assignment);
    await post(route+'assign',admin,assignment,409);
    if(judging){
      await post(route+'publish',admin,{},409);
      await post(route+'rate',other,{impact:11,craft:5},400);
      await post(route+'rate',other,{impact:10,craft:5});
      await post(route+'publish',admin,{});
    }else{
      await post(route+'respond',other,{response:'Fixed'});
      await post(route+'respond',other,{response:'Duplicate'},409);
    }
    return {cookie:member,verify:async()=>{
      const row=(await get(path,member)).find(x=>x.id===id);
      if(judging)assert.equal(Number((await get(path,outsider))[0].result),8);
      else {assert.equal(row.response,'Fixed');assert.deepEqual(await get(path,outsider),[]);}
    },verifyDemo:async()=>assert.equal((await get(path,admin)).filter(r=>(r.title??r.subject).startsWith('Sample')).length,1)};
  }
  if (kind==='feedback-roadmap') {
    const {id}=await post('ideas',member,{title:'Export report'},201);
    await post('ideas',other,{title:' EXPORT   report '},409);
    await post('ideas/'+id+'/vote',member);
    await post('ideas/'+id+'/vote',member,undefined,409);
    await post('ideas/'+id+'/vote',other);
    const path='ideas/'+id+'/advance';
    await post(path,member,{stage:'proposed'},403);
    await grant('maintainer',adminId);
    await post(path,admin,{stage:'proposed'});
    await post(path,admin,{stage:'proposed'},409);
    return {cookie:member,verify:async()=>{
      const idea=(await get('ideas',member)).find(row=>row.id===id);
      assert.equal(idea.votes,2);
      assert.equal(idea.stage,'planned');
    },verifyDemo:async()=>assert.equal((await get('ideas',other)).filter(i=>i.title==='Sample dark mode').length,1)};
  }
  if (kind==='equipment-lending') {
    await grant('custodian',adminId);
    await post('items',member,{label:'Camera'},403);
    const {id}=await post('items',admin,{label:'Camera'},201);
    const path='items/'+id+'/reserve';
    await post(path,member,{days:0},400);
    const loan=await post(path,member,{days:2},201);
    await post(path,other,{days:1},409);
    assert.equal((await get('items',other))[0].holder,null);
    const route='loans/'+loan.id;
    await post(route+'/checkout',other,undefined,403);
    await post(route+'/return',admin,undefined,409);
    await post(route+'/checkout',admin);
    await post(route+'/return',admin);
    await post(path,other,{days:3},201);
    return {cookie:member,verify:async()=>assert.equal((await get('items',other)).find(i=>i.id===id).mine,true),
      verifyDemo:async()=>assert.equal((await get('items',admin)).filter(i=>i.label==='Sample projector').length,1)};
  }
  if (kind==='resource-directory') {
    const draft={title:'City library',summary:'Library with public workshops',url:'https://example.org/'};
    await post('resources',member,{...draft,url:'javascript:alert(1)'},400);
    const {id}=await post('resources',member,draft,201);
    assert.deepEqual(await get('public/resources'),[]);
    assert.deepEqual(await get('resources',other),[]);
    await post(`resources/${id}/review`,member,{status:'published'},403);
    await grant('moderator',adminId);
    assert.equal((await get('resources',admin))[0].status,'pending');
    const rejected=await post('resources',member,{...draft,title:'Rejected'},201);
    await post(`resources/${rejected.id}/review`,admin,{status:'rejected'});
    await post(`resources/${id}/review`,admin,{status:'published'});
    await post(`resources/${id}/review`,admin,{status:'rejected'},409);
    return {cookie:member,verify:async () => {
      const published=(await get('public/resources')).filter((item)=>item.id===id || item.id===rejected.id);
      assert.deepEqual(published,[{id,...draft}]);
    },verifyDemo:async () => assert.equal((await get('public/resources')).filter(({title})=>title==='Sample library program').length,1)};
  }
  await grant('coordinator',adminId);
  const course={title:'Onboarding',instructions:'Read the training notes.'};
  const {id}=await post('courses',admin,course,201);
  const volunteer=(await get('me',member)).id;
  await post(`courses/${id}/assign`,member,{volunteer},403);
  await post(`courses/${id}/assign`,admin,{volunteer:adminId},409);
  await post(`courses/${id}/assign`,admin,{volunteer},201);
  await post(`courses/${id}/assign`,admin,{volunteer},409);
  assert.deepEqual(await get('courses',other),[]);
  await post(`courses/${id}/complete`,other,undefined,409);
  await post(`courses/${id}/complete`,member);
  await post(`courses/${id}/complete`,member,undefined,409);
  return {cookie:member,verify:async () => {
    assert.ok((await get('courses',member)).find((item)=>item.id===id).completedAt);
    assert.equal((await get('courses',admin)).find((item)=>item.id===id).assignments.length,1);
    assert.deepEqual(await get('courses',other),[]);
  },verifyDemo:async () => assert.equal((await get('courses',admin)).filter(({title})=>title==='Sample newcomer orientation').length,1)};
}
