'use client';

import { SUPPLIER_OP_GATE, type SupplierOp } from '@/lib/admin-help/supplier';
import { AreaFence } from '@/app/admin/_components/area-fence';
import { useId, useState, type ReactNode } from 'react';
import { BadgeCheck, Ban, Pencil, Undo2, X, type LucideIcon } from 'lucide-react';

import { ActionButton, EqualRow, type ActionTone } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { adminFindAndHelp } from '@/app/admin/find-and-help-actions';

/**
 * 🧰 THE ONE CONFIRM SHEET of the supplier record's help acts (drawing PR #8983, board 3 — "the 6 Dec confirm"):
 * the shop's name, the fields, then what happens · what does not · who is told, and Cancel · the act at its foot,
 * equal widths. Every sheet posts to `adminFindAndHelp` with its `op` and the shop id; the server re-checks
 * everything (`lib/admin-help/supplier.server.ts`).
 *
 * Icons are named, not passed: a server page cannot hand a component across to a client one.
 */
const ICONS = { pencil: Pencil, ban: Ban, badge: BadgeCheck, undo: Undo2, end: X } as const satisfies Record<string, LucideIcon>;
export type HelpIcon = keyof typeof ICONS;

export function HelpSheet({
  op,
  shopId,
  hidden,
  trigger,
  title,
  name,
  what,
  whatNot,
  who,
  submit,
  ready = true,
  children,
}: {
  op: SupplierOp;
  shopId: string;
  hidden?: Record<string, string>;
  trigger: { label: string; icon: HelpIcon; tone: ActionTone; name?: string };
  title: string;
  /** The record the sheet acts on, under the title. */
  name: string;
  what: readonly string[];
  whatNot: readonly string[];
  who: string;
  submit: { label: string; icon: HelpIcon; tone: ActionTone };
  /** False while a required choice is not made: the act waits (grey, still a button). */
  ready?: boolean;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <>
      <AreaFence area={SUPPLIER_OP_GATE[op].area} level={SUPPLIER_OP_GATE[op].level} note="side">
        <ActionButton
          tone={trigger.tone}
          icon={ICONS[trigger.icon]}
          label={trigger.label}
          name={trigger.name}
          type="button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        />
      </AreaFence>
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} rise>
        <form action={adminFindAndHelp} className="px-4 pb-5 pt-1">
          <input type="hidden" name="op" value={op} />
          <input type="hidden" name="vendor_profile_id" value={shopId} />
          {Object.entries(hidden ?? {}).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div className="flex items-center gap-2">
            <h2 id={titleId} className="flex-1 text-sn-2xl font-extrabold text-ink">
              {title}
            </h2>
            <ActionButton tone="neutral" icon={X} label="Close" iconOnly type="button" onClick={() => setOpen(false)} />
          </div>
          <p className="mt-1 text-sn-base font-semibold text-ink [overflow-wrap:anywhere]">{name}</p>
          {children ? <div className="mt-3 space-y-3">{children}</div> : null}
          <dl className="mt-3 [&>div+div]:border-t [&>div+div]:border-[color:var(--m-line)]">
            <WhatRow term="What happens" lines={what} />
            <WhatRow term="What does not" lines={whatNot} />
            <WhatRow term="Who is told" lines={[who]} />
          </dl>
          <EqualRow className="mt-4">
            <ActionButton tone="neutral" icon={X} label="Cancel" type="button" onClick={() => setOpen(false)} />
            <ActionButton
              tone={submit.tone}
              icon={ICONS[submit.icon]}
              label={submit.label}
              type="submit"
              waiting={!ready}
            />
          </EqualRow>
          <p className="mt-2 text-sn-md text-[color:var(--m-slate-2)]">Recorded in the admin log with your name.</p>
        </form>
      </Sheet>
    </>
  );
}

function WhatRow({ term, lines }: { term: string; lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="flex min-h-14 flex-col justify-center py-2">
      <dt className="text-sn-lg font-semibold text-ink">{term}</dt>
      {lines.map((l) => (
        <dd key={l} className="text-sn-md text-[color:var(--m-slate-2)]">
          {l}
        </dd>
      ))}
    </div>
  );
}

