ALTER TABLE accounts ADD COLUMN IF NOT EXISTS oauth_expires_at TIMESTAMPTZ;
UPDATE accounts
SET oauth_expires_at = CASE
  WHEN (credentials->>'expires_at') ~ '^[0-9]{9,11}(\.[0-9]+)?$'
    THEN to_timestamp((credentials->>'expires_at')::double precision)
  WHEN (credentials->>'expires_at') ~ '^[0-9]{12,14}$'
    THEN to_timestamp((credentials->>'expires_at')::double precision / 1000.0)
END
WHERE type = 'oauth' AND oauth_expires_at IS NULL
  AND (credentials->>'expires_at') ~ '^[0-9]{9,14}(\.[0-9]+)?$';
