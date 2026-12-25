## 2026-12-25 · fix(egifts): the gift sheet says what other guests see, and the couple hears of a gift

- When a guest sends toward a wish, the sheet and the thank-you now say it plainly: the amount joins the wish's total, which other guests see, but not who gave or the words. The approved per-item total itself is unchanged. A gift toward no wish still says that no other guest sees it.
- The couple gets one in-app notice when a guest says they sent a gift: "Tita Nene says they sent a gift · ₱2,500 toward the Air fryer. Check your own account for it." It repeats what the guest said; Setnayan never sees the money. No email. A retry of the same Send does not tell them twice.
- The couple's E-Gifts page points to "Gifts sent to you", where the gifts are listed.
- Migration: one new notice label (`guest_gift_told`). No table, grant or policy changes.

Guard: `lib/a-gift-told-reaches-the-couple.test.ts`, `lib/gift-record.test.ts`.

SPEC IMPACT: None.
