-- name: ListVacationPeriods :many
SELECT * FROM vacation_periods WHERE user_id = @user_id ORDER BY start_date, id;

-- name: CreateVacationPeriod :one
INSERT INTO vacation_periods (user_id, label, start_date, end_date)
VALUES (@user_id, @label, @start_date, @end_date)
RETURNING *;

-- name: DeleteVacationPeriod :execrows
DELETE FROM vacation_periods WHERE id = @id AND user_id = @user_id;
