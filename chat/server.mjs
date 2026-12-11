import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { transaction } from '../ops/database.mjs';
import { Failure, input, serve } from '../ops/server.mjs';

const roomId = z.uuid().transform((id) => id.toLowerCase());
const messageId = roomId;
const text = (minimum, maximum) => z.string().trim().min(minimum).max(maximum)
  .refine((value) => value.isWellFormed() && !value.includes('\0'));
const participants = z.array(text(1, 128)).max(23);
const newRoom = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('channel'), name: text(1, 64), memberIds: participants }),
  z.strictObject({ kind: z.literal('direct'), name: text(0, 64).optional(), memberIds: participants }),
]);
const newMessage = z.strictObject({ key: roomId, body: text(1, 1600), replyToId: messageId.optional() });
const readMarker = z.strictObject({ messageId });
const history = z.strictObject({ before: messageId.optional() });
const pageSize = 50;
const roomFields = `r.id, r.kind, COALESCE(r.name, counterpart.name, 'Former member') AS name`;
const counterpart = `LEFT JOIN "user" counterpart ON counterpart.id = CASE WHEN r.direct_left = $1 THEN r.direct_right ELSE r.direct_left END`;

async function visibleRoom(db, userId, id, lock = false) {
  const { rows: [room] } = await db.query(`SELECT ${roomFields} FROM chat_rooms r
    JOIN chat_members self ON self.room_id = r.id AND self.user_id = $1
    ${counterpart} WHERE r.id = $2 ${lock ? 'FOR UPDATE OF r' : ''}`, [userId, id]);
  if (!room) throw new Failure(404, 'Conversation not found.');
  return room;
}

async function roomMembers(db, id) {
  const { rows } = await db.query(`SELECT m.user_id AS id, COALESCE(u.name, 'Former member') AS name FROM chat_members m
    LEFT JOIN "user" u ON u.id = m.user_id WHERE m.room_id = $1 ORDER BY name, id`, [id]);
  return rows;
}

async function roomMessage(db, id, message) {
  const { rows: [row] } = await db.query('SELECT sequence FROM chat_messages WHERE room_id = $1 AND id = $2', [id, message]);
  if (!row) throw new Failure(404, 'Message not found in this conversation.');
  return row;
}

function liveUpdates(auth) {
  const connections = new Map();
  let count = 0;

  function write(response, text) {
    if (!response.writableEnded && !response.destroyed && !response.write(text)) response.end();
  }

  function notify(memberIds) {
    for (const id of memberIds) {
      for (const response of connections.get(id) ?? []) write(response, 'event: change\ndata: {}\n\n');
    }
  }

  function open(req, res) {
    const { id } = res.locals.user;
    const active = connections.get(id) ?? new Set();
    if (count >= 128 || active.size >= 4) throw new Failure(429, 'Too many chat connections.');
    res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    active.add(res);
    connections.set(id, active);
    count++;
    let checking = false;
    const heartbeat = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const session = await auth.session(req.headers);
        if (session?.user.id !== id) return res.end();
        write(res, ': heartbeat\n\n');
      } catch {
        res.end();
      } finally {
        checking = false;
      }
    }, 15_000);
    heartbeat.unref();
    res.once('close', () => {
      clearInterval(heartbeat);
      active.delete(res);
      if (!active.size) connections.delete(id);
      count--;
    });
    res.flushHeaders();
    write(res, 'retry: 3000\nevent: change\ndata: {}\n\n');
  }

  return { open, notify };
}

function typingIndicators(notify) {
  const rooms = new Map();
  function clear(id, userId) {
    const active = rooms.get(id);
    clearTimeout(active?.get(userId));
    active?.delete(userId);
    if (!active?.size) rooms.delete(id);
  }
  function update(id, userId, members) {
    const active = rooms.get(id) ?? new Map();
    const previous = active.get(userId);
    clearTimeout(previous);
    const expiry = setTimeout(() => {
      clear(id, userId);
      notify(members.filter(({ id }) => id !== userId).map(({ id }) => id));
    }, 5000);
    expiry.unref();
    active.set(userId, expiry);
    rooms.set(id, active);
    if (!previous) notify(members.filter(({ id }) => id !== userId).map(({ id }) => id));
  }
  function names(id, userId, members) {
    const active = rooms.get(id);
    return members.filter((member) => member.id !== userId && active?.has(member.id)).map(({ name }) => name);
  }
  return { update, clear, names };
}

await serve('chat', fileURLToPath(new URL('migrations/001-chat.sql', import.meta.url)), (app, pool, auth) => {
  const { open, notify } = liveUpdates(auth);
  const typing = typingIndicators(notify);

  app.get('/api/chat', async (_req, res) => {
    const { id, name } = res.locals.user;
    const [{ rows: rooms }, { rows: people }] = await Promise.all([
      pool.query(`SELECT ${roomFields}, LEFT(recent.body, 120) AS preview, recent.created_at AS "updatedAt",
        (SELECT count(*)::int FROM chat_messages unread WHERE unread.room_id = r.id
          AND unread.sequence > self.last_read_sequence AND unread.author_id <> $1) AS unread
        FROM chat_members self JOIN chat_rooms r ON r.id = self.room_id ${counterpart}
        LEFT JOIN LATERAL (SELECT m.body, m.created_at FROM chat_messages m WHERE m.room_id = r.id ORDER BY m.sequence DESC LIMIT 1) recent ON true
        WHERE self.user_id = $1 ORDER BY COALESCE(recent.created_at, r.created_at) DESC, r.id`, [id]),
      pool.query('SELECT id, name FROM "user" WHERE id <> $1 ORDER BY name, id', [id]),
    ]);
    res.json({ self: { id, name }, rooms, people });
  });

  app.get('/api/chat/events', open);

  app.get('/api/chat/rooms/:id', async (req, res) => {
    const id = input(roomId, req.params.id);
    const { before } = input(history, req.query);
    const userId = res.locals.user.id;
    const room = await visibleRoom(pool, userId, id);
    const cursor = before ? (await roomMessage(pool, id, before)).sequence : null;
    const [members, { rows }] = await Promise.all([
      roomMembers(pool, id),
      pool.query(`SELECT m.id, m.author_id AS "authorId", COALESCE(author.name, 'Former member') AS "authorName",
        m.body, m.created_at AS "createdAt", CASE WHEN reply.id IS NOT NULL THEN json_build_object(
          'id', reply.id, 'authorName', COALESCE(reply_author.name, 'Former member'), 'body', reply.body) END AS "replyTo"
        FROM chat_messages m LEFT JOIN "user" author ON author.id = m.author_id
        LEFT JOIN chat_messages reply ON reply.room_id = m.room_id AND reply.id = m.reply_to_id
        LEFT JOIN "user" reply_author ON reply_author.id = reply.author_id
        WHERE m.room_id = $1 AND ($2::bigint IS NULL OR m.sequence < $2) ORDER BY m.sequence DESC LIMIT $3`, [id, cursor, pageSize + 1]),
    ]);
    res.json({ room, members, messages: rows.slice(0, pageSize).reverse(), typing: typing.names(id, userId, members), hasMore: rows.length > pageSize });
  });

  app.post('/api/chat/rooms', async (req, res) => {
    const userId = res.locals.user.id;
    const { kind, name, memberIds } = input(newRoom, req.body);
    const members = [...new Set([userId, ...memberIds])].sort();
    if (kind === 'direct' && members.length !== 2) throw new Failure(400, 'Choose one other participant.');
    const { id, created } = await transaction(pool, async (db) => {
      const accounts = await db.query('SELECT id FROM "user" WHERE id = ANY($1::text[])', [members]);
      if (accounts.rowCount !== members.length) throw new Failure(404, 'One or more participants are unavailable.');
      let room;
      if (kind === 'channel') {
        ({ rows: [room] } = await db.query("INSERT INTO chat_rooms (kind, name) VALUES ('channel', $1) RETURNING id", [name]));
      } else {
        ({ rows: [room] } = await db.query(`INSERT INTO chat_rooms (kind, direct_left, direct_right) VALUES ('direct', $1, $2)
          ON CONFLICT (direct_left, direct_right) DO NOTHING RETURNING id`, members));
        if (!room) {
          const { rows: [existing] } = await db.query('SELECT id FROM chat_rooms WHERE direct_left = $1 AND direct_right = $2', members);
          return { id: existing.id, created: false };
        }
      }
      await db.query('INSERT INTO chat_members (room_id, user_id) SELECT $1, unnest($2::text[])', [room.id, members]);
      return { id: room.id, created: true };
    });
    if (created) notify(members);
    res.status(created ? 201 : 200).json({ id });
  });

  app.post('/api/chat/rooms/:id/messages', async (req, res) => {
    const id = input(roomId, req.params.id);
    const { key, body, replyToId = null } = input(newMessage, req.body);
    const userId = res.locals.user.id;
    const { message, recipients, created } = await transaction(pool, async (db) => {
      // Serialize inserts within a room so a read cursor cannot skip a slower uncommitted message.
      await visibleRoom(db, userId, id, true);
      const { rows: [previous] } = await db.query(`SELECT id, body, reply_to_id AS "replyToId"
        FROM chat_messages WHERE room_id = $1 AND author_id = $2 AND client_key = $3`, [id, userId, key]);
      if (previous) {
        if (previous.body !== body || previous.replyToId !== replyToId) throw new Failure(409, 'This send key belongs to a different message.');
        return { message: previous, created: false };
      }
      if (replyToId) await roomMessage(db, id, replyToId);
      const { rows: [message] } = await db.query(`INSERT INTO chat_messages (room_id, author_id, client_key, body, reply_to_id)
        VALUES ($1, $2, $3, $4, $5) RETURNING id`, [id, userId, key, body, replyToId]);
      const members = await roomMembers(db, id);
      return { message, recipients: members.map(({ id }) => id), created: true };
    });
    if (created) {
      typing.clear(id, userId);
      notify(recipients);
    }
    res.status(created ? 201 : 200).json({ id: message.id });
  });

  app.post('/api/chat/rooms/:id/read', async (req, res) => {
    const id = input(roomId, req.params.id);
    const { messageId } = input(readMarker, req.body);
    const userId = res.locals.user.id;
    await visibleRoom(pool, userId, id);
    const { sequence } = await roomMessage(pool, id, messageId);
    const recorded = await pool.query(`UPDATE chat_members SET last_read_sequence = $3
      WHERE room_id = $1 AND user_id = $2 AND last_read_sequence < $3`, [id, userId, sequence]);
    if (recorded.rowCount) notify([userId]);
    res.json({ read: true });
  });

  app.post('/api/chat/rooms/:id/typing', async (req, res) => {
    const id = input(roomId, req.params.id);
    input(z.strictObject({}), req.body);
    const userId = res.locals.user.id;
    await visibleRoom(pool, userId, id);
    typing.update(id, userId, await roomMembers(pool, id));
    res.json({ typing: true });
  });
}, { bodyLimit: '12kb' });
