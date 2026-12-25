## 2026-12-24 · fix(event hub): a guest's own shots and privacy switches

Guest walk on a phone, 24 Dec 2026.

- **A guest can take a photo they shot off Memory lane.** The owner's 2026-09-02 ruling covers photos a guest shot and photos they are tagged in. The action answered for both, but only the tagged ones drew the button. "Your shots" now draws the same `WallControl`.
- **"Stop keeping a record" and the face-blur switch leave the guest on Me.** Both redirected to a parameter nothing reads, which opened the page on its first tab with no word. The page is now read again in place, and the sentence and button turning over are the confirmation.
- **A shot from a camera seat held by this guest can be saved.** The Save link always named the guest lane, and the photo route admitted a guest's own shot from that lane only. A seat photo still opens for nobody but the guest who holds the seat or is in it.
- **"See your photos", after the camera has closed, shows the photos the guest took or added.** It showed only photos they are tagged in.
- **Save in My shots can be read.** It was white on near-white.

Guards: `app/[slug]/_components/a-guests-own-shots-are-theirs.test.ts` (new), `the-un-post-reaches-the-tile.test.ts`, `lib/a-save-never-resets-the-screen.baseline.txt` (two fewer).

SPEC IMPACT: None. No migration.
