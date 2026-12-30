-- name: ListBranches :many
SELECT * FROM branches WHERE job_id = @job_id AND user_id = @user_id ORDER BY archived, created_at, name, id;

-- name: GetBranch :one
SELECT * FROM branches WHERE id = @id AND job_id = @job_id AND user_id = @user_id;

-- name: CreateBranch :one
-- The (job_id, user_id) foreign key rejects a job that belongs to someone else.
INSERT INTO branches (job_id, user_id, name, address, hourly_wage_yen)
VALUES (@job_id, @user_id, @name, @address, @hourly_wage_yen)
RETURNING *;

-- name: UpdateBranch :one
UPDATE branches SET name = @name, address = @address, hourly_wage_yen = @hourly_wage_yen, archived = @archived
WHERE id = @id AND job_id = @job_id AND user_id = @user_id
RETURNING *;

-- name: DeleteBranch :execrows
DELETE FROM branches WHERE id = @id AND job_id = @job_id AND user_id = @user_id;
