CREATE FUNCTION normalize_destination_search(value text)
RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT lower(btrim(regexp_replace(value, '[[:space:]]+', ' ', 'g')));
$$;

CREATE TABLE destinations (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug varchar(100) NOT NULL UNIQUE
        CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name_en text NOT NULL CHECK (name_en ~ '[^[:space:]]'),
    name_ta text NOT NULL CHECK (name_ta ~ '[^[:space:]]'),
    district text NOT NULL CHECK (district ~ '[^[:space:]]'),
    description text NOT NULL CHECK (description ~ '[^[:space:]]'),
    best_time_to_visit text NOT NULL CHECK (best_time_to_visit ~ '[^[:space:]]')
);

CREATE TABLE destination_aliases (
    destination_id bigint NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
    alias text NOT NULL CHECK (alias ~ '[^[:space:]]'),
    PRIMARY KEY (destination_id, alias)
);

CREATE UNIQUE INDEX destination_aliases_search_key_idx
    ON destination_aliases (normalize_destination_search(alias));

CREATE TABLE destination_highlights (
    destination_id bigint NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
    category text NOT NULL CHECK (category IN (
        'top_attractions', 'local_food', 'temples_and_heritage', 'shopping',
        'festivals', 'local_experiences', 'practical_travel_tips'
    )),
    position integer NOT NULL CHECK (position > 0),
    content text NOT NULL CHECK (content ~ '[^[:space:]]'),
    PRIMARY KEY (destination_id, category, position),
    UNIQUE (destination_id, category, content)
);
