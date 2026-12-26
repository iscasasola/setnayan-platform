## 2026-12-26 · fix(live): a camera comes back after a network gap

- When a camera's connection ends, the control room asks for it again until it is back: every 3 seconds, after a minute every 10. Until now a longer gap needed a reload on one of the two sides.
- While it is away the tile says "This camera lost its connection. It is coming back." instead of its last picture.
- A phone that leaves the camera page on purpose, and a camera taken off the list, are not asked for.
- With two control rooms open, the one that had the camera asks and gets it back.

SPEC IMPACT: None.
