# Admin · find and help anyone · 11 Dec 2026 · DRAWINGS · APPROVED 11 Dec 2026

> Drawings only. No app code is touched, nothing is merged, nothing goes live from this folder.
> Owner's ask (11 Dec): a page where an admin can reach users, suppliers and events, with every control, and search
> for a specific user, email, name, "tag name" or anything else.

Open `index.html` first.

| Board | File | What it draws |
|---|---|---|
| 1 · One search on People | `search.html` | `/admin/accounts` with one search across people, shops, events and guests. States: rest, typing, results, one whole ID, no match, read failed, partly failed. |
| 2 · A person's record | `record-person.html` | `/admin/users/[userId]` as shipped, plus View as, Change email, Send sign-in link, Reset two-step sign-in, Merge a duplicate (all planned). |
| 3 · A supplier's record | `record-supplier.html` | `/admin/vendors/[vendorProfileId]` as shipped, plus View as, run the checks again, and a planned "Shop actions" fold. |
| 4 · An event's record, its Door, and a guest | `record-event.html` | `/admin/events/[eventId]` as shipped, the Door of PR #8982 in every state, the guest sheet, and two planned folds. |

## RULE 0

- **Exists:** the People page and its five views; the three record pages on `app/admin/_components/record-kit.tsx`;
  one cross-kind search read (`searchAdminRecords` → `ugatSearch` in `lib/ugat/data.ts`), reached only from the ⌘K box;
  the Door fold in open PR #8982.
- **Missing:** that search on the People page; finding by mobile number, username, shop email, a host's email or a
  guest's email; a guest's detail; the planned controls of `build-sessions/ADMIN-SUPPORT-AUDIT-2026-12-10.md`.
- **Delta:** one box on the page that ships, planned rows inside the folds that ship, three planned folds, one guest
  sheet. No route, fold or anchor moves. No second search is made.

## What every board shows

- **Proposed:** each screen and state at **375** and **1440**, in **light and dark**. Admin is monochrome and has no glow.
- **Now:** the 6 Dec admin audit shots (PR #8800).
- **Controls and notes:** every control, marked Existing, Open PR or **Planned**, with the audit line it comes from.
- **Owner questions:** function questions, each with what ships today and a recommendation. Look choices are listed apart.

A planned control carries a dashed "Planned" tag in the frame. It is never drawn as shipped.

## How the boards are made

Same as PR #8892 (`phase8-layouts-2026-12-08`), which this folder copies.

- **Script-free.** Each `.html` is one file with no JavaScript. The switch is four radio inputs.
- **The 6 Dec stylesheet, not a copy.** `_src/ht.mjs` imports `css.mjs` and `lib.mjs` from the specs corpus folder
  `prototypes/house_templates_2026-12-06/_src/`. `_src/lib-adm.mjs` adds the record pieces and the search box.
- **No price, no count.** A dashed slot marks a value read at runtime. Names in the frames are samples.
- **To run it again:** export the corpus folder, unpack Lucide beside its `lib.mjs` (`npm pack lucide-static`, then
  untar to `_src/package/`), put the audit shots (`build-sessions/design-audit-2026-12-06/admin/*.jpg` from PR #8800)
  in one folder, then `HT_SRC=<corpus _src> SHOTS=<shots folder> node _src/build.mjs`.

## Not drawn, not checked

- 320, foldable and 1024 frames. The brief asked for phone and desktop.
- Venues and Demo suppliers. They keep their own view search.
- The mobile-number search assumes a number column on the person; the builder confirms the column before building.

## Status

**APPROVED.** Owner, 11 Dec 2026: *"yes to all your recommendations"*: all 26 questions answered as recommended in the PR body
(specs `DECISION_LOG.md` commit `b5075bb`). The two open numbers, owner 11 Dec: *"view as 30 minutes, photo space step 50 GB"*:
a view-as session ends after 30 minutes; one raise-photo-space step adds 50 GB; both read from settings at build time.
Nothing is left open on this drawing.

**Build:** queued 11 Dec after host and supplier work, then **pulled forward by the owner on 12 Dec 2026** (specs
`DECISION_LOG.md` commit `95e66d57`). PR #8982 (the Door) must land or be folded in first, since Check in and Undo change
(ruling 19). Opus builds from this drawing and the 2026-12-11/12 rows. This PR stays a drawing: never merge.
