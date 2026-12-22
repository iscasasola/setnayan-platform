## 2026-12-22 · feat(shoe-maker): v2 · the pair in 3D, and See it real

Owner, 22 Dec 2026: "keep building the next versions of the makers". Shoe Maker plan §9.2 (owner 12 Dec: "See it real
runs on the phone only, with the honest 'too slow on this phone' message. There is no server-side still").

- **3D:** the designer's stage has a 3D button. It loads the designed pair in 3D (only when tapped, so the maker's first
  load does not grow), with the right shoe forward and the left behind, turnable by touch, and a View list (the pair,
  side, front, back, top). It is built from the same spec as the drawing: the heel at the picked height (stiletto,
  block, wedge or low), the toe shape, the strap, the sandal's bands, the oxford's laces, the loafer's low throat, the
  peep toe's window, a finished topline edge, the lining and insole inside, crystals, pearls, a bow or a buckle, and
  the lace (in her lace motif) as an overlay.
- **Materials and light** are ported from the prototype: its studio softbox light, and its satin, suede, velvet,
  polished leather and glitter recipes. The maker's floor print sits in front of the pair, as in every 3D maker.
- **See it real** makes a finer still of the 3D view on the device (the view drawn 24 times a hair apart and averaged).
  If the phone is too slow it stops at once and says so; if the device cannot draw 3D at all, the drawing stays and
  says so. Nothing is uploaded and nothing is made on a server.
- **Fast on phones:** it draws only when something moves, caps the pixel ratio, uses a lighter build and the low-power
  GPU, and gives every GPU object back on close.
- **Not ported:** the prototype's Blender master models (they are not in a repo yet) and its path tracer (a library
  from a CDN; no new dependency was added). The 3D is a guide to the design; the shoemaker's last and fitting decide
  the real shoe.

SPEC IMPACT: None (implements SHOE_MAKER_PLAN_2026-12-12 §9.2; the masters stay a later step).
