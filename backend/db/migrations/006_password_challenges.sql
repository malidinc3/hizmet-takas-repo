ALTER TABLE public.email_login_codes
    ADD COLUMN purpose text NOT NULL DEFAULT 'code',
    ADD COLUMN pending_password_hash text,
    ADD CONSTRAINT email_login_codes_purpose CHECK (
        (purpose = 'code' AND pending_password_hash IS NULL)
        OR (purpose = 'register' AND pending_password_hash IS NOT NULL AND registration_name IS NOT NULL)
        OR (purpose = 'reset' AND pending_password_hash IS NULL AND registration_name IS NULL)
    );
