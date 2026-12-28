## 2026-12-28 · fix(db): a function that writes names who runs it

- The remaining database functions that write are given by name to the roles that call them: the signed-in app and its server, or the server only. What they do is unchanged.
- The written list of exceptions is empty, and the check no longer has one.

SPEC IMPACT: None.
