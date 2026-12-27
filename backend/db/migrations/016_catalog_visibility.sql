-- Custom titles remain available to their listings and exchanges.
ALTER TABLE public.skills ADD COLUMN is_catalogued boolean NOT NULL DEFAULT true;

UPDATE public.skills s SET is_catalogued = false
WHERE EXISTS (SELECT 1 FROM public.user_services l WHERE l.skill_id = s.id AND l.title IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM public.user_services l WHERE l.skill_id = s.id AND l.title IS NULL);
