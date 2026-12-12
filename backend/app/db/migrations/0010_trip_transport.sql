CREATE TABLE trip_transport_settings (
    trip_id uuid PRIMARY KEY REFERENCES trips (id) ON DELETE CASCADE,
    mode text NOT NULL CHECK (mode IN ('car', 'motorcycle', 'bus', 'train', 'bicycle', 'walking')),
    vehicle_name varchar(80) CHECK (vehicle_name ~ '[^[:space:]]'),
    fuel_type text NOT NULL CHECK (fuel_type IN ('petrol', 'diesel', 'cng', 'electric')),
    efficiency numeric(6, 2) CHECK (efficiency BETWEEN 0.01 AND 1000),
    energy_price numeric(10, 2) CHECK (energy_price BETWEEN 0 AND 99999999.99),
    travelers integer NOT NULL CHECK (travelers BETWEEN 1 AND 100),
    tolls numeric(10, 2) NOT NULL CHECK (tolls BETWEEN 0 AND 99999999.99),
    parking numeric(10, 2) NOT NULL CHECK (parking BETWEEN 0 AND 99999999.99)
);

CREATE TABLE trip_transport_legs (
    trip_id uuid NOT NULL REFERENCES trip_transport_settings (trip_id) ON DELETE CASCADE,
    from_day integer NOT NULL CHECK (from_day BETWEEN 1 AND 30),
    from_slug varchar(100) NOT NULL REFERENCES destinations (slug) ON DELETE CASCADE,
    to_day integer NOT NULL CHECK (to_day BETWEEN from_day AND 30),
    to_slug varchar(100) NOT NULL REFERENCES destinations (slug) ON DELETE CASCADE,
    mode text NOT NULL CHECK (mode IN ('car', 'motorcycle', 'bus', 'train', 'bicycle', 'walking')),
    distance_km numeric(7, 2) CHECK (distance_km > 0 AND distance_km <= 50000),
    duration_minutes integer CHECK (duration_minutes BETWEEN 1 AND 100000),
    fare_per_person numeric(10, 2) CHECK (
        fare_per_person BETWEEN 0 AND 99999999.99 AND mode IN ('bus', 'train')
    ),
    PRIMARY KEY (trip_id, from_day, from_slug, to_day, to_slug)
);
