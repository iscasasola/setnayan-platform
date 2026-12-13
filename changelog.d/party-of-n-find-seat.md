## 2026-12-10 · fix(find-seat): the door pass prints the party a guest brings again

**The bug.** On Find your seat, a seated guest's door pass is meant to print "party of N · names" for every named plus-one who is coming. It printed nothing for anyone.

**The cause.** Inside the page's `if (table)` block, the table's seat assignments were read into a variable called `seatRows`. That name shadowed the guest's own `seatRows` (who they bring). So `companionNames` was handed rows with no `plus_one_of_guest_id` and always answered `[]`. An `as unknown as CompanionSeatRow[]` cast hid the mismatch from the typechecker.

**The fix.**
- The table's rows are now named `tableSeatRows`.
- `companionNames` gets the guest's plus-one rows, with no cast; the types line up on their own.
- A refused read of those rows still leaves the line off.

**Held by** `lib/guest-hub-speed.test.ts`. It runs the real page through `lib/guest-hub-speed.harness.ts`, whose guest Ana now brings a named plus-one, Ben. The pass must read "party of 2 · Ben…". The test failed on `main` before the fix.

SPEC IMPACT: None. The shipped behaviour (2026-10-22, "party of N counts every named seat who is coming") is restored; nothing new is decided.
