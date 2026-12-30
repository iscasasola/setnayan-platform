## 2026-12-30 · fix(event-hub): the day's words match the day (whole-event walk)

- **Happening now · since:** when guests follow the hosts' run of show, the time after "since" is when the part truly began, on the venue's clock. It read the planned time, which for a part started early was still to come.
- **Memories of you — so far:** the count beside the title no longer repeats "so far"; both broke onto a second line at 360 px.
- **Your shots, after the day:** with the camera closed, the empty line names what still works ("Photos you add from your phone land here.").
- The event-day lab stand-in has a sixth event, `lab-after` (yesterday, story out), and a started part carries a real instant, so a walk can go from invitation to recap.

SPEC IMPACT: None. `NEXT_PUBLIC_GUEST_NOW_TRIGGER` is still unset in production: until it is on, the Now · Next card follows the planned clock while the program's header follows the coordinator (owner directive 2026-07-23 wants the coordinator).
