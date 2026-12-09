## 2026-12-09 · fix(Event Hub cover): the photo shows until the film has a frame

Owner's iPhone, cale-ice (18 Dec): the cover was black until the cover film loaded, a few seconds on Wi-Fi and much longer on mobile data. He called it "lost its photo".

- Cause: WebKit draws a `<video>` that has no frame yet as an opaque dark box. The Cover Scene's clip (`SceneClip` `firstFrame`) was drawn from the start, so that box covered the Main background photo. The clip's stored still did not help: cale-ice's is an all-black grab.
- `scene-clip.tsx`: the cover clip is now transparent (`data-clip-waiting`, opacity only, no layout change) until it has a frame (`loadeddata`, `playing`, or a frame already in hand when the page goes live). Then it fades in at the house speed (`--sn-dur-elem`, `--sn-ease`). The 19 Oct rule stands: no stored poster, the film starts from its own first frame.
- `cover-scene-ground.tsx`: when a cover has a clip, its stored still (`data-cover-scene-still`) is only the clip's fallback. It is hidden while the clip loads or plays and shows only if the clip fails. A cover with a photo and no clip is unchanged.
- Proven on the iOS simulator (Safari) with cale-ice's own film served slowly: the prenup photo shows first, then the film fades in.
- 🔒 `lib/the-cover-is-served-where-the-main-background-is.test.ts` (6). Test 4 is re-aimed: the video now waits for a frame, not for a play.

Not changed: the Main background's own loop (`revealOnPlay`, already transparent until it plays) and the in-template clips.

SPEC IMPACT: None.
