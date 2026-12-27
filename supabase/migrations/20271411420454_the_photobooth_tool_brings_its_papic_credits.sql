-- 📸 THE PHOTOBOOTH TOOL BRINGS ITS PAPIC CREDITS (owner 27 Dec 2026, on "one shop balance, with 1,000 credits included
-- in each paid month of the photobooth tool": "Yes, include 1,000").
--
-- A shop's photobooth photos are paid from its ONE wallet (`shop_papic_wallet_entries`, owner 23 Oct 2026). Every PAID
-- term of the tool puts its included credits there: the month row says 1,000, the year row twelve of them.
--   · How many = `vendor_billing_catalog.included_papic_credits`, set on the price row; nothing is typed in code.
--   · Written where the term is (an order turning paid), so a first purchase, a renewal and an admin approval all count.
--   · A free trial and a ₱0 order bring none: they are not a paid month.
--   · Once per order; a refunded or cancelled order takes them back, as a refunded pack does.
-- Both price rows are still INACTIVE: nobody can buy the tool, so nobody receives anything yet.

BEGIN;

ALTER TABLE public.vendor_billing_catalog
  ADD COLUMN IF NOT EXISTS included_papic_credits INTEGER
    CONSTRAINT vendor_billing_catalog_included_papic_credits_positive
    CHECK (included_papic_credits IS NULL OR included_papic_credits > 0);
COMMENT ON COLUMN public.vendor_billing_catalog.included_papic_credits IS
  'Papic credits one paid order of this row puts in the shop wallet (owner 2026-12-27, the Photobooth tool: 1,000 a paid month). NULL = none.';

-- Only where no number was set, so a re-run never undoes an admin's change.
UPDATE public.vendor_billing_catalog SET included_papic_credits = 1000
 WHERE sku_code = 'vendor_tool_booth_tool' AND included_papic_credits IS NULL;
UPDATE public.vendor_billing_catalog SET included_papic_credits = 12 * 1000
 WHERE sku_code = 'vendor_tool_booth_tool_year' AND included_papic_credits IS NULL;

CREATE OR REPLACE FUNCTION public.orders_bring_included_papic_credits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_credits INTEGER;
  v_shop    UUID;
BEGIN
  IF NEW.vendor_profile_id IS NULL OR public.vendor_maker_sku_months(NEW.service_key) IS NULL THEN
    RETURN NULL;
  END IF;

  IF NEW.status::TEXT IN ('paid', 'fulfilled') THEN
    IF NEW.trial OR COALESCE(NEW.confirmed_total_php, NEW.requested_total_php, 0) <= 0 THEN
      RETURN NULL;
    END IF;
    SELECT c.included_papic_credits INTO v_credits
      FROM public.vendor_billing_catalog c WHERE c.sku_code = NEW.service_key;
    IF v_credits IS NOT NULL THEN
      INSERT INTO public.shop_papic_wallet_entries (vendor_profile_id, delta, kind, order_id, note)
      VALUES (NEW.vendor_profile_id, v_credits, 'comp', NEW.order_id, 'Included with ' || NEW.service_key)
      ON CONFLICT (order_id, kind) WHERE order_id IS NOT NULL DO NOTHING;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW.status::TEXT IN ('refunded', 'cancelled') THEN
    -- What this order brought, never more: the row it wrote, not today's catalogue number.
    SELECT e.vendor_profile_id, e.delta INTO v_shop, v_credits
      FROM public.shop_papic_wallet_entries e
     WHERE e.order_id = NEW.order_id AND e.kind = 'comp';
    IF v_credits IS NOT NULL THEN
      INSERT INTO public.shop_papic_wallet_entries (vendor_profile_id, delta, kind, order_id, note)
      VALUES (v_shop, -v_credits, 'reversal', NEW.order_id, 'Refunded: ' || NEW.service_key)
      ON CONFLICT (order_id, kind) WHERE order_id IS NOT NULL DO NOTHING;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
COMMENT ON FUNCTION public.orders_bring_included_papic_credits() IS
  'Owner 2026-12-27: a paid tool order puts its included Papic credits (vendor_billing_catalog.included_papic_credits) in the shop wallet, once; a refund or cancellation takes back exactly what it brought. Trials and ₱0 orders bring none.';
REVOKE ALL ON FUNCTION public.orders_bring_included_papic_credits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_bring_included_papic_credits ON public.orders;
CREATE TRIGGER orders_bring_included_papic_credits
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_bring_included_papic_credits();

COMMIT;
