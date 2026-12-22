SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS team_exclusive_pools (
    team_id BIGINT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
    exclusive_group_id BIGINT UNIQUE REFERENCES groups(id) ON DELETE SET NULL,
    channel_id BIGINT UNIQUE REFERENCES channels(id) ON DELETE SET NULL,
    account_id BIGINT UNIQUE REFERENCES accounts(id) ON DELETE SET NULL,
    vm2api_owner_id VARCHAR(128) NOT NULL DEFAULT '',
    vm2api_pool_id VARCHAR(128) NOT NULL DEFAULT '',
    vm2api_api_key_id VARCHAR(128) NOT NULL DEFAULT '',
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'active', 'error')),
    last_error TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_exclusive_pools_group
    ON team_exclusive_pools (exclusive_group_id)
    WHERE exclusive_group_id IS NOT NULL;
