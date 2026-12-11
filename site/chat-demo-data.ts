import type { ChatIndex, ChatMessage, ChatPerson, ChatRoomDetail, ChatTransport } from '../chat/workspace';

export const demoPeople = [
  { id: 'maya', name: 'Maya Chen' },
  { id: 'noah', name: 'Noah Patel' },
  { id: 'lena', name: 'Lena Park' },
] as const satisfies readonly ChatPerson[];

type DemoRoom = { id: string; name: string; kind: 'channel' | 'direct'; members: string[]; createdAt: string };
type StoredMessage = ChatMessage & { roomId: string };
type Seen = { roomId: string; personId: string; messageId: string; createdAt: string };
type Typing = { roomId: string; personId: string; updatedAt: number; expiresAt: number };
type Update = { rooms?: DemoRoom[]; messages?: StoredMessage[]; seen?: Seen[]; typing?: Typing[] };
type WireMessage = { type: 'hello' } | { type: 'update'; generation: string; update: Update };

const LIMIT = 50;
const date = (ms: number) => new Date(ms).toISOString();
const pair = (room: string, user: string) => `${room}/${user}`;
const person = (id: string) => demoPeople.find((member) => member.id === id);
const chronological = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
const seenOrder = (a: Seen, b: Seen) => a.createdAt.localeCompare(b.createdAt) || a.messageId.localeCompare(b.messageId);

function samples(started: number): Update {
  const at = (minutes: number) => date(started - minutes * 60_000);
  const members = demoPeople.map(({ id }) => id);
  const rooms: DemoRoom[] = [
    { id: 'design-studio', name: 'Design studio', kind: 'channel', members, createdAt: at(540) },
    { id: 'launch-room', name: 'Launch room', kind: 'channel', members: ['maya', 'noah'], createdAt: at(540) },
    { id: 'watercooler', name: 'Watercooler', kind: 'channel', members, createdAt: at(540) },
    { id: 'direct-lena-maya', name: '', kind: 'direct', members: ['lena', 'maya'], createdAt: at(540) },
  ];
  function message(id: string, roomId: string, authorId: string, body: string, minutes: number, reply?: ChatMessage): StoredMessage {
    return { id, roomId, authorId, authorName: person(authorId)!.name, body, createdAt: at(minutes),
      replyTo: reply ? { id: reply.id, authorName: reply.authorName, body: reply.body } : null };
  }
  const question = message('studio-3', 'design-studio', 'noah', 'Should the compact layout keep the date separators?', 44);
  return { rooms, messages: [
    message('studio-1', 'design-studio', 'lena', 'Morning! The new conversation layout is ready for a quick pass.', 71),
    message('studio-2', 'design-studio', 'maya', 'I’m checking keyboard navigation and mobile spacing before we call it done.', 56),
    question,
    message('studio-4', 'design-studio', 'maya', 'Yes, they make it easier to find where you stopped reading.', 40, question),
    message('studio-5', 'design-studio', 'lena', 'Perfect. I’ll bring the updated screens to our next walkthrough.', 18),
    message('launch-1', 'launch-room', 'noah', 'Launch checklist is ready. Let’s confirm the demo and handoff before the review.', 115),
    message('launch-2', 'launch-room', 'maya', 'The account flows passed. I’ll take one more look at reconnect behavior.', 87),
    message('water-1', 'watercooler', 'noah', 'Anyone have a good playlist for a late-afternoon focus block?', 209),
    message('water-2', 'watercooler', 'lena', 'Try a quiet instrumental mix. It’s been on repeat here all week.', 179),
    message('private-1', 'direct-lena-maya', 'lena', 'Thanks for looking over the mobile screens earlier!', 148),
  ] };
}

export function createChatDemo(session: string, started: number) {
  const rooms = new Map<string, DemoRoom>();
  const messages = new Map<string, StoredMessage>();
  const readMarkers = new Map<string, Seen>();
  const typingMarkers = new Map<string, Typing>();
  const listeners = new Set<() => void>();
  const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(`relayroom-demo-v1:${session}`);
  let generation = '';
  let typingTimer: number | undefined;

  function notify() {
    for (const listener of listeners) listener();
  }

  function scheduleTyping() {
    window.clearTimeout(typingTimer);
    const now = Date.now();
    let next = Infinity;
    for (const { expiresAt } of typingMarkers.values()) if (expiresAt > now && expiresAt < next) next = expiresAt;
    if (Number.isFinite(next)) typingTimer = window.setTimeout(() => { notify(); scheduleTyping(); }, next - now);
  }

  function apply(update: Update) {
    let changed = false;
    for (const room of update.rooms ?? []) {
      const previous = rooms.get(room.id);
      if (previous && previous.createdAt <= room.createdAt) continue;
      rooms.set(room.id, room);
      changed = true;
    }
    for (const message of update.messages ?? []) {
      if (messages.has(message.id)) continue;
      messages.set(message.id, message);
      changed = true;
    }
    for (const marker of update.seen ?? []) {
      const key = pair(marker.roomId, marker.personId);
      const previous = readMarkers.get(key);
      if (previous && seenOrder(marker, previous) <= 0) continue;
      readMarkers.set(key, marker);
      changed = true;
    }
    for (const marker of update.typing ?? []) {
      const key = pair(marker.roomId, marker.personId);
      const previous = typingMarkers.get(key);
      if (previous && (previous.updatedAt > marker.updatedAt
        || (previous.updatedAt === marker.updatedAt && previous.expiresAt <= marker.expiresAt))) continue;
      typingMarkers.set(key, marker);
      changed = true;
    }
    return changed;
  }

  function resetState() {
    rooms.clear();
    messages.clear();
    readMarkers.clear();
    typingMarkers.clear();
    apply(samples(started));
  }

  function publish(update: Update) {
    if (!apply(update)) return;
    channel?.postMessage({ type: 'update', generation, update } satisfies WireMessage);
    notify();
    scheduleTyping();
  }

  resetState();
  if (channel) {
    channel.onmessage = ({ data }: MessageEvent<WireMessage>) => {
      if (data.type === 'hello') {
        channel.postMessage({ type: 'update', generation, update: {
          rooms: [...rooms.values()], messages: [...messages.values()], seen: [...readMarkers.values()], typing: [...typingMarkers.values()],
        } } satisfies WireMessage);
        return;
      }
      if (data.type !== 'update' || data.generation < generation) return;
      const reset = data.generation > generation;
      if (reset) { generation = data.generation; resetState(); }
      if (apply(data.update) || reset) { notify(); scheduleTyping(); }
    };
    channel.postMessage({ type: 'hello' } satisfies WireMessage);
  }

  const roomMessages = (id: string) => [...messages.values()].filter((message) => message.roomId === id).sort(chronological);
  const details = (room: DemoRoom, self: ChatPerson) => ({
    id: room.id, kind: room.kind,
    name: room.kind === 'direct' ? person(room.members.find((id) => id !== self.id) ?? '')?.name ?? 'Direct message' : room.name,
  });
  const roomFor = (id: string, userId: string) => {
    const room = rooms.get(id);
    if (!room?.members.includes(userId)) throw new Error('This conversation is unavailable.');
    return room;
  };

  function dispatch(self: ChatPerson, path: string, method: string, body: unknown): unknown {
    const url = new URL(path, 'https://demo.invalid/');
    if (method === 'GET' && url.pathname === '/chat') {
      const available = [...rooms.values()].filter((room) => room.members.includes(self.id)).map((room) => {
        const history = roomMessages(room.id);
        const latest = history.at(-1);
        const marker = readMarkers.get(pair(room.id, self.id));
        const unread = history.filter((entry) => entry.authorId !== self.id && (!marker || seenOrder({
          roomId: room.id, personId: self.id, messageId: entry.id, createdAt: entry.createdAt,
        }, marker) > 0)).length;
        return { ...details(room, self), preview: latest?.body.slice(0, 120) ?? null, updatedAt: latest?.createdAt ?? room.createdAt, unread };
      }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
      return { self, rooms: available, people: demoPeople.filter((member) => member.id !== self.id) } satisfies ChatIndex;
    }
    if (method === 'POST' && url.pathname === '/chat/rooms') {
      const input = body as { kind: DemoRoom['kind']; name?: string; memberIds: string[] };
      const others = [...new Set(input.memberIds)].filter((id) => id !== self.id);
      const name = input.name?.trim() ?? '';
      if (others.some((id) => !person(id)) || (input.kind === 'direct' ? others.length !== 1 : (!name || name.length > 64))) {
        throw new Error('Choose valid members and a room name.');
      }
      const members = [self.id, ...others].sort();
      const id = input.kind === 'direct' ? `direct-${members.join('-')}` : crypto.randomUUID();
      if (!rooms.has(id)) publish({ rooms: [{ id, name, kind: input.kind, members, createdAt: date(Date.now()) }] });
      return { id };
    }

    const route = /^\/chat\/rooms\/([^/]+)(?:\/(messages|read|typing))?$/.exec(url.pathname);
    if (!route) throw new Error('This action is unavailable in the demo.');
    const room = roomFor(decodeURIComponent(route[1]), self.id);
    const action = route[2];
    if (method === 'GET' && !action) {
      const history = roomMessages(room.id);
      const before = url.searchParams.get('before');
      const end = before ? history.findIndex((entry) => entry.id === before) : history.length;
      if (end < 0) throw new Error('This message is unavailable.');
      return { room: details(room, self), members: room.members.map((id) => person(id)!),
        messages: history.slice(Math.max(0, end - LIMIT), end).map(({ roomId: _roomId, ...message }) => message), hasMore: end > LIMIT,
        typing: [...typingMarkers.values()].filter((entry) => entry.roomId === room.id && entry.personId !== self.id && entry.expiresAt > Date.now())
          .map(({ personId }) => person(personId)!.name),
      } satisfies ChatRoomDetail;
    }
    if (method === 'POST' && action === 'messages') {
      const input = body as { key: string; body: string; replyToId?: string };
      const text = input.body.trim();
      if (!text || text.length > 1600) throw new Error('Messages can contain up to 1,600 characters.');
      const id = `${room.id}:${self.id}:${input.key}`;
      const original = messages.get(id);
      if (original) {
        if (original.body !== text || original.replyTo?.id !== input.replyToId) throw new Error('This send key already belongs to another message.');
        return { id };
      }
      const reply = input.replyToId ? messages.get(input.replyToId) : undefined;
      if (input.replyToId && reply?.roomId !== room.id) throw new Error('This reply is unavailable.');
      const now = Date.now();
      publish({ messages: [{ id, roomId: room.id, authorId: self.id, authorName: self.name, body: text, createdAt: date(now),
        replyTo: reply ? { id: reply.id, authorName: reply.authorName, body: reply.body } : null }],
      typing: [{ roomId: room.id, personId: self.id, updatedAt: now, expiresAt: now }] });
      return { id };
    }
    if (method === 'POST' && action === 'read') {
      const marker = messages.get((body as { messageId: string }).messageId);
      if (marker?.roomId !== room.id) throw new Error('This message is unavailable.');
      publish({ seen: [{ roomId: room.id, personId: self.id, messageId: marker.id, createdAt: marker.createdAt }] });
      return { ok: true };
    }
    if (method === 'POST' && action === 'typing') {
      const now = Date.now();
      publish({ typing: [{ roomId: room.id, personId: self.id, updatedAt: now, expiresAt: now + 5_000 }] });
      return { ok: true };
    }
    throw new Error('This action is unavailable in the demo.');
  }

  return {
    linkedTabs: Boolean(channel),
    teammate(roomId: string, personId: string) {
      const afterSelf = demoPeople.findIndex(({ id }) => id === personId) + 1;
      const choices = [...demoPeople.slice(afterSelf), ...demoPeople.slice(0, afterSelf - 1)];
      const invited = choices.find(({ id }) => rooms.get(roomId)?.members.includes(id));
      return invited ? { personId: invited.id, roomId } : { personId: choices[0].id };
    },
    transport(self: ChatPerson): ChatTransport {
      return {
        async call<T>(path: string, method = 'GET', body?: unknown) {
          return structuredClone(dispatch(self, path, method, body)) as T;
        },
        subscribe(onChange, onStatus) {
          listeners.add(onChange);
          onStatus(true);
          return () => { listeners.delete(onChange); };
        },
      };
    },
    reset() {
      const previous = Number.parseInt(generation, 10) || 0;
      generation = `${Math.max(Date.now(), previous + 1)}-${crypto.randomUUID()}`;
      resetState();
      channel?.postMessage({ type: 'update', generation, update: {} } satisfies WireMessage);
      notify();
      scheduleTyping();
    },
    close() {
      channel?.close();
      window.clearTimeout(typingTimer);
      listeners.clear();
    },
  };
}
