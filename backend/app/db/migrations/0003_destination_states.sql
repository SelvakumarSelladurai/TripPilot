ALTER TABLE destinations
    ADD COLUMN state text NOT NULL DEFAULT 'tamil-nadu'
        CHECK (state ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    ALTER COLUMN name_ta DROP NOT NULL,
    ALTER COLUMN best_time_to_visit DROP NOT NULL;

CREATE INDEX destinations_state_idx ON destinations (state);
