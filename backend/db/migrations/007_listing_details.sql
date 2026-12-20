ALTER TABLE public.user_services
    ADD COLUMN paused_at timestamptz,
    ADD COLUMN experience_level text CHECK (experience_level IN ('beginner', 'intermediate', 'advanced', 'any')),
    ADD COLUMN need_priority text CHECK (need_priority IN ('low', 'normal', 'high')),
    ADD CONSTRAINT user_services_priority_requires_wanted CHECK (type = 'wanted' OR need_priority IS NULL),
    ADD CONSTRAINT user_services_any_level_requires_wanted CHECK (type = 'wanted' OR experience_level IS DISTINCT FROM 'any');

CREATE OR REPLACE FUNCTION public.check_exchange_listings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM (
        SELECT id FROM public.user_services
        WHERE id IN (NEW.offered_service_id, NEW.requested_service_id)
          AND type = 'offered' AND archived_at IS NULL AND paused_at IS NULL
        ORDER BY id FOR SHARE
    ) AS available) <> 2 THEN
        RAISE EXCEPTION 'Two active offered listings required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
