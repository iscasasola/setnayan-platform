## 2026-12-06 · fix(shops): the couple-facing "Not verified" ⓘ no longer mentions the booking fee

On a not-yet-verified shop's page and in the chat thread, the ⓘ told couples "Setnayan’s booking fee applies as usual". That broke `docs/brand.md` claim 2: hosts and guests never see the booking fee. The sentence is gone. The guard test that required it now forbids "booking fee" or "commission" in that line. Found by the supplier design audit (#8806, P1 #10).

SPEC IMPACT: None. This brings the copy in line with the existing brand rule.
