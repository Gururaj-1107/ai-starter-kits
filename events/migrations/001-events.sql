CREATE TABLE staff_roles (
  user_id text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('attendee', 'organizer'))
);
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  starts_at timestamptz NOT NULL,
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 1000)
);
CREATE TABLE registrations (
  position bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id uuid NOT NULL REFERENCES events(id),
  user_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('confirmed', 'waitlisted')),
  UNIQUE (event_id, user_id)
);
CREATE INDEX registrations_queue ON registrations(event_id, status, position);
