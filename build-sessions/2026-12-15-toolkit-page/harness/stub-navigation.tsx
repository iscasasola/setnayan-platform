import { useSyncExternalStore } from 'react';
const subs = new Set<() => void>();
let snap = location.pathname + location.search;
const emit = () => { snap = location.pathname + location.search; subs.forEach((f) => f()); };
window.addEventListener('popstate', () => setTimeout(emit, 0));
const sub = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
const get = () => snap;
// Like Next: a push/replace writes a FRESH state (custom marks on the entry are dropped).
const router = {
  push: (u: string) => { (window as any).__nav.push('push ' + u); history.pushState({ __NA: true }, '', u); emit(); },
  replace: (u: string) => { (window as any).__nav.push('replace ' + u); history.replaceState({ __NA: true }, '', u); emit(); },
  refresh: () => {}, back: () => history.back(), forward: () => history.forward(), prefetch: () => {},
};
(window as any).__nav = [];
export function useRouter() { return router; }
export const usePathname = () => { useSyncExternalStore(sub, get); return location.pathname; };
export const useSearchParams = () => { useSyncExternalStore(sub, get); return new URLSearchParams(location.search); };
export const useParams = () => ({});
export const useSelectedLayoutSegment = () => null;
export const useSelectedLayoutSegments = () => [];
export const notFound = () => { throw new Error('notFound'); };
export const redirect = (u: string) => { throw new Error('redirect ' + u); };
export const permanentRedirect = redirect;
export const unstable_rethrow = () => {};
export const RedirectType = { push: 'push', replace: 'replace' };
export const unstable_isUnrecognizedActionError = () => false;
