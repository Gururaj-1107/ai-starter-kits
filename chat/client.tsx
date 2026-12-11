import React from 'react';
import { createRoot } from 'react-dom/client';
import { call, OpsShell } from '../ops/client';
import { ChatWorkspace, type ChatTransport } from './workspace';

const transport: ChatTransport = {
  call,
  subscribe(onChange, onStatus) {
    const connection = new EventSource('/api/chat/events');
    connection.addEventListener('change', onChange);
    connection.onopen = () => onStatus(true);
    connection.onerror = () => onStatus(false);
    return () => connection.close();
  },
};

createRoot(document.getElementById('root')!).render(<div className="relay-app">
  <OpsShell title="Relayroom">{(user) => <ChatWorkspace key={user.id} transport={transport} />}</OpsShell>
</div>);
