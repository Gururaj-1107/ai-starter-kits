import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyDeliveryOps(kind, origin, grant) {
  const admin=await register(origin,'delivery-admin');
  const member=await register(origin,'delivery-member');
  const other=await register(origin,'delivery-other');
  const get=async (route,cookie,status=200)=>(await request(origin,route,{cookie,status})).data;
  const post=async (route,cookie,body,status=200)=>(await request(origin,route,{method:'POST',cookie,body,status})).data;
  const adminId=(await get('me',admin)).id;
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
