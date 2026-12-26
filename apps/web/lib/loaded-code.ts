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

/** Every build file this page has loaded so far, as it asked for it (`?dpl=` included), each once. */
export function loadedCode(): string[] {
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
    for (const e of performance.getEntriesByType('resource')) add(e.name);
  } catch {
    // No resource timing in this browser: the files the document names are still listed.
  }
  return [...seen.values()];
}

/** The build this page runs, as the worker reads it off a page: the webpack runtime's own file. Null when none is named. */
export function loadedBuild(): string | null {
  for (const a of loadedCode()) {
    const path = a.split('?')[0]!;
    if (RUNTIME.test(path)) return path;
  }
  return null;
}
