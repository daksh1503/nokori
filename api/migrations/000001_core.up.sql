-- Milestone 3: users, sessions, limit settings, jobs, branches, shifts and
-- vacation periods. Later milestones add their own tables in new migrations.
--
-- Time storage: shift start/end are timestamptz (exact instants, converted to
-- Asia/Tokyo by the API and the rules engine). Vacation dates are plain dates
-- (Tokyo calendar days). Every user-owned table carries user_id, and child
-- rows reference their parent with (id, user_id) so a row can never point at
-- another user's data.

CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub    text UNIQUE,
  email         text,
  display_name  text NOT NULL DEFAULT '',
  locale        text NOT NULL DEFAULT 'en',
  timezone      text NOT NULL DEFAULT 'Asia/Tokyo',
  permit_status text NOT NULL DEFAULT 'comprehensive' CHECK (permit_status IN ('comprehensive', 'none')),
  is_demo       boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- Real users always sign in with Google; demo users never do.
  CHECK (is_demo = (google_sub IS NULL))
);
CREATE INDEX users_demo_created_idx ON users (created_at) WHERE is_demo;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Only a SHA-256 hash of each session token is stored.
CREATE TABLE sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE limit_settings (
  user_id                      uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  mode                         text NOT NULL DEFAULT 'safe' CHECK (mode IN ('safe', 'standard')),
  class_window_cap_minutes     integer NOT NULL DEFAULT 1680 CHECK (class_window_cap_minutes > 0),
  vacation_window_cap_minutes  integer NOT NULL DEFAULT 2400 CHECK (vacation_window_cap_minutes > 0),
  vacation_daily_cap_minutes   integer NOT NULL DEFAULT 480 CHECK (vacation_daily_cap_minutes > 0),
  -- RULE: minimum 30 minutes (SPEC §2.1); also validated by rules.Settings.
  safety_buffer_minutes        integer NOT NULL DEFAULT 90 CHECK (safety_buffer_minutes >= 30),
  created_at                   timestamptz NOT NULL DEFAULT now(),
  updated_at                   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER limit_settings_updated_at BEFORE UPDATE ON limit_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE jobs (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name                    text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  color                   text NOT NULL CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  hourly_wage_yen         integer NOT NULL CHECK (hourly_wage_yen >= 0),
  transport_yen_per_shift integer NOT NULL DEFAULT 0 CHECK (transport_yen_per_shift >= 0),
  pay_period_close_day    smallint CHECK (pay_period_close_day BETWEEN 1 AND 31),
  archived                boolean NOT NULL DEFAULT false,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);
CREATE INDEX jobs_user_idx ON jobs (user_id);
CREATE TRIGGER jobs_updated_at BEFORE UPDATE ON jobs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE branches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id          uuid NOT NULL,
  user_id         uuid NOT NULL,
  name            text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  address         text CHECK (length(address) <= 300),
  hourly_wage_yen integer CHECK (hourly_wage_yen >= 0), -- NULL: use the job's wage
  archived        boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (job_id, user_id) REFERENCES jobs (id, user_id) ON DELETE CASCADE,
  UNIQUE (id, job_id)
);
CREATE INDEX branches_job_idx ON branches (job_id);
CREATE TRIGGER branches_updated_at BEFORE UPDATE ON branches FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE shifts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  job_id        uuid NOT NULL,
  branch_id     uuid,
  start_at      timestamptz NOT NULL,
  end_at        timestamptz NOT NULL,
  break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  source        text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ai_import')),
  import_id     uuid, -- references imports (Milestone 5)
  note          text NOT NULL DEFAULT '' CHECK (length(note) <= 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at AND end_at - start_at <= interval '24 hours'),
  CHECK (break_minutes * interval '1 minute' < end_at - start_at),
  -- Deleting a job that still has shifts is refused (archive it instead), so
  -- worked hours never silently disappear from the limit calculation.
  FOREIGN KEY (job_id, user_id) REFERENCES jobs (id, user_id) ON DELETE RESTRICT,
  -- The branch must belong to the shift's job; deleting it keeps the shift.
  FOREIGN KEY (branch_id, job_id) REFERENCES branches (id, job_id) ON DELETE SET NULL (branch_id)
);
CREATE INDEX shifts_user_start_idx ON shifts (user_id, start_at);
CREATE TRIGGER shifts_updated_at BEFORE UPDATE ON shifts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE vacation_periods (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  label      text NOT NULL DEFAULT '' CHECK (length(label) <= 100),
  start_date date NOT NULL,
  end_date   date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX vacation_periods_user_idx ON vacation_periods (user_id, start_date);
CREATE TRIGGER vacation_periods_updated_at BEFORE UPDATE ON vacation_periods FOR EACH ROW EXECUTE FUNCTION set_updated_at();
