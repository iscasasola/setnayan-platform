## 2026-12-26 · fix(event-hub): the Apply sheet names the ceremony time in the event type's words

The ✓ Apply sheet listed a drafted ceremony time as "Event Details · Ceremony time" on every event. It now uses the same words as the box in Event settings: "Event Details · Baptism time" for a christening, "Funeral service time" for a wake, "Opening ceremony time" for a tournament, and "Ceremony time" for a wedding (and for a ceremony a host scheduled on another type).

The live read behind the sheet (`readHubLiveState`) now carries `event_type`, and the line asks the one rule (`ceremonyTimeLabel`, lib/ceremony-time-label.ts).

SPEC IMPACT: None.
