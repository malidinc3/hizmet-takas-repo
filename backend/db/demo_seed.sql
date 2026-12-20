INSERT INTO categories (slug, name)
VALUES ('languages', 'Languages'), ('design', 'Design'), ('arts', 'Arts')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO skills (category_id, name)
SELECT categories.id, demo.name
FROM (VALUES
    ('languages', 'English lessons', 1),
    ('design', 'Web design', 2),
    ('arts', 'Photography', 3)
) AS demo (category_slug, name, position)
JOIN categories ON categories.slug = demo.category_slug
ORDER BY demo.position
ON CONFLICT (category_id, name) DO NOTHING;

INSERT INTO cities (code, name)
VALUES ('35', 'İzmir'), ('34', 'İstanbul'), ('06', 'Ankara'), ('16', 'Bursa')
ON CONFLICT (code) DO NOTHING;

DO $$
BEGIN
    IF to_regclass('public.districts') IS NOT NULL THEN
        INSERT INTO public.districts (city_id, name)
        SELECT cities.id, demo.name FROM (VALUES
            ('35', 'Karşıyaka'), ('35', 'Bornova'), ('35', 'Konak'),
            ('34', 'Kadıköy'), ('34', 'Beşiktaş'), ('34', 'Üsküdar'),
            ('06', 'Çankaya'), ('06', 'Yenimahalle'),
            ('16', 'Nilüfer'), ('16', 'Osmangazi')
        ) AS demo(code, name) JOIN public.cities ON cities.code = demo.code
        ON CONFLICT (city_id, name) DO NOTHING;
    END IF;
END;
$$;
