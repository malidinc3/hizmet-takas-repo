CREATE TABLE users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
    email TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 1 AND 254),
    bio TEXT CHECK (char_length(bio) <= 500),
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    slug TEXT NOT NULL UNIQUE CHECK (btrim(slug) <> ''),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE cities (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    code TEXT NOT NULL UNIQUE CHECK (btrim(code) <> ''),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE skills (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id BIGINT NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (category_id, name)
);

CREATE TABLE user_services (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    skill_id BIGINT NOT NULL REFERENCES skills (id) ON DELETE RESTRICT,
    type TEXT NOT NULL CHECK (type IN ('offered', 'wanted')),
    description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 500),
    delivery_mode TEXT NOT NULL DEFAULT 'online'
        CHECK (delivery_mode IN ('online', 'in_person', 'hybrid')),
    city_id BIGINT REFERENCES cities (id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TIMESTAMPTZ,
    CONSTRAINT user_services_city_required
        CHECK (delivery_mode = 'online' OR city_id IS NOT NULL),
    CONSTRAINT user_services_owner_and_id_unique UNIQUE (user_id, id)
);

CREATE INDEX user_services_skill_id_idx ON user_services (skill_id);
CREATE INDEX user_services_city_id_idx ON user_services (city_id);
