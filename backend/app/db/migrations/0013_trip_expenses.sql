ALTER TABLE trips
    ADD COLUMN budget_paise bigint CHECK (budget_paise BETWEEN 0 AND 99999999999),
    ADD COLUMN expense_revision bigint NOT NULL DEFAULT 1 CHECK (expense_revision > 0);

CREATE TABLE trip_expenses (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position BETWEEN 1 AND 200),
    label text NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 100),
    category text NOT NULL CHECK (category IN ('Transport', 'Stay', 'Food', 'Activities', 'Other')),
    amount_paise bigint NOT NULL CHECK (amount_paise BETWEEN 1 AND 99999999999),
    payer text NOT NULL CHECK (length(trim(payer)) BETWEEN 1 AND 40),
    participants text[] NOT NULL CHECK (cardinality(participants) BETWEEN 1 AND 50
        AND array_position(participants, NULL) IS NULL),
    PRIMARY KEY (trip_id, position)
);
