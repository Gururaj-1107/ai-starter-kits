import React, { useEffect, useState } from 'react';
import { routeHref } from './routes.mjs';
import { signInWithGitHub, workspaceMode } from './workspace-auth';

const hostedWorkspace = new URL('https://starter-kits.starter-kits-worker.workers.dev/?view=saved#saved-heading');

export function LoginPage({ navigate }: { navigate: React.MouseEventHandler<HTMLAnchorElement> }) {
  const [mode, setMode] = useState<'checking' | Awaited<ReturnType<typeof workspaceMode>>>('checking');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canUseHostedWorkspace = location.origin !== hostedWorkspace.origin;

  useEffect(() => {
    let active = true;
    void workspaceMode().then((next) => {
      if (active) setMode(next);
    }).catch(() => {
      if (active) setMode('unavailable');
    });
    return () => { active = false; };
  }, []);

  return <section className="login-panel" aria-labelledby="login-heading">
    <h1 id="login-heading" tabIndex={-1}>Log in to Starter Kits</h1>
    <p>Use GitHub to save drafts to your workspace and pick up where you left off.</p>
    {mode === 'checking' && <p role="status">Checking sign-in availability…</p>}
    {mode === 'anonymous' && <button type="button" className="primary" disabled={busy} onClick={() => {
      setError('');
      setBusy(true);
      void signInWithGitHub().catch((failure: Error) => {
        setError(failure.message);
        setBusy(false);
      });
    }}>{busy ? 'Opening GitHub…' : 'Continue with GitHub'}</button>}
    {mode === 'ready' && <a className="primary" href={routeHref('saved')} onClick={navigate}>Open saved projects</a>}
    {mode === 'unavailable' && (canUseHostedWorkspace ? <>
      <p>GitHub sign-in is available on the hosted workspace.</p>
      <a className="primary" href={hostedWorkspace.href}>Log in on hosted Starter Kits</a>
    </> : <p role="status">GitHub sign-in is currently unavailable.</p>)}
    {error && <p className="error" role="alert">{error}</p>}
    <a className="login-guest-link" href={routeHref('catalog')} onClick={navigate}>Browse as a guest</a>
  </section>;
}
