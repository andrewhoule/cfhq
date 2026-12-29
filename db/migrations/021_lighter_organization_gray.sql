ALTER TABLE public.organizations ALTER COLUMN color SET DEFAULT '#a3a3a3';
UPDATE public.organizations SET color = '#a3a3a3' WHERE color = '#808080';
