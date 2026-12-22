'use client';

/**
 * 👟 THE BUILD SHEET — the shoemaker's own screen for one sent pair (specs SHOE_MAKER_PLAN_2026-12-12 S5: *"the
 * warnings (only three block an order), the build sheet and side drawing on the 1:1 pages"*). Opened from the design
 * card's shop face; the client never sees it.
 *
 *   · The warnings first: "Not ready to build" with the ones that block, then the advice.
 *   · Your fit: the feet as you measured them (left and right; your number outranks theirs), the heel in mm, the last
 *     and notes. Saved through `shoeAction({ op: 'fit' })` (the shop only); a refusal is the sentence shown.
 *   · The pages: the sheet, each foot at true size and the side drawing, each with its 5 cm test square — drawn by the
 *     Gown Maker's page engine. Print prints the real PDF in place (a computer) or opens the share sheet (a phone);
 *     Save the pages hands that PDF over. The page engine and pdf-lib load only here.
 * No price on any page.
 */
import { useEffect, useMemo, useState } from 'react';
import { Printer, RotateCw, Save, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { saveFileToDevice } from '@/lib/save-to-device';
import { isTouch, printInPlace } from '@/app/vendor-dashboard/clients/[eventId]/_components/gown-pattern-pages';
import { GOWN_PAPER_OPTIONS, type GownPaper } from '@/lib/gown-pattern/words';
import type { GownPatternBook } from '@/lib/gown-pattern/export';
import type { ShoeConfig } from '@/lib/shoe-config';
import { SHOE_FIT_NOTES_MAX, SHOE_FOOT_MEASURES, SHOE_LAST_MAX, SHOE_SIDES, emptyShoeFit, shoeFeetAreEstimate, shoeFitWarnings, type ShoeFeet, type ShoeFit, type ShoeFootKey, type ShoeSide } from '@/lib/shoe-fit';
import { shoeCmOf } from './shoe-feet-step';
import { shoeAction } from './shoe-call';

type Built = { s: 'building' } | { s: 'failed' } | { s: 'ok'; book: GownPatternBook; svgs: string[]; pdf: File | null };

const fileName = (who: string) => `${who.replace(/[^\w-]+/g, '-').slice(0, 30) || 'shoes'}-build-sheet`;

export function ShoeBuildSheet({
  threadId,
  designId,
  who,
  config,
  clientFeet,
  startFit,
  onSaved,
  onClose,
}: {
  threadId: string;
  designId: string;
  who: string;
  config: ShoeConfig;
  clientFeet: ShoeFeet | null;
  /** The saved fit, or null when none is saved yet. */
  startFit: ShoeFit | null;
  onSaved: (fit: ShoeFit) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [fit, setFit] = useState<ShoeFit>(startFit ?? emptyShoeFit());
  const [paper, setPaper] = useState<GownPaper>('a4');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [built, setBuilt] = useState<Built>({ s: 'building' });
  const [round, setRound] = useState(0);
  const warnings = useMemo(() => shoeFitWarnings(config, clientFeet, fit), [config, clientFeet, fit]);
  const blocks = warnings.filter((w) => w.blocks);
  const advice = warnings.filter((w) => !w.blocks);

  useEffect(() => {
    let live = true;
    setBuilt({ s: 'building' });
    Promise.all([import('@/lib/shoe-build-sheet'), import('@/lib/gown-pattern/export')])
      .then(async ([{ shoeBuildSheetBook }, { gownPageSvg, gownPatternPdf }]) => {
        const book = shoeBuildSheetBook({ who, config, client: clientFeet, fit, warnings, paper });
        const svgs = book.pages.map((p, i) => gownPageSvg(p.ops, book.aw, book.ah, `${i + 1}. ${p.label}`));
        if (!live) return;
        setBuilt({ s: 'ok', book, svgs, pdf: null });
        const bytes = await gownPatternPdf(book, `${who} · build sheet`);
        const pdf = new File([bytes as BlobPart], `${fileName(who)}-${paper}.pdf`, { type: 'application/pdf' });
        if (live) setBuilt((b) => (b.s === 'ok' && b.book === book ? { ...b, pdf } : b));
      })
      .catch(() => live && setBuilt({ s: 'failed' }));
    return () => {
      live = false;
    };
  }, [who, config, clientFeet, fit, warnings, paper, round]);

  const setCm = (side: ShoeSide, key: ShoeFootKey, raw: string) => setFit((f) => ({ ...f, [side]: { ...f[side], [key]: shoeCmOf(raw) } }));
  const save = async () => {
    setSaving(true);
    setProblem(null);
    const r = await shoeAction({ op: 'fit', threadId, designId, fit });
    setSaving(false);
    if (r.ok) {
      toast.success('Fit saved');
      onSaved(fit);
    } else {
      setProblem(r.message);
      toast.error(r.message);
    }
  };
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
  const shown = (n: number | null) => (n === null || Number.isNaN(n) ? '' : String(n));

  return (
    <RiseScreen title={`Build sheet · ${who}`} onClose={onClose} data="shoe-build-sheet" kind="zoom">
      <div className="space-y-5 p-4" data-shoe-build-sheet={blocks.length ? 'blocked' : 'ready'}>
        <section className="space-y-1" data-shoe-warnings="">
          <p className={`text-sn-md font-semibold ${blocks.length ? 'text-danger-700' : 'text-ink'}`}>{blocks.length ? 'Not ready to build' : 'Ready to build'}</p>
          {blocks.map((w) => (
            <p key={w.id} role="alert" className="text-sn-base font-semibold text-danger-700" data-shoe-warning-blocks={w.id}>
              {w.words}
            </p>
          ))}
          {advice.map((w) => (
            <p key={w.id} className="text-sn-base text-ink/80" data-shoe-warning={w.id}>
              {w.words}
            </p>
          ))}
          {!warnings.length ? <p className="text-sn-base text-ink/70">No warnings.</p> : null}
        </section>

        <section className="space-y-1" data-shoe-fit="">
          <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">Your fit</h3>
          <p className="text-sn-base text-ink/70">What you measure replaces their number on the sheet. Only you see this.</p>
          <FormRows>
            {SHOE_FOOT_MEASURES.map((m) =>
              SHOE_SIDES.map((s) => (
                <TypedRow
                  key={`${s.id}-${m.key}`}
                  name={`${s.label} ${m.label.toLowerCase()}`}
                  value={shown(fit[s.id][m.key])}
                  empty={clientFeet?.[s.id][m.key] != null ? `Theirs: ${clientFeet[s.id][m.key]}${shoeFeetAreEstimate(clientFeet) ? ' est.' : ''}` : 'Not measured'}
                  inputMode="text"
                  onKeep={(v) => setCm(s.id, m.key, v)}
                  note="cm"
                  data="shoe-fit-foot"
                  attrs={{ 'data-shoe-fit-foot': `${s.id}:${m.key}` }}
                />
              )),
            )}
            <TypedRow
              name="Heel height"
              value={fit.heelMm === null ? '' : String(fit.heelMm)}
              empty="Not set"
              inputMode="numeric"
              onKeep={(v) => {
                const d = v.replace(/\D/g, '');
                setFit((f) => ({ ...f, heelMm: d ? Number(d) : null }));
              }}
              note="mm"
              data="shoe-fit-heel"
            />
            <TypedRow name="Last" value={fit.last} empty="Not set" maxLength={SHOE_LAST_MAX} onKeep={(v) => setFit((f) => ({ ...f, last: v.slice(0, SHOE_LAST_MAX) }))} note="Your last’s name or number" data="shoe-fit-last" />
            <TypedRow name="Notes" long value={fit.notes} empty="None" maxLength={SHOE_FIT_NOTES_MAX} onKeep={(v) => setFit((f) => ({ ...f, notes: v.slice(0, SHOE_FIT_NOTES_MAX) }))} data="shoe-fit-notes" />
          </FormRows>
          {problem ? (
            <p role="alert" className="text-sn-base font-semibold text-danger-700">
              {problem}
            </p>
          ) : null}
          <ActionButton tone="brand" icon={Save} label={saving ? 'Saving…' : 'Save fit'} onClick={save} disabled={saving} data-shoe-fit-save="" />
        </section>

        <section className="space-y-2" data-shoe-pages={built.s}>
          <h3 className="text-sn-sm font-semibold uppercase tracking-wide text-ink/70">The pages</h3>
          <FormRows>
            <ChosenRow name="Paper" value={paper} options={GOWN_PAPER_OPTIONS} onPick={(k) => setPaper(k === 'letter' ? 'letter' : 'a4')} note="Print at 100%. Measure the 5 cm test square first." data="shoe-paper" />
          </FormRows>
          {built.s === 'building' ? <div className="sn-frame skeleton h-64" aria-busy="true" /> : null}
          {built.s === 'failed' ? (
            <div className="sn-frame space-y-2 p-4" role="alert">
              <p className="text-sn-md font-semibold text-ink">Couldn’t make the pages for this pair</p>
              <ActionButton tone="neutral" icon={RotateCw} label="Try again" onClick={() => setRound((n) => n + 1)} />
            </div>
          ) : null}
          {built.s === 'ok' ? (
            <>
              <div className="flex flex-wrap gap-2">
                <ActionButton tone="brand" icon={Printer} label={ready ? 'Print' : 'Making the PDF…'} onClick={print} disabled={!ready} data-shoe-pages-print="" />
                <ActionButton tone="neutral" icon={Share} label="Save the pages" onClick={() => ready && void hand(ready)} disabled={!ready} data-shoe-pages-save="" />
              </div>
              <ol className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {built.svgs.map((svg, i) => (
                  <li key={i} className="space-y-1" data-shoe-page={built.book.pages[i]!.label}>
                    {/* Our own drawing of one page, true size scaled to fit; no price on any sheet (lib/shoe-build-sheet.ts). */}
                    <div className="overflow-hidden shadow-sn-frame [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
                    <p className="text-sn-sm text-ink/70">
                      {i + 1}. {built.book.pages[i]!.label}
                    </p>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>
      </div>
    </RiseScreen>
  );
}
