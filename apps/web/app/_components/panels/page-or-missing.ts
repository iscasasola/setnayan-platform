import {
  getAccessFallbackHTTPStatus,
  isHTTPAccessFallbackError,
} from 'next/dist/client/components/http-access-fallback/http-access-fallback';

/**
 * 🗂 A PANEL'S PAGE, OR THE PANEL'S OWN "NOT HERE" (walk of #8833, 8 Dec 2026). A page opened on top of its tab runs
 * here, so its `notFound()` (Nikah on a wedding without that rite, Tea ceremony on one that is not Chinese, an order
 * that is not this event's) is caught inside the panel. Drawn bare, the throw reached the root boundary and replaced
 * the whole tab — and stayed there after Back. Only a 404 is caught: a forward (`redirect`), a 403 / 401, a refused
 * read and every other throw go through exactly as on the page's own address.
 * 🔒 app/_components/panels/a-missing-page-stays-in-its-panel.test.ts
 */
export async function pageOrMissing<T>(render: () => T | Promise<T>, missing: () => T): Promise<T> {
  try {
    return await render();
  } catch (e) {
    if (isHTTPAccessFallbackError(e) && getAccessFallbackHTTPStatus(e) === 404) return missing();
    throw e;
  }
}
