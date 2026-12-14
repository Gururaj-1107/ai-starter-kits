import servers from 'virtual:demo-servers';
import { standalone } from './standalone.mjs';

async function open({ starter, profiles }) {
  if (['approvals','tracker','help-desk'].includes(starter)) return standalone(starter);
  const { default: register, setup } = await servers[starter]();
  const db = setup.postgres
    ? await (await import('./postgres.mjs')).postgres(setup, profiles)
    : await (await import('./sqlite.mjs')).sqlite(setup.schema);
  const request = await register(db);
  if (!setup.postgres) {
    if (starter === 'csv-review') {
      await request({ method:'PUT', path:'dataset', body:{ csv:'name,email\nTaylor,taylor@example.org\nJules,\nMina,mina@example.org' } });
    } else await request({ method:'POST', path:'demo' });
  }
  // Give the reviewer and responder something actionable without altering the exported fixtures.
  if (starter === 'resource-directory') {
    await request({ path:'resources', method:'POST', user:profiles.find(p => p.role === 'contributor'),
      body:{ title:'Community repair café', summary:'Free bicycle repair workshops on Saturdays.', url:'https://example.org/repair' } });
  }
  if (starter === 'incidents') {
    await request({ path:'incidents', method:'POST', user:profiles.find(p => p.role === 'responder'),
      body:{ title:'Delayed order confirmations', severity:2 } });
  }
  if (starter === 'events') {
    await db.query(`INSERT INTO events (title,starts_at,capacity) VALUES
      ('Printmaking open studio',now() + interval '18 days',12),
      ('Neighborhood photo walk',now() + interval '21 days',8)`);
    const path = 'events/b086b6c8-0a41-4dea-8087-06be7dad561f/register';
    for (const user of profiles.filter(p => p.role === 'attendee')) await request({ path, method:'POST', user });
  }
  return request;
}

let dispatch;
let mailbox = Promise.resolve();
self.onmessage = ({ data }) => {
  mailbox = mailbox.then(async () => {
    try {
      if (data.starter) {
        dispatch = await open(data);
        self.postMessage({ seq:data.seq, result:{} });
      } else self.postMessage({ seq:data.seq, result:await dispatch(data) });
    } catch (error) {
      const reason = error.name === 'ZodError' ? 'Please check the required fields.'
        : error.code === '23505' ? 'An entry with that identifier already exists.' : error.message;
      self.postMessage({ seq:data.seq, error:reason });
    }
  });
};
