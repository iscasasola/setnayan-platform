## 2026-12-10 · fix(countdown video): the sweep pages, clears missing files, the price cap holds at 60

The three known limits left by the Event Ultra countdown video (#8846). Code only; no migration.

- **The sweep pages.** `r2List` takes `startAfter` and says where it stopped (`lastKey`); its page loop is now `collectR2ListPages` (`lib/r2-list-pages.ts`, tested). Existing callers behave as before. The sweep lists at most `COUNTDOWN_SWEEP_LIST_PER_RUN` keys a run and keeps where it stopped in a small object outside `events/` in thread-files. The next run starts after it, so event folders past the first 5,000 keys are reached.
- **A file already missing is cleared.** The sweep now reads every row that still names a file from the database, not only the events its listing reached. When a due row's file answers 404 to a HEAD, the row is cleared on the service role: `video_r2_key`, `video_shape` and `video_bytes` are emptied, `video_deleted_at` is set and `sent_to` is emptied (`countdownVideoClearedFields`). Only rows whose window has closed are cleared. A HEAD-confirmed delete now clears the same fields too.
- **The price cap holds at 60.** After a countdown-priced photo's row is written, `recordSeatCapture` ranks it among the event's countdown-priced photos, oldest first by `created_at`, ties broken by photo id. A photo past `COUNTDOWN_PHOTOS_ASKED` pays the difference to its price without the countdown, through `papic_reserve_capture_split`. When two uploads land together at photo 59, exactly one pays it.

SPEC IMPACT: None
