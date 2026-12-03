## 2026-12-04 · feat(admin): "Refresh photo marks" button on Admin › Accounts › Suppliers

- Shows how many supplier photos still wear an old mark (the Seal and plate from before the 15 Nov row mark, or a Verified change since) and, after a confirm, redraws up to 10 per press from their private clean copies at the same address — the same re-mark path as `scripts/remark-supplier-photos.ts --apply`, run on the server, which already holds the storage keys.
- New: `lib/supplier-photo-remark-run.server.ts` (count + run), `lib/supplier-photo-remark-count.ts`, `app/admin/accounts/_surfaces/photo-marks-{actions.ts,button.tsx}`. One new server action (`refreshPhotoMarksAction`).

SPEC IMPACT: None — carries out the owner-approved re-mark (2026-11-15) from an admin button instead of a terminal.
