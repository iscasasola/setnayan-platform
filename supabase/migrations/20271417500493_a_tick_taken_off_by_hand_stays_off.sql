-- A plan task ticked by the app and taken off by the hosts stays off.
--
-- The plan ticks a task by itself when the event already shows it done (a budget is set, a caterer is booked). Nothing
-- remembered that the hosts had taken such a tick off, so the next time the plan opened it was ticked again. The day a
-- tick is taken off is now kept on the task, and the app leaves a task with such a day alone. Ticking it again clears it.
--
-- One column and one trigger function of the same name. No policy, no grant and no existing row changes: the table's
-- grants are for the whole table. Safe to run twice.

ALTER TABLE public.event_checklist_items ADD COLUMN IF NOT EXISTS unticked_at TIMESTAMPTZ;

COMMENT ON COLUMN public.event_checklist_items.unticked_at IS
  'When a done task was taken back to pending. Set and cleared by the trigger; the app never ticks a task that has it.';

CREATE OR REPLACE FUNCTION public.tg_event_checklist_items_completed_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'done' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  ELSIF NEW.status = 'pending' THEN
    NEW.completed_at := NULL;
  END IF;
  -- The app only ever ticks: done back to pending is a person's own press.
  IF NEW.status = 'done' THEN
    NEW.unticked_at := NULL;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'done' THEN
    NEW.unticked_at := now();
  END IF;
  RETURN NEW;
END;
$$;
