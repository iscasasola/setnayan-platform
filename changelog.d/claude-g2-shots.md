## 2026-12-25 · fix(guest): "Your shots" lists the guest's own videos too

- "Your shots" on the Event Hub and "My shots" in the camera listed photos only, so a guest who filmed a video never saw it again. Their own videos are now listed with their photos, marked with a play sign, and play in the same viewer. The rules are the ones "Save to Photos" already keeps: screened, not hidden, through the same blur check, and only the web copy is played. A video still waiting for its web copy is not counted.
- In the camera's "My shots", Save on an opened video saves the video. Before, it saved the still under a video's name.

Guard: `lib/my-shots-count-the-seat.test.ts` (a video comes with its still and its web copy; the read never asks for the original; it plays in both places).

SPEC IMPACT: None.
