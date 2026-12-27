/**
 * While something is on its way from this page, the page is not to be loaded anew by itself (`pageIsKept`,
 * lib/build-version.ts). `const done = holdPage()` … `done()`; calling `done` twice does nothing.
 */
let holds = 0;

export function holdPage(): () => void {
  holds += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holds -= 1;
  };
}

/** Holds the page until `sending` has settled, and hands its answer on. */
export function whileSending<T>(sending: Promise<T>): Promise<T> {
  return sending.finally(holdPage());
}

export const somethingIsSending = (): boolean => holds > 0;
