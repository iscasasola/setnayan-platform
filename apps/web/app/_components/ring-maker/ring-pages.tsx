'use client';

/**
 * 💍 THE RING MAKER'S PRINTED PAGES ON SCREEN — the printable sizer (couple) and the build sheet (jeweller), RING_MAKER
 * PLAN §6/§7 (R4). The gown pattern pages' own screen, copied: the pages are made as the screen opens (so a tap hands
 * over a file already in hand), each page previewed at true size scaled to fit, A4 or US Letter, **Print** in place on
 * a computer or the share sheet on a phone, **Save the pages**. The page engine and pdf-lib load only here.
 */
import { useEffect, useState } from 'react';
import { Printer, RotateCw, Share } from 'lucide-react';
import { saveFileToDevice } from '@/lib/save-to-device';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { useToast } from '@/app/_components/toast/toast-provider';
import { isTouch, printInPlace } from '@/app/vendor-dashboard/clients/[eventId]/_components/gown-pattern-pages';
import { GOWN_PAPER_OPTIONS, type GownPaper } from '@/lib/gown-pattern/words';
import type { GownPatternBook } from '@/lib/gown-pattern/export';
import type { JewelSetSheetPart, JewelSheetInput, RingSheetInput } from '@/lib/ring-print';

/** 💎 `set` (V2): a Jewellery set's sheet — every piece's pages in one book. */
export type RingPagesWhat = { kind: 'sizer' } | { kind: 'sheet'; sheet: RingSheetInput } | { kind: 'jewel'; sheet: JewelSheetInput } | { kind: 'set'; who: string; parts: JewelSetSheetPart[] };

type Built = { s: 'building' } | { s: 'failed' } | { s: 'ok'; book: GownPatternBook; svgs: string[]; pdf: File | null };

export function RingPages({ what, onClose, lead }: { what: RingPagesWhat; onClose: () => void; lead?: React.ReactNode }) {
  const toast = useToast();
  const [paper, setPaper] = useState<GownPaper>('a4');
  const [built, setBuilt] = useState<Built>({ s: 'building' });
  const [round, setRound] = useState(0);
  const who = what.kind === 'sizer' ? '' : what.kind === 'set' ? what.who : what.sheet.who;
  const name = what.kind === 'sizer' ? 'ring-sizer' : `build-sheet-${who.replace(/[^\w-]+/g, '-').slice(0, 30) || 'client'}`;
  const title = what.kind === 'sizer' ? 'Ring sizer' : 'Build sheet';

  // Keyed by the pages' content, not the object: a parent re-render hands a fresh but equal `what`.
  const whatKey = JSON.stringify(what);
  useEffect(() => {
    let live = true;
    const w = JSON.parse(whatKey) as RingPagesWhat;
    setBuilt({ s: 'building' });
    Promise.all([import('@/lib/ring-print'), import('@/lib/gown-pattern/export')])
      .then(async ([rp, gp]) => {
        const book =
          w.kind === 'sizer' ? rp.ringSizerBook(paper) : w.kind === 'set' ? rp.jewelSetBuildSheetBook(w.parts, paper) : w.kind === 'jewel' ? rp.jewelBuildSheetBook(w.sheet, paper) : rp.ringBuildSheetBook(w.sheet, paper);
        const svgs = book.pages.map((p, i) => gp.gownPageSvg(p.ops, book.aw, book.ah, `${title}, page ${i + 1}`));
        if (!live) return;
        setBuilt({ s: 'ok', book, svgs, pdf: null });
        const bytes = await gp.gownPatternPdf(book, title);
        const pdf = new File([bytes as BlobPart], `${name}-${paper}.pdf`, { type: 'application/pdf' });
        if (live) setBuilt((b) => (b.s === 'ok' && b.book === book ? { ...b, pdf } : b));
      })
      .catch(() => live && setBuilt({ s: 'failed' }));
    return () => {
      live = false;
    };
  }, [whatKey, paper, round, name, title]);

  const hand = async (file: File) => {
    const r = await saveFileToDevice(file);
    if (r === 'failed') toast.error('Couldn’t save the file. Try again.');
    else if (r === 'expired') toast.error('Tap once more to save the file.');
  };
  const ready = built.s === 'ok' && built.pdf ? built.pdf : null;
  const print = () => {
    if (!ready) return;
    if (isTouch() || !printInPlace(ready)) void hand(ready);
  };

  return (
    <RiseScreen title={title} onClose={onClose} data={`ring-pages-${what.kind}`} kind="zoom">
      <div className="space-y-4 p-4" data-ring-pages={built.s}>
        {lead}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Paper">
          {GOWN_PAPER_OPTIONS.map((o) => (
            <button key={o.key} type="button" role="radio" aria-checked={paper === o.key} className="sn-press min-h-11 rounded-full border border-ink/15 px-4 text-sn-base aria-checked:border-ink aria-checked:font-bold" onClick={() => setPaper(o.key)}>
              {o.label}
            </button>
          ))}
        </div>
        {built.s === 'building' ? <div className="sn-frame skeleton h-64" aria-busy="true" /> : null}
        {built.s === 'failed' ? (
          <div className="sn-frame space-y-2 p-4" role="alert">
            <p className="text-sn-md font-semibold text-ink">Couldn’t make the pages</p>
            <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={() => setRound((n) => n + 1)} />
          </div>
        ) : null}
        {built.s === 'ok' ? (
          <>
            <p className="text-sn-base text-ink">Print at 100% (actual size), then check the 5 cm square with a ruler.</p>
            <div className="flex flex-wrap gap-2">
              <ActionButton tone="brand" icon={Printer} label={ready ? 'Print' : 'Making the PDF…'} onClick={print} disabled={!ready} data-ring-pages-print="" />
              <ActionButton tone="neutral" icon={Share} label="Save the pages" onClick={() => ready && void hand(ready)} disabled={!ready} data-ring-pages-save="" />
            </div>
            <ol className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {built.svgs.map((svg, i) => (
                <li key={i} className="space-y-1">
                  {/* Our own drawing of one page, true size scaled to fit (lib/ring-print.ts). */}
                  <div className="overflow-hidden shadow-sn-frame [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
                  <p className="text-sn-sm text-ink/70">
                    {title}, page {formatCount(i + 1)} of {formatCount(built.svgs.length)}
                  </p>
                </li>
              ))}
            </ol>
          </>
        ) : null}
      </div>
    </RiseScreen>
  );
}
