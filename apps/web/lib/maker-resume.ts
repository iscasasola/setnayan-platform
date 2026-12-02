/**
 * lib/maker-resume.ts — 🔁 A NEW VERSION ARRIVING MID-SESSION NEVER THROWS THE COUPLE OUT OF WHAT THEY WERE DOING.
 *
 * Owner, 08 Oct, on the live Maker (Studio › Look, a background pick in his draft), verbatim: *"clicking on music
 * reset the maker and reloaded"*. Measured: production went from one build to the next in that same minute.
 *
 * ── WHAT RELOADED ───────────────────────────────────────────────────────────
 * A page that is open across a deploy is reloaded by code that is not ours to edit, and silently:
 *   · Next's router — any page data it fetches (a `router.refresh()` after a save, which the Maker does after every
 *     pick) that is answered by a newer build: `next/dist/client/components/router-reducer/fetch-server-response.js`
 *     compares build ids (`getAppBuildId() !== response.b`) and answers `doMpaNavigation(res.url)`, which
 *     `app-router.js` turns into `location.assign(canonicalUrl)` — a hard navigation to the page it is on;
 *   · `app/error.tsx` — a lazy chunk the new build no longer serves (`lib/stale-bundle.ts`, `location.reload()`).
 *
 * ── WHAT "RESET" WAS ────────────────────────────────────────────────────────
 * The reload itself lost nothing (the draft is on the server). The MAKER then put him somewhere else: its address
 * still said `?tool=details&item=music`, and in the new Maker every door into Event Details lands on Studio's HOME
 * (`maker-shell.tsx`, DECISION_LOG 2026-10-07 rule 3) — so a reload of the page he was on was treated as a cold door.
 *
 * ── THE RULE ────────────────────────────────────────────────────────────────
 * The Maker keeps a small note of where it is (`noteMakerResume`, this tab's session storage — a convenience: lost,
 * the Maker opens as it always did). On the next load of THE SAME PAGE BY ITSELF — a reload, or a hard navigation
 * from this very page to itself (`makerCameBackToItself`) — the note is honoured once (`takeMakerResume`) and the
 * Maker opens where it was. From anywhere else it is a cold door: the note is thrown away and rule 3 stands.
 * The note is not the address: an address can be pasted, linked and bookmarked; only this tab can have written this.
 *
 * And where the browser can say so beforehand (the Navigation API), the reload is announced in words first
 * (`makerLeavingWords` in `lib/maker-leaving.ts`, drawn by `maker-updating.tsx`).
 *
 * ⚡ This file rides the Maker's FIRST LOAD (the shell reads the note before it decides where to land), so it holds
 * only what that needs. The words said while leaving are read by the lazy announcer alone: they live in
 * `maker-leaving.ts` (batch 3, 2026-10-12 — the Maker's 507 KB budget).
 *
 * Pure but for `makerLoadNow`. No React.
 */

/** Where the Maker is: its side, the Studio tool open (`home`: the tiles), and the Event Details item showing. */
export type MakerResume = { side: 'stages' | 'studio'; at: string; item: string | null };

/** The note's key beside the Maker's own memory (`sn-maker:<event>`). */
export function makerResumeKey(memoryKey: string): string {
  return `${memoryKey}:at`;
}

/** How this document was loaded, as the browser reports it. */
export type MakerLoad = {
  /** `PerformanceNavigationTiming.type` — 'navigate' · 'reload' · 'back_forward' · 'prerender' (null: not reported). */
  type: string | null;
  /** The address the DOCUMENT was loaded at (`PerformanceNavigationTiming.name`). */
  loaded: string | null;
  /** `document.referrer` — the page that navigated here. */
  referrer: string;
  /** The address now. */
  href: string;
};

const pathOf = (url: string | null | undefined): string | null => {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname}`;
  } catch {
    return null;
  }
};

/**
 * Did this page come back to ITSELF? Only when the document was loaded AT this page (never a page reached later
 * without a load — its "reload" would be some other page's) and either it was reloaded, or the page that navigated
 * here was this same page (Next's build-mismatch reload is `location.assign` of its own address).
 */
export function makerCameBackToItself(load: MakerLoad): boolean {
  const here = pathOf(load.href);
  if (!here || pathOf(load.loaded) !== here) return false;
  if (load.type === 'reload') return true;
  return load.type === 'navigate' && pathOf(load.referrer) === here;
}

/** One answer per document: a Maker reached again WITHOUT a load (Home and back) is a cold door. */
const ONCE = { done: false };

/**
 * The note, read ONCE and always thrown away — answered only for a page that came back to itself. Anything that
 * is not a note this version wrote is no note.
 */
export function takeMakerResume(
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  key: string,
  cameBack: boolean,
  once: { done: boolean } = ONCE,
): MakerResume | null {
  const first = !once.done;
  once.done = true;
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
    storage.removeItem(key);
  } catch {
    return null;
  }
  if (!first || !cameBack || !raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<MakerResume> | null;
    if (!v || (v.side !== 'stages' && v.side !== 'studio') || typeof v.at !== 'string' || v.at.length > 40) return null;
    return { side: v.side, at: v.at, item: typeof v.item === 'string' && v.item.length <= 60 ? v.item : null };
  } catch {
    return null;
  }
}

/** Keep where the Maker is. A convenience: storage that refuses is not an error. */
export function noteMakerResume(storage: Pick<Storage, 'setItem'>, key: string, where: MakerResume): void {
  try {
    storage.setItem(key, JSON.stringify(where));
  } catch {
    /* private mode / blocked storage: a reload opens the Maker as a cold door */
  }
}

/**
 * 🚪 WHERE A DETAILS SELECTION LANDS WHILE THE STAGES SIDE IS ON. Studio is gone (Build 6 Lane F, owner 2026-11-10:
 * *"Studio technically is gone since the pages there will be inside the different scenes it covers"*), so there is no
 * Studio home to land on any more — every old door lands on the new place:
 *
 *   a cold door that names a page's item (`?tool=details&item=logo`, a notification, Home's next-step card)
 *       → that page's editor, risen (`opened`: the tile the item belongs to), the selection KEPT.
 *   any other cold door (`?tool=details` alone, the tab's remembered tool)
 *       → the STAGE, the selection dropped.
 *   the page's own reload, and it was on the stage
 *       → it stays on the stage; the address's old `?tool=details` is not a door. Selection dropped.
 *   the page's own reload, and an editor was open (`tiles` has it)
 *       → that editor, the selection KEPT.
 *   …an editor this event no longer has → the stage.
 */
export function makerDoorLanding(
  back: Pick<MakerResume, 'side' | 'at'> | null,
  tiles: readonly string[],
  opened: string | null = null,
): { side: 'stages' | 'studio'; at: string; keep: boolean } {
  if (back?.side === 'stages') return { side: 'stages', at: 'home', keep: false };
  if (back && back.at !== 'home' && tiles.includes(back.at)) return { side: 'studio', at: back.at, keep: true };
  if (!back && opened !== null && tiles.includes(opened)) return { side: 'studio', at: opened, keep: true };
  return { side: 'stages', at: 'home', keep: false };
}

/**
 * ⏳ DOES THIS DOOR NEED THE TILES TO LAND? (Mood Board door, 1 Dec 2026). `makerDoorLanding` opens an editor only when
 * this event's tiles have it, and the tiles arrive BEHIND the Maker (`late`). Decided before they land, every door that
 * names a page saw `[]` and fell to the stage — measured on setnayan.com: Hub ⚙ › "Mood Board and dress colours"
 * (`/studio/mood-board` → `?tool=details&item=mood-board`) opened the Invitation stage, never the board. A door that
 * names an editor (a cold link's item, or a reload that had one open) waits for the tiles; any other lands at once.
 */
export function makerDoorNeedsTiles(back: Pick<MakerResume, 'side' | 'at'> | null, opened: string | null): boolean {
  if (back) return back.side !== 'stages' && back.at !== 'home';
  return opened !== null;
}

/** How this document was loaded — read from the browser. */
export function makerLoadNow(): MakerLoad {
  let type: string | null = null;
  let loaded: string | null = null;
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    type = nav?.type ?? null;
    loaded = nav?.name ?? null;
  } catch {
    /* not reported: the page is treated as a cold door */
  }
  return { type, loaded, referrer: document.referrer, href: window.location.href };
}
