## 2026-12-28 · fix(prints): a file of the guests holds every guest, or there is no file

- A guest whose QR code could not be drawn was left out of the QR sheet, the printed passes and "Everything in one file", and the file looked whole. The code is now asked for once more; if it still fails, nothing is saved and the words say so: "A guest's QR code could not be drawn just now, so nothing was saved. Please try again."

SPEC IMPACT: None.
