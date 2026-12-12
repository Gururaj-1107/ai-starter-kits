import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyResumeOps(kind, origin, grant) {
  const admin = await register(origin, 'milestone-admin');
  const member = await register(origin, 'milestone-member');
  const another = await register(origin, 'milestone-another');
  const get = async (route, cookie, status=200) => (await request(origin, route, { cookie, status })).data;
  const post = async (route, cookie, body, status=200) => (await request(origin, route, { method:'POST', cookie, body, status })).data;
  const adminId = (await get('me', admin)).id;
  if (kind === 'conference-review') {
    const reviewer = another;
    const reviewerId = (await get('me', reviewer)).id;
    await grant('chair',adminId);
    const paper = { title:'City workshop', abstract:'Summary of a fictional walking study' };
    const { id } = await post('proposals',member,paper,201);
    assert.deepEqual(await get('proposals',another),[]);
    await grant('reviewer',reviewerId);
    assert.deepEqual(await get('proposals',reviewer),[]);
    await post(`proposals/${id}/review`,reviewer,{score:5,feedback:'Not assigned'},409);
    await post(`proposals/${id}/assign`,member,{reviewer:reviewerId},403);
    await post(`proposals/${id}/assign`,admin,{reviewer:(await get('me', member)).id},409);
    await post(`proposals/${id}/assign`,admin,{reviewer:reviewerId},201);
    assert.deepEqual(await get('proposals',reviewer),[{ ...paper,id,score:null,feedback:null }]);
    const review = { score:5, feedback:'Clear goal' };
    await post(`proposals/${id}/review`,member,review,403);
    const race = await Promise.all([0,1].map(() => fetch(`${origin}/api/proposals/${id}/review`, {
      method:'POST',headers:{origin,cookie:reviewer,'Content-Type':'application/json'},body:JSON.stringify(review),
    })));
    assert.deepEqual(race.map(({status})=>status).sort(),[200,409]);
    return { cookie:reviewer, verify:async () => {
      assert.deepEqual(await get('proposals',reviewer),[{ ...paper,id,...review }]);
      assert.equal((await get('proposals',admin)).find((item)=>item.id===id).reviewed,1);
    },verifyDemo:async () => assert.equal((await get('proposals',admin)).filter(({title})=>title==='Sample transit workshop').length,1) };
  }
  await grant('coordinator',adminId);
  const entry = { title:'Opening guide',body:'Check the shared equipment.' };
  await post('procedures',member,entry,403);
  const { id } = await post('procedures',admin,entry,201);
  const coverage = () => get(`procedures/${id}/coverage`,admin);
  const ack = (cookie,revision,status) => post(`procedures/${id}/acknowledge`,cookie,{revision},status);
  await get(`procedures/${id}/coverage`,member,403);
  await ack(member,1,201);
  await ack(member,1,409);
  assert.equal((await coverage()).filter(({acknowledgedAt})=>acknowledgedAt).length,1);
  await post(`procedures/${id}/revisions`,admin,{...entry,body:'New instructions',expected:1},201);
  await post(`procedures/${id}/revisions`,admin,{...entry,expected:1},409);
  await ack(another,1,409);
  assert.equal((await coverage()).filter(({acknowledgedAt})=>acknowledgedAt).length,0);
  await ack(another,2,201);
  return { cookie:member,verify:async () => {
    const [other] = (await coverage()).filter(({acknowledgedAt})=>acknowledgedAt);
    assert.equal(other.email,(await get('me',another)).email);
    assert.equal(other.revision,2);
    assert.equal((await get('procedures',member)).find((item)=>item.id===id).acknowledgedAt,null);
  },verifyDemo:async () => assert.equal((await get('procedures',member)).filter(({title})=>title==='Sample workspace opening').length,1) };
}
