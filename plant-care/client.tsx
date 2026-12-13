import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, call, type User } from '../ops/client';
import './style.css';

type Care = { id: string; plant: string; location: string; instructions: string; startsOn: string; intervalDays: number;
  due: boolean; completedAt: string | null; note: string | null };
type Round = { on: string; today: string; schedules: Care[] };

const currentDay = () => new Date().toISOString().slice(0, 10);
const readRound = (date: string) => call<Round>(`rounds?on=${encodeURIComponent(date)}`);

function CareRounds({ user }: { user: User }) {
  const [date, setDate] = useState(currentDay);
  const [round, setRound] = useState<Round>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [refresh, setRefresh] = useState(0);
  const schedule = round?.on === date ? round.schedules : [];
  const due = schedule.filter((task) => task.due);
  const done = due.filter((task) => task.completedAt).length;

  useEffect(() => {
    if (!date) return;
    let active = true;
    setBusy(true);
    setError('');
    setStatus('');
    void readRound(date).then((result) => {
      if (active) setRound(result);
    }).catch((failure: Error) => {
      if (active) { setRound(undefined); setError(failure.message); }
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [date, refresh]);

  async function submit(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    setStatus('');
    try { setStatus(await action()); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  function createSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void submit(async () => {
      await call('schedules', 'POST', { ...values, intervalDays: Number(values.intervalDays) });
      form.reset();
      setRound(await readRound(date));
      return 'Care schedule added.';
    });
  }

  function complete(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const note = new FormData(event.currentTarget).get('note');
    void submit(async () => {
      const result = await call<{ note: string; completedAt: string }>(`schedules/${id}/completions`, 'POST', { on: date, note });
      setRound((previous) => previous && { ...previous, schedules: previous.schedules.map((task) => task.id === id ? { ...task, ...result } : task) });
      return 'Care recorded.';
    });
  }

  return <>
    <p className="care-intro">See which plants need care on a given date and record the round as you go.</p>
    {error && <p role="alert">{error}</p>}
    <p role="status" className="care-feedback">{busy ? 'Loading…' : status}</p>
    <div className="care-layout">
      <section aria-labelledby="round-heading">
        <h2 id="round-heading">Care round</h2>
        <div className="date-controls">
          <label>Round date <input type="date" value={date} min="1900-01-01" max="9999-12-31" disabled={busy}
            onChange={(event) => setDate(event.target.value)} /></label>
          <button type="button" disabled={busy} onClick={() => setDate(currentDay())}>Today</button>
          <button type="button" disabled={busy || !date} onClick={() => setRefresh((version) => version + 1)}>Refresh round</button>
        </div>
        {!date && <p>Choose a date to view a round.</p>}
        {round?.on === date && <>
          <p><strong>{done} of {due.length}</strong> scheduled care tasks complete{date > round.today ? ' · Upcoming round' : ''}</p>
          {due.length === 0 && <p>No care is scheduled on this date.</p>}
          <ul className="care-list">{due.map((task) => <li key={task.id}>
            <h3>{task.plant}</h3><p className="care-location">{task.location}</p>
            <p className="care-note">{task.instructions}</p>
            {task.completedAt ? <div className="care-completed"><strong>Complete</strong>{task.note && <p className="care-note">{task.note}</p>}</div>
              : date <= round.today && <form onSubmit={(event) => complete(event, task.id)}>
                <label>Care notes <textarea name="note" rows={2} maxLength={500} disabled={busy} /></label>
                <button disabled={busy}>Mark {task.plant} complete</button>
              </form>}
          </li>)}</ul>
        </>}
      </section>
      <aside aria-label="Care schedules">
        {user.role === 'coordinator' && <form onSubmit={createSchedule}><fieldset disabled={busy || !date}>
          <legend>New care schedule</legend>
          <label>Plant name <input name="plant" required maxLength={100} /></label>
          <label>Location <input name="location" required maxLength={100} /></label>
          <label>Care instructions <textarea name="instructions" required maxLength={500} rows={3} /></label>
          <label>First care date <input name="startsOn" type="date" min="1900-01-01" max="9999-12-31" defaultValue={currentDay()} required /></label>
          <label>Repeat every (days) <input name="intervalDays" type="number" min={1} max={365} defaultValue={1} required /></label>
          <button>Add schedule</button>
        </fieldset></form>}
        <section><h2>Schedules</h2>
          {round?.on === date && schedule.length === 0 && <p>No care schedules yet.</p>}
          <ul className="care-schedules">{schedule.map((task) => <li key={task.id}>
            <strong>{task.plant}</strong><span>{task.location} · Every {task.intervalDays} {task.intervalDays === 1 ? 'day' : 'days'}</span>
            <span>Starts <time dateTime={task.startsOn}>{task.startsOn}</time></span>
          </li>)}</ul>
        </section>
      </aside>
    </div>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Greenhouse" tone="#306239" layout="queue">
    <OpsShell title="Plant Care Rounds">
  {(user) => <CareRounds key={`${user.id}:${user.role}`} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
