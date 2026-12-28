## 2026-12-28 · fix(schedule): who runs the day, and who reads a whisper, is one rule

- Running the day, announcing to the guests and releasing the schedule belong to the hosts and the coordinator. The database now keeps the same rule as the app. A helper with Edit on the Schedule changes the schedule itself, as before.
- The line over a whisper names everybody who can read it: the coordinators, and the hosts. It asks the same list the messages themselves are read by. With more than three people it names three and says how many more. When the list could not be read, the line says so.

SPEC IMPACT: None.
