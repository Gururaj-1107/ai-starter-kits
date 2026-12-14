import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog } from '../../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../../catalog/compose.mjs';
import { advance, challenges } from './challenges.ts';
import { standalone } from './standalone.mjs';
import { registerRoutes } from './router.mjs';

const read = name => readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
const catalog = createCatalog(JSON.parse(read('catalog/catalog.json')));

test('every demo has a reviewed preview and the downloaded apps have no demo runtime', () => {
  const sources = Object.fromEntries(sourcePaths(catalog).map(path => [path,read(path)]));
  assert.deepEqual(Object.keys(challenges).sort(),catalog.templates.map(t => t.id).sort());
  for (const {id,presentation,configurations} of catalog.templates) {
    assert.ok(presentation?.alt && existsSync(new URL('../public/' + presentation.screenshot,import.meta.url)), id);
    for (const config of configurations) {
      const files = composeProject(catalog,sources,config.id);
      for (const [path,text] of files) {
        assert.ok(!path.startsWith('site/'), path);
        if (/\.(?:m?js|tsx?|jsx|json)$/.test(path)) {
          assert.doesNotMatch(text,/virtual:demo-|\/play\/transport|@electric-sql\/pglite|["']sql\.js["']/,config.id + '/' + path);
        }
      }
    }
  }
});

test('progress requires the right action in order and stops at completion', () => {
  assert.equal(advance('grocery',0,'role manager'),0);
  assert.equal(advance('grocery',0,'POST checkout'),1);
  assert.equal(advance('grocery',1,'POST checkout'),1);
  assert.equal(advance('grocery',1,'role manager'),2);
  assert.equal(advance('grocery',2,'role manager'),2);
  assert.equal(advance('study-planner',0,'PATCH sessions/1',{completed:false}),0);
  assert.equal(advance('employees',1,'POST leave/1/decide',{decision:'declined'}),1);
  assert.equal(advance('pdf-chat',0,'citation'),0);
});

test('the adapter drops absent fields like a JSON request and rejects failed actions', async () => {
  const make = registerRoutes('sample', app => {
    app.post('/api/items/:id',(req,res) => res.json({ id:req.params.id, keys:Object.keys(req.body) }));
    app.post('/api/invalid',(_,res) => res.status(400).json({error:'Invalid entry'}));
  });
  const send = await make({});
  const reply = await send({path:'items/123',method:'POST',body:{name:'Field notes',job:undefined}});
  assert.deepEqual(reply.data,{id:'123',keys:['name']});
  await assert.rejects(send({path:'invalid',method:'POST'}),/Invalid entry/);
  await assert.rejects(send({path:'unregistered'}),/No GET route/);
});

test('demo roles share only the current session and cannot review their own requests', () => {
  const send = standalone('approvals');
  const requester = {id:'requester',role:'requester'};
  const reviewer = {id:'reviewer',role:'reviewer'};
  const decide = user => ({user,method:'POST',path:'reviews/1',body:{status:'approved'}});
  assert.throws(() => send(decide(requester)),/reviewer/);
  send(decide(reviewer));
  const list = {path:'requests',method:'GET',user:requester};
  assert.equal(send(list).data[0].status,'approved');
  assert.equal(standalone('approvals')(list).data[0].status,'pending');
});
