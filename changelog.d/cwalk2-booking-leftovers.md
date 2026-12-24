## 2026-12-24 · fix(bookings): a corrected first payment is the one the shop confirms, and "paid" means it arrived

- Sending the first payment again after "Not received" kept the old amount: ₱60,000 typed by mistake and sent again as ₱17,500 still asked the shop to confirm ₱60,000. The new amount, method and reference now replace the refused ones. A confirmed payment is never rewritten.
- "Payments so far" counted money the shop had not confirmed, and money it said never arrived ("₱60,000 paid of ₱35,000 · paid in full"). It now follows the one rule every other total uses: confirmed money is paid, the rest reads "waiting to be confirmed", a refused payment counts for nothing, and more than the price is said as over the price. A refused later payment no longer moves the plan on to the next one.
- "Report a problem" on a paid booking did nothing. From a supplier's workspace, Schedule, Sponsors, Story Maker and Find a supplier, a link to a page that opens on top (a dispute, a review, a quote, the budget) now opens that page.
- When a couple cancels, the shop's chat says so; it used to end with "The booking is confirmed". The notice names the couple's event when the host has no name on file, never part of their email address.
- "Cancel booking" with no signal says the signal was lost, not "Failed to fetch".
- The shop's chat on a small phone: the first row that waits on them ("₱17,500 · Answer") always shows. The row names the reservation fee, not the app's own note.
- The dispute form says "What is it about?" and "Send report". A guide's last step says "press Finish" over its Finish button.

SPEC IMPACT: None.
