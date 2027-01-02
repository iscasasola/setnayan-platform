## 2027-01-02 · fix(schedule): the day stays on its chapter

Guests' "now" follows the part the hosts started. One function decides which chapter the day is in, and every server read of the guests' schedule ends in it: the event page and pass, the phones' 30-second answer, the header's own read, and the page's change stamp. A start time goes out to the minute.

No database change.

SPEC IMPACT: None.
