ALTER TABLE trips ADD COLUMN share_token varchar(43)
    CHECK (share_token ~ '^[A-Za-z0-9_-]{43}$');

CREATE UNIQUE INDEX trips_share_token_idx ON trips (share_token)
    WHERE share_token IS NOT NULL;
