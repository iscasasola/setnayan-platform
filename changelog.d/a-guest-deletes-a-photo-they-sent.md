## 2026-12-25 · feat(papic): a guest can delete a photo or video they sent

Owner, 25 Dec 2026, "Yes to all three": "Photos sent by mistake: let guests delete photos they sent themselves." It finishes the 2026-08-07 deletion matrix ("guests can delete photos they take") and follows "Delete a photo means DELETE EVERYWHERE" (2026-08-10).

- **Where:** "Your shots" on the event page and on "See your photos". Open a photo or video, press Delete, answer the box. For as long as those pages show it.
- **Whose:** only one this guest took with the guest camera, sent from their phone, or took on a camera seat held as them. Never one a host, a supplier or another guest sent, and never one they are only tagged in ("Take it down" stays the way to ask for those). The database refuses the rest too (`papic_guest_delete_own_shot`).
- **Gone:** out of the album, the wall, the Story, keepsakes, downloads and shares in one write, then every stored file is deleted. If a file will not go, an hourly clean-up tries again.
- **Only that function sets the delete mark.** A trigger holds that on both photo tables, on insert and update. A deleted photo is not edited afterwards.
- **A file is deleted only if no other record names it.** Asked for every file, by the press and by the hourly clean-up. A file another photo, a supplier's capture, Memory lane, the countdown or the event's own media also names is kept; this photo forgets it, and the delete finishes. Its queued Drive copy and its place on the poster stay too.
- **A video's small copy** is a file from the same camera. The app and the database both ask for this.
- **Used somewhere:** pages find a photo by its row, so it drops out by itself. Three places needed work. The Story's cover and the Library's story card now fall back to the event's own cover (they ignored a photo taken down after it was picked). The Our Day poster keeps a photo by its file: the photo comes off the saved poster, which is a draft again.
- **Other guests' kept copies of the event page** are cleared at once, so none draws a file that is gone.
- **Final:** the hosts cannot show it again, and the same photo sent again by the phone does not come back.
- **The shot is not given back.** The row stays, empty, because the guest's credits are counted from it.
- **Not reached:** a printed page, a copy somebody saved, a copy already in the couple's own Google Drive. The hosts' own delete does not reach those either.
- One the safety screen blocked is kept for review.
- "Your shots" on the event page now shows the newest 30 instead of 12, the same number as the camera's own list.

SPEC IMPACT: None
