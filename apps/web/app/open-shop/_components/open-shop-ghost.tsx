import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { Ghost, Screen, Sk } from '@/components/skeletons';
import { IN_BUSINESS_SINCE_LABEL } from '@/lib/in-business-since';
import { OPEN_SHOP_STEP_COUNT, type OpenShopStep } from '@/lib/open-shop-error-field';
import { OPEN_SHOP_STEP_NAMES, OPEN_YOUR_SHOP_FREE_LINE } from '@/lib/supplier-onboarding';
import { formatCount } from '@/lib/format-number';

/**
 * 👻 /open-shop WHILE IT READS — a Ghost of the step the wizard opens on (Phase 8 · Supplier 1, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-start-flow.html` § "Supplier · /open-shop as shipped", Loading frame:
 * "Ghost of this form. Today it loads as a generic five-field form." Owner, question 18 (8 Dec 2026): keep TWO steps).
 *
 * It is the page's `<Suspense>` fallback, never a `loading.tsx`: /open-shop decides sign-in, "you already have a shop"
 * and the claim door BEFORE it streams (🔒 app/_components/a-route-decides-before-it-streams.test.ts), and those answers
 * are what this Ghost is drawn from — the step, and whether the person is signed in.
 *
 * It mirrors `OpenShopWizard`'s frame (`./open-shop-wizard.tsx`) and nothing else: the wordmark, the two step bars and
 * their names, the step's own field names (fixed words, so they show at once) over grey boxes, the free line, the bar
 * at the foot (the "I have an account" press only for a signed-out visitor), and from 768 "Your shop at a glance".
 * A claim link opens the claim door, whose fields are its own: there the field names are grey too.
 */
const SHOP_FIELDS = ['Shop name', 'What do you do?', 'Where are you located?', 'Mobile number', IN_BUSINESS_SINCE_LABEL] as const;

export function OpenShopGhost({ step, guest, claim }: { step: OpenShopStep; guest: boolean; claim: boolean }) {
  const fields: readonly (string | null)[] = claim ? [null, null, null, null] : step === 1 ? SHOP_FIELDS : [];
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-open-shop-ghost={claim ? 'claim' : String(step)}>
      <Screen label="Opening your shop setup" className="grid flex-1 gap-7 px-4 pb-0 pt-6 md:grid-cols-[minmax(0,1fr)_280px] md:px-7 md:pb-9 md:pt-6">
        <div className="flex min-w-0 flex-col gap-[18px] md:grid md:content-start">
          <div className="grid gap-3 md:block">
            <FirstRunBrand color="var(--m-ink)" size={13} />
            <div className="flex gap-1.5 md:hidden" aria-hidden>
              {Array.from({ length: OPEN_SHOP_STEP_COUNT }, (_, i) => (
                <div
                  key={i}
                  className="h-1 flex-1 rounded-full"
                  style={{ background: i + 1 <= step ? 'rgb(var(--color-mulberry))' : 'var(--m-line)' }}
                />
              ))}
            </div>
            <ol className="grid grid-cols-2 gap-1.5 text-sn-xs md:hidden" aria-hidden>
              {OPEN_SHOP_STEP_NAMES.map((name, i) => (
                <li key={name} className="truncate" style={{ color: i + 1 <= step ? 'var(--m-ink)' : 'var(--m-slate-3)' }}>
                  {name}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-1 flex-col gap-5 md:flex-none">
            {step === 2 && !claim ? (
              // Your account: the ways in (signed out) or the signed-in line, then the role — read, so grey.
              <div className="grid max-w-[620px] gap-2">
                {(guest ? [0, 1, 2] : [0]).map((n) => (
                  <Sk key={n} className="h-11 w-full rounded-full" />
                ))}
                <div className="mt-3 space-y-1">
                  <Ghost known="Your role in the shop" textClassName="text-sm font-medium text-[color:var(--m-ink)]" />
                  <Sk className="h-11 w-full rounded-md" />
                </div>
              </div>
            ) : (
              fields.map((name, i) => (
                <div key={name ?? i} className="max-w-[620px] space-y-1">
                  <Ghost known={name} className="h-3.5 w-32 rounded" textClassName="text-sm font-medium text-[color:var(--m-ink)]" />
                  <Sk className="h-11 w-full rounded-md" />
                </div>
              ))
            )}
            {step === 1 && !claim ? (
              <Ghost known={OPEN_YOUR_SHOP_FREE_LINE} textClassName="max-w-[620px] !whitespace-normal text-xs text-[color:var(--m-slate-3)]" />
            ) : null}
          </div>

          {/* The bar at the foot: a sticky bar on a phone, under the step on wider screens — as the wizard's. */}
          <div
            className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center gap-2.5 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:mt-0 md:max-w-[620px] md:border-0 md:px-0 md:pb-0 md:pt-1"
            style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
          >
            {step > 1 || guest ? <Sk className={step > 1 ? 'h-11 w-11 rounded-full' : 'h-11 w-40 rounded-full'} /> : null}
            <Sk className="ml-auto h-11 w-32 rounded-full" />
          </div>
        </div>

        {/* "Your shop at a glance" (≥768) — its words are fixed; what the person types is not here yet. */}
        <aside className="hidden md:block" aria-hidden>
          {/* The one frame (lint:no-card): the wizard's own glance box is a legacy hand-made frame, not copied here. */}
          <div className="sn-frame grid gap-3">
            <Ghost known="Your shop at a glance" textClassName="font-mono text-sn-xs uppercase tracking-[0.16em] text-[color:var(--m-slate-3)]" />
            <Sk className="h-6 w-40 rounded" />
            <div className="flex justify-between gap-2.5 border-t pt-2 text-sn-md" style={{ borderColor: 'var(--m-line)' }}>
              <span style={{ color: 'var(--m-slate-3)' }}>Step</span>
              <span className="font-medium" style={{ color: 'var(--m-ink)' }}>
                {formatCount(step)} of {formatCount(OPEN_SHOP_STEP_COUNT)}
              </span>
            </div>
          </div>
        </aside>
      </Screen>
    </div>
  );
}
