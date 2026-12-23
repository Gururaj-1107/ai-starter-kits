CREATE TABLE IF NOT EXISTS workspaces (
    name TEXT PRIMARY KEY,
    quota INTEGER NOT NULL DEFAULT 100 CHECK(quota >= 0)
);
CREATE TABLE IF NOT EXISTS holds (
    workspace TEXT NOT NULL REFERENCES workspaces(name),
    id TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    seconds INTEGER NOT NULL CHECK(seconds BETWEEN 1 AND 86400),
    expires TIMESTAMPTZ NOT NULL,
    committed BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY(workspace,id)
);
