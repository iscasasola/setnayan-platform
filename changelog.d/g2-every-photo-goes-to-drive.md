## 2026-12-27 · fix(photo-delivery): a release to Drive takes every photo, also past 1,000

- One request gives at most 1,000 rows. The photos of both cameras and the list of files already copied are now read to their end before a release starts.
- If one of these lists cannot be read to its end, nothing is sent and the couple reads that they can try again.
- The files of a large release are written down in groups. If a group fails, that release is closed and pressing again writes the whole list.
- No migration. What may go to the Drive is unchanged: screened photos only, never one that was taken back.
