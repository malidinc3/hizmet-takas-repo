CREATE TABLE public.match_reviews (
    snapshot_key text PRIMARY KEY CHECK (snapshot_key ~ '^[0-9a-f]{64}$'),
    status text NOT NULL CHECK (status IN ('approved', 'rejected')),
    reviewer_id bigint NOT NULL REFERENCES public.users(id),
    reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    decided_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.match_reviews ENABLE ROW LEVEL SECURITY;
