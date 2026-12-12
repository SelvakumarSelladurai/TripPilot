ALTER TABLE trips
    ADD COLUMN start_date date,
    ADD COLUMN share_notes boolean NOT NULL DEFAULT false,
    ADD COLUMN share_checklist boolean NOT NULL DEFAULT false;

ALTER TABLE trip_stops
    ADD COLUMN planned_time varchar(40),
    ADD COLUMN note varchar(500);

CREATE TABLE trip_checklist_items (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    position integer NOT NULL CHECK (position BETWEEN 1 AND 50),
    label varchar(120) NOT NULL CHECK (label ~ '[^[:space:]]'),
    completed boolean NOT NULL DEFAULT false,
    PRIMARY KEY (trip_id, position)
);
