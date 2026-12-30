## 2026-12-30 · fix(papic): the keepsake magazine is drawn only when it is asked for

The recap page's "Your keepsake magazine" link had the whole PDF drawn on every visit, just by being on screen. It is now a plain link, and it is hidden until the event has a photo, as on Memories (before, pressing it with no photos showed raw text). A guard holds every link to a file to the same rule.

SPEC IMPACT: None
