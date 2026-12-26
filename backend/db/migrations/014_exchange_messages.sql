ALTER TABLE public.messages
    ADD COLUMN exchange_id bigint REFERENCES public.exchanges(id);

CREATE INDEX messages_exchange_id_idx ON public.messages(exchange_id)
    WHERE exchange_id IS NOT NULL;
