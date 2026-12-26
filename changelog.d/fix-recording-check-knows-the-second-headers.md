## 2026-12-26 · fix(encoder): the recording check knows the second headers

- The check that the recording holds every tag the broadcast sent now finds the broadcast's own headers when an identical pair was recorded just before it went on air.
- A new test holds that order still, with nothing left to timing.
- The recorder itself is unchanged; the check now also counts the headers recorded before the broadcast.

SPEC IMPACT: None.
