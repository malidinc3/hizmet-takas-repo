ALTER TABLE public.profile_details
    ADD COLUMN show_location boolean NOT NULL DEFAULT true,
    ADD COLUMN notify_message boolean NOT NULL DEFAULT true,
    ADD COLUMN notify_offer boolean NOT NULL DEFAULT true,
    ADD COLUMN notify_status boolean NOT NULL DEFAULT true,
    ADD COLUMN notify_review boolean NOT NULL DEFAULT true;

-- Preserve the original events for conversation read receipts and refresh polling.
CREATE VIEW public.visible_notifications WITH (security_invoker = true) AS
SELECT n.* FROM public.notifications n
LEFT JOIN public.profile_details p ON p.user_id = n.recipient_id
WHERE COALESCE(CASE
    WHEN n.kind = 'message' THEN p.notify_message
    WHEN n.kind = 'exchange_pending' THEN p.notify_offer
    WHEN n.kind IN ('exchange_accepted','exchange_completed','exchange_cancelled','exchange_rejected')
        THEN p.notify_status
    WHEN n.kind = 'review_received' THEN p.notify_review
    ELSE true END, true);

CREATE TABLE public.email_changes (
    user_id bigint PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    challenge_id uuid NOT NULL UNIQUE,
    session_id bigint NOT NULL REFERENCES public.auth_sessions(id) ON DELETE CASCADE,
    previous_email text NOT NULL,
    new_email text NOT NULL CHECK (new_email <> previous_email),
    old_code_hash bytea NOT NULL,
    new_code_hash bytea NOT NULL,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
    issued_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_changes ENABLE ROW LEVEL SECURITY;
