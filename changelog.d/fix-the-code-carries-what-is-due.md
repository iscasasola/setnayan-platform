## 2026-12-30 · fix(money): the code to pay a supplier with carries the amount on the card

- The code a host scans to pay a supplier carries exactly the amount the pay card shows: the first payment while that is due, and a later payment's own amount after it. When the card names no amount, the code carries none.

SPEC IMPACT: None.
