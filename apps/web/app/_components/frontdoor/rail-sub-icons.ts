/**
 * The glyphs the rail's sub-rows wear, by name — ONE SMALL MAP PER SURFACE, each imported only by its own rail.
 * Not `lib/nav-icons.ts`, and not one shared map: the event rail sits in the Maker's first load, which has a ceiling
 * (`scripts/check-maker-js-budget.mjs`); the whole nav allowlist, then the other surfaces' glyphs, put it over (2 Dec
 * 2026). `lib/rail-sub-rows.test.ts` holds that every row a surface draws has its glyph in that surface's map.
 */
import type { LucideIcon } from 'lucide-react';
import type { RailSubIcon } from '@/lib/rail-sub-rows';

export type RailSubIcons = Readonly<Partial<Record<RailSubIcon, LucideIcon>>>;
