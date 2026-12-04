## 2026-12-04 · fix: round two of Admin › Problems, each at its cause

- **The version check is not a hung button.** `BUTTON_TIMEOUT · route:/api/health` on the guest's invitation (22 times) was the stale-tab check run when a phone shows the tab again. `/api/health` does no work, so a missing answer is the guest's connection. Its timeout is no longer filed; its 5xx still is.
- **A wrong password is not a fault.** `signInInPlace` marks GoTrue's "Invalid login credentials" (and empty boxes) as the person's refusal (`lib/form-refusal.ts`, `isWrongCredentials`). Network, server, rate-limit and lookup failures are still filed.
- **A photo deleted twice.** `DB ZERO ROW · DELETE papic_photos` came from three quick taps on the Memories bulk delete's Continue. The press now sends once, and `deletePhotoForever` reads the row again before the DELETE: already gone is done.
- **The Maker's canvas is not a dead end.** The Event Hub Maker's RSVP canvas is a frame ending in `#your-details`. A framed load is no longer judged as a link the couple followed.
- **An empty lock-request sweep sends no UPDATE.** The expiry and reminder RPCs timed out with nothing pending: `event_vendors`' statement-level trigger refreshes four materialized views even for a zero-row UPDATE. The sweep counts pending requests first. The cure, a narrower trigger, is a migration for Ship.

SPEC IMPACT: None
