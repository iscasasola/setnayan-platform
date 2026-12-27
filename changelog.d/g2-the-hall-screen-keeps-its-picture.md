## 2026-12-27 · fix(live-screen): the hall screen keeps its picture when the internet drops

- The venue TV no longer draws its whole page every 5 seconds. It asks one small question (`/live/screen/now`) and draws only what changed; the whole page is still drawn every 5 minutes.
- Without an answer the picture stays and "Reconnecting…" is said. A hidden tab asks nothing.
- When the venue TV or the photo wall is opened while a read is refused, it says "Reconnecting…" and asks again by itself.
