ALTER TABLE public.users ADD COLUMN email_verified_at timestamptz;

CREATE TABLE public.email_verifications (
    user_id bigint PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    email text NOT NULL,
    token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    issued_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    CHECK (expires_at > issued_at)
);

ALTER TABLE public.email_verifications ENABLE ROW LEVEL SECURITY;
