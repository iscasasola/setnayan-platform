/**
 * 🎛 Prints the walk's feel kit as one paste for a browser tool: `pnpm exec tsx scripts/print-walk-kit.ts` from apps/web.
 * Paste the output into the page; it defines `window.feel` (taps · reach · words · start · read).
 * See build-sessions/WALK-FEEL-STANDARD.md.
 */
import { WALK_FEEL_SOURCE } from '../lib/walk-feel-probes';
import { WORDS_SHOWING_PROBE_SOURCE } from '../lib/words-showing-probe';

process.stdout.write(`${WALK_FEEL_SOURCE};\nwindow.feel.words = function () { return ${WORDS_SHOWING_PROBE_SOURCE}; };\n'feel kit ready';\n`);
