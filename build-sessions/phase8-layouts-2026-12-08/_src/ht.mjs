// The 6 Dec house-template generator, imported as it is, so these boards share its ONE stylesheet and its helpers.
// It lives in the specs corpus (iscasasola/Setnayan-specs): prototypes/house_templates_2026-12-06/_src/{css,lib}.mjs.
// Nothing is copied here. HT_SRC points at an export of that folder (see README.md § How the boards are made).
import path from 'node:path';
import { pathToFileURL } from 'node:url';
if (!process.env.HT_SRC) throw new Error('Set HT_SRC to prototypes/house_templates_2026-12-06/_src from the specs corpus.');
const m = await import(pathToFileURL(path.join(process.env.HT_SRC, 'lib.mjs')).href);
export const {
  ic, esc, slot, peso, count, SIZES, frame, strip, section, rail, botnav, topbar, shell, btn, ib, sel, st, row, rows, sk, skRow,
  sheet, rise, toast, empty, errorState, readFailed, CSS, FONT, statesRows, sizesRows, pubShell, pubHero, pubFoot, hubShell,
} = m;
