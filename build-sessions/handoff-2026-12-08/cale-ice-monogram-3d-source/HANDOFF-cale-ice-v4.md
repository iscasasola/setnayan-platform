# Cale-Ice monogram: v4 handoff (2026-12-08, 01:00)

This replaces the v3 handoff: v3's render was stopped for this one. Everything below runs without the session that started it.

## What is running

- `run_v4.sh` was launched at 00:58, detached and kept awake by caffeinate.
  - It renders all 721 frames into `frames/v5_final/`. The new drapes move on every frame, so nothing could be kept.
  - Then `make_5min.sh` builds the 5-minute loop and the phone copy.
  - Measured speed is about 14.5 s per frame. Expect frames done around 03:55 and the files around 04:00.
- `after_v4.sh` (detached) waits for the job, then:
  - runs `check_loop.py`;
  - writes the result to `v4-check.txt`;
  - pops a Mac notification titled "Cale-Ice monogram v4".
- The two process ids are in `v4-pids.txt`: the job, then the after-check.
  - To stop the job, kill those exact ids, plus the Blender process whose command line contains `scene_v5`.
  - Never kill by name: other sessions run Blender too.

## Output (this folder)

- `cale-ice-monogram-5min-loop-1920x720.mp4`: the LED file, about 60 MB, too big for the phone.
- `cale-ice-monogram-5min-loop-1920x720-phone.mp4`: about 26 MB, under the 30 MiB phone limit. **Send this one to the owner.**
- Older versions are kept:
  - v1: `…-v1.mp4`, frames in `frames/v5_final_v1`;
  - v2: `…-v2.mp4`, frames in `frames/v5_final_v2`.
- **The owner APPROVED this look at 01:08** ("Yes, keep it"), from `cale-ice-v4-drapes-before-after.jpg` (sent 01:00). `cale-ice-v4-drapes-design.jpg` is the still on its own. Do not change the drapes; just finish and send.

## For the next session

1. Read `v4-check.txt`. `VERDICT: PASS` means both loop points are seamless and the file is whole. Then send the `-phone.mp4` to the owner.
2. If it says the render stopped early, do not rerun `run_v4.sh` (it deletes the frames first). Resume from the first missing frame instead:
   ```bash
   SCENE=final RES_H=720 SAMPLES=32 RANGE=<first missing>-721 blender -b -y -P scene_v5.py -- --anim
   ```
   then:
   ```bash
   ./make_5min.sh
   ```
   ```bash
   python3 check_loop.py
   ```
3. **Do not touch `drape_cache/` or rerun `drape_sim.py` while frames are rendering.** Every frame must see the same cloth.

## What v4 changed (owner requests, 2026-12-08)

- **"make the drapes look like one big setup … proper shadowing and proper levels"** and **"it looks like a photo and then stretched".**
  - The v2/v3 drape set was built for 16:9 and stretched 1.5x sideways.
  - `drapes_royal.py` now builds one stage for the real 8:3 frame: uneven backdrop pleats, five layered swags that frame the logo in an arch, and full-length side panels.
  - The same satin runs throughout, lit as one set by a warm key and fill that touch only the drapes. Nothing falls to black.
- **"look at a regular fold on drapes as compared to your drapes"** (with a photo of a real swag backdrop).
  - Real swag folds come from gathering, so the swags are now simulated cloth. `drape_sim.py` pleats each swag's ends shut at its hooks and lets the cloth settle.
  - The result is saved in `drape_cache/*.npz` and loaded by the render.
  - Fuller cloth was chosen: many fine folds, like the photo.
  - The first, plainer simulation is kept in `drape_cache_a/`.
- **"remove the vertical straight glow at the back"**: the halo behind the logo is off (`AURA_E` 0).
- **The drapes still move "subtly … by air or a small ripple":** one slow air cycle every 12 s, locked to the swivel, so the loop stays seamless.
- **Unchanged:**
  - the polished cast-gold letters;
  - the ±6° swivel;
  - one glint after landing;
  - the gold fireflies;
  - the names and date rising, floating and glowing;
  - the Curtains entrance and exit every 5 minutes.

## Tools added

- `drape_sim.py`: simulates the swags. Run `blender -b -y -P drape_sim.py -- [names]`; it takes about 30–160 s per swag.
- `preview_drapes.py`: renders the drape set alone through the real camera, in about 10 s, to judge folds before a full-scene test.
- `design_v4/`: every test still from this round.

Full decision history is in the memory file `premium-3d-renders-use-blender-cycles.md`.
