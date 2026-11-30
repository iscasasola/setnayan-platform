## 2026-12-01 · feat(dark): the supplier bar goes navy together (Today, Shop, Portfolio and Chats)

Owner call C4 from Walkthrough 5 (s15), "Finish each area": with Dark picked, Clients painted the supplier navy, but
Today, Shop and Chats stayed light. Four screens now join `DARK_READY`, each exactly (`$`): `/vendor-dashboard$`,
`/vendor-dashboard/shop$`, `/vendor-dashboard/collections$` and `/vendor-dashboard/messages$`. Rooms below them stay
Light until they are walked: a picked client, a chat thread, the Toolkit, a card's editor.

- Walked signed in on live data at 390 px, light and navy, top to bottom, in the built-in browser.
- Today's 🔒 badge plate was typed `bg-white`. It now reads the frame token.
- Guard: `app/vendor-dashboard/the-supplier-tabs-go-navy.test.ts` covers the exact entries and the light-only-colour scan.
  A short list of exceptions gives the reason for each. Sabotage checks are included.
- `lib/appearance.test.ts` now accepts `$` directly after a first segment (`/vendor-dashboard$`), and still checks
  that the segment is an app route.

SPEC IMPACT: None. This applies DARK_MODE_STANDARD_2026-11-20 to four more screens.
