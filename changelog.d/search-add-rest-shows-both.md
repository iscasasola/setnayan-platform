## 2026-12-10 · feat(search-add): a search that adds shows search and add before you type

Owner, 10 Dec 2026: *"On the guests when we are searching or adding a guest. It should not just show search icon, but a combination of search and add."*

- **The resting look of `SearchAddIcon`** (`components/search-add.tsx`) is now the glass with a small ＋ inside it, plus its handle. Before, it was a plain magnifier. It is the same one svg; a fourth stroke (`mg-bar3`) makes the small ＋'s upright.
- **Where it shows:** every search handed an `onAdd`: Guests › List, the couple's Suppliers › Find and the supplier's Clients. A search with no `onAdd` keeps its plain magnifier. The seat plan search is not touched.
- **Unchanged:** ＋ alone when nothing matches; tap or drag to switch; Enter adds; the aria-label; the cursor stays in the box; the colours (ink, then the CTA red).
- **The morph** (`search-add.module.css`), on Settle: ① the glass grows into the outline, the handle draws back, the small ＋ moves with the glass (Quick); ② the small ＋ grows into the ＋ and turns red (Move). Back is the exact reverse. The old ③, the X turning 45°, is gone, because the ＋ is now drawn at rest. The ＋ itself is drawn exactly as before.
- **Guard:** `lib/a-search-that-adds-shows-add.test.ts` test 8 now holds the new morph, and new test 10 holds the resting 🔍＋. Six sabotages were run, and each went red.

SPEC IMPACT: The resting look of the approved drawing `prototypes/motion_search_to_add_morph_2026-11-19.html` changes (owner 10 Dec, quoted above). A DECISION_LOG row and a re-drawn rest frame are owed in the corpus. They are left to the controller and listed in the PR body.
