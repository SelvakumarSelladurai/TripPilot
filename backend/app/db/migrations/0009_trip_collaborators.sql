CREATE TABLE trip_collaborators (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    account_id bigint NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('viewer', 'editor')),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
    invited_by bigint NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    accepted_at timestamptz,
    PRIMARY KEY (trip_id, account_id)
);

CREATE INDEX trip_collaborators_account_idx
    ON trip_collaborators (account_id, status, created_at DESC);
