SET LOCAL lock_timeout = '5s';

ALTER TABLE teams
    ADD COLUMN IF NOT EXISTS allow_crag BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS max_crag_slots INTEGER NOT NULL DEFAULT 0
        CHECK (max_crag_slots >= 0);
