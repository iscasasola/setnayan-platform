## 2026-12-08 · fix(seo): answer engines stop hearing that Papic photos find people by face

Face matching is not running in production. `photo_tags` holds one `auto_face` tag ever, from 30 Oct, measured today; /help already dropped the claim on 5 Dec. But the AI answers, llms.txt and the /about description still said every photo "finds the people in it", and that is the text Google and other AI engines quote. Copy only.

- **Now say what ships: a tag.** Whoever is shooting holds a guest's invitation QR in frame (Tag who's in it, `tag-scanner-overlay.tsx`), and that photo reaches the guest under Memories of you.
  - AI answers `guest-photos-share` and `separate-photo-app` (and the latter's evidence line).
  - llms.txt: "Keep it", Guests, the Papic line, "Each guest keeps their share" (it said "Were you there?" finds a guest's photos by face), the comparison row, and "What is Papic?".
  - The /about description.
- **Guard:** `lib/public-help-says-what-is-true.test.ts` now fails if the AI answers, llms.txt or the /about description claim face finding. It says when to lift it: the face model hosted in production and real `auto_face` tags appearing. It went red against main's copy with 4 hits.
- **Left alone:** the face-tagging screens inside the product (they show only where face tagging runs) and the privacy text.

SPEC IMPACT: The corpus `MARKETING_RESEARCH_BRIEF_2026-11-24.md` item 10 says "Photos land in one album sorted by face". Measured, that is not live. Surfaced to the owner for a DECISION_LOG row and a corpus fix; the corpus is not edited in this PR.
