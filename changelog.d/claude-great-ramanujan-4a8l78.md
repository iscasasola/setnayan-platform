## 2026-12-04 · fix(setnayan-ai): the AI's doors open its work, and /setnayan-ai says which plans carry it

From the read-only Setnayan AI audit of 4 Dec 2026.

- **Home card door.** The owned Setnayan AI card's last door ("See your matches") now opens Suppliers, which opens on Find, where the AI ranks and flags (DECISION_LOG 2026-10-29 "SWITCH ON HOME, WORK IN SUPPLIERS"). It used to open Event services, a sales page, for a host who already has the AI. The owned AI row in "Your services" and the free tile (paywall off) go to Suppliers too.
- **No door uses the retired page.** `addOnHref('setnayan-ai')` still built `/studio/setnayan-ai`, so every Home row and Studio card for the AI opened the retired page and rode its redirect. It now opens Event services directly; an event that owns the AI opens Suppliers. Held by `lib/retired-pages-are-gone.test.ts` (R2, behavioural, not just a file scan).
- **/setnayan-ai words (docs/brand.md).** The only commission line is the exact "Hosts pay 0% commission."; the title, hero, steps and spotlights speak of every event, with the PH paperwork named as the wedding case; a new FAQ and the closing say the AI comes with Event Pro and Event Ultra, or on its own for one event, and that Event Plus is for events without suppliers (DECISION_LOG 2026-11-28). No price is typed; "See pricing" goes to /pricing. The "coming once our privacy sign-off is complete" line is gone (claim 9), and "contracts" left the deadline list (the contract-window guard has no data and never fires). Held by `app/(shell)/setnayan-ai/setnayan-ai-page-words.test.ts`.
- **Stale comments.** The retired `studio/setnayan-ai` page, `planOrderCarriesSetnayanAi`, the Suppliers banner and `shouldOfferSetnayanAiPurchase` no longer say the AI is "not sold alone": the single is on sale again (`SINGLE_CODES.ai`).

SPEC IMPACT: None. Code and copy brought in line with DECISION_LOG 2026-10-29 and 2026-11-28 and PLAN_RULINGS_2026-11-18 ruling 34; no ruling changes.
