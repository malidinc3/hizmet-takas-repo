CREATE TABLE exchanges (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sender_id BIGINT NOT NULL REFERENCES users(id),
    receiver_id BIGINT NOT NULL REFERENCES users(id),
    offered_service_id BIGINT NOT NULL,
    requested_service_id BIGINT NOT NULL,
    terms TEXT NOT NULL CHECK (btrim(terms) <> ''),
    message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (sender_id <> receiver_id),
    FOREIGN KEY (sender_id, offered_service_id) REFERENCES user_services(user_id, id),
    FOREIGN KEY (receiver_id, requested_service_id) REFERENCES user_services(user_id, id)
);

CREATE FUNCTION check_exchange_listings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM (
        SELECT id FROM user_services
        WHERE id IN (NEW.offered_service_id, NEW.requested_service_id)
          AND type = 'offered' AND archived_at IS NULL
        ORDER BY id FOR SHARE
    ) AS available) <> 2 THEN
        RAISE EXCEPTION 'Two active offered listings required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER check_listings BEFORE INSERT ON exchanges
    FOR EACH ROW EXECUTE FUNCTION check_exchange_listings();

-- One decision per proposal. Completion is derived from both confirmations.
CREATE TABLE exchange_status_history (
    exchange_id BIGINT PRIMARY KEY REFERENCES exchanges(id),
    status TEXT NOT NULL CHECK (status IN ('accepted', 'rejected', 'cancelled')),
    changed_by_user_id BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE exchange_confirmations (
    exchange_id BIGINT NOT NULL REFERENCES exchanges(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (exchange_id, user_id)
);

CREATE VIEW exchange_states WITH (security_invoker = true) AS
SELECT e.*, CASE WHEN (SELECT count(*) FROM exchange_confirmations c
                       WHERE c.exchange_id = e.id) = 2 THEN 'completed'
                 ELSE coalesce(h.status, 'pending') END AS status
FROM exchanges e LEFT JOIN exchange_status_history h ON h.exchange_id = e.id;

CREATE TABLE reviews (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exchange_id BIGINT NOT NULL REFERENCES exchanges(id),
    reviewer_id BIGINT NOT NULL REFERENCES users(id),
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (exchange_id, reviewer_id)
);

CREATE FUNCTION check_exchange_action() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    proposal exchange_states%ROWTYPE;
BEGIN
    SELECT * INTO STRICT proposal FROM exchange_states WHERE id = NEW.exchange_id;
    IF TG_TABLE_NAME = 'exchange_status_history' THEN
        IF NEW.changed_by_user_id <> (CASE WHEN NEW.status = 'cancelled'
                                          THEN proposal.sender_id ELSE proposal.receiver_id END) THEN
            RAISE EXCEPTION 'Invalid decision actor' USING ERRCODE = '23514';
        END IF;
    ELSIF TG_TABLE_NAME = 'exchange_confirmations' THEN
        IF proposal.status NOT IN ('accepted', 'completed')
           OR NEW.user_id NOT IN (proposal.sender_id, proposal.receiver_id) THEN
            RAISE EXCEPTION 'Accepted exchange and participant required' USING ERRCODE = '23514';
        END IF;
    ELSE
        IF proposal.status <> 'completed'
           OR NEW.reviewer_id NOT IN (proposal.sender_id, proposal.receiver_id) THEN
            RAISE EXCEPTION 'Completed exchange and participant required' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER check_decision BEFORE INSERT ON exchange_status_history
    FOR EACH ROW EXECUTE FUNCTION check_exchange_action();
CREATE TRIGGER check_confirmation BEFORE INSERT ON exchange_confirmations
    FOR EACH ROW EXECUTE FUNCTION check_exchange_action();
CREATE TRIGGER check_review BEFORE INSERT ON reviews
    FOR EACH ROW EXECUTE FUNCTION check_exchange_action();

CREATE FUNCTION prevent_exchange_rewrite() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Exchange records are append-only' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER preserve_proposal BEFORE UPDATE OR DELETE ON exchanges
    FOR EACH ROW EXECUTE FUNCTION prevent_exchange_rewrite();
CREATE TRIGGER preserve_decision BEFORE UPDATE OR DELETE ON exchange_status_history
    FOR EACH ROW EXECUTE FUNCTION prevent_exchange_rewrite();
CREATE TRIGGER preserve_confirmation BEFORE UPDATE OR DELETE ON exchange_confirmations
    FOR EACH ROW EXECUTE FUNCTION prevent_exchange_rewrite();
CREATE TRIGGER preserve_review BEFORE UPDATE OR DELETE ON reviews
    FOR EACH ROW EXECUTE FUNCTION prevent_exchange_rewrite();

CREATE VIEW published_reviews WITH (security_invoker = true) AS
SELECT r.*, CASE WHEN r.reviewer_id = e.sender_id THEN e.receiver_id ELSE e.sender_id END AS reviewee_id
FROM reviews r JOIN exchanges e ON e.id = r.exchange_id
WHERE EXISTS (SELECT 1 FROM reviews other
              WHERE other.exchange_id = r.exchange_id AND other.reviewer_id <> r.reviewer_id);

ALTER TABLE exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
