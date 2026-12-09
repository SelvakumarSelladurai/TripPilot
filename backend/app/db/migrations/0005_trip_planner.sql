CREATE TABLE trips (
    id uuid PRIMARY KEY,
    account_id bigint NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    title varchar(80) NOT NULL CHECK (title ~ '[^[:space:]]'),
    day_count integer NOT NULL CHECK (day_count BETWEEN 1 AND 30),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX trips_account_updated_idx ON trips (account_id, updated_at DESC);

CREATE TABLE trip_stops (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    destination_id bigint NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
    day integer NOT NULL CHECK (day BETWEEN 1 AND 30),
    position integer NOT NULL CHECK (position BETWEEN 1 AND 30),
    PRIMARY KEY (trip_id, day, position),
    UNIQUE (trip_id, day, destination_id)
);

CREATE INDEX trip_stops_destination_idx ON trip_stops (destination_id);
