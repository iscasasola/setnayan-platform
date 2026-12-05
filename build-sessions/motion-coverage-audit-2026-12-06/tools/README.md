# Tools behind the motion coverage audit (read-only)

Re-measure from `apps/web` on a fresh `origin/main`:

- `python3 tools/scan.py out1.json` — press, retired values, timings, loops, layout properties, reduced motion in script.
- `python3 tools/scan2.py out2.json` — pop-ups (K3), menus, icons, loading, page and list changes.
- `node tools/live.js live.json shots` · `live2.js` · `live3.js` · `live4.js` — signed-out Playwright probes on https://setnayan.com (375 touch, light, `sn-theme=dark`, reduced motion). They open menus and ⓘ only; they never submit, save, pay, send or delete.
- `report.py` builds `report.md` (paths inside point at the session scratchpad; adjust `SP`).

Heuristic scanners: every class of hit was spot-checked by hand; see the report's "Method and limits".
