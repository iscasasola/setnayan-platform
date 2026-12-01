## 2026-12-01 · feat(award): the No. 1 seal in 3D ("Carmina" detail) for the moment and the plaque

The owner answered "Yes, that split" on 1 Dec 2026, about the specs prototype `prototypes/no1_seal_carmina_2026-12-01/` (Setnayan-specs#32).

- **`app/_components/award/no1-seal-3d.ts`** (new) is a port of the approved prototype, seal only. It has:
  - a thick coin with a milled edge and a brushed sunburst field;
  - a raised, bevelled #1, with SETNAYAN and RANK raised beside it;
  - 34 cut stones traced in a small shader, with glints that follow the studio lights;
  - domed laurel leaves and a satin banner with the award's own year;
  - a code-made studio for reflections (PMREM) and ACES tone mapping.

  Every texture is drawn in code, so nothing downloads. It keeps the hanging loop and has no V ribbon stubs. The gold depth comes from the prototype's 512 render. It loads only by `import()` on the No. 1 tap.
- **`seal-plaque.tsx`, No. 1 only:**
  - After today's flat art loads, the 3D seal renders a still in its place. The velvet-curtain reveal, the flight into the plaque and Share all use that still.
  - Once the seal lands, it turns slowly and live in the niche. Reduced motion holds it still.
  - If WebGL can't start, today's flat art stays.
  - The GPU is freed when the plaque closes.
- **`no1-seal-svg.ts`:** `no1YearGlyphs(year)` gives the year's Cinzel outlines to the 3D ribbon.
- **Small badges are unchanged.** Cards, search, chat and the 32 px sizes keep today's flat art. The other four seals are unchanged.
- **Kit test 27** holds the split: only the plaque opens the 3D seal, and it is never imported statically.

SPEC IMPACT: None. This builds the owner's 1 Dec decision recorded on Setnayan-specs#32. The controller records the DECISION_LOG row.
