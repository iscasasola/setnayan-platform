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
| **look5** | `scene_look5.py` + `drapes_look5.py`, `run_look5.sh` → `frames/look5_final` | **Owner chose it, about 03:00–03:34.** The full render started at 03:34. |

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
