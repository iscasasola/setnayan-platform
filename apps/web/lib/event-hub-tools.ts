/**
 * lib/event-hub-tools.ts — HUB › TOOLS: WHAT THE GRID HOLDS AND WHAT EACH SERVICE TILE SAYS (pure, no I/O).
 *
 * 🧰 Owner, 1 Dec 2026 (DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD DRAWING APPROVED", answer 5; drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/index.html` frame H2; brief § 3.4): the Hub's face is the page,
 * edited in place, with a third chip, **Tools** — one grid of the EXISTING doors:
 *   · Studio's three (Logo · Palette & dress code · Love story) — their editors, risen in the Maker (`openStudio`);
 *   · Prints — the shipped Prints page (`printsPageHref`; Today's Prints line was its old door);
 *   · Your services (Live stream · Music · Video booth · Planner) — each tile opens the SAME card Today grew in place
 *     (`home-cards/`, moved, never redrawn); a service not added opens its own page, where the purchase lives;
 *   · E-Gifts — its editor, risen (as Hub ⚙ › Ways to give opens it);
 *   · Event services — the one place to buy for the event (`routes.dashboard.eventServices`).
 *
 * 🔑 NO SECOND DECISION ABOUT A SERVICE. Which services this event is offered, where each opens and whether it is on
 * are `homePaidFacts` → `paidRow` (`lib/home-paid-services.ts`, `lib/home-first-screen.ts`) — Today's own builder —
 * fed by the feature gate (`eventSkuActive`), read in `lib/event-hub-tool-services.server.ts`. This file only words a row
 * as a tile. No price is ever drawn on a tile: the price lives on the service's page.
 */
import type { ReactNode } from 'react';
import type { HomeSkuKey, PaidRow } from '@/lib/home-first-screen';
import type { StudioTileKey } from '@/lib/studio-tile-defs';

/** The window event the Hub's resting bar sends when Tools is pressed; the Tools sheet answers it. */
export const MAKER_OPEN_TOOLS_EVENT = 'maker:open-tools';

/** The chip's word, and the sheet's title. */
export const HUB_TOOLS_LABEL = 'Tools';

/** Studio's three, in the drawing's order (frame H2) — the Studio ▾ list (`STUDIO_MENU_KEYS`) as Tools shows it. */
export const HUB_TOOLS_STUDIO: readonly StudioTileKey[] = ['logo', 'mood', 'story'];

/** The four services, in the drawing's order (Live stream · Music · Video booth · Setnayan AI). */
export const HUB_TOOL_SERVICE_KEYS = ['live', 'music', 'booth', 'ai'] as const satisfies readonly HomeSkuKey[];
export type HubToolServiceKey = (typeof HUB_TOOL_SERVICE_KEYS)[number];

/** A service tile, as the server worded it — `card` true: tapping it opens the shipped card (the server drew it). */
export type HubToolService = {
  key: HubToolServiceKey;
  name: string;
  brand: string;
  /** The tile's one line — its state, never a price. */
  line: string;
  /** The service's own page (the purchase lives there). */
  href: string;
  /** The row's state, kept for the tile's mark (`data-hub-tool-state`). */
  state: PaidRow['state'];
};

/** A service tile with its door: the shipped card the server drew (`hub-tool-cards.tsx`), or null (the tile opens its page). */
export type HubToolServiceTile = HubToolService & { card: ReactNode | null };

/** The words for "this read failed" — never "Not added", never "Off". */
export const HUB_TOOL_UNREAD = 'Couldn’t read';

/**
 * A paid row's state, worded for a tile. Owned says "On" (the card itself says Off air · In production · Ready);
 * not added says so — Setnayan AI adds "Try it", as its Today half-tile did; a payment waiting says it waits.
 */
export function hubToolServiceLine(key: HubToolServiceKey, row: PaidRow): string {
  switch (row.state) {
    case 'owned':
      return 'On';
    case 'pending':
      return 'Payment sent · waiting for approval';
    case 'add':
      return key === 'ai' ? 'Not added · Try it' : 'Not added';
    case 'open':
      return row.line.lead || row.line.strong || 'Open';
    case 'unread':
      return HUB_TOOL_UNREAD;
  }
}

/** Does tapping the tile open the shipped card (owned — and the booth's free "open" state), not the service's page? */
export function hubToolOpensCard(key: HubToolServiceKey, state: PaidRow['state']): boolean {
  if (state === 'owned') return true;
  return key === 'booth' && state === 'open';
}
