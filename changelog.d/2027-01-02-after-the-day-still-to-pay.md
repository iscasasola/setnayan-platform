## 2027-01-02 · fix(suppliers): after the day, an unpaid booking says what is still to pay

- Once the event day has closed, a row of My list that still owes money reads "₱30,000 still to pay" instead of "Pay the reservation fee". The press opens the same page, and before the day the words stay.
- Home's Suppliers card after the day adds the sum still to pay. Both come from the one money reader; money that could not be read is said, never shown as ₱0, and a helper reads no amount.

SPEC IMPACT: None
