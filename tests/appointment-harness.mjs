import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyAppointments(origin, grant) {
  const staff = await register(origin, 'booking-staff');
  const a = await register(origin, 'booking-a');
  const b = await register(origin, 'booking-b');
  await request(origin, 'appointments', { status: 401 });
  const { data: profile } = await request(origin, 'me', { cookie: staff });
  await grant('staff', profile.id);
  const startsAt = new Date((Math.floor(Date.now() / 1800000) + 10) * 1800000).toISOString();
  const body = { service: 'Repair consultation', startsAt };
  await request(origin, 'appointments', { method: 'POST', body, cookie: a, status: 403 });
  const { data: slot } = await request(origin, 'appointments', { method: 'POST', body, cookie: staff, status: 201 });
  await request(origin, 'appointments', { method: 'POST', body, cookie: staff, status: 409 });
  const path = `appointments/${slot.id}/book`;
  const responses = await Promise.all([a, b].map((cookie) => fetch(`${origin}/api/${path}`, {
    method: 'POST', headers: { origin, cookie },
  })));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
  const [owner, outsider] = responses[0].status === 201 ? [a, b] : [b, a];
  await request(origin, path, { method: 'DELETE', cookie: outsider, status: 404 });
  async function checkOwner() {
    const schedule = async (cookie) => (await request(origin, 'appointments', { cookie })).data;
    assert.equal((await schedule(owner)).find(({ id }) => id === slot.id)?.status, 'mine');
    assert.ok(!(await schedule(outsider)).some(({ id }) => id === slot.id));
    assert.equal((await schedule(staff)).find(({ id }) => id === slot.id)?.status, 'booked');
  }
  await checkOwner();
  await request(origin, path, { method: 'DELETE', cookie: owner });
  await request(origin, path, { method: 'POST', cookie: owner, status: 201 });
  return { cookie: staff, verify: checkOwner, verifyDemo: async () => {
    const { data } = await request(origin, 'appointments', { cookie: staff });
    assert.equal(data.filter(({ service }) => service === 'Sample consultation').length, 1);
  } };
}
