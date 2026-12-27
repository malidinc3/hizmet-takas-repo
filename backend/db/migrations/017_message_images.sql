ALTER TABLE public.messages ADD COLUMN image_key text;
CREATE UNIQUE INDEX messages_image_key_idx ON public.messages(image_key) WHERE image_key IS NOT NULL;
