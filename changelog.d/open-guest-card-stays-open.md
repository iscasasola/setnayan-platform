## 2026-12-30 · fix(guests): an open guest card stays as you left it

A guest's card opened from the list was replaced by a fresh copy, with every row shut, each time the page behind it was drawn again: after a save, or when a notification arrived. The card on screen now stays, and its details are refreshed in place. The page's own copy still takes over when it carries a message (a failed save, a new QR) or when the refresh fails.

SPEC IMPACT: None
