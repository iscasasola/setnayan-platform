/**
 * ✕ OUT OF /open-shop — PAST EVERY ENTRY THE DOOR ITSELF MADE (live, Admin › Problems, Dec 2026: "Close button on
 * /open-shop — tapped again and again", 3 times, came back once).
 *
 * The layer is mounted by the route's layout, so it only goes once the address leaves /open-shop. ✕ used to step back
 * ONCE (`router.back()`), but the door makes entries of its own: every refusal the server sends back
 * (`redirect('/open-shop?step=1&error=…')`, app/open-shop/actions.ts) is a new /open-shop entry, and so is the layer's
 * own Back entry. One step back from a refused form landed on another /open-shop entry — the layer stayed up, its close
 * had already played (`RiseScreen` closes once), and every further ✕ did nothing.
 *
 * Now ✕ steps back until the address is no longer /open-shop (where the person came from), at most `MAX_STEPS` times;
 * when a step lands nowhere new (the first entry of the tab — a direct visit) or the walk runs out, it goes Home.
 * Pure over a window-like `env`, so the walk is executed in a test. 🔒 app/open-shop/the-close-leaves-the-door.test.ts
 */

export const MAX_STEPS = 8;
/** How long a step back is given to land before it is taken as "nowhere to go back to". */
export const STEP_WAIT_MS = 900;

export function inOpenShop(pathname: string): boolean {
  return pathname === '/open-shop' || pathname.startsWith('/open-shop/');
}

export type StepEnv = {
  history: { length: number; back: () => void };
  location: { pathname: string };
  addEventListener: (type: 'popstate', fn: () => void) => void;
  removeEventListener: (type: 'popstate', fn: () => void) => void;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (h: never) => void;
};

/** Step back out of /open-shop; `home()` when there is nowhere of ours to step back to. */
export function stepOutOfOpenShop(env: StepEnv, home: () => void, steps = 0): void {
  if (!inOpenShop(env.location.pathname)) return;
  // The tab holds only this door (a direct visit: its page and the layer's Back entry) — nowhere to go back to.
  if (env.history.length <= 2 || steps >= MAX_STEPS) {
    home();
    return;
  }
  let settled = false;
  const onPop = () => {
    if (settled) return;
    settled = true;
    env.removeEventListener('popstate', onPop);
    env.clearTimeout(timer as never);
    stepOutOfOpenShop(env, home, steps + 1);
  };
  const timer = env.setTimeout(() => {
    if (settled) return;
    settled = true;
    env.removeEventListener('popstate', onPop);
    // The step went nowhere (the first entry of the tab): leave for Home instead of leaving ✕ dead.
    if (inOpenShop(env.location.pathname)) home();
  }, STEP_WAIT_MS);
  env.addEventListener('popstate', onPop);
  env.history.back();
}
