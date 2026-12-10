CREATE TABLE buddy_conversations (
    id uuid PRIMARY KEY,
    account_id bigint NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    title varchar(80) NOT NULL CHECK (title ~ '[^[:space:]]'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX buddy_conversations_account_updated_idx
    ON buddy_conversations (account_id, updated_at DESC, id);

CREATE TABLE buddy_turns (
    conversation_id uuid NOT NULL REFERENCES buddy_conversations (id) ON DELETE CASCADE,
    id uuid NOT NULL,
    position integer NOT NULL CHECK (position > 0),
    request_payload jsonb NOT NULL,
    response_payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (conversation_id, id),
    UNIQUE (conversation_id, position)
);

CREATE INDEX buddy_turns_conversation_position_idx
    ON buddy_turns (conversation_id, position);
