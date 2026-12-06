## 2026-12-06 · fix(guests): a failed read says it failed

- **Were you there?** (the guest's own day on the story): a refused read no longer says "Nothing of yours has reached this event yet". It says it couldn't read, with Try again (`your-own-day.server.ts` now carries `unread`).
- **By the numbers** (post-event story): the three guest counts are all or none. A refused count used to print "0 said yes" or "0% replied" on the keepsake; now the scene stays off (`guestsUnread`).
- **Live wall caption**: the author's faceblock read now fails closed. A refused read used to show the guest's words as "A guest".
- **Papic links** (`/papic/me/<token>/download`, `/session`, `/photo`): a refused read answers "didn't load" in place (503, Try again) instead of 401 "unauthorized", 404 "no photos", a reissued-QR message, or a half-empty zip.
- The seat page and the shared-gallery door now log their refused reads. Both already drew a line that claims nothing.
- 🔒 `app/[slug]/_lib/guest-reads-say-they-failed.test.ts`.

Left as they are, on purpose: the Entourage section draws nothing on a refused read (its loader records the ruling: no apology on an invitation), and the hub's soft story reads (supplier credits, chapter media) still thin out quietly.

SPEC IMPACT: None.
