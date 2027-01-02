## 2027-01-01 · fix(prints): a long name wraps on the guest lists

- On the guest registry, the seating pack's directory and the caterer's counts, a long guest or table name takes a second
  line in its own column. It was set very small and could run into the next column.
- On the guest QR sheet a long name takes two lines under its code and stays inside its own cell, on square and round
  codes. Only a name too long for that makes the code a little smaller.
- A word with a hyphen of its own breaks after the hyphen.
- The two buttons above the caterer's counts stand beside each other, never on top of each other.
- SPEC IMPACT: None.
