## 2026-12-27 · fix(guests): the guest import reads the whole list

- Importing a guest file compares it with every guest on the list, on events of any size. If the list cannot be read whole, nothing is added and the page says so.

SPEC IMPACT: None.
