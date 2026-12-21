CREATE TABLE IF NOT EXISTS suppliers (
    code TEXT PRIMARY KEY, name TEXT NOT NULL
);
INSERT INTO suppliers VALUES ('N','North Mills'),('W','West Co-op') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS lots (
    code TEXT PRIMARY KEY, supplier TEXT NOT NULL REFERENCES suppliers(code),
    product TEXT NOT NULL, recall TEXT, recalled_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS shipments (
    lot TEXT REFERENCES lots(code), site TEXT, units INTEGER CHECK(units>0),
    PRIMARY KEY(lot,site)
);
