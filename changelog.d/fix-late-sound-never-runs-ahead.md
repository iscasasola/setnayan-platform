## 2026-12-27 · fix(live): after an overload the show is level with the event again

- When a computer is overloaded, the desktop app writes silence for sound that didn't arrive. If that sound came after all, it used to be added behind the silence, and the show stayed ahead of the event for good. Now the late sound is dropped until the show is level again. Picture and sound share one timeline and stay together.
- Tested with several overloads in a row, with sound that arrives late in one piece and in two, and with uneven steps on a healthy computer.

SPEC IMPACT: None.
