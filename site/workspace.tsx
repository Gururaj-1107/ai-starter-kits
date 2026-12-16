import React, { useEffect, useState } from 'react';
import type { ProjectDraft } from './builder';
import {useIdentity,workspaceRequest as api} from './session';
import {SignIn} from './login';
import './workspace.css';

type Summary = { id: string; title: string; version: number; updatedAt: number };
type Saved = Summary & { draft: ProjectDraft };
type Revision = { version: number; title: string };

export function Workspace({ draft, readyToSave, exporting, onLocalExport, onOpen }: {
  draft: ProjectDraft;
  readyToSave: boolean;
  exporting: boolean;
  onLocalExport: () => Promise<void>;
  onOpen: (draft: ProjectDraft) => void;
}) {
  const identity=useIdentity();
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
        const next = identity.mode;
        if (!active) return;
        if (next !== 'ready') { setMode(next); return; }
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

  const cloudIntro = <div className="saved-intro">
      <svg className="saved-icon" aria-hidden="true" viewBox="0 0 24 24">
        <path d="M6 19a5 5 0 0 1-.65-9.96A7 7 0 0 1 19 10a4.5 4.5 0 0 1-.5 9Z"/>
      </svg>
      <div><h2>Cloud projects</h2>
        <p>{mode === 'ready'
          ? 'Saving uploads your brief and reviewed tasks to your private workspace.'
          : identity.demo ? 'Try saving and reopening a draft.'
          : 'Sign in to save drafts and open them on any device.'}</p>
      </div>
    </div>;

  return <section className="workspace-account" aria-labelledby="saved-heading">
    <h1 id="saved-heading" tabIndex={-1}>Saved projects</h1>
    <div className="saved-panel">
    {mode === 'checking' && <p role="status">Checking the workspace…</p>}
    {mode === 'unavailable' && <p>Cloud projects are unavailable here. You can still save and download projects in this browser.</p>}
    {mode === 'anonymous' && <SignIn intro={cloudIntro}/>}
    {mode === 'ready' && <>
      {cloudIntro}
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
      {items.length > 0 && <ul>{items.map((item) => <li key={item.id}>
        <button className="secondary" disabled={busy} onClick={() => perform(async () => {
          const saved = await api<Saved>(`v1/projects/${item.id}`);
          await open(saved); onOpen(saved.draft);
        })}>Open {item.title} · v{item.version}</button>
      </li>)}</ul>}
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
    </div>
  </section>;
}
