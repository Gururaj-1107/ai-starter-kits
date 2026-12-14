import { Workbench } from '../ops/workbench';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Procedure = { id: string; revision: number; title: string; body: string; acknowledgedAt: string | null };
type Coverage = { email: string; revision: number; acknowledgedAt: string | null };
function CoveragePanel({ procedure }: { procedure: Procedure }) {
  const { data, error } = useDesk<Coverage[]>(`procedures/${procedure.id}/coverage`, []);
  return <details><summary>Acknowledgment coverage</summary>{error && <p role="alert">{error}</p>}
    <p>{data.filter(({ acknowledgedAt }) => !acknowledgedAt).length} members pending</p>
    <ul>{data.map(({ email, acknowledgedAt }) => <li key={email}>{email} · {acknowledgedAt ? 'Acknowledged' : 'Pending'}</li>)}</ul></details>;
}
function Procedures({ user }: { user: User }) {
  const { data, error, busy, act } = useDesk<Procedure[]>('procedures', []);
  const [opened, setOpened] = useState('');
  return <>
    {error && <p role="alert">{error}</p>}
    {user.role === 'coordinator' && <section><h2>New procedure</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form=event.currentTarget;
      if (await act('procedures','POST',Object.fromEntries(new FormData(form)))) form.reset();
    }}><label>Title <input name="title" maxLength={140} required /></label>
      <label>Instructions <textarea name="body" maxLength={6000} required /></label><button disabled={busy}>Publish procedure</button></form></section>}
    <section><h2>Published procedures</h2>{data.map((procedure) => <article key={procedure.id}>
      <h3>{procedure.title} · v{procedure.revision}</h3><p>{procedure.body}</p>
      {user.role === 'member' ? procedure.acknowledgedAt ? <p>Acknowledged</p> :
        <button disabled={busy} onClick={() => void act(`procedures/${procedure.id}/acknowledge`,'POST',{revision:procedure.revision})}>Acknowledge this revision</button>
        : <>
          <details><summary>Publish a revision</summary><form key={procedure.revision} onSubmit={(event) => {
            event.preventDefault();
            void act(`procedures/${procedure.id}/revisions`,'POST',{...Object.fromEntries(new FormData(event.currentTarget)),expected:procedure.revision});
          }}><label>Title <input name="title" defaultValue={procedure.title} required maxLength={140} /></label>
            <label>Instructions <textarea name="body" defaultValue={procedure.body} required maxLength={6000} /></label>
            <button disabled={busy}>Publish updated instructions</button>
          </form></details>
          <button type="button" onClick={() => setOpened((current) => current === procedure.id ? '' : procedure.id)}>{opened === procedure.id ? 'Hide coverage' : 'Load latest coverage'}</button>
          {opened === procedure.id && <CoveragePanel key={procedure.revision} procedure={procedure} />}
        </>}
    </article>)}</section>
  </>;
}
export default function AppScreen() {
  return <Workbench name="Policy library" tone="#2e536f" layout="journal">
    <OpsShell title="Procedure Acknowledgment">{(user) => <Procedures user={user} />}</OpsShell>
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
