## 2027-01-03 · fix(walk): round 18 — the lists a shop keeps, and the hosts' picks from their emcee

- The hosts' Schedule: a segment that could not be ticked, unticked or added to the timeline says so; it did nothing in
  silence before. A moment that could not be tied to its pick is taken off again, so the next press never adds it twice.
- Only a BOOKED emcee's segments are offered there, by the same lookup the questions card uses. An emcee only saved
  showed as "From ..." before.
- Saved lines: "You already have a line on that segment" shows only for a real duplicate, never for any refused save.
- Recommendations and creator offers never show the database's own words.
- Adding a segment closes its sheet. It stayed open over the list, still filled in, and a second press added it twice.
- Moving a segment over a refused read says so. "Future weddings" on My lines is "future events".
- The whole-event walk covers segments, a line tied to one, a question and its answer, the couple's picks on the
  timeline, and a team invite that is turned down.

SPEC IMPACT: None
