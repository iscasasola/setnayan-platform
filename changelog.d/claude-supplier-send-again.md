## 2026-12-13 · fix(suppliers): the record card always offers Send again

Owner, verbatim: *"if I have sent the invitation and they have not clicked it, there is no way for me to send again."*

- On the self-added supplier's record card, Send was a third bare icon beside Download and Copy link. Nothing on the
  card said the invite could be sent again. It is now a worded press: **Send again** once the link is out (sent ·
  opened · declined · expired). It reads **Send invite** only when the link's status could not be read.
- Pressing it sends the **same live link** through the one writer (`createManualVendorInvite`). A new link is made only
  when the old one has expired or was declined. The share sheet, Copy link and the QR are unchanged, and the line
  under the presses says "Link sent 2 days ago · not opened yet".
- Every card state, at 375 px: never opened / opened → **Send again**; expired or declined → a fresh link and **Send
  again**; joined → **Review and approve** (nothing to resend). Shots: `build-sessions/supplier-send-again/`.
- The Cancel / Save bar that floated mid-sheet was already fixed in #9037 (the Sheet's own foot), and that fix is live.
- 🔒 `lib/the-supplier-invite-funnel.test.ts` § 7, `a-self-added-supplier-shares-its-invite.test.ts`.

SPEC IMPACT: None.
