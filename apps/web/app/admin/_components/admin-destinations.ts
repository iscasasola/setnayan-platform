/**
 * admin-destinations.ts — everywhere ⌘K can send you, menu and map together.
 *
 * ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
 * The palette's own docblock says it "indexes all 108 admin surfaces". It
 * indexed the MENU — 78 curated items — and the menu is smaller than the tree.
 * The owner asked for a map the assistant can hold (2026-08-26); this is its
 * first half, and it makes the palette's existing claim true instead of hopeful.
 *
 * Two sources, deliberately different in kind:
 *   · **the menu** — a product decision about what deserves a name and a drawer.
 *     Hand-written, and it stays hand-written.
 *   · **the map** — scanned from the route tree, so it cannot go stale by hand.
 *     A page's EXISTENCE is a fact, not a decision.
 *
 * ── WHAT THE MAP ADDS ───────────────────────────────────────────────────────
 * 1. **Pages nobody put in a menu.** Reachable today only by knowing the URL,
 *    which is the same as unreachable.
 * 2. **Words for pages that moved.** ~40 admin routes are stubs forwarding to a
 *    tab: /admin/songs now lives at /admin/studio?tab=songs. The old address is
 *    still what a person types, so it becomes a SEARCH WORD on the destination
 *    it forwards to — never a destination itself, because sending somebody to
 *    the stub would work while telling them the wrong address for where they
 *    landed.
 *
 * ── WHAT THE JOBS ADD ───────────────────────────────────────────────────────
 * A page is also findable by the WORK done on it. Every admin job names itself
 * and the fields it asks for — `createCanonicalLeaf` reads tile_id, faith,
 * refinement_label — so those words join the haystack of the page that owns the
 * job. Typing "refinement" or "faith" now finds Taxonomy; before, only the
 * page's own name and its one-line description could match.
 *
 * ⚠ THIS DOES NOT MAKE "add a new category" WORK, and it is not meant to. The
 * code's words are the code's ("create canonical leaf"), and a person's words
 * are their own. Closing that gap is the assistant's job, not a synonym list —
 * this palette's own notes already warn that a synonym list trying to be
 * complete becomes a second vocabulary to maintain, and this project has paid
 * for two vocabularies drifting apart.
 *
 * 🔑 THE MENU ALWAYS WINS. Map-only destinations score in a lower band, so
 * typing "pay" still lands on Payments and never on some page whose folder
 * happens to start with the same letters. A map that reorders a curated menu
 * would be a regression wearing a feature's clothes.
 */

import { ADMIN_JOBS } from '@/lib/admin-map/admin-jobs.generated';
import { ADMIN_ROUTES } from '@/lib/admin-map/admin-routes.generated';

import { ADMIN_MERGED_PAGES, ADMIN_PLACE_LABEL } from '@/lib/admin/admin-pages';

import { ADMIN_SEARCH_EXTRAS, ADMIN_SEARCH_WORDS } from './admin-search-words';

/** The Ask bar's in-place answers (`focus-home.tsx` FOCUS_ASK_ANSWERS reads the `?ask=` key). */
const FOCUS_ASKS = [
  { label: 'Suppliers’ badge progress', href: '/admin?ask=badges', hay: 'suppliers badge progress badges tiers awards trace seals' },
  { label: 'Payments to confirm', href: '/admin?ask=payments', hay: 'payments to confirm receipts slips approve' },
  { label: 'Papers to verify', href: '/admin?ask=papers', hay: 'papers to verify documents permit bir dti sec verification' },
] as const;

export type Dest = {
  label: string;
  href: string;
  group: string;
  /** Everything this destination can be matched on, lowercased. */
  hay: string;
  /** `menu` keeps full ranking; `map` and `row` are banded below it. */
  source: 'menu' | 'map' | 'row';
  /** Other names this place answers to (the retired menu's, where it differed) — read by `namedPage`. */
  aliases?: readonly string[];
};

/**
 * A thing INSIDE a page — a price row today. Passed in from the server, because
 * rows come from the database and a client component cannot read it.
 */
export type RowDest = { label: string; href: string; hay: string; hint: string };

/**
 * `/admin/booking-fees` → `Booking fees`; `/admin/venues/new` → `Venues · New`.
 * The folder is the only name an unlisted page has, and the last segment alone
 * is not enough — two different pages both end in `new`, and a palette offering
 * "New" twice tells you nothing about which is which.
 */
export function labelFromPath(path: string): string {
  const segments = path.split('/').filter(Boolean).slice(1); // drop 'admin'
  if (!segments.length) return 'Admin';
  return segments
    .map((s) => {
      const words = s.replace(/-/g, ' ');
      return words.charAt(0).toUpperCase() + words.slice(1);
    })
    .join(' · ');
}

/** The path half of an href, so `/admin/pricing?tab=x` matches a scanned route. */
function pathOf(href: string): string {
  return href.split('?')[0] ?? href;
}

export function buildDestinations(rows: readonly RowDest[] = []): Dest[] {
  const out: Dest[] = [];
  const byHref = new Map<string, Dest>();
  const coveredPaths = new Set<string>();

  /*
    🧭 THE LIVE MENU (6 Dec 2026, consolidation audit § 2.5 "One admin navigation"). ⌘K used to rank the legacy shadow
    list (`admin-nav-groups.tsx`, 83 links) first, and it disagreed with the rail on 8 places and 6 names. It now reads
    the same `ADMIN_MERGED_PAGES` the rail, the phone bar and the page pickers draw: one row per view, named as the menu
    names it. The shadow list's hand-picked words ride along by address (`admin-search-words.ts`).
  */
  for (const page of ADMIN_MERGED_PAGES) {
    if (!page.href) continue;
    for (const view of page.views) {
      if (view.notInMenus) continue;
      const addresses = [view.href, ...(view.match ?? []), ...(view.olds ?? [])];
      const old = addresses.map((a) => ADMIN_SEARCH_WORDS.get(a)).filter((w): w is NonNullable<typeof w> => Boolean(w));
      const words = old.map((w) => `${w.name} ${w.about} ${w.aliases}`).join(' ');
      // The old menu's name for this place, when it differs — a sentence that spells it ("open price bands") still names it.
      const aliases = old.map((w) => w.name).filter((n) => n.toLowerCase() !== view.label.toLowerCase());
      // The view's own name, as the menu's dropdown says it; the page's name joins the words (and the group line).
      const label = view.label;
      const dest: Dest = {
        label,
        href: view.href,
        group: ADMIN_PLACE_LABEL[page.place],
        hay: [label, page.label, page.line, words, ...(view.olds ?? [])].join(' ').toLowerCase(),
        source: 'menu',
        ...(aliases.length ? { aliases } : {}),
      };
      out.push(dest);
      byHref.set(view.href, dest);
      for (const a of addresses) {
        if (!byHref.has(a)) byHref.set(a, dest);
        coveredPaths.add(pathOf(a));
      }
    }
  }
  // Words filed under a page's bare address when every view carries a `?tab=` (/admin/app-performance): the page's
  // first view takes them, so none are dropped.
  const claimed = new Set(ADMIN_MERGED_PAGES.flatMap((p) => p.views.flatMap((v) => [v.href, ...(v.match ?? []), ...(v.olds ?? [])])));
  for (const [address, w] of ADMIN_SEARCH_WORDS) {
    if (claimed.has(address)) continue;
    const host = out.find((d) => d.source === 'menu' && pathOf(d.href) === pathOf(address));
    if (host) host.hay += ` ${w.name} ${w.about} ${w.aliases}`.toLowerCase();
  }
  for (const x of ADMIN_SEARCH_EXTRAS) {
    const dest: Dest = { label: x.label, href: x.href, group: x.group, hay: `${x.label} ${ADMIN_SEARCH_WORDS.get(x.href)?.about ?? ''} ${ADMIN_SEARCH_WORDS.get(x.href)?.aliases ?? ''}`.toLowerCase(), source: 'menu' };
    out.push(dest);
    byHref.set(x.href, dest);
  }

  // ➕ ADMIN REORG v10 (17 Nov 2026): three questions the Ask bar answers IN PLACE on Focus, with the same rows.
  for (const a of FOCUS_ASKS) {
    out.push({ label: a.label, href: a.href, group: 'Answered on Focus', hay: a.hay, source: 'menu' });
  }

  const hiddenPaths = new Set(
    ADMIN_MERGED_PAGES.flatMap((p) =>
      p.views.filter((v) => v.notInMenus).flatMap((v) => [v.href, ...(v.match ?? []), ...(v.olds ?? [])].map(pathOf)),
    ),
  );
  for (const route of ADMIN_ROUTES) {
    if (route.kind === 'redirect') {
      // The old address becomes a word on whatever it forwards to. Attach by the
      // exact href first (that is the tab the stub actually opens), then fall
      // back to any menu item on the same page.
      const target = route.redirectsTo ?? '';
      const host =
        byHref.get(target) ??
        out.find((d) => d.source === 'menu' && pathOf(d.href) === pathOf(target));
      if (host) {
        const word = ` ${route.path.toLowerCase()} ${labelFromPath(route.path).toLowerCase()}`;
        if (!host.hay.includes(word.trim())) host.hay += word;
      }
      continue;
    }

    // A view the live menu holds back on purpose (`notInMenus`: its flag is off) is not ours to reopen. Anything else
    // the menu file merely mentions is still a page an admin may open (6 Dec 2026: the live menu's file quotes nearly
    // every address, as `match` / `olds`, so "mentioned" no longer means "listed").
    if (hiddenPaths.has(route.path)) continue;
    if (coveredPaths.has(route.path)) continue;

    const label = labelFromPath(route.path);
    out.push({
      label,
      href: route.path,
      group: 'Everything else',
      hay: `${label} ${route.path}`.toLowerCase(),
      source: 'map',
    });
    coveredPaths.add(route.path);
  }

    // 🪤 THIS RUNS LAST, AND THE ORDER IS THE POINT. It was written above the
  // route loop first, so any job living on a page the MAP had added — and not
  // the menu — found no destination yet and its words were dropped on the floor:
  // three jobs on the demo-vendor inquiries screen, silently unsearchable.
  //
  // A job's words belong to the page you would OPEN to do it — the scan's
  // resolvedPath, then through redirects. Both hops are needed and for different
  // reasons: ~40 owner folders are stubs now (/admin/users/actions.ts drives a
  // page that lives at /admin/accounts?tab=users), and five jobs sit in a folder
  // with no page at all (their screen moved into a Studio tab). Attaching to
  // either would put the words on somewhere nobody is ever sent.
  const redirectByPath = new Map(
    ADMIN_ROUTES.filter((r) => r.kind === 'redirect').map((r) => [r.path, r.redirectsTo ?? '']),
  );
  for (const job of ADMIN_JOBS) {
    const target = redirectByPath.get(job.resolvedPath) ?? job.resolvedPath;
    // A page with several views (the live menu, 6 Dec 2026): the words go to the view whose own name the job says
    // ("create free window" → Free windows), else the view at the address, else the page's first view.
    const one = (w: string) => w.replace(/s$/, '');
    const said = job.phrase.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(one);
    const onPage = out.filter((d) => d.source === 'menu' && pathOf(d.href) === pathOf(target));
    const named = onPage.find((d) => {
      const lw = d.label.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(one);
      return lw.length > 0 && lw.every((w) => said.includes(w));
    });
    const host = named ?? byHref.get(target) ?? onPage[0] ?? out.find((d) => pathOf(d.href) === pathOf(target));
    if (!host) continue;
    const words = [job.phrase, ...job.fields.map((f) => f.replace(/_/g, ' '))].join(' ');
    host.hay += ` ${words.toLowerCase()}`;
  }

  // Rows last, and banded lowest. A page is almost always the better answer to a
  // vague query; a row wins only when its own words are what you typed.
  for (const r of rows) {
    out.push({
      label: r.label,
      href: r.href,
      group: r.hint === 'price' ? 'Prices' : 'Prices · off sale',
      hay: r.hay.toLowerCase(),
      source: 'row',
    });
  }

  return out;
}
