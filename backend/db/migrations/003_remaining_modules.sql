-- Install on Supabase after 002_exchanges.sql, inside a single transaction.
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;

CREATE TABLE user_credentials (
    user_id bigint PRIMARY KEY REFERENCES users(id),
    password_hash text NOT NULL CHECK (btrim(password_hash) <> ''),
    password_updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id),
    token_hash text NOT NULL CHECK (btrim(token_hash) <> ''),
    UNIQUE (token_hash),
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    CHECK (expires_at > created_at)
);

CREATE TABLE service_embeddings (
    service_id bigint NOT NULL REFERENCES user_services(id),
    model_version text NOT NULL CHECK (btrim(model_version) <> ''),
    embedding vector NOT NULL,
    generated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (service_id, model_version)
);

CREATE TABLE match_suggestions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient_user_id bigint NOT NULL REFERENCES users(id),
    candidate_user_id bigint NOT NULL REFERENCES users(id),
    recipient_offer_id bigint NOT NULL,
    FOREIGN KEY (recipient_user_id, recipient_offer_id) REFERENCES user_services(user_id, id),
    recipient_want_id bigint NOT NULL,
    FOREIGN KEY (recipient_user_id, recipient_want_id) REFERENCES user_services(user_id, id),
    candidate_offer_id bigint NOT NULL,
    FOREIGN KEY (candidate_user_id, candidate_offer_id) REFERENCES user_services(user_id, id),
    candidate_want_id bigint NOT NULL,
    FOREIGN KEY (candidate_user_id, candidate_want_id) REFERENCES user_services(user_id, id),
    CHECK (recipient_user_id <> candidate_user_id),
    score numeric(5,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
    explanation text NOT NULL CHECK (btrim(explanation) <> ''),
    model_version text NOT NULL CHECK (btrim(model_version) <> ''),
    generated_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION check_match_listings() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM (
        SELECT id FROM user_services
        WHERE archived_at IS NULL AND (
            (type = 'offered' AND id IN (NEW.recipient_offer_id, NEW.candidate_offer_id)) OR
            (type = 'wanted' AND id IN (NEW.recipient_want_id, NEW.candidate_want_id)))
        ORDER BY id FOR SHARE
    ) AS valid_listings) <> 4 THEN
        RAISE EXCEPTION 'Four active listings with the specified offer/want roles required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER validate_match BEFORE INSERT OR UPDATE ON match_suggestions
    FOR EACH ROW EXECUTE FUNCTION check_match_listings();

CREATE TABLE match_feedback (
    suggestion_id bigint PRIMARY KEY REFERENCES match_suggestions(id),
    decision text NOT NULL CHECK (decision = 'dismissed'),
    reason_code text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE portfolio_items (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users(id),
    title text NOT NULL CHECK (btrim(title) <> ''),
    description text,
    project_url text,
    position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE portfolio_assets (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    portfolio_item_id bigint NOT NULL REFERENCES portfolio_items(id),
    storage_key text NOT NULL CHECK (btrim(storage_key) <> ''),
    media_type text NOT NULL CHECK (btrim(media_type) <> ''),
    position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_a_id bigint NOT NULL REFERENCES users(id),
    user_b_id bigint NOT NULL REFERENCES users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (user_a_id < user_b_id),
    UNIQUE (user_a_id, user_b_id),
    UNIQUE (id, user_a_id, user_b_id)
);

CREATE TABLE messages (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id bigint NOT NULL,
    sender_id bigint NOT NULL REFERENCES users(id),
    recipient_id bigint NOT NULL REFERENCES users(id),
    user_a_id bigint GENERATED ALWAYS AS (least(sender_id, recipient_id)) STORED,
    user_b_id bigint GENERATED ALWAYS AS (greatest(sender_id, recipient_id)) STORED,
    FOREIGN KEY (conversation_id, user_a_id, user_b_id) REFERENCES conversations(id, user_a_id, user_b_id),
    body text NOT NULL CHECK (btrim(body) <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    recipient_id bigint NOT NULL REFERENCES users(id),
    kind text NOT NULL CHECK (btrim(kind) <> ''),
    exchange_id bigint REFERENCES exchanges(id),
    message_id bigint REFERENCES messages(id),
    CHECK (num_nonnulls(exchange_id, message_id) <= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    read_at timestamptz
);

CREATE TABLE roles (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL CHECK (btrim(code) <> ''),
    UNIQUE (code)
);

CREATE TABLE user_roles (
    user_id bigint NOT NULL REFERENCES users(id),
    role_id bigint NOT NULL REFERENCES roles(id),
    assigned_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE reports (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reporter_id bigint NOT NULL REFERENCES users(id),
    target_user_id bigint REFERENCES users(id),
    target_service_id bigint REFERENCES user_services(id),
    target_message_id bigint REFERENCES messages(id),
    CHECK (num_nonnulls(target_user_id, target_service_id, target_message_id) = 1),
    reason_code text NOT NULL CHECK (btrim(reason_code) <> ''),
    details text,
    status text NOT NULL DEFAULT 'open',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE moderation_actions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id bigint NOT NULL REFERENCES reports(id),
    actor_user_id bigint NOT NULL REFERENCES users(id),
    action_type text NOT NULL CHECK (btrim(action_type) <> ''),
    reason text,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SCHEMA research;

CREATE TABLE research.studies (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL CHECK (btrim(code) <> ''),
    UNIQUE (code),
    title text NOT NULL CHECK (btrim(title) <> ''),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE research.participants (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    study_id bigint NOT NULL REFERENCES research.studies(id),
    participant_code text NOT NULL CHECK (btrim(participant_code) <> ''),
    consent_version text NOT NULL CHECK (btrim(consent_version) <> ''),
    consented_at timestamptz NOT NULL DEFAULT now(),
    withdrawn_at timestamptz,
    UNIQUE (study_id, participant_code),
    UNIQUE (id, study_id)
);

CREATE TABLE research.test_sessions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    participant_id bigint NOT NULL,
    study_id bigint NOT NULL,
    FOREIGN KEY (participant_id, study_id) REFERENCES research.participants(id, study_id),
    prototype_version text NOT NULL CHECK (btrim(prototype_version) <> ''),
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    UNIQUE (id, study_id)
);

CREATE TABLE research.tasks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    study_id bigint NOT NULL REFERENCES research.studies(id),
    code text NOT NULL CHECK (btrim(code) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    success_criteria text NOT NULL CHECK (btrim(success_criteria) <> ''),
    UNIQUE (study_id, code),
    UNIQUE (id, study_id)
);

CREATE TABLE research.task_attempts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id bigint NOT NULL,
    task_id bigint NOT NULL,
    study_id bigint NOT NULL,
    FOREIGN KEY (session_id, study_id) REFERENCES research.test_sessions(id, study_id),
    FOREIGN KEY (task_id, study_id) REFERENCES research.tasks(id, study_id),
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz CHECK (ended_at >= started_at),
    outcome text NOT NULL CHECK (btrim(outcome) <> ''),
    failure_reason_code text
);

CREATE TABLE research.match_trials (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    study_id bigint NOT NULL REFERENCES research.studies(id),
    scenario_code text NOT NULL CHECK (btrim(scenario_code) <> ''),
    model_version text,
    evaluated_at timestamptz NOT NULL DEFAULT now(),
    outcome text NOT NULL CHECK (btrim(outcome) <> ''),
    reason_code text,
    score numeric(5,2) CHECK (score BETWEEN 0 AND 100)
);

CREATE TABLE research.survey_instruments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code text NOT NULL CHECK (btrim(code) <> ''),
    version text NOT NULL CHECK (btrim(version) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    UNIQUE (code, version)
);

CREATE TABLE research.survey_items (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    instrument_id bigint NOT NULL REFERENCES research.survey_instruments(id),
    item_no smallint NOT NULL CHECK (item_no > 0),
    construct_code text,
    prompt text NOT NULL CHECK (btrim(prompt) <> ''),
    min_value smallint NOT NULL,
    max_value smallint NOT NULL CHECK (max_value >= min_value),
    UNIQUE (instrument_id, item_no),
    UNIQUE (id, instrument_id, min_value, max_value)
);

CREATE TABLE research.survey_submissions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id bigint NOT NULL REFERENCES research.test_sessions(id),
    instrument_id bigint NOT NULL REFERENCES research.survey_instruments(id),
    submitted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, instrument_id)
);

CREATE TABLE research.survey_answers (
    submission_id bigint NOT NULL,
    item_id bigint NOT NULL,
    instrument_id bigint NOT NULL,
    min_value smallint NOT NULL,
    max_value smallint NOT NULL,
    answer_value smallint NOT NULL CHECK (answer_value BETWEEN min_value AND max_value),
    PRIMARY KEY (submission_id, item_id),
    FOREIGN KEY (submission_id, instrument_id) REFERENCES research.survey_submissions(id, instrument_id),
    FOREIGN KEY (item_id, instrument_id, min_value, max_value) REFERENCES research.survey_items(id, instrument_id, min_value, max_value)
);

ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.studies ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.test_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.task_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.match_trials ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.survey_instruments ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.survey_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.survey_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research.survey_answers ENABLE ROW LEVEL SECURITY;
