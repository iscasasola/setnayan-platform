## 2026-12-26 · feat(live-studio): the desktop app goes on after a reload and starts again by itself

Reloading the control room in the desktop app no longer ends the show: the page goes on in the line the app still holds, later on the same timeline. When the app gave up the line, it is started again, after three seconds at first and then at most every half minute. A missing stream key is said on the strip, and connecting Setnayan's own channel now starts the show like a pasted key does. The laptop is kept awake while the show runs. The strip also says when the internet is too slow for the show.

Not tried by a person on a Mac or a Windows laptop yet.

SPEC IMPACT: None.
