import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChatWorkspace } from '../chat/workspace';
import { createChatDemo, demoPeople } from './chat-demo-data';
import { routeHref } from './routes.mjs';
import './chat-demo.css';

const embedded = new URLSearchParams(location.search).get('embed') === '1';
const fragment = new URLSearchParams(location.hash.slice(1));
const fromLink = fragment.get('demo') ?? '';
const demoPattern = /^([a-z0-9]{8,10})-[a-f0-9-]{36}$/;
const stamp = demoPattern.exec(fromLink)?.[1];
const session = stamp ? fromLink : `${Date.now().toString(36)}-${crypto.randomUUID()}`;
const started = stamp ? Number.parseInt(stamp, 36) : Date.now();
const initialPerson = demoPeople.find(({ id }) => id === fragment.get('person')) ?? demoPeople[0];
const initialRoom = fragment.get('room') ?? '';

function demoAddress(personId: string, roomId?: string, teammate = false) {
  const locationURL = new URL(location.href);
  if (teammate) locationURL.searchParams.delete('embed');
  locationURL.hash = new URLSearchParams({ demo: session, person: personId, ...(roomId ? { room: roomId } : {}) }).toString();
  return locationURL.href;
}

function ChatDemo() {
  const [person, setPerson] = useState(initialPerson);
  const [room, setRoom] = useState(initialRoom);
  const [revision, setRevision] = useState(0);
  const [demo] = useState(() => createChatDemo(session, started));
  const transport = useMemo(() => demo.transport(person), [demo, person]);
  const teammate = demo.teammate(room, person.id);

  useEffect(() => () => demo.close(), [demo]);
  useEffect(() => { history.replaceState(history.state, '', demoAddress(person.id, room)); }, [person, room]);

  return <main className="relayroom-preview">
    <header className="relayroom-preview-bar">
      {!embedded && <div className="relayroom-preview-links">
        <a href={routeHref('catalog')}>‹ Starter Kits catalog</a>
        <a href={routeHref('build', { configuration: 'chat-docker-auth' }, '#export-heading')}>Use this starter <span aria-hidden="true">→</span></a>
      </div>}
      <div className="relayroom-preview-controls">
        <fieldset>
          <legend>View as</legend>
          {demoPeople.map((choice) => <button key={choice.id} type="button" aria-pressed={choice.id === person.id}
            onClick={() => setPerson(choice)}>{choice.name}</button>)}
        </fieldset>
        <div className="relayroom-preview-actions">
          {demo.linkedTabs && <a href={demoAddress(teammate.personId, teammate.roomId, true)} target="_blank" rel="noopener">Open teammate view (new tab)</a>}
          <button type="button" onClick={() => { demo.reset(); setRoom(''); setRevision((previous) => previous + 1); }}>Reset sample data</button>
        </div>
      </div>
      <p>{demo.linkedTabs ? 'Send a message in one demo tab and see it arrive in the other. Sample data stays in your demo tabs.'
        : 'Switch between sample teammates to follow a conversation. Sample data clears when you close the tab.'}</p>
    </header>
    <ChatWorkspace key={`${person.id}-${revision}`} transport={transport} initialRoomId={room} onRoomChange={setRoom} />
  </main>;
}

createRoot(document.getElementById('root')!).render(<ChatDemo />);
