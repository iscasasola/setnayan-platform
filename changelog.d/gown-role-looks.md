### Gown Maker · role looks: every woman's and girl's seat-plan outfit as a Gown Maker design (proposal, not wired)

- `lib/gown/role-looks.ts`: each female outfit the seat plan offers (`SEAT_ROLES`: bride, ninang, bridesmaid, flower girl, guest; 30 outfits over 19 shapes) is one Gown Maker look plus what research says that role wears (the bride's veil and train, the ninang's beadwork and church sleeves, the flower girl's flat shoes and covered shoulders). Every value is an id the Gown Maker already draws; `gownRoleDesign` applies it through `gownApplyLook`, in a colour the seat-plan outfit offers. No new garment, no price, no database change.
- Not wired into any product screen: the seat plan still uses its baked outfits, and the Gown Maker's "start from a look" is unchanged. Wiring needs the owner's OK.
- Lab: `/dev/gown-maker-lab?view=roles&fx=bride|ninang|bridesmaid|flowergirl|guestw`. Shots: `build-sessions/gown-role-looks/`.
- Guard: `lib/gown/role-looks.test.ts` (every outfit has a preset; each survives the pairing rules and `sanitizeGownConfig` unchanged; only the bride wears a veil or train; guests never get the bride's white; flower girls flat and covered).

SPEC IMPACT: Proposal only. If the owner approves, a DECISION_LOG row names the role looks as the source of the seat plan's women's outfits and of role starters in the Gown Maker. Open: the approved guest palette includes black, which Philippine guides say reads as mourning at a wedding.
