'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useShellBarOffset } from '../guests/_components/use-shell-bar-offset';
import { useStuck } from '@/app/_components/collapsing-top/use-stuck';

/** The pinned line's height — the part of the band left on screen once it has stuck. */
export const HOME_PIN_H = 52;

/**
 * home-cover-pin.tsx — 📌 THE HOME'S COVER PINS AS ONE LINE (owner 2026-10-27, "on home, we also want to pin the
 * header on top" → "pinned approve", Home A; prototype `guests_pinned_row_2026-10-27`, frame `h-A`).
 *
 * The band (`home-cover-band.tsx`) is `position: sticky` with a NEGATIVE top — the shell bar's height minus
 * (the band's height − 52 px) — so its in-flow height never changes and the Today line and the cards below never
 * move; once stuck, only its bottom 52 px stay on screen. This piece is the line drawn there: `<names> · <date>`
 * then Home's ⚙ at its right end (owner 2026-10-27, "EVERY MENU'S ⚙ RIDES ITS PINNED ROW TOO" — the pinned row is the
 * app-wide template: name line · … · ⚙). The ⚙ is NOT drawn here any more (owner 2026-10-29, *"keep it there"*): it is
 * the band's own ONE `MenuSettingsButton menu="home"` (`home-settings-gear.tsx`), drawn at rest and stuck in the same
 * spot — this line only leaves it room (`gear`). It writes, on the band:
 *   --home-bar     the shell bar's height while it shows (the shared read, `useShellBarOffset`);
 *   --home-band-h  the band's own height (a ResizeObserver — the "For <name>" line makes it taller);
 *   data-collapsed once the band has stuck (one rect read per scroll frame, written only when it changes) — the big
 *                  words fade out and this line fades in, in place.
 * With no script the vars are unset, `top` is invalid and the band simply scrolls, as it always did.
 *
 * 🔢 THE LINE CARRIES THE NUMBERS (owner 3 Dec 2026, DECISION_LOG "OWNER — TODAY, PLANNED SIMPLY"): `<names> · 14 d ·
 * 211 · ₱1.53M · ⚙` on a phone, all five facts on a desktop — each still a door. The doors are HANDED IN (`facts`, drawn
 * by the band from the one reader), never drawn here: this line only places them, and they wake (pressable, visible)
 * only once the band has stuck. The date left the line — the band's eyebrow already says it.
 * 🔒 lib/the-pinned-row-is-one-row.test.ts · lib/today-glance.test.ts
 */
export function HomeCoverPin({
  name,
  gear = false,
  logo = null,
  facts = null,
}: {
  name: string;
  gear?: boolean;
  /** 🪪 The 28 px logo tile (owner 3 Dec 2026) — the one pressable thing on this line, and only once it shows. */
  logo?: ReactNode;
  /** 🔢 The pinned facts (owner 3 Dec 2026) — doors handed in by the band; they never shrink, only the names give way. */
  facts?: ReactNode;
}) {
  const line = useRef<HTMLSpanElement>(null);
  const band = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    band.current = line.current?.parentElement ?? null;
  }, []);
  useShellBarOffset(band, '--home-bar');
  /* The shared read (THE ONE BUILD F2, 8 Nov 2026): the same rect-per-frame "has it stuck?" the shared collapsing top is
     built on — lifted from here, so Home and every supplier top read it ONE way. Same writes, same names. */
  useStuck(band, { heightVar: '--home-band-h', attr: 'data-collapsed' });
  return (
    <span
      ref={line}
      data-home-cover-pin=""
      className={`pointer-events-none absolute inset-x-4 bottom-0 ${gear ? 'pr-[54px]' : ''} flex h-[52px] translate-y-2 items-center gap-2.5 opacity-0 transition-[opacity,transform] duration-[var(--sn-dur-control)] ease-sn group-data-[collapsed]/cover:pointer-events-auto group-data-[collapsed]/cover:translate-y-0 group-data-[collapsed]/cover:opacity-100 motion-reduce:translate-y-0 motion-reduce:transition-none sm:inset-x-6 lg:inset-x-8`}
    >
      {logo}
      <span aria-hidden className="min-w-0 flex-1 truncate text-[17px] font-semibold">{name}</span>
      {facts}
    </span>
  );
}
