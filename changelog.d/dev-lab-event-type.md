## 2026-12-23 · feat(dev-labs): the labs take an event type

The dev labs drew one wedding fixture, so a how-to guide for any other event had to be shot over wedding words.
`?type=birthday|gender_reveal|christening|debut|wake|corporate|gala_night|grand_opening` (with `&name=`, `&age=`,
`&title=`) now hands the lab an event row of that type (`app/dev/home-lab/lab-event-type.ts`) and feeds it to the
same functions the dashboard runs. No word is swapped on the screen.

- `/dev/home-lab`: the cover (`homeCoverWords`), the countdown (`homeFacts`), the Next card's noun (`eventNoun`), the
  type's starting needs (`defaultPresetFor`: a birthday or a wake is an open event, with One QR and Switch on more),
  its own plan tasks (`checklistDefForEventType` through `planningProgress`), none of the wedding's first-run rows, and
  Event settings on the type's words (one Name box, one Venue card, "<Type> date").
- `/dev/home-lab?view=guests-see` and `/dev/maker-lab`: Pages and What guests see ask the wedding-only rules of the
  type's profile, so the Story page and the Love Story row go where the app hides them.
- `/dev/suppliers-lab?find=page`: the type's own scope and "Popular for …" (it knew only wedding and wake).

Dev-only (production 404s every lab). No production file changed. With no `type` every lab draws what it drew before.
Guard: `app/dev/home-lab/lab-event-type.test.ts`.

SPEC IMPACT: None.
