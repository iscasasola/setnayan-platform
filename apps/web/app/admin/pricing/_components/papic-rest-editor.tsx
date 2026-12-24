'use client';

import { useActionState } from 'react';
import type { RowActionState } from '@/app/admin/pricing/actions';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { ActionButton } from '@/components/action-button';
import { Badge } from '@/app/_components/badge';
import { TEMPLATE_SUBLINE, TemplateSection } from '@/app/_components/template-rows';
import { Save } from 'lucide-react';
import { AreaFence } from '@/app/admin/_components/area-fence';

export type PapicProductRow = {
  serviceCode: string;
  title: string;
  regularPhp: number;
  isActive: boolean;
};

const peso = (n: number) => `₱${n.toLocaleString('en-PH')}`;

/**
 * THE THANK YOU VIDEO — Papic's one product that is not a ladder rung.
 *
 * 🎁 The "Free credits on a first event" block that sat above it is gone (owner
 * 16 Nov 2026, DECISION_LOG "Free 50 Papic credits REMOVED"): every booking
 * carries a Setnayan gift instead.
 *
 * ⚖ Owner 2026-08-29: *"free credits should be here. with the rest of papic
 * services and the thank you video."* Then, narrowing it: *"papic is only the
 * papic shot prices and the thankyou. so the rest should be removed."* An
 * earlier build also drew the four switched-off camera rates here; those are
 * a different product line and stay on the main Pricing tab, where every other
 * switched-off price lives.
 */
export function PapicRestEditor({
  products,
  savePriceAction,
}: {
  /**
   * 🎁 RETIRED and ignored (owner 16 Nov 2026, DECISION_LOG "Free 50 Papic credits REMOVED"): the
   * "Free credits on a first event" block is gone. Optional only so `catalog-editor.tsx` (in flight
   * in another PR) still compiles; drop it there, then here.
   */
  freeCreditsPerEvent?: number | null;
  products: PapicProductRow[];
  savePriceAction: (prev: RowActionState, fd: FormData) => Promise<RowActionState>;
}) {
  return (
    <TemplateSection
      label="The Thank You video"
      tip={<>Papic&apos;s one product that is not a rung of the ladder above.</>}
    >

      <div className={`${ADMIN_FRAME} overflow-hidden`}>
        {products.map((p) => (
          <ProductRow key={p.serviceCode} row={p} action={savePriceAction} />
        ))}
      </div>
    </TemplateSection>
  );
}

function ProductRow({
  row,
  action,
}: {
  row: PapicProductRow;
  action: (prev: RowActionState, fd: FormData) => Promise<RowActionState>;
}) {
  const [state, formAction] = useActionState<RowActionState, FormData>(action, {
    ok: false,
    message: null,
  });

  return (
    <AreaFence area="prices_promos" level="escalated" note="none">
      <form
        action={formAction}
        className="flex flex-wrap items-center gap-3 border-b border-[color:var(--sn-divider)] p-4 last:border-b-0"
      >
        <input type="hidden" name="service_code" value={row.serviceCode} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">{row.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <code className={TEMPLATE_SUBLINE}>{row.serviceCode}</code>
            {row.isActive ? <Badge tone="ok">On sale</Badge> : <Badge tone="quiet">Switched off</Badge>}
          </p>
          {state.message && (
            <p className={`mt-1 text-[11.5px] font-semibold ${state.ok ? 'text-success-800' : 'text-danger-700'}`}>
              {state.message}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[12px] text-ink/45">
              ₱
            </span>
            <input
              name="regular_price_php"
              type="number"
              min="0"
              step="1"
              defaultValue={String(row.regularPhp)}
              aria-label={`Price for ${row.title}`}
              className="input-field h-9 w-32 pl-5 text-right text-[14px] tabular-nums"
            />
          </div>
          <ActionButton tone="neutral" type="submit" icon={<Save aria-hidden strokeWidth={1.9} />} label="Save" />
        </div>
        <span className="sr-only">Currently {peso(row.regularPhp)}</span>
      </form>
    </AreaFence>
  );
}
