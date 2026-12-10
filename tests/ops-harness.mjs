import assert from 'node:assert/strict';
import { register, request } from './tracker-harness.mjs';

export async function verifyOperations(kind, origin, grant, setKnownTimes) {
  if (kind === 'assignments') return verifyAssignmentReview(origin, grant);
  if (kind === 'events') return verifyEventRegistration(origin, grant);
  const admin = await register(origin, 'ops-admin');
  const member = await register(origin, 'ops-member');
  const profile = async (cookie) => (await request(origin, 'me', { cookie })).data;
  const endpoint = kind === 'inventory' ? 'inventory' : 'incidents';
  await request(origin, endpoint, { status: 401 });
  await request(origin, endpoint, { cookie: admin, status: 403 });
  await grant(kind === 'inventory' ? 'manager' : 'responder', (await profile(admin)).id);
  await grant(kind === 'inventory' ? 'operator' : 'observer', (await profile(member)).id);

  if (kind === 'inventory') {
    const post = (cookie, body, status = 201) => request(origin, 'movements', { method: 'POST', cookie, body, status });
    const base = { sku: 'KIT-01', from: null, to: 'MAIN', quantity: 10 };
    const receipt = { ...base, key: crypto.randomUUID() };
    const first = (await post(member, receipt)).data;
    assert.equal((await post(member, receipt, 200)).data.id, first.id);
    await post(member, { ...receipt, quantity: 5 }, 409);
    const move = { ...base, from: 'MAIN', to: 'FIELD', quantity: 4, key: crypto.randomUUID() };
    await post(member, move, 403);
    await post(admin, move);
    const attempts = await Promise.all(Array.from({ length: 2 }, async () => {
      const result = await fetch(`${origin}/api/movements`, { method: 'POST', headers: { Origin: origin, Cookie: member, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...base, from: 'MAIN', to: null, quantity: 5, key: crypto.randomUUID() }) });
      await result.text();
      return result.status;
    }));
    assert.deepEqual(attempts.sort(), [201, 409]);
    await post(admin, { ...move, quantity: 9, key: crypto.randomUUID() }, 409);
    const { data } = await request(origin, 'inventory', { cookie: admin });
    assert.deepEqual(data.stock, [{ sku: 'KIT-01', location: 'FIELD', quantity: 4 }, { sku: 'KIT-01', location: 'MAIN', quantity: 1 }]);
    assert.equal(data.history.length, 3);
    return { cookie: admin, verify: async () => assert.deepEqual((await request(origin, 'inventory', { cookie: admin })).data, data) };
  }

  const body = { severity: 2, title: 'Demo service outage' };
  await request(origin, 'incidents', { cookie: member, method: 'POST', body, status: 403 });
  const { data: incident } = await request(origin, 'incidents', { cookie: admin, method: 'POST', body, status: 201 });
  const route = `incidents/${incident.id}`;
  const update = (cookie, status, expected = 200) => request(origin, `${route}/transition`, {
    cookie, method: 'POST', body: { status, note: 'Responder update' }, status: expected,
  });
  await update(member, 'mitigating', 403);
  await update(admin, 'resolved', 409);
  const races = await Promise.all(Array.from({ length: 2 }, async () => {
    const response = await fetch(`${origin}/api/${route}/transition`, { method: 'POST', headers: { Origin: origin, Cookie: admin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'mitigating', note: 'Acknowledge outage' }) });
    await response.text(); return response.status;
  }));
  assert.deepEqual(races.sort(), [200, 409]);
  await update(admin, 'resolved');
  await setKnownTimes(incident.id);
  const { data: timeline } = await request(origin, `${route}/events`, { cookie: member });
  assert.deepEqual(timeline.map(({ kind }) => kind), ['resolved', 'mitigating', 'opened']);
  assert.deepEqual((await request(origin, 'metrics', { cookie: member })).data, {
    open: 0, meanAcknowledgeSeconds: 60, meanResolveSeconds: 180,
  });
  return { cookie: admin, incident: incident.title,
    verify: async () => assert.deepEqual((await request(origin, `${route}/events`, { cookie: member })).data, timeline) };
}

async function account(origin, grant, role) {
  const cookie = await register(origin, `${role}-${crypto.randomUUID()}`);
  const { data: profile } = await request(origin, 'me', { cookie });
  await grant(role, profile.id);
  return cookie;
}

async function verifyAssignmentReview(origin, grant) {
  const reviewer = await account(origin, grant, 'reviewer');
  const student = await account(origin, grant, 'student');
  const other = await account(origin, grant, 'student');
  const post = (path, cookie, body, status = 201) => request(origin, path, { method: 'POST', cookie, body, status });
  const assignment = { title: 'Review the sample dataset', instructions: 'Describe its quality and limits.' };
  await request(origin, 'assignments', { status: 401 });
  await post('assignments', student, assignment, 403);
  const { data: { id } } = await post('assignments', reviewer, assignment);
  const route = `assignments/${id}/submissions`;
  const answer = { response: 'The sample underrepresents small teams.' };
  const { data: submitted } = await post(route, student, answer);
  await post(route, student, answer, 409);
  assert.deepEqual((await request(origin, 'submissions', { cookie: other })).data, []);
  assert.equal((await request(origin, 'submissions', { cookie: reviewer })).data[0].response, answer.response);
  const review = `submissions/${submitted.id}/review`;
  const feedback = { feedback: 'Show the sample distribution alongside the limitation.' };
  await post(review, student, feedback, 403);
  await post(review, reviewer, feedback, 200);
  await post(review, reviewer, { feedback: 'A different decision.' }, 409);
  return { cookie: reviewer, demo: 'Evaluate a public dataset', verify: async () => {
    const { data: submissions } = await request(origin, 'submissions', { cookie: student });
    assert.deepEqual(submissions, [{ id: submitted.id, assignmentId: id, title: assignment.title,
      response: answer.response, feedback: feedback.feedback }]);
    assert.deepEqual((await request(origin, 'submissions', { cookie: other })).data, []);
  } };
}

async function verifyEventRegistration(origin, grant) {
  const organizer = await account(origin, grant, 'organizer');
  const attendees = [await account(origin, grant, 'attendee'), await account(origin, grant, 'attendee')];
  const event = { title: 'Capacity test workshop', capacity: 1, startsAt: new Date(Date.now() + 86_400_000).toISOString() };
  const publish = (cookie, status) => request(origin, 'events', { method: 'POST', cookie, body: event, status });
  await request(origin, 'events', { status: 401 });
  await publish(attendees[0], 403);
  const { data: { id } } = await publish(organizer, 201);
  const registration = `events/${id}/register`;
  const register = (cookie, status = 201) => request(origin, registration, { method: 'POST', cookie, status });
  await register(organizer, 403);
  const first = await Promise.all(attendees.slice(0, 2).map((cookie) => register(cookie)));
  assert.deepEqual(first.map(({ data }) => data.status).sort(), ['confirmed', 'waitlisted']);
  const confirmed = attendees[first.findIndex(({ data }) => data.status === 'confirmed')];
  const earlier = attendees[first.findIndex(({ data }) => data.status === 'waitlisted')];
  assert.equal((await register(earlier, 200)).data.status, 'waitlisted');
  const { data: profile } = await request(origin, 'me', { cookie: organizer });
  await grant('attendee', profile.id);
  assert.equal((await register(organizer)).data.status, 'waitlisted');
  await request(origin, registration, { method: 'DELETE', cookie: confirmed });
  return { cookie: organizer, demo: 'Community design workshop', verify: async () => {
    const eventFor = async (cookie) => (await request(origin, 'events', { cookie })).data.find((event) => event.id === id);
    const updated = await eventFor(earlier);
    assert.equal(updated.myStatus, 'confirmed');
    assert.equal(updated.confirmed, 1);
    assert.equal(updated.waiting, 1);
    assert.equal((await eventFor(organizer)).myStatus, 'waitlisted');
    assert.equal((await eventFor(confirmed)).myStatus, null);
  } };
}
