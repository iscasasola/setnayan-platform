## 2026-12-30 · fix(suppliers): an estimated payment says it is an estimate

When a supplier is booked with no payment plan agreed, Setnayan shows a half-and-half split as a guide. The client page
showed that guide as if it were agreed: an amount due on a day, then "Was due", then "Overdue".

- It now says "Estimated" wherever its amount or its day stands: on top of the chat, on Details, on the payment page, on
  the schedule, in the clients list, and on the hosts' side.
- It is never late and never sorted among the payments that are due. The totals are the same and say how much of them is
  estimated.
- The button says "Ask for a payment" and the card asks which one. The form does not fill in an amount nobody agreed to.
- The hosts read "No amount set yet" and who will ask for it, until the supplier has asked.
- A booking with no plan and no payment says "None recorded yet", not that the payments could not load.
- A payment that came in partly says what is left of it.
- The chat's payment card offers the two estimated amounts, marked "estimated", beside "Another amount".
- Nobody is said to be waiting for a payment nobody asked for, and an estimate is never the hosts' next step.
- Once the shop asks for one of those amounts it is a real payment on both sides: "Asked · due Dec 31", with the day the
  shop asked for. The other amount stays an estimate, and the button does not ask for the same amount twice.

Example: agreed for ₱30,000, no plan. The shop reads "Estimated · ₱15,000 · Dec 30" and "Ask for a payment". The hosts read
"No amount set yet" and who will ask for it, and "Estimated · Dec 30" beside the ₱15,000 in the plan.

Held by `lib/an-estimate-says-estimated.test.ts`: an estimate is never overdue, never sorted up as due, and never on the
hosts' next step.

SPEC IMPACT: None.
