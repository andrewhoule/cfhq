-- Apply in one transaction. The existing queue delivers alerts to the HQ owner.
CREATE TABLE public.admin_notification_preferences (
  kind text PRIMARY KEY CHECK (kind IN ('timer', 'viewed', 'signed', 'completed')),
  app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT true
);
REVOKE ALL ON public.admin_notification_preferences FROM PUBLIC;

-- Decide both channels when the event occurs. Keep the event for deduplication,
-- even when both channels are disabled, so it cannot be replayed later.
CREATE FUNCTION public.apply_notification_preferences() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  preference public.admin_notification_preferences%ROWTYPE;
BEGIN
  SELECT * INTO preference FROM public.admin_notification_preferences WHERE kind = NEW.kind;
  IF preference.app IS FALSE THEN
    NEW.dismissed_at := now();
  END IF;
  IF preference.email IS FALSE THEN
    NEW.next_attempt_at := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER apply_notification_preferences BEFORE INSERT ON public.admin_notifications
  FOR EACH ROW EXECUTE FUNCTION public.apply_notification_preferences();
