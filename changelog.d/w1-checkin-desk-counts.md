## 2026-12-09 · fix(check-in): the desk counts arrivals among guests coming, walk-ins apart

Walk fault W1, found on prod. With 1 guest attending and 2 with no reply, checking in a no-reply guest by name made the desk read "Arrived 1 / 1 attending" with a full bar. The one guest who said yes had not arrived. The desk divided every check-in by the attending headcount, so these were two different groups. On the day, walk-ins could fill the bar or push it past 100% while confirmed guests were still missing.

- Check-in desk (`checkin-desk.tsx`): "Arrived X / N attending", the bar and the "Checked live … X of N arrived" line now count only arrivals among the guests whose reply is attending. That is the same group N counts (`headcountForBasis(…, 'attending')`, unchanged). Any other check-in (no reply, maybe, can't come) shows on its own line: "+2 not on the list as coming". Undo moves both numbers back. A guest accepted after the desk loaded counts as coming, and the total rises with them, so the bar never passes 100%.
- Souvenir desk (`souvenir-desk.tsx`) had the same defect: "Souvenirs given X / N" counted every claim. It now counts souvenirs given among the guests coming and shows the rest apart ("+1 to guests not on the list as coming").
- One rule for both desks: `arrivalsAmongComing` in `lib/checkin.ts`.
- 🔒 `lib/checkin.test.ts`: the walker's exact case (0 / 1 attending, +1 apart), undo in both directions, and a check that the count can never pass 100%.

Not changed: nobody's reply. The guest list's "N people checked in on the day", the after-event summary and the supplier's "N checked in" chip show all arrivals and never set them against the attending number, so they stay as they are.

SPEC IMPACT: None.
