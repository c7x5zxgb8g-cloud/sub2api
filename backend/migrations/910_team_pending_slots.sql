SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS team_pending_slots (
    id VARCHAR(128) PRIMARY KEY,
    team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    platform VARCHAR(32) NOT NULL DEFAULT 'gemini',
    name VARCHAR(128) NOT NULL DEFAULT '',
    vm2api_owner_id VARCHAR(128) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_pending_slots_team
    ON team_pending_slots (team_id, platform);
