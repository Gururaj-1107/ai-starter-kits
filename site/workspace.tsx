import React, { useEffect, useState } from 'react';
import type { ProjectDraft } from './builder';

type Summary = { id: string; title: string; version: number; updatedAt: number };
type Saved = Summary & { draft: ProjectDraft };
type Revision = { version: number; title: string };

async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method, credentials: 'same-origin',
    ...(data !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Saved projects are unavailable.');
  return result;
}

export function Workspace({ draft, readyToSave, exporting, onLocalExport, onOpen }: {
  draft: ProjectDraft;
  readyToSave: boolean;
  exporting: boolean;
  onLocalExport: () => Promise<void>;
  onOpen: (draft: ProjectDraft) => void;
}) {
  const [mode, setMode] = useState<'checking' | 'unavailable' | 'anonymous' | 'ready'>('checking');
  const [items, setItems] = useState<Summary[]>([]);
  const [selected, setSelected] = useState<Saved | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);

  async function list() {
    setItems((await api<{ projects: Summary[] }>('v1/projects')).projects);
  }

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const status = await api<{ savedProjects?: boolean }>('v1/status');
        if (!status.savedProjects) { if (active) setMode('unavailable'); return; }
        const session = await api<{ user?: unknown } | null>('auth/get-session');
        if (!active) return;
        if (!session?.user) { setMode('anonymous'); return; }
        const result = await api<{ projects: Summary[] }>('v1/projects');
        if (active) { setItems(result.projects); setMode('ready'); }
      } catch { if (active) setMode('unavailable'); }
    }
    void initialize();
    return () => { active = false; };
  }, []);

  async function open(saved: Saved) {
    setSelected(saved);
    setTitle(saved.title);
    setRevisions((await api<{ versions: Revision[] }>(`v1/projects/${saved.id}/versions`)).versions);
  }

  function perform(task: () => Promise<void>, saving = false) {
    setBusy(true);
    setError('');
    if (saving) setSaveFailed(false);
    void task().catch((failure: Error) => {
      setError(failure.message);
      if (saving) setSaveFailed(true);
    }).finally(() => setBusy(false));
  }

  return <section className="configure workspace-account" aria-labelledby="saved-heading">
    <h2 id="saved-heading" tabIndex={-1}>Saved projects</h2>
    {mode === 'checking' && <p role="status">Checking the workspace…</p>}
    {mode === 'unavailable' && <p>Saved projects are unavailable here. You can build and download projects in this browser.</p>}
    {mode === 'anonymous' && <>
      <p>Sign in to save drafts and open them on another device.</p>
      <button className="primary" disabled={busy} onClick={() => perform(async () => {
        const callbackURL = new URL(location.href);
        callbackURL.searchParams.set('view', 'saved');
        callbackURL.hash = '';
        const result = await api<{ url: string }>('auth/sign-in/social', 'POST', { provider: 'github', callbackURL: callbackURL.href });
        const destination = new URL(result.url);
        if (destination.origin !== 'https://github.com') throw new Error('The sign-in URL is invalid.');
        location.assign(destination.href);
      })}>Sign in with GitHub</button>
    </>}
    {mode === 'ready' && <>
      <p>Saving uploads the current brief and reviewed tasks to your private workspace.</p>
      <button className="secondary" disabled={busy} onClick={() => perform(async () => {
        await api('auth/sign-out', 'POST', {});
        setItems([]); setSelected(null); setRevisions([]); setTitle(''); setMode('anonymous');
      })}>Sign out</button>
      <form onSubmit={(event) => {
        event.preventDefault();
        perform(async () => {
          const body = { title, draft };
          const saved = await api<Saved>(selected ? `v1/projects/${selected.id}` : 'v1/projects', selected ? 'PUT' : 'POST',
            selected ? { ...body, version: selected.version } : body);
          await open(saved); await list();
        }, true);
      }}>
        <label>Project name <input required maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <button className="primary" disabled={busy || !readyToSave}>{selected ? 'Save current draft as a new version' : 'Save current draft'}</button>
        {selected && <button type="button" className="secondary" disabled={busy} onClick={() => { setSelected(null); setRevisions([]); setTitle(''); }}>Save separately</button>}
      </form>
      <ul>{items.map((item) => <li key={item.id}>
        <button className="secondary" disabled={busy} onClick={() => perform(async () => {
          const saved = await api<Saved>(`v1/projects/${item.id}`);
          await open(saved); onOpen(saved.draft);
        })}>Open {item.title} · v{item.version}</button>
      </li>)}</ul>
      {selected && <>
        <h3>Versions of {selected.title}</h3>
        <ul>{revisions.map((revision) => <li key={revision.version}>{revision.title} · v{revision.version}{revision.version !== selected.version &&
          <button className="secondary" disabled={busy} onClick={() => perform(async () => {
            const saved = await api<Saved>(`v1/projects/${selected.id}/restore`, 'POST', { version: selected.version, restoreVersion: revision.version });
            await open(saved); onOpen(saved.draft); await list();
          })}>Restore v{revision.version}</button>}</li>)}</ul>
        <button className="secondary" disabled={busy} onClick={() => {
          if (!window.confirm(`Delete ${selected.title} and its version history?`)) return;
          perform(async () => {
            await api(`v1/projects/${selected.id}`, 'DELETE');
            setSelected(null); setTitle(''); setRevisions([]); await list();
          });
        }}>Delete saved project</button>
      </>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    {(mode === 'unavailable' || saveFailed) && <div className="local-recovery">
      <p>Download the configured starter, build checklist, and reviewed tasks from this browser.</p>
      {!readyToSave && <p>Review carried tasks before downloading.</p>}
      <button type="button" className="secondary" disabled={busy || exporting || !readyToSave}
        onClick={onLocalExport}>{exporting ? 'Preparing project…' : 'Download work locally'}</button>
    </div>}
  </section>;
}
