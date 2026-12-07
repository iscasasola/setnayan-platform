# Drawing brief — supplier scanner in the camera's look (7 Dec 2026)

**Run on Fable (`claude-fable-5-2`). Drawing only: no repo code, no PR, no commit.**
The first attempt on the old account stopped at Fable's limit before writing anything.

## The ask (owner, verbatim)
"you have our camera page. we want the scanner to perform and show its controls and make it similar to the camera page."
When asked, the owner chose to have it drawn before anything is built.

## What it is
This is the **supplier claim scanner**. At an event, a supplier (the souvenir table, the bar, photo prints and so on) scans each guest's QR code, or taps an NFC tag, to hand that guest their item.

Today it opens as a small black 3:4 video box inside a page. The result line sits under the box and the buttons sit below that. That look comes from the 3 Oct design, which predates the camera redesign.

The new drawing makes the scanner open **full screen, in the camera page's "the viewfinder itself becomes the scanner" style**. Every function it has now stays; only the look changes.

Offline scanning is already built and merged: it was PR #8839, merged 7 Dec. That PR saves scans on the phone with no signal, sends them when the phone is back online, and shows a "Needs a look" list.

## Read first (all read-only)
Code comes from a **fresh worktree of `origin/main`**, for example `git worktree add --detach <scratchpad>/wt-read origin/main`. **Never read code from `~`**, because it is a stale checkout.

1. **Design rules:** `~/.claude/skills/house-design-standard/SKILL.md` and `reference/STANDARD.md`. These outrank any generic style taste.
2. **The approved camera drawing to match** (owner-approved 5 Dec, v13): `~/Documents/Claude/Projects/Setnayan/prototypes/papic_challenges_fun_2026-12-05_fable.html`.
   - Its scanner is the section `/* ---------- tagging: the viewfinder itself becomes the scanner`. Its parts are:
     - `.swin`: a 220×220 window with four corner `<i>` elements and a sweep line `<b>`;
     - `.conf`: the chip that drops in at the top;
     - `.scap`: the caption under the window;
     - `.cnt`: the count in the bottom-right;
     - the colours `--cam-scan:#ffd978` and `--cam-veil`.
   - Also study its other controls: the top bar, the bottom bar and shutter row, its chips and sheets, and its frame switcher.
   - Reuse its tokens and CSS word for word wherever you can, so the supplier scanner looks like part of the same family.
3. **The camera scanner as built:**
   - `apps/web/app/papic/guest/_components/tag-scanner-overlay.tsx`
   - `apps/web/app/papic/guest/_components/papic-challenges.css`
4. **The supplier scanner as it ships now.** Everything these files do must survive:
   - `apps/web/app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan/supplier-scanner.tsx`
   - `apps/web/lib/supplier-scan.ts`: the `ScanAnswer` outcomes and their headline and sub-line copy. Use the real copy.
   - `apps/web/app/dev/supplier-lab/event-hub-lab.tsx`: the lab frames.
5. **The old supplier design**, for which functions were approved: `~/Documents/Claude/Projects/Setnayan/prototypes/supplier_scan_2026-10-03_fable.html`.

## What the drawing must show
Draw it in a phone frame about 390 px wide, with a dark viewfinder like the camera's.

- **The viewfinder.** It fills the screen and is dimmed around the 220×220 window, with yellow corners and the sweep line, exactly as on the camera.
- **Top of the screen.** The service and its mode (for example "Souvenirs · Once each"), plus Close or Done where the camera puts its top controls.
- **The result chip.** It drops in and carries the result, for example "✓ #0042 · Claimed" with the running tally ("142 of 176"). Already claimed, not a guest or refused, and unreadable each get a different tone.
- **The caption** under the window gives the point-at instruction.
- **The count** sits in the bottom-right, like the camera's `.cnt`.
- **Offline.** Show a chip using the real `kept` copy ("No signal · 3 saved on this phone"), the `kept_again` answer ("Already saved on this phone"), and the "sent" state when the phone is back online.
- **"Needs a look".** These are scans that came back refused or already claimed once they were sent. Decide where the list lives without leaving the camera look, for example as a sheet that rises from the bottom bar like the camera's sheets.
- **The bottom bar**, in the camera's control style:
  - switch service, when the supplier has more than one;
  - Read a tag (NFC), only where the phone supports it; draw the hidden case too;
  - Ready, New shot and Done, if they appear here, shown in the grey "Needs internet" style.
- **No camera, or camera permission denied.** Show it honestly, with the way forward (NFC, or typing the number if the shipped component offers that; check).

## Frames
Add a frame switcher like the one in the 5 Dec drawing. Each frame opens from the switcher and from `?f=<name>`:

ready · claimed · already · not-guest · unreadable · offline-kept · kept-again · sent · needs-a-look · switch-service · no-nfc · no-camera

Animate the chip drop-in and the window hit with the house motion tokens.

## Output
Write ONE self-contained file, with no network assets:
`~/Documents/Claude/Projects/Setnayan/prototypes/supplier_scan_camera_2026-12-07_fable.html`

Do not overwrite any other file. Then:
- open every frame in the browser and check it;
- send the file to the owner;
- list every place it departs from the camera drawing, and any shipped function you could not fit. Say so plainly; never drop one silently.

**Nothing is built until the owner approves the drawing.** The build then runs on Opus 5.5, matching the drawing exactly.
