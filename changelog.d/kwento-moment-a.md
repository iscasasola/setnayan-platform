### Changed
- **The guest camera's Kwento is a small invite now, never a box that opens by itself.**
  - Owner, 1 Dec 2026: the self-opening prompts after every photo were disturbing. Kwento is a moment to share with the celebrant.
  - After a photo, a small pill in the controls stack reads "Tell Ana & Miguel the story?". It stays clear of the viewfinder and never moves the shutter.
  - A tap opens the composer in the shared half sheet, with Send inside the box, the photo's thumbnail and the consent tick ("OK to share with my name").
  - The sheet carries the true line "Ana & Miguel read it first. They may share it with your name."
  - A sent story shows the house toast with Undo.
- **When the invite comes back** (approved with the drawing, `lib/kwento-invite.ts`):
  - on the first photo;
  - then at most every 5 shots and 3 minutes;
  - after a dismiss, it waits 10 shots and 10 minutes, and a second dismiss ends it for the visit;
  - it leaves by itself after 8 s, and three ignored in a row count as one dismiss;
  - never while recording, tagging, in a burst, or out of credits.
- **Removed:**
  - the 5 s "⚡ One line. What just happened?" prompt and its keyboard;
  - the "✍️ Tell them more?" box and the second ask after a send.

SPEC IMPACT: The Kwento camera flow changes from Flash + Story to a single invite → story (variant A, owner-approved 1 Dec 2026, drawing kwento-variant-a-2026-12-01.html). The 50-character Flash line is no longer asked from the camera.

- Copy: the invite line and sheet title say "story", not "kwento" — the retired-names guard (owner 2026-09-29: only Papic and Patiktok keep custom names) fails on the word on screen.
