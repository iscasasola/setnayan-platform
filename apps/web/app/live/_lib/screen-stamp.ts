import { createHash } from 'node:crypto';
import type { LoadedScreen } from './load-screen';

/**
 * One short mark over EVERYTHING the loader hands the screen — the state, the picture, the name, the logo, the colour,
 * the date, the screen's own name. Taken over the whole answer and not a list of fields, so a part added to the screen
 * later moves it without anyone remembering to.
 */
export function screenStamp(loaded: LoadedScreen): string {
  return createHash('sha256').update(JSON.stringify(loaded)).digest('base64url').slice(0, 22);
}
