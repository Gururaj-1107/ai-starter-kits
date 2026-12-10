import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

const demoDate = '2026-01-12';

function dayOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function verifyPlantCare(origin, grant) {
  const coordinator = await register(origin, 'rounds-coordinator');
  const caretaker = await register(origin, 'rounds-caretaker');
  const get = (path, cookie, status = 200) => request(origin, path, { cookie, status });
  const post = (path, cookie, body, status = 201) => request(origin, path, { method: 'POST', cookie, body, status });
  const round = async (on, cookie = caretaker) => (await get(`rounds?on=${on}`, cookie)).data;
  await get('rounds', undefined, 401);
  await get('rounds', caretaker, 403);
  await grant('coordinator', (await get('me', coordinator)).data.id);
  await grant('caretaker', (await get('me', caretaker)).data.id);

  const start = dayOffset(-2);
  const today = dayOffset(0);
  const schedule = { plant: 'Rooftop rosemary', location: 'Roof garden', startsOn: start, intervalDays: 2,
    instructions: 'Check the soil and water lightly.' };
  await post('schedules', caretaker, schedule, 403);
  await post('schedules', coordinator, { ...schedule, intervalDays: 0 }, 400);
  await get('rounds?on=2026-02-30', caretaker, 400);
  const { data: { id } } = await post('schedules', coordinator, schedule);
  assert.equal((await round(dayOffset(-3))).schedules[0].due, false);
  assert.equal((await round(start)).schedules[0].due, true);
  assert.equal((await round(dayOffset(-1))).schedules[0].due, false);
  assert.equal((await round(today)).schedules[0].due, true);
  const path = `schedules/${id}/completions`;
  await post(path, caretaker, { on: dayOffset(-1), note: '' }, 422);
  await post(path, caretaker, { on: dayOffset(2), note: '' }, 422);

  const attempts = await Promise.all(['Watered lightly.', 'Soil was dry.'].map(async (note) => {
    const response = await fetch(`${origin}/api/${path}`, { method: 'POST', headers: {
      Origin: origin, Cookie: caretaker, 'Content-Type': 'application/json',
    }, body: JSON.stringify({ on: today, note }) });
    return { status: response.status, data: await response.json(), note };
  }));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
  const winner = attempts.find(({ status }) => status === 201);
  assert.equal(winner.data.note, winner.note);
  await post(path, coordinator, { on: today, note: 'Duplicate' }, 409);
  const recorded = (await round(today)).schedules[0];
  assert.equal(recorded.note, winner.note);
  assert.equal(recorded.completedAt, winner.data.completedAt);
  assert.equal((await round(dayOffset(2))).schedules[0].completedAt, null);
  return { cookie: caretaker, demoDate, verify: async () => assert.deepEqual((await round(today)).schedules[0], recorded),
    verifyDemo: async () => {
      const { schedules } = await round(demoDate);
      assert.equal(schedules.filter(({ plant }) => plant === 'Lemon basil').length, 1);
      const fern = schedules.filter(({ plant }) => plant === 'Boston fern');
      assert.equal(fern.length, 1);
      assert.match(fern[0].note, /emptied the drainage tray/);
    } };
}
