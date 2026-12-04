/**
 * 🪟 OPEN THE COUPLE'S PUBLIC EVENT HUB WITHOUT LOSING THE APP (owner, 24 Oct 2026).
 *
 * "View Event Hub" — and every other link to the couple's PUBLIC page — opens:
 *
 *   · in the iOS / Android app → an IN-APP browser sheet over the app
 *     (SFSafariViewController on iOS, Custom Tabs on Android) through the
 *     `@capacitor/browser` plugin. "Done" closes the sheet and the couple is
 *     back on Home, exactly where they were. The app's own web view never
 *     navigates away, and the person is never thrown out to Safari / Chrome.
 *   · on the web (and the desktop app) → a new tab.
 *   · in an OLDER app build that predates the plugin → the same web view, as a
 *     normal navigation. Never a dead button, never an error.
 *
 * Nothing heavy is imported: the plugin is read from the runtime-injected
 * `window.Capacitor` (the native shell injects `Capacitor.Plugins.Browser`
 * only when the build carries it — `JSExport.exportJS` in @capacitor/ios), the
 * same way `app/_components/native-bridge.tsx` and `nfc-runtime.ts` read theirs.
 * `apps/web` keeps ZERO `@capacitor/*` dependencies.
 *
 * 🔒 PUBLIC PAGES ONLY. The in-app sheet is its own browser with its OWN
 * cookies — it does not carry the couple's signed-in session. A draft preview
 * (`?preview=draft`, host-verified on the page) would open signed-out there.
 * The Maker's previews keep `PreviewStageLink` (same view + "Back to the
 * Maker"); this helper is for the live, public Event Hub.
 *
 * Call it from a click handler and keep the `href` on the anchor, so a
 * long-press / middle-click still has a real link:
 *
 *   <a href={hubUrl} onClick={(e) => { e.preventDefault(); openEventHub(hubUrl); }}>
 *
 * The web branch runs synchronously inside the click, so no popup blocker
 * mistakes the new tab for an unrequested window.
 */

/** How the page was opened — returned for the caller and the tests. */
export type OpenEventHubWay = 'in-app-browser' | 'new-tab' | 'same-view';

type BrowserPlugin = { open: (opts: { url: string }) => Promise<void> | void };
type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { Browser?: BrowserPlugin };
};

/** The slice of `window` this helper touches — injectable for the tests. */
export type OpenEventHubWindow = {
  Capacitor?: CapacitorGlobal;
  location: { href: string; assign: (url: string) => void };
  open: (url: string, target: string, features: string) => unknown;
};

/** The in-app browser plugin, only inside the native shell AND a build that carries it. */
function inAppBrowser(win: OpenEventHubWindow): BrowserPlugin | null {
  const cap = win.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (cap.isPluginAvailable && !cap.isPluginAvailable('Browser')) return null;
  const browser = cap.Plugins?.Browser;
  return browser && typeof browser.open === 'function' ? browser : null;
}

/**
 * Open the couple's public Event Hub at `url` (absolute, or a path like
 * `/<slug>`) — in-app browser sheet in the app, new tab on the web, same view
 * in an app build without the plugin.
 */
export function openEventHub(
  url: string,
  win: OpenEventHubWindow = window as unknown as OpenEventHubWindow,
): OpenEventHubWay {
  // SFSafariViewController / Custom Tabs need an absolute http(s) URL.
  let absolute: string;
  try {
    absolute = new URL(url, win.location.href).href;
  } catch {
    absolute = url;
  }

  const isNative = Boolean(win.Capacitor?.isNativePlatform?.());
  if (isNative) {
    const browser = inAppBrowser(win);
    if (browser && /^https?:/i.test(absolute)) {
      const sameView = () => win.location.assign(absolute);
      try {
        // The native bridge answers with a Promise; a rejection (sheet could
        // not present) still gets the couple to the page, in the same view.
        Promise.resolve(browser.open({ url: absolute })).catch(sameView);
      } catch {
        sameView();
        return 'same-view';
      }
      return 'in-app-browser';
    }
    // An app build from before the plugin: a normal navigation in this web view.
    win.location.assign(absolute);
    return 'same-view';
  }

  win.open(absolute, '_blank', 'noopener');
  return 'new-tab';
}

/**
 * 🏠 OPEN *YOUR OWN* EVENT'S HUB AS YOURSELF (live fault, owner 2026-12-01: a signed-in guest tapped "Event Hub" on
 * their Home inside the iPhone app and met the stranger's page, "ask the hosts for your link").
 *
 * `openEventHub` above opens the in-app browser sheet in the app — SFSafariViewController / Custom Tabs, a separate
 * browser with its OWN cookie jar. It never carries the app's signed-in session, so the hub cannot see that this
 * person is a guest on the list (`event_members.guest_id` → `resolveGuestViewer` kind 'seat') or a host
 * (`loadHostMembership`): they arrive as nobody. That is right for "What your guests see", and wrong for the doors
 * on Home that open an event the viewer BELONGS to — the "You're invited" row, the organiser's card, the card menu.
 *
 * So for a member's own event:
 *   · in the iOS / Android app → the app's OWN web view, a normal same-origin navigation. That view holds the
 *     session, so the hub greets them by name with their reply, seat and camera (or "You're the host"). The hub's
 *     top bar links a signed-in viewer back to their account (guest-hub-bar.tsx), so Home stays one press away.
 *   · on the web (and desktop) → a new tab, exactly as before. A tab shares the browser's cookies, so it was
 *     already recognised there.
 *
 * 🔒 SAME ORIGIN ONLY. The session cookie belongs to the app's own origin; an address on any other host (or a
 * non-http one) goes the public way through `openEventHub`. No token is put in a URL and nothing is minted:
 * the page decides who they are from the session, with the same gates as on a desktop browser.
 */
export function openOwnEventHub(
  url: string,
  win: OpenEventHubWindow = window as unknown as OpenEventHubWindow,
): OpenEventHubWay {
  if (!win.Capacitor?.isNativePlatform?.()) return openEventHub(url, win);
  let target: URL;
  let here: URL;
  try {
    here = new URL(win.location.href);
    target = new URL(url, here);
  } catch {
    return openEventHub(url, win);
  }
  if (target.origin !== here.origin || !/^https?:$/i.test(target.protocol)) return openEventHub(url, win);
  win.location.assign(`${target.pathname}${target.search}${target.hash}`);
  return 'same-view';
}
