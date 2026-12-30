-- name: ListJobs :many
SELECT * FROM jobs WHERE user_id = @user_id ORDER BY archived, created_at, name, id;

-- name: GetJob :one
SELECT * FROM jobs WHERE id = @id AND user_id = @user_id;

-- name: CreateJob :one
INSERT INTO jobs (user_id, name, color, hourly_wage_yen, transport_yen_per_shift, pay_period_close_day)
VALUES (@user_id, @name, @color, @hourly_wage_yen, @transport_yen_per_shift, @pay_period_close_day)
RETURNING *;

-- name: UpdateJob :one
UPDATE jobs SET
  name = @name, color = @color, hourly_wage_yen = @hourly_wage_yen,
  transport_yen_per_shift = @transport_yen_per_shift,
  pay_period_close_day = @pay_period_close_day, archived = @archived
WHERE id = @id AND user_id = @user_id
RETURNING *;

-- name: DeleteJob :execrows
DELETE FROM jobs WHERE id = @id AND user_id = @user_id;

-- name: JobHasShifts :one
SELECT EXISTS (SELECT 1 FROM shifts WHERE job_id = @job_id AND user_id = @user_id);
