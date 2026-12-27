## 2026-12-27 · fix(dev): the suppliers lab lists only what each event type reaches

`/dev/suppliers-lab` has no database, so it never read the category scope (Admin › Event type › Scope categories). Every type was shown every category: a wake's Find listed Gowns, Bridal Spa and Wedding Singer, and the main grid was fixed to a wedding.
- **The scope:** the lab now reads the scope the migrations write, measured by a PGlite replay (`app/dev/suppliers-lab/category-scope.ts`), the same way `seed-photos.ts` stands in for category photos.
- **`?type=`:** the main page now takes it too (the Find grid, Still need chips, category sheet, "Popular for …" and the fits line).

Production already filtered by the scope, so nothing a host sees changes.

SPEC IMPACT: None.
