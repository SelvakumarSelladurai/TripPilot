ALTER TABLE trip_expenses
    ADD COLUMN split_type text NOT NULL DEFAULT 'equal',
    ADD COLUMN shares bigint[],
    ADD CONSTRAINT valid_split CHECK (
        (split_type = 'equal' AND shares IS NULL) OR
        (split_type IN ('exact', 'percentage') AND shares IS NOT NULL
         AND cardinality(shares) = cardinality(participants)
         AND array_position(shares, NULL) IS NULL AND 0 <= ALL(shares))
    );

CREATE TABLE trip_repayments (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    sender text NOT NULL CHECK (length(trim(sender)) BETWEEN 1 AND 40),
    recipient text NOT NULL CHECK (length(trim(recipient)) BETWEEN 1 AND 40),
    amount_paise bigint NOT NULL CHECK (amount_paise BETWEEN 1 AND 19999999999800),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (trip_id, id),
    CHECK (sender <> recipient)
);
