CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('manager','server','kitchen')));
CREATE TABLE dishes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,cents int NOT NULL CHECK(cents>0),available boolean DEFAULT true);
CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),seat int NOT NULL,created timestamptz DEFAULT now(),
 status text DEFAULT 'queued' CHECK(status IN ('queued','cooking','served','paid')),paid timestamptz);
CREATE UNIQUE INDEX open_table ON orders(seat) WHERE status<>'paid';
CREATE TABLE lines(ticket uuid REFERENCES orders(id),dish uuid REFERENCES dishes(id),qty int NOT NULL CHECK(qty>0),price int NOT NULL,PRIMARY KEY(ticket,dish));
