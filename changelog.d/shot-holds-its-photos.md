## 2026-12-27 · feat(supplier scanner): a shot holds its photos (Photobooth / Photoman P2)

Owner, 27 Dec 2026: "Yes, approve the drawings, follow your recommendations." The scanner's own camera now takes the shot's photos.

- **Group session (photobooth):** scan → Take the photos (the frame decides: strip = three poses, 4×6 = one) → the finished print, tap a pose to take it again → Send.
- **Roaming (photoman):** a shutter over the number; every press is a finished, framed photo of the open number. The count reads Shots · Sent · Seen.
- Four frames (`lib/booth-frames/`), drawn on the phone in the Papic look with the couple's names, date, monogram, the shop's logo and the story QR.
- Saved on the phone first, then sent on the Papic seat lane with the shot's number. Every scanned guest gets it in Memories of you.
- Paid from the shop's Papic wallet, in one transaction with the photo; never the couple's credits.
- Everything a photo needs is fetched when the camera opens, so a lost signal cannot lose the first photo.
- **Closed to every shop** (`BOOTH_TOOL_ON_SALE = false`, price rows inactive; Setnayan admins only) until the tool is on sale. The scanner without the tool is unchanged.
- Not here: printing (P3, waits for the paper test) and the plugged-in camera (P4).

SPEC IMPACT: `0012_papic/Photobooth_Photoman_Plan_2026-12-11.md` (P2 as built), `DECISION_LOG.md`.
