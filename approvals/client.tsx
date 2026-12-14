/// <reference types="vite/client" />
import { Workbench } from '../ops/workbench';
import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

type User = { id: string; email: string; reviewer: boolean };
type Approval = { id: string; title: string; details: string; status: 'pending' | 'approved' | 'rejected'; decidedAt: string | null };

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/${path}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? data.message ?? 'Request failed.');
  return data;
}

function post<T>(path: string, body: object = {}) {
  return api<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}

function ApprovalRequests() {
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<Approval[]>([]);
  const [queue, setQueue] = useState<Approval[]>([]);
  const [registering, setRegistering] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    const session = await api<null | { user: unknown }>('auth/get-session');
    if (!session?.user) {
      setUser(null);
      setRequests([]);
      setQueue([]);
      return;
    }
    const current = await api<User>('me');
    const [items, pending] = await Promise.all([
      api<Approval[]>('requests'), current.reviewer ? api<Approval[]>('reviews') : Promise.resolve([]),
    ]);
    setUser(current);
    setRequests(items);
    setQueue(pending);
  }

  function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    void action().catch((problem: Error) => setError(problem.message)).finally(() => setBusy(false));
  }

  useEffect(() => {
    void refresh().catch((problem: Error) => setError(problem.message)).finally(() => setReady(true));
  }, []);

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    perform(async () => {
      await post(`auth/${registering ? 'sign-up' : 'sign-in'}/email`, values);
      await refresh();
    });
  }

  function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    perform(async () => {
      const item = await post<Approval>('requests', values);
      setRequests((items) => [item, ...items]);
      form.reset();
      setNotice('Request submitted.');
    });
  }

  function decide(id: string, status: 'approved' | 'rejected') {
    perform(async () => {
      try {
        await post(`reviews/${id}`, { status });
      } finally {
        await refresh();
      }
      setNotice(`Request ${status}.`);
    });
  }

  return <main>
    <header><h1>Approval Requests</h1><p>Submit a request and track its decision.</p></header>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!ready && <p role="status">Loading account…</p>}
    {ready && !user && <section aria-label="Account access">
      <form onSubmit={authenticate}>
        <fieldset disabled={busy}>
          <legend>{registering ? 'Create an account' : 'Sign in'}</legend>
          {registering && <label>Name <input name="name" autoComplete="name" required /></label>}
          <label>Email <input name="email" type="email" autoComplete="email" required /></label>
          <label>Password <input name="password" type="password" minLength={8}
            autoComplete={registering ? 'new-password' : 'current-password'} required /></label>
          <button>{registering ? 'Create account' : 'Sign in'}</button>
          <button type="button" onClick={() => setRegistering(!registering)}>{registering ? 'Use an existing account' : 'Register'}</button>
        </fieldset>
      </form>
    </section>}
    {user && <>
      <section aria-label="Your account">
        <p>{user.email} · {user.reviewer ? 'Reviewer' : 'Requester'}</p>
        <details><summary>Account ID</summary><code>{user.id}</code><p>Share this ID with your operator if you need reviewer access.</p></details>
        <button disabled={busy} onClick={() => perform(refresh)}>Refresh account and requests</button>
        <button disabled={busy} onClick={() => perform(async () => { await post('auth/sign-out'); await refresh(); })}>Sign out</button>
      </section>
      <section aria-labelledby="new-request"><h2 id="new-request">New request</h2>
        <form onSubmit={submitRequest}>
          <label>Title <input name="title" maxLength={140} required disabled={busy} /></label>
          <label>Details <textarea name="details" rows={4} maxLength={2000} required disabled={busy} /></label>
          <button disabled={busy}>Submit request</button>
        </form>
      </section>
      <section aria-labelledby="my-requests"><h2 id="my-requests">My requests</h2>
        {!requests.length && <p>No requests submitted.</p>}
        {requests.map((item) => <article key={item.id}>
          <h3>{item.title}</h3><p className="details">{item.details}</p>
          <p>Status: <strong>{item.status}</strong>{item.decidedAt && <> · <time dateTime={item.decidedAt}>{new Date(item.decidedAt).toLocaleString()}</time></>}</p>
        </article>)}
      </section>
      {user.reviewer && <section aria-labelledby="review-queue"><h2 id="review-queue">Review queue</h2>
        {!queue.length && <p>No requests waiting for your review.</p>}
        {queue.map((item) => <article key={item.id}>
          <h3>{item.title}</h3><p className="details">{item.details}</p>
          <button disabled={busy} aria-label={`Approve ${item.title}`} onClick={() => decide(item.id, 'approved')}>Approve</button>
          <button disabled={busy} aria-label={`Reject ${item.title}`} onClick={() => decide(item.id, 'rejected')}>Reject</button>
        </article>)}
      </section>}
    </>}
  </main>;
}

export default function AppScreen() {
  return <Workbench name="Request center" tone="#185758" layout="queue">
    <ApprovalRequests />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
