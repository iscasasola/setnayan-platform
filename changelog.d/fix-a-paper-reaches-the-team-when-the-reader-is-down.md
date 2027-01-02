## 2027-01-02 · fix(shop): a shop can send its papers while the paper reader is away

- When our paper reader can't answer, a file is kept as before. The shop can now also say which paper it is (for example "Business Permit"), and it goes to the team's list for a person to check. "Read again" stays for when the reader is back.
- The team sees "Not read automatically" on each such paper and is asked to open it and check it by hand.
- Under each paper the team again sees what was read from it, or that nobody has read it yet, with "Read it".
- Nothing is approved by itself: the automatic check passes such a paper to a person, and says why.
- A branch's papers still wait for the reader, because the branch's address is read off its own permit.

The admin side is drawn on a lab page and tested, not pressed by a signed-in admin.

SPEC IMPACT: None.
