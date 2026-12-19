CREATE TABLE public.email_login_codes (
    email text PRIMARY KEY,
    challenge_id uuid NOT NULL UNIQUE,
    registration_name text,
    code_hash bytea NOT NULL CHECK (octet_length(code_hash) = 32),
    issued_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    CHECK (expires_at > issued_at)
);

ALTER TABLE public.email_login_codes ENABLE ROW LEVEL SECURITY;
