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
