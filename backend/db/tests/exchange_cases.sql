-- Run in SQL Editor as one selection. All fixture rows roll back.
BEGIN;
DO $$
DECLARE
    halil BIGINT;
    recep BIGINT;
    dogukan BIGINT;
    sap BIGINT;
    sales BIGINT;
    proposal BIGINT;
    fixture_key TEXT := gen_random_uuid()::text;
    category BIGINT;
    skill BIGINT;
BEGIN
    INSERT INTO users(name,email) VALUES ('Sender', 'sender-' || fixture_key || '@example.test') RETURNING id INTO halil;
    INSERT INTO users(name,email) VALUES ('Receiver', 'receiver-' || fixture_key || '@example.test') RETURNING id INTO recep;
    INSERT INTO users(name,email) VALUES ('Observer', 'observer-' || fixture_key || '@example.test') RETURNING id INTO dogukan;
    INSERT INTO categories(name, slug) VALUES ('Test', fixture_key) RETURNING id INTO category;
    INSERT INTO skills(category_id,name) VALUES (category,'SAP') RETURNING id INTO skill;
    INSERT INTO user_services(user_id,skill_id,type,description)
        VALUES (halil,skill,'offered','SAP') RETURNING id INTO sap;
    INSERT INTO skills(category_id,name) VALUES (category,'Sales') RETURNING id INTO skill;
    INSERT INTO user_services(user_id,skill_id,type,description)
        VALUES (recep,skill,'offered','Sales') RETURNING id INTO sales;

    BEGIN
        INSERT INTO exchanges(sender_id, receiver_id, offered_service_id, requested_service_id, terms)
            VALUES (halil, recep, sales, sap, 'Yanlış sahip');
        RAISE EXCEPTION 'Wrong listing owner was accepted';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    INSERT INTO exchanges(sender_id, receiver_id, offered_service_id, requested_service_id, terms)
        VALUES (halil, recep, sap, sales, 'Bir saat SAP eğitimi ve bir saat satış danışmanlığı')
        RETURNING id INTO proposal;
    BEGIN
        INSERT INTO exchange_status_history(exchange_id,status,changed_by_user_id) VALUES (proposal,'accepted',halil);
        RAISE EXCEPTION 'Sender accepted own offer';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO exchange_status_history(exchange_id,status,changed_by_user_id) VALUES (proposal,'accepted',recep);
    BEGIN
        INSERT INTO exchange_confirmations(exchange_id,user_id) VALUES (proposal,dogukan);
        RAISE EXCEPTION 'Outsider confirmed';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO exchange_confirmations(exchange_id,user_id) VALUES (proposal,halil);
    ASSERT (SELECT status = 'accepted' FROM exchange_states WHERE id = proposal);
    BEGIN
        INSERT INTO reviews(exchange_id,reviewer_id,rating) VALUES (proposal,halil,4);
        RAISE EXCEPTION 'Early review was accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO exchange_confirmations(exchange_id,user_id) VALUES (proposal,recep);
    ASSERT (SELECT status = 'completed' FROM exchange_states WHERE id = proposal);
    INSERT INTO reviews(exchange_id,reviewer_id,rating) VALUES (proposal,halil,4);
    ASSERT (SELECT count(*) = 0 FROM published_reviews WHERE exchange_id = proposal);
    INSERT INTO reviews(exchange_id,reviewer_id,rating) VALUES (proposal,recep,5);
    ASSERT (SELECT count(*) = 2 FROM published_reviews WHERE exchange_id = proposal);
END;
$$;
ROLLBACK;
