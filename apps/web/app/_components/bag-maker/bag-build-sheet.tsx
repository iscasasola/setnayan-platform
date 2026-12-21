'use client';

/**
 * 👜 THE BUILD SHEET — the shop's own sheet for one bag design, opened from the design card (shop side only; specs
 * BAG_MAKER_PLAN_2026-12-12 §7, step B5). Everything on it is `bagBuildSheet` (lib/bag-build-sheet.ts): the cutting list,
 * the materials in metres (an estimate, said so), the hardware with sizes, the details, the initials and label, a front
 * and a side view, and the copies table. **Pattern pages** opens the gown's own true-size pages (page map, 1 cm
 * overlaps, a 5 cm test square on every page), fed the bag's pieces with the seam allowance on.
 *
 * No price on this sheet: the quote is Make a quote's.
 */
import { lazy, Suspense, useMemo, useState } from 'react';
import { Printer, Scissors } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import type { BagConfig } from '@/lib/bag-config';
import { bagBuildSheet, bagSeamAllow, bagViewsSvg, type BagSheetRow } from '@/lib/bag-build-sheet';
import { bagPieces } from '@/lib/bag-pattern';

const PatternPages = lazy(() => import('@/app/vendor-dashboard/clients/[eventId]/_components/gown-pattern-pages').then((m) => ({ default: m.GownPatternPages })));

function Rows({ title, rows, many }: { title: string; rows: readonly BagSheetRow[]; many: boolean }) {
  if (!rows.length) return null;
  return (
    <section className="space-y-1" data-bag-sheet-part={title}>
      <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">{title}</h3>
      <table className="w-full text-left text-sn-base">
        <thead className="text-sn-sm text-ink/60">
          <tr>
            <th className="py-1 pr-2 font-medium">Part</th>
            <th className="py-1 pr-2 font-medium">Per bag</th>
            {many ? <th className="py-1 pr-2 font-medium">Order</th> : null}
            <th className="py-1 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-ink/10 align-top">
              <td className="py-1.5 pr-2 font-semibold text-ink">{r.label}</td>
              <td className="py-1.5 pr-2 text-ink">{r.perBag || '—'}</td>
              {many ? <td className="py-1.5 pr-2 text-ink">{r.order || '—'}</td> : null}
              <td className="py-1.5 text-ink/70">{r.note ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function BagBuildSheet({ config, monogramText, who, onClose }: { config: BagConfig; monogramText: string | null; who: string; onClose: () => void }) {
  const sheet = useMemo(() => bagBuildSheet(config, monogramText), [config, monogramText]);
  const views = useMemo(() => bagViewsSvg(config), [config]);
  const pieces = useMemo(() => bagPieces(config), [config]);
  const sa = useMemo(() => bagSeamAllow(), []);
  const [pages, setPages] = useState(false);
  const many = sheet.bags > 1;
  // Materials are for the whole order; the per-bag column is blank on purpose there.
  const materials = sheet.materials.map((m) => (many ? m : { ...m, perBag: m.perBag || m.order, order: '' }));

  if (pages) {
    return (
      <Suspense fallback={<div className="fixed inset-0 z-50 bg-paper skeleton" aria-busy="true" />}>
        <PatternPages pieces={pieces} sa={sa} net={false} paper="a4" who={who} onClose={() => setPages(false)} />
      </Suspense>
    );
  }
  return (
    <RiseScreen title="Build sheet" onClose={onClose} data="bag-build-sheet" kind="zoom">
      <div className="space-y-5 p-4 print:p-0" data-bag-sheet={sheet.bags}>
        <header className="space-y-1">
          <p className="text-sn-md font-semibold text-ink">{sheet.title}</p>
          <p className="text-sn-base text-ink/70">
            {sheet.sizeWords} · {many ? `${sheet.bags} bags` : 'one bag'}
          </p>
        </header>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ActionButton tone="brand" icon={Scissors} label="Pattern pages (true size)" onClick={() => setPages(true)} data-bag-sheet-pages="" />
          <ActionButton tone="neutral" icon={Printer} label="Print this sheet" onClick={() => window.print()} data-bag-sheet-print="" />
        </div>
        <div className="grid grid-cols-2 gap-3 text-ink/80">
          <figure className="space-y-1">
            {/* Our own drawing of the outline, from the design's measurements (lib/bag-build-sheet.ts). */}
            <div className="[&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: views.front }} />
            <figcaption className="text-sn-sm text-ink/60">Front</figcaption>
          </figure>
          <figure className="space-y-1">
            <div className="mx-auto max-w-[40%] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: views.side }} />
            <figcaption className="text-sn-sm text-ink/60">Side</figcaption>
          </figure>
        </div>
        <Rows title="Cutting list" rows={sheet.cutting} many={many} />
        <Rows title="Materials" rows={materials} many={many} />
        <p className="text-sn-sm text-ink/60">{sheet.estimateLine}</p>
        <Rows title="Hardware" rows={sheet.hardware} many={many} />
        <Rows title="Details" rows={sheet.details} many={many} />
        <Rows title="Initials and inside" rows={sheet.personal} many={many} />
        {many ? (
          <section className="space-y-1" data-bag-sheet-part="copies">
            <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">The bags</h3>
            <table className="w-full text-left text-sn-base">
              <thead className="text-sn-sm text-ink/60">
                <tr>
                  <th className="py-1 pr-2 font-medium">#</th>
                  <th className="py-1 pr-2 font-medium">For</th>
                  <th className="py-1 pr-2 font-medium">Name</th>
                  <th className="py-1 pr-2 font-medium">Initials</th>
                  <th className="py-1 font-medium">Colour</th>
                </tr>
              </thead>
              <tbody>
                {sheet.copies.map((c) => (
                  <tr key={c.n} className="border-t border-ink/10">
                    <td className="py-1.5 pr-2 text-ink/60">{c.n}</td>
                    <td className="py-1.5 pr-2 text-ink">{c.role}</td>
                    <td className="py-1.5 pr-2 font-semibold text-ink">{c.name || '—'}</td>
                    <td className="py-1.5 pr-2 text-ink">{c.initials || '—'}</td>
                    <td className="py-1.5 text-ink">{c.colour}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}
        {sheet.notes ? (
          <section className="space-y-1">
            <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Her notes</h3>
            <p className="text-sn-base text-ink">{sheet.notes}</p>
          </section>
        ) : null}
      </div>
    </RiseScreen>
  );
}
