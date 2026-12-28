## 2026-12-28 · fix(pricing): no grey panel behind the pricing page on phones

- `/pricing` painted its own page grey inside the public frame's white column, so on a phone a grey box stopped short of the screen edges with the words against its side. The page now takes the frame's background, like `/for-suppliers` and `/papic`.
- The small white picture beside the prices gets the page's thin outline, so it keeps its edges on white.

SPEC IMPACT: None
