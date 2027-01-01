## 2027-01-02 · feat(verification): last year's Mayor's Permit is accepted until January 31

- A Mayor's Permit whose printed last day is December 31 of the year just past is taken when the shop sends it by January 31, Manila time, every year. The day it was sent counts, not the day a person looks at it. Any earlier last day, and every other paper, as before.
- One rule (`lib/papers-due.ts`) answers it for the upload, a branch's upload, the checks on Submit and the person who approves.
- A shop approved on last year's permit owes the new one by March 30 of the same year. The shop reads that under the paper; the reviewer reads that it is last year's.
- A renewal still asks for the new permit, and last year's never replaces a newer one on file.
- A verified shop reads from which day, and until when, it can send its new papers.
- Who approves is unchanged: a person.

SPEC IMPACT: None.
