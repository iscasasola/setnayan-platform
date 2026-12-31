## 2026-12-31 · fix(sponsors): "Edit details" writes only the boxes that were changed

- A sponsor is a guest on the list. Changing the relationship used to write the name, e-mail and phone again too, as the sheet had read them, and "Maria Clara · Santos" became "Maria · Clara Santos". They stay now.
- A changed name keeps the first name it still begins with.
- A long note is never cut: unchanged it stays, and one that is too long is refused in words.
- When another screen changed the same box, the later save stands and one line says so.
- A new event whose answer never came says to look at your events before pressing again.
- A sheet left open since before this update asks to reload the page.

SPEC IMPACT: None
