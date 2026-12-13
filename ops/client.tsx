/// <reference types="vite/client" />
import React, { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import './style.css';

export type User = { id: string; email: string; role: string | null };
export async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method, ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? data.message ?? 'Request failed.');
  return data;
}

export function OpsShell({ title, children }: { title: string; children: (user: User) => ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  async function refresh() {
    const session = await call<{ user: unknown } | null>('auth/get-session');
    setUser(session?.user ? await call<User>('me') : null);
  }
  useEffect(()=>{window.dispatchEvent(new Event('session-changed'));},[user]);
  function run(action: () => Promise<void>) {
    setError(''); setLoading(true);
    void action().catch((failure: Error) => setError(failure.message)).finally(() => setLoading(false));
  }
  useEffect(() => { run(refresh); }, []);
  function signin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    run(async () => { await call(`auth/${register ? 'sign-up' : 'sign-in'}/email`, 'POST', values); await refresh(); });
  }
  return <main><header><h1>{title}</h1></header>
    {error && <p role="alert">{error}</p>}
    {!user && <form onSubmit={signin}><fieldset disabled={loading}>
      <legend>{register ? 'Create account' : 'Sign in'}</legend>
      {register && <label>Name <input name="name" required /></label>}
      <label>Email <input name="email" type="email" autoComplete="email" required /></label>
      <label>Password <input name="password" type="password" minLength={8} autoComplete={register ? 'new-password' : 'current-password'} required /></label>
      <button>{register ? 'Create account' : 'Sign in'}</button>
      <button type="button" onClick={() => setRegister(!register)}>{register ? 'Use existing account' : 'Register'}</button>
    </fieldset></form>}
    {user && <><section className="account"><div>{user.email} · {user.role ?? 'Awaiting role'} <details><summary>Account ID</summary><code>{user.id}</code></details></div>
      <div><button disabled={loading} onClick={() => run(refresh)}>Refresh account</button>
      <button disabled={loading} onClick={() => run(async () => { await call('auth/sign-out', 'POST', {}); setUser(null); })}>Sign out</button></div></section>
      {user.role ? children(user) : <p>Share your Account ID with the operator to request access. Refresh your account after access is granted.</p>}
    </>}
  </main>;
}
