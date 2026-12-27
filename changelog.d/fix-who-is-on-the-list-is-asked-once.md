## 2026-12-27 · fix(guests): who is on the list has one answer

- An account, a seat and a pass are now all checked against the same thing: a live guest who has been accepted. Someone the hosts accept is recognised at once; someone declined, removed or taken back is not.
- A check that could not be made is never a yes for an account.

SPEC IMPACT: None.
