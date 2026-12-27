## 2026-12-26 · fix(papic): a photo the hosts delete forever comes off the Our Day poster

The poster keeps a photo by its file, so one the hosts deleted left an empty place on it. It now comes off, by the same rule a guest's own delete uses.

- Only that photo comes off. The others keep their order, everything else on the poster stays, and the poster is a draft again.
- A poster without the photo is not touched. A photo whose file another record names keeps its place.
- If that step fails, the photo is still listed and the host can press again.
- The rule moved out of the guest's delete into one database function (`papic_day_poster_lets_go`) that both call. The guest's delete does exactly what it did: the test runs the version before and the version now over the same cases.

SPEC IMPACT: None
