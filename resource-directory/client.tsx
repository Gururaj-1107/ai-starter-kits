import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { OpsShell, type User } from '../ops/client';
import { useDesk } from '../local-workspace/desk';

type Resource = {id:string;title:string;summary:string;url:string;status?:string};
function ResourceCard({entry}: {entry:Resource}) {
  return <><h2>{entry.title}</h2><p>{entry.summary}</p><a href={entry.url} target="_blank" rel="noreferrer">Open resource</a></>;
}
function PublicDirectory() {
  const {data,error} = useDesk<Resource[]>('public/resources',[]);
  return <main><h1>Community Resource Directory</h1>{error && <p role="alert">{error}</p>}
    {!data.length && <p>No approved resources.</p>}
    {data.map((entry) => <article key={entry.id}><ResourceCard entry={entry} /></article>)}</main>;
}
function Directory({user}: {user:User}) {
  const {data,error,busy,act} = useDesk<Resource[]>('resources',[]);
  return <><a href="?view=public" target="_blank" rel="noreferrer">Open public directory</a>
    {error && <p role="alert">{error}</p>}
    {user.role==='contributor' && <section><h2>Submit a resource</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form=event.currentTarget;
      if (await act('resources','POST',Object.fromEntries(new FormData(form)))) form.reset();
    }}><label>Title <input name="title" maxLength={100} required /></label>
      <label>Summary <textarea name="summary" maxLength={1600} required /></label>
      <label>HTTPS resource URL <input name="url" type="url" maxLength={500} required /></label>
      <button disabled={busy}>Submit for review</button></form></section>}
    <section><h2>{user.role==='moderator' ? 'Review queue' : 'My submissions'}</h2>{data.map((entry) => <article key={entry.id}>
      <ResourceCard entry={entry} /><p>{entry.status}</p>
      {user.role==='moderator' && entry.status==='pending' && <div>
        <button disabled={busy} onClick={() => void act(`resources/${entry.id}/review`,'POST',{status:'published'})}>Approve listing</button>
        <button disabled={busy} onClick={() => void act(`resources/${entry.id}/review`,'POST',{status:'rejected'})}>Reject listing</button></div>}
    </article>)}</section>
  </>;
}
export default function AppScreen() {
  return <Workbench name="Community library" tone="#296545" layout="journal">
    {new URLSearchParams(location.search).get('view')==='public' ? <PublicDirectory />
  : <OpsShell title="Community Resource Directory">{(user) => <Directory user={user} />}</OpsShell>}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
