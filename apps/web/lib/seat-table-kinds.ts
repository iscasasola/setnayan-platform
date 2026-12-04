/**
 * 🪑 TABLE KINDS, IN WORDS (seat plan § 4.7 · E, owner "Seat plan ok to all 4", 28 Nov 2026; drawing
 * corpus `prototypes/seating_later_2026-11-27/` "Kind ▾ opens the four kinds" and "Spare tables say why they are empty").
 *
 * The ONE home of what each kind is called and the one line under it — read by the Add box's Kind ▾, the table's ⋯
 * Kind rows, This table ▾ and the list card's line. The rule each kind carries lives in the engine (`autoSeatTakesTable`,
 * `elderTableOrder` in lib/seating.ts); these words only say what that rule does, so they never promise more.
 * Pure: no React, no database.
 */
import { parseTableKind, type TableKind } from '@/lib/seating';

export type TableKindWords = { key: TableKind; label: string; hint: string };

/** Regular · VIP · Elders · Spare, in the drawing's order. */
export const TABLE_KIND_CHOICES: readonly TableKindWords[] = [
  { key: 'regular', label: 'Regular', hint: 'Auto arrange fills it by group' },
  { key: 'vip', label: 'VIP', hint: 'Role holders sit here first' },
  { key: 'elders', label: 'Elders', hint: 'Near an exit · away from the speakers' },
  { key: 'spare', label: 'Spare', hint: 'Kept free for surprise guests · auto arrange leaves it' },
];

export function tableKindLabel(kind: TableKind): string {
  return TABLE_KIND_CHOICES.find((k) => k.key === kind)?.label ?? 'Regular';
}

/** "Kind · Elders" — the Add box's button word. */
export function tableKindButtonWords(kind: TableKind): string {
  return `Kind · ${tableKindLabel(kind)}`;
}

/**
 * The line a list card shows under its name (drawing "List: Spare tables say why they are empty"). A Regular or VIP
 * table shows none: VIP already wears its mark.
 */
export function tableKindCardLine(t: { table_kind?: string | null; is_vip?: boolean | null }): string | null {
  const kind = parseTableKind(t.table_kind, t.is_vip);
  if (kind === 'spare') return 'Kept free for surprise guests';
  if (kind === 'elders') return 'Near an exit · away from the speakers';
  return null;
}

/** The key a ⋯ row carries for a kind ("kind-elders"), and back. */
export const KIND_ROW_PREFIX = 'kind-';
export function kindFromRowKey(key: string): TableKind | null {
  if (!key.startsWith(KIND_ROW_PREFIX)) return null;
  const raw = key.slice(KIND_ROW_PREFIX.length);
  return TABLE_KIND_CHOICES.some((k) => k.key === raw) ? (raw as TableKind) : null;
}
