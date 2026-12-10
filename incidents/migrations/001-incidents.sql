CREATE TABLE staff_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('observer', 'responder')));
CREATE TABLE incidents (
  id uuid PRIMARY KEY, title text NOT NULL, severity integer NOT NULL CHECK (severity BETWEEN 1 AND 4),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'mitigating', 'resolved')),
  owner_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), acknowledged_at timestamptz, resolved_at timestamptz
);
CREATE TABLE incident_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, incident_id uuid NOT NULL REFERENCES incidents(id),
  kind text NOT NULL, actor_id text NOT NULL, note text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_events_timeline ON incident_events(incident_id, id);
