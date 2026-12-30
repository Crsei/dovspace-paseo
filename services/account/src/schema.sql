-- Dedicated database, never applied to a PM or Keycloak database.
BEGIN;
SELECT pg_advisory_xact_lock(748021930);
CREATE TABLE IF NOT EXISTS ds_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issuer text NOT NULL,
  subject text NOT NULL,
  email text NOT NULL,
  display_name text NOT NULL,
  version int NOT NULL DEFAULT 1,
  disabled boolean NOT NULL DEFAULT false,
  revoked_before bigint NOT NULL DEFAULT 0,
  UNIQUE(issuer,subject)
);
CREATE TABLE IF NOT EXISTS ds_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES ds_accounts(id),
  sid text NOT NULL,
  client text NOT NULL,
  auth_time bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  UNIQUE(account_id,sid,client)
);
ALTER TABLE ds_sessions ADD COLUMN IF NOT EXISTS device_label text;
CREATE TABLE IF NOT EXISTS ds_web_grants (
  digest text PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES ds_sessions(id),
  sealed text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS ds_grant_session ON ds_web_grants(session_id);
CREATE TABLE IF NOT EXISTS ds_attempts (
  digest text PRIMARY KEY,
  state text NOT NULL,
  nonce text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
ALTER TABLE ds_attempts ADD COLUMN IF NOT EXISTS previous_grant text;
CREATE TABLE IF NOT EXISTS ds_teams (
  account_id uuid NOT NULL REFERENCES ds_accounts(id),
  service_id text NOT NULL,
  origin text NOT NULL,
  PRIMARY KEY(account_id, service_id)
);
CREATE TABLE IF NOT EXISTS ds_opens (
  digest text PRIMARY KEY,
  account_id uuid NOT NULL,
  service_id text NOT NULL,
  session_id uuid NOT NULL REFERENCES ds_sessions(id),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '90 seconds',
  FOREIGN KEY (account_id, service_id) REFERENCES ds_teams(account_id, service_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS ds_logout_events (
  digest text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ds_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  account_id uuid NOT NULL,
  event text NOT NULL,
  target text
);
COMMIT;
