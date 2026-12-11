import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { register, request } from './tracker-harness.mjs';

async function connect(origin, cookie) {
  const controller = new AbortController();
  const response = await fetch(`${origin}/api/chat/events`, {
    headers: { Cookie: cookie }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return {
    close: () => controller.abort(),
    async nextChange() {
      for (;;) {
        const boundary = buffer.indexOf('\n\n');
        if (boundary >= 0) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (event.includes('event: change\ndata: {}')) return true;
        } else {
          const chunk = await reader.read();
          if (chunk.done) return false;
          buffer += chunk.value;
        }
      }
    },
  };
}

export async function verifyChat(origin) {
  const get = async (path, cookie, status = 200) => (await request(origin, path, { cookie, status })).data;
  const post = async (path, cookie, body, status = 201) => (await request(origin, path, { method: 'POST', cookie, body, status })).data;
  await get('chat', undefined, 401);
  await get('chat/events', undefined, 401);
  const owner = await register(origin, 'relay-owner');
  const teammate = await register(origin, 'relay-teammate');
  const outsider = await register(origin, 'relay-outsider');
  const { self: alice } = await get('chat', owner);
  const { self: bob } = await get('chat', teammate);
  assert.equal((await get('me', owner)).role, 'member');

  const channelName = 'Design review';
  const channel = await post('chat/rooms', owner, { kind: 'channel', name: channelName, memberIds: [bob.id] });
  const path = `chat/rooms/${channel.id}`;
  await get(path, outsider, 404);
  await post(`${path}/messages`, outsider, { key: crypto.randomUUID(), body: 'Private channel' }, 404);
  await post(`${path}/typing`, outsider, {}, 404);
  assert.deepEqual((await get('chat', outsider)).rooms, []);
  const direct = await post('chat/rooms', owner, { kind: 'direct', memberIds: [bob.id] });
  assert.equal((await post('chat/rooms', teammate, { kind: 'direct', memberIds: [alice.id] }, 200)).id, direct.id);

  const listener = await connect(origin, teammate);
  const outsideListener = await connect(origin, outsider);
  let first;
  try {
    assert.ok(await listener.nextChange());
    assert.ok(await outsideListener.nextChange());
    await post(`${path}/typing`, owner, {}, 200);
    assert.ok(await listener.nextChange());
    assert.deepEqual((await get(path, teammate)).typing, [alice.name]);
    const payload = { key: crypto.randomUUID(), body: 'Ready for the design review.' };
    const attempts = await Promise.all([1, 2].map(() => fetch(`${origin}/api/${path}/messages`, {
      method: 'POST', headers: { Cookie: owner, Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })));
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 201]);
    const [saved, retried] = await Promise.all(attempts.map((response) => response.json()));
    assert.equal(retried.id, saved.id);
    first = saved;
    assert.ok(await listener.nextChange());
    assert.equal((await post(`${path}/messages`, owner, payload, 200)).id, first.id);
    await post(`${path}/messages`, owner, { ...payload, body: 'A changed retry.' }, 409);
    const { typing, messages } = await get(path, teammate);
    assert.deepEqual(typing, []);
    assert.deepEqual(messages.map(({ id }) => id), [first.id]);
    assert.equal((await get('chat', teammate)).rooms.find(({ id }) => id === channel.id).unread, 1);
    assert.equal(await Promise.race([outsideListener.nextChange(), setTimeout(160, 'private')]), 'private');
  } finally {
    listener.close();
    outsideListener.close();
  }

  await post(`chat/rooms/${direct.id}/messages`, teammate, { key: crypto.randomUUID(), body: 'Wrong room', replyToId: first.id }, 404);
  const reply = await post(`${path}/messages`, teammate, { key: crypto.randomUUID(), body: 'I’m in.', replyToId: first.id });
  await post(`${path}/read`, outsider, { messageId: reply.id }, 404);
  const latest = await post(`${path}/messages`, owner, { key: crypto.randomUUID(), body: 'See you there.' });
  await post(`${path}/read`, teammate, { messageId: latest.id }, 200);
  await post(`${path}/read`, teammate, { messageId: first.id }, 200);
  assert.equal((await get('chat', teammate)).rooms.find(({ id }) => id === channel.id).unread, 0);
  const snapshot = (await get(path, owner)).messages;
  assert.equal(snapshot.find(({ id }) => id === reply.id).replyTo.id, first.id);
  assert.deepEqual((await get(`${path}?before=${reply.id}`, owner)).messages.map(({ id }) => id), [first.id]);
  return {
    cookie: owner,
    peer: teammate,
    demo: channelName,
    demoAccountId: alice.id,
    async verify() {
      assert.deepEqual((await get(path, owner)).messages, snapshot);
      assert.equal((await get('chat', teammate)).rooms.find(({ id }) => id === channel.id).unread, 0);
    },
    async verifyDemo() {
      const seeded = (await get('chat', owner)).rooms.filter(({ name }) => name === 'Field notes');
      assert.equal(seeded.length, 1);
      assert.equal((await get(`chat/rooms/${seeded[0].id}`, owner)).messages.length, 2);
      assert.ok(!(await get('chat', teammate)).rooms.some(({ id }) => id === seeded[0].id));
    },
  };
}
