CREATE TABLE staff_roles(user_id text PRIMARY KEY,role text NOT NULL CHECK(role IN ('customer','agent','dispatcher')));
CREATE TABLE tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner text NOT NULL,subject text NOT NULL,priority text NOT NULL,
  created timestamptz DEFAULT now(),due timestamptz NOT NULL,agent text,assigned timestamptz,response text,answered timestamptz);
