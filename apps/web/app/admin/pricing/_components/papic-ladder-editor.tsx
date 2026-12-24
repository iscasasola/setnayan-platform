'use client';

import { useActionState, useState } from 'react';
import { AlertTriangle, Lock, Save } from 'lucide-react';
import type { RowActionState } from '@/app/admin/pricing/actions';
import {
  PAPIC_ANCHOR_SHOTS,
  buildPapicLadder,
  ladderComplaints,
} from '@/lib/papic-anchor-ladder';
import {
  signupPriceFor,
} from '@/lib/onboarding-family-discount';
import { formatCount } from '@/lib/format-number';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { ActionButton } from '@/components/action-button';
import { Badge } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';
import { TEMPLATE_SUBLINE, TemplateSection } from '@/app/_components/template-rows';
import { AreaFence } from '@/app/admin/_components/area-fence';

export type PapicRungRow = {
  serviceCode: string;
  title: string;
  shots: number;
  regularPhp: number;
  signupPhp: number | null;
  isActive: boolean;
};

const peso = (n: number) => `₱${n.toLocaleString('en-PH')}`;

/**
 * EVERY PRICE TYPED (owner 2026-10-28, "No use the price agreed and what i inputed") — was five in, sixteen out.
 * The computed-row drawing below stays for a rung the catalogue adds that has no anchor yet.
 *
 * ⚠ THE ELEVEN COMPUTED RUNGS MUST READ AS RESULTS. They are rendered as plain
 * text on a tinted row with a padlock, never as an input — a computed price in a
 * box that looks editable is a field somebody types into and watches do nothing.
 *
 * 🔑 EVERYTHING RECOMPUTES AS HE TYPES, so the eleven move before he saves and
 * a bad anchor is visible immediately rather than after a write.
 */
export function PapicLadderEditor({
  rows,
  discountPct,
  saveLadderAction,
}: {
  rows: PapicRungRow[];
  /** THE one sign-up discount (owner d18) — set on the Pricing tab, read here. */
  discountPct: number;
  saveLadderAction: (prev: RowActionState, fd: FormData) => Promise<RowActionState>;
}) {
  const [ladderState, ladderFormAction] = useActionState<RowActionState, FormData>(
    saveLadderAction,
    { ok: false, message: null },
  );

  // Seeded from the live catalog rows, so what is on screen is what is charged.
  const [anchorPhp, setAnchorPhp] = useState<Record<number, string>>(() => {
    const seed: Record<number, string> = {};
    for (const shots of PAPIC_ANCHOR_SHOTS) {
      seed[shots] = String(rows.find((r) => r.shots === shots)?.regularPhp ?? '');
    }
    return seed;
  });

  /*
    🔴 CLEARING A BOX USED TO DELETE THE BOX. Owner 2026-08-29: *"when a number
    box becomes 0, that row disappears. that should not happen."*

    This filter is correct for the ARITHMETIC — a zero or blank anchor cannot
    set a rate — but its result was also feeding `buildPapicLadder`, which marks
    a rung `isAnchor` by asking whether the anchor set contains it. So emptying
    a field dropped that rung out of the anchor set, the row re-rendered as a
    locked "works itself out" line, and THE INPUT WAS GONE — with no way to type
    the value back short of reloading the page. Every rung beneath it blanked at
    the same time, because the rate that carried forward had vanished with it.

    🔑 WHETHER A RUNG IS AN ANCHOR IS A PROPERTY OF THE LADDER, NOT OF WHAT IS
    CURRENTLY TYPED. `PAPIC_ANCHOR_SHOTS` decides that, and it does not change
    while somebody edits. Only the PRICE is unknown while a box is empty.
  */
  const usableAnchors = PAPIC_ANCHOR_SHOTS.map(
    (shots) => [shots, Number(anchorPhp[shots])] as [number, number],
  ).filter(([, php]) => Number.isFinite(php) && php > 0);
  const anchors = usableAnchors;
  /** The rungs that own an input, whatever is currently in it. */
  const anchorShots = new Set<number>(PAPIC_ANCHOR_SHOTS);
  /** Anchors whose box is empty or zero — named, so the screen can say so. */
  const emptyAnchors = PAPIC_ANCHOR_SHOTS.filter(
    (shots) => !usableAnchors.some(([s]) => s === shots),
  );

  const allShots = rows.map((r) => r.shots);
  const ladder = buildPapicLadder(allShots, anchors);
  const complaints = anchors.length === PAPIC_ANCHOR_SHOTS.length ? ladderComplaints(ladder) : [];
  const phpByShots = new Map(ladder.map((r) => [r.shots, r.php]));

  const changedCount = rows.filter((r) => {
    const next = phpByShots.get(r.shots);
    return next != null && next !== r.regularPhp;
  }).length;

  return (
    <TemplateSection
      first
      label="Shots"
      tip={
        <>
          Shots are sold <strong>by the shot</strong>, with a bulk saving that deepens as the
          number grows. You set <strong>every</strong> price — none is worked out for you, so a
          save keeps exactly what you typed. The At set-up column follows the one sign-up discount.
        </>
      }
    >
      {/* 📐 Clean port (19 Nov): the lede is behind the ⓘ; the ladder stays one frame. */}
      <AreaFence area="prices_promos" level="escalated" note="none">
        <form action={ladderFormAction}>
          <div className={`${ADMIN_FRAME} overflow-hidden`}>
            <div className={`grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 sm:gap-3 border-b border-[color:var(--sn-divider)] px-4 py-2.5 ${TEMPLATE_SUBLINE}`}>
              <span>Shots</span>
              <span className="text-right">Regular price</span>
              <span className="text-right">Per shot</span>
              <span className="text-right">At set-up</span>
            </div>

            {ladder.map((rung) => {
              const row = rows.find((r) => r.shots === rung.shots);
              const stored = row?.regularPhp ?? null;
              const willMove = rung.php != null && stored != null && rung.php !== stored;
              // NOT `rung.isAnchor` — that follows what is typed, so an emptied
              // box would take its own input away. See the note on `anchors`.
              const ownsAnInput = anchorShots.has(rung.shots);
              const signup = rung.php != null ? signupPriceFor(rung.php, discountPct) : null;

              return (
                <div
                  key={rung.shots}
                  className={`grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 sm:gap-3 border-b border-[color:var(--sn-divider)] px-4 py-2.5 last:border-b-0 ${
                    ownsAnInput ? '' : 'bg-ink/[0.02]'
                  }`}
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-semibold tabular-nums">
                    {rung.shots.toLocaleString('en-PH')}
                    {ownsAnInput ? (
                      <Badge tone="wait">you set this</Badge>
                    ) : (
                      <span className={`inline-flex items-center gap-1 ${TEMPLATE_SUBLINE}`}>
                        <Lock className="h-3 w-3" strokeWidth={2} aria-hidden />
                        works itself out
                      </span>
                    )}
                  </span>

                  <span className="w-24 text-right sm:w-32">
                    {ownsAnInput ? (
                      <span className="relative inline-block">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[13px] text-ink/50">
                          ₱
                        </span>
                        <input
                          name={`anchor_${rung.shots}`}
                          type="number"
                          step="1"
                          min="1"
                          value={anchorPhp[rung.shots] ?? ''}
                          onChange={(e) =>
                            setAnchorPhp((p) => ({ ...p, [rung.shots]: e.target.value }))
                          }
                          className="input-field h-9 w-24 pl-6 sm:w-32 text-right tabular-nums"
                          aria-label={`Regular price for ${formatCount(rung.shots)} credits`}
                        />
                      </span>
                    ) : (
                      <span
                        className={`text-[14px] tabular-nums ${
                          willMove ? 'font-bold text-danger-700' : 'text-ink/75'
                        }`}
                      >
                        {rung.php == null ? '—' : peso(rung.php)}
                      </span>
                    )}
                  </span>

                  <span className="w-14 text-right text-[12.5px] sm:w-20 tabular-nums text-ink/55">
                    {rung.ratePerCredit == null ? '—' : `₱${rung.ratePerCredit.toFixed(3)}`}
                  </span>

                  <span className="w-14 text-right text-[12.5px] sm:w-24 tabular-nums text-ink/55">
                    {signup == null ? '—' : peso(signup)}
                  </span>
                </div>
              );
            })}
          </div>

          {/*
            An empty anchor is not a broken ladder — it is an unfinished edit, and
            it must READ that way. Without this the rungs beneath simply go blank
            and nothing on screen says why, which is the state the owner met.
          */}
          {emptyAnchors.length > 0 && (
            <div className="mt-3 py-1 text-[13px] font-bold text-warn-700">
              <InfoTip
                label={
                  emptyAnchors.length === 1
                    ? 'One price is empty'
                    : `${emptyAnchors.length} prices are empty`
                }
                align="start"
              >
                {emptyAnchors.map((s) => s.toLocaleString('en-PH')).join(', ')} —{' '}
                {emptyAnchors.length === 1 ? 'this rung sets' : 'these rungs set'} the rate for
                everything below, so those prices stay blank until{' '}
                {emptyAnchors.length === 1 ? 'it has' : 'they have'} a number. Nothing is saved
                until you press save.
              </InfoTip>
            </div>
          )}

          {complaints.length > 0 && (
            <div className="mt-3 py-1">
              <div className="flex items-center gap-2 text-[13px] font-bold text-danger-700">
                <AlertTriangle className="h-4 w-4" strokeWidth={2} aria-hidden />
                <InfoTip label="This ladder would not make sense" align="start">
                  A rung that costs more per shot than a smaller one is one nobody would ever buy — they
                  would buy the smaller one twice. This will not save.
                </InfoTip>
              </div>
              <ul className="mt-1.5 space-y-1 text-[12.5px] text-ink/75">
                {complaints.map((c, i) => (
                  <li key={`${c.kind}-${i}`}>{c.message}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <ActionButton tone="brand" main type="submit" icon={<Save aria-hidden strokeWidth={1.9} />} label="Save shot prices" />
            <span className={TEMPLATE_SUBLINE}>
              {changedCount === 0
                ? 'No price would change.'
                : `${formatCount(changedCount)} of ${formatCount(rows.length)} prices would change.`}
            </span>
            {ladderState.message && (
              <span className={`text-xs ${ladderState.ok ? 'text-success-800' : 'text-danger-700'}`}>
                {ladderState.message}
              </span>
            )}
          </div>
        </form>
      </AreaFence>
    </TemplateSection>
  );
}
