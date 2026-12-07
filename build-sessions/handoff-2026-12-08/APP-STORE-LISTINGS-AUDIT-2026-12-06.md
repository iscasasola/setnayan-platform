# App Store listing: state and handoff (6 Dec 2026)

App: Setnayan, App Store id 6780765007. 1.0 is live; **1.0.1 is SUBMITTED** (owner, 8 Dec 2026: *"we already submitted app store 1.0.1"*; it had been held until the Papic Challenges camera went live). Release type is Manual: once Apple approves, the owner presses Release.

## Top issue

**1.0.1 is held until the new Papic Challenges camera is live.** Owner: "we will wait for challenges to be complete".
- That camera is PRs #8785 (open; it had merge conflicts) and #8787 (open; checks not yet passing).
- The header video shows the new camera. Its pill reads "Challenges · 7 left", which matches the code in #8785.
- The Papic camera controller session (`local_0e6ed39b…`, "Papic challenges UX redesign") promised to ping when both PRs merge and when production `/api/health` serves that commit.

## Done on 1.0.1 (verified through the App Store Connect iris API)

- **Screenshots:** 10 per device, in order and processed: iPhone 6.9", 6.3", Duo and iPad 13". iPhone 6.5" is empty on purpose (it inherits from 6.9").
- **iPhone preview video:** on the 6.9" and 6.3" slots. Cover frame at 5 s, the 3D seat plan.
- **Header:** the fixed still `header-3840x1646.png`, with the faint "BRIDE & GROOM" label removed.
- **Search results:** the still `search-results-3840x2560.png`.
- **Words:** description, App Privacy (8 types) and review notes were applied earlier.
- **Keywords:** `wedding,debut,event,planner,guest list,seat plan,kasal,binyag,christening,birthday,party,photo album` (100 characters).
- **Custom Product Page "Couples – weddings":**
  - draft, not submitted; submit it together with 1.0.1;
  - seat plan first, plus the video and the Duo and iPad sets, with a wedding-focused promo text;
  - link: `?ppid=bef640d5-a90c-4cb7-9917-6ab78ef11a51`.
- **Accessibility label:** Reduced Motion is **PUBLISHED** for iPhone and iPad. It can't be unpublished.
  - Larger Text is NOT claimed: the app caps text at 135% (`APP_TEXT_SCALE_MAX`), and Apple needs 200%.
  - Contrast is NOT claimed: the gold `#A9834B` text is 3.48:1 and is used about 1,400 times.
- Release type is **Manual**: after approval, the owner presses Release.

## Waiting on the owner (he drags; the files are over the 10 MB browser-upload limit)

- `~/Downloads/setnayan-header-video-v2-1.0.1.mp4` goes in the Header slot (Remove the still first). It's checked and passes. The owner approved its look.
- `~/Downloads/setnayan-ipad-preview-1.0.1-1200x1600.mp4` goes in the iPad 13" App Previews slot. Set the cover frame at 6.5 s. It's checked and passes.

## Waiting on the video session

The full prompt is `build-sessions/PROMPT-HEADER-AND-IPAD-VIDEO-2026-12-05.md`. Parts 1–2 are done (commit ab156cd).

- **Part 3:** screenshot sets for the Suppliers and Debut/christening Custom Product Pages.
- **Part 4:** a search-results video at 3840×2560, cut from the header v2 footage. The slot does accept .mp4/.mov.
- **Part 5:** after #8785 and #8787 merge, re-film only the Papic scene in the iPhone and iPad previews from the `main` dev lab with fixtures. Hide the Next dev overlay and use `&lens=plain`.
  - **Owner, 6 Dec: "the only change is the papic/camera/papic challenge."** Swap ONLY the Papic camera + Challenges scene. Every other scene, cut, timing and cover frame stays exactly as it is now.

All assets live on the Setnayan-specs branch `store-assets/rerender-2026-12-05`, in `0052_native_apps_delivery/store_assets_2026-12-05/out/`. Check every new file frame by frame against the hard rules in `ORDER.md` there:
- no entourage words or labels (including a faint "Bride & Groom" under a nav bar);
- seat plan in 3D from the first frame;
- amounts blurred;
- sample data only;
- brand words.

## Submission-day steps

1. Confirm the new camera is live in production.
2. The owner drags in the header and iPad videos (and the part 4/5 videos once checked).
3. Rewrite "What's New". It is currently "A fresh look for our App Store page, plus small fixes." Name the new Papic Challenges camera instead.
4. Add for Review, and submit 1.0.1 plus the Couples page in one submission. The owner already approved submitting once the videos are in.
5. File a featuring nomination (the Nominations page) the same day.

## Still open, not started

- **In-App Event:** none qualifies yet. Use a "Major update" event when the supplier-plans version ships.
- **Suggestions the owner never decided on:** a search-friendly subtitle, and replacing the Productivity category with Photo & Video.
- **In-app rating prompt:** none exists in the code. It's a small build.
- **Google Play:** blocked on the owner's ID and phone verification.
- **Facebook page:** waits on the owner's go-ahead.

## Traps learned

- Media Manager deep links load blank. Use "View All Sizes in Media Manager" on the version page.
- The Chrome `file_upload` tool tops out at about 10 MB per call, and refs change after each upload, so re-find the file input every time.
- The iOS simulator `Setnayan iPhone-18-Pro` could not reach setnayan.com (the app showed "You're offline"). VoiceOver can't be tested in the simulator anyway.
- Never use the old `setnayan-header-video-3840x1646.mp4` (hyphens).
