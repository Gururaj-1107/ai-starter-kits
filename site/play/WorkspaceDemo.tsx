import React, { lazy, useState, useEffect, useMemo, useLayoutEffect } from 'react';
import screens from 'virtual:demo-screens';
import { roles } from '../../ops/roles.mjs';
import { attach, Profile, request, type User } from './transport';
import { createSession } from './session';
import { DemoLinks, type DemoProps } from '../live-demo';


function identities(starter:string):User[] {
  const list = starter === 'events' ? ['attendee','attendee','attendee','organizer']
    : starter === 'approvals' ? ['requester','reviewer'] : roles[starter] || ['owner'];
  return list.map((role:string,i:number) => {
    const id = list.indexOf(role) === i ? role : role + '-' + (i+1);
    return { id, role, email:id+'@example.test' };
  });
}

export default function WorkspaceDemo({starter, configuration, navigate, onActivity, reset}:DemoProps & {
  starter:string; configuration:string;
}) {
  const profiles = useMemo(() => identities(starter), [starter]);
  const Screen = useMemo(() => lazy(screens[starter]), [starter]);
  const [user, choose] = useState(profiles[0]);
  const [session, setSession] = useState<ReturnType<typeof createSession>>();
  const [error, setError] = useState('');
  const [revision, refresh] = useState(0);
  const [view, setView] = useState('');
  useEffect(() => {
    const connection = createSession(starter, profiles);
    let active = true;
    connection.ready.then(() => { if (active) setSession(connection); })
      .catch(e => { if (active) setError(e.message); });
    const update = () => refresh(n => n + 1);
    window.addEventListener('refresh-preview', update);
    return () => {
      active = false;
      connection.close();
      window.removeEventListener('refresh-preview',update);
    };
  },[starter,profiles]);

  useLayoutEffect(() => {
    if (!session) return;
    return attach(async (path, method, body) => {
      const result = await session.send({ user, path, method, body });
      if (starter === 'events' && path === 'events' && user.id === 'attendee-3' && Array.isArray(result.data)
        && result.data.some(e => e.id === 'b086b6c8-0a41-4dea-8087-06be7dad561f' && e.myStatus === 'confirmed')) onActivity?.('promoted');
      if (method !== 'GET' || path.startsWith('articles?q=')) {
        onActivity?.(method + ' ' + path, body, result.data);
      }
      return result;
    });
  },[session,user,onActivity]);

  function switchView(query:string) {
    const url = new URL(location.href);
    for (const field of ['view','article']) url.searchParams.delete(field);
    for (const [key,value] of new URLSearchParams(query)) url.searchParams.set(key,value);
    history.replaceState(history.state, '', url);
    setView(query);
  }
  async function link(event:React.MouseEvent) {
    const a = (event.target as Element).closest('a');
    const href = a?.getAttribute('href');
    if (!href) return;
    if (href.startsWith('/api/')) {
      event.preventDefault();
      try {
        const { data, filename } = await request(href.slice(5));
        const file = new Blob([typeof data === 'string' ? data : JSON.stringify(data,null,2)]);
        const download = document.createElement('a');
        download.download = filename || 'showcase.json';
        download.href = URL.createObjectURL(file);
        download.click();
        setTimeout(() => URL.revokeObjectURL(download.href),1000);
      } catch (cause) { setError((cause as Error).message); }
    } else if (href.startsWith('?') || href === '/') {
      event.preventDefault();
      switchView(href === '/' ? '' : href);
    }
  }
  return <>
    <div className="play-controls">
      <DemoLinks configuration={configuration} navigate={navigate} />
      {profiles.length > 1 && <label>View as <select value={user.id} onChange={e => {
        choose(profiles.find(p => p.id === e.target.value)!);
        switchView('');
      }}>{profiles.map(p => <option key={p.id} value={p.id}>{p.id}</option>)}</select></label>}
      {profiles.length > 1 && <details><summary>Account IDs</summary>
        <div>{profiles.map(p => <p key={p.id}>{p.role} · <code>{p.id}</code> · {p.email}</p>)}</div></details>}
      {(view || new URLSearchParams(location.search).has('article')) && <button onClick={() => switchView('')}>Back to workspace</button>}
      <button onClick={() => { switchView(''); reset?.(); }}>Reset sample data</button>
    </div>
    {error && <p className="play-error" role="alert">{error}</p>}
    {session ? <Profile.Provider value={user}><div onClick={link}>
      <Screen key={[user.id,revision,view].join('/')} />
    </div></Profile.Provider> : !error && <p role="status" className="play-loading">Preparing sample data in this tab…</p>}
  </>;
}
