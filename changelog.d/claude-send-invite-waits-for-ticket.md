## 2026-12-08 · fix(guests): the card's Send invite waits for the ticket and opens the share sheet, never the menu

Owner, live iPad (app build 9), Send invite on a guest card he had just opened showed our "Invite Elvie" menu
(WhatsApp · Viber · Messenger): *"Still not a share button"*.

Measured in the iOS app's own web view (build 9 in the simulator, pointed at a local test page): `navigator.share`
and file sharing both exist, a single tap opens the real share sheet with a PNG, and a share called 3 s after the tap
still opens. So the sheet was never missing. `cardSend` sent the tap to our menu whenever the guest's ticket (drawn
by the server when the card opens, which can take seconds) had not arrived yet.

- `cardSend` now waits for a ticket still on its way, up to `TICKET_WAIT_MS` (3 s, inside the 5 s a tap's
  activation lasts), then opens the share sheet: with the ticket, or with the message alone (it carries the guest's
  link) if the ticket is still not here. Only a device with no share sheet, or a sheet that refuses, gets the menu.
- While the sheet is on its way the button stays pressed and says its step ("Getting ticket…", "Opening…"). iOS takes
  1–3 s to present the sheet, so the first tap looked dead, and a second tap cancelled the first sheet (AbortError).
  A second tap now does nothing.
- Guard `the-ticket-row-is-three-icons.test.ts` updated (§2) and extended (§5, `ticketWithin`).

SPEC IMPACT: None. Carries out the owner's 2026-11-26 ruling, "the card's Send invite is the device's share sheet".
