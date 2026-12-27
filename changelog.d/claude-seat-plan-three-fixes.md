## 2026-12-26 · fix(seating): a deleted table no longer blocks Done, a typed table name sticks, and a guest who declines is never seated on Done

- **A table deleted with changes still waiting blocked Done every time after.** The waiting list still named the table, the server refused it, and the list stops at the first refusal. The list is now settled on the plan as it is (`lib/seat-plan-settle.ts`): people headed for that table go back to "To seat", its chair changes are dropped, everything else is saved, and Undo on the table brings its changes back. A chair change on a table that is gone answers in plain words instead of a 500.
- **"Table 1" could not be typed over an automatic name.** A table showing "Reyes family" over a stored "Table 1" read the typed name as "no change", so it kept being renamed as guests moved. The name a host types now stays. The automatic naming rule itself (owner R6) is unchanged.
- **A guest who declined while their new seat waited for Done was seated anyway**, or made Done refuse an auto arrange or a swap. They are left off, the others are seated, and the plan says so. (Saved seats were already freed by the database when a guest declines.)
- 🔒 `lib/seat-plan-settle.test.ts` · `lib/table-auto-name.test.ts` · `lib/table-names-have-one-reader.test.ts`

SPEC IMPACT: None. The rules already decided (seat changes wait for Done, a decline frees the seat, a typed name is the host's) now hold in these cases.
