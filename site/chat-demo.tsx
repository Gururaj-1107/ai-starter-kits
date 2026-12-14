import React, { useEffect, useMemo, useState } from 'react';
import { ChatWorkspace } from '../chat/workspace';
import { createChatDemo, demoPeople } from './chat-demo-data';
import { DemoLinks, type DemoProps } from './live-demo';
import './chat-demo.css';

const demoPattern = /^([a-z0-9]{8,10})-[a-f0-9-]{36}$/;

function readSession() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const linked = fragment.get('demo') ?? '';
  const stamp = demoPattern.exec(linked)?.[1];
  const started = stamp ? Number.parseInt(stamp, 36) : Date.now();
  return {
    session: stamp ? linked : `${started.toString(36)}-${crypto.randomUUID()}`,
    started,
    person: demoPeople.find(({ id }) => id === fragment.get('person')) ?? demoPeople[0],
    room: fragment.get('room') ?? '',
  };
}

function demoAddress(session: string, personId: string, roomId?: string) {
  const locationURL = new URL(location.href);
  locationURL.hash = new URLSearchParams({ demo: session, person: personId, ...(roomId ? { room: roomId } : {}) }).toString();
  return locationURL.href;
}

export default function ChatDemo({ navigate, onActivity }: DemoProps) {
  const [initial] = useState(readSession);
  const { session, started } = initial;
  const [person, setPerson] = useState(initial.person);
  const [room, setRoom] = useState(initial.room);
  const [revision, setRevision] = useState(0);
  const [demo] = useState(() => createChatDemo(session, started));
  const transport = useMemo(() => {
    const base = demo.transport(person);
    return { ...base, async call<T>(path:string,method='GET',body?:unknown) {
      const data = await base.call<T>(path,method,body);
      if (method === 'POST') onActivity?.(method+' '+path,body,data);
      return data;
    } };
  },[demo,person,onActivity]);
  const teammate = demo.teammate(room, person.id);

  useEffect(() => () => demo.close(), [demo]);
  useEffect(() => { history.replaceState(history.state, '', demoAddress(session, person.id, room)); }, [session, person, room]);

  return <main className="relayroom-preview">
    <header className="relayroom-preview-bar">
      <DemoLinks configuration="chat-docker-auth" navigate={navigate} />
      <div className="relayroom-preview-controls">
        <fieldset>
          <legend>View as</legend>
          {demoPeople.map((choice) => <button key={choice.id} type="button" aria-pressed={choice.id === person.id}
            onClick={() => setPerson(choice)}>{choice.name}</button>)}
        </fieldset>
        <div className="relayroom-preview-actions">
          {demo.linkedTabs && <a href={demoAddress(session, teammate.personId, teammate.roomId)} target="_blank" rel="noopener">Open teammate view (new tab)</a>}
          <button type="button" onClick={() => { onActivity?.('reset'); demo.reset(); setRoom(''); setRevision((previous) => previous + 1); }}>Reset sample data</button>
        </div>
      </div>
      <p>{demo.linkedTabs ? 'Send a message in one demo tab and see it arrive in the other. Sample data stays in your demo tabs.'
        : 'Switch between sample teammates to follow a conversation. Sample data clears when you close the tab.'}</p>
    </header>
    <ChatWorkspace key={`${person.id}-${revision}`} transport={transport} initialRoomId={room} onRoomChange={setRoom} />
  </main>;
}
