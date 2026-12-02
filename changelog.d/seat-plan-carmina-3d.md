## 2026-12-02 · feat(seat plan 3D): the Carmina room — every seated guest is the gown maker's mannequin (seat plan step E)

Built from approved drawing v8 (specs `prototypes/carmina_seat_plan_3d_2026-12-02/index.html`). The seat plan's 3D room now draws every seated guest as the gown maker's mannequin, seated, in their look:

- **The look.** An outfit allowed by the couple's dress code for their role (`lib/seat-plan-look.ts`, from `DESIGN_LIBRARY`: women 7, men 8, flower girl and ring bearer 5 each), a colour, a skin tone (the plain mannequin or the gown maker's 40), a hair cut and a separate Bangs pick. A guest who hasn't picked wears their role's default.
- **The room** (`app/_components/plan3d/kit/carmina-room.tsx`, `lib/seat-plan-carmina/`):
  - linen cloths that drape and pleat, with a satin runner on head and sweetheart tables;
  - chiavari chairs at builder C's 2D size (seat 0.42×0.38 m, back 0.42×0.1 m) with cushions;
  - chargers, plates and glasses, hidden when the camera is high;
  - hair with the strand finish.

  The whole room is instanced, so draws fall from 377 to 142 on the drawing's room in the dev lab. The baked figures arrive in one lazy fetch (`/seat-plan/carmina-figs.json`). Until they do, or if the fetch fails, the room's own tables and figures stand in.
- **The look sheet** (`app/[slug]/_components/seat-look-sheet.tsx`): a live seated preview, then Outfit (pictures of you in each) → Colour → Skin → Hair → Bangs, then Cancel · Save look. For now it is drawn only in `/dev/seat-plan-3d-lab`. Saving a look needs `guests.seat_look`, which waits for the owner's GO in its own migration PR.
- **3D never writes:** `carmina-room-never-writes.test.ts` checks four things:
  - no action, database client, lock or write verb;
  - one GET of the baked figures;
  - no press handlers;
  - each guest drawn once.

SPEC IMPACT: None. This builds approved drawing v8 as drawn. The storage column (`guests.seat_look`) is a separate PR waiting for the owner's GO.
