## 2026-12-14 · feat(papic): "Save to Photos" in the guest camera's My shots

Owner, 14 Dec 2026: Papic photos don't land in the guest's own phone Photos app. A website cannot write to Photos by itself; the phone's share sheet can.

- My shots (`my-shots-sheet.tsx`) draws one **Save to Photos** button (`save-to-photos.tsx`, `ActionButton` neutral, `Download` icon). One tap hands every shot on the sheet, photos and clips, to the share sheet (`navigator.share({ files })` after `canShare({ files })`) → "Save Images" puts them in the camera roll. Where files cannot be shared (a computer, an old browser) each one downloads.
- Which copy: the shot as taken while the phone still holds it (the uploader's new read-only `localOriginal`), else its served copy from the new `GET /api/papic/my-shots-save` (the guest pass for this event only; `lib/papic-own-save-copies.ts`: clean, not hidden, blur-gated; a photo's display copy, a clip's web copy). Never the sheet's small thumbnail: a shot with no copy in reach is counted and said, not saved small.
- The share runs inside the tap: the first batch is gathered as the sheet opens. If the phone still says the tap ran out, the files are kept and the line asks for one more tap.
- Batches of at most 20 files / 100 MB, then "Save next N". Files are named `setnayan-<event>-<n>.jpg` / `.mp4`, numbered from the oldest shot.
- Honest states: a closed share sheet is silent; "Saved" only once the share resolved; a failure says why, with Try again.
- `lib/save-to-device.ts`: the house download is one `downloadFile`, and `shareFilesOrDownload` shares many files in one call.
- 🔒 `lib/papic-save-to-photos.test.ts`.

Not verified on a real iPhone or Android phone: the Playwright walk stubbed `navigator.share`.

SPEC IMPACT: None. A guest's own save of their own shots, inside the approved My shots sheet; no product rule changes.
