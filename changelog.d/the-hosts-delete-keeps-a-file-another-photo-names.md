## 2026-12-26 · fix(papic): "Delete forever" keeps a file another record names

The hosts' "Delete forever" now asks the same question as a guest's own delete (`papic_files_named_elsewhere`): is any of this photo's files also named by another photo, a supplier's capture, Memory lane, the countdown or the event's own media?

- **Named elsewhere:** the file is kept, and this photo still goes.
- **Not named elsewhere:** every file goes, as before.
- **The question could not be answered:** nothing is deleted, the photo stays, and the host reads "Something went wrong — please try again.".
- One photo or many (long-press select): the same, photo by photo.

SPEC IMPACT: None
