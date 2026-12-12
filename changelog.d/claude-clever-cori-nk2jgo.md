## 2026-12-08 · fix(seo): llms.txt stops saying "face tagging is free"; the face-claim guard covers /help and the tag button

`b5caffdce` (`claude/papic-no-face-claims`) already took "each photo finds the people in it" out of the AI answers and llms.txt. One face claim was left: llms.txt's Privacy list said "Face tagging is free on every event". Face matching is not running in production (`NEXT_PUBLIC_FACE_MODEL_URL` is unset), so that line now reads "Tagging guests in photos is free on every event, with no limit". Tagging charges no credit (`papic_tag_guest_capture`), and the tag limit was removed in `20271117449785`.

The existing guard in `lib/public-help-says-what-is-true.test.ts`, "what answer engines read never says a photo finds people by their face", now does three more things:
- It also catches "face tagging".
- It also scans every /help string, with "finds the photos" in the third person only, so a guest's own question is not flagged.
- It pins the replacement to the code: the "Tag who’s in it" button and the `papic_tag_guest_capture` RPC.

The old line put back turns it red.

SPEC IMPACT: None. The copy now says what ships.
