## 2026-12-30 · fix(open-shop): the signup names its customers "hosts", not "couples"

The shop signup's account step said "This is the title couples see next to your name". The line under it says "You pay only when a host books you", and a shop serves every event type, so the hint now says "the title hosts see" (`SHOP_ROLE_HINT`). The first step's line under the answers, shown to shops and coordinators alike, read "Couples find verified shops"; it now reads "Hosts find verified shops" (`OPEN_YOUR_SHOP_FREE_LINE`).

SPEC IMPACT: None.
