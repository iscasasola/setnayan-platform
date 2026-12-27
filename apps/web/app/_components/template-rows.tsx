/**
 * 📐 THE TEMPLATE'S ROW PIECES — the design template (owner-approved 2026-11-14,
 * `Setnayan-specs/prototypes/design_template_sheet_2026-11-14_fable.html`) drawn ONCE so couple, supplier and admin
 * pages wear the same pieces (rule 14 · uniformity). Every value here is an existing token; nothing is a new look.
 * The shapes copy the approved admin drawing's classes one for one (`prototypes/admin_pub/admin.css` — `.sec` ·
 * `.row` · `.na` · `.nums` · `.fail` · `.empty`):
 *
 *  · `TemplateSection` — rule 2: a small grey capitals label, no box, 18 of air above; an optional ⓘ (rule 7) and
 *    words on its right ("₱750 on 2 bookings").
 *  · `TemplateRows` + `TemplateRow` — rule 2, REWRITTEN 16 Nov 2026 (clean warm look, owner "yes the template looks
 *    good" — DECISION_LOG "THE CLEAN WARM LOOK IS APPROVED", which UNDOES "bands, not boxes"): a section's rows sit
 *    in ONE lifted white frame (`.sn-frame`, the frame tokens), with NO line between them — space separates. ≥ 56
 *    high: bold name, one dark-grey line under it, the right side (money bold, a chip, one button, ⋯), and a
 *    terracotta › when the whole row opens something. The divider is the `--sn-divider` token (off; a guest island
 *    turns it back on).
 *  · `edge` — rule 11: a gold edge = due, red = late; the edge is the only colour on the row.
 *  · `TemplateNums` — rule 13 / the Money frame: read-only numbers in one lifted frame (16 Nov), never a card each.
 *  · `TemplateFail` — rule 6: a failed read never looks like "none" — amber words with their own Try again.
 *  · `TemplateEmpty` — rule 6: empty is one plain line where the rows would be. No card, no icon box.
 *
 * Text strengths are the template's three (rule 13): full ink for the name and money, `--m-slate-2` (dark grey,
 * AA on white and on the warm surface) for the line under it — never ink at half strength.
 *
 * A server-safe module (no hooks): it costs the shared bundle nothing but the ⓘ, which is already shared.
 */

import Link from 'next/link';
import { ChevronRight, RotateCw } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { ActionButton } from '@/components/action-button';

import { InfoTip } from './info-tip';

/** The line under a row's name — rule 13's "dark grey for the line under it". */
export const TEMPLATE_SUBLINE = 'text-[13px] leading-snug text-[color:var(--m-slate-2)]';

/** Money — the words' own font, bold, even-width digits (rule 13: never a typewriter font). */
export const TEMPLATE_MONEY = 'font-bold tabular-nums text-ink';

export function TemplateSection({
  label,
  tip,
  right,
  first = false,
  children,
  data,
}: {
  label: string;
  /** What the ⓘ beside the label says — one short line (rule 7). */
  tip?: ReactNode;
  /** Words at the label's right end, in sentence case. */
  right?: ReactNode;
  /** The first section on a page sits close under the pinned row. */
  first?: boolean;
  children?: ReactNode;
  data?: string;
}) {
  return (
    <section data-template-section={data ?? label} className={first ? 'mt-1' : 'mt-[18px]'}>
      <h2 className="flex min-h-9 items-center gap-2 pb-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
        {tip ? (
          <InfoTip label={label} align="start" labelClassName="uppercase">
            {tip}
          </InfoTip>
        ) : (
          <span>{label}</span>
        )}
        {right ? (
          <span className="ml-auto text-[13px] font-medium normal-case tracking-normal text-[color:var(--m-slate-2)]">{right}</span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

export function TemplateRows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="sn-frame sn-frame-flush px-4 [&>li+li]:border-t [&>li+li]:border-[color:var(--sn-divider)]">
      {children}
    </ul>
  );
}

export type TemplateEdge = 'due' | 'late';

const EDGE_COLOUR: Readonly<Record<TemplateEdge, string>> = {
  due: 'var(--m-orange)',
  late: 'rgb(var(--color-danger))',
};

export function TemplateRow({
  title,
  line,
  right,
  href,
  edge,
  lead,
  data,
  onPress,
  wrap = false,
  stack = false,
}: {
  /** On a phone the right side drops under the name, and the name and line show whole — for rows whose right side is a
      chip AND a button, which left the name "S…" at 375 px (Paid fees, 26 Dec 2026). From `sm` up nothing changes. */
  stack?: boolean;
  /** The name and the line wrap instead of being cut with … — for rows whose words must be read whole (My QRs). */
  wrap?: boolean;
  /** The whole row is a button that runs this (a step inside the same screen, final check B9); the same › is drawn. */
  onPress?: () => void;
  title: ReactNode;
  /** One line under the name. */
  line?: ReactNode;
  /** Money, a chip, ONE button, ⋯ — in that order. */
  right?: ReactNode;
  /** The whole row opens this; a terracotta › is drawn. Rows with a `right` button keep their own targets. */
  href?: string;
  /** Rule 11 — the needs-you edge. */
  edge?: TemplateEdge;
  /** A 40 round mark before the name (initials, an icon). */
  lead?: ReactNode;
  data?: string;
}) {
  const whole = stack ? ' max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]' : '';
  const body = (
    <>
      {edge ? (
        <i
          aria-hidden
          data-template-edge={edge}
          className="block h-9 w-1 flex-none rounded-sm"
          style={{ background: EDGE_COLOUR[edge] }}
        />
      ) : null}
      {lead ? <span className="flex-none">{lead}</span> : null}
      <span className="min-w-0 flex-1">
        <b className={`block text-[15px] font-semibold leading-tight text-ink ${wrap ? '[overflow-wrap:anywhere]' : 'truncate'}${whole}`}>{title}</b>
        {line ? <span className={`mt-0.5 block ${wrap ? 'leading-snug [overflow-wrap:anywhere]' : 'truncate'}${whole} ${TEMPLATE_SUBLINE}`}>{line}</span> : null}
      </span>
      {right ? <span className={`flex flex-none items-center gap-2 whitespace-nowrap${stack ? ' max-sm:basis-full max-sm:justify-end' : ''}`}>{right}</span> : null}
      {href || onPress ? <ChevronRight aria-hidden className="h-4 w-4 flex-none text-mulberry" strokeWidth={2.2} /> : null}
    </>
  );
  const shape = `flex min-h-14 w-full items-center gap-2.5 py-2 text-left${edge ? ' min-h-16' : ''}${stack ? ' max-sm:flex-wrap' : ''}`;
  return (
    <li data-template-row={data ?? ''}>
      {href ? (
        <Link href={href} className={`${shape} sn-press`}>
          {body}
        </Link>
      ) : onPress ? (
        <button type="button" onClick={onPress} className={`${shape} sn-press`}>
          {body}
        </button>
      ) : (
        <div className={shape}>{body}</div>
      )}
    </li>
  );
}

/** Read-only numbers in one lifted frame (rule 2/13, 16 Nov — never a card per number). */
export function TemplateNums({ items }: { items: readonly { label: string; value: ReactNode; tone?: 'warn' | 'danger' | 'ok' }[] }) {
  // Three or more numbers where one is long ("₱5,998.00") printed over each other on a phone: two to a line there.
  const longOnes = items.length > 2 && items.some((it) => typeof it.value === 'string' && it.value.length > 8);
  return (
    <dl
      className={`sn-frame my-2.5 grid gap-1 px-2 py-3 text-center ${longOnes ? 'grid-cols-2 gap-y-3 sm:gap-y-1 sm:[grid-template-columns:var(--nums)]' : '[grid-template-columns:var(--nums)]'}`}
      style={{ '--nums': `repeat(${items.length}, minmax(0, 1fr))` } as CSSProperties}
    >
      {items.map((it) => (
        <div key={it.label} className="grid min-h-11 content-center gap-0.5">
          <dt className="order-2 text-[12px] text-[color:var(--m-slate-2)]">{it.label}</dt>
          <dd
            className="order-1 text-[24px] font-bold leading-none tabular-nums text-ink"
            style={it.tone ? { color: `rgb(var(--color-${it.tone === 'danger' ? 'danger' : it.tone}))` } : undefined}
          >
            {it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A read that failed — amber, its own Try again. Never a 0, never "none". */
export function TemplateFail({ children, retryHref, data }: { children: ReactNode; retryHref?: string; data?: string }) {
  return (
    <p
      role="alert"
      data-template-fail={data ?? ''}
      className="flex min-h-11 items-center gap-2.5 py-2 text-[14px]"
      style={{ color: 'rgb(var(--color-warn))' }}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {retryHref ? <ActionButton tone="warn" icon={<RotateCw aria-hidden strokeWidth={1.9} />} label="Try again" href={retryHref} prefetch={false} /> : null}
    </p>
  );
}

/** Empty — one plain line where the rows would be. */
export function TemplateEmpty({ children, data }: { children: ReactNode; data?: string }) {
  return (
    <p data-template-empty={data ?? ''} className={`py-3 text-[14px] ${TEMPLATE_SUBLINE}`}>
      {children}
    </p>
  );
}
