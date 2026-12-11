WITH account AS (
  SELECT id, md5('starter-kits:chat:sample:' || id)::uuid AS room_id FROM "user"
  WHERE id = current_setting('chat.demo_account_id', true)
), room AS (
  INSERT INTO chat_rooms (id, kind, name)
  SELECT room_id, 'channel', 'Field notes' FROM account
  ON CONFLICT (id) DO NOTHING
  RETURNING id
), membership AS (
  INSERT INTO chat_members (room_id, user_id)
  SELECT room.id, account.id FROM room CROSS JOIN account
  RETURNING room_id, user_id
)
INSERT INTO chat_messages (room_id, author_id, client_key, body)
SELECT room_id, user_id, gen_random_uuid(), entry.body FROM membership
CROSS JOIN (VALUES (1, 'This is your private sample channel. You can post a note or reply to either sample message.'),
  (2, 'To try a live conversation, create a direct room with a second registered account.')) AS entry(position, body)
ORDER BY entry.position;
