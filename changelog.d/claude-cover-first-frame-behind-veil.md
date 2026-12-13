### Fixed
- **Guest Event Hub: the cover film shows its first frame behind the veil on iPhone again.** Since 9 Dec the cover clip stays transparent until it has a frame. The veil's hold pauses it the instant it starts, and iOS WebKit then never fetched a frame, so the cover sat solid black behind "Tap or swipe up to unveil". With the metadata in and no frame yet, the clip now seeks to frame one, which makes a paused WebKit video decode and present it. `seeked` (with a frame) and `canplay` now count as framed, alongside `loadeddata` and `playing`. Still no poster (owner 19 Oct: the still is the film's own first frame), still `#t=0.001`, muted, inline.

SPEC IMPACT: None
