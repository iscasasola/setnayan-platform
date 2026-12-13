## 2026-12-13 · fix(suppliers): the supplier invite funnel, walked and smoothed

Owner goal: a couple's invitation is the main free way in for supplier accounts, so the walk from "Send" to "Approve"
must be smooth and convincing. Walked at 375 px in the dev labs (`build-sessions/supplier-growth/README.md`); each
friction point found is fixed below.

**The couple's side (record card head):**
- **Real status, not a fixed line.** The head said "Not joined yet" whatever happened. It now says where the link stands,
  with the same sentence the My list row uses (`supplierInviteStatus`): "Link sent today · not opened yet" or
  "They opened your link · not joined yet".
- **Joined is not an error.** Once the supplier joined, the card showed a red "Could not create the invite link. Their
  link is not ready yet." It now says "<Name> joined from your link. Approve them to let them into your event." and
  opens Access requests with **Review and approve**. `createManualVendorInvite` answers `{ ok: false, joined: true }`.
- **Send is not a second Download.** The send button wore the same icon as Download. It now wears the guest card's
  Send (`Send <name> their invite`). Pressing it again is the resend. Copy link says where to paste it.
- **No dead links handed out.** A link past its 90 days stayed `pending` until someone opened it, so Send kept sending
  a link that opened on "expired". `ensureAutoShareInvite` now closes it and makes a fresh link.
- **The Cancel / Save bar stays at the bottom** (owner's iPhone, prod 13 Dec). It was `sticky` inside the scrolling
  body and showed mid-sheet, with fields under it. It is now the `Sheet`'s own `foot`, outside the scroll and padded
  for the safe area. Covered by the 375 px e2e test `the-record-card-bar-is-pinned.spec.ts`.

**The supplier's side:**
- **The landing says what is free, and who invited them.** On the claim door's first screen, "<couple> invited you to
  join their event on Setnayan." and a shown **Free for you** list (the four lines the ⓘ used to hide). No price, fee
  or commission words: the booking-fee rules are untouched.
- **A used link is not a dead end.** The supplier who joined, tapping the link again, goes to their console. Anyone
  else sees **Sign in** next to Message us.
- **An expired or declined link** can still **Open my free shop**. This joins them to no event: only a new link from the
  couple does that.

**The couple opening their own link:**
- They no longer walk the supplier's slides only to be refused at the end. They see "This is the link you made for
  <name>. Send it to them…" with **Back to your suppliers** (or **Review and approve** once the supplier has joined).
- Their visit no longer stamps "They opened your link" (`fetchClaimLandingByToken(…, { viewerUserId })`,
  `isHostOfInvite`: the inviter, or a `couple` member of the event).

**Security is unchanged or tighter.** The finish still refuses a couple's account before any write. Approval still
gates the event. The host check can only close the door.

🔒 `lib/the-supplier-invite-funnel.test.ts` (18 tests, sabotaged once). Labs: `/dev/add-your-own-lab?s=record&link=opened|joined`,
`?s=own&status=pending|claimed|expired`, `?s=used|expired|declined`.

SPEC IMPACT: None. This fixes how the shipped invite flow behaves; no product rule changes. The approved invite text
(`SUPPLIER_INVITE_LINES`) and the P1 title ("<couple> added you.") are unchanged.
