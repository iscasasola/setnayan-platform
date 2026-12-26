/**
 * 🧩 THE CODE THIS PAGE HAS LOADED — what "Saved for offline" must hold besides the pages themselves (27 Dec 2026).
 *
 * A saved page's HTML names the code it starts with. The pieces asked for once it has drawn (the clear button, the
 * offline bar, the problem log…) are named nowhere in it, and on a phone's first visit they arrive before the worker
 * (`public/sw.js`) answers for the page — so it never saw them. The page lists every code file it has loaded; the worker
 * keeps each one and answers whether all of them are really there (`OFFLINE_CODE`).
 */
const CODE = /^\/_next\/static\/(?:chunks|css|media)\//;
const RUNTIME = /^\/_next\/static\/chunks\/webpack-[0-9a-f]+\.js$/i;

/**
 * A browser remembers only its first 250 loads, pictures included: on a page of photos the late files came after that and
 * were missing from the list while it said "saved". This runs first in <head> (`app/layout.tsx`) and makes room; the mark
 * it leaves on `window` is how `loadedCode` knows the list can be whole.
 */
const LOADS_REMEMBERED = 5_000;
const BROWSER_DEFAULT = 250;
export const rememberEveryLoadScript = `try{performance.setResourceTimingBufferSize(${LOADS_REMEMBERED});window.__snLoads=${LOADS_REMEMBERED}}catch(e){}`;

/** Every build file this page has loaded so far, as it asked for it (`?dpl=` included), each once. Null: the browser's list
 *  is full, so a file may be missing from it, and nothing may be called saved on its word. */
export function loadedCode(): string[] | null {
  const seen = new Map<string, string>();
  const add = (address: string | null | undefined) => {
    if (!address) return;
    try {
      const u = new URL(address, window.location.href);
      if (u.origin === window.location.origin && CODE.test(u.pathname) && !seen.has(u.pathname)) seen.set(u.pathname, u.pathname + u.search);
    } catch {
      // Not an address.
    }
  };
  for (const s of Array.from(document.scripts)) add(s.src);
  for (const l of Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]'))) add(l.href);
  try {
    const loads = performance.getEntriesByType('resource');
    if (loads.length >= ((window as { __snLoads?: number }).__snLoads ?? BROWSER_DEFAULT)) return null;
    for (const e of loads) add(e.name);
  } catch {
    return null; // No list in this browser: which late files came is not known.
  }
  return [...seen.values()];
}

/** The build this page runs, as the worker reads it off a page: the webpack runtime's own file. Null when none is named. */
export function loadedBuild(): string | null {
  for (const s of Array.from(document.scripts)) {
    const path = s.src ? new URL(s.src, window.location.href).pathname : '';
    if (RUNTIME.test(path)) return path;
  }
  return null;
}
