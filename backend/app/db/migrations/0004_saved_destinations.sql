CREATE TABLE saved_destinations (
    account_id bigint NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    destination_id bigint NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, destination_id)
);

CREATE INDEX saved_destinations_destination_id_idx ON saved_destinations (destination_id);
