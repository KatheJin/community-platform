CREATE TABLE account (
    handle varchar(32) PRIMARY KEY CHECK (handle ~ '^[a-z][a-z0-9_]{2,31}$'),
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
