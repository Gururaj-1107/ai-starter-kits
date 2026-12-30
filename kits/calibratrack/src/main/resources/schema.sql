CREATE TABLE IF NOT EXISTS inspections (
 id BIGSERIAL PRIMARY KEY, unit TEXT NOT NULL, inspected DATE NOT NULL,
 due DATE NOT NULL, result TEXT NOT NULL CHECK (result IN ('pass','fail')),
 UNIQUE (unit, inspected)
);
