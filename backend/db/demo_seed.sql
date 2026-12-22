INSERT INTO categories (slug, name)
VALUES ('languages', 'Languages'), ('design', 'Design'), ('arts', 'Arts')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO skills (category_id, name)
SELECT categories.id, demo.name
FROM (VALUES
    ('languages', 'English lessons', 1, 'languages', 'İngilizce Özel Ders'),
    ('design', 'Web design', 2, 'design', 'Web Arayüz Tasarımı'),
    ('arts', 'Photography', 3, 'photo-video', 'Fotoğrafçılık')
) AS demo (category_slug, name, position, catalog_slug, catalog_name)
JOIN categories ON categories.slug = demo.category_slug
WHERE NOT EXISTS (
    SELECT 1 FROM skills s JOIN categories c ON c.id = s.category_id
    WHERE c.slug = demo.catalog_slug AND s.name = demo.catalog_name
)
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
