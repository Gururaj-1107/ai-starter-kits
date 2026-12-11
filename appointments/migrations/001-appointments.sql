CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('client', 'staff'))
);
CREATE TABLE appointment_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service text NOT NULL,
  starts_at timestamptz NOT NULL UNIQUE,
  CHECK (mod(extract(epoch FROM starts_at), 1800) = 0)
);
CREATE TABLE booked_appointments (
  slot_id uuid PRIMARY KEY REFERENCES appointment_slots(id),
  client_id text NOT NULL
);
CREATE INDEX booked_appointments_client ON booked_appointments(client_id);
