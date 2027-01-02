## 2027-01-02 · fix(quotes): the full quotation leaves crew meal and transport to the supplier when no card says it

- Crew meal and Transportation open with what the picked cards say together, by the one rule the chat's own quote uses. A card that says nothing, two cards that disagree, or a blank quote read "Choose", with no number filled in, and the sent quote says nothing of it.
- A row set by hand stays when another card is picked. "Charge" or "Flat fee" without its number keeps Send waiting and says which number is missing.
- "Update this quote" opens the two rows with what that quote said: a charge in its own row, once, and "Choose" where it said nothing.
- Hosts who booked their own crew meal and saved quotes open as before.

SPEC IMPACT: None.
