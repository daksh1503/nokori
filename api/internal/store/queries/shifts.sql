-- name: ListShifts :many
-- Shifts that overlap [from, to): a shift starting before midnight that ends
-- inside the range is included.
SELECT * FROM shifts
WHERE user_id = @user_id AND start_at < @range_end AND end_at > @range_start
ORDER BY start_at, id;

-- name: GetShift :one
SELECT * FROM shifts WHERE id = @id AND user_id = @user_id;

-- name: CreateShift :one
INSERT INTO shifts (user_id, job_id, branch_id, start_at, end_at, break_minutes, source, note)
VALUES (@user_id, @job_id, @branch_id, @start_at, @end_at, @break_minutes, @source, @note)
RETURNING *;

-- name: UpdateShift :one
UPDATE shifts SET
  job_id = @job_id, branch_id = @branch_id, start_at = @start_at, end_at = @end_at,
  break_minutes = @break_minutes, note = @note
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: DeleteShift :execrows
DELETE FROM shifts WHERE id = @id AND user_id = @user_id;

-- name: OverlappingShifts :many
-- The user's shifts whose time overlaps [start_at, end_at), except the one
-- being edited (exclude_id; NULL when creating). Shifts that only touch (one
-- ends as the other starts) do not overlap.
SELECT * FROM shifts
WHERE user_id = @user_id
  AND (sqlc.narg(exclude_id)::uuid IS NULL OR id <> sqlc.narg(exclude_id)::uuid)
  AND start_at < @end_at AND end_at > @start_at
ORDER BY start_at, id;
