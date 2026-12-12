import React, { useEffect, useState, type ReactNode } from 'react';
import { call } from './client';

export function useDesk<T>(route: string, initial: T) {
  const [loaded, setLoaded] = useState<{ route: string; data: T }>();
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void call<T>(route).then((data) => { if (active) setLoaded({ route, data }); })
      .catch((cause: Error) => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [route, revision]);
  async function act(path: string, method: string, payload?: unknown) {
    setBusy(true);
    setError('');
    try {
      await call(path, method, payload);
      setRevision((version) => version + 1);
      return true;
    } catch (cause) { setError((cause as Error).message); return false; }
    finally { setBusy(false); }
  }
  return { data: loaded?.route === route ? loaded.data : initial, error, busy, act };
}

export function Desk({ title, description, error, busy, loadDemo, children }: {
  title: string; description: string; error: string; busy: boolean; loadDemo: () => void; children: ReactNode;
}) {
  return <main><h1>{title}</h1><p>{description}</p>
    {error && <p role="alert">{error}</p>}
    <button type="button" onClick={loadDemo} disabled={busy}>Load sample data</button>
    {children}
  </main>;
}
