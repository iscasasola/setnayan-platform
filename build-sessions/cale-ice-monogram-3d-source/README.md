# Cale-Ice 3D LED loop: the source (no frames, no mp4s)

This is the owner's own wedding LED loop: "Indalecio & Claire", 12.18.26.
- It plays on the 1920×720 wall at the Quezon Ballroom.
- It is one 5-minute file that loops seamlessly: 9000 frames, with the last frame running into the first.
- It is rendered in Blender Cycles. Never WebGL: the owner rejected WebGL as not premium.

The working folder lives only on the owner's Mac, at `build-sessions/cale-ice-monogram-3d/`. It is untracked and about 6 GB, mostly frames. This folder holds everything needed to rebuild the video.

## Versions

| Look | Scripts | Status (2026-12-08) |
|---|---|---|
| **v4** | `scene_v5.py` + `drapes_royal.py`, `run_v4.sh` → `frames/v5_final` | Approved 01:08, then **stopped by the owner at 503/721 frames** for look5. Resume with `RANGE=504-721`. |
| **look5** | `scene_look5.py` + `drapes_look5.py`, `run_look5.sh` → `frames/look5_final` | **FINAL — owner: "Look 5 is the one" (2026-12-08 ~08:05).** Rendered 03:34–07:51; LED file `cale-ice-monogram-5min-loop-1920x720-look5.mp4` (h264, 121 MiB), phone copy `…-look5-phone.mp4` (hevc, 25 MiB). |

## What look5 changes from v4 (owner's words, 2026-12-08)

- **"the vertical drapes are too fat. they do not look realistic"**
  - The backdrop pleats went from 0.27 to 0.12 wide (`PLEAT_W`), and shallower.
  - They sit on a few soft broad folds.
  - The side panels are thinned to match (`PANEL_K`).
- **"add some falling gold firefly effects falling from the top of the screen keeping those from the top part only"**
  - 44 deep-gold sparks enter above the top edge and fade out within the top 36% of the frame (`FALL_N`, `FALL_BAND`, `FALL_E`).
  - They run on the 12 s period, so both loop points hold by construction.
- **"why don't i see the drapes moving?" → "a bit stronger … should not have bends on the vertical drapes. we want them falling down straight"**
  - The vertical drapes have no noise displacement any more.
  - Two shape keys swing each drape from its rail, with the offset linear in the drop, so every pleat stays a straight line.
  - The sway is keyed on a 6 s period (`SWAY_X`, `SWAY_Y`, `SWAY_P`), and the pleats no longer wander (`WANDER=0`).
  - The swags keep a noise breeze, now a little stronger (`BREEZE` 0.22, `BREEZE_X` 0.07).

## Rebuild

Run these from a folder holding these files. Blender 5.2 with Metal GPU takes about 13 s a frame, about 2¾ h in all.

```bash
SCENE=final RES_H=720 SAMPLES=32 blender -b -y -P scene_look5.py -- --anim
```
```bash
./make_5min_look5.sh
```
```bash
python3 check_loop_look5.py
```

- **Test frames:**
  ```bash
  SCENE=final RES_H=720 SAMPLES=12 PCT=50 CHECKS=out blender -b -y -P scene_look5.py -- --frames 300,302,304
  ```
- **The drapes alone, in about 10 s:**
  ```bash
  blender -b -y -P preview_look5.py -- out.png 100 24
  ```
- `drape_cache/*.npz` holds the simulated swags (`drape_sim.py`). Never re-simulate while frames render: every frame must see the same cloth.
- Never rerun `run_*.sh` to resume: they clear their frames folder first. Resume with `RANGE=<first missing>-721`.

## Render trap: Blender's memory leak (2026-12-08)

One Blender process rendering all 721 frames leaks memory.
- At frame 571 it held about 28 GB, almost all of it in swap (41 of 43 GB used). It sat at 0% CPU for 35 minutes, and the log did not change.
- The fix is to render in 50-frame chunks, one fresh Blender per chunk: `resume_look5.sh`.
- Then `fill_look5.sh` renders any frames still missing, retrying each gap once, and rebuilds the mp4s and the check.
- A chunk can abort (`Abort trap: 6`) while Blender is still loading. It happened twice on `572-621`, while the old process was still giving memory back. The retry rendered it cleanly.
- `check_loop_look5.py` flags end→start at max diff 62, because its ≤2 limit is too strict for the stronger swag breeze.
  - The step from 720 to 1 is 653 px over 30; a normal step from 720 to 721 is 618 px.
  - So the jump is invisible, and the owner approved it.
