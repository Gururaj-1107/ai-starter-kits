import React, { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import './style.css';

export type ChatPerson = { id: string; name: string };
export type ChatRoom = { id: string; name: string; kind: 'channel' | 'direct'; preview: string | null; updatedAt: string | null; unread: number };
export type ChatMessage = {
  id: string; authorId: string; authorName: string; body: string; createdAt: string;
  replyTo?: Pick<ChatMessage, 'id' | 'authorName' | 'body'> | null;
};
export type ChatIndex = { self: ChatPerson; rooms: ChatRoom[]; people: ChatPerson[] };
export type ChatRoomDetail = {
  room: Pick<ChatRoom, 'id' | 'name' | 'kind'>; members: ChatPerson[]; messages: ChatMessage[]; typing: string[]; hasMore?: boolean;
};
export type ChatTransport = {
  call<T>(path: string, method?: string, body?: unknown): Promise<T>;
  subscribe(onChange: () => void, onStatus: (online: boolean) => void): () => void;
};

type Draft = { text: string; reply?: ChatMessage };
type Pending = { key: string; body: string; replyToId?: string; failed?: string };
const emptyDraft: Draft = { text: '' };
const memberLimit = 23;
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
const roomPath = (id: string) => `chat/rooms/${encodeURIComponent(id)}`;
const shortTime = (timestamp: string) => clock.format(new Date(timestamp));
const dateKey = (timestamp: string) => new Date(timestamp).toDateString();
const failureText = (failure: unknown) => failure instanceof Error ? failure.message : 'That request did not complete.';

function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('').toLocaleUpperCase();
  const tone = [...name].reduce((total, letter) => total + (letter.codePointAt(0) ?? 0), 0) % 5;
  return <span className="relay-avatar" data-tone={tone} aria-hidden="true">{initials || '•'}</span>;
}

function RoomMark({ room }: { room: Pick<ChatRoom, 'kind' | 'name'> }) {
  return room.kind === 'channel' ? <span className="relay-channel-mark" aria-hidden="true">#</span> : <Avatar name={room.name} />;
}

function ConversationForm({ people, transport, created }: { people: ChatPerson[]; transport: ChatTransport; created: (id: string) => void }) {
  const [kind, setKind] = useState<ChatRoom['kind']>('channel');
  const [name, setName] = useState('');
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const filtered = people.filter(({ name: personalName }) => personalName.toLowerCase().includes(filter.trim().toLowerCase()));
  const memberIds = kind === 'direct' ? selected.slice(-1) : selected;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (kind === 'channel' ? !name.trim() : !memberIds.length)) return;
    setBusy(true);
    setError('');
    try {
      const { id } = await transport.call<{ id: string }>('chat/rooms', 'POST', { kind, memberIds, ...(kind === 'channel' && { name: name.trim() }) });
      created(id);
    } catch (failure) { setError(failureText(failure)); }
    finally { setBusy(false); }
  }

  return <form className="relay-create-form" onSubmit={(event) => void submit(event)}>
    <fieldset className="relay-kind" disabled={busy}><legend>Conversation type</legend>
      <label><input type="radio" name="conversation-kind" checked={kind === 'channel'} onChange={() => setKind('channel')} /> Channel</label>
      <label><input type="radio" name="conversation-kind" checked={kind === 'direct'} onChange={() => setKind('direct')} /> Direct message</label>
    </fieldset>
    {kind === 'channel' && <label>Channel name <input value={name} maxLength={64} required disabled={busy} placeholder="Product design" onChange={(event) => setName(event.target.value)} /></label>}
    <label>Find a teammate <input type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search people" /></label>
    <fieldset className="relay-pick" disabled={busy}><legend>{kind === 'channel' ? 'Invite members' : 'Choose one person'}</legend>
      {filtered.map((person) => <label key={person.id}><input type={kind === 'direct' ? 'radio' : 'checkbox'} name="conversation-member"
        checked={memberIds.includes(person.id)} disabled={kind === 'channel' && memberIds.length >= memberLimit && !memberIds.includes(person.id)}
        onChange={(event) => setSelected(kind === 'direct' ? [person.id]
          : event.target.checked ? [...selected, person.id] : selected.filter((id) => id !== person.id))} />
        <Avatar name={person.name} /> <span>{person.name}</span></label>)}
      {!filtered.length && <p>{people.length ? 'No teammates match your search.' : 'Other registered teammates will appear here.'}</p>}
    </fieldset>
    {kind === 'channel' && memberIds.length >= memberLimit && <p role="status">This channel can include up to {memberLimit} teammates.</p>}
    {error && <p className="relay-error" role="alert">{error}</p>}
    <button type="submit" className="relay-primary" disabled={busy || (kind === 'channel' ? !name.trim() : !memberIds.length)}>
      {busy ? 'Creating…' : kind === 'channel' ? 'Create channel' : 'Open direct message'}
    </button>
  </form>;
}

export function ChatWorkspace({ transport, initialRoomId, onRoomChange }: {
  transport: ChatTransport; initialRoomId?: string; onRoomChange?: (id: string) => void;
}) {
  const [index, setIndex] = useState<ChatIndex>();
  const [detail, setDetail] = useState<ChatRoomDetail>();
  const [revision, setRevision] = useState(0);
  const [loadingError, setLoadingError] = useState('');
  const [roomError, setRoomError] = useState('');
  const [connected, setConnected] = useState(false);
  const [selected, setSelected] = useState('');
  const [roomVisible, setRoomVisible] = useState(Boolean(initialRoomId));
  const [detailsMode, setDetailsMode] = useState<'auto' | 'open' | 'closed'>('auto');
  const [wideLayout, setWideLayout] = useState(() => window.matchMedia('(min-width: 1160px)').matches);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [nearEnd, setNearEnd] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [pageVisible, setPageVisible] = useState(!document.hidden);
  const createDialog = useRef<HTMLDialogElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const listSearch = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const detailsClose = useRef<HTMLButtonElement>(null);
  const holdScroll = useRef<{ roomId: string; height: number; top: number } | null>(null);
  const readMarker = useRef(new Map<string, string>());
  const typingStamp = useRef({ roomId: '', timestamp: 0 });
  const active = detail?.room.id === selected ? detail : undefined;
  const detailsVisible = detailsMode === 'open' || (detailsMode === 'auto' && wideLayout);
  const draft = drafts[selected] ?? emptyDraft;
  const currentPending = selected ? pending[selected] : undefined;
  const focusRoom = useRef(false);
  const firstRoom = useRef(initialRoomId);
  const filter = search.trim().toLowerCase();
  const rooms = (index?.rooms ?? []).filter((room) => !filter || `${room.name} ${room.preview ?? ''}`.toLowerCase().includes(filter));
  const unreadTotal = index?.rooms.reduce((total, room) => total + room.unread, 0) ?? 0;
  const last = active?.messages.at(-1);

  function refresh() { setRevision((previous) => previous + 1); }

  useEffect(() => {
    const layout = window.matchMedia('(min-width: 1160px)');
    const update = (event: MediaQueryListEvent) => setWideLayout(event.matches);
    layout.addEventListener('change', update);
    return () => layout.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    let queued: number | undefined;
    function schedule() {
      if (queued !== undefined) return;
      queued = window.setTimeout(() => { queued = undefined; refresh(); }, 80);
    }
    const unsubscribe = transport.subscribe(schedule, (online) => {
      setConnected(online);
      if (online) schedule();
    });
    function updateVisibility() { setPageVisible(!document.hidden); if (!document.hidden) schedule(); }
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      unsubscribe();
      window.clearTimeout(queued);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, [transport]);

  useEffect(() => {
    if (connected) return;
    const timer = window.setInterval(refresh, 8_000);
    return () => window.clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    let cancelled = false;
    transport.call<ChatIndex>('chat').then((next) => {
      if (cancelled) return;
      setIndex(next);
      setLoadingError('');
      const initial = next.rooms.find(({ id }) => id === firstRoom.current);
      if (initial) firstRoom.current = undefined;
      setSelected((previous) => initial?.id ?? next.rooms.find(({ id }) => id === previous)?.id ?? next.rooms[0]?.id ?? '');
    }).catch((failure) => { if (!cancelled) setLoadingError(failureText(failure)); });
    return () => { cancelled = true; };
  }, [transport, revision]);

  useEffect(() => { if (selected) onRoomChange?.(selected); }, [selected, onRoomChange]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    transport.call<ChatRoomDetail>(roomPath(selected)).then((next) => {
      if (cancelled) return;
      setRoomError('');
      setDetail((previous) => {
        if (previous?.room.id !== next.room.id) return next;
        const beginning = previous.messages.findIndex(({ id }) => id === next.messages[0]?.id);
        if (beginning < 0) return next;
        return { ...next, messages: [...previous.messages.slice(0, beginning), ...next.messages],
          hasMore: beginning > 0 ? previous.hasMore : next.hasMore };
      });
    }).catch((failure) => { if (!cancelled) setRoomError(failureText(failure)); });
    return () => { cancelled = true; };
  }, [selected, transport, revision]);

  useLayoutEffect(() => {
    const history = transcript.current;
    if (!active || !history) return;
    if (holdScroll.current?.roomId === selected) {
      const { top, height } = holdScroll.current;
      history.scrollTop = top + history.scrollHeight - height;
      holdScroll.current = null;
    } else if (nearEnd) {
      history.scrollTop = history.scrollHeight;
    }
  }, [active?.messages.length, selected, pending, roomVisible]);

  useEffect(() => {
    if (!active || !focusRoom.current || !roomVisible) return;
    focusRoom.current = false;
    if (window.matchMedia('(max-width: 690px)').matches) title.current?.focus();
  }, [active?.room.id, roomVisible, selected]);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 690px)').matches;
    if (!last || !nearEnd || !pageVisible || (mobile && !roomVisible) || readMarker.current.get(selected) === last.id) return;
    readMarker.current.set(selected, last.id);
    transport.call(`${roomPath(selected)}/read`, 'POST', { messageId: last.id }).catch(() => {
      if (readMarker.current.get(selected) === last.id) readMarker.current.delete(selected);
    });
  }, [last?.id, nearEnd, roomVisible, pageVisible, selected, transport, revision]);

  function selectRoom(id: string) {
    focusRoom.current = true;
    firstRoom.current = undefined;
    holdScroll.current = null;
    setNearEnd(true);
    setRoomError('');
    setHistoryError('');
    setSelected(id);
    setRoomVisible(true);
    setDetailsMode('auto');
  }

  function backToRooms() {
    setRoomVisible(false);
    requestAnimationFrame(() => listSearch.current?.focus());
  }

  function showCreate() {
    setCreateOpen(true);
    createDialog.current?.showModal();
  }

  function closeDetails() {
    setDetailsMode('closed');
    detailsButton.current?.focus();
  }

  function updateDraft(next: Draft) {
    setDrafts((previous) => ({ ...previous, [selected]: next }));
    if (!next.text.trim()) return;
    const timestamp = Date.now();
    if (typingStamp.current.roomId === selected && timestamp - typingStamp.current.timestamp < 2_000) return;
    typingStamp.current = { roomId: selected, timestamp };
    void transport.call(`${roomPath(selected)}/typing`, 'POST', {}).catch(() => {});
  }

  async function send(to: string, item: Pending) {
    const { key, body, replyToId } = item;
    setPending((previous) => ({ ...previous, [to]: { key, body, replyToId } }));
    try {
      await transport.call(`${roomPath(to)}/messages`, 'POST', { key, body, ...(replyToId && { replyToId }) });
      setPending((previous) => {
        const next = { ...previous };
        delete next[to];
        return next;
      });
      refresh();
    } catch (failure) {
      setPending((previous) => ({ ...previous, [to]: { key, body, replyToId, failed: failureText(failure) } }));
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !draft.text.trim() || currentPending) return;
    const item = { key: crypto.randomUUID(), body: draft.text.trim(), replyToId: draft.reply?.id };
    setDrafts((previous) => ({ ...previous, [selected]: emptyDraft }));
    setNearEnd(true);
    void send(selected, item);
  }

  function removePending() {
    setPending((previous) => {
      const next = { ...previous };
      delete next[selected];
      return next;
    });
  }

  async function loadOlder() {
    const oldest = active?.messages[0];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    setHistoryError('');
    try {
      const page = await transport.call<ChatRoomDetail>(`${roomPath(selected)}?before=${encodeURIComponent(oldest.id)}`);
      const history = transcript.current;
      if (history) holdScroll.current = { roomId: selected, top: history.scrollTop, height: history.scrollHeight };
      setDetail((previous) => {
        if (previous?.room.id !== selected) return previous;
        const known = new Set(previous.messages.map(({ id }) => id));
        return { ...previous, hasMore: page.hasMore, messages: [...page.messages.filter(({ id }) => !known.has(id)), ...previous.messages] };
      });
    } catch (failure) { setHistoryError(failureText(failure)); }
    finally { setLoadingOlder(false); }
  }

  function jumpToLatest() {
    const history = transcript.current;
    if (history) history.scrollTop = history.scrollHeight;
    setNearEnd(true);
  }

  const roomList = (kind: ChatRoom['kind']) => rooms.filter((room) => room.kind === kind).map((room) => (
    <button key={room.id} className="relay-room-row" type="button" aria-label={room.name} aria-current={room.id === selected ? 'true' : undefined}
      aria-description={room.unread ? `${room.unread} unread` : undefined} onClick={() => selectRoom(room.id)}>
      <RoomMark room={room} />
      <span className="relay-room-text"><strong>{room.name}</strong><small>{room.preview ?? 'No messages yet'}</small></span>
      {room.unread > 0 && <span className="relay-unread" aria-hidden="true">{room.unread > 99 ? '99+' : room.unread}</span>}
    </button>
  ));

  return <div className="relayroom" data-panel={roomVisible ? 'room' : 'rooms'} data-details={detailsMode}>
    <aside className="relay-sidebar" aria-label="Conversations">
      <div className="relay-brand"><span className="relay-brand-mark" aria-hidden="true" /><span>Relayroom</span></div>
      <div className="relay-roster-heading"><div><h2>Conversations</h2>{unreadTotal > 0 && <small>{unreadTotal} unread</small>}</div>
        <button className="relay-create-button" type="button" aria-label="New conversation" title="New conversation" onClick={showCreate} disabled={!index}>+</button>
      </div>
      <label className="relay-search"><span aria-hidden="true" /><input ref={listSearch} type="search" aria-label="Search conversations" placeholder="Search conversations" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <nav className="relay-roster" aria-label="Chat rooms">
        {loadingError && <p className="relay-error" role="alert">{loadingError} <button type="button" onClick={refresh}>Try again</button></p>}
        {!index && !loadingError && <p role="status" className="relay-muted">Loading conversations…</p>}
        {rooms.some(({ kind }) => kind === 'channel') && <div className="relay-room-group"><h3>Channels</h3>{roomList('channel')}</div>}
        {rooms.some(({ kind }) => kind === 'direct') && <div className="relay-room-group"><h3>Direct messages</h3>{roomList('direct')}</div>}
        {index && !rooms.length && <p className="relay-muted">{filter ? 'No conversations match your search.' : 'Your conversations will appear here.'}</p>}
      </nav>
      <div className="relay-self">
        {index && <><Avatar name={index.self.name} /><div><strong>{index.self.name}</strong>
          <span className="relay-connection" data-online={connected}>{connected ? 'Live connection' : 'Connecting…'}</span></div></>}
      </div>
    </aside>
    <section className="relay-conversation" aria-label="Current conversation">
      {active ? <>
        <header className="relay-room-header">
          <button className="relay-back" type="button" aria-label="Back to conversations" onClick={backToRooms}>←</button>
          <RoomMark room={active.room} />
          <div className="relay-room-heading"><h2 ref={title} tabIndex={-1}>{active.room.name}</h2><p>{active.room.kind === 'direct' ? 'Direct message' : `Private channel · ${active.members.length} ${active.members.length === 1 ? 'member' : 'members'}`}</p></div>
          <span className="relay-live" data-online={connected}>{connected ? 'Live' : 'Reconnecting'}</span>
          <button ref={detailsButton} className="relay-details-button" type="button" aria-controls="relay-room-details" aria-expanded={detailsVisible} onClick={() => {
            if (detailsVisible) closeDetails();
            else { setDetailsMode('open'); requestAnimationFrame(() => detailsClose.current?.focus()); }
          }}>Details</button>
        </header>
        {roomError && <p className="relay-error relay-room-feedback" role="alert">{roomError} <button type="button" onClick={refresh}>Try again</button></p>}
        <div className="relay-thread" ref={transcript} tabIndex={0} aria-label="Message history" onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          setNearEnd(scrollHeight - scrollTop - clientHeight < 90);
        }}>
          {!active.messages.length && <div className="relay-thread-empty"><RoomMark room={active.room} /><h3>{active.room.name}</h3>
            <p>Start the conversation with a message.</p></div>}
          {active.hasMore && <button className="relay-load-more" type="button" disabled={loadingOlder} onClick={() => void loadOlder()}>{loadingOlder ? 'Loading…' : 'Load earlier messages'}</button>}
          {historyError && <p role="alert" className="relay-error">{historyError}</p>}
          <div role="log" aria-label="Messages" aria-live="polite" aria-relevant="additions"><ol className="relay-messages">
            {active.messages.map((message, position) => {
              const previous = active.messages[position - 1];
              const startsDay = !previous || dateKey(previous.createdAt) !== dateKey(message.createdAt);
              const own = message.authorId === index?.self.id;
              return <Fragment key={message.id}>
                {startsDay && <li className="relay-date-divider" aria-label={day.format(new Date(message.createdAt))}><time dateTime={message.createdAt}>{day.format(new Date(message.createdAt))}</time></li>}
                <li className="relay-message" data-own={own}>
                  <Avatar name={message.authorName} />
                  <div className="relay-message-content"><div className="relay-message-meta"><strong>{own ? 'You' : message.authorName}</strong>
                    <time dateTime={message.createdAt}>{shortTime(message.createdAt)}</time></div>
                    <div className="relay-bubble">{message.replyTo && <blockquote><strong>{message.replyTo.authorName}</strong><span>{message.replyTo.body}</span></blockquote>}
                      <p>{message.body}</p></div>
                  </div>
                  <button className="relay-reply-button" type="button" title={`Reply to ${message.authorName}`} onClick={() => {
                    setDrafts((previousDrafts) => ({ ...previousDrafts, [selected]: { ...draft, reply: message } }));
                    composer.current?.focus();
                  }}>Reply</button>
                </li>
              </Fragment>;
            })}
            {currentPending && <li className="relay-message relay-pending" data-own="true"><Avatar name={index?.self.name ?? 'You'} />
              <div className="relay-message-content"><div className="relay-message-meta"><strong>You</strong><span>{currentPending.failed ? 'Unsent' : 'Sending…'}</span></div>
                <div className="relay-bubble"><p>{currentPending.body}</p></div>
                {currentPending.failed && <div className="relay-pending-actions"><p role="alert">{currentPending.failed}</p>
                  <button type="button" onClick={() => void send(selected, currentPending)}>Retry</button>
                  <button type="button" onClick={removePending}>Discard</button></div>}
              </div>
            </li>}
          </ol></div>
        </div>
        {!nearEnd && <button className="relay-to-latest" type="button" onClick={jumpToLatest}>↓ Latest messages</button>}
        <div className="relay-composer-wrap">
          <p className="relay-typing" role="status">{active.typing.length > 0 ? `${active.typing.join(', ')} ${active.typing.length === 1 ? 'is' : 'are'} typing…` : ''}</p>
          <form className="relay-composer" onSubmit={submit}>
            {draft.reply && <div className="relay-composer-reply"><div><strong>Replying to {draft.reply.authorName}</strong><p>{draft.reply.body}</p></div>
              <button type="button" aria-label="Cancel reply" onClick={() => updateDraft({ text: draft.text })}>×</button></div>}
            <div className="relay-composer-row"><textarea ref={composer} name="message" rows={2} value={draft.text} maxLength={1600} aria-label="Message"
              placeholder={active.room.kind === 'channel' ? `Message #${active.room.name}` : `Message ${active.room.name}`}
              onChange={(event) => updateDraft({ ...draft, text: event.target.value })}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
              <button type="submit" className="relay-primary relay-send" aria-label="Send message" disabled={!draft.text.trim() || Boolean(currentPending)}>Send <span aria-hidden="true">↗</span></button>
            </div>
          </form>
          <p className="relay-keyboard-hint">{draft.text.length > 1200 && <strong>{1600 - draft.text.length} characters left · </strong>}Enter to send <span>·</span> Shift+Enter for a new line</p>
        </div>
      </> : <div className="relay-start">
        {roomVisible && <button className="relay-back" type="button" onClick={backToRooms}>← Conversations</button>}
        <span className="relay-brand-mark" aria-hidden="true" />
        <h2>{selected ? 'Opening conversation…' : 'Make room for a conversation.'}</h2>
        {roomError ? <p role="alert" className="relay-error">{roomError} <button type="button" onClick={refresh}>Try again</button></p>
          : !selected && <><p>Start a private channel or send a direct message.</p><button className="relay-primary" type="button" disabled={!index} onClick={showCreate}>Start a conversation</button></>}
      </div>}
    </section>
    {active && <aside id="relay-room-details" className="relay-details" aria-label="Conversation details" onKeyDown={(event) => {
      if (event.key === 'Escape') closeDetails();
    }}>
      <div className="relay-details-heading"><h2>Room details</h2><button ref={detailsClose} type="button" aria-label="Close details" onClick={closeDetails}>×</button></div>
      <div className="relay-details-room"><RoomMark room={active.room} /><strong>{active.room.name}</strong>
        <span>{active.room.kind === 'direct' ? 'Direct message' : 'Private channel'}</span></div>
      <h3>Members <span>{active.members.length}</span></h3>
      <ul>{active.members.map((member) => <li key={member.id}><Avatar name={member.name} /><strong>{member.name}{member.id === index?.self.id && <small> (you)</small>}</strong></li>)}</ul>
    </aside>}
    <dialog className="relay-create-dialog" ref={createDialog} aria-labelledby="relay-create-title" onClose={() => setCreateOpen(false)}>
      <header><h2 id="relay-create-title">New conversation</h2><button type="button" aria-label="Close new conversation" onClick={() => createDialog.current?.close()}>×</button></header>
      {createOpen && <ConversationForm people={index?.people.filter(({ id }) => id !== index.self.id) ?? []} transport={transport}
        created={(id) => { createDialog.current?.close(); selectRoom(id); refresh(); }} />}
    </dialog>
  </div>;
}
