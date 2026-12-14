import React, { useEffect, useRef, useState } from 'react';
import './studio.css';

export type Row<T> = { id: number; revision: number; payload: T };
export type Mode = { demo?: boolean; navigation?: React.ReactNode; onActivity?: (event: string) => void };

async function api(path: string, method = 'GET', data?: unknown) {
  const response = await fetch('/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await response.json();
  if (!response.ok) throw Error(json.error || 'Could not complete this action.');
  return json;
}

export function useRecords<T>(demo: boolean, samples: T[] = []) {
  const [rows, setRows] = useState<Row<T>[]>(() =>
    demo ? samples.map((payload, i) => ({ id: i + 1, revision: 1, payload })) : [],
  );
  const [model, setModel] = useState(false);
  const [busy, setBusy] = useState(!demo);
  const [error, setError] = useState('');
  const locked = useRef(false);
  useEffect(() => {
    if (demo) return;
    let active = true;
    api('records')
      .then((data) => {
        if (active) {
          setRows(data.rows);
          setModel(data.model);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load your workspace. Reload to retry.');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [demo]);
  async function run(action: () => Promise<void>) {
    if (busy || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  async function save(payload: T, row?: Row<T>): Promise<Row<T>> {
    const updated: Row<T> = demo
      ? {
          id: row?.id ?? Math.max(0, ...rows.map((r) => r.id)) + 1,
          revision: (row?.revision ?? 0) + 1,
          payload,
        }
      : await api('records', row ? 'PUT' : 'POST', row ? { ...row, payload } : payload);
    setRows((previous) => [updated, ...previous.filter((r) => r.id !== updated.id)]);
    return updated;
  }
  async function remove({ id, revision }: Row<T>) {
    if (!demo) await api('records', 'DELETE', { id, revision });
    setRows((previous) => previous.filter((r) => r.id !== id));
  }
  const ask = async (data: unknown): Promise<string> => (await api('assist', 'POST', data)).answer;
  return { rows, busy, error, model, run, ask, save, remove };
}

export function download(name: string, text: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function Frame({
  theme,
  name,
  navigation,
  model,
  busy,
  error,
  children,
}: Mode & {
  theme: string;
  name: string;
  model: boolean;
  busy: boolean;
  error: string;
  children: React.ReactNode;
}) {
  const info = useRef<HTMLDialogElement>(null);
  return (
    <div className={'studio ' + theme}>
      <header>
        <strong>
          <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
            <rect width="36" height="36" rx="11" fill="currentColor" />
            <path
              fill="white"
              d={
                theme === 'folio'
                  ? 'M9 9h19L15 22v6H9zm11 11h8l-8 8z'
                  : theme === 'leaf'
                    ? 'M8 8l9 4v16l-9-4zm20 0-9 4v16l9-4z'
                    : 'M5 21a13 13 0 0 1 26 0zm3 3h20l-4 3H12z'
              }
            />
          </svg>
          {name}
        </strong>
        {navigation}
        <button className="mode" aria-haspopup="dialog" onClick={() => info.current?.showModal()}>
          {navigation ? 'In-memory demo' : model ? 'Local model configured' : 'On this device'} ⓘ
        </button>
      </header>
      <dialog ref={info} aria-labelledby="mode-title">
        <h2 id="mode-title">Data and AI</h2>
        <p>
          {navigation
            ? 'This demo works in your browser. Leaving the demo clears your entries. Download the starter for SQLite storage and optional AI.'
            : 'Saved entries stay in an unencrypted SQLite database on this device.'}
        </p>
        <p>
          {theme === 'folio'
            ? 'The score uses keyword and structure checks. A local model can suggest rewrites.'
            : theme === 'leaf'
              ? 'The reader retrieves matching passages and quotes the source. A local model can compose answers from those passages.'
              : 'Daylight understands common dates and task questions. A local model can draft a plan for your day.'}
        </p>
        {!navigation && (
          <p>
            {model
              ? 'AI actions send text to the configured Ollama server on this device. Check the output before using it.'
              : 'To enable generation, start Ollama, set OLLAMA_MODEL in .env to an installed local model and restart this app.'}
          </p>
        )}
        <button className="primary" onClick={() => info.current?.close()}>
          Got it
        </button>
      </dialog>
      <main aria-busy={busy}>
        {error && <p role="alert">{error}</p>}
        <fieldset disabled={busy}>{children}</fieldset>
        {busy && (
          <div className="progress" role="status">
            Working…
          </div>
        )}
      </main>
    </div>
  );
}
