import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call } from '../local-workspace/client';

type Assignment = { id: number; title: string; dueOn: string };
type Session = { id: number; onDate: string; title: string; minutes: number; completed: number };
type Plan = { assignments: Assignment[]; sessions: Session[]; planned: number; completed: number };
const dateString = (date: Date) => date.toISOString().slice(0, 10);
function monday(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return dateString(date);
}

function App() {
  const [day, setDay] = useState(dateString(new Date()));
  const [plan, setPlan] = useState<Plan>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const week = monday(day);
  useEffect(() => {
    let active = true;
    void call<Plan>(`plan?week=${week}`).then((result) => { if (active) setPlan(result); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [week]);

  async function act(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      await call(path, method, body);
      setPlan(await call<Plan>(`plan?week=${week}`));
      return true;
    } catch (cause) { setError((cause as Error).message); return false; }
    finally { setBusy(false); }
  }
  async function add(event: FormEvent<HTMLFormElement>, isAssignment: boolean) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const saved = isAssignment
      ? await act('assignments', 'POST', { title: fields.get('title'), dueOn: fields.get('date') })
      : await act('sessions', 'POST', { assignmentId: Number(fields.get('assignment')), onDate: fields.get('date'),
        minutes: Number(fields.get('minutes')) });
    if (saved) form.reset();
  }
  return <main>
    <h1>Study Planner</h1>
    <p>Break assignments into study sessions and track the week’s workload.</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" disabled={busy} onClick={() => void act('demo', 'POST')}>Load sample plan</button>
    <section><h2>Assignments</h2>
      <form onSubmit={(event) => void add(event, true)}>
        <label>Assignment title <input name="title" maxLength={120} required /></label>
        <label>Due date <input name="date" type="date" required /></label>
        <button disabled={busy}>Add assignment</button>
      </form>
      <ul>{plan?.assignments.map(({ id, title, dueOn }) => <li key={id}>{title} · Due {dueOn}</li>)}</ul>
    </section>
    <section><h2>Study sessions</h2>
      <form onSubmit={(event) => void add(event, false)}>
        <label>Assignment <select name="assignment" required defaultValue="">
          <option value="" disabled>Choose an assignment</option>
          {plan?.assignments.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></label>
        <label>Session date <input name="date" type="date" required /></label>
        <label>Minutes <input name="minutes" type="number" min={5} max={480} required /></label>
        <button disabled={busy || !plan?.assignments.length}>Schedule session</button>
      </form>
      <label>Week containing <input type="date" value={day} disabled={busy}
        onChange={(event) => { if (event.target.value) setDay(event.target.value); }} /></label>
      <p role="status">Week of {week} · {plan?.planned ?? 0} min planned · {plan?.completed ?? 0} min completed</p>
      {plan?.sessions.map((session) => <article key={session.id}>
        <h3>{session.title}</h3><p>{session.onDate} · {session.minutes} min</p>
        <label><input type="checkbox" checked={Boolean(session.completed)} disabled={busy}
          onChange={(event) => void act(`sessions/${session.id}`, 'PATCH', { completed: event.target.checked })} /> Completed</label>
      </article>)}
    </section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
