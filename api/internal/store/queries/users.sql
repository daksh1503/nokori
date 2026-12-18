-- name: UpsertGoogleUser :one
-- Signs in a Google user, creating them on first sign-in.
INSERT INTO users (google_sub, email, display_name)
VALUES (@google_sub, @email, @display_name)
ON CONFLICT (google_sub) DO UPDATE SET email = EXCLUDED.email
RETURNING *;

-- name: CreateDemoUser :one
-- created_at comes from the app's clock, which also decides when demos expire.
INSERT INTO users (is_demo, display_name, created_at) VALUES (true, @display_name, @created_at)
RETURNING *;

-- name: GetUser :one
SELECT * FROM users WHERE id = @id;

-- name: UpdateUserProfile :one
UPDATE users
SET display_name = @display_name, locale = @locale, timezone = @timezone, permit_status = @permit_status
WHERE id = @id
RETURNING *;

-- name: DeleteExpiredDemoUsers :execrows
DELETE FROM users WHERE is_demo AND created_at < @created_before;
