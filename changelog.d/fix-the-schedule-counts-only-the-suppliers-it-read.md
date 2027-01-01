## 2027-01-01 · fix(schedule): a day counts only the suppliers it read

- When the supplier list isn't shared with a person, or didn't load, the schedule's chapters no longer say "No supplier
  yet" or "0 suppliers". The rest of the day reads as before.
- The guest list's "Per-guest suppliers" says "not shared with you" to that person instead of "none yet".
- "The budget isn't shared with you" names the hosts, as the other pages do.
- SPEC IMPACT: None.
