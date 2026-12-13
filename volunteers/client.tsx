import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Shift = { id: string; title: string; location: string; startsAt: string; capacity: number; assigned: number; open: number; mySignup: boolean };

function ShiftBoard({ user }: { user: User }) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const coordinator = user.role === 'coordinator';

  async function refresh() { setShifts(await call<Shift[]>('volunteers')); }
  useEffect(() => { void refresh().catch((error: Error) => setError(error.message)); }, []);
  async function act(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try { await operation(); await refresh(); setMessage(success); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    void act(async () => {
      await call('volunteers', 'POST', { title: values.get('title'), location: values.get('location'),
        startsAt: new Date(String(values.get('startsAt'))).toISOString(), capacity: Number(values.get('capacity')) });
      form.reset();
    }, 'Shift published.');
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {coordinator && <section aria-labelledby="publish-heading"><h2 id="publish-heading">Publish a shift</h2><form onSubmit={publish}>
      <label>Title <input name="title" required maxLength={100} /></label>
      <label>Location <input name="location" required maxLength={100} /></label>
      <label>Local start time <input name="startsAt" type="datetime-local" required /></label>
      <label>Volunteers needed <input name="capacity" type="number" min={1} max={1000} required /></label>
      <button disabled={busy}>Publish shift</button>
    </form></section>}
    <section aria-labelledby="shifts-heading"><h2 id="shifts-heading">Shift coverage</h2>
      <button disabled={busy} onClick={() => void act(refresh, 'Coverage refreshed.')}>Refresh shifts</button>
      {shifts.length === 0 && <p>No shifts have been published.</p>}
      {shifts.map((shift) => <article key={shift.id}><h3>{shift.title}</h3>
        <p>{shift.location} · <time dateTime={shift.startsAt}>{new Date(shift.startsAt).toLocaleString()}</time></p>
        <p>{shift.assigned} of {shift.capacity} assigned · {shift.open ? `${shift.open} open` : 'Fully covered'}{shift.mySignup ? ' · I’m signed up' : ''}</p>
        {!coordinator && new Date(shift.startsAt) > new Date() && <button disabled={busy || (!shift.open && !shift.mySignup)}
          onClick={() => void act(() => call(`volunteers/${shift.id}/signup`, shift.mySignup ? 'DELETE' : 'POST'),
            shift.mySignup ? 'Signup cancelled.' : 'Signup confirmed.')}>{shift.mySignup ? 'Cancel signup' : 'Sign up for shift'}</button>}
      </article>)}
    </section>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Community shifts" tone="#226550" layout="agenda">
    <OpsShell title="Volunteer Scheduling">
  {(user) => <ShiftBoard key={user.id} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
