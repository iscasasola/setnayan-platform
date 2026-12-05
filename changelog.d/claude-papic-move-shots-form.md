## 2026-12-05 · feat(admin): Papic "Check what moves" form redrawn — three steps, one main button, every state said

Owner-approved drawing "Papic move shots form" (5 Dec 2026). Admin › Papic storage › "Move shots to the right event" (`app/admin/papic-storage/move-shots-form.tsx`), layout only.

- One card, three steps (which seats · why · what moves). Each seat ID is checked as typed with the server's own test; a half paste says "Paste the whole seat ID…" at the field. The fields are the house boxed `TypedRow`; "A different person" is the house switch (a real checkbox with `role="switch"`, still posts `allow_other_person=on`).
- One main button at a time: "Check what moves" waits for both IDs + a 10-character reason (removes the logged fault: pressing Check empty); after a passing check "Move them" is main and the check becomes a "Check again" link. Phone folds steps 1–2 to one line with "Change"; desktop keeps them open beside the result.
- Result: total, From → To seats, the different-account warning right under the seats, counts grouped "Moves with them" / "Removed, they belong to the old event" / "Photo credits". Distinct states: checking (Ghost), couldn't check, you changed a field (old result greyed, "Move them" gone), moving, nothing was moved, moved (+ "Move another seat").
- Unchanged: `moveShots(form, 'check' | 'move')`, the posted names, the confirm box. Guard: `app/admin/papic-storage/the-move-form-keeps-every-control.test.ts`.

SPEC IMPACT: None (builds an approved drawing; no ruling changes).
