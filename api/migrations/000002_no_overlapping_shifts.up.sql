-- A user can never have two shifts whose times overlap (across all jobs).
-- '[)' ranges include the start and exclude the end, so a shift ending at
-- 22:00 and the next starting at 22:00 are allowed. The API checks first to
-- return a helpful error; this constraint also stops two concurrent requests.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE shifts ADD CONSTRAINT shifts_no_overlap
  EXCLUDE USING gist (user_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&);
