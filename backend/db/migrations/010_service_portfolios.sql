ALTER TABLE public.portfolio_items
    ADD COLUMN service_id bigint,
    ADD CONSTRAINT portfolio_service_owner_fk FOREIGN KEY (user_id, service_id)
    REFERENCES public.user_services(user_id, id);

CREATE INDEX portfolio_user_service_idx ON public.portfolio_items(user_id, service_id, position, id);
