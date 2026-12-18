-- name: CreateDefaultLimitSettings :exec
INSERT INTO limit_settings (user_id) VALUES (@user_id) ON CONFLICT (user_id) DO NOTHING;

-- name: GetLimitSettings :one
SELECT * FROM limit_settings WHERE user_id = @user_id;

-- name: UpsertLimitSettings :one
INSERT INTO limit_settings (
  user_id, mode, class_window_cap_minutes, vacation_window_cap_minutes,
  vacation_daily_cap_minutes, safety_buffer_minutes
) VALUES (
  @user_id, @mode, @class_window_cap_minutes, @vacation_window_cap_minutes,
  @vacation_daily_cap_minutes, @safety_buffer_minutes
)
ON CONFLICT (user_id) DO UPDATE SET
  mode = EXCLUDED.mode,
  class_window_cap_minutes = EXCLUDED.class_window_cap_minutes,
  vacation_window_cap_minutes = EXCLUDED.vacation_window_cap_minutes,
  vacation_daily_cap_minutes = EXCLUDED.vacation_daily_cap_minutes,
  safety_buffer_minutes = EXCLUDED.safety_buffer_minutes
RETURNING *;
