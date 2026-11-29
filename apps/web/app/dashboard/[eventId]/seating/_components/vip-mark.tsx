/**
 * 🪑 The small VIP mark a VIP table carries in the List and the 2D plan (owner 2026-11-02: "VIP Table/s will be
 * identified" — "shown with a small VIP mark in List, 2D and 3D"; the 3D room draws `plan3d/vip-table-mark.tsx`).
 * Not pressable, so no frame: a word in the brand's accent.
 * 🔒 lib/vip-tables-seat-role-first.test.ts
 */
export function VipMark() {
  return (
    <span
      data-seat-vip-mark=""
      className="text-xs font-bold uppercase leading-none tracking-[0.06em] text-mulberry"
    >
      VIP
    </span>
  );
}

/**
 * 🪑 The table's kind on the 2D plan (seat plan § 4.7 · E, "Kinds are marked on the table (VIP / Elders / Spare)").
 * VIP keeps its own mark; Elders and Spare wear their word the same way, quieter. A Regular table wears none.
 */
export function KindMark({ kind }: { kind: 'regular' | 'vip' | 'elders' | 'spare' }) {
  if (kind === 'vip') return <VipMark />;
  if (kind === 'regular') return null;
  return (
    <span data-seat-kind-mark={kind} className="text-xs font-bold uppercase leading-none tracking-[0.06em] text-ink/70">
      {kind === 'elders' ? 'Elders' : 'Spare'}
    </span>
  );
}
