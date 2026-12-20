CREATE TABLE public.user_blocks (
    blocker_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    blocked_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

CREATE INDEX messages_conversation_history_idx ON public.messages (conversation_id, id DESC);
CREATE INDEX notifications_recipient_history_idx ON public.notifications (recipient_id, id DESC);

CREATE FUNCTION public.notify_activity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    other_user bigint;
    notice text;
BEGIN
    IF TG_TABLE_NAME = 'messages' THEN
        INSERT INTO public.notifications (recipient_id, kind, message_id) VALUES (NEW.recipient_id, 'message', NEW.id);
    ELSIF TG_TABLE_NAME = 'exchanges' THEN
        INSERT INTO public.notifications (recipient_id, kind, exchange_id) VALUES (NEW.receiver_id, 'exchange_pending', NEW.id);
    ELSE
        SELECT CASE WHEN e.sender_id = NEW.changed_by_user_id THEN e.receiver_id ELSE e.sender_id END
        INTO other_user FROM public.exchanges e WHERE e.id = NEW.exchange_id;
        notice := 'exchange_' || NEW.status;
        INSERT INTO public.notifications (recipient_id, kind, exchange_id) VALUES (other_user, notice, NEW.exchange_id);
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER notify_message AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER notify_offer AFTER INSERT ON public.exchanges FOR EACH ROW EXECUTE FUNCTION public.notify_activity();
CREATE TRIGGER notify_exchange_decision AFTER INSERT ON public.exchange_status_history FOR EACH ROW EXECUTE FUNCTION public.notify_activity();

CREATE FUNCTION public.notify_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT count(*) FROM public.exchange_confirmations WHERE exchange_id = NEW.exchange_id) = 2 THEN
        INSERT INTO public.notifications (recipient_id, kind, exchange_id)
        SELECT user_id, 'exchange_completed', NEW.exchange_id FROM public.exchange_confirmations WHERE exchange_id = NEW.exchange_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER notify_exchange_completed AFTER INSERT ON public.exchange_confirmations
    FOR EACH ROW EXECUTE FUNCTION public.notify_completion();
