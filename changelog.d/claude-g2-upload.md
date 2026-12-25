## 2026-12-25 · fix(uploads): a refused file is said in plain words, where you can see it

- Choosing the wrong kind of file now says "note.txt can't be used here. Choose a PNG, JPG or WEBP file", and the line is brought into view.
- A framed photo is listed by its own name, not by the numbers of its framing.
- Portfolio video links: one plain word is no longer taken as a link, the same link is not added twice, and "Add a link" opens the box ready to paste.

Guard: `app/_components/a-refused-file-is-said-in-words.test.ts`, `lib/video-embed.test.ts`.

SPEC IMPACT: None.
