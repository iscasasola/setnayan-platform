## 2026-12-30 · fix(event-hub): a non-wedding's Event Pro list names no wedding parts

A debut's Event Pro unlock read "One unlock covers all 14: … Save-the-Date video … Photos in your Love Story …". A debut's page has neither part (`resolveWeddingOnlyParts`).
- `websiteProItemsFor(parts)` drops an item for a part the type lacks. The list and its count follow: a debut, birthday or christening sees 12; a wedding still sees 14.
- Used by the Event Hub's Pro offer (`resolveHubProOffer`) and every `ProLockPanel` (the Maker, Details' record editor); the home lab's `?view=pro` honours `&type=`.

SPEC IMPACT: None.
