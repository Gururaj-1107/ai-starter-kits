CREATE TABLE staff_roles (
 user_id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('author','chair','reviewer'))
);
CREATE TABLE IF NOT EXISTS proposals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), author_id TEXT NOT NULL,
 title TEXT NOT NULL, abstract TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS proposal_reviews (
 proposal_id UUID NOT NULL REFERENCES proposals(id), reviewer_id TEXT NOT NULL,
 score INTEGER CHECK (score BETWEEN 1 AND 5), feedback TEXT, reviewed_at TIMESTAMPTZ,
 PRIMARY KEY(proposal_id,reviewer_id)
);
CREATE INDEX IF NOT EXISTS assigned_proposals ON proposal_reviews(reviewer_id,proposal_id);
