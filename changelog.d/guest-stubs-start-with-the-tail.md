## 2026-12-09 · fix(hub): the guest's claim stubs leave with the tail, so hub and Me are 8 deep again

`main` was red on `unit tests (1/3)`: `lib/guest-hub-speed.test.ts` measured the Event Hub and Me at **9** round trips in single file (budget 8). #8874 (claim stubs) asked `readGuestClaimStubs` *after* the guest tail's other awaits. #8914 (the tail leaves together) then set the depth budget without it. Each PR was green on its own; together they were not.

- **`app/[slug]/page.tsx`:** the stubs read now starts beside the pass card, with the rest of the guest tail. It is not chained to the pass card, and is awaited on every path. The strip under the ticket still uses it only for a real ticket (`passCard === 'pass'`).
  - This adds no read. Me's Your stubs (`YourNumberCard`) already asks the same `cache()`d read, with the same arguments, for every real guest.
  - The read never rejects: a failed read is `null`, which shows as "Couldn't read your stubs".
- **Guard re-anchored, intent kept:** `lib/the-guest-page-starts-its-reads-together.test.ts` lists `readGuestClaimStubs` among the reads started ahead. It is held like the rest of the tail: started after the guest's own row, asked once, and awaited with no exit between.
- **Measured:** `lib/guest-hub-speed.test.ts` passes 8/8 (hub and Me back to 8 deep). With the stub read removed it was also 8, so the stubs were the extra round trip. The 231 test files that read the guest page pass, 1743/1743.

SPEC IMPACT: None. A speed fix; what each page shows is unchanged.
