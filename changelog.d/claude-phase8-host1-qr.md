## 2026-12-12 · feat(phase 8 · host 1): the host's QR pages on the one QR card; one join-link builder

Phase 8 · Host 1, the QR half, from the board `build-sessions/phase8-layouts-2026-12-08/layout-qr-share-card.html` (owner answered all 49, 8 Dec).

- **Crew pairing code (`/dashboard/[eventId]/event-qr`)** is now on `QrCard`'s new **save-only** variant (question 45: "Save only, because it is not a link"): no Share, Copy link or NFC strip, Save filled, and the code still opens big for a scanner.
- **Crew code regenerate (question 46):** "Make a new code" is a quiet link under the rows, and it asks first with the house confirm.
- **Papic's "One code for everyone" (`/studio/papic/crew`)** is on the one QR card: Share, Copy link and Download, and the code opens big. Two rows sit under it:
  - Print the poster;
  - **Reset this code** (question 49), which opens Invite your guests and says a printed poster stops working.
- **One join-link builder:** `sharedJoinUrl` (`lib/shared-join-link.ts`) builds `publicEventPath` + `/invite`.
  - The crew page and its printable poster now read it. Both used to build `/{slug}/invite` by hand and dropped the host's username.
  - The guest list and Invite your guests still build their own. Those are Build F's files, so they're named for a follow-up.
- **Refer a couple** is the link-only card: one frame with the code, the link and one Share button, and no QR. It is still behind the referral switch.
- **New route builder:** `routes.dashboard.guests.invite`.
- **Guards:** each was checked by breaking it on purpose.
  - `lib/the-join-link-has-one-builder.test.ts`
  - `app/dashboard/[eventId]/event-qr/the-crew-code-asks-before-it-changes.test.ts`
  - `app/dashboard/[eventId]/refer/refer-is-the-link-only-card.test.ts`
- **Lab:** `/dev/home-lab?view=qr`.
- **Held:** `/dashboard/[eventId]/guests/invite` moving onto `QrCard` is Build F's file.

SPEC IMPACT: None
