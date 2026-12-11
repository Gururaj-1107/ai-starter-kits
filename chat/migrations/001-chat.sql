CREATE TABLE chat_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('channel', 'direct')),
  name text,
  direct_left text,
  direct_right text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (direct_left, direct_right),
  CHECK ((kind = 'channel' AND name IS NOT NULL AND length(name) BETWEEN 1 AND 64
    AND direct_left IS NULL AND direct_right IS NULL)
    OR (kind = 'direct' AND name IS NULL AND direct_left IS NOT NULL AND direct_right IS NOT NULL
    AND direct_left <> direct_right))
);

CREATE TABLE chat_members (
  room_id uuid NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  last_read_sequence bigint NOT NULL DEFAULT 0 CHECK (last_read_sequence >= 0),
  PRIMARY KEY (room_id, user_id)
);
CREATE INDEX chat_members_by_user ON chat_members(user_id, room_id);

CREATE TABLE chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  room_id uuid NOT NULL,
  author_id text NOT NULL,
  client_key uuid NOT NULL,
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 1600),
  reply_to_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (room_id, id),
  UNIQUE (room_id, author_id, client_key),
  FOREIGN KEY (room_id, author_id) REFERENCES chat_members(room_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (room_id, reply_to_id) REFERENCES chat_messages(room_id, id)
);
CREATE INDEX chat_messages_by_room ON chat_messages(room_id, sequence DESC);
