# check_loop.py — after a render: are the two loop points seamless, and is the 5-minute file whole?
#   python3 check_loop.py            (run from this folder; reads frames/v5_final and the 5-min mp4)
# Render noise on the polished gold is not bit-identical between runs, so a seam is judged against a
# normal frame-to-frame step, never against 0.0.
import os, subprocess
import numpy as np
from PIL import Image

F = 'frames/look5_final/f_%04d.png'
cache = {}
def L(n, d='frames/look5_final'):
    k = (d, n)
    if k not in cache: cache[k] = np.asarray(Image.open(f'{d}/f_{n:04d}.png').convert('RGB')).astype(float)
    return cache[k]
def md(a, b, crop=True):
    A, B = L(*a) if isinstance(a, tuple) else L(a), L(*b) if isinstance(b, tuple) else L(b)
    if crop: A, B = A[0:470, 690:1230], B[0:470, 690:1230]      # the mark
    return float(np.abs(A - B).mean())

seam, nat, same = md(594, 235), md(594, 595), md(235, 595)
ok_hold = abs(seam - nat) <= 0.1 * nat + 0.01 and same < 0.05
end_max = float(np.abs(L(1) - L(721)).max()); ok_end = end_max <= 2
print(f'hold seam (12 s) step {seam:.3f} vs a normal step {nat:.3f}; same-moment diff {same:.3f} -> {"OK" if ok_hold else "CHECK"}')
print(f'end -> start (5 min): last vs first frame max diff {end_max:.0f} -> {"OK" if ok_end else "CHECK"}')

ok_join = True
if os.environ.get('JOIN'):                                         # only after a PARTIAL re-render (RANGE=a-b): the
    a, b = map(int, os.environ['JOIN'].split('-'))                  # new stretch's ends vs the frames kept around it
    for n in (a, b):
        d = md((n,), (n, 'frames/v5_final_v2'), crop=False)
        print(f'frame {n} new vs kept: {d:.3f} (noise only)'); ok_join &= d < 0.05

mp4 = 'cale-ice-monogram-5min-loop-1920x720-look5.mp4'
probe = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-show_entries', 'stream=nb_read_packets',
                        '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4], capture_output=True, text=True).stdout.split()
ok_file = '9000' in probe and any(p.startswith('300.0') for p in probe) and os.path.exists(mp4.replace('.mp4', '-phone.mp4'))
print(f'5-min file: frames/duration {probe} + phone copy -> {"OK" if ok_file else "CHECK"}')
print('VERDICT:', 'PASS - send cale-ice-monogram-5min-loop-1920x720-look5-phone.mp4' if ok_hold and ok_end and ok_join and ok_file
      else 'CHECK BEFORE SENDING')
