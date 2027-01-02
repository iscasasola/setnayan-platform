## 2027-01-02 · fix(schedule): after the event day the Schedule asks for no supplier

- Once the event day has closed, a chapter with no supplier no longer says "No supplier yet", and no booked supplier is
  counted under "need you" or offered a chapter. The chapters and who was on them stay as the record of the day.
- The line that asks to fill the first four chapters isn't there any more after the day.
- Before and on the day nothing changes. Hosts and coordinators see the same.

SPEC IMPACT: None.
