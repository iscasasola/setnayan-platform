'use client';

/**
 * 🎂 The cake on a turntable — the 3D view of the SAME CakeFigureSpec the 2D `<CakeFigure>` draws, rendered by the
 * approved cake studio (Setnayan-specs `prototypes/cake_3d_detail_2026-11-28/cake_3d_detail_fable.html`, v2 + batch-3),
 * ported as `lib/cake-3d/engine.ts`: a full picture set per finish tinted to the couple's colour, a PMREM studio light,
 * ACES tone mapping, lathe tiers with a small rounded lip and only a thin contact line where tiers meet.
 *
 * Loaded only through `cake-view.tsx` (`next/dynamic`, ssr off), so three.js and the cake pictures never reach a page
 * that does not open a cake in 3D. Honest states: a ring with the real share of pictures fetched while they arrive; a
 * plain reason + Try again + Show 2D if they fail; the shared `ContextLostNotice` if the phone takes WebGL away.
 */
import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Shapes } from 'lucide-react';
import type { CakeFigureSpec } from '@/lib/cake-config';
import { mountCakeStudio, type CakeFlowingKind, type CakeStudio } from '@/lib/cake-3d';
import { ActionButton } from '@/components/action-button';
import { ContextLostNotice, isPhoneGpu } from '@/app/_components/plan3d/phone-gpu-budget';
import { MAKER_BRAND_DEFAULT, type MakerBrand } from '@/lib/maker-brand';
import { useMakerFloorPicture } from './maker-brand';
import css from './cake-view.module.css';

const isDark = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
const isReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type Phase = { kind: 'loading'; p: number } | { kind: 'ready' } | { kind: 'failed'; why: string } | { kind: 'lost' };

export default function CakeFigure3D({
  spec,
  monogramText = null,
  onShow2d,
  onTierTap,
  still = false,
  onStill,
  labAlsoFlowing,
  brand = MAKER_BRAND_DEFAULT,
}: {
  spec: CakeFigureSpec;
  /** The monogram's letters — the monogram topper and the plaque carry them. */
  monogramText?: string | null;
  onShow2d: () => void;
  /** Tap a tier on the cake → that tier's index (0 = the top), so the designer opens it. */
  onTierTap?: (index: number) => void;
  /** One frame, no controls — the design card's 3D still. `onStill` receives it as an image. */
  still?: boolean;
  onStill?: (dataUrl: string) => void;
  /** Dev lab only: stack more flowing accents, to draw the prototype's own proof cake for the side-by-side. */
  labAlsoFlowing?: readonly CakeFlowingKind[];
  /** The ONE maker branding's floor print (lib/maker-brand.ts): the shop's logo, or the Setnayan mark. Not on a still. */
  brand?: MakerBrand;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const studio = useRef<CakeStudio | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'loading', p: 0 });
  const [attempt, setAttempt] = useState(0);
  const [dark, setDark] = useState(isDark);
  // The floor print in front of the board: painted here (the shared hook), laid by the engine.
  const print = useMakerFloorPicture(still ? { ...brand, floor: false } : brand, dark);
  // The latest callbacks, so the engine (mounted once per attempt) always calls the current ones.
  const cb = useRef({ onTierTap, onStill });
  cb.current = { onTierTap, onStill };
  const n = spec.tiers.length;
  const label = useRef('');
  label.current = `The cake in 3D, ${n} ${n === 1 ? 'tier' : 'tiers'}. Drag to turn it; tap a tier to change it.`;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // A fresh canvas per mount: a disposed engine loses its canvas's WebGL context for good, so a remount (a retry,
    // or React's development double-mount) must never draw on the old one.
    const canvas = document.createElement('canvas');
    canvas.className = css.canvas!;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label.current);
    box.appendChild(canvas);
    let alive = true;
    let s: CakeStudio;
    try {
      s = mountCakeStudio(canvas, {
        phone: isPhoneGpu(),
        still,
        reduced: isReduced(),
        dark: isDark(),
        onProgress: (p) => alive && setPhase({ kind: 'loading', p }),
        onReady: () => {
          if (!alive) return;
          setPhase({ kind: 'ready' });
          if (still) {
            const url = s.capture();
            cb.current.onStill?.(url);
          }
        },
        onFail: (why) => alive && setPhase({ kind: 'failed', why }),
        onLost: () => alive && setPhase({ kind: 'lost' }),
        onTierTap: (i) => cb.current.onTierTap?.(i),
      });
    } catch {
      // No WebGL context could be made at all: the 2D cake.
      canvas.remove();
      onShow2d();
      return;
    }
    studio.current = s;
    // The page's own theme switch repaints the studio backdrop.
    const mo = new MutationObserver(() => {
      s.setDark(isDark());
      setDark(isDark());
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      alive = false;
      mo.disconnect();
      s.dispose();
      canvas.remove();
      studio.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one engine per attempt; the spec is shown by the effect below
  }, [attempt, still]);

  // Every change to the design rebuilds the cake on the same canvas (pictures already fetched are reused).
  const specKey = JSON.stringify(spec);
  useEffect(() => {
    void studio.current?.show(spec, monogramText, labAlsoFlowing);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the spec's content, not its identity
  }, [specKey, monogramText, attempt, labAlsoFlowing?.join()]);

  useEffect(() => {
    studio.current?.setFloorPrint(print);
  }, [print, attempt]);

  const retry = () => {
    setPhase({ kind: 'loading', p: 0 });
    setAttempt((n) => n + 1);
  };

  if (phase.kind === 'lost') return <ContextLostNotice onShow2d={onShow2d} onRetry={retry} />;
  const pct = phase.kind === 'loading' ? Math.round(phase.p * 100) : 100;
  return (
    <div className={css.cake3d} data-cake-figure-3d={spec.tiers.length} data-cake-3d-phase={phase.kind}>
      <div ref={boxRef} className={css.canvasBox} />
      {phase.kind === 'loading' ? (
        <div className={css.overlay} role="status" aria-live="polite">
          <svg viewBox="0 0 48 48" className={css.ring} aria-hidden>
            <circle cx="24" cy="24" r="20" className={css.ringTrack} />
            <circle cx="24" cy="24" r="20" className={css.ringFill} style={{ strokeDashoffset: 125.66 * (1 - phase.p) }} />
          </svg>
          <p className="text-sn-md text-ink/70">Setting out the cake · {pct}%</p>
        </div>
      ) : null}
      {phase.kind === 'failed' ? (
        <div className={css.overlay} role="alert">
          <p className="max-w-xs text-center text-sn-base text-ink">{phase.why} Check the connection and try again.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <ActionButton tone="brand" main icon={RotateCcw} label="Try again" onClick={retry} />
            <ActionButton tone="neutral" icon={Shapes} label="Show 2D" onClick={onShow2d} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
