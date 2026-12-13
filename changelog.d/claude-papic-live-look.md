## 2026-12-13 · fix(papic): a look the host changes reaches open cameras

Owner, verbatim (13 Dec 2026): *"They can set it anytime. So if in the middle of the event they changed the filter, everybody gets that filter."*

- An open guest or seat camera now keeps the event's Papic look current, from the next shot on. Before this the camera read `events.papic_style` once, at page load, and kept the old look until the guest left and came back.
- The one reader: `GET /api/papic/event-look` (the guest's session cookie, or `?seat=<claim token>` under the claimer's own session; one tiny `events.papic_style` read, nothing written, `no-store`).
- The camera asks on a jittered minute while visible (`LOOK_POLL_MS` + `LOOK_POLL_JITTER_MS`), when the page becomes visible again, and at the shutter when its copy is older than a minute. The shutter never waits: the read is awaited in the develop step, for at most `LOOK_SHOT_WAIT_MS`, then the cached look is used.
- The live view (`liveViewFilter`) follows the refreshed look too; ORIG still draws no CSS filter.
- A failed read (network, non-2xx, an unknown look id) keeps the last known look, never ORIG by accident, and logs. After a failure the shutter doesn't wait on another read for `LOOK_RETRY_AFTER_FAIL_MS`, so offline bursts stay fast.
- Shots already taken keep their look (owner: expected).
- 🔒 `lib/papic-live-look.test.ts`. The dev lab answers the read (`/dev/papic-camera-lab?fake=1&look=MONO|fail`; `window.__labLook` changes it mid-session).

Not changed: `/papic/pool` is a gallery, not a camera. Its clip preview look is read with the page.

SPEC IMPACT: None. This carries out the owner's 13 Dec ruling as given.
