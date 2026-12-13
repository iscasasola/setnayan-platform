## 2026-12-09 · fix(fee gate): the booking fee gates every supplier write, not just the pages

The booking fee unlocks the event (owner, 20 Sep 2026). The pages were locked, but several server actions behind them still saved for a shop whose fee was unsettled. Each now asks the same gate first (`eventFeeBlocksAction`, fail open on an unreadable fee) and refuses in its existing words.

- **Newly gated:**
  - the Song Desk (`requireSongDeskAct`: the inbox, decide, open/pause) and the band's sets for the event (create, edit, delete, add a song)
  - the cocktail booths and signs (all 8 writes), the editorial media (submit, remove), the Script save
  - the Schedule's writer `suggestScheduleChange` (taking back your own request stays open) and the Papic Challenge
  - stage notes, the floor's seat lookup (coordinator and crew) and the crew's schedule asks; a crew phone is gated by the shop behind its pass, as the crew page already is
  - the timeline file `calendar.ics` (403 with the fee's words), the Papic album import (both steps)
  - the event-files dispatcher: what adds to the event (file, map, chat file, tag, wrap-up, album share ON) waits for the fee; taking back (remove, untag, share OFF) never does
- **One wrapper, not a new check:** `callerEventFeeBlocksAction` in `lib/vendor-event-fee-access.server.ts` runs the usual order (signed in → own shop → booked here → `eventFeeBlocksAction`) for actions that had not resolved the shop.
- **Guard:** `app/vendor-dashboard/the-fee-gates-every-write.test.ts` names every export of each per-event supplier module as gated (and checks its body, or its one helper, takes and acts on the gate) or open with a reason. A new ungated export fails it.
- **Stays open on purpose:** this booking's money and handshake (deposits, change orders, lock, payment asks, date and deletion answers), what the couple is owed (handover, mark delivered), the shop's private notes, its shop-wide portion rules, a report to admin, purchases.
- **Not closed here (SQL, needs a migration):** the SECURITY DEFINER RPCs and RLS writes behind these actions do not ask `vendor_event_fee_gate_stage`, so a direct PostgREST call still reaches them. Listed in the PR.

SPEC IMPACT: None
