import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog } from '../../catalog/engine.mjs';
import { composeProject, sourcePaths } from '../../catalog/compose.mjs';
import { advance, challenges } from './challenges.ts';
import { excerpt, observe, remember, workflows } from './workflows.ts';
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

test('all inspector excerpts and routes match the files shipped by the default preset', () => {
  const packs = new Map();
  for (const workflow of Object.values(workflows)) {
    const { starter, route } = workflow;
    if (!packs.has(starter)) {
      const source = Object.fromEntries(sourcePaths(catalog,starter,false).map(path => [path,read(path)]));
      const config = catalog.templates.find(t => t.id === starter).defaultConfiguration;
      packs.set(starter, {source, files:Object.fromEntries(composeProject(catalog,source,config))});
    }
    const {source, files} = packs.get(starter);
    for (const part of ['frontend','backend','database']) {
      const ref = workflow[part].source;
      assert.deepEqual(excerpt(files,ref), excerpt(source,ref));
    }
    const [method,path] = route.split(' ');
    assert.ok(excerpt(files,workflow.backend.source).code.includes(`app.${method.toLowerCase()}('${path}'`),route);
  }
  assert.throws(() => excerpt({},workflows.order.frontend.source), /Invalid inspector excerpt/);
});

test('inspector remembers ten successful actions without payloads or identifiers', () => {
  const privateBody = {decision:'approved',note:'private-note'};
  const entry = observe('employees','POST leave/private-id/decide',privateBody,{email:'private-email'});
  assert.equal(entry.action,'approval');
  assert.equal(remember(null,entry),null);
  assert.equal(observe('employees','POST leave/1/decide',{decision:'declined'}),undefined);
  assert.equal(observe('retail','POST orders/1/transition',{status:'cancelled'}),undefined);
  assert.equal(observe('events','GET events'),undefined);
  const first = observe('employees','POST leave',privateBody);
  let history = [first];
  for (let n=0; n<10; n++) history = remember(history,entry);
  assert.equal(history.length,10);
  assert.ok(!history.includes(first));
  assert.doesNotMatch(JSON.stringify(history),/private/);
  assert.equal(remember(history,'promoted'),history);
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
