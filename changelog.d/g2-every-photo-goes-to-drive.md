## 2026-12-27 · fix(photo-delivery): a release to Drive takes every photo, also past 1,000

- One request gives at most 1,000 rows. The photos of both cameras and the list of files already copied are now read to their end before a release starts.
- If one of these lists cannot be read to its end, nothing is sent and the couple reads that they can try again.
- The files of a large release are written down in groups. If a group fails, that release is closed and pressing again writes the whole list.
- Just before a photo is copied, the same rule that let it into the release is asked again. A photo it no longer allows is left out; the couple reads how many files were sent and how many were left out. If its state cannot be read, it waits for the next run.
- A new release tries again every file that failed or was left out before.
- The couple reads the number of files that could not be sent, not the number of tries. A new release counts only the files it sends itself, so after "Retry upload" the notice says "1 of 1".
- No migration. What may go to the Drive is unchanged: screened photos only, never one that was taken back.
