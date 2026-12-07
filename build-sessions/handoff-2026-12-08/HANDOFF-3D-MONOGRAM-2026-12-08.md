# Handoff: 3D monogram session → controller, for the new account (2026-12-08, about 01:40)

From the session "3D monogram reveal loop", sent to "Setnayan controller setup" because the owner asked, verbatim: *"send to setnayan controller setup all our progress and builds needed. so we can continue safely to a new account."*

⚠ This is a handoff, not evidence. Re-measure every line with the commands given before acting on it.

## 1 · What it is

The owner's own wedding LED loop: **Cale-Ice — "Indalecio & Claire", 12.18.26**, for the 1920×720 LED wall at the Quezon Ballroom.

- It is a 5-minute file that loops seamlessly:
  - the gold monogram enters through the drapes (the "Curtains" in/out);
  - it holds with a slow ±6° swivel;
  - then it exits, every 5 minutes.
- Everything lives in one folder: `build-sessions/cale-ice-monogram-3d/`.
  - ⚠ That folder is **untracked in git and exists only on this Mac's disk** (6.1 GB, mostly rendered frames). No branch or PR holds it.
  - A cloud session cannot see it; a local session on this Mac can.
- **Detailed state:** `build-sessions/cale-ice-monogram-3d/HANDOFF-cale-ice-v4.md`.
- **Full decision history:** memory file `premium-3d-renders-use-blender-cycles.md`.

## 2 · State right now: v4 APPROVED, final render RUNNING

- **Approval:** the owner approved the v4 look at 01:08 on 8 Dec ("Yes, keep it"), from the before/after still `cale-ice-v4-drapes-before-after.jpg`.
- **The render:** started 00:58 and runs detached, kept awake by caffeinate. It does not depend on any Claude session or account.
  - Process ids are in `cale-ice-monogram-3d/v4-pids.txt`: job 56213 (`run_v4.sh`), after-check 56232 (`after_v4.sh`), plus Blender 56235.
  - Measured at 01:37: 159 of 721 frames, about 14.4 s each.
  - **Frames should finish around 03:55, the video files around 04:00.**
- **What happens by itself after that:**
  - `make_5min.sh` builds both files;
  - `after_v4.sh` runs `check_loop.py`, writes `v4-check.txt`, and pops a Mac notification titled "Cale-Ice monogram v4".
- **The Mac must stay on AC power with the lid open until about 04:00.** At 01:37 it was on AC, charged.

Re-measure:
```bash
cd ~/Documents/Claude/Projects/setnayan-platform/build-sessions/cale-ice-monogram-3d
```
```bash
ls frames/v5_final | wc -l; cat run_v4.log; cat v4-check.txt 2>/dev/null | tail -5
```

## 3 · What is left to do (in order)

1. **After about 04:00, read `v4-check.txt`.**
   - `VERDICT: PASS` means both loop points are seamless and the file is complete: 9000 frames, 300.0 s, phone copy present.
   - Then **send the owner `cale-ice-monogram-5min-loop-1920x720-phone.mp4`** (about 26 MB, under the 30 MiB phone limit) with SendUserFile.
   - Tell him the LED file is `cale-ice-monogram-5min-loop-1920x720.mp4` (about 60 MB, desktop only) in the same folder.
2. **If it says the render stopped early, do NOT rerun `run_v4.sh`**: it deletes all frames first. Resume from the first missing frame:
   ```bash
   SCENE=final RES_H=720 SAMPLES=32 RANGE=<first missing>-721 /opt/homebrew/bin/blender -b -y -P scene_v5.py -- --anim
   ```
   then:
   ```bash
   ./make_5min.sh
   ```
   ```bash
   python3 check_loop.py
   ```
3. **Traps:**
   - Never kill Blender or ffmpeg by name. Other sessions use them (the prenuptial countdown, the App Store re-film). Kill by the ids in `v4-pids.txt` only.
   - Do not touch `drape_cache/` and do not run `drape_sim.py` while frames render: every frame must see the same cloth.
4. **Optional, controller's call:** the project's source is about 2 MB without the frames. They could be copied to a docs branch on GitHub so a cloud or new-machine session can rebuild the video. Today they exist only on this disk.
   - Files: `scene_v2.py`, `scene_v5.py`, `drapes_royal.py`, `drape_sim.py`, `preview_drapes.py`, `make_5min.sh`, `check_loop.py`, `run_v4.sh`, `after_v4.sh`, `gobo_*.png`, `monogram.svg`, `fonts/`, `drape_cache/`, and the handoff.
   - The frames and mp4s should NOT go to git.

## 4 · Owner decisions already made (do not re-ask)

- **Format:** the LED is 1920×720 (8:3); render natively at that size. The logo is 40% of the screen height.
- **The logo:** the app's two layers (the I, and the script C on top), with the knockout gaps **kept exactly** ("bridging" them was rejected).
- **The only in/out style:** "Curtains". The I emerges from the drapes and the C swoops in from the lens; the exit reverses it.
- **Every 5 minutes:** one file, entrance + 12 s hold ×24 + exit = 9000 frames, ending on the frame it began with.
- **v2 "elite premium and regal":**
  - cast-gold domed letters;
  - one glint after landing;
  - a slow ±6° swivel ("so they see it is 3D");
  - gold fireflies drifting off the logo ("Yes to the fireflies").
- **v3:** the names and date have "their own impact": they rise in, bloom, then float and glow gently.
- **v4 (approved 01:08 on 8 Dec), the drapes:**
  - "it looks like a photo and then stretched": the set is now built natively for 8:3 instead of a 16:9 set scaled 1.5x.
  - "look at a regular fold on drapes as compared to your drapes" (owner sent a photo of a real swag backdrop): the swags are now **simulated cloth** (gathered at the hooks, then settled by Blender's cloth solver), with many fine folds; the backdrop has uneven pleats.
  - "one big setup … proper shadowing and proper levels": one layered stage, lit as one set, no black gaps.
  - "remove the vertical straight glow at the back": done.
  - The drapes still move "subtly … by air or a small ripple", on a 12 s cycle locked to the swivel, so the loop stays seamless.
- **Lesson for every future 3D job:** build in Blender Cycles, not WebGL. The owner rejected a WebGL prototype on 7 Dec: "the render doesn't look premium".

## 5 · A build the owner asked about: NOT started, plan first

Early on 8 Dec, mid-render-design, the owner asked: *"are we also capable of creating these backdrop videos on the website independently? … without spending to create one?"*

**The answer he was given:** not at this path-traced quality for free. This one costs about 2 h 50 min of GPU time per video, and on a server that would be paid cloud GPU time on every order. A close version could cost ₱0 per video, and most of the parts already exist on `main`:
1. **The drape stage:** a looping video of the drapes, rendered once on this Mac in a few colourways (the v4 pipeline: `drape_sim.py` + `drapes_royal.py`).
2. **The monogram:** the couple's monogram, names and date drawn live over it in the browser with three.js. The app already ships a real WebGL gold monogram (`app/_components/molten-monogram-reveal.tsx`) and three / @react-three.
3. **The MP4:** encoded on the couple's own device by `lib/reel-render.ts` (WebCodecs; "₱0 server compute", already used by the creator teaser and the Patiktok renderer). Only about 24 s of unique frames are needed; the 12 s hold is repeated in the file.

**The trade-off:** the drapes keep full quality (pre-rendered), but the gold is real-time, close to the cast-gold look but not equal to it. This conflicts with his "WebGL doesn't look premium" verdict for the hero render, so **he decides** whether a self-serve tier is worth it.

It is a new build, so under the plan-first rule (`MASTER-PLAN-2026-12-06.md`) it belongs in the plan as a **proposed item only, until he says go**.
