SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS team_exclusive_proxy_owners (
    proxy_id VARCHAR(128) PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    vm2api_owner_id VARCHAR(128) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_exclusive_proxy_owners_team
    ON team_exclusive_proxy_owners (team_id);
