import { ourServerAnswered } from '@/lib/signal-back';
import { LIVE_SCREEN_ANSWER_MS, LIVE_SCREEN_POLL_MS, LIVE_SCREEN_REDRAW_MS } from '@/lib/live-screens';
import type { LoadedScreen } from '../_lib/load-screen';

export type Drawable = Extract<LoadedScreen, { state: 'ready' | 'down' | 'locked' }>;

export type ScreenWatch = {
  /** The stamp of what is on screen. */
  stamp: string;
  /** When the whole page was last drawn. */
  redrawnAt: number;
  /** Something changed: draw this. */
  picture: (now: Drawable) => void;
  /** Our server answered, or did not. */
  answered: (yes: boolean) => void;
  /** Draw the whole page again — asked right after an answer of ours, never without one. */
  redraw: () => void;
};

/**
 * The TV's asking, on its own: every `LIVE_SCREEN_POLL_MS` while the tab is in view, "has anything on this screen
 * changed?" (`/live/screen/now`). Returns the way to stop.
 *
 * 📶 NO ANSWER KEEPS THE PICTURE. The page is not asked for again without a signal: Next turns that into a full page
 * load, which would leave a hall with the browser's own error page until somebody touched the TV.
 *
 * The whole page is drawn again every `LIVE_SCREEN_REDRAW_MS`, whatever the light answer says, and when the screen was
 * removed or given a new code (the page then says so).
 */
export function watchScreen(w: ScreenWatch): () => void {
  let asking = false;
  let alive = true;
  const ask = async () => {
    if (asking || document.visibilityState === 'hidden') return;
    asking = true;
    const stop = new AbortController();
    const late = setTimeout(() => stop.abort(), LIVE_SCREEN_ANSWER_MS);
    try {
      const res = await fetch(`/live/screen/now?v=${encodeURIComponent(w.stamp)}`, { cache: 'no-store', signal: stop.signal });
      const answer = (await res.json()) as { v?: unknown; loaded?: LoadedScreen };
      if (!res.ok || typeof answer?.v !== 'string') throw new Error('no answer of ours');
      if (!alive) return;
      ourServerAnswered();
      w.answered(true);
      const { loaded } = answer;
      const gone = loaded?.state === 'unpaired' || loaded?.state === 'revoked';
      if (loaded && loaded.state !== 'unpaired' && loaded.state !== 'revoked') {
        w.stamp = answer.v;
        w.picture(loaded);
      }
      if (gone || Date.now() - w.redrawnAt >= LIVE_SCREEN_REDRAW_MS) {
        w.redrawnAt = Date.now();
        w.redraw();
      }
    } catch {
      if (alive) w.answered(false);
    } finally {
      clearTimeout(late);
      asking = false;
    }
  };
  const t = setInterval(() => void ask(), LIVE_SCREEN_POLL_MS);
  const seen = () => void ask();
  document.addEventListener('visibilitychange', seen);
  return () => {
    alive = false;
    clearInterval(t);
    document.removeEventListener('visibilitychange', seen);
  };
}
