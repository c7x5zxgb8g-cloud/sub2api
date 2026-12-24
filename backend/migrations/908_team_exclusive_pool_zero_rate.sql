-- Set existing team exclusive pool groups still at default 1.0x rate to 0x (wallet-free).
-- Superadmins can later adjust individual exclusive groups above 0x to charge a service fee.
UPDATE groups g
SET rate_multiplier = 0, updated_at = NOW()
FROM team_exclusive_pools tep
WHERE tep.exclusive_group_id = g.id
  AND g.deleted_at IS NULL
  AND g.rate_multiplier = 1;
