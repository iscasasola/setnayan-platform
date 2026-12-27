## 2026-12-27 · fix(suppliers): a non-wedding's Find headers wear no wedding photo

Find's group headers wear a category's photo. A birthday's "Popular" header wore the Cake category's tiered wedding cake, and its venues sat under "Venue & church".
- **Photos:** twelve seed category photos show a wedding (a bride, a couple, rings or a tiered wedding cake), listed by path in `WEDDING_SCENE_CATEGORY_PHOTOS` (`lib/wedding-scene-photos.ts`). A non-wedding's header now takes the next category's photo instead (`findHeaderPhotosFor`). A photo uploaded in Admin › Categories has a new path, so it is never skipped.
- **Label:** the venues group says "Venue & church" only when it holds Ceremony Venues; otherwise it reads "Venues".

Not changed: the photos themselves, and the christening event-type photo. Those need new pictures.

SPEC IMPACT: None.
