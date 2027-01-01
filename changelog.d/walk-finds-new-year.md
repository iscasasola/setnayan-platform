## 2027-01-01 · fix(walk): the footer's year, a far-off "Up next", and words that only suited a wedding

- **Footer year:** two footers said "© 2026". All three now read the year from one place (`CopyrightYear`, Manila's year).
- **Up next:** on the day, a schedule line dated after the event closes is no longer "Up next · in 169 days", and no longer keeps the last moment "on" for months (`dayNowNext` › `closesMs`). The next day of a multi-day event is still next.
- **Look sample:** the sample screen, the font rows and the cover tile say "You are invited" and "The day" off a wedding, not "Together with their families" and "Our day". A wake's has no line on top.
- **Guests tour:** it named "List, Map"; the buttons read "Guests" and "Plan".

SPEC IMPACT: None.
