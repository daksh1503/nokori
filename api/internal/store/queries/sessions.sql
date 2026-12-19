-- name: CreateSession :exec
INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (@user_id, @token_hash, @expires_at);

-- name: GetSessionUser :one
-- Resolves a session token hash to its user, ignoring expired sessions.
SELECT sqlc.embed(users), sessions.expires_at AS session_expires_at
FROM sessions JOIN users ON users.id = sessions.user_id
WHERE sessions.token_hash = @token_hash AND sessions.expires_at > @now;

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = @token_hash;

-- name: DeleteExpiredSessions :execrows
DELETE FROM sessions WHERE expires_at <= @now;
