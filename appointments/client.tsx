import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Slot = { id: string; service: string; startsAt: string; status: 'available' | 'booked' | 'mine' };

function Schedule({ user }: { user: User }) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const staff = user.role === 'staff';
  const refresh = async () => setSlots(await call<Slot[]>('appointments'));
  useEffect(() => { void refresh().catch((cause: Error) => setError(cause.message)); }, []);
  async function act(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      setStatus(await action());
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void act(async () => {
      const startsAt = new Date(`${data.get('start')}Z`).toISOString();
      await call('appointments', 'POST', { service: data.get('service'), startsAt });
      form.reset();
      return 'Appointment published.';
    });
  }
  return <>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {staff && <section><h2>Publish availability</h2>
      <form onSubmit={publish}>
        <label>Service <input name="service" maxLength={100} required /></label>
        <label>Start time in UTC <input name="start" type="datetime-local" step={1800} required /></label>
        <button disabled={busy}>Publish 30-minute slot</button>
      </form>
    </section>}
    <section><h2>{staff ? 'Staff schedule' : 'Available slots and your bookings'}</h2>
      <button disabled={busy} onClick={() => void act(async () => 'Schedule refreshed.')}>Refresh schedule</button>
      {!slots.length && <p>No upcoming slots.</p>}
      {slots.map((slot) => <article key={slot.id}>
        <h3>{slot.service}</h3>
        <p><time dateTime={slot.startsAt}>{new Date(slot.startsAt).toLocaleString()}</time> · 30 minutes</p>
        {staff && <p>{slot.status === 'available' ? 'Available' : 'Booked'}</p>}
        {!staff && <button disabled={busy} onClick={() => void act(async () => {
          const cancel = slot.status === 'mine';
          await call(`appointments/${slot.id}/book`, cancel ? 'DELETE' : 'POST');
          return cancel ? 'Booking cancelled.' : 'Appointment booked.';
        })}>{slot.status === 'mine' ? 'Cancel my booking' : 'Book appointment'}</button>}
      </article>)}
    </section>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Booking desk" tone="#156075" layout="agenda">
    <OpsShell title="Service Appointment Booking">{(user) => <Schedule user={user} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
