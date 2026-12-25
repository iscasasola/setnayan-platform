## 2026-12-25 · fix(papic): one press adds phone photos, and My shots keeps what is still sending

After the day, "Add photos from your phone" on a guest's page opened the closed camera screen, where the same button
had to be pressed again. The first press now opens it. A guest who has not agreed to the photo terms is still asked first.

My shots now also shows the photos and videos that were still sending when the page was reloaded. They come from the
phone's own queue, and only the ones this guest took.

Guard: `app/papic/guest/one-press-and-every-shot.test.ts` and `lib/guests-add-phone-photos-for-30-days.test.ts`.

SPEC IMPACT: None.
