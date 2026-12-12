import assert from 'node:assert/strict';
import { request } from './tracker-harness.mjs';

export async function verifyDeliveryLocal(kind, origin, restart) {
  const get = async (route) => (await request(origin, route)).data;
  const send = async (route, body, status = 200, method = 'POST') => (await request(origin, route, { method, body, status })).data;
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
