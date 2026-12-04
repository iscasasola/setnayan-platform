## 2026-12-03 · feat(suppliers): categories made small — Still need chips, 8 folders, everyday words

PR 3 of 3 for the approved drawing `prototypes/suppliers_simplest_2026-12-02/`. The owner said *"when they pick categories there are so many categories in our list"*, then *"Yes, add it"*, then *"Merge to 8"* (DECISION_LOG 2026-12-03).

- **Still need (S1).** Up to 6 chips over Find: categories this event has not booked yet. The type's usual ones come first, then the ones with more suppliers. One tap sets the filter. A booked category drops off. If what is booked can't be read, no chips show, rather than claiming everything is still needed.
- **All categories ▾ (S13 · S14).** A sheet of 8 folders: Venue & church · Food & drinks · Photo & video · Your look · Styling & flowers · Program & people · Cards & gifts · Rides & more. Each shows how many categories sit inside. Opening a folder lists its categories, each with ✓ Booked or how many suppliers list it, and one tap narrows Find. The sheet has its own search, and its last line says what the list fits ("Showing what fits a Catholic wedding").
  - Only the grouping changed. The shipped categories and their data stay as they are, and the Find category page uses the same 8 folders.
- **A word finds the category (S15).** A typed word shows the categories it matches as chips over the results. It matches a category's name, a service inside it, or the admin's reviewed search words (Admin › Categories › search words, the existing `canonical_service_aliases`). For example, "bulaklak" finds Florist once an admin adds it there.
- Lab: `/dev/suppliers-lab` (`?q=bulaklak`, `?cats=fail`).

SPEC IMPACT: None. This builds the approved drawing as drawn. The Taglish words themselves are data, added by an admin in the existing search-words screen.
