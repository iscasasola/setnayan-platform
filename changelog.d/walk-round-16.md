## 2027-01-02 · fix(disputes): the supplier hears how a report about them was settled

- When the hosts said something was missing and Setnayan settled the report, only the hosts were told. The shop was told of the report but never of the answer, though the answer can count against its rating. The same people of the shop now hear the outcome and the same note, in the app. The box says both sides read the note, and the hosts' notice opens the report.
- Nikah essentials and its line on Home: when the suppliers could not be read, the couple was told to "Add the imam" and the count said one fewer. Both now say it could not be read.
- A supplier's photos for the Story: when the count of what they already added could not be read, the limit of 3 was skipped. Nothing is sent now, and the page says why.
- The seat plan on the day: a couple who added tables but never saved the room itself had no room record, so their booked suppliers and their guests were told the seat plan was not published. The first table now makes the record, as the couple's own screen already draws the room, and events that lacked one get it. It publishes nothing early.
- The seat plan for caterers, cake makers, mobile bars, venues and coordinators: one seated guest with no meal chosen made the whole plan fail to load. Such guests are now counted as "Not specified yet", as the food numbers page already did.
- Shop › Business: with reduced motion the first graph could stay invisible in its place. Every graph now shows at once under reduced motion, as approved on 6 Nov 2026, and a graph that has played is always drawn.
- "Not yet ready for a review" showed a raw status code; it now says it in words.
- The walk covers a delivery report from both sides and its settling, the supplier's seat plan, cocktail area and Story page, the Nikah page, and eight pages it had never opened.
- The test database runs on UTC, as live and GitHub do. On a Mac in Pacific time it read the zone backwards, and a rule that counts days failed for part of each day.

SPEC IMPACT: None
