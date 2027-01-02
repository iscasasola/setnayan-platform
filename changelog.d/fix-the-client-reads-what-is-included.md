## 2027-01-02 · feat(quotes): a quote says "Crew meal · Included" and "Transportation · Included" when the supplier chose it

- A Crew meal or Transportation row at "Included" is now a line the client reads on the quote, with no amount and no part in any sum. A row at "Choose" writes nothing, and quotes already sent stay as they are.
- "As they see it" shows the same lines before Send. An updated quote opens with them, and one dropped or changed is among what changed.
- Once a quote is accepted, its lines with no amount say "Included", "Complimentary" or "Quoted after site check" on the hosts' list, not ₱0.
- A saved quote from before opens these rows at "Choose" where it held "Included"; a charge or a fee stays.
- Hosts who booked their own crew meal: the row opens at "Offset" with the crew a card states and no price per head. Send waits for the missing number and names it.

SPEC IMPACT: None.
