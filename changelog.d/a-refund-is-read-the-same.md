## 2026-12-30 · fix(money): a refund is read the same everywhere

- **What a shop gave back is not paid any more, on both sides and on every screen.** ₱30,000 agreed, ₱15,000 paid and given
  back: the hosts' Budget, Home and supplier page and the shop's chat, client page, clients list and Money page all read ₱0
  paid with "₱15,000 given back" beside it, and ₱30,000 still to pay while the booking stands. A part given back works the
  same way. The payment stays in the list with the amount that was recorded.
- **A payment that is open again only because the shop gave the money back reads "To agree", on both sides.** It has no
  day, so it is never due, overdue or in a reminder. When the shop asks for it, it gets the day the shop asked for. A
  payment that was never paid keeps its own day.
- **The shop's year takes a refund off in the month it was recorded.** The month of the payment is not rewritten.
- An ask for payment that was paid stays answered after a refund.
- When the refunds can't be read, the page says that part couldn't load. It never shows a paid sum without them.
- **Due next in Budget lists the days of an agreed payment plan.** It said "Nothing is due" when the days were in the plan.
  An estimated plan is left out until the shop asks for the payment.
- **A report says where it is:** "With Setnayan · moved up in 6d 22h if not settled", then "With Setnayan · moved up". It is never settled by itself.
- **When the hosts report a problem, the shop hears it:** the owner, the Shop Managers and whoever holds the client, in the
  app (the owner by email too, as before), and as a line on Today until it is settled or they press "Got it". The form says who is told, and that what is
  written stays with Setnayan.
- **A payment the hosts remove says so in the chat:** "Payment taken back · ₱15,000". "Payment logged" no longer stands there
  alone.
- A coordinator's Today no longer lists a payment as something they did: only hosts record payments.
- A teammate who may not open a chat reads that it is not open to them, instead of "No conversation with this client yet".

SPEC IMPACT: None
