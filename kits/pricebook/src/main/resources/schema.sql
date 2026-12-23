CREATE TABLE IF NOT EXISTS prices(
    sku VARCHAR(32) NOT NULL,
    effective DATE NOT NULL,
    cents INTEGER NOT NULL CHECK(cents > 0),
    PRIMARY KEY(sku, effective)
);
