## 2026-12-01 · feat(dark): the event's tabs go dark together (Suppliers, Chats and Event services)

Owner call C4 from Walkthrough 5, "Finish each area": a host who picked Dark saw Today, Guests and Memories dark,
then Suppliers, Chats and Event services light. Those three now join `DARK_READY`, each exactly (`$`):
`/dashboard/*/vendors$`, `/dashboard/*/messages$` and `/dashboard/*/studio/website-pro$`. Pages below them, such as a
supplier's own page, a chat thread, Find's category pages and the Maker behind Hub, stay Light until they are walked.

- Rendered at 390 px in light and dark from the labs (Suppliers Find, Build and Booked with its sheet, the Chats
  inbox, and the Event services list), plus desktop. The page is flat and nothing adds a glow.
- Find's stylesheet: "✓ Covered" was typed dark green, and the inline price error used a dark-red fallback. Both now
  read the `ok` and `danger` tokens, so they stay readable on the dark page.
- Guard: `app/dashboard/[eventId]/the-event-tabs-go-dark.test.ts` covers the exact entries and scans every file in
  the three screens' folders for light-only colours. A short list of exceptions gives the reason for each. Sabotage
  checks are included.

SPEC IMPACT: None. This applies DARK_MODE_STANDARD_2026-11-20 to three more screens.
