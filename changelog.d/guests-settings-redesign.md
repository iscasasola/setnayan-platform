## 2026-12-12 · feat(guests): Guests settings leads with Lock guest list, and its lock moves

- **The one main button is Lock guest list.** A card at the top of Guests settings shows the count, whether the list is open or locked, the reply-by date and when replies close, then Lock guest list. It is the sheet's only filled button; Copy and Requests to join are neutral.
- **The rows are grouped in cards:** Guest list (Requests to join, How guests get in, Download as Excel), Reply window, RSVP questions, Plan the day (March). Two columns on a desk, one on a phone. The two reply groups show only where guests reply.
- **Finalize reads Lock and Reopen reads Unlock** in this sheet, its confirm and its help answer. The action, the stored stamp and who may press it are unchanged.
- **The lock icon animates** when the list locks and unlocks (`components/lock-move-icon.tsx`, the one timing table; still under reduced motion).

Drawing: Fable mockup `guests-settings-mockup.html`, approved by the owner 11-12 Dec 2026 ("build it").

SPEC IMPACT: Guests settings order and words. March leaves the top of the sheet (replaces frame G3's order, owner 1 Dec 2026); the sheet says Lock / Unlock for Finalize / Reopen. The corpus DECISION_LOG row is still to be written.
