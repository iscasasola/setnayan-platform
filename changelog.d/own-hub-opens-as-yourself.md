## 2026-12-01 · fix(home): your own Event Hub opens as you inside the app

Live fault (owner, 1 Dec, "fix it"). A signed-in guest on the list tapped "Event Hub" on the "You're invited" row of their Home in the iPhone app. They got the stranger's page.

- **Cause:** the button opened the in-app browser sheet (SFSafariViewController). That sheet has its own cookies, so the session never reached the hub. The hub already knows a signed-in seat holder (`resolveGuestViewer` kind `seat`) and a signed-in host (`loadHostMembership`). Prod check (SELECT only): the account's `event_members` row has a live `guest_id` and an unremoved seat.
- **Fix:** a new `openOwnEventHub` in `lib/open-external.ts`. In the app it does a same-origin navigation in the app's own web view, which carries the session. On the web it opens a new tab, as before. An address on another origin still goes the public way. No token is put in a URL and nothing is minted.
- **Where:** Home's Event Hub button (`unihome-hub-button.tsx`). It covers the invited, organiser and helper cards. The board menu's "View Event Hub — What your guests see" and the event Home tile keep the public sheet.
- **Guard:** `lib/a-member-opens-their-own-hub-as-themselves.test.ts` covers the app, another origin and the web. It checks that a signed-in guest member and a host are recognised, and that a signed-in non-member still gets the lock screen as nobody.
- No migration. No new server action.

SPEC IMPACT: None. It restores the shipped promise that a signed-in guest is recognised on their own hub.
