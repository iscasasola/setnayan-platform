## 2026-12-15 · fix(seating): a joined set's spots are saved in one write

Seating QA (#9108): `commitWeld` saved the pieces of a joined set or a serpentine one UPDATE at a time, so a failure midway left part of the set moved (the editor re-laid it on load).

- **New migration** `20271387244169_commit_weld_is_one_write`: `commit_weld(p_event_id, p_lock_id, p_poses)` checks the seating editor lock (`assert_seating_lock_held`) and writes every piece in ONE statement in one transaction. A bad pose or a lost lock writes nothing. SECURITY INVOKER (the caller's RLS on `event_tables` decides, as before); anon cannot execute it. Exposure baseline: one added `func` line (authenticated, not SECURITY DEFINER).
- **`commitWeld`** calls it once. The old per-row writes run only when the function is not deployed yet (a preview ahead of its migration). A lost lock is the typed SeatingLockError. It now also refreshes Guests › Seats (`/dashboard/{id}/guests`), which draws the same tables.
- **Guards:** `app/dashboard/[eventId]/seating/a-set-is-saved-in-one-write.test.ts`, `tests/db/a-set-is-saved-in-one-write.db.test.ts`.
- **Server actions:** no new export. No email.

SPEC IMPACT: None. Same behaviour, now all-or-nothing.
