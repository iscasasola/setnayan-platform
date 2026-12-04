## 2026-12-02 · feat(seat plan 3D): the Carmina room — every seated guest is the gown maker's mannequin (seat plan step E)

Built from approved drawing v8 (specs `prototypes/carmina_seat_plan_3d_2026-12-02/index.html`). The seat plan's 3D room now draws every seated guest as the gown maker's mannequin, seated, in their look:

- **The look.** An outfit allowed by the couple's dress code for their role (`lib/seat-plan-look.ts`, from `DESIGN_LIBRARY`: women 7, men 8, flower girl and ring bearer 5 each), a colour, a skin tone (the plain mannequin or the gown maker's 40), a hair cut and a separate Bangs pick. A guest who hasn't picked wears their role's default.
- **The room** (`app/_components/plan3d/kit/carmina-room.tsx`, `lib/seat-plan-carmina/`):
  - linen cloths that drape and pleat, with a satin runner on head and sweetheart tables;
  - chiavari chairs at builder C's 2D size (seat 0.42×0.38 m, back 0.42×0.1 m) with cushions;
  - chargers, plates and glasses, hidden when the camera is high;
  - hair with the strand finish.

  The whole room is instanced, so draws fall from 377 to 142 on the drawing's room in the dev lab. The baked figures arrive in one lazy fetch (`/seat-plan/carmina-figs.json`). Until they do, or if the fetch fails, the room's own tables and figures stand in.
- **The look sheet** (`app/[slug]/_components/seat-look-sheet.tsx`): a live seated preview, then Outfit (pictures of you in each) → Colour → Skin → Hair → Bangs, then Cancel · Save look. It opens from **"Choose your look"** on the guest's Invitation › Me, under What to wear (a guest on the list, no login), and saves to `guests.seat_look` (`saveMySeatLook`): the guest comes from their session, and the pick is narrowed to their role's dress code before it is stored. The 3D room draws each guest's saved look, or their role's default until they pick. Role and dress code are worked out in one place (`lib/seat-plan-look-of-guest.ts`) for the room, the save and the door. The saved looks are read in their own query, so if the column is ever unreadable everyone simply wears their default.
- **3D never writes:** `carmina-room-never-writes.test.ts` checks four things:
  - no action, database client, lock or write verb;
  - one GET of the baked figures;
  - no press handlers;
  - each guest drawn once.

**⏸ The mannequin is switched off for now** (owner, 3 Dec: "the mannequin is not yet ready. we use the old avatar until mannequin is fixed"). One switch, `SEAT_MANNEQUIN_READY` in `lib/seat-plan-look.ts`, is false: the room keeps the Carmina tables, cloths, chairs and place settings and seats the old avatars on them, the baked figures are never fetched, and the guest's "Choose your look" door is not drawn. Everything else stays built; flipping it to true turns the mannequin and the door back on.

**A stand-in wears the role they stand in for**, in the 3D seat plan too (owner, 27 Oct: "the dress code, call time, will be same as their proxy role"). Their figure's outfit, colour and saved look follow that role, as their invitation and the host's card already do. Their "Choose your look" offers that role's outfits, and the save keeps them. Where they sit is unchanged.

SPEC IMPACT: None. This builds approved drawing v8 as drawn. The storage column (`guests.seat_look`) is its own migration PR (#8697, owner GO 2026-12-03), which must be live before this PR merges.
