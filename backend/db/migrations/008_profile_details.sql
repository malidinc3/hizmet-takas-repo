CREATE TABLE public.districts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    city_id bigint NOT NULL REFERENCES public.cities(id),
    name text NOT NULL CHECK (btrim(name) <> ''),
    is_active boolean NOT NULL DEFAULT true,
    UNIQUE (city_id, name),
    UNIQUE (city_id, id)
);

CREATE TABLE public.profile_details (
    user_id bigint PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    city_id bigint REFERENCES public.cities(id),
    district_id bigint,
    avatar_key text,
    CHECK (district_id IS NULL OR city_id IS NOT NULL),
    FOREIGN KEY (city_id, district_id) REFERENCES public.districts(city_id, id)
);

ALTER TABLE public.districts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_details ENABLE ROW LEVEL SECURITY;
