import { Workbench } from '../ops/workbench';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell, type User } from '../ops/client';

type Incident = { id: string; title: string; severity: number; status: string; owner_id: string; created_at: string };
type Timeline = { id: string; kind: string; note: string; created_at: string };
type Metrics = { open: number; meanAcknowledgeSeconds: number | null; meanResolveSeconds: number | null };

function Incidents({ editable }: { editable: boolean }) {
  const [items, setItems] = useState<Incident[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [metrics, setMetrics] = useState<Metrics>();
  const [active, setActive] = useState('');
  const [events, setEvents] = useState<Timeline[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const incident = items.find(({ id }) => id === active);
  async function refresh(id = active) {
    const [list, summary, responders, timeline] = await Promise.all([
      call<Incident[]>('incidents'), call<Metrics>('metrics'), call<{ id: string; name: string }[]>('responders'),
      id ? call<Timeline[]>(`incidents/${id}/events`) : Promise.resolve([]),
    ]);
    setItems(list); setMetrics(summary); setPeople(responders); setEvents(timeline);
  }
  function run(task: () => Promise<void>) {
    setBusy(true); setError('');
    void task().catch((failure: Error) => setError(failure.message)).finally(() => setBusy(false));
  }
  useEffect(() => { run(() => refresh('')); }, []);
  return <>{error && <p role="alert">{error}</p>}
    <section className="metrics" aria-label="Incident metrics">
      <div>Open incidents<strong>{metrics?.open ?? '—'}</strong></div>
      <div>Mean time to acknowledge<strong>{metrics?.meanAcknowledgeSeconds ?? '—'} s</strong></div>
      <div>Mean time to resolve<strong>{metrics?.meanResolveSeconds ?? '—'} s</strong></div>
    </section>
    {editable && <section><h2>Open an incident</h2><form onSubmit={(event) => {
      event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
      run(async () => {
        const created = await call<Incident>('incidents', 'POST', { title: fields.get('title'), severity: Number(fields.get('severity')) });
        form.reset(); setActive(created.id); await refresh(created.id);
      });
    }}><label>Title <input name="title" maxLength={140} required /></label>
      <label>Severity <select name="severity" defaultValue="2">{[1,2,3,4].map((n) => <option key={n}>{n}</option>)}</select></label>
      <button disabled={busy}>Open incident</button></form></section>}
    <div className="ops-grid"><section><h2>Incidents</h2>
      {items.map((item) => <div key={item.id}><button aria-pressed={item.id === active} disabled={busy} onClick={() => {
        setActive(item.id); setEvents([]); run(() => refresh(item.id));
      }}>SEV {item.severity} · {item.title}</button> <span>{item.status}</span></div>)}
      {!items.length && <p>No incidents recorded.</p>}
    </section>{incident && <section><h2>{incident.title}</h2><p>{incident.status} · {people.find(({ id }) => id === incident.owner_id)?.name ?? 'Responder'}</p>
      {editable && incident.status !== 'resolved' && <>
        <form onSubmit={(event) => {
          event.preventDefault(); const form = event.currentTarget;
          const fields = new FormData(form);
          run(async () => { await call(`incidents/${incident.id}/transition`, 'POST', { status: incident.status === 'open' ? 'mitigating' : 'resolved', note: fields.get('note') }); form.reset(); await refresh(); });
        }}><label>Transition note <textarea name="note" required maxLength={1000} /></label><button disabled={busy}>{incident.status === 'open' ? 'Acknowledge' : 'Resolve'}</button></form>
        <form onSubmit={(event) => {
          event.preventDefault(); const userId = new FormData(event.currentTarget).get('owner');
          run(async () => { await call(`incidents/${incident.id}/owner`, 'PUT', { userId }); await refresh(); });
        }}><label>Assign responder <select key={incident.id} name="owner" defaultValue={incident.owner_id}>
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label><button disabled={busy}>Assign</button></form>
      </>}
      <h3>Timeline</h3><ol>{events.map((event) => <li key={event.id}><strong>{event.kind}</strong> · {event.note} · {new Date(event.created_at).toLocaleString()}</li>)}</ol>
    </section>}</div>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Response center" tone="#8f3729" layout="board">
    <OpsShell title="Incident Response">{(user: User) => <Incidents editable={user.role === 'responder'} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
