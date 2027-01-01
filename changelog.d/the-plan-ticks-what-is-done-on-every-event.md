## 2027-01-01 · fix(plan): a debut, a birthday and the other events tick the tasks that are already done

- On a wedding the plan ticks a task by itself once it is done in the app: the caterer is booked, the budget is set, guests are on the list, the list is locked. On every other type of event those tasks stayed open until somebody ticked them by hand. They now tick the same way: budget, guest list, final headcount, theme, and the suppliers each type's plan names.
- A task that asks for two things at once, such as "Choose your debut gown & escort attire", is still ticked by the hosts.
- A tick the hosts take off stays off, on a wedding too. Before, the app ticked it again the next time the plan was opened.
- When the app ticks several tasks at once, Today does not list them as done today.
- Budget, "Due next" with no dated payment: when something is still owed it says so, "No payment dates yet. ₱30,000 still to pay.", instead of "Nothing is due."
- After a confirmed payment a change cannot bring the total under the agreed price. The sentence now gives that reason: "the price you agreed, because a payment is already confirmed". It said "what they paid for", also when only a first part was paid.
- On a booked supplier, Book & Budget says to ask for a change, no longer for an updated quote.
- A supplier priced by the head shows in Budget how many guests the price is for, when the booking holds that number. Locking the guest list says "Locking doesn't change any price." when the planned count sets the number and every such supplier is already priced for that many.
- Home lists a task as done on the same open that ticked it, not one load later.
- The locked guest list says "Locked at 40 heads. Guests can no longer reply."

SPEC IMPACT: None
