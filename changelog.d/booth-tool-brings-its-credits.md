## 2026-12-27 · feat(photobooth): a paid month of the tool brings 1,000 Papic credits, and the camera says how many are left

Owner, 27 Dec 2026, on one shop balance with 1,000 credits in each paid month of the photobooth tool: "Yes, include 1,000."

- `vendor_billing_catalog.included_papic_credits`: how many credits a paid order of a price row puts in the shop's one wallet. Photobooth: 1,000 a month, 12,000 with a year. Any other paid tool can carry its own number in the same column.
- Written once when the order is paid (first buy, renewal, admin approval). A trial and a ₱0 order bring none; a refund takes back exactly what the order brought.
- The scanner's camera shows the shop's credits: "962 credits left", "Running low" under a tenth of a month's credits, then "No credits left. Photos wait on this phone."
- The shop wallet's list says where they came from: "+1,000 · Included with Photobooth".
- Both price rows are still inactive: nobody is charged or credited yet.

SPEC IMPACT: `0012_papic/Photobooth_Photoman_Plan_2026-12-11.md` §6, `Camera_Bridge_USB_Any_Brand_Plan_2026-12-10.md` §7a.3 (superseded), `DECISION_LOG.md`.
