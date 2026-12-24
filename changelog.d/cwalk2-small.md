## 2026-12-24 · fix(suppliers): a refused payment says why, and a shop is the same two letters everywhere

- Supplier page › Log a payment: when the payment is refused, the line under the button is the reason ("This is your first payment to … Record it under Amount to pay"), and what was typed stays. It used to say only that it could not be confirmed. A lost signal still says to check before recording again.
- A shop with no logo is marked by one rule (`shopInitials`). The same shop was "RC" on its chapter and "RP" on the list; the chapter page, the couple's list, Budget, Chats, the event settings, the stories, Check a date and the account switcher now agree.

SPEC IMPACT: None.
