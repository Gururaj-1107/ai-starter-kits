// Run after site:build. The optional capture directory receives only synthetic starter screens.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { challenges } from './challenges.ts';
import { roles } from '../../ops/roles.mjs';

const { templates } = JSON.parse(readFileSync('catalog/catalog.json','utf8'));
assert.deepEqual(Object.keys(challenges).sort(),templates.map(t => t.id).sort());
const capture = process.env.STARTER_SCREEN_DIR;
if (capture) mkdirSync(capture,{recursive:true});
const server = process.env.PREVIEW_ORIGIN ? null : await preview({ configFile:'site/vite.config.mjs', preview:{host:'127.0.0.1',port:0} });
const base = process.env.PREVIEW_ORIGIN || server.resolvedUrls.local[0];
const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROMIUM_CHANNEL || undefined});
const button = (page,name) => page.getByRole('button',{ name,exact:true });
// Drive the same forms a visitor uses, including role changes and rejected attempts.
const actions = {
  approvals: ['Approve Book a workshop room'],
  'supplier-quotes': ['Record quote', { supplier:'Lake Mills', amount:'45', leadDays:'7' }],
  inventory: ['Record movement', { sku:1, to:1, quantity:'3' }],
  'print-jobs': ['Create ticket', { title:'A5 flyers', client:'Club', quantity:'10', dueOn:'2032-04-12' }],
  'translation-review': ['Submit translation', { title:'Welcome', source:'Hello', draft:'Hallo' }],
  'plant-care': ['Mark Lemon basil complete', { note:'Watered' }],
  incidents: ['Acknowledge', { note:'Team is investigating' }],
  assignments: ['Submit response', { response:'My response for the group discussion.' }],
  lending: ['Check out CAM-001', { borrowerEmail:'borrower@example.test', dueAt:'2032-04-12T18:00' }],
  volunteers: ['Sign up for shift'],
  'csv-review': ['Save row', { cell:'Taylor Baker' }],
  appointments: ['Book appointment'],
  'reading-library': ['Save reading progress', { stage:1, notes:'Read introduction' }],
  'budget-ledger': ['Record transaction', { label:'Stationery', category:'Office', amount:'5.00' }],
  'grant-tracker': ['Update application', { status:1 }],
  'classroom-quiz': ['Submit attempt'],
  'publishing-desk': ['Create draft', { title:'Our library', slug:'our-library', body:'A history of the library.' }],
  'accessibility-remediation': ['Verify and close', { notes:'Checked keyboard focus and contrast' }],
  'field-inspection': ['Start inspection', { site:'Head office', checklist:1 }],
  'dataset-labeling': ['Save label', { label:'positive' }],
  'conference-review': ['Submit proposal', { title:'Web components', abstract:'Building an accessible web component library.' }],
  'procedure-acknowledgment': ['Acknowledge this revision'],
  'recipe-scaling': ['Save recipe', { title:'Oatmeal', servings:'2', ingredients:'1.5 | cups | oats' }],
  'public-changelog': ['Publish release'],
  'resource-directory': ['Approve listing'],
  'training-matrix': ['Assign volunteer', { volunteer:'volunteer' }],
  'hackathon-team': ['Add milestone', { title:'Present the prototype' }],
  'incident-status': ['Record outage', { note:'Investigating response times.' }],
  'equipment-lending': ['Reserve'],
  'feedback-roadmap': ['Vote'],
  'subscription-planner': ['Mark cancelled'],
  'experiment-tracker': ['Record run', { parameters:'{"seed":1}', value:'2', notes:'First run' }],
  'hackathon-judging': ['Submit project', { title:'Greenhouse', summary:'Schedule garden maintenance.' }],
  'service-sla': ['Open request', { subject:'Repair the monitor' }],
  practice: ['solved'],
  construction: ['Record cost', { supplier:'Builder supply', material:'Tiles', cents:'500' }],
  recruitment: ['Open job', { title:'Senior engineer' }],
  restaurant: ['Send to kitchen', { seat:'1' }],
  placement: ['Save profile', { name:'Ravi', gpa:'8' }],
  freelance: ['Create project', { title:'Spring campaign', client:'client' }],
  warehouse: ['Receive stock', { sku:'KIT', location:'B', units:'5' }],
  submission: ['Register team', { challenge:1, name:'Team Blue' }],
  matching: ["Post opening", {"title": "Design jam", "skill": "CSS", "slot": "Saturday"}],
  lostfound: ["List found item", {"title": "Headphones", "place": "Quad"}],
  sharedcost: ["Split renewal", {"title": "Film group", "cents": "101", "period": "2030-03-01", "accounts": "member,friend"}],
  joblog: ["Track application", {"company": "Lake", "title": "Engineer", "followup": "2032-02-12"}],
  examprep: ["Plan topic", {"title": "Mechanics", "exam": "2035-01-03"}],
  mentordesk: ["Offer session", {"title": "Demo feedback", "slot": "2035-06-02T10:00"}],
  campusrepair: ["Report fault", {"title": "Projector", "asset": "RM-12"}],
  studygroup: ["Create group", {"title": "Algebra"}],
  proposals: ["Send proposal", {"title": "Design system", "client": "client", "scope": "Accessible buttons"}],
  pledges: ["Pledge items", {"title": "Books", "quantity": "4"}],
  apartment: ['Register unit', { account:'resident', title:'F12' }],
  fleet: ['Assign vehicle', { title:'CD-58', driver:'driver' }],
  research: ['Assign study', { title:'City ecology', contributor:'contributor' }],
  assets: ['Register asset', { title:'Cover art', collection:'Launch', tags:'summer' }],
  career: ['Add application', { company:'Studio', title:'Engineer', followup:'2032-04-12' }],
  roadmap: ['Mark mastered'],
};

const switchTo = {
  approvals:'reviewer', incidents:'responder', lending:'custodian', 'classroom-quiz':'learner',
  'resource-directory':'moderator', 'training-matrix':'coordinator', restaurant:'server', submission:'participant',
};

async function completeAction(page, id) {
  const main = page.locator('.workbench');
  const click = name => button(main,name).first().click();
  if (switchTo[id]) await page.locator('.play-controls select').selectOption(switchTo[id]);
  if (id === 'supplier-quotes') {
    await main.locator('[name=title]').fill('New workshop');
    await main.locator('[name=description]').fill('New chairs');
    await click('Create request');
  }
  if (id === 'incidents') await main.getByRole('button',{name:/Delayed order confirmations/}).click();
  if (id === 'csv-review') await click('Edit row 1');
  if (id === 'classroom-quiz') await main.getByRole('radio').first().check();
  if (id === 'grant-tracker') await main.locator('[name=ready]').first().check();
  if (id === 'assets') await main.getByLabel('Source file').setInputFiles({
    name:'sample.txt', mimeType:'text/plain', buffer:Buffer.from('Asset metadata example'),
  });
  if (id === 'restaurant') await main.getByPlaceholder('Quantity').first().fill('2');
  const [name,fields] = actions[id];
  for (const [key,value] of Object.entries(fields || {})) {
    // A role switch can render a temporary input until the related records load.
    const selector = (typeof value === 'number' ? 'select' : '') + '[name="'+key+'"]';
    const field = main.locator(selector).first();
    if (typeof value === 'number') await field.selectOption({ index:value });
    else await field.fill(value);
  }
  await click(name);
}

const lessons = {
  grocery: ['Sale completed'],
  retail: ['Order packed', 'Order placed'],
  employees: ['Leave approved', 'Leave requested'],
  events: ['Registration cancelled']
};

async function checkInspector(page,id) {
  const panel = page.getByRole('complementary',{name:'Behind the Click'});
  await page.locator('.bc-launch').press('Enter');
  const history = panel.getByLabel('Recent actions');
  await history.waitFor();
  const issues = await page.evaluate(async () => (await window.axe.run('.bc-panel')).violations.map(v => v.id));
  assert.deepEqual(issues,[],id+' inspector accessibility');
  assert.deepEqual((await history.locator('option').allTextContents()).map(label => label.split(' · ')[1]),lessons[id]);
  if (id === 'events') await panel.getByText(/attendee-3 as confirmed/).waitFor();
  assert.doesNotMatch(await panel.innerText(),/Demo pickup desk|Coverage confirmed/);
  for (let index=0; index<lessons[id].length; index++) {
    await history.selectOption(String(index));
    await button(panel,'Overview').click();
    assert.equal(await panel.getByRole('listitem').count(),3);
    for (const layer of ['Frontend','Backend','Database']) {
      await button(panel,layer).click();
      const code = panel.locator('pre');
      await code.waitFor();
      assert.ok((await code.innerText()).length > 30);
      if (layer === 'Backend') assert.match(await code.innerText(),/app\.(post|delete)\('/);
    }
  }
  for (const width of [1440,1280,768,390,320]) {
    await page.setViewportSize({width,height:850});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),id+' inspector overflow '+width);
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth),id+' panel overflow '+width);
  }
  await page.setViewportSize({width:1280,height:900});
  await button(panel,'Overview').press('Escape');
  await page.locator('.bc-launch').waitFor();
}

const challenge = async (page, id) => {
  const inspect = button(page,'Behind the Click');
  if (lessons[id]) {
    await inspect.press('Enter');
    await button(page,'Back to the demo →').click();
  } else assert.equal(await inspect.count(),0);
  await button(page,'Try challenge').press('Enter');
  const progress = page.locator('.play-progress');
  await progress.getByText(/0\//).waitFor();
  if (['exchange','rescue','dispatch','maintainer','shiftboard'].includes(id)) {
    const first=page.locator('.field-board article').first();
    await first.locator('input[name=name]').fill('River');
    await first.locator('form button').click();
    await first.locator('p button').click();
  } else if (id === 'events') {
    await button(page,'Cancel registration').click();
    await progress.getByText(/1\/2/).waitFor();
    await page.getByLabel('View as').selectOption('attendee-3');
    await page.getByText('My registration: confirmed').waitFor();
  } else if (id === 'study-planner') {
    await page.getByRole('checkbox',{checked:false}).first().click();
    await page.getByText(/70 of 70 minutes complete/).waitFor();
  } else if (id === 'grocery') {
    await button(page,'Add Wholegrain Bread to cart').click();
    await page.getByRole('button',{name:/^Cart,/}).click();
    await button(page,'Complete sale').click();
    await progress.getByText(/1\/2/).waitFor({state:'attached'});
    await button(page,'Close cart').click();
    await button(page,'Manager').click();
  } else if (id === 'pdf-chat') {
    await page.getByRole('button',{name:/How much is the travel grant/}).click();
    await progress.getByText(/1\/2/).waitFor();
    await button(page,'Page 2 ↗').first().click();
  } else if (id === 'tracker') {
    await page.getByRole('checkbox',{checked:false}).first().click();
  } else if (id === 'help-desk') {
    await page.getByRole('searchbox').fill('password');
    await button(page,'Search').click();
  } else if (id === 'retail') {
    await page.getByRole('navigation',{name:'Shop navigation'}).getByRole('button',{name:'Collection'}).click();
    await button(page,'View Canvas Market Tote').first().click();
    await page.getByRole('button',{name:/Add to bag/}).click();
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:/Shopping bag, 1 item/}).click();
    await page.getByLabel('Delivery details').fill('Demo pickup desk');
    await button(page,'Place order').click();
    await progress.getByText(/1\/2/).waitFor();
    await button(page,'Merchant').click();
    await button(page.locator('article').filter({hasText:'Demo pickup desk'}),'Mark packed').click();
  } else if (id === 'employees') {
    await button(page,'Leave desk').click();
    for (const label of ['First day','Last day']) await page.getByLabel(label).fill('2030-01-05');
    await button(page,'Submit leave request').click();
    await page.getByText(/needs at least one weekday/).waitFor();
    assert.match(await page.locator('.bc-launch').innerText(),/· 0$/);
    const date = new Date();
    date.setUTCDate(date.getUTCDate()+28);
    while ([0,6].includes(date.getUTCDay())) date.setUTCDate(date.getUTCDate()+1);
    for (const label of ['First day','Last day']) await page.getByLabel(label).fill(date.toISOString().slice(0,10));
    await button(page,'Submit leave request').click();
    await progress.getByText(/1\/2/).waitFor();
    await button(page,'Manager').click();
    await button(page,'Leave desk').click();
    const leave = page.locator('article').filter({hasText:date.toISOString().slice(0,10)});
    await leave.getByLabel('Decision note').fill('Coverage confirmed');
    await button(leave,'Record decision').click();
  } else if (id === 'chat') {
    await button(page,'Reply').first().click();
    await page.getByRole('textbox',{name:'Message',exact:true}).fill('I will be there.');
    await button(page,'Send message').click();
  } else if (id === 'resume-analyzer') {
    await button(page,'Analyze resume →').click();
    await button(page,'Save review').click();
  } else if (id === 'personal-assistant') {
    await page.getByLabel('Quick capture').fill('Call Sam tomorrow at 3pm');
    await button(page,'Review ↗').click();
    await button(page,'Save item').click();
  } else await completeAction(page,id);
  await progress.getByText(/Challenge complete/).waitFor();
  if (lessons[id]) await checkInspector(page,id);
  await button(page,'Retry challenge').click();
  if (lessons[id]) {
    await page.locator('.bc-launch').click();
    await page.getByText('Try this in the demo',{exact:true}).waitFor();
    await button(page,'Close inspector').click();
    assert.ok(await inspect.evaluate(el => el === document.activeElement));
  }
  await progress.getByText(/0\//).waitFor();
  if (id === 'events') await page.getByText(/2 of 2 places confirmed · 1 waiting/).waitFor();
  if (id === 'study-planner') await page.getByText(/40 of 70 minutes complete/).waitFor();
  if (id === 'grocery') await page.getByRole('button',{name:'Cart, 0 items'}).waitFor();
  if (id === 'pdf-chat') await page.getByRole('button',{name:/How much is the travel grant/}).waitFor();
  await button(page,'Explore freely').click();
};

async function checkEntryPoints() {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(15000);
  try {
    const id = 'events';
    const t = templates.find(t => t.id === id);
    const guide = page.locator('.play-guide');
    await page.goto(base + 'catalog/');
    await page.locator('.catalog-gallery-search input').fill(t.name);
    const card = page.locator('.catalog-entry').filter({hasText:t.name}).first();
    await card.getByRole('link',{name:'Details for ' + t.name}).click();
    const demo = page.getByRole('region',{name:t.name,exact:true}).getByRole('link',{name:'Try live demo'});
    assert.equal(await demo.getAttribute('href'),new URL('demo/?starter=events',base).href);
    await demo.press('Enter');
    await guide.waitFor();
    assert.equal(await guide.locator('code').innerText(), t.defaultConfiguration);
    assert.equal(await page.locator('.play-progress').innerText(), '');
    await button(page,'Behind the Click').press('Enter');
    await button(page,'Back to the demo →').click();
    const workshop = page.locator('article').filter({hasText:'Community design workshop'});
    await button(workshop,'Cancel registration').click();
    await button(workshop,'Register for event').click();
    await workshop.getByText(/My registration: waitlisted/).waitFor();
    await page.locator('.bc-launch').click();
    const panel = page.locator('.bc-panel');
    await panel.getByText(/joined the waitlist/).waitFor();
    await button(panel,'Database').click();
    const source = panel.locator('pre');
    assert.match(await source.innerText(),/INSERT INTO registrations/);
    await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{
      configurable:true, value:{ writeText:async text => { window.testCopy = text; } }
    }));
    await button(panel,'Copy code').click();
    await panel.getByText('Copied',{exact:true}).waitFor();
    assert.equal(await page.evaluate(() => window.testCopy),await source.textContent());
    await button(panel,'Minimize inspector').click();
    await button(page,'Reset sample data').click();
    await page.locator('.bc-launch').click();
    await panel.getByText('Try this in the demo',{exact:true}).waitFor();
    await button(panel,'Close inspector').click();
    await button(page,'Try challenge').click();
    assert.equal(new URL(page.url()).searchParams.get('challenge'),'1');
    await page.reload();
    await button(page,'Explore freely').waitFor();
    await page.getByRole('link',{name:'Use this starter'}).click();
    await page.locator('#configure-heading').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('configuration'),t.defaultConfiguration);
    await page.getByRole('link',{name:'Try the ' + t.name + ' demo'}).click();
    await guide.waitFor();
    await page.getByRole('link',{name:'Starter Kits catalog'}).click();
    await page.locator('.catalog-gallery-search input').waitFor();
    assert.equal(await page.locator('html[data-workspace-demo]').count(),0);
    assert.equal(page.context().pages().length,1);
    await page.goto(base + 'demo/?starter=unknown-template');
    await page.getByRole('heading',{name:'Demo unavailable'}).waitFor();
    assert.equal(await page.locator('.live-demo').count(),0);
  } finally { await page.close(); }
}

const only = process.argv.slice(2);
const queue = templates.filter(t => !only.length || only.includes(t.id));
const failures = [];
async function exercise() {
  while (queue.length) {
    const { id,defaultConfiguration } = queue.shift();
    const errors = [];
    const page = await browser.newPage({viewport:{width:1280,height:1000}, reducedMotion:'reduce'});
    page.setDefaultTimeout(20000);
    page.on('pageerror',e => errors.push(e.message));
    page.on('request',req => {
      if (/\/api\//.test(req.url()) || req.method() !== 'GET') errors.push(req.method() + ' ' + req.url());
    });
    try {
      if (lessons[id]) await page.addInitScript({path:'site/node_modules/axe-core/axe.min.js'});
      await page.goto(base + 'demo/?starter=' + id);
      assert.equal(await page.locator('.play-guide code').innerText(),defaultConfiguration);
      const root = page.locator('.live-demo');
      const title = root.locator('h1,.relay-composer-row,.play-error').first();
      await title.waitFor({state:'visible'});
      await page.waitForTimeout(350);
      const check = async () => {
        const warnings = await root.locator('[role=alert]:visible').allInnerTexts();
        assert.deepEqual(warnings.filter(Boolean),[]);
        assert.deepEqual(errors,[]);
      };
      await check();
      assert.equal(await root.locator('iframe').count(),0);
      assert.equal(await button(page,'Reset sample data').count(),1);
      const workbench = root.locator('.workbench');
      if (capture && await workbench.count()) {
        const {x,y,width,height} = await workbench.boundingBox();
        await page.screenshot({path:join(capture,id+'.png'),animations:'disabled',clip:{x,y,width,height:Math.min(800,height)}});
      }
      for (const width of [1440,1024,768,390,320]) {
        await page.setViewportSize({width,height:850});
        const actual = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(actual <= width, 'Overflow at '+width+' px ('+actual+' px)');
      }
      await page.setViewportSize({width:1280,height:900});
      await challenge(page,id);
      if (await workbench.count()) {
        const chooser = root.locator('.play-controls select');
        const list = id === 'approvals' ? ['requester','reviewer'] : roles[id] || [];
        for (const role of list) {
          await chooser.selectOption(role);
          await page.waitForTimeout(300);
          await check();
        }
        await button(page,'Compact').press('Space');
        assert.equal(await workbench.getAttribute('data-compact'),'true');
      }
      await check();
      assert.equal(page.context().pages().length,1);
      console.log(id,'passed');
    } catch (e) {
      failures.push(id);
      const alerts = await page.locator('[role=alert]:visible').allInnerTexts();
      console.error(id,e.message.slice(0,240),errors.slice(0,2),alerts);
    } finally { await page.close(); }
  }
}
try {
  assert.ok(queue.length,'No matching starter IDs');
  if (!only.length || only.includes('events')) await checkEntryPoints();
  await Promise.all([exercise(),exercise()]);
  assert.deepEqual(failures,[]);
} finally {
  await browser.close();
  await server?.close();
}
