CREATE TABLE IF NOT EXISTS accounts (
  code TEXT PRIMARY KEY
);
INSERT INTO accounts VALUES ('Cash'),('Revenue'),('Expense') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  debit TEXT NOT NULL REFERENCES accounts(code),
  credit TEXT NOT NULL REFERENCES accounts(code),
  cents INTEGER NOT NULL CHECK(cents>0),
  reversal TEXT UNIQUE REFERENCES entries(id),
  CHECK(debit<>credit AND id IS DISTINCT FROM reversal)
);
