## 2026-12-23 · fix(security): shop and account actions check who is asking; new selfies are stored privately

- Database guards on shop and account rows cover the moderation and standing columns. Privileged account columns are written by the server only (migration `20271391662865`).
- Shop actions that write with the server's rights now ask for the person's role: contracts, marking a service complete, guest-count charges, service cards. Marketing keeps editing a card's words and photos.
- A paused team seat carries no role anywhere in the app, matching the database.
- Three event actions are limited to the event's hosts.
- New guest selfies go to the private bucket and are shown through signed links scoped to the event. Selfies taken earlier still show and can still be deleted.

SPEC IMPACT: None. The six-role map (owner, 19 Nov 2026) and the admin areas and levels (13 Nov 2026) are enforced as written.
