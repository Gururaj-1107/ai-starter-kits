/// <reference types="vite/client" />
import { Workbench } from '../ops/workbench';
import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';

type Task = { id: string; title: string; completed: boolean };
type Session = { user: { email: string } } | null;

async function api<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? data.error ?? 'Request failed.');
  return data as T;
}

function Tracker() {
  const [mode, setMode] = useState<'local' | 'authenticated'>();
  const [session, setSession] = useState<Session>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState<string>();
  const [registering, setRegistering] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [filter, setFilter] = useState<'all' | 'open' | 'completed'>('all');
  const visible = tasks.filter((task) => filter === 'all' || task.completed === (filter === 'completed'));

  async function loadTasks() {
    setTasks(await api<Task[]>('tasks'));
  }

  async function perform(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void perform(async () => {
      const health = await api<{ mode: 'local' | 'authenticated' }>('health');
      setMode(health.mode);
      const account = health.mode === 'authenticated' ? await api<Session>('auth/get-session') : null;
      setSession(account);
      if (health.mode === 'local' || account) await loadTasks();
    });
  }, []);

  function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform(async () => {
      await api(`auth/${registering ? 'sign-up' : 'sign-in'}/email`, 'POST', Object.fromEntries(form));
      setSession(await api<Session>('auth/get-session'));
      await loadTasks();
    });
  }

  return <main>
    <h1>Task Tracker</h1>
    {error && <p role="alert">{error}</p>}
    {busy && !mode && <p role="status">Loading…</p>}
    {mode === 'authenticated' && !session && <form onSubmit={submitAuth}>
      <fieldset disabled={busy}>
        <legend>{registering ? 'Create an account' : 'Sign in'}</legend>
        {registering && <label>Name <input name="name" required /></label>}
        <label>Email <input name="email" type="email" autoComplete="email" required /></label>
        <label>Password <input name="password" type="password" minLength={8}
          autoComplete={registering ? 'new-password' : 'current-password'} required /></label>
        <button>{registering ? 'Create account' : 'Sign in'}</button>
        <button type="button" onClick={() => setRegistering(!registering)}>
          {registering ? 'Use existing account' : 'Register'}
        </button>
      </fieldset>
    </form>}
    {session && <p>{session.user.email} <button disabled={busy} onClick={() => void perform(async () => {
      await api('auth/sign-out', 'POST', {});
      setSession(null);
      setTasks([]);
      setEditing(undefined);
      setTitle('');
    })}>Sign out</button></p>}
    {(mode === 'local' || session) && <>
      <form onSubmit={(event) => {
        event.preventDefault();
        void perform(async () => {
          await api(editing ? `tasks/${editing}` : 'tasks', editing ? 'PATCH' : 'POST', { title });
          setTitle('');
          setEditing(undefined);
          await loadTasks();
        });
      }}>
        <label>{editing ? 'Edit task' : 'New task'} <input value={title} onChange={(event) => setTitle(event.target.value)}
          required maxLength={160} disabled={busy} /></label>
        <button disabled={busy}>{editing ? 'Save' : 'Add task'}</button>
        {editing && <button type="button" disabled={busy} onClick={() => {
          setEditing(undefined);
          setTitle('');
        }}>Cancel</button>}
      </form>
      <label>Show tasks <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
        <option value="all">All tasks</option><option value="open">Open</option><option value="completed">Completed</option>
      </select></label>
      <p role="status">{visible.length} of {tasks.length} tasks shown</p>
      <ul>{visible.map((task) => <li key={task.id}>
        <label><input type="checkbox" checked={task.completed} disabled={busy} onChange={(event) => {
          const completed = event.target.checked;
          void perform(async () => {
            await api(`tasks/${task.id}`, 'PATCH', { completed });
            await loadTasks();
          });
        }} /> {task.title}</label>
        <button disabled={busy} onClick={() => { setEditing(task.id); setTitle(task.title); }}>Edit</button>
        <button disabled={busy} onClick={() => void perform(async () => {
          await api(`tasks/${task.id}`, 'DELETE');
          if (editing === task.id) { setEditing(undefined); setTitle(''); }
          await loadTasks();
        })}>Delete</button>
      </li>)}</ul>
    </>}
  </main>;
}

export default function AppScreen() {
  return <Workbench name="Task list" tone="#33459a" layout="board">
    <Tracker />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
