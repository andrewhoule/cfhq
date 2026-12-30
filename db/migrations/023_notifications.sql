-- Apply in one transaction. Existing signatures and imported PDFs don't generate events.
ALTER TABLE public.maintenance_agreements
  ADD COLUMN first_viewed_at timestamptz,
  ADD COLUMN last_viewed_at timestamptz;
ALTER TABLE public.time_entries ADD COLUMN suppress_reminder boolean NOT NULL DEFAULT false;

CREATE TABLE public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('timer', 'viewed', 'signed', 'completed')),
  agreement_id uuid REFERENCES public.maintenance_agreements(id) ON DELETE CASCADE,
  timer_id uuid UNIQUE REFERENCES public.time_entries(id) ON DELETE CASCADE,
  owner_id text,
  subject text NOT NULL,
  client_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  dismissed_at timestamptz,
  resolved_at timestamptz,
  email_sent_at timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz DEFAULT now(),
  UNIQUE (agreement_id, kind),
  CHECK ((kind = 'timer' AND timer_id IS NOT NULL AND owner_id IS NOT NULL AND agreement_id IS NULL)
      OR (kind <> 'timer' AND timer_id IS NULL AND owner_id IS NULL AND agreement_id IS NOT NULL))
);
REVOKE ALL ON public.admin_notifications FROM PUBLIC;
CREATE INDEX notification_inbox ON public.admin_notifications(created_at DESC)
  WHERE dismissed_at IS NULL AND resolved_at IS NULL;
CREATE INDEX notification_delivery ON public.admin_notifications(next_attempt_at)
  WHERE next_attempt_at IS NOT NULL;

-- Save each event in the transaction that changed the agreement, regardless of signer route.
CREATE FUNCTION public.record_agreement_notification() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_kind text;
BEGIN
  IF OLD.signed_at IS NULL AND NEW.signed_at IS NOT NULL THEN
    event_kind := 'completed';
  ELSIF OLD.signature IS NULL AND NEW.signature IS NOT NULL THEN
    event_kind := 'signed';
  ELSIF OLD.first_viewed_at IS NULL AND NEW.first_viewed_at IS NOT NULL THEN
    event_kind := 'viewed';
  ELSE
    RETURN NEW;
  END IF;
  INSERT INTO public.admin_notifications(kind, agreement_id, subject, client_name)
    VALUES (event_kind, NEW.id, coalesce(NEW.title, 'Maintenance Agreement'), NEW.client_name)
    ON CONFLICT (agreement_id, kind) DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER agreement_notification AFTER UPDATE OF first_viewed_at, signature, signed_at
  ON public.maintenance_agreements FOR EACH ROW EXECUTE FUNCTION public.record_agreement_notification();

CREATE FUNCTION public.resolve_timer_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.admin_notifications SET resolved_at = now(), next_attempt_at = NULL
    WHERE timer_id = NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER timer_notification AFTER UPDATE OF stopped_at ON public.time_entries
  FOR EACH ROW WHEN (OLD.stopped_at IS NULL AND NEW.stopped_at IS NOT NULL)
  EXECUTE FUNCTION public.resolve_timer_notification();
