-- Apply after 018 in a transaction. Only replace the former default.
ALTER TABLE public.organizations ALTER COLUMN color SET DEFAULT '#808080';
UPDATE public.organizations SET color = '#808080' WHERE color = '#0f766e';
