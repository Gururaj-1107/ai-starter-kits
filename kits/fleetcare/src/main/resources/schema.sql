CREATE TABLE IF NOT EXISTS fleet(
 plate TEXT PRIMARY KEY, mileage INT NOT NULL, serviced INT NOT NULL, interval_km INT NOT NULL);
CREATE TABLE IF NOT EXISTS visits(
 plate TEXT REFERENCES fleet(plate), day DATE, mileage INT, completed BOOLEAN DEFAULT FALSE,
 PRIMARY KEY(plate,day));
