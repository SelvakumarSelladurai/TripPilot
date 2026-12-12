ALTER TABLE trip_stops
    ADD COLUMN visit_duration_minutes integer
        CHECK (visit_duration_minutes BETWEEN 0 AND 1440);

CREATE TABLE trip_day_schedules (
    trip_id uuid NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    day integer NOT NULL CHECK (day BETWEEN 1 AND 30),
    start_time time without time zone NOT NULL
        CHECK (start_time < TIME '24:00' AND EXTRACT(SECOND FROM start_time) = 0),
    PRIMARY KEY (trip_id, day)
);
