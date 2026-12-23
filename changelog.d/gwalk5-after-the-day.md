## 2026-12-24 · fix(event-hub): the guest's page after the day keeps the phone-photo door for all 30 days, and reads right

A 360 px walk of the guest's Event Hub on the days after an event, on a local copy with invented guests.

- **Add photos from your phone** left the hub one day after the event, although guests have 30 (owner 20 Dec 2026). It now stands on the page until the same gate closes it. The camera screen and the upload rule did not change.
- **Your photos** had light words on white paper, because the hub's card rule painted over the gallery's dark card. It is dark again. After the event it no longer says photos "will appear after the event" or asks the guest to be photographed "on the wedding day".
- **Your memento** said "Your photos from the day are on this page" after they had moved to Me. It now says where they are.
- **Memories of you** asked guests with no photos to "Save the ones you want now". The line is drawn only when there are photos.
- **Suppliers who made this day**: the rows stuck out of their card on a phone. They stay inside, and a long name shortens.
- The recorded page moved for three cases: Post Event, a listed guest, in each arrangement ("Your photos" lost its two boxes about a day that has passed).
- 🔒 `app/[slug]/_components/the-pages-after-the-day-hold.test.ts`

SPEC IMPACT: None. The 30 days are the owner's ruling of 20 Dec 2026.
