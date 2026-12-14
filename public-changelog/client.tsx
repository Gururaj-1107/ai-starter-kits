import { Workbench } from '../ops/workbench';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Release = { id:number; version:string; title:string; notes:string; publishedAt:string|null };
function Feed() {
  const { data,error } = useDesk<Release[]>('public/releases',[]);
  return <main><h1>Public Changelog</h1>{error && <p role="alert">{error}</p>}{!data.length && <p>No published releases.</p>}
    {data.map((entry) => <article key={entry.id}><h2>{entry.version} · {entry.title}</h2><p>{entry.publishedAt} UTC</p><p>{entry.notes}</p></article>)}</main>;
}
function Changelog() {
  const { data,error,busy,act } = useDesk<Release[]>('releases',[]);
  return <Desk title="Public Changelog" description="Write release notes as drafts and publish them to the changelog feed."
    busy={busy} error={error} loadDemo={() => void act('demo','POST')}>
    <a href="?view=public" target="_blank" rel="noreferrer">Open published feed</a>
    <section><h2>Draft a release</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form=event.currentTarget;
      if (await act('releases','POST',Object.fromEntries(new FormData(form)))) form.reset();
    }}><label>Version <input name="version" placeholder="1.0.0" maxLength={17} required /></label>
    <label>Title <input name="title" maxLength={120} required /></label><label>Release notes <textarea name="notes" maxLength={5000} required /></label>
    <button disabled={busy}>Save draft</button></form></section>
    <section><h2>Releases</h2>{data.map((entry) => <article key={entry.id}><h3>{entry.version} · {entry.title}</h3>
      {entry.publishedAt ? <p>Published</p> : <>
        <form onSubmit={(event) => {
          event.preventDefault(); void act(`releases/${entry.id}`,'PATCH',Object.fromEntries(new FormData(event.currentTarget)));
        }}><label>Title <input name="title" defaultValue={entry.title} maxLength={120} required /></label>
        <label>Release notes <textarea name="notes" defaultValue={entry.notes} maxLength={5000} required /></label>
        <button disabled={busy}>Update draft</button></form>
        <button type="button" disabled={busy} onClick={() => void act(`releases/${entry.id}/publish`,'POST')}>Publish release</button>
      </>}
    </article>)}</section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Release notes" tone="#175943" layout="journal">
    {new URLSearchParams(location.search).get('view') === 'public' ? <Feed /> : <Changelog />}
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
