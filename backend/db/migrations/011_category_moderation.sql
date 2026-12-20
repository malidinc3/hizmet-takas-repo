ALTER TABLE public.categories
    ADD COLUMN review_status text NOT NULL DEFAULT 'approved' CHECK (review_status IN ('pending', 'approved', 'rejected')),
    ADD COLUMN suggested_by bigint REFERENCES public.users(id),
    ADD COLUMN reviewed_by bigint REFERENCES public.users(id),
    ADD COLUMN reviewed_at timestamptz,
    ADD CONSTRAINT categories_pending_not_public CHECK (review_status = 'approved' OR NOT is_active);

ALTER TABLE public.user_services ADD COLUMN title text CHECK (char_length(btrim(title)) BETWEEN 1 AND 100);

CREATE VIEW public.discoverable_services WITH (security_invoker = true) AS
SELECT l.* FROM public.user_services l
WHERE l.archived_at IS NULL AND l.paused_at IS NULL AND EXISTS (
    SELECT 1 FROM public.skills s JOIN public.categories c ON c.id = s.category_id
    WHERE s.id = l.skill_id AND c.is_active AND c.review_status = 'approved'
);

CREATE OR REPLACE FUNCTION public.check_exchange_listings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM (
        SELECT l.id FROM public.discoverable_services l
        WHERE l.id IN (NEW.offered_service_id, NEW.requested_service_id) AND l.type = 'offered'
        ORDER BY l.id FOR SHARE
    ) AS available) <> 2 THEN
        RAISE EXCEPTION 'Two active approved offered listings required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
