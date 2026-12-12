CREATE TABLE community_creators (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

INSERT INTO community_creators (id, owner_id, name)
SELECT lower(hex(randomblob(16))), owner_id, author
FROM (
  SELECT l.owner_id, l.author,
    ROW_NUMBER() OVER (PARTITION BY l.owner_id ORDER BY s.updated_at, s.id) AS approval_number
  FROM community_submissions s JOIN community_listings l ON l.id = s.listing_id
  WHERE s.status = 'published'
)
WHERE approval_number = 1;

CREATE TRIGGER community_create_creator
AFTER UPDATE OF status ON community_submissions
WHEN NEW.status = 'published' AND OLD.status = 'pending'
BEGIN
  INSERT INTO community_creators (id, owner_id, name)
  SELECT lower(hex(randomblob(16))), l.owner_id, l.author
  FROM community_listings l WHERE l.id = NEW.listing_id
  ON CONFLICT(owner_id) DO NOTHING;
END;
