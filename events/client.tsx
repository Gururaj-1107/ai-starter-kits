import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Event = { id: string; title: string; startsAt: string; capacity: number; confirmed: number;
  waiting: number; myStatus: 'confirmed' | 'waitlisted' | null };

function EventBoard({ user }: { user: User }) {
  const [events, setEvents] = useState<Event[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const organizer = user.role === 'organizer';

  async function refresh() { setEvents(await call<Event[]>('events')); }
  useEffect(() => { void refresh().catch((error: Error) => setError(error.message)); }, []);

  async function act(operation: () => Promise<string>) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await operation();
      await refresh();
      setMessage(result);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void act(async () => {
      await call('events', 'POST', { title: fields.get('title'), startsAt: new Date(String(fields.get('startsAt'))).toISOString(),
        capacity: Number(fields.get('capacity')) });
      form.reset();
      return 'Event published.';
    });
  }

  return <>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {organizer && <section aria-labelledby="publish-heading"><h2 id="publish-heading">Publish an event</h2>
      <form onSubmit={publish}>
        <label>Title <input name="title" required maxLength={100} /></label>
        <label>Local start time <input name="startsAt" type="datetime-local" required /></label>
        <label>Capacity <input name="capacity" type="number" min={1} max={1000} required /></label>
        <button disabled={busy}>Publish event</button>
      </form>
    </section>}
    <section aria-labelledby="events-heading"><h2 id="events-heading">Events</h2>
      <button disabled={busy} onClick={() => void act(async () => 'Events refreshed.')}>Refresh events</button>
      {events.length === 0 && <p>No events have been published.</p>}
      {events.map((event) => <article key={event.id}><h3>{event.title}</h3>
        <p><time dateTime={event.startsAt}>{new Date(event.startsAt).toLocaleString()}</time></p>
        <p>{event.confirmed} of {event.capacity} places confirmed · {event.waiting} waiting</p>
        {!organizer && event.myStatus && <p>My registration: {event.myStatus}</p>}
        {!organizer && new Date(event.startsAt) > new Date() &&
          <button disabled={busy} onClick={() => void act(async () => {
            const { status } = await call<{ status: Event['myStatus'] }>(`events/${event.id}/register`, event.myStatus ? 'DELETE' : 'POST');
            return status === 'confirmed' ? 'Place confirmed.' : status === 'waitlisted' ? 'Added to the waitlist.' : 'Registration cancelled.';
          })}>{event.myStatus ? 'Cancel registration' : 'Register for event'}</button>}
      </article>)}
    </section>
  </>;
}

createRoot(document.getElementById('root')!).render(<OpsShell title="Event Registration">
  {(user) => <EventBoard key={user.id} user={user} />}
</OpsShell>);
