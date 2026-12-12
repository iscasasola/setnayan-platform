## 2026-12-08 · fix(copy): the marketing pages say the QR tag that ships, not face sorting

Face matching does not run in production (`lib/face-embed.ts` is dormant without its model URL; prod holds one `auto_face` tag ever). What ships is the QR tag: hold a guest's invitation QR in the shot and the photo reaches them, under Memories of you. Follows #8903, which fixed the answer engines.

- `/features` (`lib/features-page.ts`): A56 "Smart Photo Sorting · Each photo finds the guests in it" → **Photo tagging · Tag a guest's QR and the photo reaches them**; the host "After" story, the guest "The Day" and "After" stories and B13 Guest avatar no longer say photos find people by face.
- The feature story moment (`_story-sample-moments.tsx`): "sorted by face" → "a tagged photo reaches its guest".
- `/papic`: the "Face tagging" extra → **Tag who's in it**; the feature list drops "Face tagging a guest opts into"; the comparison row "Your photos find you" → "Photos you're tagged in wait for you"; the FAQ asks "Can someone ask not to be shown?" (the blur and the face-data deletion answer are unchanged).
- Papic and Photo Delivery add-on details and the app-store card: "the photos they're in" → "the photos they're tagged in"; "shared automatically" and "face-tagging finds more" dropped.
- 🔒 `lib/public-pages-never-say-face-sorting.test.ts`.

Not changed: the in-app Face tagging switch, selfie screens and the privacy page (they describe the setting as it is built); the December Papic article, whose text lives in the database and needs its own UPDATE migration (follow-up).

SPEC IMPACT: None. The specs corpus was corrected first (DECISION_LOG 2026-12-08, face sorting moved to COMING).
