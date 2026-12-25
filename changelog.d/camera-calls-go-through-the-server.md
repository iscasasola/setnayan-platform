## 2026-12-25 · fix(papic): the guest camera's calls go through the server

- Taking a photo, answering a challenge, choosing to share the answer and tagging a table-mate work as before; five database functions behind them now answer only our own routes, which read the guest's pass first (migration `20271399498760`).
- No page changes. New database test; three older tests follow the rule.

SPEC IMPACT: None.
