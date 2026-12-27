## 2026-12-27 · fix(db): a function that writes is run by the roles that call it

- Six functions that write are the server's own, and one is also called by the supplier pages signed in: the grants say
  so by name. What they do does not change.
- A guest's code, read by the seat finder and the photo tag, and a shop's count of real guests are about people on the
  list. Whoever still asks to join is not on it yet; let in, both work at once.
- `anon-rpc-surface` keeps a second written list, of functions that write; it may only get shorter.

SPEC IMPACT: None.
