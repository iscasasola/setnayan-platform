## 2027-01-02 · fix(quote): an itemised quote in the chat opens crew meal and transport as the card says them

- "Itemise" opens Crew meal and Transport by the same rule as the full quotation: included, charged for the card's crew,
  the card's flat fee, or quoted after the site check.
- What the card does not say, or two picked cards say differently, reads "Choose" and puts nothing in the quote.
- What the supplier set by hand stays when another card is picked. Quotes already sent are not changed.
- A sent quote opened again starts with what it said: a crew or transport charge sits in its own row with its numbers, and what
  it did not say reads "Choose".

SPEC IMPACT: None.
