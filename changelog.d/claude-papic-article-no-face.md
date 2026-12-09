## 2026-12-08 · fix(articles): the Papic article says the QR tag, not a selfie

Face matching does not run in production (specs DECISION_LOG 2026-12-08: face sorting is COMING). The December post "Every guest phone becomes your camera" told hosts a guest adds a selfie and Papic finds their photos; it was the only Journal post in production that did (measured 8 Dec).

- The answer under "How do guests find the photos they're in?" now says what ships: whoever is shooting holds a guest's invitation QR in the shot, and the photos they're tagged in wait for them under "Memories of you." The FaceBlock sentence and "You, the host, get every photo." are unchanged.
- Made the way applied posts are edited: the source (`lib/articles-december-2026.ts`), the edit list (`lib/articles-december-2026-edits.ts`) and a NEW idempotent UPDATE migration `20271381479617_papic_article_says_the_qr_tag_not_a_selfie.sql` (one row, body only, no schema change). `lib/articles-december-2026.test.ts` proves the three agree.

SPEC IMPACT: None. The specs corpus was corrected first (DECISION_LOG 2026-12-08).
