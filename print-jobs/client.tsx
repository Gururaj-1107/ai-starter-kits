import { Workbench } from '../ops/workbench';
import React, { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, call, type User } from '../ops/client';
import '../ops/queue.css';

const labels = { queued: 'Queued', printing: 'Printing', ready: 'Ready for pickup', collected: 'Collected' };
type Job = { id: string; title: string; client: string; quantity: number; dueOn: string; instructions: string;
  status: keyof typeof labels; assignedTo: string | null };

function PrintQueue({ user }: { user: User }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const dispatcher = user.role === 'dispatcher';

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError('');
    setStatus('');
    try { setStatus(await action()); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setJobs(await call<Job[]>('jobs'));
    return '';
  }
  useEffect(() => { void run(refresh); }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    void run(async () => {
      await call('jobs', 'POST', { ...values, quantity: Number(values.quantity) });
      form.reset();
      await refresh();
      return 'Print ticket created.';
    });
  }

  function action(job: Job) {
    if (dispatcher && job.status === 'ready') return ['collect', 'Record pickup'];
    if (!dispatcher && job.status === 'queued') return ['claim', 'Claim job'];
    if (!dispatcher && job.status === 'printing' && job.assignedTo === user.id) return ['ready', 'Mark ready'];
    return null;
  }

  const counts = Object.keys(labels).map((key) => [labels[key as Job['status']], jobs.filter((job) => job.status === key).length] as const);
  return <>
    {error && <p role="alert">{error}</p>}
    <p className="queue-feedback" role="status">{busy ? 'Loading print jobs…' : status}</p>
    <div className="queue-layout">
      {dispatcher ? <form onSubmit={submit}><fieldset disabled={busy}>
        <legend>New print ticket</legend>
        <label>Job title <input name="title" maxLength={120} required /></label>
        <label>Client or team <input name="client" maxLength={120} required /></label>
        <label>Quantity <input type="number" name="quantity" min={1} max={100000} required /></label>
        <label>Due date <input type="date" name="dueOn" min="1900-01-01" max="9999-12-31" required /></label>
        <label>Print instructions <textarea name="instructions" maxLength={900} rows={3} /></label>
        <button>Create ticket</button>
      </fieldset></form> : <section><h2>Production status</h2><dl>{counts.map(([label, count]) => <React.Fragment key={label}>
        <dt>{label}</dt><dd>{count}</dd>
      </React.Fragment>)}</dl></section>}
      <section><h2>Print queue</h2><button disabled={busy} onClick={() => void run(refresh)}>Refresh queue</button>
        {!busy && jobs.length === 0 && <p>No print tickets yet.</p>}
        <ul className="queue-list">{jobs.map((job) => {
          const next = action(job);
          return <li key={job.id}>
            <div className="queue-item-heading"><h3 className="queue-text">{job.title}</h3><span className="queue-state">{labels[job.status]}</span></div>
            <p className="queue-text">{job.client} · {job.quantity.toLocaleString()} copies · Due <time dateTime={job.dueOn}>{job.dueOn}</time></p>
            {job.instructions && <p className="queue-text">{job.instructions}</p>}
            {next ? <button disabled={busy} onClick={() => void run(async () => {
              await call(`jobs/${job.id}/${next[0]}`, 'POST', {});
              await refresh();
              return 'Ticket updated.';
            })}>{next[1]}</button> : job.status === 'printing' && <p>{job.assignedTo === user.id ? 'Assigned to you' : 'Assigned to a print operator'}</p>}
          </li>;
        })}</ul>
      </section>
    </div>
  </>;
}

export default function AppScreen() {
  return <Workbench name="Print room" tone="#8a3461" layout="queue">
    <OpsShell title="Print Shop Job Tickets">
  {(user) => <PrintQueue key={`${user.id}:${user.role}`} user={user} />}
</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
