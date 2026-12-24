## 2026-12-25 · feat(seat plan): a guest who declines and later says yes gets the same seat back

- A decline frees the guest's seat, and the old seat was kept nowhere. A guest who changed their mind came back with no seat even when their own chair was still empty.
- The freed seat is now remembered, privately, one row per guest. When the guest is coming again they sit back in the same chair at the same table, only if the table is still there, the chair was not removed, nobody else sits in it and the table has room.
- If it is taken they stay unseated, and the seat plan lists them as needing a seat, as before. No other guest is ever moved.
- It works whoever changes the reply, because both halves sit in the database where every path meets.
- Once a guest is seated anywhere the old seat is forgotten.

**Needs a migration** (`20271393490003`, additive and re-runnable). Until it is applied a returning guest is unseated, as today; no app code depends on it.

SPEC IMPACT: owner 25 Dec 2026, choice 2 of 4.
