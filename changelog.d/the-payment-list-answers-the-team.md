## 2026-12-30 · fix(supplier): the payment list answers the shop's team

- Clients › Money, the clients list, one client and the shop's graph ask for the payments by shop: the owner and a Shop Manager read the whole shop, an Account Manager and a Branch Manager the clients given to them.
- `vendor_payday_installments(p_vendor_profile_id)`; without a shop named it answers as before.
- The clients list names a payment that is open again after a refund first ("next ₱15,000 to agree"), before one that has a day.

SPEC IMPACT: None
