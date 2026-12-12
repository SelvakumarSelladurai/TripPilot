ALTER TABLE trip_transport_legs
    DROP CONSTRAINT trip_transport_legs_check1,
    ADD CONSTRAINT trip_transport_legs_fare_valid CHECK (
        fare_per_person IS NULL OR (
            fare_per_person BETWEEN 0 AND 99999999.99 AND mode IN ('bus', 'train')
        )
    );
