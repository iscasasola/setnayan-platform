## 2026-12-25 · fix(guest): after the day the page opens on photos, and Details gives the address once

From the morning after the event, a guest's page opened on their table map, with their photos near its foot. It now
opens on photos and memories: the story first when they may read it, otherwise their own photos. The table map closes the
page. For the 30 days after, "Your photos" also links to every photo they took.

On the day, Details gave the same address twice, in "Getting there" and in the couple's Venue scene. "Getting there"
now shows only when the Venue scene is not on that page.

Guard: `app/[slug]/_components/the-pages-after-the-day-hold.test.ts` (F, G) and `lib/a-stage-choice-reaches-the-day.test.ts`.

SPEC IMPACT: None.
