## 2026-12-08 · fix(seo): the AI answers and llms.txt stop promising that photos find guests by face

Face matching is not running in production (`NEXT_PUBLIC_FACE_MODEL_URL` is unset, `lib/face-embed.ts`). /help dropped every such line on 5 Dec, but the AI answers and llms.txt still said each Papic photo "finds the people in it". An answer engine repeats that as a promise. This is the follow-up #8876 named. Copy only; no product change.

- **AI answers** (`lib/seo/ai-answers.ts`):
  - `guest-photos-share` now says "whoever is shooting can tag the guests in it".
  - `separate-photo-app` now says a guest is tagged by their invitation QR, and the photos collect under Memories of you. Its evidence no longer cites the face-tagging gate.
- **llms.txt** (`lib/llms-txt.ts`), six lines:
  - The Keep it pillar, the Papic line and the Guest photos row now say what tagging does.
  - "Each guest keeps their share" no longer says "Were you there?" finds a guest's photos "by their face". That panel lists the photos a guest took, their notes and their seat.
  - "Face tagging is free" now reads "Tagging guests in photos is free on every event, with no limit" (`papic_tag_guest_capture`, no tag limit since `20271117449785`).
  - The "What is Papic?" answer drops "matched … face matching only with consent".
- **Guard:** a new test in `lib/public-help-says-what-is-true.test.ts` scans /help, every AI answer and llms.txt. It fails on any line where a photo finds people, on face matching, recognition or tagging, and on "matched to the guests". It pins the replacement to the code: the "Tag who’s in it" button, "Memories of you" on the invitation, and the `papic_tag_guest_capture` RPC. It went red against main's copy (7 hits) and is green now.

SPEC IMPACT: None. The copy now says what ships. When face matching runs in production, the guard and these lines change together.
