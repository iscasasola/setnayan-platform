/**
 * /open-shop/logo — "Add your logo" while the server answers. Sign-in, "no shop" and "no name yet" are decided by
 * `./layout.tsx` before this streams, so a 307 is never sent as a 200 + skeleton.
 *
 * Shape it mirrors (`_components/add-your-logo.tsx`, inside the open-shop layer): the wordmark over the filled step
 * bars (TWO since the two-step door, owner 1 Dec 2026 and question 18 of 8 Dec — `OPEN_SHOP_STEP_COUNT`, never a typed
 * count: this drew five until Phase 8 · Supplier 1), the fixed line "Couples see your logo…" (known, so it shows at
 * once), the round picture frame, the upload row, the Cover photo part with its two fixed lines (the page always passes
 * the cover), then the bar at the foot with its one button.
 */
import { OPEN_SHOP_STEP_COUNT } from '@/lib/open-shop-error-field';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { Ghost, Screen, Sk, SkCircle } from '@/components/skeletons';

export default function OpenShopLogoLoading() {
  return (
    <Screen className="flex min-h-0 flex-1 flex-col" label="Loading your logo step">
      <div className="flex flex-1 flex-col gap-[18px] px-4 pt-6 md:mx-auto md:w-full md:max-w-[620px] md:px-7 md:pb-9">
        <div className="grid gap-3">
          <FirstRunBrand color="var(--m-ink)" size={13} />
          <div className="flex gap-1.5" aria-hidden>
            {Array.from({ length: OPEN_SHOP_STEP_COUNT }, (_, i) => i + 1).map((n) => (
              <div key={n} className="h-1 flex-1 rounded-full" style={{ background: 'rgb(var(--color-mulberry))' }} />
            ))}
          </div>
        </div>
        <Ghost
          known="Couples see your logo on every supplier card. Changes save on their own."
          textClassName="!whitespace-normal text-sm text-[var(--m-slate)]"
        />
        <div className="flex-1 space-y-4">
          <SkCircle size="mx-auto h-56 w-56" />
          <Sk className="h-11 w-full rounded-xl" />
          <div className="grid gap-2 border-t pt-4" style={{ borderColor: 'var(--m-line)' }}>
            <Ghost known="Cover photo" textClassName="text-sm font-medium text-[color:var(--m-ink)]" />
            <Ghost
              known="The big photo at the top of your page. Your first portfolio photo becomes it."
              textClassName="!whitespace-normal text-xs text-[color:var(--m-slate-3)]"
            />
            <Sk className="h-11 w-1/2 rounded-full" />
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 mt-auto flex items-center border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:px-7" style={{ borderColor: 'var(--m-line)' }}>
        <Sk className="ml-auto h-11 w-28 rounded-full" />
      </div>
    </Screen>
  );
}
